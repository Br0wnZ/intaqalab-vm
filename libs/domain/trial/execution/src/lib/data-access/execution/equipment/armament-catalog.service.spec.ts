import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideTestingEnvironment } from '@intaqalab/config';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ArmamentCatalogService } from './armament-catalog.service';

describe('ArmamentCatalogService', () => {
  let service: ArmamentCatalogService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideTestingEnvironment(), provideHttpClient(), provideHttpClientTesting(), ArmamentCatalogService],
    });
    service = TestBed.inject(ArmamentCatalogService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('filters weapon equipment items by selected denomination', async () => {
    const requestPromise = service.loadArmamentEquipmentItems('WEAPON', 10);
    TestBed.tick();
    const request = http.expectOne(
      (req) =>
        req.url.endsWith('/equipment/items') &&
        req.params.get('itemType') === 'WEAPON' &&
        req.params.get('denominationId') === '10' &&
        req.params.get('status') === 'IN_USE',
    );

    expect(request.request.method).toBe('GET');
    request.flush({ items: [] });

    await expect(requestPromise).resolves.toEqual([]);
  });

  it('filters tube equipment items by selected denomination', async () => {
    const requestPromise = service.loadArmamentEquipmentItems('TUBE', 20);
    TestBed.tick();
    const request = http.expectOne(
      (req) =>
        req.url.endsWith('/equipment/items') &&
        req.params.get('itemType') === 'TUBE' &&
        req.params.get('denominationId') === '20' &&
        req.params.get('status') === 'IN_USE',
    );

    expect(request.request.method).toBe('GET');
    request.flush({ items: [] });

    await expect(requestPromise).resolves.toEqual([]);
  });
});
