import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideTestingEnvironment } from '@intaqalab/config';
import { CadenceUnitEnum, SpeedUnitEnum } from '@intaqalab/models';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { ShotVelocityItem } from '../../../execution/models';
import { ShotVelocitiesService } from './shot-velocities.service';

describe('ShotVelocitiesService', () => {
  let service: ShotVelocitiesService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideTestingEnvironment(), provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ShotVelocitiesService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('sends an immutable array containing every equipment configuration', async () => {
    const body: ShotVelocityItem[] = [
      { radarDopplerId: 1, antennaId: 4, initialVelocity: 850, initialVelocityUnit: SpeedUnitEnum.M_S },
      {
        radarDopplerId: 2,
        antennaId: 5,
        initialVelocity: 900,
        initialVelocityUnit: SpeedUnitEnum.KM_H,
        cadence: 600,
        cadenceUnit: CadenceUnitEnum.SPM,
      },
    ];
    const saved = service.updateShotVelocity('trial', 'series', 'shot', body);
    const originalBody = structuredClone(body);
    const firstItem = body[0];
    if (!firstItem) throw new Error('Expected first velocity configuration');
    firstItem.initialVelocity = 0;

    const request = http.expectOne((req) => req.url.endsWith('/velocities/series/series/shots/shot'));
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).toEqual(originalBody);
    request.flush({ velocities: originalBody });

    expect(await saved).toEqual({ velocities: originalBody });
  });
});
