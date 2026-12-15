import { DistanceUnitEnum, PressureUnitEnum } from '@intaqalab/models';
import { describe, expect, it } from 'vitest';

import type { ShotManometerPressuresResponse } from '../../models/shot-manometer-pressures.models';
import {
  buildShotManometerPressureData,
  buildShotManometerPressuresRequest,
  convertDistanceValue,
  convertPressureValue,
  extractManometerPressuresData,
  mapDistanceUnitToApi,
  mapDistanceUnitToUi,
  mapPlanningSeriesToOptions,
  mapRemoteToManometerState,
  mapShotsToDisparoOptions,
  numToField,
  parseNum,
} from './manometer-introduction.mapper';

describe('manometer-introduction.mapper', () => {
  it('mapPlanningSeriesToOptions maps series or returns fallback', () => {
    const planning = [
      { id: 'serie-1', name: 'Serie Uno' },
      { id: 'serie-2', name: null },
    ];
    const result = mapPlanningSeriesToOptions(planning, [{ value: 'fb', label: 'Fallback' }]);
    expect(result).toEqual([
      { value: 'serie-1', label: 'Serie Uno' },
      { value: 'serie-2', label: 'Serie 2' },
    ]);

    expect(mapPlanningSeriesToOptions([], [{ value: 'fb', label: 'Fallback' }])).toEqual([
      { value: 'fb', label: 'Fallback' },
    ]);
  });

  it('mapShotsToDisparoOptions maps shots or returns fallback', () => {
    const shots = [{ shotId: 'shot-1', globalNumber: 10 }, { shotId: 'shot-2' }];
    const result = mapShotsToDisparoOptions(shots, [{ value: 'fb', label: 'Fallback' }]);
    expect(result).toEqual([
      { value: 'shot-1', label: 'Disparo 10' },
      { value: 'shot-2', label: 'Disparo 2' },
    ]);

    expect(mapShotsToDisparoOptions(null, [{ value: 'fb', label: 'Fallback' }])).toEqual([
      { value: 'fb', label: 'Fallback' },
    ]);

    expect(
      mapShotsToDisparoOptions([{ shotId: 'shot-1', globalNumber: 1 }], [], [{ id: 'shot-1', globalNumber: 12 }]),
    ).toEqual([{ value: 'shot-1', label: 'Disparo 12' }]);
  });

  it('mapDistanceUnitToUi and mapDistanceUnitToApi convert units correctly', () => {
    expect(mapDistanceUnitToUi(DistanceUnitEnum.UM)).toBe('μm');
    expect(mapDistanceUnitToUi(DistanceUnitEnum.MM)).toBe('mm');
    expect(mapDistanceUnitToUi(null)).toBe('μm');

    expect(mapDistanceUnitToApi('μm')).toBe(DistanceUnitEnum.UM);
    expect(mapDistanceUnitToApi('mm')).toBe(DistanceUnitEnum.MM);
    expect(mapDistanceUnitToApi(null)).toBe(DistanceUnitEnum.UM);
  });

  it('converts read-only Calibry outputs for display without rounding', () => {
    expect(convertDistanceValue(4.81, DistanceUnitEnum.MM, DistanceUnitEnum.UM)).toBe(4810);
    expect(convertDistanceValue(4.81, DistanceUnitEnum.MM, DistanceUnitEnum.MM)).toBe(4.81);
    expect(convertPressureValue(3065.1346922749963, PressureUnitEnum.BAR, PressureUnitEnum.MPA)).toBe(
      306.51346922749963,
    );
    expect(convertPressureValue(3065.1346922749963, PressureUnitEnum.BAR, PressureUnitEnum.BAR)).toBe(
      3065.1346922749963,
    );
    expect(convertDistanceValue(null, DistanceUnitEnum.MM, DistanceUnitEnum.UM)).toBeNull();
    expect(convertPressureValue(null, PressureUnitEnum.BAR, PressureUnitEnum.MPA)).toBeNull();
  });

  it('numToField and parseNum convert numbers accurately', () => {
    expect(numToField(125.4, DistanceUnitEnum.UM)).toEqual({ value: '125.4', unit: DistanceUnitEnum.UM });
    expect(numToField(null)).toBeNull();

    expect(parseNum({ value: '125.4', unit: DistanceUnitEnum.UM })).toBe(125.4);
    expect(parseNum({ value: '125,4', unit: DistanceUnitEnum.UM })).toBe(125.4);
    expect(parseNum({ value: '0', unit: DistanceUnitEnum.UM })).toBe(0);
    expect(parseNum(null)).toBeNull();
    expect(parseNum({ value: '', unit: DistanceUnitEnum.UM })).toBeNull();
  });

  it('extractManometerPressuresData extracts nested or flat data', () => {
    const nested: ShotManometerPressuresResponse = {
      manometerPressuresData: [
        {
          h1: 120,
          observations: 'test',
        },
      ],
    };
    expect(extractManometerPressuresData(nested)).toEqual([{ h1: 120, observations: 'test' }]);
    expect(extractManometerPressuresData(null)).toEqual([]);
  });

  it('mapRemoteToManometerState maps response to state fields', () => {
    const response: ShotManometerPressuresResponse = {
      manometerPressuresData: [
        {
          pressureGaugeId: 21805,
          curveId: 21806,
          crusherId: 21062,
          probeId: 21063,
          h1: 125.4,
          h1Unit: DistanceUnitEnum.UM,
          h2: 126.1,
          h2Unit: DistanceUnitEnum.UM,
          h3: 125.8,
          h3Unit: DistanceUnitEnum.MM,
          h4: 126.0,
          h4Unit: DistanceUnitEnum.UM,
          h5: 125.6,
          h5Unit: DistanceUnitEnum.UM,
          observations: 'All good',
          averageHeight: 4.81,
          averageHeightUnit: DistanceUnitEnum.MM,
          pressure: 3065.1346922749963,
          pressureUnit: PressureUnitEnum.BAR,
        },
      ],
      calibryCalculation: { status: 'UP_TO_DATE', calculatedAt: '2026-03-03T10:15:30Z', error: null },
    };

    const state = mapRemoteToManometerState(response);
    expect(state).toEqual({
      manometro: '21805',
      curveId: '21806',
      crusher: '21062',
      micrometroPalpador: '21063',
      h1: 125.4,
      h1Unit: DistanceUnitEnum.UM,
      h2: 126.1,
      h2Unit: DistanceUnitEnum.UM,
      h3: 125.8,
      h3Unit: DistanceUnitEnum.MM,
      h4: 126.0,
      h4Unit: DistanceUnitEnum.UM,
      h5: 125.6,
      h5Unit: DistanceUnitEnum.UM,
      observaciones: 'All good',
      averageHeight: 4.81,
      averageHeightUnit: DistanceUnitEnum.MM,
      presion: 3065.1346922749963,
      presionUnit: PressureUnitEnum.BAR,
    });
  });

  it('buildShotManometerPressuresRequest constructs correct request payload', () => {
    const entry = buildShotManometerPressureData({
      manometro: '21805',
      curveId: '21806',
      crusher: '21062',
      micrometroPalpador: '21063',
      h1Field: { value: '125.4', unit: DistanceUnitEnum.UM },
      h2Field: { value: '126.1', unit: DistanceUnitEnum.UM },
      h3Field: { value: '125.8', unit: DistanceUnitEnum.MM },
      h4Field: { value: '126.0', unit: DistanceUnitEnum.UM },
      h5Field: { value: '125.6', unit: DistanceUnitEnum.UM },
      observaciones: 'Obs',
    });

    expect(entry).toEqual({
      pressureGaugeId: 21805,
      curveId: 21806,
      crusherId: 21062,
      probeId: 21063,
      h1: 125.4,
      h1Unit: DistanceUnitEnum.UM,
      h2: 126.1,
      h2Unit: DistanceUnitEnum.UM,
      h3: 125.8,
      h3Unit: DistanceUnitEnum.MM,
      h4: 126.0,
      h4Unit: DistanceUnitEnum.UM,
      h5: 125.6,
      h5Unit: DistanceUnitEnum.UM,
      observations: 'Obs',
    });
    expect(buildShotManometerPressuresRequest([entry])).toEqual([
      {
        pressureGaugeId: 21805,
        curveId: 21806,
        crusherId: 21062,
        probeId: 21063,
        h1: 125.4,
        h1Unit: DistanceUnitEnum.UM,
        h2: 126.1,
        h2Unit: DistanceUnitEnum.UM,
        h3: 125.8,
        h3Unit: DistanceUnitEnum.MM,
        h4: 126,
        h4Unit: DistanceUnitEnum.UM,
        h5: 125.6,
        h5Unit: DistanceUnitEnum.UM,
        observations: 'Obs',
      },
    ]);
  });
});
