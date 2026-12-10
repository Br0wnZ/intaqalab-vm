import type { AngleUnitEnum, DistanceUnitEnum, FireTrial, SpeedUnitEnum, WeightUnitEnum } from '@intaqalab/models';

export const MAX_DISTANCE_VALUE = 10_000;
export const MAX_ANGULAR_VALUE = 6_400;
export const MAX_WEIGHT_VALUE = 10_000;

/**
 * Unidades que devuelve el backend para cada campo numérico del disparo.
 * Los valores son cadenas del enum correspondiente (ej: "M", "DEGREES").
 */
export type ShootingConditionsUnits = {
  distance: DistanceUnitEnum | null;
  orientation: AngleUnitEnum | null;
  targetInclination: AngleUnitEnum | null;
  elevation: AngleUnitEnum | null;
  angle: AngleUnitEnum | null;
  range: DistanceUnitEnum | null;
  functioningHeight: DistanceUnitEnum | null;
  nominalSpeed: SpeedUnitEnum | null;
  powderWeight: WeightUnitEnum | null;
  projectileWeight: WeightUnitEnum | null;
};

export type ShootingConditionsResponse = {
  units: ShootingConditionsUnits;
  series: Serie[];
};

export type Serie = {
  seriesId: string;
  seriesName: string;
  shots: Shot[];
};

export type Shot = {
  shotId: string;
  globalNumber: number;
  date: string;
  targetTypeId: string;
  targetMaterialId: string;
  targetDimensionsId: string;
  targetThicknessId: string;
  distance: number | null;
  distanceUnit: string;
  targetInclination: number | null;
  targetInclinationUnit: string;
  orientation: number | null;
  orientationUnit: string;
  elevation: number | null;
  elevationUnit: string;
  angle: number | null;
  angleUnit: string;
  range: number | null;
  rangeUnit: string;
  impactZoneId: string;
  functioningHeight: number | null;
  functioningHeightUnit: string;
  projectileWeight: number | null;
  projectileWeightUnit: string;
  nominalSpeed: number | null;
  nominalSpeedUnit: string;
  powderWeight: number | null;
  powderWeightUnit: string;
  observations: string;
};

export type UpdateConditionsRequest = {
  trialId: FireTrial['id'];
  units?: ShootingConditionsUnits;
  shots: UpdateShot[];
};

export type UpdateShot = {
  shotId: string;
  date: string;
  targetTypeId: string;
  targetMaterialId: string;
  targetDimensionsId: string;
  targetThicknessId: string;
  distance: number | null;
  distanceUnit?: string;
  orientation: number | null;
  orientationUnit?: string;
  targetInclination: number | null;
  targetInclinationUnit?: string;
  elevation: number | null;
  elevationUnit?: string;
  angle: number | null;
  angleUnit?: string;
  range: number | null;
  rangeUnit?: string;
  impactZoneId: string;
  functioningHeight: number | null;
  functioningHeightUnit?: string;
  projectileWeight: number | null;
  projectileWeightUnit?: string;
  nominalSpeed: number | null;
  nominalSpeedUnit?: string;
  powderWeight: number | null;
  powderWeightUnit?: string;
  observations: string;
};
