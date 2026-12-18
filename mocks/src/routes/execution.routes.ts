import { Router } from 'express';

import {
  CalibryCalculationConflict,
  getCalibryCalculation,
  recalculateCalibryCalculation,
} from '../fixtures/execution/calibry-calculation-dispatcher';
import {
  getEquipmentSelectorState,
  updateEquipmentSelectorState,
} from '../fixtures/execution/equipment-selector-store';
import {
  applyArmamentBulkConfiguration,
  applyJltMaoBulkConfiguration,
  applyMaoTopographyBulkConfiguration,
  applyMunitionConditioningBulkConfiguration,
  approvePlanning,
  bumpPlanningVersion,
  getCountdownState,
  getExecutionState,
  getJltPreparation,
  getJltShotData,
  getPlanningState,
  getReadiness,
  getShotAcousticLevel,
  getShotArmament,
  getShotIpgPressures,
  getShotJltMao,
  getShotManometerPressures,
  getShotMaoTopography,
  getShotMetcmExecutionState,
  getShotMunition,
  getShotPressures,
  getShotTopography,
  getShotTrajectography,
  getShotVelocities,
  getShotVideoData,
  getTrialOverpressureInfo,
  isTrialOverpressureInfoRequest,
  registerFireShot,
  selectActiveShot,
  setExecutionStatus,
  setJltReadiness,
  setJltShotData,
  setSeriesProfileReadiness,
  setShotAcousticLevel,
  setShotArmament,
  setShotIpgPressures,
  setShotJltMao,
  setShotManometerPressures,
  setShotMaoTopography,
  setShotMunition,
  setShotPressure,
  setShotTopography,
  setShotTrajectography,
  setShotVelocity,
  setShotVideoData,
  setTrialOverpressureInfo,
  updateCountdownState,
} from '../fixtures/execution/execution-store';
import { getActiveTrialMetcmDocumentId } from '../fixtures/trials-docs/trials-docs-dispatcher';
import { getFixture } from '../utils';

export const executionRouter = Router();

executionRouter.get('/:centerId/fire-trials/:fireTrialId/execution/overpressure-info', (req, res) => {
  try {
    res.status(200).json(getTrialOverpressureInfo(req.params['centerId'], req.params['fireTrialId']));
  } catch (error) {
    res
      .status(404)
      .json({ title: 'Not Found', status: 404, detail: error instanceof Error ? error.message : 'Not found' });
  }
});

executionRouter.put('/:centerId/fire-trials/:fireTrialId/execution/overpressure-info', (req, res) => {
  const body: unknown = req.body;
  if (!isTrialOverpressureInfoRequest(body)) {
    res.status(400).json({ title: 'Bad Request', status: 400, detail: 'INVALID_OVERPRESSURE_INFO' });
    return;
  }
  try {
    res.status(200).json(setTrialOverpressureInfo(req.params['centerId'], req.params['fireTrialId'], body));
  } catch (error) {
    res
      .status(404)
      .json({ title: 'Not Found', status: 404, detail: error instanceof Error ? error.message : 'Not found' });
  }
});

executionRouter.get('/:centerId/fire-trials/:fireTrialId/execution/trajectography-radar/orientation', (_req, res) => {
  const response = getFixture('fixtures/execution', 'execution-trajectography-radar-orientation-fixture.json');
  res.status(200).json(response);
});

// [Widget 24] Obtener bloque METCM original del disparo
executionRouter.get(
  '/:centerId/fire-trials/:fireTrialId/execution/metcm/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };
    const documentId = req.query['documentId'];

    if (
      typeof documentId !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(documentId)
    ) {
      res.status(400).json({ title: 'Bad Request', status: 400, detail: 'Invalid documentId UUID' });
      return;
    }

    if (getActiveTrialMetcmDocumentId(fireTrialId) !== documentId) {
      res
        .status(404)
        .json({ title: 'Not Found', status: 404, detail: 'Active METCM document not found for fire trial' });
      return;
    }

    const shot = getShotMetcmExecutionState(fireTrialId, seriesId, shotId);
    if (!shot) {
      res.status(404).json({ title: 'Not Found', status: 404, detail: 'Shot not found' });
      return;
    }
    if (shot.status !== 'FIRED' || !shot.updatedAt) {
      res.status(409).json({
        title: 'Conflict',
        status: 409,
        detail: 'Shot must be FIRED and have an execution timestamp',
      });
      return;
    }

    const response = getFixture('fixtures/execution', 'execution-metcm-fixture.json');
    res.status(200).json(response);
  },
);

// ==========================================
// EXECUTION STATE
// ==========================================

// Obtener estado de la ejecución para polling
executionRouter.get('/:centerId/fire-trials/:fireTrialId/execution/state', (req, res) => {
  const state = getExecutionState(req.params['fireTrialId']);
  res.status(200).json(state);
});

// Obtener progreso actual de series y disparos
executionRouter.get('/:centerId/fire-trials/:fireTrialId/execution/progress', (req, res) => {
  const progress = getFixture('fixtures/execution', 'execution-progress-fixture.json');
  res.status(200).json(progress);
});

executionRouter.get('/:centerId/fire-trials/:fireTrialId/execution/shot-measurements', (req, res) => {
  const measurements = getFixture<{
    calibryCalculation: {
      status: 'NO_DATA' | 'PENDING' | 'CALCULATING' | 'UP_TO_DATE' | 'ERROR';
      calculatedAt: string | null;
      error: { code: string; message: string } | null;
    };
    series: unknown[];
  }>('fixtures/execution', 'execution-shot-measurements-fixture.json');
  res.status(200).json({
    ...measurements,
    calibryCalculation: getCalibryCalculation(req.params['fireTrialId'], measurements.calibryCalculation),
  });
});

executionRouter.post('/:centerId/fire-trials/:fireTrialId/execution/calibry-calculation', async (req, res, next) => {
  const procedure = req.query['procedure'];
  if (
    procedure !== undefined &&
    procedure !== 'CET_SEG_VEL' &&
    procedure !== 'CET_MAO' &&
    procedure !== 'CET_PRES_MAN' &&
    procedure !== 'CET_ACON_MUNI'
  ) {
    res.status(400).json({ title: 'Invalid Calibry procedure', status: 400 });
    return;
  }
  try {
    const calculations = await recalculateCalibryCalculation(req.params['fireTrialId'], procedure, {
      force: req.query['force'] === 'true',
      simulateError: req.query['error'] === 'true',
    });
    res.status(200).json(calculations);
  } catch (error) {
    if (error instanceof CalibryCalculationConflict) {
      res.status(409).json({ title: error.message, status: 409 });
      return;
    }
    next(error);
  }
});

executionRouter.get('/:centerId/fire-trials/:fireTrialId/execution/propellant-charge-adjustment', (_req, res) => {
  const adjustment = getFixture<{
    points: Array<{
      shotId: string;
      powderWeight: number;
      powderWeightUnit: string;
      velocity: number;
      velocityUnit: string;
    }>;
    regression?: { slope: number; intercept: number; rSquared?: number | null } | null;
    powderWeightAtNominalSpeed?: number | null;
    adjustedPowderWeight?: number | null;
  }>('fixtures/execution', 'execution-propellant-charge-adjustment-fixture.json');
  const rawShotIds = _req.query['shotIds'];
  const shotIds =
    typeof rawShotIds === 'string'
      ? [rawShotIds]
      : Array.isArray(rawShotIds)
        ? rawShotIds.filter((shotId): shotId is string => typeof shotId === 'string')
        : [];
  const points = shotIds.flatMap((shotId, index) => {
    const sourcePoint = adjustment.points[index % adjustment.points.length];
    return sourcePoint ? [{ ...sourcePoint, shotId }] : [];
  });
  res.status(200).json({ ...adjustment, points });
});

executionRouter.get(
  '/:centerId/fire-trials/:fireTrialId/execution/propellant-charge-adjustment/configurations',
  (_req, res) => {
    const configurations = getFixture(
      'fixtures/execution',
      'execution-propellant-charge-adjustment-configurations-fixture.json',
    );
    res.status(200).json(configurations);
  },
);

executionRouter.get('/:centerId/fire-trials/:fireTrialId/execution/velocity-uniformity', (req, res) => {
  const configurationId = req.query['configurationId'];
  const rawShotIds = req.query['shotIds'];
  const shotIds =
    typeof rawShotIds === 'string'
      ? [rawShotIds]
      : Array.isArray(rawShotIds)
        ? rawShotIds.filter((shotId): shotId is string => typeof shotId === 'string')
        : [];

  if (typeof configurationId !== 'string' || shotIds.length === 0) {
    res.status(400).json({
      title: 'Bad Request',
      status: 400,
      detail: "Los parámetros 'configurationId' y 'shotIds' son obligatorios",
    });
    return;
  }

  const configurations = getFixture<
    Array<{ configurationId: string; nominalSpeed: number; nominalSpeedUnit?: string }>
  >('fixtures/execution', 'execution-propellant-charge-adjustment-configurations-fixture.json');
  const configuration = configurations.find((item) => item.configurationId === configurationId);
  if (!configuration) {
    res.status(404).json({ title: 'Not Found', status: 404, detail: 'Tarado configuration not found' });
    return;
  }

  const fixture = getFixture<{
    points: Array<{ shotId: string; powderWeight: number; velocity: number }>;
    slope: number | null;
    intercept: number | null;
    adjustedPowderWeight: number | null;
    powderWeightAtNominalSpeed: number | null;
    meanVelocity: number;
    minimumVelocity: number;
    maximumVelocity: number;
    standardDeviation: number;
  }>('fixtures/execution', 'execution-velocity-uniformity-fixture.json');
  const points = shotIds.flatMap((shotId, index) => {
    const sourcePoint = fixture.points[index % fixture.points.length];
    return sourcePoint ? [{ ...sourcePoint, shotId }] : [];
  });

  res.status(200).json({
    ...fixture,
    points,
    nominalSpeed: configuration.nominalSpeed,
    velocityUnit: configuration.nominalSpeedUnit ?? 'M_S',
    powderWeightUnit: 'G',
  });
});

// Obtener estado actual de la cuenta atrás
executionRouter.get('/:centerId/fire-trials/:fireTrialId/execution/security-countdown', (req, res) => {
  const state = getCountdownState(req.params['fireTrialId']);
  res.status(200).json(state);
});

// Gestionar cuenta de seguridad
executionRouter.put('/:centerId/fire-trials/:fireTrialId/execution/security-countdown', (req, res) => {
  const { action, durationSeconds } = req.body;
  const updated = updateCountdownState(req.params['fireTrialId'], action, durationSeconds);
  res.status(200).json(updated);
});

// ==========================================
// EXECUTION TRANSITIONS
// ==========================================

// Iniciar ensayo
executionRouter.post('/:centerId/fire-trials/:fireTrialId/execution/start', (req, res) => {
  setExecutionStatus(req.params['fireTrialId'], 'STARTED');
  res.status(204).send();
});

// Pausar ensayo
executionRouter.post('/:centerId/fire-trials/:fireTrialId/pause', (req, res) => {
  setExecutionStatus(req.params['fireTrialId'], 'STARTED');
  res.status(204).send();
});

// Interrumpir ensayo
executionRouter.post('/:centerId/fire-trials/:fireTrialId/interrupt', (req, res) => {
  const { reason } = req.body as { reason?: string };
  if (!reason) {
    res.status(400).json({ title: 'Bad Request', status: 400, detail: "El campo 'reason' es obligatorio" });
    return;
  }
  setExecutionStatus(req.params['fireTrialId'], 'INTERRUPTED', reason);
  res.status(204).send();
});

// Reanudar ensayo
executionRouter.post('/:centerId/fire-trials/:fireTrialId/resume', (req, res) => {
  setExecutionStatus(req.params['fireTrialId'], 'ACTIVE');
  res.status(204).send();
});

// Cancelar ensayo
executionRouter.post('/:centerId/fire-trials/:fireTrialId/cancel', (req, res) => {
  const { reason } = req.body as { reason?: string };
  if (!reason) {
    res.status(400).json({ title: 'Bad Request', status: 400, detail: "El campo 'reason' es obligatorio" });
    return;
  }
  setExecutionStatus(req.params['fireTrialId'], 'CANCELED', reason);
  res.status(204).send();
});

// Finalizar ensayo
executionRouter.post('/:centerId/fire-trials/:fireTrialId/execution/finish', (req, res) => {
  setExecutionStatus(req.params['fireTrialId'], 'FINISHED');
  const response = getFixture('fixtures/execution', 'execution-finish-fixture.json');
  res.status(200).json(response);
});

// ==========================================
// EXECUTION PLANNING
// ==========================================

// Obtener planificación actual para la ejecución
executionRouter.get('/:centerId/fire-trials/:fireTrialId/execution/planning', (req, res) => {
  const planning = getFixture('fixtures/execution', 'execution-planning-fixture.json');
  res.status(200).json(planning);
});

// Modificar planificación actual
executionRouter.put('/:centerId/fire-trials/:fireTrialId/execution/planning', (req, res) => {
  bumpPlanningVersion(req.params['fireTrialId']);
  const base = getFixture('fixtures/execution', 'execution-planning-fixture.json');
  res.status(200).json({ ...base, ...req.body });
});

// Obtener estado actual de la planificación
executionRouter.get('/:centerId/fire-trials/:fireTrialId/execution/planning/state', (req, res) => {
  const state = getPlanningState(req.params['fireTrialId']);
  res.status(200).json(state);
});

// Aprobar planificación como cliente
executionRouter.post('/:centerId/fire-trials/:fireTrialId/execution/planning/approve', (req, res) => {
  approvePlanning(req.params['fireTrialId'], req.body.approved ?? true);
  res.status(204).send();
});

// ==========================================
// WIDGET PREFERENCES
// ==========================================

// Obtener preferencias de widgets por rol
executionRouter.get('/:centerId/fire-trials/:fireTrialId/execution/preferences/roles/:roleName', (req, res) => {
  const preferences = getFixture('fixtures/execution', 'execution-preferences-fixture.json');
  res.status(200).json(preferences);
});

// Actualizar preferencias de widgets por rol
executionRouter.put('/:centerId/fire-trials/:fireTrialId/execution/preferences/roles/:roleName', (req, res) => {
  res.status(200).json(req.body);
});

// Obtener preferencias de widgets por usuario
executionRouter.get('/:centerId/fire-trials/:fireTrialId/execution/preferences/users/:username', (req, res) => {
  const preferences = getFixture('fixtures/execution', 'execution-preferences-fixture.json');
  res.status(200).json(preferences);
});

// Actualizar preferencias de widgets por usuario
executionRouter.put('/:centerId/fire-trials/:fireTrialId/execution/preferences/users/:username', (req, res) => {
  res.status(200).json(req.body);
});

// ==========================================
// EXECUTION READINESS
// ==========================================

// Obtener readiness de todos los perfiles
executionRouter.get('/:centerId/fire-trials/:fireTrialId/execution/readiness', (req, res) => {
  const readiness = getReadiness(req.params['fireTrialId']);
  res.status(200).json(readiness);
});

// Registrar readiness de un perfil para una serie individual
executionRouter.put(
  '/:centerId/fire-trials/:fireTrialId/execution/readiness/profiles/:profile/series/:seriesId',
  (req, res) => {
    const { profile, fireTrialId, seriesId } = req.params as {
      profile: string;
      fireTrialId: string;
      seriesId: string;
    };
    const { isReady, observations } = req.body as { isReady?: boolean; observations?: string };

    if (typeof isReady !== 'boolean') {
      res.status(400).json({
        title: 'Bad Request',
        status: 400,
        detail: "El campo 'isReady' es obligatorio y debe ser un booleano",
      });
      return;
    }

    const updated = setSeriesProfileReadiness(fireTrialId, profile as never, seriesId, isReady, observations);
    res.status(200).json(updated);
  },
);

// Obtener preparación JLT + unidades técnicas para una serie
executionRouter.get('/:centerId/fire-trials/:fireTrialId/execution/jlt-preparation', (req, res) => {
  const fireTrialId = req.params['fireTrialId'] as string;
  const seriesId = req.query['seriesId'] as string | undefined;

  if (!seriesId) {
    res.status(400).json({
      title: 'Bad Request',
      status: 400,
      detail: "El query param 'seriesId' es obligatorio",
    });
    return;
  }

  const readiness = getJltPreparation(fireTrialId, seriesId);
  res.status(200).json(readiness);
});

// Registrar readiness del JLT para una serie
executionRouter.put('/:centerId/fire-trials/:fireTrialId/execution/jlt-preparation/series/:seriesId', (req, res) => {
  const fireTrialId = req.params['fireTrialId'] as string;
  const { sanitaryServicesReady, securityReady, vesselReady, observations } = req.body as {
    sanitaryServicesReady?: boolean;
    securityReady?: boolean;
    vesselReady?: boolean;
    observations?: string;
  };

  if (
    typeof sanitaryServicesReady !== 'boolean' ||
    typeof securityReady !== 'boolean' ||
    typeof vesselReady !== 'boolean'
  ) {
    res.status(400).json({
      title: 'Bad Request',
      status: 400,
      detail: "Los campos 'sanitaryServicesReady', 'securityReady' y 'vesselReady' son obligatorios y booleanos",
    });
    return;
  }

  const updated = setJltReadiness(fireTrialId, sanitaryServicesReady, securityReady, vesselReady, observations);
  res.status(200).json(updated);
});

// Seleccionar disparo activo
executionRouter.post(
  '/:centerId/fire-trials/:fireTrialId/execution/jlt-preparation/shots/:shotId/active',
  (req, res) => {
    const fireTrialId = req.params['fireTrialId'] as string;
    const shotId = req.params['shotId'] as string;
    selectActiveShot(fireTrialId, shotId);
    res.status(200).send();
  },
);

// Registrar disparo del shot activo
executionRouter.post('/:centerId/fire-trials/:fireTrialId/execution/jlt-preparation/fire', (req, res) => {
  const fireTrialId = req.params['fireTrialId'] as string;
  registerFireShot(fireTrialId);
  res.status(200).send();
});

// ==========================================
// DATA ENTRY - WIDGET 3 JLT SHOT DATA
// ==========================================

executionRouter.get(
  '/:centerId/fire-trials/:fireTrialId/execution/jlt-shot-data/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    res.status(200).json(getJltShotData(fireTrialId, seriesId, shotId));
  },
);

executionRouter.put(
  '/:centerId/fire-trials/:fireTrialId/execution/jlt-shot-data/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    try {
      const updated = setJltShotData(fireTrialId, seriesId, shotId, req.body);
      res.status(200).json(updated);
    } catch (error) {
      if (error instanceof Error && error.message === 'SHOT_NOT_FOUND') {
        res.status(404).json({ title: 'Not Found', status: 404, detail: 'Shot not found' });
        return;
      }

      if (error instanceof Error && error.message === 'SHOT_NOT_EDITABLE') {
        res.status(409).json({ title: 'Conflict', status: 409, detail: 'Shot not editable in current status' });
        return;
      }

      res.status(400).json({ title: 'Bad Request', status: 400, detail: 'Invalid JLT shot data payload' });
    }
  },
);

// ==========================================
// DATA ENTRY - WIDGET 4 VELOCITIES
// ==========================================

executionRouter.get(
  '/:centerId/fire-trials/:fireTrialId/execution/velocities/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    res.status(200).json(getShotVelocities(fireTrialId, seriesId, shotId));
  },
);

executionRouter.put(
  '/:centerId/fire-trials/:fireTrialId/execution/velocities/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    try {
      if (!Array.isArray(req.body)) {
        res.status(400).json({ title: 'Bad Request', status: 400, detail: 'Invalid velocities payload' });
        return;
      }
      const updated = setShotVelocity(fireTrialId, seriesId, shotId, req.body);
      res.status(200).json(updated);
    } catch (error) {
      if (error instanceof Error && error.message === 'SHOT_NOT_FOUND') {
        res.status(404).json({ title: 'Not Found', status: 404, detail: 'Shot not found' });
        return;
      }

      if (error instanceof Error && error.message === 'SHOT_NOT_EDITABLE') {
        res.status(409).json({ title: 'Conflict', status: 409, detail: 'Shot not editable in current status' });
        return;
      }

      res.status(400).json({ title: 'Bad Request', status: 400, detail: 'Invalid velocities payload' });
    }
  },
);

// ==========================================
// DATA ENTRY - WIDGET 5 PRESSURES
// ==========================================

executionRouter.get(
  '/:centerId/fire-trials/:fireTrialId/execution/pressures/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    res.status(200).json(getShotPressures(fireTrialId, seriesId, shotId));
  },
);

executionRouter.put(
  '/:centerId/fire-trials/:fireTrialId/execution/pressures/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    try {
      const updated = setShotPressure(fireTrialId, seriesId, shotId, req.body);
      res.status(200).json(updated);
    } catch (error) {
      if (error instanceof Error && error.message === 'SHOT_NOT_FOUND') {
        res.status(404).json({ title: 'Not Found', status: 404, detail: 'Shot not found' });
        return;
      }

      if (error instanceof Error && error.message === 'SHOT_NOT_EDITABLE') {
        res.status(409).json({ title: 'Conflict', status: 409, detail: 'Shot not editable in current status' });
        return;
      }

      res.status(400).json({ title: 'Bad Request', status: 400, detail: 'Invalid pressures payload' });
    }
  },
);

// ==========================================
// EQUIPMENT SELECTOR / SELECTION
// ==========================================

// Contrato GET selector de equipos (legacy & Swagger formats)
executionRouter.get('/:centerId/fire-trials/:fireTrialId/execution/equipment-selection', (req, res) => {
  const data = getEquipmentSelectorState(req.params['fireTrialId']);
  res.status(200).json(data);
});

executionRouter.get('/:centerId/fire-trials/:fireTrialId/execution/equipment-selector', (req, res) => {
  const data = getEquipmentSelectorState(req.params['fireTrialId']);
  res.status(200).json(data);
});

// Contrato PUT selector de equipos (legacy & Swagger formats)
executionRouter.put('/:centerId/fire-trials/:fireTrialId/execution/equipment-selection', (req, res) => {
  if (!Array.isArray(req.body)) {
    res.status(400).json({
      title: 'Bad Request',
      status: 400,
      detail: 'El cuerpo debe ser un array de grupos de medida',
    });
    return;
  }

  updateEquipmentSelectorState(req.params['fireTrialId'], req.body);
  res.status(200).send();
});

executionRouter.put('/:centerId/fire-trials/:fireTrialId/execution/equipment-selector', (req, res) => {
  if (!Array.isArray(req.body)) {
    res.status(400).json({
      title: 'Bad Request',
      status: 400,
      detail: 'El cuerpo debe ser un array de grupos de medida',
    });
    return;
  }

  const updated = updateEquipmentSelectorState(req.params['fireTrialId'], req.body);
  res.status(200).json(updated);
});

// ==========================================
// DATA ENTRY - WIDGET 22 ARMAMENT
// ==========================================

executionRouter.get(
  '/:centerId/fire-trials/:fireTrialId/execution/armament/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    res.status(200).json(getShotArmament(fireTrialId, seriesId, shotId));
  },
);

executionRouter.put(
  '/:centerId/fire-trials/:fireTrialId/execution/armament/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    try {
      const updated = setShotArmament(fireTrialId, seriesId, shotId, req.body);
      res.status(200).json(updated);
    } catch (error) {
      if (error instanceof Error && error.message === 'SHOT_NOT_FOUND') {
        res.status(404).json({ title: 'Not Found', status: 404, detail: 'Shot not found' });
        return;
      }

      if (error instanceof Error && error.message === 'SHOT_NOT_EDITABLE') {
        res.status(409).json({ title: 'Conflict', status: 409, detail: 'Shot not editable in current status' });
        return;
      }

      res.status(400).json({ title: 'Bad Request', status: 400, detail: 'Invalid armament payload' });
    }
  },
);

executionRouter.post('/:centerId/fire-trials/:fireTrialId/execution/armament/bulk-configuration', (req, res) => {
  const { fireTrialId } = req.params as { fireTrialId: string };
  const body = req.body;

  if (!body?.assignedSeriesIds || !Array.isArray(body.assignedSeriesIds) || body.assignedSeriesIds.length === 0) {
    res.status(400).json({
      title: 'Bad Request',
      status: 400,
      detail: 'El campo assignedSeriesIds es obligatorio y no puede estar vacío',
    });
    return;
  }

  try {
    applyArmamentBulkConfiguration(fireTrialId, body);
    res.status(200).json({ message: 'Configuración de armamento aplicada correctamente.' });
  } catch (error) {
    if (error instanceof Error && error.message === 'SERIES_NOT_FOUND') {
      res.status(404).json({ title: 'Not Found', status: 404, detail: 'Series not found' });
      return;
    }

    res.status(400).json({ title: 'Bad Request', status: 400, detail: 'Error applying bulk armament configuration' });
  }
});

// ==========================================
// DATA ENTRY - WIDGET 20 MUNITIONS
// ==========================================

executionRouter.get('/:centerId/fire-trials/:fireTrialId/execution/cameras/:cameraId/orientation', (req, res) => {
  const orientation = getFixture('fixtures/execution', 'execution-camera-orientation-fixture.json');
  res.status(200).json({ ...orientation, cameraId: Number(req.params['cameraId']) });
});

executionRouter.get(
  '/:centerId/fire-trials/:fireTrialId/execution/munitions/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    res.status(200).json(getShotMunition(fireTrialId, seriesId, shotId));
  },
);

executionRouter.put(
  '/:centerId/fire-trials/:fireTrialId/execution/munitions/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    try {
      const updated = setShotMunition(fireTrialId, seriesId, shotId, req.body);
      res.status(200).json(updated);
    } catch (error) {
      if (error instanceof Error && error.message === 'SHOT_NOT_FOUND') {
        res.status(404).json({ title: 'Not Found', status: 404, detail: 'Shot not found' });
        return;
      }

      if (error instanceof Error && error.message === 'SHOT_NOT_EDITABLE') {
        res.status(409).json({ title: 'Conflict', status: 409, detail: 'Shot not editable in current status' });
        return;
      }

      res.status(400).json({ title: 'Bad Request', status: 400, detail: 'Invalid munitions payload' });
    }
  },
);

executionRouter.post('/:centerId/fire-trials/:fireTrialId/execution/munitions/bulk-configuration', (req, res) => {
  const { fireTrialId } = req.params as { fireTrialId: string };

  try {
    const updated = applyMunitionConditioningBulkConfiguration(fireTrialId, req.body);
    res.status(200).json(updated);
  } catch (error) {
    if (error instanceof Error && error.message === 'SHOT_NOT_FOUND') {
      res.status(404).json({ title: 'Not Found', status: 404, detail: 'Shot not found' });
      return;
    }

    res.status(400).json({
      title: 'Bad Request',
      status: 400,
      detail: 'Invalid bulk munition conditioning configuration',
    });
  }
});

// ==========================================
// DATA ENTRY - WIDGET 21 MANOMETER PRESSURES
// ==========================================

executionRouter.get(
  '/:centerId/fire-trials/:fireTrialId/execution/manometer-pressures/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    res.status(200).json(getShotManometerPressures(fireTrialId, seriesId, shotId));
  },
);

executionRouter.put(
  '/:centerId/fire-trials/:fireTrialId/execution/manometer-pressures/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    try {
      const updated = setShotManometerPressures(fireTrialId, seriesId, shotId, req.body);
      res.status(200).json(updated);
    } catch (error) {
      if (error instanceof Error && error.message === 'SHOT_NOT_FOUND') {
        res.status(404).json({ title: 'Not Found', status: 404, detail: 'Shot not found' });
        return;
      }

      if (error instanceof Error && error.message === 'SHOT_NOT_EDITABLE') {
        res.status(409).json({ title: 'Conflict', status: 409, detail: 'Shot not editable in current status' });
        return;
      }

      res.status(400).json({ title: 'Bad Request', status: 400, detail: 'Invalid manometer pressures payload' });
    }
  },
);

// ==========================================
// [Widget 32] MEDIDAS PRESION IPG
// ==========================================

executionRouter.get(
  '/:centerId/fire-trials/:fireTrialId/execution/ipg-pressures/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    res.status(200).json(getShotIpgPressures(fireTrialId, seriesId, shotId));
  },
);

executionRouter.put(
  '/:centerId/fire-trials/:fireTrialId/execution/ipg-pressures/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    try {
      const updated = setShotIpgPressures(fireTrialId, seriesId, shotId, req.body);
      res.status(200).json(updated);
    } catch (error) {
      if (error instanceof Error && error.message === 'SHOT_NOT_FOUND') {
        res.status(404).json({ title: 'Not Found', status: 404, detail: 'Shot not found' });
        return;
      }

      if (error instanceof Error && error.message === 'SHOT_NOT_EDITABLE') {
        res.status(409).json({ title: 'Conflict', status: 409, detail: 'Shot not editable in current status' });
        return;
      }

      res.status(400).json({ title: 'Bad Request', status: 400, detail: 'Invalid IPG pressures payload' });
    }
  },
);

executionRouter.get(
  '/:centerId/fire-trials/:fireTrialId/execution/jlt-mao/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    try {
      res.status(200).json(getShotJltMao(fireTrialId, seriesId, shotId));
    } catch (error) {
      res.status(404).json({
        title: 'Not Found',
        status: 404,
        detail: error instanceof Error ? error.message : 'Shot not found',
      });
    }
  },
);

executionRouter.put(
  '/:centerId/fire-trials/:fireTrialId/execution/jlt-mao/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    try {
      const updated = setShotJltMao(fireTrialId, seriesId, shotId, req.body);
      res.status(200).json(updated);
    } catch (error) {
      if (error instanceof Error && error.message === 'SHOT_NOT_FOUND') {
        res.status(404).json({ title: 'Not Found', status: 404, detail: 'Shot not found' });
        return;
      }

      if (error instanceof Error && error.message === 'SHOT_NOT_EDITABLE') {
        res.status(409).json({ title: 'Conflict', status: 409, detail: 'Shot not editable in current status' });
        return;
      }

      res.status(400).json({ title: 'Bad Request', status: 400, detail: 'Invalid payload' });
    }
  },
);

executionRouter.post('/:centerId/fire-trials/:fireTrialId/execution/jlt-mao/bulk-configuration', (req, res) => {
  const { fireTrialId } = req.params as { fireTrialId: string };

  try {
    const response = applyJltMaoBulkConfiguration(fireTrialId, req.body);
    res.status(200).json(response);
  } catch (error) {
    if (error instanceof Error && error.message === 'SHOT_NOT_FOUND') {
      res.status(404).json({ title: 'Not Found', status: 404, detail: 'Target shot not found; no shots updated' });
      return;
    }

    res.status(400).json({ title: 'Bad Request', status: 400, detail: 'Invalid JLT MAO bulk configuration' });
  }
});

executionRouter.get(
  '/:centerId/fire-trials/:fireTrialId/execution/mao-topography/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    res.status(200).json(getShotMaoTopography(fireTrialId, seriesId, shotId));
  },
);

executionRouter.put(
  '/:centerId/fire-trials/:fireTrialId/execution/mao-topography/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    try {
      const updated = setShotMaoTopography(fireTrialId, seriesId, shotId, req.body);
      res.status(200).json(updated);
    } catch (error) {
      if (error instanceof Error && error.message === 'SHOT_NOT_FOUND') {
        res.status(404).json({ title: 'Not Found', status: 404, detail: 'Shot not found' });
        return;
      }

      if (error instanceof Error && error.message === 'SHOT_NOT_EDITABLE') {
        res.status(409).json({ title: 'Conflict', status: 409, detail: 'Shot not editable in current status' });
        return;
      }

      res.status(400).json({ title: 'Bad Request', status: 400, detail: 'Invalid payload' });
    }
  },
);

executionRouter.post('/:centerId/fire-trials/:fireTrialId/execution/mao-topography/bulk-configuration', (req, res) => {
  const { fireTrialId } = req.params as { fireTrialId: string };

  try {
    const response = applyMaoTopographyBulkConfiguration(fireTrialId, req.body);
    res.status(200).json(response);
  } catch (error) {
    if (error instanceof Error && error.message === 'SHOT_NOT_FOUND') {
      res.status(404).json({ title: 'Not Found', status: 404, detail: 'Target shot not found; no shots updated' });
      return;
    }

    res.status(400).json({ title: 'Bad Request', status: 400, detail: 'Invalid MAO topography bulk configuration' });
  }
});

executionRouter.get(
  '/:centerId/fire-trials/:fireTrialId/execution/topography/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    res.status(200).json(getShotTopography(fireTrialId, seriesId, shotId));
  },
);

executionRouter.put(
  '/:centerId/fire-trials/:fireTrialId/execution/topography/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    try {
      const updated = setShotTopography(fireTrialId, seriesId, shotId, req.body);
      res.status(200).json(updated);
    } catch (error) {
      if (error instanceof Error && error.message === 'SHOT_NOT_FOUND') {
        res.status(404).json({ title: 'Not Found', status: 404, detail: 'Shot not found' });
        return;
      }

      if (error instanceof Error && error.message === 'SHOT_NOT_EDITABLE') {
        res.status(409).json({ title: 'Conflict', status: 409, detail: 'Shot not editable in current status' });
        return;
      }

      res.status(400).json({ title: 'Bad Request', status: 400, detail: 'Invalid payload' });
    }
  },
);

executionRouter.get(
  '/:centerId/fire-trials/:fireTrialId/execution/trajectography/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    res.status(200).json(getShotTrajectography(fireTrialId, seriesId, shotId));
  },
);

executionRouter.put(
  '/:centerId/fire-trials/:fireTrialId/execution/trajectography/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    try {
      const updated = setShotTrajectography(fireTrialId, seriesId, shotId, req.body);
      res.status(200).json(updated);
    } catch (error) {
      if (error instanceof Error && error.message === 'SHOT_NOT_FOUND') {
        res.status(404).json({ title: 'Not Found', status: 404, detail: 'Shot not found' });
        return;
      }

      if (error instanceof Error && error.message === 'SHOT_NOT_EDITABLE') {
        res.status(409).json({ title: 'Conflict', status: 409, detail: 'Shot not editable in current status' });
        return;
      }

      res.status(400).json({ title: 'Bad Request', status: 400, detail: 'Invalid payload' });
    }
  },
);

executionRouter.get(
  '/:centerId/fire-trials/:fireTrialId/execution/acoustic-level/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    res.status(200).json(getShotAcousticLevel(fireTrialId, seriesId, shotId));
  },
);

executionRouter.put(
  '/:centerId/fire-trials/:fireTrialId/execution/acoustic-level/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    try {
      const updated = setShotAcousticLevel(fireTrialId, seriesId, shotId, req.body);
      res.status(200).json(updated);
    } catch (error) {
      if (error instanceof Error && error.message === 'SHOT_NOT_FOUND') {
        res.status(404).json({ title: 'Not Found', status: 404, detail: 'Shot not found' });
        return;
      }

      if (error instanceof Error && error.message === 'SHOT_NOT_EDITABLE') {
        res.status(409).json({ title: 'Conflict', status: 409, detail: 'Shot not editable in current status' });
        return;
      }

      res.status(400).json({ title: 'Bad Request', status: 400, detail: 'Invalid payload' });
    }
  },
);

executionRouter.get(
  '/:centerId/fire-trials/:fireTrialId/execution/video/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    res.status(200).json(getShotVideoData(fireTrialId, seriesId, shotId));
  },
);

executionRouter.put(
  '/:centerId/fire-trials/:fireTrialId/execution/video/series/:seriesId/shots/:shotId',
  (req, res) => {
    const { fireTrialId, seriesId, shotId } = req.params as {
      fireTrialId: string;
      seriesId: string;
      shotId: string;
    };

    try {
      const updated = setShotVideoData(fireTrialId, seriesId, shotId, req.body);
      res.status(200).json(updated);
    } catch (error) {
      if (error instanceof Error && error.message === 'SHOT_NOT_FOUND') {
        res.status(404).json({ title: 'Not Found', status: 404, detail: 'Shot not found' });
        return;
      }

      if (error instanceof Error && error.message === 'SHOT_NOT_EDITABLE') {
        res.status(409).json({ title: 'Conflict', status: 409, detail: 'Shot not editable in current status' });
        return;
      }

      res.status(400).json({ title: 'Bad Request', status: 400, detail: 'Invalid payload' });
    }
  },
);
