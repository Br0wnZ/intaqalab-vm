import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CalibryCalculationConflict,
  getCalibryCalculation,
  recalculateCalibryCalculation,
} from './calibry-calculation-dispatcher';

describe('Calibry calculation dispatcher', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('returns the last W8 recalculation as an object without procedure in GET', async () => {
    const trialId = 'trial-calibry-dispatcher-test';
    const fallback = { status: 'PENDING' as const, calculatedAt: null, error: null };

    const beforeCalculation = getCalibryCalculation(trialId, fallback);
    const pending = recalculateCalibryCalculation(trialId, 'CET_SEG_VEL');
    await vi.advanceTimersByTimeAsync(300);
    const recalculated = await pending;
    const afterCalculation = getCalibryCalculation(trialId, fallback);

    expect(beforeCalculation).toEqual(fallback);
    expect(recalculated).toEqual([
      { procedure: 'CET_SEG_VEL', status: 'UP_TO_DATE', error: null, calculatedAt: expect.any(String) },
    ]);
    expect(afterCalculation).toEqual({ status: 'UP_TO_DATE', error: null, calculatedAt: expect.any(String) });
    expect(afterCalculation).not.toHaveProperty('procedure');
  });

  it('calculates CET_PRES_MAN independently', async () => {
    const pending = recalculateCalibryCalculation('trial-manometer', 'CET_PRES_MAN');
    await vi.advanceTimersByTimeAsync(300);

    expect(await pending).toMatchObject([{ procedure: 'CET_PRES_MAN', status: 'UP_TO_DATE' }]);
  });

  it('isolates procedures and trials and returns both when procedure is omitted', async () => {
    const fallback = { status: 'PENDING' as const, calculatedAt: null, error: null };
    const pending = recalculateCalibryCalculation('trial-mao-only', 'CET_MAO');
    await vi.advanceTimersByTimeAsync(300);
    expect(await pending).toMatchObject([{ procedure: 'CET_MAO', status: 'UP_TO_DATE' }]);
    expect(getCalibryCalculation('trial-mao-only', fallback)).toEqual(fallback);
    expect(getCalibryCalculation('another-trial', fallback, 'CET_MAO')).toEqual(fallback);
    const all = recalculateCalibryCalculation('trial-all-procedures');
    await vi.advanceTimersByTimeAsync(300);
    expect(await all).toMatchObject([
      { procedure: 'CET_SEG_VEL', status: 'UP_TO_DATE' },
      { procedure: 'CET_MAO', status: 'UP_TO_DATE' },
      { procedure: 'CET_PRES_MAN', status: 'UP_TO_DATE' },
      { procedure: 'CET_ACON_MUNI', status: 'UP_TO_DATE' },
    ]);
  });

  it('conflicts only for the same running procedure even with force', async () => {
    const pending = recalculateCalibryCalculation('trial-conflict', 'CET_MAO');
    await expect(recalculateCalibryCalculation('trial-conflict', 'CET_MAO', { force: true })).rejects.toBeInstanceOf(
      CalibryCalculationConflict,
    );
    const seguimiento = recalculateCalibryCalculation('trial-conflict', 'CET_SEG_VEL');
    const all = recalculateCalibryCalculation('trial-conflict');
    await vi.advanceTimersByTimeAsync(300);
    expect(await all).toMatchObject([
      { procedure: 'CET_SEG_VEL', status: 'CALCULATING' },
      { procedure: 'CET_MAO', status: 'CALCULATING' },
      { procedure: 'CET_PRES_MAN', status: 'UP_TO_DATE' },
      { procedure: 'CET_ACON_MUNI', status: 'UP_TO_DATE' },
    ]);
    await Promise.all([pending, seguimiento]);
  });

  it('returns domain errors and permits retry without contaminating W8', async () => {
    const fallback = { status: 'PENDING' as const, calculatedAt: null, error: null };
    const pending = recalculateCalibryCalculation('trial-error', 'CET_MAO', { simulateError: true });
    await vi.advanceTimersByTimeAsync(300);
    expect(await pending).toMatchObject([
      {
        procedure: 'CET_MAO',
        status: 'ERROR',
        error: {
          code: 'CALIBRY_UNAVAILABLE',
          message: 'Calibry is temporarily unavailable',
        },
      },
    ]);
    expect(getCalibryCalculation('trial-error', fallback)).toEqual(fallback);
    const retry = recalculateCalibryCalculation('trial-error', 'CET_MAO');
    await vi.advanceTimersByTimeAsync(300);
    expect(await retry).toMatchObject([{ procedure: 'CET_MAO', status: 'UP_TO_DATE', error: null }]);
  });

  it('reuses unchanged calculations unless force is set', async () => {
    const pending = recalculateCalibryCalculation('trial-force', 'CET_MAO');
    await vi.advanceTimersByTimeAsync(300);
    const original = await pending;
    expect(await recalculateCalibryCalculation('trial-force', 'CET_MAO')).toEqual(original);
    const forced = recalculateCalibryCalculation('trial-force', 'CET_MAO', { force: true });
    await vi.advanceTimersByTimeAsync(300);
    expect(await forced).not.toEqual(original);
  });
});
