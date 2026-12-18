import { inject } from '@angular/core';
import { deepEqual } from '@intaqalab/utils';
import { patchState, signalStoreFeature, withMethods, withState } from '@ngrx/signals';

import { EquipmentSelectionService, ShotMunitionService } from '../../data-access';
import {
  EquipmentTypeEnum,
  type MunitionConditioningBulkConfigurationRequest,
  type MunitionConditioningBulkConfigurationResponse,
  type PlanningComponentType,
  type ShotMunitionResponse,
  type WarehouseStockBatch,
} from '../../execution/models';
import { mapRemoteToMunitionState } from '../../execution/widgets/munition-introduction/munition-introduction.mapper';
import type {
  MunitionIntroAcondicionamientoState,
  MunitionIntroIdentificationState,
  MunitionIntroWeightState,
  MunitionIntroductionState,
} from '../execution-state.models';

/**
 * Maps a catalog category + label to the internal store category string
 * used by the tabs (e.g., isEspoleta checks for 'espoleta', isPolvo checks for 'polvo').
 */
function mapCatalogCategoryToStoreCategory(catalogCategory: string, label: string): string {
  const lowerLabel = label.toLowerCase();
  if (lowerLabel.includes('espoleta')) return 'espoleta';
  if (lowerLabel.includes('pólvora') || lowerLabel.includes('polvora')) return 'polvo';
  if (lowerLabel.includes('granada')) return 'granada';
  if (lowerLabel.includes('carga')) return 'carga';
  // MUNITION category → main denomination type (e.g., "Disparo Organizado", "Disparo completo")
  if (catalogCategory === 'MUNITION') return 'munition';
  return 'componente';
}

interface MunitionIntroductionSlice {
  munitionIntroduction: MunitionIntroductionState;
  munitionIntroductionDraftsByShot: Record<string, Record<string, MunitionComponentDraft>>;
  munitionIntroductionDirtyComponentsByShot: Record<string, Record<string, true>>;
}

interface MunitionComponentDraft {
  draft: MunitionDraftValues;
  baseline: MunitionDraftValues | null;
}

interface MunitionDraftValues {
  identificacion: MunitionIntroIdentificationState;
  weightDataByBalance: Record<string, MunitionIntroWeightState>;
  acondicionamiento: MunitionIntroAcondicionamientoState;
}

const initialWeightState: MunitionIntroWeightState = {
  componente: null,
  balance: null,
  weight: null,
  weightAdded: null,
  weightRemoved: null,
  weighingDateTime: null,
  weighingRange: null,
  observations: null,
};

const initialState: MunitionIntroductionSlice = {
  munitionIntroductionDraftsByShot: {},
  munitionIntroductionDirtyComponentsByShot: {},
  munitionIntroduction: {
    serie: null,
    disparo: null,
    estadoDisparo: 'EN_CURSO',
    selectedComponentId: null,
    remoteMunitionResponse: null,
    calibryCalculation: null,
    identificacion: {
      componente: null,
      denominacion: null,
      lote: null,
      numeroCliente: null,
      modoFuncionamiento: null,
      graduacionEspoleta: null,
      loadingZone: null,
      cantidad: null,
      observaciones: null,
      denominacionFromPlanning: false,
      loteFromPlanning: false,
      denominacionNotInStock: false,
      loteNotInStock: false,
    },
    weight: initialWeightState,
    weightDataByBalance: {},
    acondicionamiento: {
      camara: null,
      componente: null,
      fechaHoraEntrada: null,
      fechaHoraSalida: null,
      temperatura: 20,
      temperaturaUnit: null,
      temperaturaReadOnly: null,
      temperaturaCorregida: null,
      observaciones: null,
    },
    serieOptions: [],
    disparoOptions: [],
    componenteOptions: [
      { value: 'espoleta-01', label: 'Espoleta', category: 'espoleta' },
      { value: 'granada-01', label: 'Granada', category: 'granada' },
      { value: 'polvo-01', label: 'Pólvora', category: 'polvo' },
      { value: 'carga-01', label: 'Carga propulsora', category: 'carga' },
    ],
    denominacionOptions: [
      { value: 'den-01', label: '155mm M107', componenteId: 'granada-01', inStock: true },
      { value: 'den-02', label: 'Espoleta M578', componenteId: 'espoleta-01', inStock: true },
      { value: 'den-03', label: 'Pólvora M232', componenteId: 'polvo-01', inStock: true },
      { value: 'den-04', label: 'Carga L8A1', componenteId: 'carga-01', inStock: true },
    ],
    loteOptions: [
      { value: 'lote-01', label: 'Lote A-2024', denominacionId: 'den-01' },
      { value: 'lote-02', label: 'Lote B-2024', denominacionId: 'den-01' },
      { value: 'lote-03', label: 'Lote C-2025', denominacionId: 'den-02' },
      { value: 'lote-04', label: 'Lote D-2025', denominacionId: 'den-03' },
    ],
    modoFuncionamientoOptions: [
      { value: 'percusion', label: 'Percusión' },
      { value: 'tiempo', label: 'Tiempo' },
      { value: 'ppd', label: 'PPD (Retardo)' },
      { value: 'superpercusion', label: 'Superpercusión' },
    ],
    balanzaOptions: [],
    camaraOptions: [],
  },
};

const munitionShotKey = (serie: string | null, disparo: string | null): string => JSON.stringify([serie, disparo]);

const captureActiveComponentDraft = (
  draftsByShot: Record<string, Record<string, MunitionComponentDraft>>,
  state: MunitionIntroductionState,
): Record<string, Record<string, MunitionComponentDraft>> => {
  const { serie, disparo, selectedComponentId, identificacion, weightDataByBalance, acondicionamiento } = state;
  if (!serie || !disparo || !selectedComponentId) return draftsByShot;
  const shotKey = munitionShotKey(serie, disparo);
  return {
    ...draftsByShot,
    [shotKey]: {
      ...draftsByShot[shotKey],
      [selectedComponentId]: {
        draft: structuredClone({ identificacion, weightDataByBalance, acondicionamiento }),
        baseline: draftsByShot[shotKey]?.[selectedComponentId]?.baseline ?? null,
      },
    },
  };
};

const mapRemoteComponentDraft = (response: ShotMunitionResponse | null, componentId: string): MunitionDraftValues => {
  const mapped = mapRemoteToMunitionState(response, componentId);
  return {
    identificacion: { ...initialState.munitionIntroduction.identificacion, ...mapped.identificacion },
    weightDataByBalance: mapped.weightDataByBalance,
    acondicionamiento: { ...initialState.munitionIntroduction.acondicionamiento, ...mapped.acondicionamiento },
  };
};

export function withMunitionIntroduction() {
  return signalStoreFeature(
    withState(initialState),
    withState({
      munitionBalanceItems: null as Array<{ id: string; label: string }> | null,
      isLoadingMunitionBalanceItems: false,
      isApplyingMunitionConditioningBulkConfiguration: false,
    }),
    withMethods(
      (
        store,
        equipmentSelectionService = inject(EquipmentSelectionService),
        shotMunitionService = inject(ShotMunitionService),
      ) => ({
        async loadMunitionBalanceItems(): Promise<void> {
          if (store.munitionBalanceItems() !== null || store.isLoadingMunitionBalanceItems()) return;
          patchState(store, { isLoadingMunitionBalanceItems: true });
          try {
            const itemsByCategory = await equipmentSelectionService.loadEquipmentItemsByCategories([
              EquipmentTypeEnum.BALANCE,
            ]);
            patchState(store, { munitionBalanceItems: itemsByCategory[EquipmentTypeEnum.BALANCE] ?? [] });
          } catch {
            patchState(store, { munitionBalanceItems: [] });
          } finally {
            patchState(store, { isLoadingMunitionBalanceItems: false });
          }
        },
        async applyMunitionConditioningBulkConfiguration(
          fireTrialId: string,
          request: MunitionConditioningBulkConfigurationRequest,
        ): Promise<MunitionConditioningBulkConfigurationResponse> {
          patchState(store, { isApplyingMunitionConditioningBulkConfiguration: true });
          try {
            return await shotMunitionService.applyMunitionConditioningBulkConfiguration(fireTrialId, request);
          } finally {
            patchState(store, { isApplyingMunitionConditioningBulkConfiguration: false });
          }
        },

        updateMunitionIntroductionPlanningOptions(
          componentTypes: PlanningComponentType[],
          denominations: Array<{
            id: string;
            name: string;
            componentTypeId: string;
            batch?: string | null;
            clientNumber?: string | null;
          }>,
        ): void {
          const planningLotes = denominations.flatMap((d) =>
            d.batch ? [{ value: d.batch, label: d.batch, denominacionId: d.id }] : [],
          );

          patchState(store, (state) => {
            const existingLotes = state.munitionIntroduction.loteOptions;
            const mergedLotes = [...existingLotes];
            for (const pl of planningLotes) {
              if (!mergedLotes.some((l) => l.value === pl.value && l.denominacionId === pl.denominacionId)) {
                mergedLotes.push(pl);
              }
            }

            return {
              munitionIntroduction: {
                ...state.munitionIntroduction,
                componenteOptions: componentTypes.map(({ id, label, category }) => ({
                  value: id,
                  label,
                  category: mapCatalogCategoryToStoreCategory(category, label),
                })),
                denominacionOptions: denominations.map(({ id, name, componentTypeId, batch, clientNumber }) => ({
                  value: id,
                  label: name,
                  componenteId: componentTypeId,
                  inStock: true,
                  batch: batch ?? null,
                  clientNumber: clientNumber ?? null,
                })),
                loteOptions: mergedLotes,
              },
            };
          });
        },

        /** Adds or merges denomination options without duplicating */
        addMunitionIntroductionDenominations(
          denominations: Array<{
            id: string;
            name: string;
            componentTypeId: string;
            batch?: string | null;
            clientNumber?: string | null;
          }>,
        ): void {
          patchState(store, (state) => {
            const existing = state.munitionIntroduction.denominacionOptions;
            const toAdd = denominations.filter((d) => !existing.some((e) => e.value === d.id));
            if (toAdd.length === 0) return {};

            const newOptions = toAdd.map(({ id, name, componentTypeId, batch, clientNumber }) => ({
              value: id,
              label: name,
              componenteId: componentTypeId,
              inStock: true,
              batch: batch ?? null,
              clientNumber: clientNumber ?? null,
            }));

            return {
              munitionIntroduction: {
                ...state.munitionIntroduction,
                denominacionOptions: [...existing, ...newOptions],
              },
            };
          });
        },

        addMunitionIntroductionBatches(batches: WarehouseStockBatch[]): void {
          if (batches.length === 0) return;

          patchState(store, (state) => {
            const loteOptions = [...state.munitionIntroduction.loteOptions];
            for (const { denominationId, batch } of batches) {
              if (!loteOptions.some((option) => option.denominacionId === denominationId && option.value === batch)) {
                loteOptions.push({ value: batch, label: batch, denominacionId: denominationId });
              }
            }

            return { munitionIntroduction: { ...state.munitionIntroduction, loteOptions } };
          });
        },

        /** Updates serie/disparo selector */
        updateMunitionIntroductionSelector(
          updates: Partial<Pick<MunitionIntroductionState, 'serie' | 'disparo'>>,
        ): void {
          patchState(store, (state) => ({
            munitionIntroductionDraftsByShot: captureActiveComponentDraft(
              state.munitionIntroductionDraftsByShot,
              state.munitionIntroduction,
            ),
            munitionIntroduction: { ...state.munitionIntroduction, ...updates },
          }));
        },

        /** Updates Identificación tab */
        updateMunitionIntroductionIdentification(updates: Partial<MunitionIntroIdentificationState>): void {
          patchState(store, (state) => {
            const munitionIntroduction = {
              ...state.munitionIntroduction,
              identificacion: { ...state.munitionIntroduction.identificacion, ...updates },
            };
            return {
              munitionIntroduction,
              munitionIntroductionDraftsByShot: captureActiveComponentDraft(
                state.munitionIntroductionDraftsByShot,
                munitionIntroduction,
              ),
            };
          });
        },

        /**
         * Updates the active weight state and persists it into weightDataByBalance
         * using the current balance key.
         */
        updateMunitionIntroductionWeight(updates: Partial<MunitionIntroWeightState>): void {
          patchState(store, (state) => {
            const merged: MunitionIntroWeightState = { ...state.munitionIntroduction.weight, ...updates };
            const balanceKey = merged.balance;
            const weightDataByBalance = balanceKey
              ? { ...state.munitionIntroduction.weightDataByBalance, [balanceKey]: merged }
              : state.munitionIntroduction.weightDataByBalance;
            const munitionIntroduction = {
              ...state.munitionIntroduction,
              weight: merged,
              weightDataByBalance,
            };
            return {
              munitionIntroduction,
              munitionIntroductionDraftsByShot: captureActiveComponentDraft(
                state.munitionIntroductionDraftsByShot,
                munitionIntroduction,
              ),
            };
          });
        },

        /**
         * Updates weight data for a specific balance key and syncs the active weight
         * state if it matches the currently selected balance.
         */
        updateMunitionIntroductionWeightByBalance(balanceKey: string, data: Partial<MunitionIntroWeightState>): void {
          patchState(store, (state) => {
            const existing = state.munitionIntroduction.weightDataByBalance[balanceKey] ?? initialWeightState;
            const updated: MunitionIntroWeightState = { ...existing, ...data, balance: balanceKey };
            const weightDataByBalance = {
              ...state.munitionIntroduction.weightDataByBalance,
              [balanceKey]: updated,
            };
            // Also update the active weight state if this is the currently selected balance
            const isActive = state.munitionIntroduction.weight.balance === balanceKey;
            const munitionIntroduction = {
              ...state.munitionIntroduction,
              weight: isActive ? updated : state.munitionIntroduction.weight,
              weightDataByBalance,
            };
            return {
              munitionIntroduction,
              munitionIntroductionDraftsByShot: captureActiveComponentDraft(
                state.munitionIntroductionDraftsByShot,
                munitionIntroduction,
              ),
            };
          });
        },

        /**
         * Switches the active balance and loads its persisted weight data from memory.
         * If no data exists for the balance, resets to empty defaults.
         */
        setActiveMunitionBalance(balanceKey: string): void {
          patchState(store, (state) => {
            const persisted = state.munitionIntroduction.weightDataByBalance[balanceKey];
            const active: MunitionIntroWeightState = persisted
              ? { ...persisted, balance: balanceKey }
              : { ...initialWeightState, balance: balanceKey };
            return {
              munitionIntroduction: {
                ...state.munitionIntroduction,
                weight: active,
              },
            };
          });
        },

        /**
         * Loads all weight data from the API response (array per balance).
         * Replaces the entire weightDataByBalance map and sets the active weight
         * to the first entry (or empty if none).
         */
        loadMunitionIntroductionWeightData(weightDataByBalance: Record<string, MunitionIntroWeightState>): void {
          patchState(store, (state) => {
            const keys = Object.keys(weightDataByBalance);
            const firstKey = keys[0];
            const activeWeight: MunitionIntroWeightState =
              firstKey !== undefined && firstKey !== null ? weightDataByBalance[firstKey] : { ...initialWeightState };
            const munitionIntroduction = {
              ...state.munitionIntroduction,
              weight: activeWeight,
              weightDataByBalance,
            };
            return {
              munitionIntroduction,
              munitionIntroductionDraftsByShot: captureActiveComponentDraft(
                state.munitionIntroductionDraftsByShot,
                munitionIntroduction,
              ),
            };
          });
        },

        /** Updates Acondicionamiento tab */
        updateMunitionIntroductionAcondicionamiento(updates: Partial<MunitionIntroAcondicionamientoState>): void {
          patchState(store, (state) => {
            const munitionIntroduction = {
              ...state.munitionIntroduction,
              acondicionamiento: { ...state.munitionIntroduction.acondicionamiento, ...updates },
            };
            return {
              munitionIntroduction,
              munitionIntroductionDraftsByShot: captureActiveComponentDraft(
                state.munitionIntroductionDraftsByShot,
                munitionIntroduction,
              ),
            };
          });
        },

        /**
         * Loads the full remote ShotMunitionResponse (GET).
         * Sets remoteMunitionResponse and maps data for the target component (or first component).
         */
        loadMunitionIntroductionRemoteResponse(
          response: ShotMunitionResponse,
          preferredComponentId?: string | null,
          preserveDrafts = false,
        ): void {
          patchState(store, (state) => {
            const components = response.munitionData ?? [];
            const shotKey = munitionShotKey(state.munitionIntroduction.serie, state.munitionIntroduction.disparo);
            const targetComponentId =
              (preferredComponentId && components.some((c) => c.componentId === preferredComponentId)
                ? preferredComponentId
                : null) ??
              components[0]?.componentId ??
              preferredComponentId ??
              null;
            let draftsForShot = preserveDrafts ? (state.munitionIntroductionDraftsByShot[shotKey] ?? {}) : {};
            for (const component of components) {
              const existing = draftsForShot[component.componentId];
              const remoteDraft = mapRemoteComponentDraft(response, component.componentId);
              const hasUnsavedChanges =
                existing?.baseline === null ||
                (existing !== undefined && !deepEqual(existing.draft, existing.baseline));
              const draft = preserveDrafts && existing && hasUnsavedChanges ? existing.draft : remoteDraft;
              draftsForShot = {
                ...draftsForShot,
                [component.componentId]: {
                  draft: structuredClone(draft),
                  baseline: structuredClone(remoteDraft),
                },
              };
            }
            const targetDraft = targetComponentId
              ? (draftsForShot[targetComponentId]?.draft ?? mapRemoteComponentDraft(response, targetComponentId))
              : null;
            return {
              munitionIntroductionDirtyComponentsByShot: preserveDrafts
                ? state.munitionIntroductionDirtyComponentsByShot
                : Object.fromEntries(
                    Object.entries(state.munitionIntroductionDirtyComponentsByShot).filter(([key]) => key !== shotKey),
                  ),
              munitionIntroductionDraftsByShot: {
                ...state.munitionIntroductionDraftsByShot,
                [shotKey]: draftsForShot,
              },
              munitionIntroduction: {
                ...state.munitionIntroduction,
                selectedComponentId: targetComponentId,
                remoteMunitionResponse: response,
                calibryCalculation: response.calibryCalculation ?? null,
                identificacion: targetDraft?.identificacion ?? state.munitionIntroduction.identificacion,
                weight: {
                  ...initialWeightState,
                  ...(Object.values(targetDraft?.weightDataByBalance ?? {})[0] ?? {
                    componente: targetComponentId,
                  }),
                },
                weightDataByBalance: targetDraft?.weightDataByBalance ?? {},
                acondicionamiento: targetDraft?.acondicionamiento ?? state.munitionIntroduction.acondicionamiento,
              },
            };
          });
        },

        /**
         * Applies only Calibry-owned fields from a refresh GET, leaving editable
         * munition values and their dirty state untouched.
         */
        patchMunitionIntroductionCalibryRefresh(
          response: ShotMunitionResponse,
          componentId: string | null,
          remoteComponentId?: string,
        ): void {
          patchState(store, (state) => {
            const current = state.munitionIntroduction;
            const singleComponentFallback = Boolean(componentId) && response.munitionData.length === 1;
            const refreshedComponent = componentId
              ? (response.munitionData.find(
                  (component) => component.componentId === componentId || component.componentId === remoteComponentId,
                ) ?? (singleComponentFallback ? response.munitionData[0] : undefined))
              : undefined;
            const refreshedConditioning = refreshedComponent?.conditioningData;
            const hasProgrammedTemperature = refreshedConditioning?.programmedTemperature !== undefined;
            const programmedTemperature = refreshedConditioning?.programmedTemperature;
            const shotKey = munitionShotKey(current.serie, current.disparo);
            const componentDrafts = state.munitionIntroductionDraftsByShot[shotKey] ?? {};
            const updatedComponentDrafts = { ...componentDrafts };
            let hasUpdatedComponentDraft = false;
            for (const refreshed of response.munitionData) {
              const temperature = refreshed.conditioningData?.programmedTemperature;
              const draftComponentId = componentDrafts[refreshed.componentId]
                ? refreshed.componentId
                : singleComponentFallback || refreshed.componentId === remoteComponentId
                  ? componentId
                  : null;
              const existingDraft = draftComponentId ? componentDrafts[draftComponentId] : undefined;
              if (temperature === undefined || !existingDraft) continue;

              const patchDraftValues = (values: MunitionDraftValues): MunitionDraftValues => ({
                ...values,
                acondicionamiento: {
                  ...values.acondicionamiento,
                  temperaturaCorregida: temperature,
                },
              });
              updatedComponentDrafts[draftComponentId] = {
                draft: patchDraftValues(existingDraft.draft),
                baseline: existingDraft.baseline ? patchDraftValues(existingDraft.baseline) : null,
              };
              hasUpdatedComponentDraft = true;
            }
            const munitionIntroductionDraftsByShot = hasUpdatedComponentDraft
              ? {
                  ...state.munitionIntroductionDraftsByShot,
                  [shotKey]: updatedComponentDrafts,
                }
              : state.munitionIntroductionDraftsByShot;

            const remoteMunitionResponse = current.remoteMunitionResponse
              ? {
                  ...current.remoteMunitionResponse,
                  ...(response.calibryCalculation !== undefined
                    ? { calibryCalculation: response.calibryCalculation }
                    : {}),
                  munitionData: current.remoteMunitionResponse.munitionData.map((component) => {
                    const refreshed =
                      response.munitionData.find((candidate) => candidate.componentId === component.componentId) ??
                      (singleComponentFallback &&
                      (component.componentId === componentId ||
                        component.componentId === remoteComponentId ||
                        current.remoteMunitionResponse?.munitionData.length === 1)
                        ? response.munitionData[0]
                        : undefined);
                    const temperature = refreshed?.conditioningData?.programmedTemperature;
                    if (temperature === undefined) return component;
                    return {
                      ...component,
                      conditioningData: {
                        ...(component.conditioningData ?? {}),
                        programmedTemperature: temperature,
                      },
                    };
                  }),
                }
              : response;

            return {
              munitionIntroductionDraftsByShot,
              munitionIntroduction: {
                ...current,
                remoteMunitionResponse,
                calibryCalculation: response.calibryCalculation ?? current.calibryCalculation,
                ...(hasProgrammedTemperature && componentId === current.selectedComponentId
                  ? {
                      acondicionamiento: {
                        ...current.acondicionamiento,
                        temperaturaCorregida: programmedTemperature ?? null,
                      },
                    }
                  : {}),
              },
            };
          });
        },

        /**
         * Switches the active component.
         * Discards all unsaved in-memory edits by reloading pristine data from remoteMunitionResponse.
         * Resets chosen balance to the first balance of this component (or null).
         */
        selectMunitionComponent(componentId: string): void {
          patchState(store, (state) => {
            const remote = state.munitionIntroduction.remoteMunitionResponse;
            const draftsByShot =
              state.munitionIntroduction.selectedComponentId === componentId
                ? state.munitionIntroductionDraftsByShot
                : captureActiveComponentDraft(state.munitionIntroductionDraftsByShot, state.munitionIntroduction);
            const shotKey = munitionShotKey(state.munitionIntroduction.serie, state.munitionIntroduction.disparo);
            const draftsForShot = draftsByShot[shotKey] ?? {};
            const existing = draftsForShot[componentId];
            const remoteDraft = mapRemoteComponentDraft(remote, componentId);
            const draftEntry = existing ?? {
              draft: remoteDraft,
              baseline: structuredClone(remoteDraft),
            };
            const updatedDraftsForShot = existing ? draftsForShot : { ...draftsForShot, [componentId]: draftEntry };
            const draft = draftEntry.draft;
            const weightKeys = Object.keys(draft.weightDataByBalance);
            const firstWeightKey = weightKeys[0];

            return {
              munitionIntroductionDraftsByShot: {
                ...draftsByShot,
                [shotKey]: updatedDraftsForShot,
              },
              munitionIntroduction: {
                ...state.munitionIntroduction,
                selectedComponentId: componentId,
                identificacion: draft.identificacion,
                weight: {
                  ...initialWeightState,
                  ...(firstWeightKey ? draft.weightDataByBalance[firstWeightKey] : { componente: componentId }),
                },
                weightDataByBalance: draft.weightDataByBalance,
                acondicionamiento: draft.acondicionamiento,
              },
            };
          });
        },
        markMunitionIntroductionComponentDirty(serie: string, disparo: string, componentId: string): void {
          const shotKey = munitionShotKey(serie, disparo);
          patchState(store, (state) => ({
            munitionIntroductionDirtyComponentsByShot: {
              ...state.munitionIntroductionDirtyComponentsByShot,
              [shotKey]: {
                ...state.munitionIntroductionDirtyComponentsByShot[shotKey],
                [componentId]: true as const,
              },
            },
          }));
        },
        clearMunitionIntroductionDirtyComponents(serie: string, disparo: string, componentId?: string): void {
          const shotKey = munitionShotKey(serie, disparo);
          patchState(store, (state) => {
            const current = state.munitionIntroductionDirtyComponentsByShot[shotKey] ?? {};
            const dirtyComponents = componentId
              ? Object.entries(current).reduce<Record<string, true>>((remaining, [id, dirty]) => {
                  if (id !== componentId && dirty === true) remaining[id] = true;
                  return remaining;
                }, {})
              : {};
            if (Object.keys(dirtyComponents).length === 0) {
              return {
                munitionIntroductionDirtyComponentsByShot: Object.fromEntries(
                  Object.entries(state.munitionIntroductionDirtyComponentsByShot).filter(([key]) => key !== shotKey),
                ),
              };
            }
            return {
              munitionIntroductionDirtyComponentsByShot: {
                ...state.munitionIntroductionDirtyComponentsByShot,
                [shotKey]: dirtyComponents,
              },
            };
          });
        },
        acceptCurrentMunitionComponentDraftAsBaseline(): void {
          patchState(store, (state) => {
            const { serie, disparo, selectedComponentId } = state.munitionIntroduction;
            if (!serie || !disparo || !selectedComponentId) return {};
            const shotKey = munitionShotKey(serie, disparo);
            const entry = state.munitionIntroductionDraftsByShot[shotKey]?.[selectedComponentId];
            if (!entry) return {};
            const dirtyForShot = state.munitionIntroductionDirtyComponentsByShot[shotKey] ?? {};
            const remainingDirty = Object.entries(dirtyForShot).reduce<Record<string, true>>(
              (remaining, [id, dirty]) => {
                if (id !== selectedComponentId && dirty === true) remaining[id] = true;
                return remaining;
              },
              {},
            );
            return {
              munitionIntroductionDirtyComponentsByShot:
                Object.keys(remainingDirty).length > 0
                  ? { ...state.munitionIntroductionDirtyComponentsByShot, [shotKey]: remainingDirty }
                  : Object.fromEntries(
                      Object.entries(state.munitionIntroductionDirtyComponentsByShot).filter(
                        ([key]) => key !== shotKey,
                      ),
                    ),
              munitionIntroductionDraftsByShot: {
                ...state.munitionIntroductionDraftsByShot,
                [shotKey]: {
                  ...state.munitionIntroductionDraftsByShot[shotKey],
                  [selectedComponentId]: {
                    draft: structuredClone(entry.draft),
                    baseline: structuredClone(entry.draft),
                  },
                },
              },
            };
          });
        },
      }),
    ),
  );
}
