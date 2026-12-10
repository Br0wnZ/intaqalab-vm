import { computed, inject } from '@angular/core';
import { safeResourceValue } from '@intaqalab/utils';
import { patchState, signalStore, withComputed, withMethods, withProps, withState } from '@ngrx/signals';

import type {
  ApplyPlanningChange,
  PlanningChange,
  PlanningChangeRow,
  PlanningChangeSection,
  PlanningChangesResponse,
  PlanningChangesSaveResult,
  PlanningDetectedChange,
} from '../../execution/models/planning-changes.models';
import { toApplyPlanningChangesRequest, toCreatePlanningChangesRequest } from './planning-changes.mapper';
import { PlanningChangesService } from './planning-changes.service';

type SavePhase = 'idle' | 'creating' | 'applying' | 'recovery-required';

interface PlanningChangesState {
  fireTrialId: string | null;
  sectionChanges: Partial<Record<PlanningChangeSection, PlanningDetectedChange[]>>;
  hydratedSections: PlanningChangeSection[];
  invalidSections: PlanningChangeSection[];
  createdChanges: PlanningChange[];
  createdLocalChanges: PlanningDetectedChange[];
  createdRemoteChanges: ApplyPlanningChange[];
  selectedRemoteChangeIds: string[];
  remoteChangeOverrides: Record<string, { requiresApproval: boolean; requestClient: boolean }>;
  processedChanges: PlanningChange[];
  isSaving: boolean;
  error: string | null;
  savePhase: SavePhase;
}

const initialState: PlanningChangesState = {
  fireTrialId: null,
  sectionChanges: {},
  hydratedSections: [],
  invalidSections: [],
  createdChanges: [],
  createdLocalChanges: [],
  createdRemoteChanges: [],
  selectedRemoteChangeIds: [],
  remoteChangeOverrides: {},
  processedChanges: [],
  isSaving: false,
  error: null,
  savePhase: 'idle',
};

const REQUIRED_PLANNING_SECTIONS: ReadonlyArray<PlanningChangeSection> = [
  'general-data',
  'series-and-shots',
  'shooting-conditions',
  'munitions',
  'armament',
  'measures',
];

function errorMessage(): string {
  return 'TRIAL_EXECUTION.PLANNING_MODIFICATION.MESSAGES.SAVE_ERROR';
}

function identity(resourceType: string, resourceId: string | null, field: string | null): string {
  return `${resourceType}:${resourceId ?? ''}:${field ?? ''}`;
}

function sectionForResource(resourceType: PlanningChange['resourceType']): PlanningChangeSection {
  switch (resourceType) {
    case 'PLANNING_INFO':
      return 'general-data';
    case 'SHOT_CONDITIONS':
      return 'shooting-conditions';
    case 'MUNITION':
    case 'MUNITION_COMPONENT':
      return 'munitions';
    case 'ARMAMENT':
      return 'armament';
    case 'SERIES_MEASURE':
      return 'measures';
  }
}

export const PlanningChangesStore = signalStore(
  withState(initialState),
  withProps(() => ({ _service: inject(PlanningChangesService) })),
  withComputed((store) => {
    const resource = store._service.resource;
    const localChanges = computed(() => Object.values(store.sectionChanges()).flatMap((changes) => changes ?? []));
    const remoteChanges = computed(() => safeResourceValue(resource) ?? []);
    const allRemoteChanges = computed(() => {
      const byId = new Map<string, PlanningChange>();
      for (const change of remoteChanges()) byId.set(change.id, change);
      for (const change of store.processedChanges()) byId.set(change.id, change);
      return [...byId.values()];
    });
    const remoteRows = computed<PlanningChangeRow[]>(() => {
      const selectedIds = new Set(store.selectedRemoteChangeIds());
      const overrides = store.remoteChangeOverrides();
      return allRemoteChanges().map((change) => ({
        ...change,
        ...(overrides[change.id] ? { requestedByClient: overrides[change.id].requestClient } : {}),
        section: sectionForResource(change.resourceType),
        selectedForApply: selectedIds.has(change.id),
      }));
    });
    const selectedRemoteChanges = computed(() =>
      remoteRows().flatMap((change) =>
        change.status === 'DRAFT' && change.selectedForApply
          ? [{ id: change.id, requiresApproval: change.requiresApproval, requestedByClient: change.requestedByClient }]
          : [],
      ),
    );
    const isReady = computed(
      () =>
        !resource.error() &&
        resource.hasValue() &&
        !resource.isLoading() &&
        REQUIRED_PLANNING_SECTIONS.every((section) => store.hydratedSections().includes(section)),
    );
    const hasPendingChanges = computed(() => allRemoteChanges().some((change) => change.status === 'PENDING'));
    const hasUnpersistableChanges = computed(() => localChanges().some((change) => !change.persistable));
    const hasExecutedShotChanges = computed(() =>
      localChanges().some((change) => change.localOnlyReason === 'EXECUTED_SHOT'),
    );
    const hasUnsupportedChanges = computed(() =>
      localChanges().some((change) => !change.persistable && change.localOnlyReason !== 'EXECUTED_SHOT'),
    );
    const hasInvalidClassifications = computed(
      () =>
        localChanges().some((change) => change.requiresApproval && change.requestClient) ||
        selectedRemoteChanges().some((change) => change.requiresApproval && change.requestedByClient),
    );
    const hasUnsavedChanges = computed(() => localChanges().length > 0 || selectedRemoteChanges().length > 0);
    const hasDraftConflict = computed(() => {
      const remoteKeys = new Set(
        remoteChanges()
          .filter((change) => change.status === 'DRAFT')
          .map((change) => identity(change.resourceType, change.resourceId, change.field)),
      );
      return localChanges().some(
        (change) =>
          !!change.resourceType &&
          !!change.resourceId &&
          remoteKeys.has(identity(change.resourceType, change.resourceId, change.field)),
      );
    });
    const canSaveSection = (section: PlanningChangeSection): boolean => {
      const changes = store.sectionChanges()[section] ?? [];
      if (
        changes.length === 0 ||
        changes.some((change) => !change.persistable) ||
        store.invalidSections().includes(section) ||
        store.isSaving() ||
        store.savePhase() !== 'idle' ||
        (resource.hasValue() && hasPendingChanges())
      ) {
        return false;
      }

      const remoteDraftKeys = new Set(
        remoteChanges()
          .filter((change) => change.status === 'DRAFT')
          .map((change) => identity(change.resourceType, change.resourceId, change.field)),
      );
      return (
        changes.every((change) => !change.requiresApproval || !change.requestClient) &&
        !changes.some(
          (change) =>
            !!change.resourceType &&
            !!change.resourceId &&
            remoteDraftKeys.has(identity(change.resourceType, change.resourceId, change.field)),
        )
      );
    };
    const sectionSaveAvailability = computed<Partial<Record<PlanningChangeSection, boolean>>>(() => {
      const availability: Partial<Record<PlanningChangeSection, boolean>> = {};
      for (const section of REQUIRED_PLANNING_SECTIONS) {
        availability[section] = canSaveSection(section);
      }
      return availability;
    });
    // Pending remote changes block HTTP writes, not local edits of unexecuted shots.
    const canPersistChanges = computed(
      () =>
        !resource.error() &&
        resource.hasValue() &&
        !resource.isLoading() &&
        !hasPendingChanges() &&
        store.savePhase() === 'idle' &&
        !store.isSaving(),
    );
    const canSave = computed(
      () =>
        selectedRemoteChanges().length > 0 &&
        !hasDraftConflict() &&
        !selectedRemoteChanges().some((change) => change.requiresApproval && change.requestedByClient) &&
        canPersistChanges() &&
        !resource.error() &&
        resource.hasValue() &&
        !resource.isLoading(),
    );
    const rows = computed(() => remoteRows());

    /*
     * Previously, unsaved local diffs were merged into the Modifications table:
     * const rows = computed(() => [...remoteRows(), ...localChanges()]);
     * Keep this behavior documented, but show only server GET results now that each planning tab
     * creates its DRAFT before the user visits Modifications.
     */

    return {
      localChanges,
      remoteChanges,
      allRemoteChanges,
      remoteRows,
      selectedRemoteChanges,
      rows,
      sectionSaveAvailability,
      isReady,
      hasPendingChanges,
      hasUnpersistableChanges,
      hasExecutedShotChanges,
      hasUnsupportedChanges,
      hasInvalidClassifications,
      hasUnsavedChanges,
      hasDraftConflict,
      canPersistChanges,
      canSave,
    };
  }),
  withComputed((store) => ({
    isLoading: computed(
      () =>
        store.fireTrialId() !== null &&
        (store._service.resource.isLoading() ||
          (!store._service.resource.hasValue() && !store._service.resource.error())),
    ),
    changesError: computed(() => store._service.resource.error() ?? null),
    validationErrors: computed(() => [
      ...(store.hasUnsupportedChanges()
        ? ['TRIAL_EXECUTION.PLANNING_MODIFICATION.VALIDATION.UNSUPPORTED_CHANGES']
        : []),
      ...(store.hasExecutedShotChanges()
        ? ['TRIAL_EXECUTION.PLANNING_MODIFICATION.VALIDATION.EXECUTED_SHOT_CHANGES']
        : []),
      ...(store.invalidSections().length > 0
        ? ['TRIAL_EXECUTION.PLANNING_MODIFICATION.VALIDATION.INVALID_SECTION']
        : []),
      ...(store.hasDraftConflict() ? ['TRIAL_EXECUTION.PLANNING_MODIFICATION.VALIDATION.DRAFT_CONFLICT'] : []),
      ...(store.hasInvalidClassifications()
        ? ['TRIAL_EXECUTION.PLANNING_MODIFICATION.VALIDATION.CLASSIFICATION_INVALID']
        : []),
    ]),
  })),
  withMethods((store) => {
    const finishApply = async (result: PlanningChangesResponse): Promise<PlanningChangesSaveResult> => {
      const acceptedCount = result.filter((change) => change.status === 'ACCEPTED').length;
      const pendingCount = result.filter((change) => change.status === 'PENDING').length;
      const processedKeys = new Set(
        result.map((change) => identity(change.resourceType, change.resourceId, change.field)),
      );
      const processedIds = new Set(result.map((change) => change.id));
      const sectionChanges = Object.fromEntries(
        Object.entries(store.sectionChanges()).map(([section, changes]) => [
          section,
          (changes ?? []).filter(
            (change) =>
              !change.resourceType ||
              !change.resourceId ||
              !processedKeys.has(identity(change.resourceType, change.resourceId, change.field)),
          ),
        ]),
      ) as Partial<Record<PlanningChangeSection, PlanningDetectedChange[]>>;
      const remainingCreated = store.createdChanges().filter((change) => !processedIds.has(change.id));
      const remainingCreatedKeys = new Set(
        remainingCreated.map((change) => identity(change.resourceType, change.resourceId, change.field)),
      );
      const remainingLocal = store
        .createdLocalChanges()
        .filter(
          (change) =>
            !!change.resourceType &&
            !!change.resourceId &&
            remainingCreatedKeys.has(identity(change.resourceType, change.resourceId, change.field)),
        );
      const remainingRemote = store.createdRemoteChanges().filter((change) => !processedIds.has(change.id));
      patchState(store, {
        sectionChanges,
        createdChanges: remainingCreated,
        createdLocalChanges: remainingLocal,
        createdRemoteChanges: remainingRemote,
        selectedRemoteChangeIds: store.selectedRemoteChangeIds().filter((id) => !processedIds.has(id)),
        processedChanges: [...store.processedChanges().filter((change) => !processedIds.has(change.id)), ...result],
        isSaving: false,
        savePhase: remainingCreated.length > 0 || remainingRemote.length > 0 ? 'recovery-required' : 'idle',
        error:
          remainingCreated.length > 0 || remainingRemote.length > 0
            ? 'TRIAL_EXECUTION.PLANNING_MODIFICATION.MESSAGES.RECOVERY_REQUIRED'
            : null,
      });
      store._service.reload();
      return { changes: result, acceptedCount, pendingCount };
    };

    const applyAttempt = async (): Promise<PlanningChangesSaveResult | null> => {
      const fireTrialId = store.fireTrialId();
      const createdChanges = [...store.createdChanges()];
      const createdLocalChanges = [...store.createdLocalChanges()];
      const remoteItems = [...store.createdRemoteChanges()];
      if (!fireTrialId || (createdChanges.length === 0 && remoteItems.length === 0)) return null;
      const createdItems =
        createdChanges.length > 0 ? toApplyPlanningChangesRequest(createdChanges, createdLocalChanges).changes : [];
      const result = await store._service.apply(fireTrialId, { changes: [...createdItems, ...remoteItems] });
      return finishApply(result);
    };

    return {
      canSaveSection(section: PlanningChangeSection): boolean {
        return store.sectionSaveAvailability()[section] ?? false;
      },

      async saveSection(section: PlanningChangeSection): Promise<PlanningChangesResponse | null> {
        if (!store.sectionSaveAvailability()[section]) return null;
        const fireTrialId = store.fireTrialId();
        if (!fireTrialId) return null;
        const changes = [...(store.sectionChanges()[section] ?? [])];
        if (changes.length === 0) return null;

        patchState(store, { isSaving: true, savePhase: 'creating', error: null });
        try {
          const created = await store._service.create(fireTrialId, toCreatePlanningChangesRequest(changes));
          if (created.length !== changes.length) {
            patchState(store, { isSaving: false, savePhase: 'idle', error: errorMessage() });
            return null;
          }

          const savedKeys = new Set(changes.map((change) => change.key));
          patchState(store, {
            sectionChanges: {
              ...store.sectionChanges(),
              [section]: (store.sectionChanges()[section] ?? []).filter((change) => !savedKeys.has(change.key)),
            },
            isSaving: false,
            savePhase: 'idle',
            error: null,
          });
          return created;
        } catch {
          patchState(store, { isSaving: false, savePhase: 'idle', error: errorMessage() });
          return null;
        }
      },

      load(fireTrialId: string): void {
        patchState(store, { fireTrialId, error: null });
        store._service.load(fireTrialId);
      },

      initialize(fireTrialId: string): void {
        patchState(store, { fireTrialId, error: null });
      },

      reload(): void {
        store._service.reload();
      },

      replaceSectionChanges(
        section: PlanningChangeSection,
        changes: ReadonlyArray<PlanningDetectedChange>,
        valid = true,
      ): void {
        const previous = store.sectionChanges()[section] ?? [];
        const previousByKey = new Map(previous.map((change) => [change.key, change]));
        const updated = changes.map((change) => {
          const existing = previousByKey.get(change.key);
          return existing
            ? {
                ...change,
                requiresApproval: existing.requiresApproval,
                requestClient: existing.requestClient,
              }
            : change;
        });
        const sectionChanges = { ...store.sectionChanges(), [section]: updated };
        const invalidSections = valid
          ? store.invalidSections().filter((item) => item !== section)
          : [...new Set([...store.invalidSections(), section])];
        const hydratedSections = store.hydratedSections().includes(section)
          ? store.hydratedSections()
          : [...store.hydratedSections(), section];
        patchState(store, { sectionChanges, invalidSections, hydratedSections, error: null });
      },

      updateClassification(key: string, classification: 'acepta' | 'solicita' | 'none'): void {
        const sectionChanges = Object.fromEntries(
          Object.entries(store.sectionChanges()).map(([section, changes]) => [
            section,
            (changes ?? []).map((change) => {
              if (change.key !== key) return change;
              return {
                ...change,
                classification:
                  classification === 'acepta'
                    ? 'requires-approval'
                    : classification === 'solicita'
                      ? 'requested-by-client'
                      : 'none',
                requiresApproval: classification === 'acepta',
                requestClient: classification === 'solicita',
              };
            }),
          ]),
        ) as Partial<Record<PlanningChangeSection, PlanningDetectedChange[]>>;
        const remoteChange = store.remoteChanges().find((change) => change.id === key && change.status === 'DRAFT');
        if (!remoteChange) {
          patchState(store, { sectionChanges });
          return;
        }

        const selectedIds = new Set(store.selectedRemoteChangeIds());
        selectedIds.add(key);
        patchState(store, {
          sectionChanges,
          selectedRemoteChangeIds: [...selectedIds],
          remoteChangeOverrides: {
            ...store.remoteChangeOverrides(),
            [key]: {
              requiresApproval: classification === 'acepta',
              requestClient: classification === 'solicita',
            },
          },
        });
      },

      toggleRemoteApply(id: string, selected: boolean): void {
        const change = store.remoteChanges().find((item) => item.id === id && item.status === 'DRAFT');
        if (!change) return;
        const selectedIds = new Set(store.selectedRemoteChangeIds());
        if (selected) selectedIds.add(id);
        else selectedIds.delete(id);
        const overrides = { ...store.remoteChangeOverrides() };
        if (!selected) delete overrides[id];
        patchState(store, { selectedRemoteChangeIds: [...selectedIds], remoteChangeOverrides: overrides });
      },

      async save(): Promise<PlanningChangesSaveResult | null> {
        if (!store.canSave()) return null;
        const fireTrialId = store.fireTrialId();
        if (!fireTrialId) return null;

        const remoteItems = [...store.selectedRemoteChanges()];
        if (remoteItems.length === 0) return null;
        patchState(store, {
          isSaving: true,
          savePhase: 'applying',
          createdRemoteChanges: remoteItems,
          error: null,
        });

        try {
          return await applyAttempt();
        } catch {
          const phase = store.savePhase() === 'applying' ? 'recovery-required' : 'idle';
          patchState(store, { isSaving: false, savePhase: phase, error: errorMessage() });
          store._service.reload();
          return null;
        }
      },

      async retryApply(): Promise<PlanningChangesSaveResult | null> {
        if (
          store.savePhase() !== 'recovery-required' ||
          (store.createdChanges().length === 0 && store.createdRemoteChanges().length === 0)
        ) {
          return null;
        }
        patchState(store, { isSaving: true, savePhase: 'applying', error: null });
        try {
          return await applyAttempt();
        } catch {
          patchState(store, { isSaving: false, savePhase: 'recovery-required', error: errorMessage() });
          store._service.reload();
          return null;
        }
      },

      reset(): void {
        patchState(store, { ...initialState });
      },
    };
  }),
);
