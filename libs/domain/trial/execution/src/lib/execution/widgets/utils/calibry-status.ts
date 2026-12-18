import type { CalibryCalculationStatus, CalibryVisualState } from '../../models';
import { CALIBRY_VISUAL_STATE_BY_STATUS } from '../../models';

/** Sin estado (cálculo no iniciado) ⇒ `none`: el input conserva el estilo por defecto. */
export function resolveCalibryVisualState(status: CalibryCalculationStatus | null | undefined): CalibryVisualState {
  return status ? CALIBRY_VISUAL_STATE_BY_STATUS[status] : 'none';
}
