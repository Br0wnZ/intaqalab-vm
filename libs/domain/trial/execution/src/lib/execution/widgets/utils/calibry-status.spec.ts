import { describe, expect, it } from 'vitest';

import type { CalibryCalculationStatus, CalibryVisualState } from '../../models';
import { resolveCalibryVisualState } from './calibry-status';

describe('resolveCalibryVisualState', () => {
  it('returns none when the calculation has not started', () => {
    expect(resolveCalibryVisualState(undefined)).toBe('none');
    expect(resolveCalibryVisualState(null)).toBe('none');
  });

  it.each<[CalibryCalculationStatus, CalibryVisualState]>([
    ['NO_DATA', 'no-data'],
    ['PENDING', 'pending'],
    ['CALCULATING', 'calculating'],
    ['UP_TO_DATE', 'up-to-date'],
    ['ERROR', 'error'],
  ])('maps %s to %s', (status, expected) => {
    expect(resolveCalibryVisualState(status)).toBe(expected);
  });
});
