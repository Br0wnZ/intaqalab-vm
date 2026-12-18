import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideTestingEnvironment } from '@intaqalab/config';
import { TemperatureUnitEnum } from '@intaqalab/models';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { ShotMunitionResponse } from '../../../execution/models';
import { ShotMunitionService } from './shot-munition.service';

describe('ShotMunitionService', () => {
  let service: ShotMunitionService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideTestingEnvironment(), provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ShotMunitionService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('preserves Calibry status and temperature ownership metadata from GET', async () => {
    const response: ShotMunitionResponse = {
      calibryCalculation: { status: 'UP_TO_DATE', calculatedAt: '2026-08-21T07:55:10Z', error: null },
      munitionData: [
        {
          componentId: '960ff0e9-2746-4f43-b0a1-169db0fb9580',
          conditioningData: {
            temperature: -5,
            temperatureUnit: TemperatureUnitEnum.CELSIUS,
            temperatureReadOnly: true,
            programmedTemperature: -5,
            programmedTemperatureUnit: TemperatureUnitEnum.CELSIUS,
            chamberTime: '02:30:00',
          },
        },
      ],
    };
    const fetched = service.fetchShotMunition('trial', 'series', 'shot');

    TestBed.tick();
    const request = http.expectOne((req) => req.url.endsWith('/munitions/series/series/shots/shot'));
    expect(request.request.method).toBe('GET');
    request.flush(response);
    TestBed.tick();

    expect(await fetched).toEqual(response);
  });
});
