import { TimeUnitEnum } from '@intaqalab/models';
import { describe, expect, it } from 'vitest';

import { JltMaoAngleUnitEnum as AngleUnitEnum } from '../../../execution/models/shot-jlt-mao.models';
import { omitReadOnlyJltMaoFields } from './shot-jlt-mao.mapper';

describe('omitReadOnlyJltMaoFields', () => {
  const body = {
    assignedShotIds: ['one', 'two'],
    picketId: 21250,
    shootingAngle: 3.46123456789,
    shootingAngleUnit: AngleUnitEnum.DEGREES,
    lineOfFireOrientation: 0,
    lineOfFireOrientationUnit: AngleUnitEnum.MILS,
    angularDifference: null,
    angularDifferenceUnit: null,
    fuseGraduation: 0,
    fuseGraduationUnit: TimeUnitEnum.S,
    theoreticalInitialVelocity: 812.345678901,
  };
  it('omits values and units locked by any destination without mutating input', () => {
    expect(
      omitReadOnlyJltMaoFields(body, [
        { shootingAngleReadOnly: true },
        { lineOfFireOrientationReadOnly: true, fuseGraduationReadOnly: true },
      ]),
    ).toEqual({
      assignedShotIds: ['one', 'two'],
      theoreticalInitialVelocity: 812.345678901,
    });
    expect(body).toHaveProperty('picketId', 21250);
  });
  it('preserves editable zero, null and full precision', () => {
    expect(omitReadOnlyJltMaoFields(body, [{ shootingAngleReadOnly: false }])).toEqual(body);
  });
});
