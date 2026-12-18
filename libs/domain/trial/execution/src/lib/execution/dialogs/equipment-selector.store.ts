import { HttpErrorResponse } from '@angular/common/http';
import { computed, effect, inject, untracked } from '@angular/core';
import { injectCurrentUserRole } from '@intaqalab/core';
import { PlanningMunitionsService } from '@intaqalab/data-access-planning';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';

import {
  EquipmentSelectionService,
  normalizePlanningMunitions,
  selectPlannedMunitionDenominations,
} from '../../data-access';
import { EquipmentPlanningService } from '../../services/equipment-planning.service';
import type {
  EquipmentMagnitudeSelectionGroup,
  EquipmentSelectorDialogData,
  TagConfig,
  TagRow,
  TagTableState,
} from '../models';
import { EquipmentMagnitudeTagEnum, EquipmentTypeEnum, isEquipmentTypeEnum } from '../models';
import {
  collectPlannedMeasureIds,
  resolvePlannedEquipmentTags,
  resolvePlannedLengthMagnitudes,
  resolvePlannedSeriesByTag,
  resolvePlannedVideoMagnitudes,
  resolveRequiredEquipmentCategories,
  resolveVisibleEquipmentTags,
} from '../utils/equipment-planning.utils';
import {
  CHANNEL_OPTIONS,
  INIT_STATE,
  MAX_WEIGHT_BALANCES_PER_SHOT,
  SELECT_ALL_SERIES_VALUE,
  TAG_CONFIGS,
  apiToDialogFormat,
  dialogStatesToApiFormat,
  getWeightBalanceAssignmentPairs,
  hasIncompleteEquipmentRows,
  hasTooManyWeightBalances,
  hydrateFromInitialEquipments,
} from './equipment-selector-dialog.mapper';

function reservationKey(fieldKey: string, value: string, shotId: string): string {
  return JSON.stringify([fieldKey, fieldKey === 'canal' ? Number(value) : value, shotId]);
}

function isNotFoundError(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 404;
}

export interface EquipmentSelectorState {
  fireTrialId: string | null;
  selectedTagId: string;
  tagStates: Record<string, TagTableState>;
  initialEquipmentsJson: string;
  initialRows: ReadonlySet<TagRow>;
  itemsByCategory: Record<string, Array<{ id: string; label: string }>>;
  loadedCategories: Record<string, boolean>;
  itemsLoading: boolean;
  itemsError: boolean;
  isInitialized: boolean;
  serieOptions: Array<{ value: string; label: string }>;
  disparoOptions: Array<{ value: string; label: string }>;
  serieDisparoMap: Record<string, string[]>;
}

const initialState: EquipmentSelectorState = {
  fireTrialId: null,
  selectedTagId: '',
  tagStates: {},
  initialEquipmentsJson: '[]',
  initialRows: new Set<TagRow>(),
  itemsByCategory: {},
  loadedCategories: {},
  itemsLoading: false,
  itemsError: false,
  isInitialized: false,
  serieOptions: [],
  disparoOptions: [],
  serieDisparoMap: {},
};

export const EquipmentSelectorStore = signalStore(
  withState(initialState),
  withComputed(
    (
      store,
      planningService = inject(EquipmentPlanningService),
      planningMunitionsService = inject(PlanningMunitionsService),
      equipmentSelectionService = inject(EquipmentSelectionService),
      userRoles = injectCurrentUserRole(),
    ) => {
      const roleVisibleTags = computed<readonly TagConfig[]>(() =>
        resolveVisibleEquipmentTags(userRoles(), TAG_CONFIGS),
      );

      const enabledTagIds = computed<ReadonlySet<string>>(() => {
        const response = planningService.trialMeasuresResource.value();
        if (!response) return new Set<string>();
        return new Set<string>(
          resolvePlannedEquipmentTags(collectPlannedMeasureIds(response), planningService.catalog()),
        );
      });

      const enabledVisibleTags = computed<readonly TagConfig[]>(() =>
        roleVisibleTags().filter((tag) => enabledTagIds().has(tag.id)),
      );

      const visibleTags = enabledVisibleTags;

      const plannedMagnitudes = computed(() => {
        const response = planningService.trialMeasuresResource.value();
        if (!response) return [];
        const plannedIds = collectPlannedMeasureIds(response);
        return planningService.catalog().filter((measure) => plannedIds.has(measure.id));
      });

      const plannedSeriesByTag = computed<ReadonlyMap<string, ReadonlySet<string>>>(() => {
        const response = planningService.trialMeasuresResource.value();
        return response
          ? resolvePlannedSeriesByTag(response, planningService.catalog())
          : new Map<string, ReadonlySet<string>>();
      });

      const plannedMunitionConfigs = computed(() => {
        const resource = planningMunitionsService.munitionsResource;
        return resource.hasValue() ? normalizePlanningMunitions(resource.value()) : [];
      });

      const activeSeriesOptions = computed(() => {
        const plannedSeries = plannedSeriesByTag().get(store.selectedTagId());
        return store.serieOptions().filter((serie) => plannedSeries?.has(serie.value));
      });

      const activeTagFields = computed(() => {
        const tag = TAG_CONFIGS.find((t) => t.id === store.selectedTagId());
        return tag?.fields ?? [];
      });

      const activeTagRows = computed<readonly TagRow[]>(() => {
        const tagId = store.selectedTagId();
        if (!tagId) return [];
        return store.tagStates()[tagId]?.rows ?? [];
      });

      const paginatedRows = computed<readonly TagRow[]>(() => {
        const rows = activeTagRows();
        const pi = store.tagStates()[store.selectedTagId()]?.pageIndex ?? 0;
        return rows.slice(pi * 5, (pi + 1) * 5);
      });

      const currentEquipments = computed<EquipmentMagnitudeSelectionGroup[]>(() => {
        return dialogStatesToApiFormat(store.tagStates());
      });

      const isDirty = computed(() => {
        if (!store.isInitialized()) return false;
        return JSON.stringify(currentEquipments()) !== store.initialEquipmentsJson();
      });

      const reservations = computed(() => {
        const owners = new Map<string, TagRow>();
        let hasConflict = false;
        const states = store.tagStates();
        const initialRows = store.initialRows();
        for (const tag of TAG_CONFIGS) {
          const fields = tag.fields.filter(
            (field) =>
              field.key === 'canal' ||
              (isEquipmentTypeEnum(field.sourceCategoryId) && field.sourceCategoryId !== EquipmentTypeEnum.MUNITION),
          );
          for (const row of states[tag.id]?.rows ?? []) {
            for (const { key } of fields) {
              const value = row.fieldValues[key];
              if (!value) continue;
              for (const shotId of row.disparos) {
                const id = reservationKey(key, value, shotId);
                const owner = owners.get(id);
                if (owner && owner !== row && (!initialRows.has(owner) || !initialRows.has(row))) {
                  hasConflict = true;
                }
                owners.set(id, row);
              }
            }
          }
        }
        return { owners, hasConflict };
      });

      const canSave = computed(
        () =>
          isDirty() &&
          !reservations().hasConflict &&
          !hasIncompleteEquipmentRows(store.tagStates(), enabledVisibleTags()) &&
          !hasTooManyWeightBalances(store.tagStates(), store.serieDisparoMap()),
      );

      const error = computed(() => {
        if (planningService.error() || store.itemsError()) return true;
        const resource = equipmentSelectionService.equipmentSelectorResource;
        return resource.status() === 'error' && !isNotFoundError(resource.error());
      });

      const plannedVideoAvMagnitudes = computed(() => {
        const response = planningService.trialMeasuresResource.value();
        return resolvePlannedVideoMagnitudes(response, 'AV', null, planningService.catalog());
      });

      const plannedVideoCMagnitudes = computed(() => {
        const response = planningService.trialMeasuresResource.value();
        return resolvePlannedVideoMagnitudes(response, 'C', null, planningService.catalog());
      });

      const isLoading = computed(() => {
        if (error()) return false;
        return (
          planningService.isLoading() ||
          equipmentSelectionService.equipmentSelectorResource.isLoading() ||
          store.itemsLoading() ||
          !store.isInitialized()
        );
      });

      return {
        roleVisibleTags,
        visibleTags,
        enabledTagIds,
        enabledVisibleTags,
        plannedMagnitudes,
        plannedVideoAvMagnitudes,
        plannedVideoCMagnitudes,
        plannedSeriesByTag,
        plannedMunitionConfigs,
        activeSeriesOptions,
        activeTagFields,
        activeTagRows,
        _reservations: reservations,
        paginatedRows,
        currentEquipments,
        isDirty,
        canSave,
        error,
        isLoading,
      };
    },
  ),
  withMethods(
    (
      store,
      equipmentSelectionService = inject(EquipmentSelectionService),
      planningService = inject(EquipmentPlanningService),
    ) => {
      function updateTag(tagId: string, updater: (s: TagTableState) => TagTableState): void {
        patchState(store, (state) => ({
          tagStates: {
            ...state.tagStates,
            [tagId]: updater(state.tagStates[tagId] ?? INIT_STATE()),
          },
        }));
      }

      function getDisparosBySeries(series: readonly string[]): string[] {
        if (!series.length) return [];
        const map = store.serieDisparoMap();
        if (!Object.keys(map).length) {
          return store.disparoOptions().map((d) => d.value);
        }
        const disparos = series.flatMap((serie) => map[serie] ?? []);
        return [...new Set(disparos)];
      }

      function canAssignWeightBalanceToShot(
        rowId: string,
        balanceId: string,
        seriesId: string,
        shotId: string,
      ): boolean {
        const assignmentKey = JSON.stringify([seriesId, shotId]);
        const assignedRows = store
          .activeTagRows()
          .filter(
            (row) =>
              row.rowId !== rowId &&
              row.fieldValues['balanza'] &&
              getWeightBalanceAssignmentPairs(row, store.serieDisparoMap()).some(
                (pair) => JSON.stringify([pair.seriesId, pair.shotId]) === assignmentKey,
              ),
          );
        const assignedBalances = new Set(assignedRows.map((row) => row.fieldValues['balanza']));
        return assignedBalances.has(balanceId) || assignedBalances.size < MAX_WEIGHT_BALANCES_PER_SHOT;
      }

      function canAssignWeightBalanceToDisparo(row: TagRow, shotId: string): boolean {
        if (store.selectedTagId() !== EquipmentMagnitudeTagEnum.PESOS) return true;
        const balanceId = row.fieldValues['balanza'];
        if (!balanceId) return true;

        const seriesDisparoMap = store.serieDisparoMap();
        const matchingSeries = row.series.filter((seriesId) => {
          const plannedShots = seriesDisparoMap[seriesId];
          return !plannedShots?.length || plannedShots.includes(shotId);
        });
        return (
          matchingSeries.length > 0 &&
          matchingSeries.every((seriesId) => canAssignWeightBalanceToShot(row.rowId, balanceId, seriesId, shotId))
        );
      }

      function reconcileMunitionSelection(
        row: TagRow,
        series: readonly string[],
        disparos: readonly string[],
      ): Record<string, string> {
        const selectedMunitionId = row.fieldValues['municion'];
        const tagId = store.selectedTagId();
        if (
          (tagId !== EquipmentMagnitudeTagEnum.PESOS && tagId !== EquipmentMagnitudeTagEnum.ACONDICIONAMIENTO) ||
          !selectedMunitionId
        ) {
          return row.fieldValues;
        }

        const plannedMunitions = selectPlannedMunitionDenominations(
          store.plannedMunitionConfigs(),
          series,
          disparos,
          selectedMunitionId,
        );
        return plannedMunitions.some((option) => option.id === selectedMunitionId)
          ? row.fieldValues
          : { ...row.fieldValues, municion: '' };
      }

      function isReserved(row: TagRow, key: string, value: string, shotId: string): boolean {
        const owner = store._reservations().owners.get(reservationKey(key, value, shotId));
        return owner !== undefined && owner !== row;
      }

      function isShotOptionDisabled(rowId: string, shotId: string): boolean {
        const row = store.activeTagRows().find((item) => item.rowId === rowId);
        if (!row) return false;
        return Object.entries(row.fieldValues).some(([key, value]) => value && isReserved(row, key, value, shotId));
      }

      function isFieldOptionDisabled(rowId: string, fieldKey: string, itemId: string): boolean {
        const row = store.activeTagRows().find((item) => item.rowId === rowId);
        if (!row || !itemId) return false;
        if (row.disparos.some((id) => isReserved(row, fieldKey, itemId, id))) return true;
        if (store.selectedTagId() !== EquipmentMagnitudeTagEnum.PESOS || fieldKey !== 'balanza') return false;
        return getWeightBalanceAssignmentPairs(row, store.serieDisparoMap()).some(
          (pair) => !canAssignWeightBalanceToShot(rowId, itemId, pair.seriesId, pair.shotId),
        );
      }

      function loadTagItems(tagId: string, isInitial = false): void {
        const tag = TAG_CONFIGS.find((config) => config.id === tagId);
        if (!tag) {
          if (isInitial) patchState(store, { isInitialized: true });
          return;
        }

        const loaded = store.loadedCategories();
        const missing = resolveRequiredEquipmentCategories([tag]).filter(
          (category) => category !== EquipmentTypeEnum.MUNITION && !loaded[category],
        );

        if (!missing.length) {
          if (isInitial) patchState(store, { isInitialized: true });
          return;
        }

        if (isInitial) patchState(store, { itemsLoading: true });

        untracked(() => {
          equipmentSelectionService
            .loadEquipmentItemsByCategories(missing)
            .then((items) => {
              patchState(store, (state) => ({
                itemsByCategory: { ...state.itemsByCategory, ...items },
                loadedCategories: missing.reduce<Record<string, boolean>>(
                  (acc, category) => ({ ...acc, [category]: true }),
                  state.loadedCategories,
                ),
                isInitialized: true,
                itemsLoading: false,
                itemsError: false,
              }));
            })
            .catch((err: unknown) => {
              console.error('[EquipmentSelectorStore] Error cargando equipos por categoría', err);
              patchState(store, { itemsLoading: false, itemsError: true });
            });
        });
      }

      return {
        init(data: EquipmentSelectorDialogData): void {
          patchState(store, {
            fireTrialId: data.fireTrialId,
            serieOptions: data.serieOptions,
            disparoOptions: data.disparoOptions,
            serieDisparoMap: data.serieDisparoMap ?? {},
            itemsByCategory: {},
            loadedCategories: {},
            itemsLoading: false,
            itemsError: false,
            isInitialized: false,
          });
        },

        selectTag(tagId: string): void {
          if (!store.visibleTags().some((tag) => tag.id === tagId) || !store.enabledTagIds().has(tagId)) {
            return;
          }
          patchState(store, (state) => ({
            selectedTagId: tagId,
            tagStates: state.tagStates[tagId] ? state.tagStates : { ...state.tagStates, [tagId]: INIT_STATE() },
          }));
          loadTagItems(tagId);
        },

        /**
         * Carga perezosamente los equipos de las categorías requeridas por la tag indicada.
         * Solo solicita las categorías aún no cargadas, fusionando el resultado en `itemsByCategory`.
         */
        loadTagItems,

        addRow(): void {
          const tagId = store.selectedTagId();
          if (!tagId) return;
          updateTag(tagId, (s) => {
            const rowId = `row-${s.nextId}`;
            return {
              ...s,
              rows: [...s.rows, { rowId, fieldValues: {}, series: [], disparos: [] }],
              nextId: s.nextId + 1,
            };
          });
        },

        removeRow(rowId: string): void {
          const tagId = store.selectedTagId();
          if (!tagId) return;
          updateTag(tagId, (s) => ({
            ...s,
            rows: s.rows.filter((r) => r.rowId !== rowId),
          }));
        },

        setFieldValue(rowId: string, fieldKey: string, value: string): void {
          const tagId = store.selectedTagId();
          if (!tagId || isFieldOptionDisabled(rowId, fieldKey, value)) return;
          if (
            (tagId === EquipmentMagnitudeTagEnum.PESOS || tagId === EquipmentMagnitudeTagEnum.ACONDICIONAMIENTO) &&
            fieldKey === 'municion' &&
            value
          ) {
            const row = store.activeTagRows().find((item) => item.rowId === rowId);
            const allowedSeries =
              row && row.series.length > 0 ? row.series : store.activeSeriesOptions().map((option) => option.value);
            const validMunitions = selectPlannedMunitionDenominations(
              store.plannedMunitionConfigs(),
              allowedSeries,
              row?.disparos,
            );
            if (!validMunitions.some((option) => option.id === value)) return;
          }
          updateTag(tagId, (s) => ({
            ...s,
            rows: s.rows.map((r) =>
              r.rowId === rowId ? { ...r, fieldValues: { ...r.fieldValues, [fieldKey]: value } } : r,
            ),
          }));
        },

        setRowSeries(rowId: string, series: string[]): void {
          const tagId = store.selectedTagId();
          if (!tagId) return;
          updateTag(tagId, (s) => ({
            ...s,
            rows: s.rows.map((r) =>
              r.rowId === rowId
                ? {
                    ...r,
                    series,
                    fieldValues: reconcileMunitionSelection(r, series, r.disparos),
                  }
                : r,
            ),
          }));
        },

        setRowDisparos(rowId: string, disparos: string[]): void {
          const tagId = store.selectedTagId();
          if (!tagId) return;
          updateTag(tagId, (s) => ({
            ...s,
            rows: s.rows.map((r) => {
              if (r.rowId !== rowId) return r;
              const selectedShots = disparos.filter(
                (id) =>
                  getDisparosBySeries(r.series).includes(id) &&
                  !isShotOptionDisabled(rowId, id) &&
                  canAssignWeightBalanceToDisparo(r, id),
              );
              return {
                ...r,
                disparos: selectedShots,
                fieldValues: reconcileMunitionSelection(r, r.series, selectedShots),
              };
            }),
          }));
        },

        handleSeriesSelection(rowId: string, selectedValues: readonly string[]): void {
          const allowedSeries = store.activeSeriesOptions().map((serie) => serie.value);
          const series = selectedValues.includes(SELECT_ALL_SERIES_VALUE)
            ? allowedSeries
            : selectedValues.filter((value) => allowedSeries.includes(value));
          const currentRow = store.activeTagRows().find((row) => row.rowId === rowId);
          const rowWithSeries = currentRow ? { ...currentRow, series } : null;
          const disparos = getDisparosBySeries(series).filter(
            (id) =>
              !isShotOptionDisabled(rowId, id) &&
              (!rowWithSeries || canAssignWeightBalanceToDisparo(rowWithSeries, id)),
          );

          const tagId = store.selectedTagId();
          if (!tagId) return;

          updateTag(tagId, (s) => ({
            ...s,
            rows: s.rows.map((r) =>
              r.rowId === rowId
                ? {
                    ...r,
                    series,
                    disparos,
                    fieldValues: reconcileMunitionSelection(r, series, disparos),
                  }
                : r,
            ),
          }));
        },

        setPageIndex(pageIndex: number): void {
          const tagId = store.selectedTagId();
          if (!tagId) return;
          updateTag(tagId, (s) => ({ ...s, pageIndex }));
        },

        isFieldOptionDisabled,
        isShotOptionDisabled,

        getItemsByCategory(
          categoryId: EquipmentTypeEnum | string | '',
          series?: readonly string[],
          disparos?: readonly string[],
          assignedItemId?: string,
        ): Array<{ id: string; label: string }> {
          if (!categoryId) return [];
          if (categoryId === 'canal') return CHANNEL_OPTIONS;
          if (categoryId === EquipmentTypeEnum.MUNITION) {
            const tagId = store.selectedTagId();
            if (tagId !== EquipmentMagnitudeTagEnum.PESOS && tagId !== EquipmentMagnitudeTagEnum.ACONDICIONAMIENTO) {
              return [];
            }
            const selectedSeries =
              series && series.length > 0 ? series : store.activeSeriesOptions().map((option) => option.value);
            const options = selectPlannedMunitionDenominations(
              store.plannedMunitionConfigs(),
              selectedSeries,
              disparos,
              assignedItemId,
            );
            return options;
          }
          if (categoryId === 'magnitud') {
            const tagId = store.selectedTagId();
            if (tagId === EquipmentMagnitudeTagEnum.LONGITUD) {
              return resolvePlannedLengthMagnitudes(store.plannedMagnitudes());
            }
            if (tagId === EquipmentMagnitudeTagEnum.VIDEO_AV) {
              return series?.length
                ? resolvePlannedVideoMagnitudes(
                    planningService.trialMeasuresResource.value(),
                    'AV',
                    series,
                    planningService.catalog(),
                  )
                : store.plannedVideoAvMagnitudes();
            }
            if (tagId === EquipmentMagnitudeTagEnum.VIDEO_C) {
              return series?.length
                ? resolvePlannedVideoMagnitudes(
                    planningService.trialMeasuresResource.value(),
                    'C',
                    series,
                    planningService.catalog(),
                  )
                : store.plannedVideoCMagnitudes();
            }
            return [];
          }
          return store.itemsByCategory()[categoryId] ?? [];
        },

        getShotOptions(series: readonly string[]): EquipmentSelectorDialogData['disparoOptions'] {
          const availableShots = new Set(getDisparosBySeries(series));
          return store.disparoOptions().filter((shot) => availableShots.has(shot.value));
        },
      };
    },
  ),
  withHooks({
    onInit(
      store,
      planningService = inject(EquipmentPlanningService),
      planningMunitionsService = inject(PlanningMunitionsService),
      equipmentSelectionService = inject(EquipmentSelectionService),
    ) {
      // Dispara la carga remota cuando cambia fireTrialId
      effect(() => {
        const trialId = store.fireTrialId();
        if (trialId) {
          planningService.load(trialId);
          planningMunitionsService.load(trialId);
          equipmentSelectionService.getEquipmentSelector(trialId);
        }
      });

      // Hidrata y carga categorías de equipos cuando los recursos de planificación y selección resuelven
      effect(() => {
        const equipmentResource = equipmentSelectionService.equipmentSelectorResource;
        const equipmentStatus = equipmentResource.status();
        const equipmentNotFound = equipmentStatus === 'error' && isNotFoundError(equipmentResource.error());
        if (store.isInitialized() || store.itemsLoading() || planningService.isLoading()) return;
        if (
          planningService.error() ||
          planningService.trialMeasuresResource.status() !== 'resolved' ||
          planningService.catalogResource.status() !== 'resolved' ||
          (equipmentStatus !== 'resolved' && !equipmentNotFound)
        ) {
          return;
        }

        const apiData = equipmentResource.hasValue() ? equipmentResource.value() : [];
        const initialDialogFormat = apiData?.length ? apiToDialogFormat(apiData) : [];
        const hydratedStates = initialDialogFormat.length ? hydrateFromInitialEquipments(initialDialogFormat) : {};

        const firstEnabled = store.enabledVisibleTags()[0];
        const selectedTagId = firstEnabled ? firstEnabled.id : '';

        const initialStates: Record<string, TagTableState> = { ...hydratedStates };
        if (selectedTagId && !initialStates[selectedTagId]) {
          initialStates[selectedTagId] = INIT_STATE();
        }

        patchState(store, {
          tagStates: initialStates,
          initialRows: new Set(Object.values(initialStates).flatMap((state) => state.rows)),
          selectedTagId,
          initialEquipmentsJson: JSON.stringify(dialogStatesToApiFormat(initialStates)),
        });

        untracked(() => store.loadTagItems(selectedTagId, true));
      });
    },
  }),
);
