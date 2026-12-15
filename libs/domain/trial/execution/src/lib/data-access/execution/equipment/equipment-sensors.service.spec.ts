import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideTestingEnvironment } from '@intaqalab/config';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { EquipmentSensorsService } from './equipment-sensors.service';

describe('EquipmentSensorsService', () => {
  let service: EquipmentSensorsService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideTestingEnvironment(),
        provideHttpClient(),
        provideHttpClientTesting(),
        EquipmentSensorsService,
      ],
    });
    service = TestBed.inject(EquipmentSensorsService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads sensors using relative Planning URL and lets centerInterceptor add center path', async () => {
    const result = service.loadSensors(21805);
    TestBed.tick();
    const request = http.expectOne(
      (candidate) => candidate.url.endsWith('/equipment/items/21805/sensors') && !candidate.url.includes('/centers/'),
    );

    expect(request.request.method).toBe('GET');
    request.flush({
      totalElements: 1,
      items: [{ id: 21806, name: 'Curve A', channelNum: 1 }],
    });

    await expect(result).resolves.toEqual([{ id: 21806, name: 'Curve A', channelNum: 1 }]);
  });

  it('does not request sensors for an invalid equipment id', async () => {
    await expect(service.loadSensors(0)).resolves.toEqual([]);
    http.expectNone(() => true);
  });
});
