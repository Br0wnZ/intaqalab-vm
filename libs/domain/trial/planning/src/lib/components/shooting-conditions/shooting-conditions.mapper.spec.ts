import { MEASURE_UNIT_LABELS, MeasureUnitEnum } from '@intaqalab/models';

import type { ShootingConditionsUnits } from '../../models/shooting-conditions.model';
import { buildSeriesFromStore, mapDataToRequest } from './shooting-conditions.mapper';

describe('buildSeriesFromStore', () => {
  const conditionsUnits: ShootingConditionsUnits = {
    distance: null,
    orientation: null,
    targetInclination: null,
    elevation: null,
    angle: null,
    range: null,
    functioningHeight: null,
    nominalSpeed: null,
    powderWeight: null,
    projectileWeight: null,
  };

  const createSeries = () =>
    buildSeriesFromStore(
      [{ id: 'series-1', name: 'Serie A', shots: [{ id: 'shot-1', globalNumber: 1 }] }],
      conditionsUnits,
    );

  it('should default powder weight unit to grams for new shots', () => {
    const series = createSeries();

    expect(series[0]?.shots[0]?.powderWeightUnit).toBe(MeasureUnitEnum.G);
  });

  it('should default orientation unit to mils for new shots', () => {
    const series = createSeries();

    expect(series[0]?.shots[0]?.orientationUnit).toBe(MeasureUnitEnum.MILS);
  });

  it('should send MILS API code while keeping the mils display label', () => {
    const series = createSeries();

    expect(MeasureUnitEnum.MILS).toBe('MILS');
    expect(MEASURE_UNIT_LABELS[MeasureUnitEnum.MILS]).toBe('°°');
    expect(mapDataToRequest(series).units?.orientation).toBe('MILS');
  });

  it('should default orientation unit to mils when editing a shot without a unit', () => {
    const existingSeries = createSeries();
    const existingShot = existingSeries[0]?.shots[0];
    if (!existingShot) throw new Error('Expected an existing shot');
    existingShot.orientationUnit = '';

    const series = buildSeriesFromStore(
      [{ id: 'series-1', name: 'Serie A', shots: [{ id: 'shot-1', globalNumber: 1 }] }],
      conditionsUnits,
      existingSeries,
    );

    expect(series[0]?.shots[0]?.orientationUnit).toBe(MeasureUnitEnum.MILS);
  });

  it('should keep unprovided numeric values null in new shots and requests', () => {
    const series = createSeries();
    const shot = series[0]?.shots[0];
    if (!shot) throw new Error('Expected a new shot');

    expect(shot).toMatchObject({
      distance: null,
      targetInclination: null,
      orientation: null,
      elevation: null,
      angle: null,
      range: null,
      functioningHeight: null,
      projectileWeight: null,
      nominalSpeed: null,
      powderWeight: null,
    });
    expect(mapDataToRequest(series).shots[0]).toMatchObject({
      distance: null,
      targetInclination: null,
      orientation: null,
      elevation: null,
      angle: null,
      range: null,
      functioningHeight: null,
      projectileWeight: null,
      nominalSpeed: null,
      powderWeight: null,
    });
  });

  it('should preserve explicit zero values in requests', () => {
    const series = createSeries();
    const shot = series[0]?.shots[0];
    if (!shot) throw new Error('Expected a new shot');

    shot.targetTypeId = 'target-1';
    shot.distance = 0;
    shot.targetInclination = 0;
    shot.orientation = 0;
    shot.elevation = 0;
    shot.angle = 0;
    shot.range = 0;
    shot.functioningHeight = 0;
    shot.projectileWeight = 0;
    shot.nominalSpeed = 0;
    shot.powderWeight = 0;

    expect(mapDataToRequest(series).shots[0]).toMatchObject({
      distance: 0,
      targetInclination: 0,
      orientation: 0,
      elevation: 0,
      angle: 0,
      range: 0,
      functioningHeight: 0,
      projectileWeight: 0,
      nominalSpeed: 0,
      powderWeight: 0,
    });
  });
});
