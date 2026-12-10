import { MeasureUnitEnum } from '@intaqalab/models';

import type {
  Serie,
  ShootingConditionsUnits,
  Shot,
  UpdateConditionsRequest,
} from '../../models/shooting-conditions.model';
import type { Serie as SeriesAndShotsSerie } from '../../utils-models/series-and-shots.model';

function mapAngleUnit(unit: string): ShootingConditionsUnits['orientation'] {
  return (unit === '°°' ? MeasureUnitEnum.MILS : unit) as ShootingConditionsUnits['orientation'];
}

export function mapDataToRequest(formData: Serie[]): Omit<UpdateConditionsRequest, 'trialId'> {
  const firstShot = formData[0]?.shots[0];
  const units: ShootingConditionsUnits | undefined = firstShot
    ? {
        distance: (firstShot.distanceUnit as ShootingConditionsUnits['distance']) ?? null,
        orientation: mapAngleUnit(firstShot.orientationUnit),
        targetInclination: mapAngleUnit(firstShot.targetInclinationUnit),
        elevation: mapAngleUnit(firstShot.elevationUnit),
        angle: mapAngleUnit(firstShot.angleUnit),
        range: (firstShot.rangeUnit as ShootingConditionsUnits['range']) ?? null,
        functioningHeight: (firstShot.functioningHeightUnit as ShootingConditionsUnits['functioningHeight']) ?? null,
        nominalSpeed: (firstShot.nominalSpeedUnit as ShootingConditionsUnits['nominalSpeed']) ?? null,
        powderWeight: (firstShot.powderWeightUnit as ShootingConditionsUnits['powderWeight']) ?? null,
        projectileWeight: (firstShot.projectileWeightUnit as ShootingConditionsUnits['projectileWeight']) ?? null,
      }
    : undefined;

  return {
    units,
    shots: formData.flatMap((serie) =>
      serie.shots.map(
        ({
          globalNumber,
          date,
          distanceUnit,
          targetInclinationUnit,
          orientationUnit,
          elevationUnit,
          angleUnit,
          rangeUnit,
          functioningHeightUnit,
          powderWeightUnit,
          projectileWeightUnit,
          nominalSpeedUnit,
          ...rest
        }) => {
          const hasTarget = !!rest.targetTypeId;
          return {
            date,
            ...rest,
            targetMaterialId: hasTarget ? rest.targetMaterialId : '',
            targetDimensionsId: hasTarget ? rest.targetDimensionsId : '',
            targetThicknessId: hasTarget ? rest.targetThicknessId : '',
            distance: hasTarget ? rest.distance : null,
            targetInclination: hasTarget ? rest.targetInclination : null,
          };
        },
      ),
    ),
  };
}

export function buildSeriesFromStore(
  series: SeriesAndShotsSerie[],
  conditionsUnits: ShootingConditionsUnits,
  conditions?: Serie[],
): Serie[] {
  // Build flat maps from ALL condition shots regardless of how the backend groups them by serie.
  const byId = new Map<string, Shot>();
  const byGlobalNumber = new Map<number, Shot>();
  conditions?.forEach((serieCond) =>
    serieCond.shots.forEach((s) => {
      byId.set(s.shotId, s);
      if (!byGlobalNumber.has(s.globalNumber)) byGlobalNumber.set(s.globalNumber, s);
    }),
  );

  return series.map((serie) => {
    return {
      seriesId: serie.id,
      seriesName: serie.name,
      shots: serie.shots.map((shot) => {
        const existing = byId.get(shot.id) ?? byGlobalNumber.get(shot.globalNumber);
        if (existing)
          return {
            ...existing,
            shotId: shot.id,
            orientationUnit: existing.orientationUnit || conditionsUnits?.orientation || MeasureUnitEnum.MILS,
            projectileWeight: existing.projectileWeight,
            nominalSpeed: existing.nominalSpeed,
          };
        // Default shot: usa las unidades del backend si ya llegaron
        return {
          shotId: shot.id,
          globalNumber: shot.globalNumber,
          date: '',
          targetTypeId: '',
          targetMaterialId: '',
          targetDimensionsId: '',
          targetThicknessId: '',
          distance: null,
          distanceUnit: conditionsUnits?.distance ?? 'M',
          targetInclination: null,
          targetInclinationUnit: conditionsUnits?.targetInclination ?? 'DEGREES',
          orientation: null,
          orientationUnit: conditionsUnits?.orientation ?? MeasureUnitEnum.MILS,
          elevation: null,
          elevationUnit: conditionsUnits?.elevation ?? 'DEGREES',
          angle: null,
          angleUnit: conditionsUnits?.angle ?? 'DEGREES',
          range: null,
          rangeUnit: conditionsUnits?.range ?? 'M',
          impactZoneId: '',
          functioningHeight: null,
          functioningHeightUnit: conditionsUnits?.functioningHeight ?? 'M',
          projectileWeight: null,
          projectileWeightUnit: conditionsUnits?.projectileWeight ?? 'KG',
          nominalSpeed: null,
          nominalSpeedUnit: conditionsUnits?.nominalSpeed ?? 'M_S',
          powderWeight: null,
          powderWeightUnit: conditionsUnits?.powderWeight ?? MeasureUnitEnum.G,
          observations: '',
        };
      }),
    };
  });
}
