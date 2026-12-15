import type { DistanceUnitEnum, PressureUnitEnum } from '@intaqalab/models';

import type { CalibryCalculation } from './execution-runtime.models';

/**
 * Datos de presión con manómetros para un disparo.
 */
export interface ShotManometerPressuresInput {
  pressureGaugeId?: number | null;
  curveId?: number | null;
  crusherId?: number | null;
  probeId?: number | null;
  h1?: number | null;
  h1Unit?: DistanceUnitEnum | null;
  h2?: number | null;
  h2Unit?: DistanceUnitEnum | null;
  h3?: number | null;
  h3Unit?: DistanceUnitEnum | null;
  h4?: number | null;
  h4Unit?: DistanceUnitEnum | null;
  h5?: number | null;
  h5Unit?: DistanceUnitEnum | null;
  observations?: string | null;
}

/** Read response row; calculation fields are backend-owned and never sent in PUT. */
export interface ShotManometerPressures extends ShotManometerPressuresInput {
  averageHeight?: number | null;
  averageHeightUnit?: DistanceUnitEnum | null;
  pressure?: number | null;
  pressureUnit?: PressureUnitEnum | null;
}

/**
 * Request body para PUT /execution/manometer-pressures/series/{seriesId}/shots/{shotId} (Widget 21).
 */
export type ShotManometerPressuresRequest = ShotManometerPressuresInput[];

/**
 * Response body para GET / PUT /execution/manometer-pressures/series/{seriesId}/shots/{shotId} (Widget 21).
 */
export interface ShotManometerPressuresResponse {
  calibryCalculation?: CalibryCalculation | null;
  manometerPressuresData?: ShotManometerPressures[] | null;
}
