import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideTestingEnvironment } from '@intaqalab/config';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { CalibryCalculationService } from './calibry-calculation.service';

describe('CalibryCalculationService', () => {
  let service: CalibryCalculationService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideTestingEnvironment(),
        provideHttpClient(),
        provideHttpClientTesting(),
        CalibryCalculationService,
      ],
    });
    service = TestBed.inject(CalibryCalculationService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it.each(['CET_SEG_VEL', 'CET_MAO', 'CET_PRES_MAN'] as const)(
    'posts %s without a request body and unwraps the array',
    async (procedure) => {
      const calculation = {
        procedure,
        status: 'UP_TO_DATE' as const,
        calculatedAt: '2026-03-03T10:15:30Z',
        error: null,
      };
      const result = service.recalculateCalibryCalculation('trial-1', procedure);
      const request = httpTesting.expectOne(
        (req) =>
          req.url === 'http://localhost:3000/api/execution/fire-trials/trial-1/execution/calibry-calculation' &&
          req.params.get('procedure') === procedure,
      );

      expect(request.request.method).toBe('POST');
      expect(request.request.body).toBeNull();
      request.flush([calculation]);

      await expect(result).resolves.toEqual(calculation);
    },
  );

  it('preserves Calibry errors returned with HTTP 200', async () => {
    const calculation = {
      procedure: 'CET_MAO',
      status: 'ERROR',
      calculatedAt: null,
      error: { code: 'CALIBRY_UNAVAILABLE', message: 'Calibry unavailable' },
    };
    const result = service.recalculateCalibryCalculation('trial-1', 'CET_MAO');
    httpTesting.expectOne((req) => req.params.get('procedure') === 'CET_MAO').flush([calculation]);
    await expect(result).resolves.toEqual(calculation);
  });

  it('propagates HTTP 409 conflicts', async () => {
    const result = service.recalculateCalibryCalculation('trial-1', 'CET_MAO');
    httpTesting
      .expectOne((req) => req.params.get('procedure') === 'CET_MAO')
      .flush({ status: 409 }, { status: 409, statusText: 'Conflict' });
    await expect(result).rejects.toMatchObject({ status: 409 });
  });

  it.each([{ response: [] }, { response: [{ procedure: 'CET_SEG_VEL', status: 'UP_TO_DATE' }] }])(
    'rejects responses without the requested procedure: $response',
    async ({ response }) => {
      const result = service.recalculateCalibryCalculation('trial-1', 'CET_MAO');
      httpTesting.expectOne((req) => req.params.get('procedure') === 'CET_MAO').flush(response);
      await expect(result).rejects.toThrow('Invalid Calibry calculation response');
    },
  );
});
