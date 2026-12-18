import type {
  TrialOverpressureInfoRequest,
  TrialOverpressureInfoResponse,
} from '../../models/trial-overpressure-info.models';
import { getFixture } from '../../utils';
import { getAcceptedChanges } from '../trial-planning/planning-revision';
import { projectConditions } from '../trial-planning/planning-revision-projectors';
import { getTrialById, setTrialStatus } from '../trials/trial-transitions-store';
import {
  type CalibryCalculation,
  getCalibryCalculation,
  invalidateCalibryCalculation,
} from './calibry-calculation-dispatcher';

const trialOverpressureInfoMap = new Map<string, TrialOverpressureInfoResponse>();
let overpressureFixturesLoaded = false;

export function isTrialOverpressureInfoRequest(body: unknown): body is TrialOverpressureInfoRequest {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) return false;
  const data = body as Record<string, unknown>;
  const fields = ['maximumPressure', 'minimumPressure', 'referencePressure', 'pressureUnit'];
  if (Object.keys(data).length !== fields.length || Object.keys(data).some((key) => !fields.includes(key)))
    return false;
  const maximum = data['maximumPressure'];
  const minimum = data['minimumPressure'];
  const reference = data['referencePressure'];
  return (
    typeof maximum === 'number' &&
    Number.isFinite(maximum) &&
    maximum >= 0 &&
    typeof minimum === 'number' &&
    Number.isFinite(minimum) &&
    minimum >= 0 &&
    minimum <= maximum &&
    typeof reference === 'number' &&
    Number.isFinite(reference) &&
    reference >= 0 &&
    typeof data['pressureUnit'] === 'string' &&
    ['BAR', 'MPA', 'KG_CM2'].includes(data['pressureUnit'])
  );
}

function overpressureContextKey(centerId: string, fireTrialId: string): string {
  const trial = getTrialById(fireTrialId);
  if (!trial || trial['centerId'] !== centerId) throw new Error('TRIAL_NOT_FOUND');
  if (!overpressureFixturesLoaded) {
    const fixtures = getFixture<Record<string, TrialOverpressureInfoResponse>>(
      'fixtures/execution',
      'execution-overpressure-info-fixture.json',
    );
    for (const [key, value] of Object.entries(fixtures)) trialOverpressureInfoMap.set(key, value);
    overpressureFixturesLoaded = true;
  }
  return `${centerId}/${fireTrialId}`;
}

export function getTrialOverpressureInfo(centerId: string, fireTrialId: string): TrialOverpressureInfoResponse {
  const response = trialOverpressureInfoMap.get(overpressureContextKey(centerId, fireTrialId));
  if (!response) throw new Error('OVERPRESSURE_INFO_NOT_FOUND');
  return structuredClone(response);
}

export function setTrialOverpressureInfo(
  centerId: string,
  fireTrialId: string,
  body: TrialOverpressureInfoRequest,
): TrialOverpressureInfoResponse {
  if (!isTrialOverpressureInfoRequest(body)) throw new Error('INVALID_OVERPRESSURE_INFO');
  const key = overpressureContextKey(centerId, fireTrialId);
  const response: TrialOverpressureInfoResponse = {
    overpressureInfo: {
      ...body,
      targetPressure: body.maximumPressure / 2 + body.minimumPressure / 2,
      safetyPressure: null,
    },
    warnings: [
      {
        code: 'SAFETY_PRESSURE_UNAVAILABLE',
        message: 'Calibry safety pressure is unavailable in the mock server (D13.1).',
      },
    ],
  };
  trialOverpressureInfoMap.set(key, structuredClone(response));
  return response;
}

type ExecutionStatus =
  | 'ACTIVE'
  | 'PAUSED'
  | 'INTERRUPTED'
  | 'CANCELED'
  | 'PLANNED'
  | 'IN_PROGRESS'
  | 'STARTED'
  | 'EXECUTED'
  | 'FINISHED'
  | 'ANALYZING'
  | 'CLOSED';

type CountdownAction = 'START' | 'PAUSE' | 'RESUME' | 'UPDATE_DURATION';

type ExecutionProfile = 'VELOCITIES' | 'PRESSURES' | 'VIDEO' | 'TRAJECTOGRAPHY' | 'MUNITIONS' | 'ARMAMENT';

interface SeriesReadinessItem {
  seriesId: string;
  isReady: boolean;
  observations?: string;
}

interface ProfileReadinessItem {
  profile: ExecutionProfile;
  seriesReadiness: SeriesReadinessItem[];
}

interface ProfilesReadinessState {
  profilesReadiness: ProfileReadinessItem[];
}

interface ProfileReadinessFlag {
  isReady: boolean;
  observations?: string | null;
}

interface JltReadinessItem {
  sanitaryServicesReady: boolean;
  securityReady: boolean;
  vesselReady: boolean;
  observations?: string | null;
}

interface TechnicalUnitsReadinessItem {
  velocities?: ProfileReadinessFlag;
  pressures?: ProfileReadinessFlag;
  video?: ProfileReadinessFlag;
  trajectography?: ProfileReadinessFlag;
  munitions?: ProfileReadinessFlag;
  armament?: ProfileReadinessFlag;
}

interface JltPreparationState {
  jltReadiness: JltReadinessItem;
  technicalUnitsReadiness: TechnicalUnitsReadinessItem;
  seriesIsReadyForExecution: boolean;
}

interface ExecutionState {
  status: ExecutionStatus;
  activeSeriesId: string | null;
  activeShotId: string | null;
  activeShootId?: string | null;
  updatedAt: string;
}

interface SecurityCountdownState {
  status: 'INACTIVE' | 'ACTIVE' | 'PAUSED';
  targetEndTime: string | null;
  remainingSeconds: number | null;
}

interface PlanningState {
  version: number;
  isApprovedByClient: boolean;
  updatedAt: string;
}

interface JltShotDataPayload {
  jet: string;
  pieceOperator: string;
  attackDistance: number | null;
  attackDistanceUnit?: string;
  recoilDistance: number | null;
  recoilDistanceUnit?: string;
  observations?: string | null;
}

interface JltShotDataResponse {
  jltData: JltShotDataPayload;
}

export interface ShotVelocityItem {
  radarDopplerId?: number | null;
  antennaId?: number | null;
  initialVelocity?: number | null;
  initialVelocityUnit?: string;
  softwareUncertainty?: number | null;
  softwareUncertaintyUnit?: string;
  cadence?: number | null;
  cadenceUnit?: string;
  velocityLoss?: number | null;
  velocityLossUnit?: string;
  observations?: string | null;
}

export interface ShotVelocitiesResponse {
  velocities: ShotVelocityItem[];
}

// ── SHOT PRESSURES tipos ───────────────────────────────────────────────────

export interface ShotPiezoPressureItem {
  position: 'CLOSING' | 'HALF' | 'SHELL' | 'OTHER' | string;
  piezoelectricSensorId?: number | null;
  amplifierId?: number | null;
  dataAcquisitionSystemId?: number | null;
  maxPressure?: number | null;
  maxPressureUnit?: string;
  observations?: string | null;
}

export interface ShotDifferentialPressureData {
  positiveDifferentialPressure?: number | null;
  positiveDifferentialPressureUnit?: string;
  negativeDifferentialPressure?: number | null;
  negativeDifferentialPressureUnit?: string;
  observations?: string | null;
}

export interface ShotTimesData {
  actionTime?: number | null;
  actionTimeUnit?: string;
  delayTime?: number | null;
  delayTimeUnit?: string;
  observations?: string | null;
}

export interface ShotPressuresResponse {
  timesData?: ShotTimesData;
  piezoPressures: ShotPiezoPressureItem[];
  differentialPressureData?: ShotDifferentialPressureData;
}

export type ShotPressuresData = ShotPiezoPressureItem;

const executionStateMap = new Map<string, ExecutionState>();
const executionStatusOverrideMap = new Map<string, ExecutionStatus>();
const countdownStateMap = new Map<string, SecurityCountdownState>();
const planningStateMap = new Map<string, PlanningState>();
const readinessStateMap = new Map<string, ProfilesReadinessState>();
const jltPreparationStateMap = new Map<string, JltPreparationState>();
const jltShotDataStateMap = new Map<string, Map<string, JltShotDataResponse>>();
const velocitiesStateMap = new Map<string, Map<string, ShotVelocitiesResponse>>();
const pressuresStateMap = new Map<string, Map<string, ShotPressuresResponse>>();
const armamentStateMap = new Map<string, Map<string, ShotArmamentResponse>>();
const munitionStateMap = new Map<string, Map<string, ShotMunitionResponse>>();
const manometerPressuresStateMap = new Map<string, Map<string, ShotManometerPressuresResponse>>();
const ipgPressuresStateMap = new Map<string, Map<string, ShotIpgPressuresResponse>>();

function defaultExecutionState(): ExecutionState {
  return getFixture<ExecutionState>('fixtures/execution', 'execution-state-fixture.json');
}

function defaultCountdownState(): SecurityCountdownState {
  return getFixture<SecurityCountdownState>('fixtures/execution', 'execution-security-countdown-fixture.json');
}

function defaultPlanningState(): PlanningState {
  return getFixture<PlanningState>('fixtures/execution', 'execution-planning-state-fixture.json');
}

function defaultReadinessState(): ProfilesReadinessState {
  return getFixture<ProfilesReadinessState>('fixtures/execution', 'execution-readiness-fixture.json');
}

function defaultJltPreparationState(): JltPreparationState {
  return getFixture<JltPreparationState>('fixtures/execution', 'execution-jlt-preparation-fixture.json');
}

function defaultJltShotDataState(): JltShotDataResponse {
  return getFixture<JltShotDataResponse>('fixtures/execution', 'execution-jlt-shot-data-fixture.json');
}

function cloneJltShotDataState(state: JltShotDataResponse): JltShotDataResponse {
  return structuredClone(state);
}

function getShotProgress(seriesId: string, shotId: string): { status: string } | null {
  const progress = getFixture<{
    series: Array<{ seriesId: string; shots: Array<{ shotId: string; status: string }> }>;
  }>('fixtures/execution', 'execution-progress-fixture.json');

  const series = progress?.series?.find((item) => item.seriesId === seriesId);
  const foundShot = series?.shots?.find((shot) => shot.shotId === shotId);
  if (foundShot) {
    return foundShot;
  }

  return { status: 'ACTIVE' };
}

function getOrCreateJltShotDataMap(fireTrialId: string): Map<string, JltShotDataResponse> {
  let state = jltShotDataStateMap.get(fireTrialId);

  if (!state) {
    state = new Map<string, JltShotDataResponse>();
    jltShotDataStateMap.set(fireTrialId, state);
  }

  return state;
}

function getExecutionProgressFixture(): {
  series: Array<{ seriesId: string; shots: Array<{ shotId: string; status: string; updatedAt: string }> }>;
} {
  return getFixture('fixtures/execution', 'execution-progress-fixture.json');
}

function resolveExecutionStatusForTrial(fireTrialId: string): ExecutionStatus {
  const trial = getTrialById(fireTrialId) as { status?: string } | null;

  switch (trial?.status) {
    case 'PLANNED':
    case 'PREPARED':
    case 'UNDER_REVIEW':
      return 'PLANNED';
    case 'STARTED':
      return 'STARTED';
    case 'IN_PROGRESS':
      return 'ACTIVE';
    case 'PAUSED':
      return 'PAUSED';
    case 'INTERRUPTED':
      return 'INTERRUPTED';
    case 'EXECUTED':
      return 'EXECUTED';
    case 'FINALIZING':
      return 'FINISHED';
    case 'CLOSED':
      return 'CLOSED';
    case 'CANCELLED':
      return 'CANCELED';
    case 'ANALYZING':
      return 'ANALYZING';
    default:
      return defaultExecutionState().status;
  }
}

function resolveActiveShotState(): Pick<ExecutionState, 'activeSeriesId' | 'activeShotId'> {
  const progress = getExecutionProgressFixture();

  for (const series of progress.series) {
    const activeShot = series.shots.find((shot) => shot.status === 'ACTIVE');
    if (activeShot) {
      return {
        activeSeriesId: series.seriesId,
        activeShotId: activeShot.shotId,
      };
    }
  }

  for (const series of progress.series) {
    const pendingShot = series.shots.find((shot) => shot.status === 'PENDING');
    if (pendingShot) {
      return {
        activeSeriesId: series.seriesId,
        activeShotId: pendingShot.shotId,
      };
    }
  }

  const lastSeries = progress.series[progress.series.length - 1] ?? null;
  const lastShot = lastSeries?.shots[lastSeries.shots.length - 1] ?? null;

  return {
    activeSeriesId: lastSeries?.seriesId ?? null,
    activeShotId: lastShot?.shotId ?? null,
  };
}

export function getExecutionState(fireTrialId: string): ExecutionState {
  const status = executionStatusOverrideMap.get(fireTrialId) ?? resolveExecutionStatusForTrial(fireTrialId);

  if (!executionStateMap.has(fireTrialId)) {
    const initial = {
      ...defaultExecutionState(),
      ...resolveActiveShotState(),
      status,
    };
    executionStateMap.set(fireTrialId, {
      ...initial,
      activeShootId: initial.activeShotId,
    });
  }

  const persisted = executionStateMap.get(fireTrialId);
  const state = persisted
    ? { ...persisted, status }
    : {
        ...defaultExecutionState(),
        ...resolveActiveShotState(),
        status,
      };

  executionStateMap.set(fireTrialId, state);

  return {
    ...state,
    activeShootId: state.activeShotId,
  };
}

export function setExecutionStatus(fireTrialId: string, status: ExecutionStatus, reason?: string): ExecutionState {
  const current = getExecutionState(fireTrialId);
  const updated: ExecutionState = { ...current, status, updatedAt: new Date().toISOString() };
  executionStateMap.set(fireTrialId, updated);
  executionStatusOverrideMap.set(fireTrialId, status);

  switch (status) {
    case 'STARTED':
      setTrialStatus(fireTrialId, 'STARTED');
      break;
    case 'ACTIVE':
    case 'IN_PROGRESS':
      setTrialStatus(fireTrialId, 'IN_PROGRESS');
      break;
    case 'PAUSED':
      setTrialStatus(fireTrialId, 'PAUSED');
      break;
    case 'INTERRUPTED':
      setTrialStatus(fireTrialId, 'INTERRUPTED', reason);
      break;
    case 'CANCELED':
      setTrialStatus(fireTrialId, 'CANCELLED', reason);
      break;
    case 'EXECUTED':
    case 'FINISHED':
      setTrialStatus(fireTrialId, 'EXECUTED');
      break;
  }

  return updated;
}

export function getCountdownState(fireTrialId: string): SecurityCountdownState {
  if (!countdownStateMap.has(fireTrialId)) {
    countdownStateMap.set(fireTrialId, { ...defaultCountdownState() });
  }
  return countdownStateMap.get(fireTrialId) ?? defaultCountdownState();
}

export function updateCountdownState(
  fireTrialId: string,
  action: CountdownAction,
  durationSeconds?: number,
): SecurityCountdownState {
  const now = new Date();
  let state = getCountdownState(fireTrialId);

  switch (action) {
    case 'START': {
      const secs = durationSeconds ?? 30;
      state = {
        status: 'ACTIVE',
        targetEndTime: new Date(now.getTime() + secs * 1000).toISOString(),
        remainingSeconds: secs,
      };
      break;
    }
    case 'PAUSE':
      state = { ...state, status: 'PAUSED' };
      break;
    case 'RESUME':
      state = { ...state, status: 'ACTIVE' };
      break;
    case 'UPDATE_DURATION': {
      const secs = durationSeconds ?? 30;
      state = {
        ...state,
        targetEndTime: new Date(now.getTime() + secs * 1000).toISOString(),
        remainingSeconds: secs,
      };
      break;
    }
  }

  countdownStateMap.set(fireTrialId, state);
  return state;
}

export function getPlanningState(fireTrialId: string): PlanningState {
  if (!planningStateMap.has(fireTrialId)) {
    planningStateMap.set(fireTrialId, { ...defaultPlanningState() });
  }
  return planningStateMap.get(fireTrialId) ?? defaultPlanningState();
}

export function approvePlanning(fireTrialId: string, approved: boolean): void {
  const current = getPlanningState(fireTrialId);
  planningStateMap.set(fireTrialId, {
    ...current,
    isApprovedByClient: approved,
    version: current.version + 1,
    updatedAt: new Date().toISOString(),
  });
}

export function bumpPlanningVersion(fireTrialId: string): void {
  const current = getPlanningState(fireTrialId);
  planningStateMap.set(fireTrialId, {
    ...current,
    isApprovedByClient: false,
    version: current.version + 1,
    updatedAt: new Date().toISOString(),
  });
}

export function getReadiness(fireTrialId: string): ProfilesReadinessState {
  if (!readinessStateMap.has(fireTrialId)) {
    readinessStateMap.set(fireTrialId, JSON.parse(JSON.stringify(defaultReadinessState())));
  }
  return readinessStateMap.get(fireTrialId) ?? defaultReadinessState();
}

export function setSeriesProfileReadiness(
  fireTrialId: string,
  profile: ExecutionProfile,
  seriesId: string,
  isReady: boolean,
  observations?: string,
): SeriesReadinessItem {
  const state = getReadiness(fireTrialId);
  let profileItem = state.profilesReadiness.find((p) => p.profile === profile);
  if (!profileItem) {
    profileItem = { profile, seriesReadiness: [] };
    state.profilesReadiness.push(profileItem);
  }
  const sIdx = profileItem.seriesReadiness.findIndex((s) => s.seriesId === seriesId);
  const updatedSeriesItem: SeriesReadinessItem = { seriesId, isReady, observations };
  if (sIdx >= 0) {
    profileItem.seriesReadiness[sIdx] = updatedSeriesItem;
  } else {
    profileItem.seriesReadiness.push(updatedSeriesItem);
  }
  readinessStateMap.set(fireTrialId, state);
  return updatedSeriesItem;
}

export function getJltPreparation(fireTrialId: string, _seriesId: string): JltPreparationState {
  if (!jltPreparationStateMap.has(fireTrialId)) {
    jltPreparationStateMap.set(fireTrialId, structuredClone(defaultJltPreparationState()));
  }
  const state = jltPreparationStateMap.get(fireTrialId) ?? defaultJltPreparationState();
  return structuredClone(state);
}

export function setJltReadiness(
  fireTrialId: string,
  sanitaryServicesReady: boolean,
  securityReady: boolean,
  vesselReady: boolean,
  observations?: string | null,
): JltReadinessItem {
  const current = getJltPreparation(fireTrialId, '');
  const updated: JltPreparationState = {
    ...current,
    jltReadiness: {
      sanitaryServicesReady,
      securityReady,
      vesselReady,
      observations: observations ?? null,
    },
  };

  const allTechnicalReady = Object.values(updated.technicalUnitsReadiness).every((flag) => !!flag?.isReady);
  updated.seriesIsReadyForExecution =
    updated.jltReadiness.sanitaryServicesReady &&
    updated.jltReadiness.securityReady &&
    updated.jltReadiness.vesselReady &&
    allTechnicalReady;

  jltPreparationStateMap.set(fireTrialId, updated);
  return updated.jltReadiness;
}

export function selectActiveShot(fireTrialId: string, shotId: string): void {
  const current = getExecutionState(fireTrialId);
  executionStateMap.set(fireTrialId, {
    ...current,
    activeShotId: shotId,
    activeShootId: shotId,
    updatedAt: new Date().toISOString(),
  });
}

export function registerFireShot(fireTrialId: string): void {
  const current = getExecutionState(fireTrialId);
  executionStateMap.set(fireTrialId, {
    ...current,
    updatedAt: new Date().toISOString(),
  });
}

export function getShotMetcmExecutionState(
  fireTrialId: string,
  seriesId: string,
  shotId: string,
): { status: string; updatedAt: string } | null {
  const trial = getTrialById(fireTrialId);
  if (!trial) return null;

  const progress = getExecutionProgressFixture();
  const series = progress.series.find((item) => item.seriesId === seriesId);
  return series?.shots.find((shot) => shot.shotId === shotId) ?? null;
}

export function getJltShotData(fireTrialId: string, seriesId: string, shotId: string): JltShotDataResponse {
  const state = getOrCreateJltShotDataMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;
  const current = state.get(key);

  if (!current) {
    const initial = cloneJltShotDataState(defaultJltShotDataState());
    state.set(key, initial);
    return cloneJltShotDataState(initial);
  }

  return cloneJltShotDataState(current);
}

export function setJltShotData(
  fireTrialId: string,
  seriesId: string,
  shotId: string,
  payload: JltShotDataPayload,
): JltShotDataResponse {
  const shotProgress = getShotProgress(seriesId, shotId);
  if (!shotProgress) {
    throw new Error('SHOT_NOT_FOUND');
  }

  if (shotProgress.status !== 'ACTIVE' && shotProgress.status !== 'FIRED') {
    throw new Error('SHOT_NOT_EDITABLE');
  }

  const state = getOrCreateJltShotDataMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;
  const updated = cloneJltShotDataState({
    jltData: {
      jet: payload.jet,
      pieceOperator: payload.pieceOperator,
      attackDistance: payload.attackDistance,
      attackDistanceUnit: payload.attackDistanceUnit,
      recoilDistance: payload.recoilDistance,
      recoilDistanceUnit: payload.recoilDistanceUnit,
      observations: payload.observations ?? null,
    },
  });

  state.set(key, updated);
  return cloneJltShotDataState(updated);
}

function defaultVelocitiesState(): ShotVelocitiesResponse {
  return getFixture<ShotVelocitiesResponse>('fixtures/execution', 'execution-velocities-fixture.json');
}

function cloneVelocitiesState(state: ShotVelocitiesResponse): ShotVelocitiesResponse {
  return structuredClone(state);
}

function getOrCreateVelocitiesMap(fireTrialId: string): Map<string, ShotVelocitiesResponse> {
  let state = velocitiesStateMap.get(fireTrialId);
  if (!state) {
    state = new Map<string, ShotVelocitiesResponse>();
    velocitiesStateMap.set(fireTrialId, state);
  }
  return state;
}

export function getShotVelocities(fireTrialId: string, seriesId: string, shotId: string): ShotVelocitiesResponse {
  const state = getOrCreateVelocitiesMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;
  const current = state.get(key);

  if (!current) {
    const initial = cloneVelocitiesState(defaultVelocitiesState());
    state.set(key, initial);
    return cloneVelocitiesState(initial);
  }

  return cloneVelocitiesState(current);
}

export function setShotVelocity(
  fireTrialId: string,
  seriesId: string,
  shotId: string,
  payload: ShotVelocityItem[],
): ShotVelocitiesResponse {
  const shotProgress = getShotProgress(seriesId, shotId);
  if (!shotProgress) {
    throw new Error('SHOT_NOT_FOUND');
  }

  if (shotProgress.status !== 'ACTIVE' && shotProgress.status !== 'FIRED') {
    throw new Error('SHOT_NOT_EDITABLE');
  }

  const state = getOrCreateVelocitiesMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;
  const updated: ShotVelocitiesResponse = {
    velocities: payload.map((v) => ({
      radarDopplerId: v.radarDopplerId ?? null,
      antennaId: v.antennaId ?? null,
      initialVelocity: v.initialVelocity ?? null,
      initialVelocityUnit: v.initialVelocityUnit ?? 'M_S',
      softwareUncertainty: v.softwareUncertainty ?? null,
      softwareUncertaintyUnit: v.softwareUncertaintyUnit ?? 'M_S',
      cadence: v.cadence ?? null,
      cadenceUnit: v.cadenceUnit ?? 'SPM',
      velocityLoss: v.velocityLoss ?? null,
      velocityLossUnit: v.velocityLossUnit ?? 'M_S',
      observations: v.observations ?? null,
    })),
  };

  state.set(key, updated);
  return cloneVelocitiesState(updated);
}

// ==========================================
// DATA ENTRY - WIDGET 5 PRESSURES
// ==========================================

function defaultPressuresState(): ShotPressuresResponse {
  return getFixture<ShotPressuresResponse>('fixtures/execution', 'execution-pressures-fixture.json');
}

function clonePressuresState(state: ShotPressuresResponse): ShotPressuresResponse {
  return structuredClone(state);
}

function getOrCreatePressuresMap(fireTrialId: string): Map<string, ShotPressuresResponse> {
  let state = pressuresStateMap.get(fireTrialId);
  if (!state) {
    state = new Map<string, ShotPressuresResponse>();
    pressuresStateMap.set(fireTrialId, state);
  }
  return state;
}

export function getShotPressures(fireTrialId: string, seriesId: string, shotId: string): ShotPressuresResponse {
  const state = getOrCreatePressuresMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;
  const current = state.get(key);

  if (!current) {
    const initial = clonePressuresState(defaultPressuresState());
    state.set(key, initial);
    return clonePressuresState(initial);
  }

  return clonePressuresState(current);
}

export function setShotPressure(
  fireTrialId: string,
  seriesId: string,
  shotId: string,
  payload: ShotPressuresResponse | ShotPiezoPressureItem[],
): ShotPressuresResponse {
  const shotProgress = getShotProgress(seriesId, shotId);
  if (!shotProgress) {
    throw new Error('SHOT_NOT_FOUND');
  }

  if (shotProgress.status !== 'ACTIVE' && shotProgress.status !== 'FIRED') {
    throw new Error('SHOT_NOT_EDITABLE');
  }

  const state = getOrCreatePressuresMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;

  let updated: ShotPressuresResponse;
  if (Array.isArray(payload)) {
    updated = {
      piezoPressures: payload,
    };
  } else {
    updated = {
      timesData: payload.timesData
        ? {
            actionTime: payload.timesData.actionTime ?? null,
            actionTimeUnit: payload.timesData.actionTimeUnit ?? 'MS',
            delayTime: payload.timesData.delayTime ?? null,
            delayTimeUnit: payload.timesData.delayTimeUnit ?? 'MS',
            observations: payload.timesData.observations ?? null,
          }
        : undefined,
      piezoPressures: (payload.piezoPressures ?? []).map((entry) => ({
        position: entry.position,
        piezoelectricSensorId: entry.piezoelectricSensorId ?? null,
        amplifierId: entry.amplifierId ?? null,
        dataAcquisitionSystemId: entry.dataAcquisitionSystemId ?? null,
        maxPressure: entry.maxPressure ?? null,
        maxPressureUnit: entry.maxPressureUnit ?? 'BAR',
        observations: entry.observations ?? null,
      })),
      differentialPressureData: payload.differentialPressureData
        ? {
            positiveDifferentialPressure: payload.differentialPressureData.positiveDifferentialPressure ?? null,
            positiveDifferentialPressureUnit:
              payload.differentialPressureData.positiveDifferentialPressureUnit ?? 'BAR',
            negativeDifferentialPressure: payload.differentialPressureData.negativeDifferentialPressure ?? null,
            negativeDifferentialPressureUnit:
              payload.differentialPressureData.negativeDifferentialPressureUnit ?? 'BAR',
            observations: payload.differentialPressureData.observations ?? null,
          }
        : undefined,
    };
  }

  state.set(key, updated);
  return clonePressuresState(updated);
}

// ── SHOT ARMAMENT tipos y store ───────────────────────────────────────────

export interface ArmamentEquipmentItem {
  id?: number;
  tag?: string;
  serialNumber?: string;
  denominationId?: number;
  denominationName?: string;
  modelName?: string;
}

export interface ShotArmamentData {
  weapon?: ArmamentEquipmentItem | null;
  tube?: ArmamentEquipmentItem | null;
  observations?: string | null;
}

export interface ShotArmamentResponse {
  armamentData?: ShotArmamentData;
}

export interface ArmamentBulkConfigurationRequest {
  assignedSeriesIds: string[];
  weaponId?: number | null;
  tubeId?: number | null;
  observations?: string | null;
}

function defaultArmamentState(): ShotArmamentResponse {
  return getFixture<ShotArmamentResponse>('fixtures/execution', 'execution-armament-fixture.json');
}

function cloneArmamentState(state: ShotArmamentResponse): ShotArmamentResponse {
  return structuredClone(state);
}

function getOrCreateArmamentMap(fireTrialId: string): Map<string, ShotArmamentResponse> {
  let state = armamentStateMap.get(fireTrialId);
  if (!state) {
    state = new Map<string, ShotArmamentResponse>();
    armamentStateMap.set(fireTrialId, state);
  }
  return state;
}

export function getShotArmament(fireTrialId: string, seriesId: string, shotId: string): ShotArmamentResponse {
  const state = getOrCreateArmamentMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;
  const current = state.get(key);

  if (!current) {
    const initial = cloneArmamentState(defaultArmamentState());
    state.set(key, initial);
    return cloneArmamentState(initial);
  }

  return cloneArmamentState(current);
}

export function setShotArmament(
  fireTrialId: string,
  seriesId: string,
  shotId: string,
  payload: { weaponId?: number | null; tubeId?: number | null; observations?: string | null },
): ShotArmamentResponse {
  const shotProgress = getShotProgress(seriesId, shotId);
  if (!shotProgress) {
    throw new Error('SHOT_NOT_FOUND');
  }

  if (shotProgress.status !== 'ACTIVE' && shotProgress.status !== 'FIRED') {
    throw new Error('SHOT_NOT_EDITABLE');
  }

  const state = getOrCreateArmamentMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;
  const current = state.get(key) ?? defaultArmamentState();

  const weapon: ArmamentEquipmentItem | null = payload.weaponId
    ? {
        id: payload.weaponId,
        tag: `IT-000${payload.weaponId}`,
        serialNumber: `SN-W-${payload.weaponId}`,
        denominationId: payload.weaponId,
        denominationName: `ARMA ${payload.weaponId}`,
        modelName: 'M1',
      }
    : null;

  const tube: ArmamentEquipmentItem | null = payload.tubeId
    ? {
        id: payload.tubeId,
        tag: `IT-000${payload.tubeId}`,
        serialNumber: `SN-T-${payload.tubeId}`,
        denominationId: payload.tubeId,
        denominationName: `TUBO ${payload.tubeId}`,
        modelName: 'M1',
      }
    : null;

  const updated: ShotArmamentResponse = {
    armamentData: {
      weapon: payload.weaponId !== undefined ? weapon : (current.armamentData?.weapon ?? null),
      tube: payload.tubeId !== undefined ? tube : (current.armamentData?.tube ?? null),
      observations:
        payload.observations !== undefined ? payload.observations : (current.armamentData?.observations ?? null),
    },
  };

  state.set(key, updated);
  return cloneArmamentState(updated);
}

export function applyArmamentBulkConfiguration(fireTrialId: string, payload: ArmamentBulkConfigurationRequest): void {
  if (
    payload.assignedSeriesIds.length === 0 ||
    new Set(payload.assignedSeriesIds).size !== payload.assignedSeriesIds.length ||
    (payload.weaponId === undefined && payload.tubeId === undefined && payload.observations === undefined)
  ) {
    throw new Error('INVALID_ARMAMENT_BULK_CONFIGURATION');
  }

  const progress = getExecutionProgressFixture();
  const state = getOrCreateArmamentMap(fireTrialId);
  const assignedSeries = payload.assignedSeriesIds.map((seriesId) => {
    const series = progress.series.find((item) => item.seriesId === seriesId);
    if (!series) throw new Error('SERIES_NOT_FOUND');
    return series;
  });

  const weapon: ArmamentEquipmentItem | null = payload.weaponId
    ? {
        id: payload.weaponId,
        tag: `IT-000${payload.weaponId}`,
        serialNumber: `SN-W-${payload.weaponId}`,
        denominationId: payload.weaponId,
        denominationName: `ARMA ${payload.weaponId}`,
        modelName: 'M1',
      }
    : null;

  const tube: ArmamentEquipmentItem | null = payload.tubeId
    ? {
        id: payload.tubeId,
        tag: `IT-000${payload.tubeId}`,
        serialNumber: `SN-T-${payload.tubeId}`,
        denominationId: payload.tubeId,
        denominationName: `TUBO ${payload.tubeId}`,
        modelName: 'M1',
      }
    : null;

  const updates: Array<{ key: string; value: ShotArmamentResponse }> = [];
  for (const series of assignedSeries) {
    for (const shot of series.shots) {
      if (shot.status !== 'FIRED') {
        const key = `${series.seriesId}|${shot.shotId}`;
        const current = state.get(key) ?? defaultArmamentState();
        updates.push({
          key,
          value: {
            armamentData: {
              weapon: payload.weaponId !== undefined ? weapon : (current.armamentData?.weapon ?? null),
              tube: payload.tubeId !== undefined ? tube : (current.armamentData?.tube ?? null),
              observations:
                payload.observations !== undefined
                  ? payload.observations
                  : (current.armamentData?.observations ?? null),
            },
          },
        });
      }
    }
  }

  for (const update of updates) state.set(update.key, update.value);
}

// ── SHOT MUNITION tipos y store (Widget 20) ────────────────────────────────

export interface ShotMunitionIdentificationData {
  denominationId?: string | null;
  batch?: string | null;
  clientNumber?: string | null;
  fuseWorkingModeId?: string | null;
  fuseGraduation?: number | null;
  fuseGraduationUnit?: string | null;
  loadingZone?: string | null;
  modules?: number | null;
  observations?: string | null;
}

export interface ShotMunitionWeightData {
  balanceId?: number | null;
  weight?: number | null;
  weightUnit?: string | null;
  weightAdded?: number | null;
  weightAddedUnit?: string | null;
  weightRemoved?: number | null;
  weightRemovedUnit?: string | null;
  weighingDateTime?: string | null;
  weighingRange?: string | null;
  observations?: string | null;
}

export interface ShotMunitionConditioningData {
  climaticChamberId?: number | null;
  chamberEntryDateTime?: string | null;
  chamberExitDateTime?: string | null;
  temperature?: number | null;
  temperatureUnit?: string | null;
  temperatureReadOnly?: boolean;
  programmedTemperature?: number | null;
  programmedTemperatureUnit?: string | null;
  chamberTime?: string | null;
  observations?: string | null;
}

export interface ShotMunitionComponent {
  componentId: string;
  identificationData?: ShotMunitionIdentificationData | null;
  weightData?: ShotMunitionWeightData[] | null;
  conditioningData?: ShotMunitionConditioningData | null;
}

export interface ShotMunitionResponse {
  calibryCalculation?: CalibryCalculation | null;
  munitionData: ShotMunitionComponent[];
}

export interface ShotMunitionRequest {
  components: ShotMunitionComponent[];
}

export interface MunitionConditioningBulkConfigurationRequest {
  assignedShotIds: string[];
  components: Array<{
    componentId: string;
    conditioningData: Partial<
      Pick<
        ShotMunitionConditioningData,
        'climaticChamberId' | 'chamberEntryDateTime' | 'chamberExitDateTime' | 'observations'
      >
    >;
  }>;
}

export interface MunitionConditioningBulkConfigurationResponse {
  updatedShotIds: string[];
}

function defaultMunitionState(): ShotMunitionResponse {
  return getFixture<ShotMunitionResponse>('fixtures/execution', 'execution-munition-fixture.json');
}

function cloneMunitionState(state: ShotMunitionResponse): ShotMunitionResponse {
  return structuredClone(state);
}

function getOrCreateMunitionMap(fireTrialId: string): Map<string, ShotMunitionResponse> {
  let state = munitionStateMap.get(fireTrialId);
  if (!state) {
    state = new Map<string, ShotMunitionResponse>();
    munitionStateMap.set(fireTrialId, state);
  }
  return state;
}

export function getShotMunition(fireTrialId: string, seriesId: string, shotId: string): ShotMunitionResponse {
  const state = getOrCreateMunitionMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;
  const current = state.get(key);

  if (!current) {
    const initial = cloneMunitionState(defaultMunitionState());
    if (shotId === 'disparo-2' || shotId === '3fa85f64-5717-4562-b3fc-2c963f66bfa2') {
      for (const comp of initial.munitionData) {
        if (comp.weightData) {
          comp.weightData = comp.weightData.filter((w) => w.balanceId === 21032);
        }
      }
    } else if (shotId === 'disparo-3' || shotId === '3fa85f64-5717-4562-b3fc-2c963f66bfa3') {
      for (const comp of initial.munitionData) {
        if (comp.weightData) {
          comp.weightData = comp.weightData.filter((w) => w.balanceId === 21031);
        }
      }
    }
    state.set(key, initial);
    const response = cloneMunitionState(initial);
    response.calibryCalculation = getCalibryCalculation(
      fireTrialId,
      response.calibryCalculation ?? { status: 'NO_DATA', calculatedAt: null, error: null },
      'CET_ACON_MUNI',
    );
    return response;
  }

  const response = cloneMunitionState(current);
  response.calibryCalculation = getCalibryCalculation(
    fireTrialId,
    response.calibryCalculation ?? { status: 'NO_DATA', calculatedAt: null, error: null },
    'CET_ACON_MUNI',
  );
  return response;
}

export function setShotMunition(
  fireTrialId: string,
  seriesId: string,
  shotId: string,
  payload: ShotMunitionRequest,
): ShotMunitionResponse {
  const shotProgress = getShotProgress(seriesId, shotId);
  if (!shotProgress) {
    throw new Error('SHOT_NOT_FOUND');
  }

  if (shotProgress.status !== 'ACTIVE' && shotProgress.status !== 'FIRED' && shotProgress.status !== 'PENDING') {
    throw new Error('SHOT_NOT_EDITABLE');
  }

  const state = getOrCreateMunitionMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;
  const previous = state.get(key) ?? cloneMunitionState(defaultMunitionState());

  const updated: ShotMunitionResponse = {
    calibryCalculation: { status: 'PENDING', calculatedAt: null, error: null },
    munitionData: (payload.components || []).map((comp) => {
      const previousConditioning = previous.munitionData.find(
        (item) => item.componentId === comp.componentId,
      )?.conditioningData;
      const hasWritableTemperature = comp.conditioningData?.temperature !== undefined;
      return {
        componentId: comp.componentId,
        identificationData: comp.identificationData ?? null,
        weightData: Array.isArray(comp.weightData)
          ? comp.weightData.map((w: ShotMunitionWeightData) => ({
              ...w,
              weighingRange: w.weighingRange ?? (w.balanceId === 21032 ? '0 - 2000' : '0 - 500'),
            }))
          : null,
        conditioningData: comp.conditioningData
          ? {
              ...comp.conditioningData,
              temperature: hasWritableTemperature
                ? comp.conditioningData.temperature
                : (previousConditioning?.temperature ?? 20),
              temperatureUnit:
                comp.conditioningData.temperatureUnit ?? previousConditioning?.temperatureUnit ?? 'CELSIUS',
              temperatureReadOnly: hasWritableTemperature ? false : (previousConditioning?.temperatureReadOnly ?? true),
              programmedTemperature: previousConditioning?.programmedTemperature ?? 21,
              programmedTemperatureUnit: previousConditioning?.programmedTemperatureUnit ?? 'CELSIUS',
              chamberTime: previousConditioning?.chamberTime ?? '02:30:00',
            }
          : null,
      };
    }),
  };

  invalidateCalibryCalculation(fireTrialId, 'CET_ACON_MUNI');
  updated.calibryCalculation = getCalibryCalculation(fireTrialId, updated.calibryCalculation, 'CET_ACON_MUNI');
  state.set(key, updated);
  return cloneMunitionState(updated);
}

export function applyMunitionConditioningBulkConfiguration(
  fireTrialId: string,
  payload: MunitionConditioningBulkConfigurationRequest,
): MunitionConditioningBulkConfigurationResponse {
  if (
    payload.assignedShotIds.length === 0 ||
    new Set(payload.assignedShotIds).size !== payload.assignedShotIds.length ||
    payload.components.length === 0 ||
    new Set(payload.components.map(({ componentId }) => componentId)).size !== payload.components.length ||
    payload.components.some(({ conditioningData }) => Object.keys(conditioningData).length === 0)
  ) {
    throw new Error('INVALID_MUNITION_BULK_CONFIGURATION');
  }

  const progress = getExecutionProgressFixture();
  const state = getOrCreateMunitionMap(fireTrialId);
  const updates: Array<{ key: string; value: ShotMunitionResponse }> = [];

  for (const shotId of payload.assignedShotIds) {
    const series = progress.series.find((item) => item.shots.some((shot) => shot.shotId === shotId));
    if (!series) throw new Error('SHOT_NOT_FOUND');

    const key = `${series.seriesId}|${shotId}`;
    const current = state.get(key) ?? cloneMunitionState(defaultMunitionState());
    const munitionData = current.munitionData.map((component) => {
      const configuration =
        payload.components.find((item) => item.componentId === component.componentId) ??
        (payload.components.length === 1 ? payload.components[0] : undefined);
      if (!configuration) return component;

      const conditioningData = { ...(component.conditioningData ?? {}), ...configuration.conditioningData };
      if (
        'chamberEntryDateTime' in configuration.conditioningData ||
        'chamberExitDateTime' in configuration.conditioningData
      ) {
        const entry = conditioningData.chamberEntryDateTime;
        const exit = conditioningData.chamberExitDateTime;
        if (entry && exit) {
          const durationSeconds = Math.floor((Date.parse(exit) - Date.parse(entry)) / 1000);
          if (!Number.isFinite(durationSeconds) || durationSeconds < 0) {
            throw new Error('INVALID_MUNITION_BULK_CONFIGURATION');
          }
          const hours = Math.floor(durationSeconds / 3600);
          const minutes = Math.floor((durationSeconds % 3600) / 60);
          const seconds = durationSeconds % 60;
          conditioningData.chamberTime = [hours, minutes, seconds]
            .map((part) => String(part).padStart(2, '0'))
            .join(':');
        } else {
          conditioningData.chamberTime = null;
        }
      }

      return { ...component, conditioningData };
    });

    if (
      payload.components.length > 1 &&
      payload.components.some(
        ({ componentId }) => !current.munitionData.some((item) => item.componentId === componentId),
      )
    ) {
      throw new Error('INVALID_MUNITION_BULK_CONFIGURATION');
    }

    updates.push({ key, value: { ...current, munitionData } });
  }

  for (const update of updates) state.set(update.key, update.value);
  invalidateCalibryCalculation(fireTrialId, 'CET_ACON_MUNI');

  return { updatedShotIds: [...payload.assignedShotIds] };
}

// ── SHOT MANOMETER PRESSURES tipos y store (Widget 21) ───────────────────────

export interface ShotManometerPressures {
  pressureGaugeId?: number | null;
  curveId?: number | null;
  crusherId?: number | null;
  probeId?: number | null;
  h1?: number | null;
  h1Unit?: string | null;
  h2?: number | null;
  h2Unit?: string | null;
  h3?: number | null;
  h3Unit?: string | null;
  h4?: number | null;
  h4Unit?: string | null;
  h5?: number | null;
  h5Unit?: string | null;
  observations?: string | null;
  averageHeight?: number | null;
  averageHeightUnit?: string | null;
  pressure?: number | null;
  pressureUnit?: string | null;
}

export interface ShotManometerPressuresResponse {
  calibryCalculation?: CalibryCalculation | null;
  manometerPressuresData?: ShotManometerPressures[] | null;
}

export type ShotManometerPressuresRequest = Array<
  Omit<ShotManometerPressures, 'averageHeight' | 'averageHeightUnit' | 'pressure' | 'pressureUnit'>
>;

function defaultManometerPressuresState(): ShotManometerPressuresResponse {
  return getFixture<ShotManometerPressuresResponse>('fixtures/execution', 'execution-manometer-pressures-fixture.json');
}

function cloneManometerPressuresState(state: ShotManometerPressuresResponse): ShotManometerPressuresResponse {
  return structuredClone(state);
}

function getOrCreateManometerPressuresMap(fireTrialId: string): Map<string, ShotManometerPressuresResponse> {
  let state = manometerPressuresStateMap.get(fireTrialId);
  if (!state) {
    state = new Map<string, ShotManometerPressuresResponse>();
    manometerPressuresStateMap.set(fireTrialId, state);
  }
  return state;
}

export function getShotManometerPressures(
  fireTrialId: string,
  seriesId: string,
  shotId: string,
): ShotManometerPressuresResponse {
  const state = getOrCreateManometerPressuresMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;
  const current = state.get(key);

  if (!current) {
    const initial = cloneManometerPressuresState(defaultManometerPressuresState());
    state.set(key, initial);
    const response = cloneManometerPressuresState(initial);
    response.calibryCalculation = getCalibryCalculation(
      fireTrialId,
      response.calibryCalculation ?? { status: 'NO_DATA', calculatedAt: null, error: null },
      'CET_PRES_MAN',
    );
    return response;
  }

  const response = cloneManometerPressuresState(current);
  response.calibryCalculation = getCalibryCalculation(
    fireTrialId,
    response.calibryCalculation ?? { status: 'NO_DATA', calculatedAt: null, error: null },
    'CET_PRES_MAN',
  );
  return response;
}

export function setShotManometerPressures(
  fireTrialId: string,
  seriesId: string,
  shotId: string,
  payload: ShotManometerPressuresRequest,
): ShotManometerPressuresResponse {
  const shotProgress = getShotProgress(seriesId, shotId);
  if (!shotProgress) {
    throw new Error('SHOT_NOT_FOUND');
  }

  if (shotProgress.status !== 'ACTIVE' && shotProgress.status !== 'FIRED') {
    throw new Error('SHOT_NOT_EDITABLE');
  }

  const state = getOrCreateManometerPressuresMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;

  const updated: ShotManometerPressuresResponse = {
    calibryCalculation: { status: 'PENDING', calculatedAt: null, error: null },
    manometerPressuresData: payload.map((entry) => ({
      pressureGaugeId: entry.pressureGaugeId ?? null,
      curveId: entry.curveId ?? null,
      crusherId: entry.crusherId ?? null,
      probeId: entry.probeId ?? null,
      h1: entry.h1 ?? null,
      h1Unit: entry.h1Unit ?? 'UM',
      h2: entry.h2 ?? null,
      h2Unit: entry.h2Unit ?? 'UM',
      h3: entry.h3 ?? null,
      h3Unit: entry.h3Unit ?? 'UM',
      h4: entry.h4 ?? null,
      h4Unit: entry.h4Unit ?? 'UM',
      h5: entry.h5 ?? null,
      h5Unit: entry.h5Unit ?? 'UM',
      observations: entry.observations ?? null,
    })),
  };

  invalidateCalibryCalculation(fireTrialId, 'CET_PRES_MAN');
  state.set(key, updated);
  return cloneManometerPressuresState(updated);
}

// ── SHOTJLTMAO ───────────────────────────────────────────────────

export interface ShotJltMao {
  numericFiringTable?: string | null;
  lineOfFireOrientation?: number | null;
  lineOfFireOrientationUnit?: string | null;
  picketId?: number | null;
  shootingAngleReadOnly?: boolean;
  lineOfFireOrientationReadOnly?: boolean;
  fuseGraduationReadOnly?: boolean;
  theoreticalInitialVelocity?: number | null;
  theoreticalInitialVelocityUnit?: string | null;
  plannedImpactDistance?: number | null;
  plannedImpactDistanceUnit?: string | null;
  tabularDrift?: number | null;
  tabularDriftUnit?: string | null;
  theoreticalFlightTime?: number | null;
  theoreticalFlightTimeUnit?: string | null;
  angularDifference?: number | null;
  angularDifferenceUnit?: string | null;
  shootingAngle?: number | null;
  shootingAngleUnit?: string | null;
  fuseGraduation?: number | null;
  fuseGraduationUnit?: string | null;
  functioningHeight?: number | null;
  functioningHeightUnit?: string | null;
  functioningDistance?: number | null;
  functioningDistanceUnit?: string | null;
  observations?: string | null;
}

export type ShotJltMaoRequest = ShotJltMao;

export interface ShotJltMaoResponse {
  jltMaoData?: ShotJltMao | null;
  calibryCalculation?: CalibryCalculation | null;
  calibryResult?: {
    picketBearing: number;
    picketBearingUnit: string;
    calculatedAngularDifference: number | null;
    calculatedAngularDifferenceUnit: string | null;
    actualLineOfFireOrientation: number | null;
    actualLineOfFireOrientationUnit: string | null;
  } | null;
}

export interface JltMaoBulkConfigurationRequest extends ShotJltMao {
  assignedShotIds: string[];
}

export interface JltMaoBulkConfigurationResponse {
  updatedShotIds: string[];
}

const jltMaoDataStateMap = new Map<string, Map<string, ShotJltMaoResponse>>();

function defaultShotJltMaoState(): ShotJltMaoResponse {
  return getFixture<ShotJltMaoResponse>('fixtures/execution', 'execution-jlt-mao-fixture.json') ?? {};
}

function cloneShotJltMaoState(state: ShotJltMaoResponse): ShotJltMaoResponse {
  return structuredClone(state);
}

function getOrCreateShotJltMaoMap(fireTrialId: string): Map<string, ShotJltMaoResponse> {
  let state = jltMaoDataStateMap.get(fireTrialId);
  if (!state) {
    state = new Map<string, ShotJltMaoResponse>();
    jltMaoDataStateMap.set(fireTrialId, state);
  }
  return state;
}

export function getShotJltMao(fireTrialId: string, seriesId: string, shotId: string): ShotJltMaoResponse {
  if (!getShotProgress(seriesId, shotId)) throw new Error('SHOT_NOT_FOUND');
  const state = getOrCreateShotJltMaoMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;
  const current = state.get(key);

  if (!current) {
    const initial = cloneShotJltMaoState(defaultShotJltMaoState());
    state.set(key, initial);
    return resolveShotJltMao(fireTrialId, seriesId, shotId, initial);
  }

  return resolveShotJltMao(fireTrialId, seriesId, shotId, current);
}

function resolveShotJltMao(
  fireTrialId: string,
  seriesId: string,
  shotId: string,
  current: ShotJltMaoResponse,
): ShotJltMaoResponse {
  const response = cloneShotJltMaoState(current);
  const data = response.jltMaoData ?? {};
  data.picketId = data.picketId ?? 21250;
  const conditions = projectConditions(
    getFixture<{
      units?: Record<string, string>;
      series: {
        seriesId: string;
        shots: {
          shotId: string;
          orientation?: number | null;
          orientationUnit?: string;
          angle?: number | null;
          angleUnit?: string;
        }[];
      }[];
    }>('fixtures/trial-planning', 'shooting-conditions-fixture.json'),
    getAcceptedChanges(fireTrialId, 'SHOT_CONDITIONS'),
  );
  const planned = conditions.series
    .find((series) => series.seriesId === seriesId)
    ?.shots.find((shot) => shot.shotId === shotId);
  data.lineOfFireOrientationReadOnly =
    (data.lineOfFireOrientation === null || data.lineOfFireOrientation === undefined) &&
    planned?.orientation !== null &&
    planned?.orientation !== undefined;
  if (data.lineOfFireOrientationReadOnly) {
    data.lineOfFireOrientation = planned?.orientation;
    data.lineOfFireOrientationUnit = planned?.orientationUnit ?? conditions.units?.['orientation'] ?? 'MILS';
  }
  data.shootingAngleReadOnly =
    (data.shootingAngle === null || data.shootingAngle === undefined) &&
    planned?.angle !== null &&
    planned?.angle !== undefined;
  if (data.shootingAngleReadOnly) {
    data.shootingAngle = planned?.angle;
    data.shootingAngleUnit = planned?.angleUnit ?? conditions.units?.['angle'] ?? 'MILS';
  }
  const fuse = getShotMunition(fireTrialId, seriesId, shotId).munitionData?.find(
    (component) =>
      component.identificationData?.fuseGraduation !== null &&
      component.identificationData?.fuseGraduation !== undefined,
  )?.identificationData;
  data.fuseGraduationReadOnly =
    (data.fuseGraduation === null || data.fuseGraduation === undefined) &&
    fuse?.fuseGraduation !== null &&
    fuse?.fuseGraduation !== undefined;
  if (data.fuseGraduationReadOnly) {
    data.fuseGraduation = fuse?.fuseGraduation;
    data.fuseGraduationUnit = fuse?.fuseGraduationUnit ?? 'S';
  }
  response.jltMaoData = data;
  response.calibryCalculation = getCalibryCalculation(
    fireTrialId,
    {
      status: 'UP_TO_DATE',
      calculatedAt: null,
      error: null,
    },
    'CET_MAO',
  );
  response.calibryResult = null;
  if (response.calibryCalculation.status === 'UP_TO_DATE') {
    const bearing = 3054.652735081932;
    const toMils = (value: number, unit: string | null | undefined) =>
      unit === 'DEGREES' ? value * (6400 / 360) : unit === 'RAD' ? value * (3200 / Math.PI) : value;
    const olt = data.lineOfFireOrientation;
    const difference = data.angularDifference;
    const hasOlt = olt !== null && olt !== undefined;
    const hasDifference = difference !== null && difference !== undefined;
    response.calibryResult = {
      picketBearing: bearing,
      picketBearingUnit: 'MILS',
      calculatedAngularDifference: hasOlt ? toMils(olt, data.lineOfFireOrientationUnit) - bearing : null,
      calculatedAngularDifferenceUnit: hasOlt ? 'MILS' : null,
      actualLineOfFireOrientation:
        !hasOlt && hasDifference ? bearing + toMils(difference, data.angularDifferenceUnit) : null,
      actualLineOfFireOrientationUnit: !hasOlt && hasDifference ? 'MILS' : null,
    };
  }
  return response;
}

function validateJltMaoWrite(payload: ShotJltMaoRequest, current: ShotJltMao | null | undefined): void {
  for (const [field, flag] of [
    ['shootingAngle', 'shootingAngleReadOnly'],
    ['lineOfFireOrientation', 'lineOfFireOrientationReadOnly'],
    ['fuseGraduation', 'fuseGraduationReadOnly'],
  ] as const) {
    if (flag in payload) throw new Error('READ_ONLY_JLT_MAO_FLAG');
    if (current?.[flag] && (field in payload || `${field}Unit` in payload)) {
      throw new Error('READ_ONLY_JLT_MAO_FIELD');
    }
  }
  if (
    'stakeId' in payload ||
    (payload.picketId !== null && payload.picketId !== undefined && !Number.isInteger(payload.picketId))
  ) {
    throw new Error('INVALID_PICKET_ID');
  }
}

export function setShotJltMao(
  fireTrialId: string,
  seriesId: string,
  shotId: string,
  payload: ShotJltMaoRequest,
): ShotJltMaoResponse {
  const shotProgress = getShotProgress(seriesId, shotId);
  if (!shotProgress) {
    throw new Error('SHOT_NOT_FOUND');
  }

  if (!['PENDING', 'ACTIVE', 'FIRED'].includes(shotProgress.status)) {
    throw new Error('SHOT_NOT_EDITABLE');
  }

  const state = getOrCreateShotJltMaoMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;
  validateJltMaoWrite(payload, getShotJltMao(fireTrialId, seriesId, shotId).jltMaoData);
  const updated: ShotJltMaoResponse = {
    jltMaoData: { ...(state.get(key) ?? defaultShotJltMaoState()).jltMaoData, ...structuredClone(payload) },
  };

  state.set(key, updated);
  invalidateCalibryCalculation(fireTrialId, 'CET_MAO');
  return getShotJltMao(fireTrialId, seriesId, shotId);
}

export function applyJltMaoBulkConfiguration(
  fireTrialId: string,
  payload: JltMaoBulkConfigurationRequest,
): JltMaoBulkConfigurationResponse {
  const { assignedShotIds, ...updates } = payload;
  const applicableFields: Array<keyof ShotJltMao> = [
    'numericFiringTable',
    'picketId',
    'lineOfFireOrientation',
    'angularDifference',
    'theoreticalInitialVelocity',
    'plannedImpactDistance',
    'tabularDrift',
    'theoreticalFlightTime',
    'shootingAngle',
    'fuseGraduation',
    'functioningHeight',
    'functioningDistance',
    'observations',
  ];
  const unitPairs: Array<[keyof ShotJltMao, keyof ShotJltMao]> = [
    ['lineOfFireOrientation', 'lineOfFireOrientationUnit'],
    ['theoreticalInitialVelocity', 'theoreticalInitialVelocityUnit'],
    ['plannedImpactDistance', 'plannedImpactDistanceUnit'],
    ['tabularDrift', 'tabularDriftUnit'],
    ['theoreticalFlightTime', 'theoreticalFlightTimeUnit'],
    ['angularDifference', 'angularDifferenceUnit'],
    ['shootingAngle', 'shootingAngleUnit'],
    ['fuseGraduation', 'fuseGraduationUnit'],
    ['functioningHeight', 'functioningHeightUnit'],
    ['functioningDistance', 'functioningDistanceUnit'],
  ];
  const hasUnitWithoutValue = unitPairs.some(
    ([valueField, unitField]) =>
      Object.prototype.hasOwnProperty.call(updates, unitField) &&
      !Object.prototype.hasOwnProperty.call(updates, valueField),
  );

  if (
    !Array.isArray(assignedShotIds) ||
    assignedShotIds.length === 0 ||
    new Set(assignedShotIds).size !== assignedShotIds.length ||
    !applicableFields.some((field) => Object.prototype.hasOwnProperty.call(updates, field)) ||
    hasUnitWithoutValue
  ) {
    throw new Error('INVALID_BULK_REQUEST');
  }

  const progress = getExecutionProgressFixture();
  const targets = assignedShotIds.map((shotId) => {
    const series = progress.series.find((item) => item.shots.some((shot) => shot.shotId === shotId));
    if (!series) throw new Error('SHOT_NOT_FOUND');
    return { seriesId: series.seriesId, shotId };
  });

  const state = getOrCreateShotJltMaoMap(fireTrialId);
  // Validate every destination before mutating any shot.
  for (const target of targets) {
    validateJltMaoWrite(updates, getShotJltMao(fireTrialId, target.seriesId, target.shotId).jltMaoData);
  }
  for (const target of targets) {
    const key = `${target.seriesId}|${target.shotId}`;
    const current = state.get(key) ?? defaultShotJltMaoState();
    const updatedData: ShotJltMao = { ...current.jltMaoData, ...updates };
    if (updates.lineOfFireOrientation !== undefined) {
      updatedData.lineOfFireOrientationUnit =
        updates.lineOfFireOrientation === null ? null : (updates.lineOfFireOrientationUnit ?? 'MILS');
    }
    if (updates.angularDifference !== undefined) {
      updatedData.angularDifferenceUnit =
        updates.angularDifference === null ? null : (updates.angularDifferenceUnit ?? 'MILS');
    }

    if (updates.theoreticalInitialVelocity !== undefined) {
      updatedData.theoreticalInitialVelocityUnit =
        updates.theoreticalInitialVelocity === null ? null : (updates.theoreticalInitialVelocityUnit ?? 'M_S');
    }
    if (updates.plannedImpactDistance !== undefined) {
      updatedData.plannedImpactDistanceUnit =
        updates.plannedImpactDistance === null ? null : (updates.plannedImpactDistanceUnit ?? 'M');
    }
    if (updates.tabularDrift !== undefined) {
      updatedData.tabularDriftUnit = updates.tabularDrift === null ? null : (updates.tabularDriftUnit ?? 'MILS');
    }
    if (updates.theoreticalFlightTime !== undefined) {
      updatedData.theoreticalFlightTimeUnit =
        updates.theoreticalFlightTime === null ? null : (updates.theoreticalFlightTimeUnit ?? 'S');
    }
    if (updates.shootingAngle !== undefined) {
      updatedData.shootingAngleUnit = updates.shootingAngle === null ? null : (updates.shootingAngleUnit ?? 'MILS');
    }
    if (updates.fuseGraduation !== undefined) {
      updatedData.fuseGraduationUnit = updates.fuseGraduation === null ? null : (updates.fuseGraduationUnit ?? 'S');
    }
    if (updates.functioningHeight !== undefined) {
      updatedData.functioningHeightUnit =
        updates.functioningHeight === null ? null : (updates.functioningHeightUnit ?? 'M');
    }
    if (updates.functioningDistance !== undefined) {
      updatedData.functioningDistanceUnit =
        updates.functioningDistance === null ? null : (updates.functioningDistanceUnit ?? 'M');
    }

    state.set(key, { jltMaoData: updatedData });
  }

  invalidateCalibryCalculation(fireTrialId, 'CET_MAO');
  return { updatedShotIds: [...assignedShotIds] };
}

// ── SHOTMAOTOPOGRAPHY ───────────────────────────────────────────────────

export interface ShotMaoTopography {
  pieceX?: number | null;
  pieceXUnit?: string | null;
  pieceY?: number | null;
  pieceYUnit?: string | null;
  pieceZ?: number | null;
  pieceZUnit?: string | null;
  targetX?: number | null;
  targetXUnit?: string | null;
  targetY?: number | null;
  targetYUnit?: string | null;
  targetZ?: number | null;
  targetZUnit?: string | null;
  olt?: number | null;
  oltUnit?: string | null;
  angularDifference?: number | null;
  angularDifferenceUnit?: string | null;
  observations?: string | null;
}

export interface MaoTopographyBulkConfigurationRequest extends ShotMaoTopography {
  assignedShotIds: string[];
}

export interface MaoTopographyBulkConfigurationResponse {
  updatedShotIds: string[];
}

export interface ShotMaoTopographyResponse {
  maoTopographyData?: ShotMaoTopography | null;
}

export type ShotMaoTopographyRequest = ShotMaoTopography;

const maoTopographyDataStateMap = new Map<string, Map<string, ShotMaoTopographyResponse>>();

function defaultShotMaoTopographyState(): ShotMaoTopographyResponse {
  return getFixture<ShotMaoTopographyResponse>('fixtures/execution', 'execution-mao-topography-fixture.json') ?? {};
}

function cloneShotMaoTopographyState(state: ShotMaoTopographyResponse): ShotMaoTopographyResponse {
  return structuredClone(state);
}

function getOrCreateShotMaoTopographyMap(fireTrialId: string): Map<string, ShotMaoTopographyResponse> {
  let state = maoTopographyDataStateMap.get(fireTrialId);
  if (!state) {
    state = new Map<string, ShotMaoTopographyResponse>();
    maoTopographyDataStateMap.set(fireTrialId, state);
  }
  return state;
}

export function getShotMaoTopography(fireTrialId: string, seriesId: string, shotId: string): ShotMaoTopographyResponse {
  const state = getOrCreateShotMaoTopographyMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;
  const current = state.get(key);

  if (!current) {
    const initial = cloneShotMaoTopographyState(defaultShotMaoTopographyState());
    state.set(key, initial);
    return cloneShotMaoTopographyState(initial);
  }

  return cloneShotMaoTopographyState(current);
}

export function setShotMaoTopography(
  fireTrialId: string,
  seriesId: string,
  shotId: string,
  payload: ShotMaoTopographyRequest,
): ShotMaoTopographyResponse {
  const shotProgress = getShotProgress(seriesId, shotId);
  if (!shotProgress) {
    throw new Error('SHOT_NOT_FOUND');
  }

  if (shotProgress.status !== 'ACTIVE' && shotProgress.status !== 'FIRED') {
    throw new Error('SHOT_NOT_EDITABLE');
  }

  const state = getOrCreateShotMaoTopographyMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;
  const updated: ShotMaoTopographyResponse = {
    maoTopographyData: structuredClone(payload),
  };

  state.set(key, updated);
  return cloneShotMaoTopographyState(updated);
}

export function applyMaoTopographyBulkConfiguration(
  fireTrialId: string,
  payload: MaoTopographyBulkConfigurationRequest,
): MaoTopographyBulkConfigurationResponse {
  const { assignedShotIds, ...updates } = payload;
  const applicableFields: Array<keyof ShotMaoTopography> = [
    'pieceX',
    'pieceY',
    'pieceZ',
    'targetX',
    'targetY',
    'targetZ',
    'olt',
    'angularDifference',
    'observations',
  ];
  const unitPairs: Array<[keyof ShotMaoTopography, keyof ShotMaoTopography]> = [
    ['pieceX', 'pieceXUnit'],
    ['pieceY', 'pieceYUnit'],
    ['pieceZ', 'pieceZUnit'],
    ['targetX', 'targetXUnit'],
    ['targetY', 'targetYUnit'],
    ['targetZ', 'targetZUnit'],
    ['olt', 'oltUnit'],
    ['angularDifference', 'angularDifferenceUnit'],
  ];
  const hasUnitWithoutValue = unitPairs.some(
    ([valueField, unitField]) =>
      Object.prototype.hasOwnProperty.call(updates, unitField) &&
      !Object.prototype.hasOwnProperty.call(updates, valueField),
  );

  if (
    !Array.isArray(assignedShotIds) ||
    assignedShotIds.length === 0 ||
    new Set(assignedShotIds).size !== assignedShotIds.length ||
    !applicableFields.some((field) => Object.prototype.hasOwnProperty.call(updates, field)) ||
    hasUnitWithoutValue
  ) {
    throw new Error('INVALID_BULK_REQUEST');
  }

  const progress = getExecutionProgressFixture();
  const targets = assignedShotIds.map((shotId) => {
    const series = progress.series.find((item) => item.shots.some((shot) => shot.shotId === shotId));
    if (!series) throw new Error('SHOT_NOT_FOUND');
    return { seriesId: series.seriesId, shotId };
  });

  const state = getOrCreateShotMaoTopographyMap(fireTrialId);
  for (const target of targets) {
    const key = `${target.seriesId}|${target.shotId}`;
    const current = state.get(key) ?? defaultShotMaoTopographyState();
    const updatedData: ShotMaoTopography = { ...current.maoTopographyData, ...updates };

    if (updates.pieceX !== undefined) {
      updatedData.pieceXUnit = updates.pieceX === null ? null : (updates.pieceXUnit ?? 'M');
    }
    if (updates.pieceY !== undefined) {
      updatedData.pieceYUnit = updates.pieceY === null ? null : (updates.pieceYUnit ?? 'M');
    }
    if (updates.pieceZ !== undefined) {
      updatedData.pieceZUnit = updates.pieceZ === null ? null : (updates.pieceZUnit ?? 'M');
    }
    if (updates.targetX !== undefined) {
      updatedData.targetXUnit = updates.targetX === null ? null : (updates.targetXUnit ?? 'M');
    }
    if (updates.targetY !== undefined) {
      updatedData.targetYUnit = updates.targetY === null ? null : (updates.targetYUnit ?? 'M');
    }
    if (updates.targetZ !== undefined) {
      updatedData.targetZUnit = updates.targetZ === null ? null : (updates.targetZUnit ?? 'M');
    }
    if (updates.olt !== undefined) {
      updatedData.oltUnit = updates.olt === null ? null : (updates.oltUnit ?? 'MILS');
    }
    if (updates.angularDifference !== undefined) {
      updatedData.angularDifferenceUnit =
        updates.angularDifference === null ? null : (updates.angularDifferenceUnit ?? 'MILS');
    }

    state.set(key, { maoTopographyData: updatedData });
  }

  return { updatedShotIds: [...assignedShotIds] };
}

// ── SHOTTOPOGRAPHY ───────────────────────────────────────────────────

export interface ShotTopography {
  chronometerId?: string | null;
  flightTime?: number | null;
  flightTimeUnit?: string | null;
  illuminationTime?: number | null;
  illuminationTimeUnit?: string | null;
  smokeTrailCount?: number | null;
  observations?: string | null;
}

export type ShotTopographyRequest = ShotTopography;

export interface ShotTopographyResponse {
  topographyData?: ShotTopography | null;
}

const topographyDataStateMap = new Map<string, Map<string, ShotTopographyResponse>>();

function defaultShotTopographyState(): ShotTopographyResponse {
  return getFixture<ShotTopographyResponse>('fixtures/execution', 'execution-topography-fixture.json') ?? {};
}

function cloneShotTopographyState(state: ShotTopographyResponse): ShotTopographyResponse {
  return structuredClone(state);
}

function getOrCreateShotTopographyMap(fireTrialId: string): Map<string, ShotTopographyResponse> {
  let state = topographyDataStateMap.get(fireTrialId);
  if (!state) {
    state = new Map<string, ShotTopographyResponse>();
    topographyDataStateMap.set(fireTrialId, state);
  }
  return state;
}

export function getShotTopography(fireTrialId: string, seriesId: string, shotId: string): ShotTopographyResponse {
  const state = getOrCreateShotTopographyMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;
  const current = state.get(key);

  if (!current) {
    const initial = cloneShotTopographyState(defaultShotTopographyState());
    state.set(key, initial);
    return cloneShotTopographyState(initial);
  }

  return cloneShotTopographyState(current);
}

export function setShotTopography(
  fireTrialId: string,
  seriesId: string,
  shotId: string,
  payload: ShotTopographyRequest,
): ShotTopographyResponse {
  const shotProgress = getShotProgress(seriesId, shotId);
  if (!shotProgress) {
    throw new Error('SHOT_NOT_FOUND');
  }

  if (shotProgress.status !== 'ACTIVE' && shotProgress.status !== 'FIRED') {
    throw new Error('SHOT_NOT_EDITABLE');
  }

  const state = getOrCreateShotTopographyMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;
  const updated: ShotTopographyResponse = {
    topographyData: structuredClone(payload),
  };

  state.set(key, updated);
  return cloneShotTopographyState(updated);
}

// ── SHOTTRAJECTOGRAPHY ───────────────────────────────────────────────────

export interface ShotTrajectographyTrajectoryData {
  range?: number | null;
  rangeUnit?: string | null;
  drift?: number | null;
  driftUnit?: string | null;
  flightTime?: number | null;
  flightTimeUnit?: string | null;
  fuseFunctioningTime?: number | null;
  fuseFunctioningTimeUnit?: string | null;
  fuseFunctioningHeight?: number | null;
  fuseFunctioningHeightUnit?: string | null;
  fuseFunctioningRange?: number | null;
  fuseFunctioningRangeUnit?: string | null;
  arrow?: number | null;
  arrowUnit?: string | null;
  flightQualification?: string | null;
  aerodynamicCoefficient?: number | null;
  smokeCanisterEjectionTime?: number | null;
  smokeCanisterEjectionTimeUnit?: string | null;
  observations?: string | null;
}

export interface ShotTrajectographyFunctioningData {
  fuseTrajectographyFunctioning?: string | null;
  smokeMunitionRadarFunctioning?: string | null;
  illuminatingMunitionRadarFunctioning?: string | null;
  ejectedCanisterCount?: number | null;
  observations?: string | null;
}

export interface ShotTrajectographyTraceData {
  traceTime?: number | null;
  traceTimeUnit?: string | null;
  radarTraceExistence?: string | null;
  observations?: string | null;
}

export interface ShotTrajectography {
  trajectographyRadarId?: string | null;
  trajectoryData?: ShotTrajectographyTrajectoryData | null;
  functioningData?: ShotTrajectographyFunctioningData | null;
  traceData?: ShotTrajectographyTraceData | null;
}

export type ShotTrajectographyRequest = ShotTrajectography;

export interface ShotTrajectographyResponse {
  trajectographyData?: ShotTrajectography | null;
}

const trajectographyDataStateMap = new Map<string, Map<string, ShotTrajectographyResponse>>();

function defaultShotTrajectographyState(): ShotTrajectographyResponse {
  return getFixture<ShotTrajectographyResponse>('fixtures/execution', 'execution-trajectography-fixture.json') ?? {};
}

function cloneShotTrajectographyState(state: ShotTrajectographyResponse): ShotTrajectographyResponse {
  return structuredClone(state);
}

function getOrCreateShotTrajectographyMap(fireTrialId: string): Map<string, ShotTrajectographyResponse> {
  let state = trajectographyDataStateMap.get(fireTrialId);
  if (!state) {
    state = new Map<string, ShotTrajectographyResponse>();
    trajectographyDataStateMap.set(fireTrialId, state);
  }
  return state;
}

export function getShotTrajectography(
  fireTrialId: string,
  seriesId: string,
  shotId: string,
): ShotTrajectographyResponse {
  const state = getOrCreateShotTrajectographyMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;
  const current = state.get(key);

  if (!current) {
    const initial = cloneShotTrajectographyState(defaultShotTrajectographyState());
    state.set(key, initial);
    return cloneShotTrajectographyState(initial);
  }

  return cloneShotTrajectographyState(current);
}

export function setShotTrajectography(
  fireTrialId: string,
  seriesId: string,
  shotId: string,
  payload: ShotTrajectographyRequest,
): ShotTrajectographyResponse {
  const shotProgress = getShotProgress(seriesId, shotId);
  if (!shotProgress) {
    throw new Error('SHOT_NOT_FOUND');
  }

  if (shotProgress.status !== 'ACTIVE' && shotProgress.status !== 'FIRED') {
    throw new Error('SHOT_NOT_EDITABLE');
  }

  const state = getOrCreateShotTrajectographyMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;
  const updated: ShotTrajectographyResponse = {
    trajectographyData: structuredClone(payload),
  };

  state.set(key, updated);
  return cloneShotTrajectographyState(updated);
}

// ── SHOTACOUSTICLEVEL ───────────────────────────────────────────────────

export interface ShotAcousticLevel {
  soundLevelMeterId?: string | null;
  soundLevelMeterX?: number | null;
  soundLevelMeterXUnit?: string | null;
  soundLevelMeterY?: number | null;
  soundLevelMeterYUnit?: string | null;
  soundLevelMeterZ?: number | null;
  soundLevelMeterZUnit?: string | null;
  soundLevelMeterMuzzleDistance?: number | null;
  soundLevelMeterMuzzleDistanceUnit?: string | null;
  acousticLevel?: number | null;
  acousticLevelUnit?: string | null;
  observations?: string | null;
}

export type ShotAcousticLevelRequest = ShotAcousticLevel;

export interface ShotAcousticLevelResponse {
  acousticLevelData?: ShotAcousticLevel | null;
}

const acousticLevelDataStateMap = new Map<string, Map<string, ShotAcousticLevelResponse>>();

function defaultShotAcousticLevelState(): ShotAcousticLevelResponse {
  return getFixture<ShotAcousticLevelResponse>('fixtures/execution', 'execution-acoustic-level-fixture.json') ?? {};
}

function cloneShotAcousticLevelState(state: ShotAcousticLevelResponse): ShotAcousticLevelResponse {
  return structuredClone(state);
}

function getOrCreateShotAcousticLevelMap(fireTrialId: string): Map<string, ShotAcousticLevelResponse> {
  let state = acousticLevelDataStateMap.get(fireTrialId);
  if (!state) {
    state = new Map<string, ShotAcousticLevelResponse>();
    acousticLevelDataStateMap.set(fireTrialId, state);
  }
  return state;
}

export function getShotAcousticLevel(fireTrialId: string, seriesId: string, shotId: string): ShotAcousticLevelResponse {
  const state = getOrCreateShotAcousticLevelMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;
  const current = state.get(key);

  if (!current) {
    const initial = cloneShotAcousticLevelState(defaultShotAcousticLevelState());
    state.set(key, initial);
    return cloneShotAcousticLevelState(initial);
  }

  return cloneShotAcousticLevelState(current);
}

export function setShotAcousticLevel(
  fireTrialId: string,
  seriesId: string,
  shotId: string,
  payload: ShotAcousticLevelRequest,
): ShotAcousticLevelResponse {
  const shotProgress = getShotProgress(seriesId, shotId);
  if (!shotProgress) {
    throw new Error('SHOT_NOT_FOUND');
  }

  if (shotProgress.status !== 'ACTIVE' && shotProgress.status !== 'FIRED') {
    throw new Error('SHOT_NOT_EDITABLE');
  }

  const state = getOrCreateShotAcousticLevelMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;
  const updated: ShotAcousticLevelResponse = {
    acousticLevelData: structuredClone(payload),
  };

  state.set(key, updated);
  return cloneShotAcousticLevelState(updated);
}

// ── SHOT VIDEO DATA ──────────────────────────────────────────────────────

export interface ShotVideoData {
  cameraId: number;
  recorderId: number;
  channel: number;
  measurements: Array<{ measureId: string; observedResult: string }>;
}

export interface ShotVideoDataRequest {
  highSpeedVideoData?: ShotVideoData | null;
  conventionalVideoData?: ShotVideoData | null;
  observations?: string | null;
}

export type ShotVideoDataResponse = ShotVideoDataRequest;

const videoDataStateMap = new Map<string, Map<string, ShotVideoDataResponse>>();

function defaultShotVideoDataState(): ShotVideoDataResponse {
  return getFixture<ShotVideoDataResponse>('fixtures/execution', 'execution-video-data-fixture.json') ?? {};
}

function cloneShotVideoDataState(state: ShotVideoDataResponse): ShotVideoDataResponse {
  return structuredClone(state);
}

function getOrCreateShotVideoDataMap(fireTrialId: string): Map<string, ShotVideoDataResponse> {
  let state = videoDataStateMap.get(fireTrialId);
  if (!state) {
    state = new Map<string, ShotVideoDataResponse>();
    videoDataStateMap.set(fireTrialId, state);
  }
  return state;
}

export function getShotVideoData(fireTrialId: string, seriesId: string, shotId: string): ShotVideoDataResponse {
  const state = getOrCreateShotVideoDataMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;
  const current = state.get(key);

  if (!current) {
    const initial = cloneShotVideoDataState(defaultShotVideoDataState());
    state.set(key, initial);
    return cloneShotVideoDataState(initial);
  }

  return cloneShotVideoDataState(current);
}

export function setShotVideoData(
  fireTrialId: string,
  seriesId: string,
  shotId: string,
  payload: ShotVideoDataRequest,
): ShotVideoDataResponse {
  const shotProgress = getShotProgress(seriesId, shotId);
  if (!shotProgress) {
    throw new Error('SHOT_NOT_FOUND');
  }

  if (shotProgress.status !== 'ACTIVE' && shotProgress.status !== 'FIRED') {
    throw new Error('SHOT_NOT_EDITABLE');
  }

  const state = getOrCreateShotVideoDataMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;
  const updated = cloneShotVideoDataState(payload);
  state.set(key, updated);
  return cloneShotVideoDataState(updated);
}

// ── SHOT IPG PRESSURES tipos y store (Widget 32) ───────────────────────────

export interface ShotIpgPressures {
  ipgSensorId?: number | null;
  micromoduleId?: number | null;
  maxPressure?: number | null;
  maxPressureUnit?: string | null;
  observations?: string | null;
}

export interface ShotIpgPressuresResponse {
  ipgPressuresData?: ShotIpgPressures[] | null;
}

export interface ShotIpgPressuresRequest {
  ipgPressuresData?: ShotIpgPressures[] | null;
}

function defaultIpgPressuresState(): ShotIpgPressuresResponse {
  return getFixture<ShotIpgPressuresResponse>('fixtures/execution', 'execution-ipg-pressures-fixture.json');
}

function cloneIpgPressuresState(state: ShotIpgPressuresResponse): ShotIpgPressuresResponse {
  return structuredClone(state);
}

function getOrCreateIpgPressuresMap(fireTrialId: string): Map<string, ShotIpgPressuresResponse> {
  let state = ipgPressuresStateMap.get(fireTrialId);
  if (!state) {
    state = new Map<string, ShotIpgPressuresResponse>();
    ipgPressuresStateMap.set(fireTrialId, state);
  }
  return state;
}

export function getShotIpgPressures(fireTrialId: string, seriesId: string, shotId: string): ShotIpgPressuresResponse {
  const state = getOrCreateIpgPressuresMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;
  const current = state.get(key);

  if (!current) {
    const initial = cloneIpgPressuresState(defaultIpgPressuresState());
    state.set(key, initial);
    return cloneIpgPressuresState(initial);
  }

  return cloneIpgPressuresState(current);
}

export function setShotIpgPressures(
  fireTrialId: string,
  seriesId: string,
  shotId: string,
  payload: ShotIpgPressuresRequest,
): ShotIpgPressuresResponse {
  const shotProgress = getShotProgress(seriesId, shotId);
  if (!shotProgress) {
    throw new Error('SHOT_NOT_FOUND');
  }

  if (shotProgress.status !== 'ACTIVE' && shotProgress.status !== 'FIRED' && shotProgress.status !== 'PENDING') {
    throw new Error('SHOT_NOT_EDITABLE');
  }

  const state = getOrCreateIpgPressuresMap(fireTrialId);
  const key = `${seriesId}|${shotId}`;

  const updated: ShotIpgPressuresResponse = {
    ipgPressuresData:
      payload.ipgPressuresData?.map((entry) => ({
        ipgSensorId: entry.ipgSensorId ?? null,
        micromoduleId: entry.micromoduleId ?? null,
        maxPressure: entry.maxPressure ?? null,
        maxPressureUnit: entry.maxPressureUnit ?? 'BAR',
        observations: entry.observations ?? null,
      })) ?? [],
  };

  state.set(key, updated);
  return cloneIpgPressuresState(updated);
}
