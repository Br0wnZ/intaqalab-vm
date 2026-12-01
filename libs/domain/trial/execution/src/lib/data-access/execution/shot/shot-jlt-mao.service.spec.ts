import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideTestingEnvironment } from '@intaqalab/config';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { JltMaoAngleUnitEnum as AngleUnitEnum } from '../../../execution/models/shot-jlt-mao.models';
import { ShotJltMaoService } from './shot-jlt-mao.service';

describe('ShotJltMaoService', () => {
  let service: ShotJltMaoService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideTestingEnvironment(), provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ShotJltMaoService);
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('loads PICKET catalog items through a query resource', async () => {
    service.loadPickets();
    TestBed.tick();
    const request = http.expectOne((req) => req.url.endsWith('/equipment/items'));
    expect(request.request.params.get('categoryId')).toBe('PICKET');
    request.flush({ items: [{ id: 21250, tag: 'B-4', denominationName: 'Piqueta' }] });
    TestBed.tick();
    await vi.waitFor(() => expect(service.picketsResource.value()?.items[0].id).toBe(21250));
  });

  it('preserves backend permissions, units and Calibry results on GET', async () => {
    const promise = service.fetchShotJltMao('trial', 'series', 'shot');
    TestBed.tick();
    const body = {
      jltMaoData: { picketId: 21250, lineOfFireOrientationReadOnly: true },
      calibryCalculation: { status: 'UP_TO_DATE' },
      calibryResult: { picketBearing: -3054.652735081932, picketBearingUnit: AngleUnitEnum.MILS },
    };
    http.expectOne((req) => req.url.endsWith('/jlt-mao/series/series/shots/shot')).flush(body);
    TestBed.tick();
    expect(await promise).toEqual(body);
  });

  it('sends independent bulk POSTs without cancelling earlier writes', async () => {
    const first = service.bulkConfigureJltMao('trial', { assignedShotIds: ['one'], picketId: 21250 });
    const second = service.bulkConfigureJltMao('trial', {
      assignedShotIds: ['two'],
      angularDifference: 3.46123456789,
      angularDifferenceUnit: AngleUnitEnum.MILS,
    });

    const requests = http.match((req) => req.url.endsWith('/jlt-mao/bulk-configuration'));
    expect(requests).toHaveLength(2);
    expect(requests[0].request.method).toBe('POST');
    expect(requests[0].request.body).toEqual({ assignedShotIds: ['one'], picketId: 21250 });
    expect(requests[0].cancelled).toBe(false);
    requests[0].flush({ updatedShotIds: ['one'] });
    requests[1].flush({ updatedShotIds: ['two'] });
    expect(await first).toEqual({ updatedShotIds: ['one'] });
    expect(await second).toEqual({ updatedShotIds: ['two'] });
  });

  it('does not cancel the selected shot GET when preloading bulk targets', async () => {
    const selected = service.fetchShotJltMao('trial', 'series', 'selected');
    const bulk = service.fetchBulkShotJltMao('trial', 'series', 'bulk');
    TestBed.tick();
    const currentRequest = http.expectOne((req) => req.url.endsWith('/shots/selected'));
    const bulkRequest = http.expectOne((req) => req.url.endsWith('/shots/bulk'));
    expect(currentRequest.cancelled).toBe(false);
    currentRequest.flush({ jltMaoData: { shootingAngle: 3.46 } });
    bulkRequest.flush({ jltMaoData: { shootingAngleReadOnly: true } });
    TestBed.tick();
    expect((await selected).jltMaoData?.shootingAngle).toBe(3.46);
    expect((await bulk).jltMaoData?.shootingAngleReadOnly).toBe(true);
  });

  it('propagates bulk validation errors', async () => {
    const promise = service.bulkConfigureJltMao('trial', { assignedShotIds: ['one'], shootingAngle: 3.46 });
    http
      .expectOne((req) => req.url.endsWith('/bulk-configuration'))
      .flush({}, { status: 400, statusText: 'Bad Request' });
    await expect(promise).rejects.toMatchObject({ status: 400 });
  });

  it('keeps saving state active until all pending PUTs settle, including failures', async () => {
    const first = service.updateShotJltMao('trial', 'series', 'one', { theoreticalFlightTime: 3.46 });
    const second = service.updateShotJltMao('trial', 'series', 'two', { theoreticalFlightTime: 0 });
    expect(service.isSaving()).toBe(true);
    http.expectOne((req) => req.url.endsWith('/shots/one')).flush({ jltMaoData: { theoreticalFlightTime: 3.46 } });
    await first;
    expect(service.isSaving()).toBe(true);
    http.expectOne((req) => req.url.endsWith('/shots/two')).flush({}, { status: 400, statusText: 'Bad Request' });
    await expect(second).rejects.toMatchObject({ status: 400 });
    expect(service.isSaving()).toBe(false);
  });
});
