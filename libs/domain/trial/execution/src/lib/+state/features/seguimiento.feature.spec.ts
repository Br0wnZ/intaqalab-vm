import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideTestingEnvironment } from '@intaqalab/config';
import { createMockResource } from '@intaqalab/utils/testing/core';
import { signalStore } from '@ngrx/signals';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ExecutionStateService } from '../../data-access';
import type { CalibryProcedure, ShotMeasurementsResponse } from '../../execution/models';
import { withSeguimiento } from './seguimiento.feature';

const TestStore = signalStore(withSeguimiento());

describe('Calibry procedure state', () => {
  let store: InstanceType<typeof TestStore>;
  let http: HttpTestingController;
  const reload = vi.fn();

  beforeEach(() => {
    reload.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideTestingEnvironment(),
        provideHttpClient(),
        provideHttpClientTesting(),
        TestStore,
        {
          provide: ExecutionStateService,
          useValue: {
            shotMeasurementsResource: createMockResource<ShotMeasurementsResponse>(),
            reloadShotMeasurements: reload,
          },
        },
      ],
    });
    store = TestBed.inject(TestStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const complete = (procedure: CalibryProcedure, trial = 'trial-1') => {
    http
      .expectOne((req) => req.params.get('procedure') === procedure && req.url.includes(`/fire-trials/${trial}/`))
      .flush([{ procedure, status: 'UP_TO_DATE', calculatedAt: null, error: null }]);
  };

  it('deduplicates MAO requests while allowing independent W8 calculation', async () => {
    const mao = store.recalculateCalibryCalculation('trial-1', 'CET_MAO');
    const duplicate = store.recalculateCalibryCalculation('trial-1', 'CET_MAO');
    const seguimiento = store.recalculateCalibryCalculation('trial-1', 'CET_SEG_VEL');
    expect(store.calibryRequests().CET_MAO.isRecalculating).toBe(true);
    expect(store.isRecalculatingCalibry()).toBe(true);
    await expect(duplicate).resolves.toBeNull();
    complete('CET_MAO');
    await mao;
    expect(store.maoCalibryRevision()).toBe(1);
    expect(store.calibryRequests().CET_MAO.isRecalculating).toBe(false);
    expect(store.isRecalculatingCalibry()).toBe(true);
    expect(reload).not.toHaveBeenCalled();
    complete('CET_SEG_VEL');
    await seguimiento;
    expect(reload).toHaveBeenCalledOnce();
    expect(store.isRecalculatingCalibry()).toBe(false);
  });

  it('keeps domain errors and does not refresh MAO after HTTP 200 ERROR', async () => {
    const result = store.recalculateCalibryCalculation('trial-1', 'CET_MAO');
    http
      .expectOne((req) => req.params.get('procedure') === 'CET_MAO')
      .flush([
        {
          procedure: 'CET_MAO',
          status: 'ERROR',
          calculatedAt: null,
          error: { code: 'CALIBRY_UNAVAILABLE', message: 'Calibry unavailable' },
        },
      ]);
    await result;
    expect(store.calibryRequests().CET_MAO).toMatchObject({
      isRecalculating: false,
      error: 'Calibry unavailable',
      calculation: { error: { code: 'CALIBRY_UNAVAILABLE', message: 'Calibry unavailable' } },
    });
    expect(store.calibryCalculationError()).toBeNull();
    expect(store.maoCalibryRevision()).toBe(0);
    expect(reload).not.toHaveBeenCalled();
  });

  it('unlocks only the failed procedure after a conflict and permits retry', async () => {
    const result = store.recalculateCalibryCalculation('trial-1', 'CET_MAO');
    http
      .expectOne((req) => req.params.get('procedure') === 'CET_MAO')
      .flush({ status: 409 }, { status: 409, statusText: 'Conflict' });
    await expect(result).resolves.toBeNull();
    expect(store.calibryRequests().CET_MAO.isRecalculating).toBe(false);
    expect(store.calibryRequests().CET_MAO.error).toContain('409');
    expect(store.maoCalibryRevision()).toBe(0);
    const retry = store.recalculateCalibryCalculation('trial-1', 'CET_MAO');
    expect(store.calibryRequests().CET_MAO.error).toBeNull();
    complete('CET_MAO');
    await retry;
    expect(store.maoCalibryRevision()).toBe(1);
  });

  it('ignores stale completion when another trial starts the same procedure', async () => {
    const previous = store.recalculateCalibryCalculation('trial-1', 'CET_MAO');
    const current = store.recalculateCalibryCalculation('trial-2', 'CET_MAO');
    complete('CET_MAO', 'trial-1');
    await previous;
    expect(store.maoCalibryRevision()).toBe(0);
    expect(store.calibryRequests().CET_MAO).toMatchObject({ fireTrialId: 'trial-2', isRecalculating: true });
    complete('CET_MAO', 'trial-2');
    await current;
    expect(store.maoCalibryRevision()).toBe(1);
  });
});
