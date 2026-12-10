import type {
  ApplyPlanningChangesRequest,
  CreatePlanningChangesRequest,
  PlanningChange,
  PlanningChangeValue,
  PlanningDetectedChange,
} from '../../execution/models/planning-changes.models';

export function serializePlanningChangeValue(value: PlanningChangeValue): string | null {
  if (value === null) return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'boolean') return String(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      throw new Error('Planning changes require finite numeric values');
    }
    return String(value);
  }
  return JSON.stringify(value) ?? '[]';
}

export function toCreatePlanningChangesRequest(
  changes: ReadonlyArray<PlanningDetectedChange>,
): CreatePlanningChangesRequest {
  if (changes.length === 0) {
    throw new Error('Cannot create an empty planning-changes batch');
  }

  return {
    changes: changes.map((change) => {
      if (!change.persistable || !change.resourceType) {
        throw new Error(`Planning change ${change.key} cannot be serialized by the current API`);
      }

      const operation = change.operation === 'REMOVE' ? 'DELETE' : change.operation;
      if (
        (operation === 'UPDATE' && (!change.resourceId || !change.field)) ||
        (operation === 'ADD' && (change.resourceType !== 'SERIES_MEASURE' || !change.seriesId)) ||
        (operation === 'DELETE' && (change.resourceType !== 'SERIES_MEASURE' || !change.resourceId))
      ) {
        throw new Error(`Planning change ${change.key} does not meet the API requirements for ${operation}`);
      }

      return {
        resourceType: change.resourceType,
        ...(operation !== 'ADD' && change.resourceId !== null ? { resourceId: change.resourceId } : {}),
        ...(change.seriesId !== null && change.seriesId !== undefined ? { seriesId: change.seriesId } : {}),
        ...(operation === 'UPDATE' ? { field: change.field } : {}),
        operation,
        oldValue: operation === 'UPDATE' ? serializePlanningChangeValue(change.previousValue) : null,
        newValue:
          operation === 'DELETE' ? null : (change.serializedNewValue ?? serializePlanningChangeValue(change.newValue)),
      };
    }),
  };
}

export function toApplyPlanningChangesRequest(
  createdChanges: ReadonlyArray<PlanningChange>,
  localChanges: ReadonlyArray<PlanningDetectedChange>,
): ApplyPlanningChangesRequest {
  return {
    changes: createdChanges.map((created, index) => {
      const local = localChanges[index];
      if (!local) {
        throw new Error(`Created planning change ${created.id} does not match local edit`);
      }
      if (local.requiresApproval && local.requestClient) {
        throw new Error(`Planning change ${local.key} cannot request approval and client review together`);
      }
      return {
        id: created.id,
        requiresApproval: local.requiresApproval,
        requestedByClient: local.requestClient,
      };
    }),
  };
}
