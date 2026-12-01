import type { ShotJltMao, ShotJltMaoRequest } from '../../../execution/models/shot-jlt-mao.models';
import { JltMaoAngleUnitEnum } from '../../../execution/models/shot-jlt-mao.models';

export function jltMaoAngleUnit(unit: string | null | undefined): JltMaoAngleUnitEnum {
  if (!unit || unit === 'oo' || unit === '°°') return JltMaoAngleUnitEnum.MILS;
  if (unit === JltMaoAngleUnitEnum.MILS || unit === JltMaoAngleUnitEnum.DEGREES || unit === JltMaoAngleUnitEnum.RAD)
    return unit;
  throw new Error(`Unsupported JLT MAO angle unit: ${unit}`);
}

export function omitReadOnlyJltMaoFields<T extends ShotJltMaoRequest>(
  request: T,
  targets: readonly (ShotJltMao | null | undefined)[],
): T {
  const body = { ...request };
  if (targets.some((data) => data?.shootingAngleReadOnly)) {
    delete body.shootingAngle;
    delete body.shootingAngleUnit;
  }
  if (targets.some((data) => data?.fuseGraduationReadOnly)) {
    delete body.fuseGraduation;
    delete body.fuseGraduationUnit;
  }
  if (targets.some((data) => data?.lineOfFireOrientationReadOnly)) {
    delete body.lineOfFireOrientation;
    delete body.lineOfFireOrientationUnit;
    // Planned OLT also locks these fields in the functional specification.
    delete body.picketId;
    delete body.angularDifference;
    delete body.angularDifferenceUnit;
  }
  return body;
}
