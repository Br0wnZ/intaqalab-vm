import { Router } from 'express';

import {
  type CreatePlanningChange,
  type PlanningChangeResourceType,
  applyPlanningChanges,
  createPlanningChanges,
  getPlanningChanges,
} from '../fixtures/execution/planning-changes-store';
import {
  approveModification,
  getPlanningModifications,
  isModificationStatus,
  isSubmitModificationsRequest,
  isUpdateClassificationRequest,
  parseDraftPayload,
  rejectModification,
  saveDraftModifications,
  submitModifications,
  updateModificationClassification,
} from '../fixtures/execution/planning-modifications-store';

export const planningModificationsRouter = Router();

const CHANGE_RESOURCE_TYPES = new Set<PlanningChangeResourceType>([
  'PLANNING_INFO',
  'SHOT_CONDITIONS',
  'MUNITION',
  'MUNITION_COMPONENT',
  'ARMAMENT',
  'SERIES_MEASURE',
]);

function parseCreateChange(value: unknown): CreatePlanningChange | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const record = value as Record<string, unknown>;
  if (
    typeof record['resourceType'] !== 'string' ||
    !CHANGE_RESOURCE_TYPES.has(record['resourceType'] as PlanningChangeResourceType) ||
    !['UPDATE', 'ADD', 'DELETE'].includes(String(record['operation'])) ||
    !('newValue' in record) ||
    !(record['newValue'] === null || typeof record['newValue'] === 'string') ||
    (record['oldValue'] !== undefined && !(record['oldValue'] === null || typeof record['oldValue'] === 'string')) ||
    (record['resourceId'] !== undefined &&
      !(record['resourceId'] === null || typeof record['resourceId'] === 'string')) ||
    (record['seriesId'] !== undefined && !(record['seriesId'] === null || typeof record['seriesId'] === 'string')) ||
    (record['field'] !== undefined && !(record['field'] === null || typeof record['field'] === 'string')) ||
    (record['operation'] !== 'UPDATE' && record['resourceType'] !== 'SERIES_MEASURE') ||
    (record['operation'] === 'UPDATE' &&
      (typeof record['resourceId'] !== 'string' || typeof record['field'] !== 'string')) ||
    (record['operation'] === 'ADD' &&
      (typeof record['seriesId'] !== 'string' ||
        typeof record['newValue'] !== 'string' ||
        (record['resourceId'] !== undefined && record['resourceId'] !== null) ||
        record['oldValue'] !== null)) ||
    (record['operation'] === 'DELETE' &&
      (typeof record['resourceId'] !== 'string' || record['newValue'] !== null || record['oldValue'] !== null))
  ) {
    return null;
  }

  return {
    resourceType: record['resourceType'] as PlanningChangeResourceType,
    ...(typeof record['resourceId'] === 'string' || record['resourceId'] === null
      ? { resourceId: record['resourceId'] }
      : {}),
    ...(typeof record['seriesId'] === 'string' || record['seriesId'] === null ? { seriesId: record['seriesId'] } : {}),
    ...(typeof record['field'] === 'string' || record['field'] === null ? { field: record['field'] } : {}),
    operation: record['operation'] as CreatePlanningChange['operation'],
    oldValue: record['oldValue'] as string | null | undefined,
    newValue: record['newValue'],
  };
}

// GET /centers/:centerId/fire-trials/:fireTrialId/planning/modifications
planningModificationsRouter.get('/:centerId/fire-trials/:fireTrialId/planning/modifications', (req, res) => {
  if (req.query['error'] === 'true') {
    res.status(500).json({
      title: 'Internal Server Error',
      status: 500,
      detail: 'Simulated error loading planning modifications',
    });
    return;
  }

  const statusParam = req.query['status'];
  if (statusParam !== undefined && !isModificationStatus(statusParam)) {
    res.status(400).json({
      title: 'Bad Request',
      status: 400,
      detail: 'Invalid status filter. Expected BORRADOR, PENDIENTE, ACEPTADO, or RECHAZADO.',
    });
    return;
  }

  const modifications = getPlanningModifications(
    req.params['fireTrialId'],
    isModificationStatus(statusParam) ? statusParam : undefined,
  );
  res.status(200).json(modifications);
});

// POST /centers/:centerId/fire-trials/:fireTrialId/planning/modifications (save draft)
planningModificationsRouter.post('/:centerId/fire-trials/:fireTrialId/planning/modifications', (req, res) => {
  const parsed = parseDraftPayload(req.body);
  if (!parsed) {
    res.status(400).json({
      title: 'Bad Request',
      status: 400,
      detail: 'INVALID_PLANNING_MODIFICATION_DRAFT',
    });
    return;
  }

  const saved = saveDraftModifications(req.params['fireTrialId'], parsed.items);
  if (parsed.wasSingle) {
    res.status(201).json(saved[0]);
    return;
  }
  if (parsed.wasWrapped) {
    res.status(201).json({ modifications: saved });
    return;
  }
  res.status(201).json(saved);
});

// POST /centers/:centerId/fire-trials/:fireTrialId/planning/modifications/submit
planningModificationsRouter.post('/:centerId/fire-trials/:fireTrialId/planning/modifications/submit', (req, res) => {
  if (!isSubmitModificationsRequest(req.body)) {
    res.status(400).json({
      title: 'Bad Request',
      status: 400,
      detail: 'INVALID_SUBMIT_MODIFICATIONS_REQUEST',
    });
    return;
  }

  const updated = submitModifications(req.params['fireTrialId'], req.body ?? undefined);
  res.status(200).json(updated);
});

// PUT /centers/:centerId/fire-trials/:fireTrialId/planning/modifications/:modId (update classification)
planningModificationsRouter.put('/:centerId/fire-trials/:fireTrialId/planning/modifications/:modId', (req, res) => {
  if (!isUpdateClassificationRequest(req.body)) {
    res.status(400).json({
      title: 'Bad Request',
      status: 400,
      detail: 'INVALID_MODIFICATION_CLASSIFICATION',
    });
    return;
  }

  const updated = updateModificationClassification(
    req.params['fireTrialId'],
    req.params['modId'],
    req.body.classification,
  );
  if (!updated) {
    res.status(404).json({
      title: 'Not Found',
      status: 404,
      detail: `Modification ${req.params['modId']} not found`,
    });
    return;
  }

  res.status(200).json(updated);
});

// PUT /centers/:centerId/fire-trials/:fireTrialId/planning/modifications/:modId/approve
planningModificationsRouter.put(
  '/:centerId/fire-trials/:fireTrialId/planning/modifications/:modId/approve',
  (req, res) => {
    const result = approveModification(req.params['fireTrialId'], req.params['modId']);
    if (result.error === 'NOT_FOUND') {
      res.status(404).json({
        title: 'Not Found',
        status: 404,
        detail: `Modification ${req.params['modId']} not found`,
      });
      return;
    }
    if (result.error === 'INVALID_STATUS') {
      res.status(409).json({
        title: 'Conflict',
        status: 409,
        detail: 'Only PENDIENTE modifications can be approved',
      });
      return;
    }

    res.status(200).json(result.modification);
  },
);

// PUT /centers/:centerId/fire-trials/:fireTrialId/planning/modifications/:modId/reject
planningModificationsRouter.put(
  '/:centerId/fire-trials/:fireTrialId/planning/modifications/:modId/reject',
  (req, res) => {
    const result = rejectModification(req.params['fireTrialId'], req.params['modId']);
    if (result.error === 'NOT_FOUND') {
      res.status(404).json({
        title: 'Not Found',
        status: 404,
        detail: `Modification ${req.params['modId']} not found`,
      });
      return;
    }
    if (result.error === 'INVALID_STATUS') {
      res.status(409).json({
        title: 'Conflict',
        status: 409,
        detail: 'Only PENDIENTE modifications can be rejected',
      });
      return;
    }

    res.status(200).json(result.modification);
  },
);

// GET /centers/:centerId/fire-trials/:fireTrialId/planning/changes
planningModificationsRouter.get('/:centerId/fire-trials/:fireTrialId/planning/changes', (req, res) => {
  if (req.query['error'] === 'true') {
    res.status(500).json({
      title: 'Internal Server Error',
      status: 500,
      detail: 'Simulated error loading planning changes',
    });
    return;
  }

  const changes = getPlanningChanges(req.params['fireTrialId']);
  res.status(200).json(changes);
});

// POST /centers/:centerId/fire-trials/:fireTrialId/planning/changes
planningModificationsRouter.post('/:centerId/fire-trials/:fireTrialId/planning/changes', (req, res) => {
  if (req.query['error'] === 'true') {
    res.status(500).json({
      title: 'Internal Server Error',
      status: 500,
      detail: 'Simulated error creating planning changes',
    });
    return;
  }

  const body: unknown = req.body;
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    res.status(400).json({ title: 'Bad Request', status: 400, detail: 'INVALID_CREATE_CHANGES_REQUEST' });
    return;
  }
  const rawChanges = (body as Record<string, unknown>)['changes'];
  if (!Array.isArray(rawChanges) || rawChanges.length === 0) {
    res.status(400).json({ title: 'Bad Request', status: 400, detail: 'INVALID_CREATE_CHANGES_REQUEST' });
    return;
  }

  const changes = rawChanges.map(parseCreateChange);
  if (changes.some((change) => change === null)) {
    res.status(400).json({ title: 'Bad Request', status: 400, detail: 'INVALID_PLANNING_CHANGE' });
    return;
  }

  const created = createPlanningChanges(
    req.params['fireTrialId'],
    changes.filter((change): change is CreatePlanningChange => change !== null),
  );
  if (!created) {
    res.status(409).json({ title: 'Conflict', status: 409, detail: 'PLANNING_CHANGE_CONFLICT' });
    return;
  }

  res.status(201).json(created);
});

// POST /centers/:centerId/fire-trials/:fireTrialId/planning/changes/apply
planningModificationsRouter.post('/:centerId/fire-trials/:fireTrialId/planning/changes/apply', (req, res) => {
  if (req.query['error'] === 'true') {
    res.status(500).json({
      title: 'Internal Server Error',
      status: 500,
      detail: 'Simulated error applying planning changes',
    });
    return;
  }

  const body: unknown = req.body;
  if (
    typeof body !== 'object' ||
    body === null ||
    Array.isArray(body) ||
    !Array.isArray((body as Record<string, unknown>)['changes']) ||
    ((body as Record<string, unknown>)['changes'] as unknown[]).length === 0
  ) {
    res.status(400).json({
      title: 'Bad Request',
      status: 400,
      detail: 'INVALID_APPLY_CHANGES_REQUEST',
    });
    return;
  }

  const changes = (body as { changes: unknown[] }).changes;
  const hasInvalidItem = changes.some((change) => {
    if (typeof change !== 'object' || change === null || Array.isArray(change)) return true;
    const item = change as Record<string, unknown>;
    return (
      typeof item['id'] !== 'string' ||
      typeof item['requiresApproval'] !== 'boolean' ||
      typeof item['requestedByClient'] !== 'boolean' ||
      (item['requiresApproval'] === true && item['requestedByClient'] === true)
    );
  });
  if (hasInvalidItem) {
    res.status(400).json({
      title: 'Bad Request',
      status: 400,
      detail: 'requiresApproval and requestedByClient cannot both be true',
    });
    return;
  }

  const applyItems = changes.map(
    (item) => item as { id: string; requiresApproval: boolean; requestedByClient: boolean },
  );
  const applied = applyPlanningChanges(req.params['fireTrialId'], applyItems);
  res.status(200).json(applied);
});
