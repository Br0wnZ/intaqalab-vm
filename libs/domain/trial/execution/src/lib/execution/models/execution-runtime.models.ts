import type { PiezoPosition } from './shot-piezo-pressures.models';

export type ExecutionStatus =
  | 'ACTIVE'
  | 'PAUSED'
  | 'INTERRUPTED'
  | 'CANCELED'
  // Legacy statuses still present in some mock/UI flows.
  | 'PLANNED'
  | 'IN_PROGRESS'
  | 'STARTED'
  | 'EXECUTED'
  | 'FINISHED'
  | 'ANALYZING'
  | 'CLOSED';

export interface ExecutionStateResponse {
  status: ExecutionStatus;
  activeSeriesId: string | null;
  activeShotId: string | null;
  // Backward compatibility with legacy payloads still sending this field.
  activeShootId?: string | null;
  updatedAt: string;
}

export interface ExecutionSeriesProgress {
  seriesId: string;
  shots: ExecutionShotProgress[];
}

export interface ExecutionShotProgress {
  shotId: string;
  status: 'PENDING' | 'ACTIVE' | 'FIRED';
  updatedAt: string;
}

export interface ExecutionProgressResponse {
  series: ExecutionSeriesProgress[];
}

export interface ShotMeasurementWeight {
  balanceId: number | null;
  weight: number | null;
  weightUnit: string | null;
}

export interface ShotMeasurementVelocity {
  radarDopplerId: number;
  antennaId: number;
  initialVelocity: number | null;
  initialVelocityUnit: string | null;
}

export interface ShotMeasurementPiezoPressure {
  position: PiezoPosition;
  piezoelectricSensorId?: number | null;
  amplifierId?: number | null;
  dataAcquisitionSystemId?: number | null;
  maxPressure?: number | null;
  maxPressureUnit?: string | null;
}

export interface ShotMeasurementShot {
  shotId: string;
  powderWeights: ShotMeasurementWeight[];
  projectileWeights: ShotMeasurementWeight[];
  velocities: ShotMeasurementVelocity[];
  piezoPressures: ShotMeasurementPiezoPressure[];
}

export interface ShotMeasurementSeries {
  seriesId: string;
  shots: ShotMeasurementShot[];
}

export type CalibryCalculationStatus = 'NO_DATA' | 'PENDING' | 'CALCULATING' | 'UP_TO_DATE' | 'ERROR';

export interface CalibryCalculationError {
  code: string;
  message: string;
}

export interface CalibryCalculation {
  status: CalibryCalculationStatus;
  calculatedAt?: string | null;
  error?: CalibryCalculationError | null;
}

export type CalibryProcedure = 'CET_SEG_VEL' | 'CET_MAO' | 'CET_PRES_MAN' | 'CET_ACON_MUNI';

export interface CalibryProcedureCalculation extends CalibryCalculation {
  procedure: CalibryProcedure;
}

export interface CalibryCalculationRequestState {
  fireTrialId: string | null;
  isRecalculating: boolean;
  calculation: CalibryProcedureCalculation | null;
  error: string | null;
}

export interface ShotMeasurementsResponse {
  calibryCalculation: CalibryCalculation;
  series: ShotMeasurementSeries[];
}

export type SecurityCountdownStatus = 'INACTIVE' | 'ACTIVE' | 'PAUSED';

export interface SecurityCountdownResponse {
  status: SecurityCountdownStatus;
  targetEndTime: string | null;
  remainingSeconds: number | null;
}

export type SecurityCountdownAction = 'START' | 'PAUSE' | 'RESUME' | 'UPDATE_DURATION';

export interface SecurityCountdownRequest {
  action: SecurityCountdownAction;
  durationSeconds?: number;
}

export interface TransitionWithReasonRequest {
  reason: string;
}

export interface ExecutionFinishResponse {
  finishedAt: string;
}
