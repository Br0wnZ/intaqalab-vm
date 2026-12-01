import { MEASURE_UNIT_LABELS, AngleUnitEnum as SharedAngleUnitEnum } from '@intaqalab/models';
import type { DistanceUnitEnum, SpeedUnitEnum, TimeUnitEnum } from '@intaqalab/models';

import type { CalibryCalculation } from './execution-runtime.models';

// W15 uses the API code MILS, not the shared enum's legacy display value "°°".
export const JltMaoAngleUnitEnum = {
  DEGREES: SharedAngleUnitEnum.DEGREES,
  MILS: 'MILS',
  RAD: SharedAngleUnitEnum.RAD,
} as const;
export type JltMaoAngleUnitEnum = (typeof JltMaoAngleUnitEnum)[keyof typeof JltMaoAngleUnitEnum];
export const JLT_MAO_ANGLE_UNIT_LABELS = {
  ...MEASURE_UNIT_LABELS,
  MILS: MEASURE_UNIT_LABELS[SharedAngleUnitEnum.MILS],
};

export interface ShotJltMao {
  numericFiringTable?: string | null;
  lineOfFireOrientation?: number | null;
  lineOfFireOrientationUnit?: JltMaoAngleUnitEnum | null;
  picketId?: number | null;
  shootingAngleReadOnly?: boolean;
  lineOfFireOrientationReadOnly?: boolean;
  fuseGraduationReadOnly?: boolean;
  theoreticalInitialVelocity?: number | null;
  theoreticalInitialVelocityUnit?: SpeedUnitEnum | null;
  plannedImpactDistance?: number | null;
  plannedImpactDistanceUnit?: DistanceUnitEnum | null;
  tabularDrift?: number | null;
  tabularDriftUnit?: JltMaoAngleUnitEnum | null;
  theoreticalFlightTime?: number | null;
  theoreticalFlightTimeUnit?: TimeUnitEnum | null;
  angularDifference?: number | null;
  angularDifferenceUnit?: JltMaoAngleUnitEnum | null;
  shootingAngle?: number | null;
  shootingAngleUnit?: JltMaoAngleUnitEnum | null;
  fuseGraduation?: number | null;
  fuseGraduationUnit?: TimeUnitEnum | null;
  functioningHeight?: number | null;
  functioningHeightUnit?: DistanceUnitEnum | null;
  functioningDistance?: number | null;
  functioningDistanceUnit?: DistanceUnitEnum | null;
  observations?: string | null;
}

export type ShotJltMaoRequest = Omit<
  ShotJltMao,
  'shootingAngleReadOnly' | 'lineOfFireOrientationReadOnly' | 'fuseGraduationReadOnly'
>;

export interface JltMaoCalibryResult {
  picketBearing: number;
  picketBearingUnit: JltMaoAngleUnitEnum;
  calculatedAngularDifference?: number | null;
  calculatedAngularDifferenceUnit?: JltMaoAngleUnitEnum | null;
  actualLineOfFireOrientation?: number | null;
  actualLineOfFireOrientationUnit?: JltMaoAngleUnitEnum | null;
}

export interface ShotJltMaoResponse {
  jltMaoData?: ShotJltMao | null;
  calibryCalculation?: CalibryCalculation | null;
  calibryResult?: JltMaoCalibryResult | null;
}

export interface JltMaoBulkConfigurationRequest extends ShotJltMaoRequest {
  assignedShotIds: string[];
}

export interface JltMaoBulkConfigurationResponse {
  updatedShotIds: string[];
}
