/* eslint-disable @typescript-eslint/no-explicit-any */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, type TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SKIP_ERROR_TOAST_STATUSES, provideTestingEnvironment } from '@intaqalab/config';
import {
  AngleUnitEnum,
  CadenceUnitEnum,
  DistanceUnitEnum,
  PressureUnitEnum,
  SpeedUnitEnum,
  WeightUnitEnum,
} from '@intaqalab/models';
import { waitFor } from '@testing-library/angular';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ExecutionTransitionService } from '../data-access/execution/state/execution-transition.service';
import {
  EquipmentTypeEnum,
  type JltMaoBulkConfigurationRequest,
  type JltMaoBulkConfigurationResponse,
  type MaoTopographyBulkConfigurationRequest,
  type MaoTopographyBulkConfigurationResponse,
  type MunitionConditioningBulkConfigurationRequest,
  type MunitionConditioningBulkConfigurationResponse,
  type PropellantChargeAdjustmentConfiguration,
  type PropellantChargeAdjustmentResponse,
  type ShotCameraOrientationResponse,
  type ShotManometerPressuresRequest,
  type ShotManometerPressuresResponse,
  type ShotMunitionRequest,
  type ShotMunitionResponse,
  type ShotVideoDataRequest,
  type ShotVideoDataResponse,
  type TrajectographyRadarOrientationResponse,
  type VelocityUniformityResponse,
  WidgetId,
} from '../execution/models';
import {
  type ArmamentBulkConfigurationRequest,
  type ArmamentEquipmentItem,
  ExecutionService,
  type PlanningArmamentResponse,
  type PlanningResponse,
  type ProfilesReadinessResponse,
  type SecurityCountdownResponse,
  type ShotArmamentResponse,
  type ShotPressuresResponse,
  type ShotVelocitiesResponse,
} from './execution.service';

const DEMO_TRIAL_ID = 'trial-456';
const EXECUTION_BASE_URL = `http://localhost:3000/api/execution/fire-trials/${DEMO_TRIAL_ID}/execution`;
const PLANNING_BASE_URL = `http://localhost:3000/api/planning/fire-trials/${DEMO_TRIAL_ID}/planning`;
const PLANNING_ROOT_URL = 'http://localhost:3000/api/planning';
const WAREHOUSE_BASE_URL = 'http://localhost:3000/api/warehouse';

vi.mock('@intaqalab/config', async (importOriginal) => {
  // eslint-disable-next-line @typescript-eslint/consistent-type-imports
  const actual = await importOriginal<typeof import('@intaqalab/config')>();
  return {
    ...actual,
    injectExecutionEndpoint: () => 'http://localhost:3000/api/execution',
    injectPlanningEndpoint: () => 'http://localhost:3000/api/planning',
    injectFireTrialsEndpoint: () => 'http://localhost:3000/api/fire-trials-api/1.1.0/fire-trials',
    injectWharehouseEndpoint: () => 'http://localhost:3000/api/warehouse',
  };
});

describe('ExecutionService', () => {
  let service: ExecutionService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTestingEnvironment(), ExecutionService],
    });
    service = TestBed.inject(ExecutionService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('reactivates a trial through the fire trials endpoint', async () => {
    const transitions = TestBed.inject(ExecutionTransitionService);
    const pending = transitions.reactivateExecution(DEMO_TRIAL_ID);
    const request = httpMock.expectOne(
      `http://localhost:3000/api/fire-trials-api/1.1.0/fire-trials/${DEMO_TRIAL_ID}/reactivate`,
    );

    expect(request.request.method).toBe('POST');
    expect(request.request.body).toBeNull();
    expect(request.request.context.get(SKIP_ERROR_TOAST_STATUSES)).toEqual([403]);
    request.flush(null, { status: 204, statusText: 'No Content' });
    await expect(pending).resolves.toBeNull();
  });

  describe('trial overpressure info', () => {
    const body = {
      maximumPressure: 273.751234567,
      minimumPressure: 262.05,
      referencePressure: 233.97,
      pressureUnit: PressureUnitEnum.MPA,
    };
    const response = {
      overpressureInfo: { ...body, targetPressure: 267.9006172835, safetyPressure: null },
      warnings: [],
    };

    it('fetches configuration at trial scope', async () => {
      const pending = service.fetchTrialOverpressureInfo(DEMO_TRIAL_ID);
      TestBed.tick();
      const request = httpMock.expectOne(`${EXECUTION_BASE_URL}/overpressure-info`);
      expect(request.request.method).toBe('GET');
      request.flush(response);
      await expect(pending).resolves.toEqual(response);
    });

    it('repeats identical PUT requests and sends no derived fields', async () => {
      for (const attempt of [1, 2]) {
        const pending = service.updateTrialOverpressureInfo(DEMO_TRIAL_ID, body);
        TestBed.tick();
        const request = httpMock.expectOne(`${EXECUTION_BASE_URL}/overpressure-info`);
        expect(request.request.method).toBe('PUT');
        expect(request.request.body).toEqual(body);
        request.flush(response);
        await expect(pending, `attempt ${attempt}`).resolves.toEqual(response);
      }
    });

    it('propagates HTTP errors', async () => {
      const pending = service.updateTrialOverpressureInfo(DEMO_TRIAL_ID, body);
      const failure = pending.catch((error: unknown) => error);
      TestBed.tick();
      httpMock.expectOne(`${EXECUTION_BASE_URL}/overpressure-info`).flush({}, { status: 403, statusText: 'Forbidden' });
      await expect(failure).resolves.toMatchObject({ status: 403 });
    });
  });

  it('should GET propellant charge adjustment with repeated shotIds query parameters', async () => {
    const response: PropellantChargeAdjustmentResponse = {
      points: [
        {
          shotId: 'shot-1',
          powderWeight: 41.2,
          powderWeightUnit: 'G',
          velocity: 848.3,
          velocityUnit: SpeedUnitEnum.M_S,
        },
      ],
      regression: { slope: 4.56, intercept: 660.6, rSquared: 1 },
      powderWeightAtNominalSpeed: 41.6,
      adjustedPowderWeight: 42,
    };

    service.getPropellantChargeAdjustment(DEMO_TRIAL_ID, {
      shotIds: ['shot-1', 'shot-2'],
      nominalSpeed: 850,
      nominalSpeedUnit: SpeedUnitEnum.M_S,
    });
    TestBed.tick();

    const req = httpMock.expectOne(
      (request) =>
        request.url === `${EXECUTION_BASE_URL}/propellant-charge-adjustment` &&
        request.params.getAll('shotIds')?.join(',') === 'shot-1,shot-2' &&
        request.params.get('nominalSpeed') === '850',
    );
    expect(req.request.method).toBe('GET');
    req.flush(response);

    await waitFor(() => {
      TestBed.tick();
      expect(service.propellantChargeAdjustmentResource.value()).toEqual(response);
    });
  });

  it('should GET saved propellant charge adjustment configurations', async () => {
    const response: PropellantChargeAdjustmentConfiguration[] = [
      {
        configurationId: 'configuration-1',
        name: 'Initial adjustment',
        shotIds: ['shot-1', 'shot-2'],
        nominalSpeed: 850,
        nominalSpeedUnit: SpeedUnitEnum.M_S,
      },
    ];

    service.listPropellantChargeAdjustmentConfigurations(DEMO_TRIAL_ID);
    TestBed.tick();

    const req = httpMock.expectOne(`${EXECUTION_BASE_URL}/propellant-charge-adjustment/configurations`);
    expect(req.request.method).toBe('GET');
    req.flush(response);

    await waitFor(() => {
      TestBed.tick();
      expect(service.propellantChargeAdjustmentConfigurationsResource.value()).toEqual(response);
    });
  });

  it('should GET velocity uniformity with selected configuration and repeated shot IDs', async () => {
    const response: VelocityUniformityResponse = {
      points: [
        { shotId: 'shot-1', powderWeight: 42, velocity: 848 },
        { shotId: 'shot-2', powderWeight: null, velocity: 850 },
      ],
      nominalSpeed: 850,
      velocityUnit: SpeedUnitEnum.M_S,
      meanVelocity: 849,
      minimumVelocity: 848,
      maximumVelocity: 850,
      standardDeviation: 1.4142135623730951,
      slope: 4,
      intercept: 681,
      adjustedPowderWeight: 42,
      powderWeightAtNominalSpeed: 42.25,
      powderWeightUnit: 'G',
    };

    service.getVelocityUniformity(DEMO_TRIAL_ID, {
      configurationId: 'configuration-1',
      shotIds: ['shot-1', 'shot-2'],
    });
    TestBed.tick();

    const req = httpMock.expectOne(
      (request) =>
        request.url === `${EXECUTION_BASE_URL}/velocity-uniformity` &&
        request.params.get('configurationId') === 'configuration-1' &&
        request.params.getAll('shotIds')?.join(',') === 'shot-1,shot-2',
    );
    expect(req.request.method).toBe('GET');
    req.flush(response);

    await waitFor(() => {
      TestBed.tick();
      expect(service.velocityUniformityResource.value()).toEqual(response);
    });
  });

  it('should GET camera orientation by center, trial, and camera', async () => {
    const response: ShotCameraOrientationResponse = {
      cameraId: 21051,
      sameForAllSeries: true,
      series: [
        {
          seriesId: '10000000-0000-4000-8000-000000000001',
          sameForAllShots: true,
          shots: [
            {
              shotId: '20000000-0000-4000-8000-000000000001',
              orientationData: {
                plannedImpactDistance: 1200,
                plannedImpactDistanceUnit: DistanceUnitEnum.M,
                functioningHeight: 20,
                functioningHeightUnit: DistanceUnitEnum.M,
                functioningDistance: 1150,
                functioningDistanceUnit: DistanceUnitEnum.M,
                cameraAngularDifference: 1.25,
                cameraAngularDifferenceUnit: AngleUnitEnum.DEGREES,
              },
            },
          ],
        },
      ],
    };

    service.getShotCameraOrientation(DEMO_TRIAL_ID, 21051);
    TestBed.tick();

    const req = httpMock.expectOne(
      'http://localhost:3000/api/execution/fire-trials/trial-456/execution/cameras/21051/orientation',
    );
    expect(req.request.method).toBe('GET');
    req.flush(response);

    await waitFor(() => {
      TestBed.tick();
      expect(service.shotCameraOrientationResource.value()).toEqual(response);
    });
  });

  it('should GET radar orientation again when selected radar changes', async () => {
    const response: TrajectographyRadarOrientationResponse = { sameForAllSeries: false, series: [] };

    service.getRadarTrayectographyOrientation(DEMO_TRIAL_ID, 'radar-01');
    TestBed.tick();

    const firstRequest = httpMock.expectOne(`${EXECUTION_BASE_URL}/trajectography-radar/orientation`);
    expect(firstRequest.request.method).toBe('GET');
    firstRequest.flush(response);

    await waitFor(() => {
      TestBed.tick();
      expect(service.radarTrayectographyOrientationResource.value()).toEqual(response);
    });

    service.getRadarTrayectographyOrientation(DEMO_TRIAL_ID, 'radar-02');
    TestBed.tick();

    const secondRequest = httpMock.expectOne(`${EXECUTION_BASE_URL}/trajectography-radar/orientation`);
    expect(secondRequest.request.method).toBe('GET');
    secondRequest.flush(response);
  });

  it('fetches planned fuse graduation assigned to the selected shot', async () => {
    const promise = service.fetchPlanningFuseGraduation(DEMO_TRIAL_ID, 'series-1', 'shot-2');
    TestBed.tick();

    const req = httpMock.expectOne(`${PLANNING_BASE_URL}/munitions?revision=execution`);
    expect(req.request.method).toBe('GET');
    req.flush({
      series: [
        {
          seriesId: 'series-1',
          configurations: [
            {
              assignedShotIds: ['shot-1'],
              components: [{ fuseMeasurement: 3.5 }],
            },
            {
              assignedShotIds: ['shot-2'],
              components: [{ fuseMeasurement: 7.25 }],
            },
          ],
        },
      ],
    });

    await expect(promise).resolves.toBe(7.25);
  });

  it('only extracts fuse graduation if component is an espoleta and ignores other munition types', async () => {
    const promise = service.fetchPlanningFuseGraduation(DEMO_TRIAL_ID, 'series-1', 'shot-1');
    TestBed.tick();

    const req = httpMock.expectOne(`${PLANNING_BASE_URL}/munitions?revision=execution`);
    req.flush({
      series: [
        {
          seriesId: 'series-1',
          configurations: [
            {
              assignedShotIds: ['shot-1'],
              components: [
                {
                  type: { id: 't-proj', type: 'PROJECTILE', label: 'Proyectil' },
                  fuseMeasurement: 99,
                },
                {
                  type: { id: 't-fuze', type: 'FUZE', label: 'Espoleta M557' },
                  fuseMeasurement: 14.5,
                },
              ],
            },
          ],
        },
      ],
    });

    await expect(promise).resolves.toBe(14.5);
  });

  it('should GET execution state when getExecutionState() is called', async () => {
    const mockResponse = {
      status: 'IN_PROGRESS' as const,
      activeSeriesId: 's-1',
      activeShotId: 'sh-1',
      activeShootId: 'sh-1',
      updatedAt: '2026-03-03T10:15:30Z',
    };

    service.getExecutionState(DEMO_TRIAL_ID);
    TestBed.tick();

    const req = httpMock.expectOne(`${EXECUTION_BASE_URL}/state`);
    expect(req.request.method).toBe('GET');
    req.flush(mockResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.executionStateResource.value()).toEqual(mockResponse);
    });
  });

  it('should GET execution progress when getExecutionProgress() is called', async () => {
    const mockResponse = {
      series: [
        {
          seriesId: 's-1',
          shots: [
            {
              shotId: 'sh-1',
              status: 'ACTIVE' as const,
              updatedAt: '2026-03-03T10:15:30Z',
            },
          ],
        },
      ],
    };

    service.getExecutionProgress(DEMO_TRIAL_ID);
    TestBed.tick();

    const req = httpMock.expectOne(`${EXECUTION_BASE_URL}/progress`);
    expect(req.request.method).toBe('GET');
    req.flush(mockResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.executionProgressResource.value()).toEqual(mockResponse);
    });
  });

  it('should GET and PUT security countdown', async () => {
    const mockState: SecurityCountdownResponse = {
      status: 'ACTIVE',
      targetEndTime: '2026-03-03T10:20:30Z',
      remainingSeconds: 300,
    };

    // GET
    service.getSecurityCountdownState(DEMO_TRIAL_ID);
    TestBed.tick();

    const getReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/security-countdown`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush(mockState);

    await waitFor(() => {
      TestBed.tick();
      expect(service.securityCountdownResource.value()).toEqual(mockState);
    });

    // PUT
    const requestBody = { action: 'START' as const, durationSeconds: 300 };
    const updatePromise = service.updateSecurityCountdown(DEMO_TRIAL_ID, requestBody);

    const putReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/security-countdown`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual(requestBody);
    putReq.flush(mockState);
    await expect(updatePromise).resolves.toEqual(mockState);
  });

  it('should handle transitions start/pause/interrupt/resume/cancel/finish', async () => {
    // Start
    const startPromise = service.startExecution(DEMO_TRIAL_ID);
    const startReq = httpMock.expectOne((r) => r.url.endsWith(`/fire-trials/${DEMO_TRIAL_ID}/start`));
    expect(startReq.request.method).toBe('POST');
    startReq.flush(null, { status: 200, statusText: 'OK' });
    await startPromise;

    // Pause
    const pausePromise = service.pauseExecution(DEMO_TRIAL_ID);
    const pauseReq = httpMock.expectOne(
      `http://localhost:3000/api/fire-trials-api/1.1.0/fire-trials/${DEMO_TRIAL_ID}/pause`,
    );
    expect(pauseReq.request.method).toBe('POST');
    pauseReq.flush(null, { status: 204, statusText: 'No Content' });
    await pausePromise;

    // Interrupt
    const interruptPromise = service.interruptExecution(DEMO_TRIAL_ID, 'anomaly');
    const interruptReq = httpMock.expectOne(
      `http://localhost:3000/api/fire-trials-api/1.1.0/fire-trials/${DEMO_TRIAL_ID}/interrupt`,
    );
    expect(interruptReq.request.method).toBe('POST');
    expect(interruptReq.request.body).toEqual({ reason: 'anomaly' });
    interruptReq.flush(null, { status: 204, statusText: 'No Content' });
    await interruptPromise;

    // Resume
    const resumePromise = service.resumeExecution(DEMO_TRIAL_ID);
    const resumeReq = httpMock.expectOne(
      `http://localhost:3000/api/fire-trials-api/1.1.0/fire-trials/${DEMO_TRIAL_ID}/resume`,
    );
    expect(resumeReq.request.method).toBe('POST');
    resumeReq.flush(null, { status: 204, statusText: 'No Content' });
    await resumePromise;

    // Cancel
    const cancelPromise = service.cancelExecution(DEMO_TRIAL_ID, 'abort');
    const cancelReq = httpMock.expectOne(
      `http://localhost:3000/api/fire-trials-api/1.1.0/fire-trials/${DEMO_TRIAL_ID}/cancel`,
    );
    expect(cancelReq.request.method).toBe('POST');
    expect(cancelReq.request.body).toEqual({ reason: 'abort' });
    cancelReq.flush(null, { status: 204, statusText: 'No Content' });
    await cancelPromise;

    // Finish
    const finishResponse = { executionFinishedAt: '2026-03-03T12:00:00Z' };
    const finishPromise = service.finishExecution(DEMO_TRIAL_ID);
    const finishReq = httpMock.expectOne((r) => r.url.endsWith(`/fire-trials/${DEMO_TRIAL_ID}/finish`));
    expect(finishReq.request.method).toBe('POST');
    finishReq.flush(finishResponse);
    await expect(finishPromise).resolves.toEqual(finishResponse);
  });

  it('should PUT planning options', async () => {
    const mockPlanning: PlanningResponse = {
      goal: 'Testing api alignment',
      specimens: [{ specimenId: 'spec-1' }],
      planningUser: { id: 'user-1', name: 'Planning User' },
      executionDate: '2026-03-03',
    };

    // PUT Planning
    const reqBody = {
      goal: 'Testing api alignment updated',
      specimens: [{ specimenId: 'spec-1' }],
      planningUserId: 'user-1',
      executionDate: '2026-03-03',
    };
    service.updateExecutionPlanning(DEMO_TRIAL_ID, reqBody);
    TestBed.tick();

    const putReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/planning`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual(reqBody);
    putReq.flush(mockPlanning);

    await waitFor(() => {
      TestBed.tick();
      expect(service.updatePlanningResource.value()).toEqual(mockPlanning);
    });
  });

  it('should POST planning approval', () => {
    const approveBody = { approved: true, comments: 'Good to go' };
    service.approveExecutionPlanning(DEMO_TRIAL_ID, approveBody);
    TestBed.tick();

    const postReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/planning/approve`);
    expect(postReq.request.method).toBe('POST');
    expect(postReq.request.body).toEqual(approveBody);
    postReq.flush(null, { status: 204, statusText: 'No Content' });
    TestBed.tick();
  });

  it('should GET and PUT widget preferences for roles and users', async () => {
    const mockPrefs = { widgetsLayout: [WidgetId.EXECUTION_PREP_JLT, WidgetId.EXECUTION_PREP_TECH] };

    // GET by role
    service.getPreferencesByRole(DEMO_TRIAL_ID, 'HEAD_BALLISTICS_UNIT');
    TestBed.tick();

    const getRoleReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/preferences/roles/HEAD_BALLISTICS_UNIT`);
    expect(getRoleReq.request.method).toBe('GET');
    getRoleReq.flush(mockPrefs);

    await waitFor(() => {
      TestBed.tick();
      expect(service.preferencesByRoleResource.value()).toEqual(mockPrefs);
    });

    // PUT by role
    service.updatePreferencesByRole(DEMO_TRIAL_ID, 'HEAD_BALLISTICS_UNIT', [
      WidgetId.EXECUTION_PREP_JLT,
      WidgetId.EXECUTION_PREP_TECH,
    ]);
    TestBed.tick();

    const putRoleReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/preferences/roles/HEAD_BALLISTICS_UNIT`);
    expect(putRoleReq.request.method).toBe('PUT');
    expect(putRoleReq.request.body).toEqual(mockPrefs);
    putRoleReq.flush(mockPrefs);

    await waitFor(() => {
      TestBed.tick();
      expect(service.updatePreferencesByRoleResource.value()).toEqual(mockPrefs);
    });

    // GET by user
    service.getPreferencesByUser(DEMO_TRIAL_ID, 'john_doe');
    TestBed.tick();

    const getUserReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/preferences/users/john_doe`);
    expect(getUserReq.request.method).toBe('GET');
    getUserReq.flush(mockPrefs);

    await waitFor(() => {
      TestBed.tick();
      expect(service.preferencesByUserResource.value()).toEqual(mockPrefs);
    });

    // PUT by user
    service.updatePreferencesByUser(DEMO_TRIAL_ID, 'john_doe', [WidgetId.EXECUTION_PREP_JLT, 'prep-tech-video']);
    TestBed.tick();

    const putUserReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/preferences/users/john_doe`);
    expect(putUserReq.request.method).toBe('PUT');
    expect(putUserReq.request.body).toEqual({ widgetsLayout: [WidgetId.EXECUTION_PREP_JLT, 'prep-tech-video'] });
    putUserReq.flush({ widgetsLayout: [WidgetId.EXECUTION_PREP_JLT, 'prep-tech-video'] });

    await waitFor(() => {
      TestBed.tick();
      expect(service.updatePreferencesByUserResource.value()).toEqual({
        widgetsLayout: [WidgetId.EXECUTION_PREP_JLT, 'prep-tech-video'],
      });
    });
  });

  it('should GET and PUT readiness profiles and handle single and batch updates', async () => {
    const mockReadiness: ProfilesReadinessResponse = {
      profilesReadiness: [
        {
          profile: 'VELOCITIES',
          seriesReadiness: [{ seriesId: 's-1', isReady: true, observations: 'ok' }],
        },
      ],
    };

    // GET readiness
    service.getProfilesReadiness(DEMO_TRIAL_ID);
    TestBed.tick();

    const getReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/readiness`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush(mockReadiness);

    await waitFor(() => {
      TestBed.tick();
      expect(service.profilesReadinessResource.value()).toEqual(mockReadiness);
    });

    // PUT single series readiness
    const singleSeriesBody = { isReady: true, observations: 'ok' };
    const singleSeriesResponse = { seriesId: 's-1', ...singleSeriesBody };
    const singleSeriesPromise = service.setSeriesProfileReadiness(DEMO_TRIAL_ID, 'VELOCITIES', 's-1', singleSeriesBody);
    TestBed.tick();

    const putReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/readiness/profiles/VELOCITIES/series/s-1`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual(singleSeriesBody);
    putReq.flush(singleSeriesResponse);

    await expect(singleSeriesPromise).resolves.toEqual(singleSeriesResponse);

    // PUT batch readiness with array
    const batchItems = [
      { seriesId: 's-1', isReady: true, observations: 'ok 1' },
      { seriesId: 's-2', isReady: false, observations: 'pending' },
    ];
    const batchPromise = service.setProfileReadiness(DEMO_TRIAL_ID, 'VELOCITIES', batchItems);
    TestBed.tick();

    let req1!: TestRequest;
    await waitFor(() => {
      TestBed.tick();
      const matches = httpMock.match(`${EXECUTION_BASE_URL}/readiness/profiles/VELOCITIES/series/s-1`);
      expect(matches.length).toBe(1);
      req1 = matches[0];
    });
    expect(req1.request.body).toEqual({ isReady: true, observations: 'ok 1' });
    req1.flush(batchItems[0]);

    let req2!: TestRequest;
    await waitFor(() => {
      TestBed.tick();
      const matches = httpMock.match(`${EXECUTION_BASE_URL}/readiness/profiles/VELOCITIES/series/s-2`);
      expect(matches.length).toBe(1);
      req2 = matches[0];
    });
    expect(req2.request.body).toEqual({ isReady: false, observations: 'pending' });
    req2.flush(batchItems[1]);

    let reloadReq!: TestRequest;
    await waitFor(() => {
      TestBed.tick();
      const matches = httpMock.match(`${EXECUTION_BASE_URL}/readiness`);
      expect(matches.length).toBe(1);
      reloadReq = matches[0];
    });
    reloadReq.flush(mockReadiness);

    const batchResult = await batchPromise;
    expect(batchResult).toEqual({ updatedSeries: batchItems, failures: [] });

    service.resetSetProfileReadiness();
    TestBed.tick();
  });

  it('should start all three PRESSURES updates before receiving the first response', async () => {
    const items = [
      { seriesId: 'ed1d366e-c50f-42b8-8a34-d971a68b379d', isReady: true, observations: 'Presiones - OK' },
      { seriesId: '03d42240-b0cf-4036-a1b3-548867838cc0', isReady: true, observations: 'Coemtnario' },
      { seriesId: '4f025fb3-93f5-4801-846b-c20e9f0eb5a3', isReady: true, observations: '' },
    ];
    const reload = vi.spyOn(service, 'getProfilesReadiness').mockImplementation(() => undefined);

    const saving = service.setProfileReadiness(DEMO_TRIAL_ID, 'PRESSURES', items);
    const requests = items.map((item) =>
      httpMock.expectOne(`${EXECUTION_BASE_URL}/readiness/profiles/PRESSURES/series/${item.seriesId}`),
    );

    requests.forEach((request, index) => {
      const item = items[index];
      expect(request.request.method).toBe('PUT');
      expect(request.request.body).toEqual({
        isReady: item.isReady,
        observations: item.observations,
      });
      request.flush(item);
    });

    await expect(saving).resolves.toEqual({ updatedSeries: items, failures: [] });
    expect(reload).toHaveBeenCalledOnce();
    reload.mockRestore();
  });

  it('should keep readiness mutations for different profiles in flight simultaneously', async () => {
    const velocityItem = { seriesId: 'velocity-series', isReady: true, observations: 'Velocities ready' };
    const pressureItem = { seriesId: 'pressure-series', isReady: false, observations: 'Pressure pending' };
    const reload = vi.spyOn(service, 'getProfilesReadiness').mockImplementation(() => undefined);

    const velocitySaving = service.setProfileReadiness(DEMO_TRIAL_ID, 'VELOCITIES', [velocityItem]);
    const pressureSaving = service.setProfileReadiness(DEMO_TRIAL_ID, 'PRESSURES', [pressureItem]);

    const velocityRequest = httpMock.expectOne(
      `${EXECUTION_BASE_URL}/readiness/profiles/VELOCITIES/series/${velocityItem.seriesId}`,
    );
    const pressureRequest = httpMock.expectOne(
      `${EXECUTION_BASE_URL}/readiness/profiles/PRESSURES/series/${pressureItem.seriesId}`,
    );

    expect(velocityRequest.request.method).toBe('PUT');
    expect(velocityRequest.request.body).toEqual({
      isReady: velocityItem.isReady,
      observations: velocityItem.observations,
    });
    expect(pressureRequest.request.method).toBe('PUT');
    expect(pressureRequest.request.body).toEqual({
      isReady: pressureItem.isReady,
      observations: pressureItem.observations,
    });

    velocityRequest.flush(velocityItem);
    pressureRequest.flush(pressureItem);

    await expect(Promise.all([velocitySaving, pressureSaving])).resolves.toEqual([
      { updatedSeries: [velocityItem], failures: [] },
      { updatedSeries: [pressureItem], failures: [] },
    ]);
    expect(reload).toHaveBeenCalledTimes(2);
    reload.mockRestore();
  });

  it('should await every series update and propagate failure without skipping remaining series', async () => {
    const items = ['s-1', 's-2', 's-3'].map((seriesId) => ({ seriesId, isReady: true, observations: '' }));
    const reload = vi.spyOn(service, 'getProfilesReadiness').mockImplementation(() => undefined);
    const settled = vi.fn();
    const saving = service.setProfileReadiness(DEMO_TRIAL_ID, 'PRESSURES', items).then(
      (value) => {
        settled();
        return value;
      },
      (error: unknown) => {
        settled();
        return error;
      },
    );
    const requests = items.map((item) =>
      httpMock.expectOne(`${EXECUTION_BASE_URL}/readiness/profiles/PRESSURES/series/${item.seriesId}`),
    );

    requests[0].flush({ detail: 'Cannot update readiness' }, { status: 500, statusText: 'Server Error' });
    await Promise.resolve();
    expect(settled).not.toHaveBeenCalled();

    requests[1].flush(items[1]);
    requests[2].flush(items[2]);

    await expect(saving).resolves.toMatchObject({
      updatedSeries: items.slice(1),
      failures: [
        {
          profile: 'PRESSURES',
          seriesId: 's-1',
          error: expect.objectContaining({ status: 500 }),
        },
      ],
    });
    expect(settled).toHaveBeenCalledOnce();
    expect(reload).toHaveBeenCalledOnce();
    reload.mockRestore();
  });

  it('should GET and mutate JLT preparation for widget 2', async () => {
    const seriesId = '3fa85f64-5717-4562-b3fc-2c963f66afa1';
    const shotId = '3fa85f64-5717-4562-b3fc-2c963f66bfa3';
    const mockPreparation = {
      jltReadiness: {
        sanitaryServicesReady: true,
        securityReady: true,
        vesselReady: false,
        observations: 'Pendiente validacion final',
      },
      technicalUnitsReadiness: {
        velocities: { isReady: true, observations: 'OK' },
      },
      seriesIsReadyForExecution: false,
    };

    service.getJltPreparation(DEMO_TRIAL_ID, seriesId);
    TestBed.tick();

    const getReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/jlt-preparation?seriesId=${encodeURIComponent(seriesId)}`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush(mockPreparation);

    await waitFor(() => {
      TestBed.tick();
      expect(service.jltPreparationResource.value()).toEqual(mockPreparation);
    });

    const jltBody = {
      sanitaryServicesReady: true,
      securityReady: true,
      vesselReady: true,
      observations: 'Serie lista',
    };
    service.setJltReadiness(DEMO_TRIAL_ID, seriesId, jltBody);
    TestBed.tick();

    const putReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/jlt-preparation/series/${seriesId}`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual(jltBody);
    putReq.flush({
      sanitaryServicesReady: true,
      securityReady: true,
      vesselReady: true,
      observations: 'Serie lista',
    });

    await waitFor(() => {
      TestBed.tick();
      expect(service.setJltReadinessResource.value()).toEqual({
        sanitaryServicesReady: true,
        securityReady: true,
        vesselReady: true,
        observations: 'Serie lista',
      });
    });

    const updatedJltBody = {
      sanitaryServicesReady: true,
      securityReady: true,
      vesselReady: false,
      observations: 'Sin embarcacion',
    };
    const updatePromise = service.updateJltReadiness(DEMO_TRIAL_ID, seriesId, updatedJltBody);
    TestBed.tick();

    const updateReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/jlt-preparation/series/${seriesId}`);
    expect(updateReq.request.method).toBe('PUT');
    expect(updateReq.request.body).toEqual(updatedJltBody);
    updateReq.flush(updatedJltBody);

    await expect(updatePromise).resolves.toEqual(updatedJltBody);

    service.selectShot(DEMO_TRIAL_ID, shotId);
    TestBed.tick();

    const selectReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/jlt-preparation/shots/${shotId}/active`);
    expect(selectReq.request.method).toBe('POST');
    selectReq.flush(null, { status: 200, statusText: 'OK' });

    await waitFor(() => {
      TestBed.tick();
      expect(service.selectShotResource.status()).toBe('resolved');
    });

    service.fireShot(DEMO_TRIAL_ID);
    TestBed.tick();

    const fireReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/jlt-preparation/fire`);
    expect(fireReq.request.method).toBe('POST');
    fireReq.flush(null, { status: 200, statusText: 'OK' });

    await waitFor(() => {
      TestBed.tick();
      expect(service.fireShotResource.status()).toBe('resolved');
    });
  });

  it('should GET, load items by categories, and PUT equipment selection', async () => {
    const mockResponse: string | number | boolean | object | null = [];

    // GET equipment selection
    service.getEquipmentSelector(DEMO_TRIAL_ID);
    TestBed.tick();

    const getReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/equipment-selection`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush(mockResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.equipmentSelectorResource.value()).toEqual(mockResponse);
    });

    // loadEquipmentItemsByCategories
    const loadCategoriesPromise = service.loadEquipmentItemsByCategories([
      EquipmentTypeEnum.DOPPLER_RADAR,
      EquipmentTypeEnum.ANTENNA,
    ]);
    TestBed.tick();

    const radarReq = httpMock.expectOne(
      (r) => r.url.includes('/equipment/items') && r.params.get('categoryId') === EquipmentTypeEnum.DOPPLER_RADAR,
    );
    const antennaReq = httpMock.expectOne(
      (r) => r.url.includes('/equipment/items') && r.params.get('categoryId') === EquipmentTypeEnum.ANTENNA,
    );

    radarReq.flush({
      totalElements: 2,
      items: [
        { id: 101, denominationName: 'Doppler R1', tag: 'RAD-01' },
        { id: null, denominationName: 'Unavailable', tag: null },
      ],
    });
    antennaReq.flush({
      totalElements: 1,
      items: [{ id: 201, denominationName: 'Antenna Horn', tag: 'ANT-01' }],
    });

    const categoryMap = await loadCategoriesPromise;
    expect(categoryMap[EquipmentTypeEnum.DOPPLER_RADAR]).toEqual([{ id: '101', label: 'Doppler R1 / RAD-01' }]);
    expect(categoryMap[EquipmentTypeEnum.ANTENNA]).toEqual([{ id: '201', label: 'Antenna Horn / ANT-01' }]);

    // PUT equipment selection
    const putReqBody: any[] = [];
    service.updateEquipmentSelector(DEMO_TRIAL_ID, putReqBody);
    TestBed.tick();

    const putReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/equipment-selection`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual(putReqBody);
    putReq.flush(null, { status: 200, statusText: 'OK' });

    await waitFor(() => {
      TestBed.tick();
      expect(service.updateEquipmentSelectorResource.value()).toBeUndefined();
    });
  });

  it('should GET, fetch directly, and PUT JLT shot data using series and shot ids', async () => {
    const seriesId = 'series-1';
    const shotId = 'shot-1';
    const mockResponse = {
      jltData: {
        jet: 'JET-001',
        pieceOperator: 'OP-42',
        attackDistance: 12.5,
        attackDistanceUnit: DistanceUnitEnum.MM,
        recoilDistance: 8.3,
        recoilDistanceUnit: DistanceUnitEnum.MM,
        observations: 'Sin incidencias.',
      },
    };

    // Resource GET
    service.getJltShotData(DEMO_TRIAL_ID, seriesId, shotId);
    TestBed.tick();

    const getReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/jlt-shot-data/series/${seriesId}/shots/${shotId}`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush(mockResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.jltShotDataResource.value()).toEqual(mockResponse);
    });

    // Resource PUT
    service.setJltShotData(DEMO_TRIAL_ID, seriesId, shotId, mockResponse.jltData);
    TestBed.tick();

    const putReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/jlt-shot-data/series/${seriesId}/shots/${shotId}`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual(mockResponse.jltData);
    putReq.flush(mockResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.updateJltShotDataResource.value()).toEqual(mockResponse);
    });

    // Direct fetch GET
    const directFetchPromise = service.fetchJltShotData(DEMO_TRIAL_ID, seriesId, shotId);
    TestBed.tick();

    const directReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/jlt-shot-data/series/${seriesId}/shots/${shotId}`);
    expect(directReq.request.method).toBe('GET');
    directReq.flush(mockResponse);
    TestBed.tick();

    const directResult = await directFetchPromise;
    expect(directResult).toEqual(mockResponse);
  });

  it('handles shot velocities data entry GET and PUT resources and direct fetch', async () => {
    const seriesId = '550e8400-e29b-41d4-a716-446655440100';
    const shotId = '550e8400-e29b-41d4-a716-446655440200';
    const mockVelocitiesResponse: ShotVelocitiesResponse = {
      velocities: [
        {
          radarDopplerId: 1,
          antennaId: 4,
          initialVelocity: 850.5,
          initialVelocityUnit: SpeedUnitEnum.M_S,
          softwareUncertainty: 0.5,
          softwareUncertaintyUnit: SpeedUnitEnum.M_S,
          cadence: 600,
          cadenceUnit: CadenceUnitEnum.SPM,
          velocityLoss: 2.1,
          velocityLossUnit: SpeedUnitEnum.M_S,
          observations: 'Sin incidencias.',
        },
      ],
    };

    service.getShotVelocities(DEMO_TRIAL_ID, seriesId, shotId);
    TestBed.tick();

    const getReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/velocities/series/${seriesId}/shots/${shotId}`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush(mockVelocitiesResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.shotVelocitiesResource.value()).toEqual(mockVelocitiesResponse);
    });

    service.setShotVelocity(DEMO_TRIAL_ID, seriesId, shotId, mockVelocitiesResponse.velocities);
    TestBed.tick();

    const putReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/velocities/series/${seriesId}/shots/${shotId}`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual(mockVelocitiesResponse.velocities);
    putReq.flush(mockVelocitiesResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.updateShotVelocitiesResource.value()).toEqual(mockVelocitiesResponse);
    });

    const fetchPromise = service.fetchShotVelocities(DEMO_TRIAL_ID, seriesId, shotId);
    TestBed.tick();

    const fetchReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/velocities/series/${seriesId}/shots/${shotId}`);
    expect(fetchReq.request.method).toBe('GET');
    fetchReq.flush(mockVelocitiesResponse);
    TestBed.tick();

    const directResult = await fetchPromise;
    expect(directResult).toEqual(mockVelocitiesResponse);
  });

  it('handles shot pressures data entry GET and PUT resources and direct fetch', async () => {
    const seriesId = 'series-1';
    const shotId = 'shot-1';
    const mockPressuresResponse: ShotPressuresResponse = {
      timesData: {
        actionTime: 4.5,
        actionTimeUnit: 'MS',
        delayTime: 1.2,
        delayTimeUnit: 'MS',
        observations: 'Tiempos registrados manualmente.',
      },
      piezoPressures: [
        {
          position: 'CLOSING',
          piezoelectricSensorId: 12,
          amplifierId: 15,
          dataAcquisitionSystemId: 20,
          maxPressure: 3200.5,
          maxPressureUnit: 'BAR',
          observations: 'Sin incidencias.',
        },
        {
          position: 'HALF',
          piezoelectricSensorId: 13,
          amplifierId: 16,
          dataAcquisitionSystemId: 21,
          maxPressure: 2800,
          maxPressureUnit: 'BAR',
        },
      ],
      differentialPressureData: {
        positiveDifferentialPressure: 120.5,
        positiveDifferentialPressureUnit: 'BAR',
        negativeDifferentialPressure: -35.2,
        negativeDifferentialPressureUnit: 'BAR',
      },
    };

    service.getShotPressures(DEMO_TRIAL_ID, seriesId, shotId);
    TestBed.tick();

    const getReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/pressures/series/${seriesId}/shots/${shotId}`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush(mockPressuresResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.shotPressuresResource.value()).toEqual(mockPressuresResponse);
    });

    service.setShotPressure(DEMO_TRIAL_ID, seriesId, shotId, mockPressuresResponse);
    TestBed.tick();

    const putReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/pressures/series/${seriesId}/shots/${shotId}`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual(mockPressuresResponse);
    putReq.flush(mockPressuresResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.updateShotPressuresResource.value()).toEqual(mockPressuresResponse);
    });

    const fetchPromise = service.fetchShotPressures(DEMO_TRIAL_ID, seriesId, shotId);
    TestBed.tick();

    const fetchReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/pressures/series/${seriesId}/shots/${shotId}`);
    expect(fetchReq.request.method).toBe('GET');
    fetchReq.flush(mockPressuresResponse);
    TestBed.tick();

    const directResult = await fetchPromise;
    expect(directResult).toEqual(mockPressuresResponse);
  });

  it('handles armament equipment loading, planning armament fetch, shot armament fetch and PUT resource', async () => {
    const seriesId = 'series-1';
    const shotId = 'shot-1';

    const mockWeapons: ArmamentEquipmentItem[] = [
      {
        id: 1,
        tag: 'W-01',
        serialNumber: 'SN-001',
        denominationId: 10,
        denominationName: 'Weapon 105mm',
        modelName: 'M1',
      },
    ];

    // loadArmamentEquipmentItems
    const weaponsPromise = service.loadArmamentEquipmentItems('WEAPON');
    TestBed.tick();

    const weaponsReq = httpMock.expectOne(`${PLANNING_ROOT_URL}/equipment/items?itemType=WEAPON&status=IN_USE`);
    expect(weaponsReq.request.method).toBe('GET');
    weaponsReq.flush({ items: mockWeapons });
    TestBed.tick();

    const weapons = await weaponsPromise;
    expect(weapons).toEqual(mockWeapons);

    const mortarsPromise = service.loadArmamentEquipmentItems('MORTAR');
    TestBed.tick();

    const mortarsReq = httpMock.expectOne(`${PLANNING_ROOT_URL}/equipment/items?itemType=MORTAR&status=IN_USE`);
    expect(mortarsReq.request.method).toBe('GET');
    mortarsReq.flush({ items: [] });
    TestBed.tick();

    expect(await mortarsPromise).toEqual([]);

    // fetchPlanningArmament
    const mockPlanningArmament: PlanningArmamentResponse = {
      series: [
        {
          seriesId: 's-1',
          seriesName: 'Series 1',
          shots: [{ shotId: 'sh-1', armament: { weaponExternalId: 1 } }],
        },
      ],
    };
    const planningArmamentPromise = service.fetchPlanningArmament(DEMO_TRIAL_ID);
    TestBed.tick();

    const planArmReq = httpMock.expectOne(
      `${PLANNING_ROOT_URL}/fire-trials/${DEMO_TRIAL_ID}/planning/armament?revision=execution`,
    );
    expect(planArmReq.request.method).toBe('GET');
    planArmReq.flush(mockPlanningArmament);
    TestBed.tick();

    const planArmResult = await planningArmamentPromise;
    expect(planArmResult).toEqual(mockPlanningArmament);

    // fetchShotArmament
    const mockShotArmament: ShotArmamentResponse = {
      armamentData: {
        weapon: mockWeapons[0],
        tube: null,
        observations: 'All good',
      },
    };
    const shotArmPromise = service.fetchShotArmament(DEMO_TRIAL_ID, seriesId, shotId);
    TestBed.tick();

    const shotArmReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/armament/series/${seriesId}/shots/${shotId}`);
    expect(shotArmReq.request.method).toBe('GET');
    shotArmReq.flush(mockShotArmament);
    TestBed.tick();

    const shotArmResult = await shotArmPromise;
    expect(shotArmResult).toEqual(mockShotArmament);

    // setShotArmament
    const updateBody = { weaponId: 1, tubeId: null, observations: 'Updated armament' };
    service.setShotArmament(DEMO_TRIAL_ID, seriesId, shotId, updateBody);
    TestBed.tick();

    const putArmReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/armament/series/${seriesId}/shots/${shotId}`);
    expect(putArmReq.request.method).toBe('PUT');
    expect(putArmReq.request.body).toEqual(updateBody);
    putArmReq.flush(mockShotArmament);

    await waitFor(() => {
      TestBed.tick();
      expect(service.updateShotArmamentResource.value()).toEqual(mockShotArmament);
    });
  });

  it('loads weapon denominations using the requested item type', async () => {
    const denominationsPromise = service.loadArmamentWeaponDenominations();
    TestBed.tick();

    const request = httpMock.expectOne(`${PLANNING_ROOT_URL}/equipment/denominations?itemType=WEAPON`);
    expect(request.request.method).toBe('GET');
    const denominations = [
      { id: 10, name: 'Cañón 120mm L44', itemType: 'WEAPON' as const, familyId: 10, active: true },
      { id: 11, name: 'Obús 105/37 mm', itemType: 'WEAPON' as const, familyId: 12, active: true },
    ];
    request.flush({ totalElements: denominations.length, items: denominations });
    TestBed.tick();

    await expect(denominationsPromise).resolves.toEqual(denominations);
  });

  it('loads tube denominations filtered by the selected weapon family', async () => {
    const denominationsPromise = service.loadArmamentDenominations('TUBE', 10676);
    TestBed.tick();

    const request = httpMock.expectOne(
      (req) =>
        req.url === `${PLANNING_ROOT_URL}/equipment/denominations` &&
        req.params.get('itemType') === 'TUBE' &&
        req.params.get('familyId') === '10676',
    );
    expect(request.request.method).toBe('GET');
    const denominations = [
      { id: 16, name: 'Tube family 10676', itemType: 'TUBE' as const, familyId: 10676, active: true },
    ];
    request.flush({ totalElements: denominations.length, items: denominations });
    TestBed.tick();

    await expect(denominationsPromise).resolves.toEqual(denominations);
  });

  it('handles bulk armament configuration via HTTP resource and Promise', async () => {
    const bulkPayload: ArmamentBulkConfigurationRequest = {
      assignedSeriesIds: ['s-1', 's-2'],
      weaponId: 21017,
      tubeId: 21099,
      observations: 'Bulk configuration applied',
    };

    service.applyArmamentBulkConfiguration(DEMO_TRIAL_ID, bulkPayload);
    TestBed.tick();

    const bulkResourceReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/armament/bulk-configuration`);
    expect(bulkResourceReq.request.method).toBe('POST');
    expect(bulkResourceReq.request.body).toEqual(bulkPayload);
    bulkResourceReq.flush(null);
    TestBed.tick();

    await waitFor(() => {
      TestBed.tick();
      expect(service.applyArmamentBulkConfigurationResource.hasValue()).toBe(true);
    });
  });

  it('posts bulk JLT MAO configuration and returns updated shot IDs', async () => {
    const body: JltMaoBulkConfigurationRequest = {
      assignedShotIds: ['shot-1', 'shot-2'],
      theoreticalInitialVelocity: 800,
    };
    const response: JltMaoBulkConfigurationResponse = { updatedShotIds: ['shot-1', 'shot-2'] };

    const resultPromise = service.bulkConfigureJltMao(DEMO_TRIAL_ID, body);
    TestBed.tick();

    const request = httpMock.expectOne(`${EXECUTION_BASE_URL}/jlt-mao/bulk-configuration`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(body);
    request.flush(response);
    TestBed.tick();

    await expect(resultPromise).resolves.toEqual(response);
  });

  it('posts bulk MAO topography configuration and returns updated shot IDs', async () => {
    const body: MaoTopographyBulkConfigurationRequest = {
      assignedShotIds: ['shot-1', 'shot-2'],
      pieceX: 500,
      pieceXUnit: DistanceUnitEnum.M,
    };
    const response: MaoTopographyBulkConfigurationResponse = { updatedShotIds: ['shot-1', 'shot-2'] };

    const resultPromise = service.bulkConfigureMaoTopography(DEMO_TRIAL_ID, body);
    TestBed.tick();

    const request = httpMock.expectOne(`${EXECUTION_BASE_URL}/mao-topography/bulk-configuration`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(body);
    request.flush(response);
    TestBed.tick();

    await expect(resultPromise).resolves.toEqual(response);
  });

  it('handles shot munitions (Widget 20) GET and PUT resources and direct fetch', async () => {
    const seriesId = 'series-10';
    const shotId = 'shot-20';
    const mockMunitionResponse: ShotMunitionResponse = {
      munitionData: [
        {
          componentId: '550e8400-e29b-41d4-a716-446655440210',
          identificationData: {
            denominationId: '550e8400-e29b-41d4-a716-446655440212',
            batch: 'LOT-HE-2026-01',
            clientNumber: 'CL-00123',
            observations: 'Ident OK',
          },
          weightData: [
            {
              balanceId: 21031,
              weight: 41.2,
              weightUnit: WeightUnitEnum.G,
              weighingDateTime: '2026-08-21T10:34:12Z',
            },
          ],
          conditioningData: {
            climaticChamberId: 21045,
            chamberEntryDateTime: '2026-08-21T08:00:00Z',
            chamberExitDateTime: '2026-08-21T10:30:00Z',
          },
        },
      ],
    };

    // getShotMunition (httpResource)
    service.getShotMunition(DEMO_TRIAL_ID, seriesId, shotId);
    TestBed.tick();

    const getReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/munitions/series/${seriesId}/shots/${shotId}`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush(mockMunitionResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.shotMunitionResource.value()).toEqual(mockMunitionResponse);
    });

    // fetchShotMunition (Promise)
    const directFetchPromise = service.fetchShotMunition(DEMO_TRIAL_ID, seriesId, shotId);
    TestBed.tick();

    const directGetReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/munitions/series/${seriesId}/shots/${shotId}`);
    expect(directGetReq.request.method).toBe('GET');
    directGetReq.flush(mockMunitionResponse);
    TestBed.tick();

    const directResult = await directFetchPromise;
    expect(directResult).toEqual(mockMunitionResponse);

    // setShotMunition (httpResource)
    const updateBody: ShotMunitionRequest = {
      components: [
        {
          componentId: '550e8400-e29b-41d4-a716-446655440210',
          identificationData: {
            denominationId: 212,
            batch: 'LOT-HE-2026-02',
            clientNumber: 'CL-00124',
          },
        },
      ],
    };

    service.setShotMunition(DEMO_TRIAL_ID, seriesId, shotId, updateBody);
    TestBed.tick();

    const putReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/munitions/series/${seriesId}/shots/${shotId}`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual(updateBody);
    putReq.flush(mockMunitionResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.updateShotMunitionResource.value()).toEqual(mockMunitionResponse);
    });

    // updateShotMunition (Promise)
    const updatePromise = service.updateShotMunition(DEMO_TRIAL_ID, seriesId, shotId, updateBody);
    TestBed.tick();

    const putPromiseReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/munitions/series/${seriesId}/shots/${shotId}`);
    expect(putPromiseReq.request.method).toBe('PUT');
    expect(putPromiseReq.request.body).toEqual(updateBody);
    putPromiseReq.flush(mockMunitionResponse);
    TestBed.tick();

    const updateResult = await updatePromise;
    expect(updateResult).toEqual(mockMunitionResponse);
  });

  it('posts bulk munition conditioning and returns updated shot IDs', async () => {
    const body: MunitionConditioningBulkConfigurationRequest = {
      assignedShotIds: ['shot-1', 'shot-2'],
      components: [
        {
          componentId: 'component-1',
          conditioningData: {
            climaticChamberId: 21045,
            chamberEntryDateTime: '2026-08-21T08:00:00Z',
            chamberExitDateTime: '2026-08-21T10:30:00Z',
          },
        },
      ],
    };
    const response: MunitionConditioningBulkConfigurationResponse = { updatedShotIds: body.assignedShotIds };

    const resultPromise = service.applyMunitionConditioningBulkConfiguration(DEMO_TRIAL_ID, body);
    TestBed.tick();

    const request = httpMock.expectOne(`${EXECUTION_BASE_URL}/munitions/bulk-configuration`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(body);
    request.flush(response);
    TestBed.tick();

    await expect(resultPromise).resolves.toEqual(response);
  });

  it('fetches planning munition options and resolves component labels and options per series', async () => {
    const trialId = DEMO_TRIAL_ID;
    const mockCatalog = [
      { id: 'type-do', label: 'Disparo Organizado', category: 'MUNITION' },
      { id: 'type-esp', label: 'Espoleta', category: 'MUNITION_COMPONENT' },
      { id: 'type-gm', label: 'Granada mortero', category: 'MUNITION' },
    ];
    const mockPlanningMunitions = {
      series: [
        {
          seriesId: 'series-initial',
          seriesName: 'Serie inicial',
          configurations: [
            {
              id: 'config-1',
              denomination: {
                id: 'denom-do',
                munitionTypeId: 'type-do',
                name: 'D. O. 105 mm M1 TP inerte',
              },
              batch: 'LOT-DO-001',
              clientNumber: 'DO-001',
              components: [
                {
                  id: 'comp-1',
                  type: { id: 'type-esp', label: 'Espoleta' },
                  denomination: { id: 'denom-esp', name: 'Espoleta 4AP' },
                  batch: 'LOT-ESP-002',
                  clientNumber: '34',
                },
              ],
              assignedShotIds: ['shot-init-1'],
            },
          ],
        },
        {
          seriesId: 'series-aseg',
          seriesName: 'Serie aseguramiento',
          configurations: [
            {
              id: 'config-2',
              denomination: {
                id: 'denom-gm',
                munitionTypeId: 'type-gm',
                name: 'Granada mortero 81 mm HC',
              },
              batch: 'LOT-GM-003',
              clientNumber: 'GM-001',
              components: [],
              assignedShotIds: ['shot-aseg-1'],
            },
          ],
        },
      ],
    };

    const promise = service.fetchPlanningMunitionOptions(trialId);
    TestBed.tick();

    const catalogReq = httpMock.expectOne(`${WAREHOUSE_BASE_URL}/munition-types?pageSize=100&active=true`);
    expect(catalogReq.request.method).toBe('GET');
    catalogReq.flush(mockCatalog);

    const warehouseReq = httpMock.expectOne(`${WAREHOUSE_BASE_URL}/denominations?pageSize=100&active=true`);
    expect(warehouseReq.request.method).toBe('GET');
    warehouseReq.flush({ items: [] });

    const planningReq = httpMock.expectOne(`${PLANNING_BASE_URL}/munitions?revision=execution`);
    expect(planningReq.request.method).toBe('GET');
    planningReq.flush(mockPlanningMunitions);
    TestBed.tick();

    const result = await promise;

    const initialSeriesOptions = result.optionsBySeries['series-initial'];
    expect(initialSeriesOptions).toBeDefined();
    expect(initialSeriesOptions.componentTypes).toHaveLength(2);
    expect(initialSeriesOptions.componentTypes.map((c) => c.label)).toEqual(['Disparo Organizado', 'Espoleta']);
    expect(initialSeriesOptions.denominations).toHaveLength(2);
    expect(initialSeriesOptions.componentData['type-do']).toEqual({
      componentTypeId: 'type-do',
      denominationId: 'denom-do',
      batch: 'LOT-DO-001',
      clientNumber: 'DO-001',
    });
    expect(initialSeriesOptions.componentData['type-esp']).toEqual({
      componentTypeId: 'type-esp',
      denominationId: 'denom-esp',
      batch: 'LOT-ESP-002',
      clientNumber: '34',
    });

    const asegSeriesOptions = result.optionsBySeries['series-aseg'];
    expect(asegSeriesOptions).toBeDefined();
    expect(asegSeriesOptions.componentTypes).toHaveLength(1);
    expect(asegSeriesOptions.componentTypes[0].label).toBe('Granada mortero');
    expect(asegSeriesOptions.denominations).toHaveLength(1);
    expect(asegSeriesOptions.denominations[0].name).toBe('Granada mortero 81 mm HC');
    expect(asegSeriesOptions.componentData['type-gm']).toEqual({
      componentTypeId: 'type-gm',
      denominationId: 'denom-gm',
      batch: 'LOT-GM-003',
      clientNumber: 'GM-001',
    });
  });

  it('fetches all warehouse denominations when planning munitions response has components without denomination', async () => {
    const trialId = DEMO_TRIAL_ID;
    const mockCatalog = [{ id: 'type-esp', label: 'Espoleta', category: 'MUNITION_COMPONENT' }];
    const mockPlanningMunitions = {
      series: [
        {
          seriesId: 'series-test',
          seriesName: 'Serie Test',
          configurations: [
            {
              id: 'config-unassigned',
              assignedShotIds: ['shot-test-1'],
              components: [
                {
                  id: 'comp-1',
                  type: { id: 'type-esp', label: 'Espoleta' },
                  denomination: null,
                },
              ],
            },
          ],
        },
      ],
    };
    const mockWarehouseDenominations = {
      items: [
        {
          id: 'denom-wh-1',
          name: 'Espoleta M578',
          active: true,
          munitionType: { id: 'type-esp', name: 'Espoleta' },
        },
        {
          id: 'denom-wh-2',
          name: 'Espoleta 4AP',
          active: true,
          munitionType: { id: 'type-esp', name: 'Espoleta' },
        },
        {
          id: 'denom-wh-other',
          name: 'Granada 155mm',
          active: true,
          munitionType: { id: 'type-other', name: 'Granada' },
        },
      ],
    };

    const promise = service.fetchPlanningMunitionOptions(trialId);
    TestBed.tick();

    const catalogReq = httpMock.expectOne(`${WAREHOUSE_BASE_URL}/munition-types?pageSize=100&active=true`);
    catalogReq.flush(mockCatalog);

    const warehouseDenomsReq = httpMock.expectOne(`${WAREHOUSE_BASE_URL}/denominations?pageSize=100&active=true`);
    expect(warehouseDenomsReq.request.method).toBe('GET');
    warehouseDenomsReq.flush(mockWarehouseDenominations);

    const planningReq = httpMock.expectOne(`${PLANNING_BASE_URL}/munitions?revision=execution`);
    planningReq.flush(mockPlanningMunitions);
    TestBed.tick();

    const result = await promise;
    const seriesOptions = result.optionsBySeries['series-test'];
    expect(seriesOptions).toBeDefined();
    expect(seriesOptions?.componentTypes).toHaveLength(1);
    expect(seriesOptions?.componentTypes[0]?.id).toBe('type-esp');

    // Denominations should contain all matching warehouse denominations for type-esp
    expect(seriesOptions?.denominations).toHaveLength(2);
    expect(seriesOptions?.denominations.map((d) => d.id)).toEqual(['denom-wh-1', 'denom-wh-2']);
    expect(seriesOptions?.componentData['type-esp']).toEqual({
      componentTypeId: 'type-esp',
      denominationId: null,
      batch: null,
      clientNumber: null,
    });
  });

  it('fetches denomination stock batches sorted by newest stock item without status filter', async () => {
    const promise = service.fetchAvailableStockBatches(['den-01', 'den-02', 'den-01']);
    TestBed.tick();

    const request = httpMock.expectOne((req) => req.url === `${WAREHOUSE_BASE_URL}/stock`);
    expect(request.request.method).toBe('GET');
    expect(request.request.params.has('status')).toBe(false);
    expect(request.request.params.get('page')).toBe('1');
    expect(request.request.params.get('pageSize')).toBe('200');
    expect(request.request.params.get('sort')).toBe('createdAt;desc');
    expect(request.request.params.getAll('denominationIds')).toEqual(['den-01', 'den-02']);
    request.flush({
      items: [
        { denomination: { id: 'den-01' }, batch: 'LOT-01' },
        { denomination: { id: 'den-02' }, batch: 'LOT-02' },
        { denomination: { id: 'den-03' }, batch: null },
      ],
    });
    TestBed.tick();

    await expect(promise).resolves.toEqual([
      { denominationId: 'den-01', batch: 'LOT-01' },
      { denominationId: 'den-02', batch: 'LOT-02' },
    ]);
  });

  it('does not request stock batches without denomination ids', async () => {
    await expect(service.fetchAvailableStockBatches([])).resolves.toEqual([]);
    httpMock.expectNone(`${WAREHOUSE_BASE_URL}/stock`);
  });

  it('fetchWarehouseDenominations queries warehouse denominations filtered by munitionTypeId', async () => {
    const mockWarehouseDenominations = {
      items: [
        {
          id: 'denom-esp-1',
          name: 'Espoleta M578',
          active: true,
          munitionType: { id: 'type-esp', name: 'Espoleta' },
        },
      ],
    };

    const promise = service.fetchWarehouseDenominations('type-esp');
    TestBed.tick();

    const req = httpMock.expectOne(
      `${WAREHOUSE_BASE_URL}/denominations?pageSize=100&active=true&munitionTypeId=type-esp`,
    );
    expect(req.request.method).toBe('GET');
    req.flush(mockWarehouseDenominations);
    TestBed.tick();

    const result = await promise;
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual({
      id: 'denom-esp-1',
      name: 'Espoleta M578',
      componentTypeId: 'type-esp',
      batch: null,
      clientNumber: null,
    });
  });

  it('handles shot manometer pressures (Widget 21) GET and PUT resources and direct fetch', async () => {
    const seriesId = 'series-21';
    const shotId = 'shot-21';
    const mockManometerResponse: ShotManometerPressuresResponse = {
      calibryCalculation: { status: 'UP_TO_DATE', calculatedAt: '2026-03-03T10:15:30Z', error: null },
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
          h3Unit: DistanceUnitEnum.UM,
          h4: 126.0,
          h4Unit: DistanceUnitEnum.UM,
          h5: 125.6,
          h5Unit: DistanceUnitEnum.UM,
          observations: 'Lecturas registradas',
          averageHeight: 4.81,
          averageHeightUnit: DistanceUnitEnum.MM,
          pressure: 3065.1346922749963,
          pressureUnit: 'BAR',
        },
      ],
    };

    // getShotManometerPressures (httpResource)
    service.getShotManometerPressures(DEMO_TRIAL_ID, seriesId, shotId);
    TestBed.tick();

    const getReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/manometer-pressures/series/${seriesId}/shots/${shotId}`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush(mockManometerResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.shotManometerPressuresResource.value()).toEqual(mockManometerResponse);
    });

    // fetchShotManometerPressures (Promise)
    const directFetchPromise = service.fetchShotManometerPressures(DEMO_TRIAL_ID, seriesId, shotId);
    TestBed.tick();

    const directGetReq = httpMock.expectOne(
      `${EXECUTION_BASE_URL}/manometer-pressures/series/${seriesId}/shots/${shotId}`,
    );
    expect(directGetReq.request.method).toBe('GET');
    directGetReq.flush(mockManometerResponse);
    TestBed.tick();

    const directResult = await directFetchPromise;
    expect(directResult).toEqual(mockManometerResponse);

    // setShotManometerPressures (httpResource)
    const updateBody: ShotManometerPressuresRequest = [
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
        h3Unit: DistanceUnitEnum.UM,
        h4: 126.0,
        h4Unit: DistanceUnitEnum.UM,
        h5: 125.6,
        h5Unit: DistanceUnitEnum.UM,
        observations: 'Lecturas registradas',
      },
    ];

    service.setShotManometerPressures(DEMO_TRIAL_ID, seriesId, shotId, updateBody);
    TestBed.tick();

    const putReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/manometer-pressures/series/${seriesId}/shots/${shotId}`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual(updateBody);
    putReq.flush(mockManometerResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.updateShotManometerPressuresResource.value()).toEqual(mockManometerResponse);
    });

    // updateShotManometerPressures (Promise)
    const updatePromise = service.updateShotManometerPressures(DEMO_TRIAL_ID, seriesId, shotId, updateBody);
    TestBed.tick();

    const putPromiseReq = httpMock.expectOne(
      `${EXECUTION_BASE_URL}/manometer-pressures/series/${seriesId}/shots/${shotId}`,
    );
    expect(putPromiseReq.request.method).toBe('PUT');
    expect(putPromiseReq.request.body).toEqual(updateBody);
    putPromiseReq.flush(mockManometerResponse);
    TestBed.tick();

    const updateResult = await updatePromise;
    expect(updateResult).toEqual(mockManometerResponse);
  });

  it('handles jlt-mao GET and PUT resources and direct fetch', async () => {
    const seriesId = 'series-jlt-mao';
    const shotId = 'shot-jlt-mao';
    const mockResponse = {}; // Mock vacío suficiente para el test de enrutamiento
    const updateBody = {};

    // GET (httpResource)
    service.getShotJltMao(DEMO_TRIAL_ID, seriesId, shotId);
    TestBed.tick();

    const getReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/jlt-mao/series/${seriesId}/shots/${shotId}`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush(mockResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.shotShotJltMaoResource.value()).toEqual(mockResponse);
    });

    // fetch (Promise)
    const directFetchPromise = service.fetchShotJltMao(DEMO_TRIAL_ID, seriesId, shotId);
    TestBed.tick();

    const directGetReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/jlt-mao/series/${seriesId}/shots/${shotId}`);
    expect(directGetReq.request.method).toBe('GET');
    directGetReq.flush(mockResponse);
    TestBed.tick();

    const directResult = await directFetchPromise;
    expect(directResult).toEqual(mockResponse);

    // PUT (httpResource)
    service.setShotJltMao(DEMO_TRIAL_ID, seriesId, shotId, updateBody as any);
    TestBed.tick();

    const putReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/jlt-mao/series/${seriesId}/shots/${shotId}`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual(updateBody);
    putReq.flush(mockResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.updateShotJltMaoResource.value()).toEqual(mockResponse);
    });

    // update (Promise)
    const updatePromise = service.updateShotJltMao(DEMO_TRIAL_ID, seriesId, shotId, updateBody as any);
    TestBed.tick();

    const putPromiseReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/jlt-mao/series/${seriesId}/shots/${shotId}`);
    expect(putPromiseReq.request.method).toBe('PUT');
    expect(putPromiseReq.request.body).toEqual(updateBody);
    putPromiseReq.flush(mockResponse);
    TestBed.tick();

    const updateResult = await updatePromise;
    expect(updateResult).toEqual(mockResponse);
  });

  it('handles mao-topography GET and PUT resources and direct fetch', async () => {
    const seriesId = 'series-mao-topography';
    const shotId = 'shot-mao-topography';
    const mockResponse = {}; // Mock vacío suficiente para el test de enrutamiento
    const updateBody = {};

    // GET (httpResource)
    service.getShotMaoTopography(DEMO_TRIAL_ID, seriesId, shotId);
    TestBed.tick();

    const getReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/mao-topography/series/${seriesId}/shots/${shotId}`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush(mockResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.shotShotMaoTopographyResource.value()).toEqual(mockResponse);
    });

    // fetch (Promise)
    const directFetchPromise = service.fetchShotMaoTopography(DEMO_TRIAL_ID, seriesId, shotId);
    TestBed.tick();

    const directGetReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/mao-topography/series/${seriesId}/shots/${shotId}`);
    expect(directGetReq.request.method).toBe('GET');
    directGetReq.flush(mockResponse);
    TestBed.tick();

    const directResult = await directFetchPromise;
    expect(directResult).toEqual(mockResponse);

    // PUT (httpResource)
    service.setShotMaoTopography(DEMO_TRIAL_ID, seriesId, shotId, updateBody as any);
    TestBed.tick();

    const putReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/mao-topography/series/${seriesId}/shots/${shotId}`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual(updateBody);
    putReq.flush(mockResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.updateShotMaoTopographyResource.value()).toEqual(mockResponse);
    });

    // update (Promise)
    const updatePromise = service.updateShotMaoTopography(DEMO_TRIAL_ID, seriesId, shotId, updateBody as any);
    TestBed.tick();

    const putPromiseReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/mao-topography/series/${seriesId}/shots/${shotId}`);
    expect(putPromiseReq.request.method).toBe('PUT');
    expect(putPromiseReq.request.body).toEqual(updateBody);
    putPromiseReq.flush(mockResponse);
    TestBed.tick();

    const updateResult = await updatePromise;
    expect(updateResult).toEqual(mockResponse);
  });

  it('handles topography GET and PUT resources and direct fetch', async () => {
    const seriesId = 'series-topography';
    const shotId = 'shot-topography';
    const mockResponse = {}; // Mock vacío suficiente para el test de enrutamiento
    const updateBody = {};

    // GET (httpResource)
    service.getShotTopography(DEMO_TRIAL_ID, seriesId, shotId);
    TestBed.tick();

    const getReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/topography/series/${seriesId}/shots/${shotId}`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush(mockResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.shotShotTopographyResource.value()).toEqual(mockResponse);
    });

    // fetch (Promise)
    const directFetchPromise = service.fetchShotTopography(DEMO_TRIAL_ID, seriesId, shotId);
    TestBed.tick();

    const directGetReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/topography/series/${seriesId}/shots/${shotId}`);
    expect(directGetReq.request.method).toBe('GET');
    directGetReq.flush(mockResponse);
    TestBed.tick();

    const directResult = await directFetchPromise;
    expect(directResult).toEqual(mockResponse);

    // PUT (httpResource)
    service.setShotTopography(DEMO_TRIAL_ID, seriesId, shotId, updateBody as any);
    TestBed.tick();

    const putReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/topography/series/${seriesId}/shots/${shotId}`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual(updateBody);
    putReq.flush(mockResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.updateShotTopographyResource.value()).toEqual(mockResponse);
    });

    // update (Promise)
    const updatePromise = service.updateShotTopography(DEMO_TRIAL_ID, seriesId, shotId, updateBody as any);
    TestBed.tick();

    const putPromiseReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/topography/series/${seriesId}/shots/${shotId}`);
    expect(putPromiseReq.request.method).toBe('PUT');
    expect(putPromiseReq.request.body).toEqual(updateBody);
    putPromiseReq.flush(mockResponse);
    TestBed.tick();

    const updateResult = await updatePromise;
    expect(updateResult).toEqual(mockResponse);
  });

  it('handles trajectography GET and PUT resources and direct fetch', async () => {
    const seriesId = 'series-trajectography';
    const shotId = 'shot-trajectography';
    const mockResponse = {}; // Mock vacío suficiente para el test de enrutamiento
    const updateBody = {};

    // GET (httpResource)
    service.getShotTrajectography(DEMO_TRIAL_ID, seriesId, shotId);
    TestBed.tick();

    const getReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/trajectography/series/${seriesId}/shots/${shotId}`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush(mockResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.shotShotTrajectographyResource.value()).toEqual(mockResponse);
    });

    // fetch (Promise)
    const directFetchPromise = service.fetchShotTrajectography(DEMO_TRIAL_ID, seriesId, shotId);
    TestBed.tick();

    const directGetReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/trajectography/series/${seriesId}/shots/${shotId}`);
    expect(directGetReq.request.method).toBe('GET');
    directGetReq.flush(mockResponse);
    TestBed.tick();

    const directResult = await directFetchPromise;
    expect(directResult).toEqual(mockResponse);

    // PUT (httpResource)
    service.setShotTrajectography(DEMO_TRIAL_ID, seriesId, shotId, updateBody as any);
    TestBed.tick();

    const putReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/trajectography/series/${seriesId}/shots/${shotId}`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual(updateBody);
    putReq.flush(mockResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.updateShotTrajectographyResource.value()).toEqual(mockResponse);
    });

    // update (Promise)
    const updatePromise = service.updateShotTrajectography(DEMO_TRIAL_ID, seriesId, shotId, updateBody as any);
    TestBed.tick();

    const putPromiseReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/trajectography/series/${seriesId}/shots/${shotId}`);
    expect(putPromiseReq.request.method).toBe('PUT');
    expect(putPromiseReq.request.body).toEqual(updateBody);
    putPromiseReq.flush(mockResponse);
    TestBed.tick();

    const updateResult = await updatePromise;
    expect(updateResult).toEqual(mockResponse);
  });

  it('handles acoustic-level GET and PUT resources and direct fetch', async () => {
    const seriesId = 'series-acoustic-level';
    const shotId = 'shot-acoustic-level';
    const mockResponse = {}; // Mock vacío suficiente para el test de enrutamiento
    const updateBody = {};

    // GET (httpResource)
    service.getShotAcousticLevel(DEMO_TRIAL_ID, seriesId, shotId);
    TestBed.tick();

    const getReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/acoustic-level/series/${seriesId}/shots/${shotId}`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush(mockResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.shotShotAcousticLevelResource.value()).toEqual(mockResponse);
    });

    // fetch (Promise)
    const directFetchPromise = service.fetchShotAcousticLevel(DEMO_TRIAL_ID, seriesId, shotId);
    TestBed.tick();

    const directGetReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/acoustic-level/series/${seriesId}/shots/${shotId}`);
    expect(directGetReq.request.method).toBe('GET');
    directGetReq.flush(mockResponse);
    TestBed.tick();

    const directResult = await directFetchPromise;
    expect(directResult).toEqual(mockResponse);

    // PUT (httpResource)
    service.setShotAcousticLevel(DEMO_TRIAL_ID, seriesId, shotId, updateBody as any);
    TestBed.tick();

    const putReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/acoustic-level/series/${seriesId}/shots/${shotId}`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual(updateBody);
    putReq.flush(mockResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.updateShotAcousticLevelResource.value()).toEqual(mockResponse);
    });

    // update (Promise)
    const updatePromise = service.updateShotAcousticLevel(DEMO_TRIAL_ID, seriesId, shotId, updateBody as any);
    TestBed.tick();

    const putPromiseReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/acoustic-level/series/${seriesId}/shots/${shotId}`);
    expect(putPromiseReq.request.method).toBe('PUT');
    expect(putPromiseReq.request.body).toEqual(updateBody);
    putPromiseReq.flush(mockResponse);
    TestBed.tick();

    const updateResult = await updatePromise;
    expect(updateResult).toEqual(mockResponse);
  });

  it('handles video data GET and PUT resources and direct fetch', async () => {
    const seriesId = 'series-video';
    const shotId = 'shot-video';
    const mockResponse: ShotVideoDataResponse = {
      highSpeedVideoData: {
        cameraId: 21051,
        recorderId: 21073,
        channel: 1,
        measurements: [{ measureId: 'measure-1', observedResult: 'Observed result' }],
      },
      conventionalVideoData: null,
      observations: 'Shared observations',
    };
    const updateBody: ShotVideoDataRequest = mockResponse;

    service.getShotVideoData(DEMO_TRIAL_ID, seriesId, shotId);
    TestBed.tick();

    const getReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/video/series/${seriesId}/shots/${shotId}`);
    expect(getReq.request.method).toBe('GET');
    getReq.flush(mockResponse);

    await waitFor(() => {
      TestBed.tick();
      expect(service.shotVideoDataResource.value()).toEqual(mockResponse);
    });

    const directFetchPromise = service.fetchShotVideoData(DEMO_TRIAL_ID, seriesId, shotId);
    TestBed.tick();

    const directGetReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/video/series/${seriesId}/shots/${shotId}`);
    expect(directGetReq.request.method).toBe('GET');
    directGetReq.flush(mockResponse);
    TestBed.tick();

    await expect(directFetchPromise).resolves.toEqual(mockResponse);

    const updatePromise = service.updateShotVideoData(DEMO_TRIAL_ID, seriesId, shotId, updateBody);
    TestBed.tick();

    const putReq = httpMock.expectOne(`${EXECUTION_BASE_URL}/video/series/${seriesId}/shots/${shotId}`);
    expect(putReq.request.method).toBe('PUT');
    expect(putReq.request.body).toEqual(updateBody);
    putReq.flush(mockResponse);
    TestBed.tick();

    await expect(updatePromise).resolves.toEqual(mockResponse);
  });
});
