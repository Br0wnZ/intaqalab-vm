import { describe, expect, it } from 'vitest';

import type { TrialOverpressureInfoRequest } from '../../models/trial-overpressure-info.models';
import {
  getShotMunition,
  getShotVelocities,
  getTrialOverpressureInfo,
  isTrialOverpressureInfoRequest,
  setShotMunition,
  setShotVelocity,
  setTrialOverpressureInfo,
} from './execution-store';

describe('Trial overpressure info mock', () => {
  const centerId = 'center-001';
  const firstTrialId = 'e2e1c7e2-1b2a-4c3d-8e1f-1a2b3c4d5e6f';
  const secondTrialId = 'f3f2c8f3-2c3b-5d4e-9f2a-2b3c4d5e6f7a';
  const body: TrialOverpressureInfoRequest = {
    maximumPressure: 300.123456789,
    minimumPressure: 0,
    referencePressure: 233.971234567,
    pressureUnit: 'MPA',
  };

  it('persists by trial, computes target and warns about unavailable Calibry', () => {
    const secondTrial = setTrialOverpressureInfo(centerId, secondTrialId, { ...body, maximumPressure: 400 });
    const saved = setTrialOverpressureInfo(centerId, firstTrialId, body);
    expect(saved.overpressureInfo.targetPressure).toBe(150.0617283945);
    expect(saved.overpressureInfo.safetyPressure).toBeNull();
    expect(saved.warnings[0]?.code).toBe('SAFETY_PRESSURE_UNAVAILABLE');
    expect(getTrialOverpressureInfo(centerId, firstTrialId)).toEqual(saved);
    expect(getTrialOverpressureInfo(centerId, secondTrialId)).toEqual(secondTrial);
    expect(() => getTrialOverpressureInfo('other-center', firstTrialId)).toThrow('TRIAL_NOT_FOUND');
  });

  it('returns not found for missing configuration or unknown trial', () => {
    expect(() => getTrialOverpressureInfo(centerId, 'a4a3d9a4-3d4c-6e5f-0a3b-3c4d5e6f7a8b')).toThrow(
      'OVERPRESSURE_INFO_NOT_FOUND',
    );
    expect(() => setTrialOverpressureInfo(centerId, 'missing-trial', body)).toThrow('TRIAL_NOT_FOUND');
  });

  it('replaces configuration idempotently and protects stored data from mutation', () => {
    const first = setTrialOverpressureInfo(centerId, firstTrialId, body);
    expect(setTrialOverpressureInfo(centerId, firstTrialId, body)).toEqual(first);
    first.overpressureInfo.maximumPressure = 999;
    expect(getTrialOverpressureInfo(centerId, firstTrialId).overpressureInfo.maximumPressure).toBe(300.123456789);
  });

  it.each([null, -1, Infinity, NaN, '3,46'])('rejects invalid pressure %s', (value) => {
    expect(isTrialOverpressureInfoRequest({ ...body, maximumPressure: value })).toBe(false);
  });

  it('rejects missing fields, extra derived fields, invalid units and inverted limits', () => {
    expect(isTrialOverpressureInfoRequest({ maximumPressure: 1 })).toBe(false);
    expect(isTrialOverpressureInfoRequest({ ...body, targetPressure: 5 })).toBe(false);
    expect(isTrialOverpressureInfoRequest({ ...body, pressureUnit: 'psi' })).toBe(false);
    expect(isTrialOverpressureInfoRequest({ ...body, pressureUnit: ['MPA'] })).toBe(false);
    expect(isTrialOverpressureInfoRequest({ ...body, minimumPressure: 500 })).toBe(false);
    expect(isTrialOverpressureInfoRequest({ ...body, maximumPressure: 0 })).toBe(true);
  });
});

describe('Shot velocities mock', () => {
  it('returns and replaces all equipment configurations for one shot', () => {
    const trialId = 'velocity-multi-equipment-trial';
    const seriesId = '3fa85f64-5717-4562-b3fc-2c963f66afa2';
    const shotId = '3fa85f64-5717-4562-b3fc-2c963f66bfa3';
    const initial = getShotVelocities(trialId, seriesId, shotId);

    expect(initial.velocities).toHaveLength(2);

    const payload = [
      { radarDopplerId: 1, antennaId: 4, initialVelocity: 850, observations: 'Radar A' },
      { radarDopplerId: 2, antennaId: 5, initialVelocity: 860, observations: 'Radar B' },
    ];
    const saved = setShotVelocity(trialId, seriesId, shotId, payload);

    expect(saved.velocities).toHaveLength(2);
    expect(getShotVelocities(trialId, seriesId, shotId)).toEqual(saved);

    const savedFirstConfiguration = saved.velocities[0];
    if (!savedFirstConfiguration) throw new Error('Expected first velocity configuration');
    savedFirstConfiguration.initialVelocity = 0;
    expect(getShotVelocities(trialId, seriesId, shotId).velocities[0]?.initialVelocity).toBe(850);
  });
});

describe('Shot munition mock', () => {
  it('stores the full component array for one shot', () => {
    const trialId = 'munition-multi-component-trial';
    const seriesId = '3fa85f64-5717-4562-b3fc-2c963f66afa2';
    const shotId = '3fa85f64-5717-4562-b3fc-2c963f66bfa3';
    const payload = {
      components: [
        { componentId: 'munition-component-1', identificationData: { batch: 'BATCH-1' }, weightData: [] },
        { componentId: 'munition-component-2', identificationData: { batch: 'BATCH-2' }, weightData: [] },
      ],
    };

    const saved = setShotMunition(trialId, seriesId, shotId, payload);

    expect(saved.munitionData.map((component) => component.componentId)).toEqual([
      'munition-component-1',
      'munition-component-2',
    ]);
    expect(getShotMunition(trialId, seriesId, shotId)).toEqual(saved);
  });

  it('returns Calibry state and preserves Planning temperature ownership in shot responses', () => {
    const trialId = 'munition-calibry-trial';
    const seriesId = '3fa85f64-5717-4562-b3fc-2c963f66afa2';
    const shotId = '3fa85f64-5717-4562-b3fc-2c963f66bfa3';
    const initial = getShotMunition(trialId, seriesId, shotId);
    const component = initial.munitionData.find((item) => item.componentId === '48b93b36-07ba-4cb7-b562-085a40d668e1');
    if (!component) throw new Error('Expected planned main munition in execution fixture');

    expect(initial.calibryCalculation).toBeDefined();
    expect(component.conditioningData?.temperatureReadOnly).toBe(true);

    const saved = setShotMunition(trialId, seriesId, shotId, {
      components: [{ componentId: component.componentId, conditioningData: { climaticChamberId: 21045 } }],
    });

    expect(saved.calibryCalculation).toBeDefined();
    expect(saved.munitionData[0]?.conditioningData?.temperature).toBe(component.conditioningData?.temperature);
    expect(saved.munitionData[0]?.conditioningData?.temperatureReadOnly).toBe(true);
  });
});
