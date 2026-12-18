import type { CalibryCalculationStatus } from './execution-runtime.models';

/** Estado visual de un output readonly alimentado por un cálculo Calibry (ADR-033). */
export type CalibryVisualState = 'none' | 'no-data' | 'pending' | 'calculating' | 'up-to-date' | 'error';

/** Mapa exhaustivo: añadir un `CalibryCalculationStatus` obliga a decidir su estado visual. */
export const CALIBRY_VISUAL_STATE_BY_STATUS: Readonly<Record<CalibryCalculationStatus, CalibryVisualState>> = {
  NO_DATA: 'no-data',
  PENDING: 'pending',
  CALCULATING: 'calculating',
  UP_TO_DATE: 'up-to-date',
  ERROR: 'error',
};
