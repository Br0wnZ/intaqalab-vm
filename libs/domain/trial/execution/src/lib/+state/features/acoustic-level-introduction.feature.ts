import { computed, inject } from '@angular/core';
import { patchState, signalStoreFeature, withComputed, withMethods, withState } from '@ngrx/signals';

import { ShotAcousticLevelService } from '../../data-access';
import type { ShotAcousticLevelRequest } from '../../execution/models/shot-acoustic-level.models';
import type { AcousticLevelIntroductionState } from '../execution-state.models';

interface AcousticLevelIntroductionSlice {
  acousticLevelIntroduction: AcousticLevelIntroductionState;
  acousticLevelEquipmentDrafts: Record<
    string,
    { draft: Partial<AcousticLevelIntroductionState>; baseline: Partial<AcousticLevelIntroductionState> | null }
  >;
}

const initialState: AcousticLevelIntroductionSlice = {
  acousticLevelEquipmentDrafts: {},
  acousticLevelIntroduction: {
    serie: null,
    disparo: null,
    estadoDisparo: 'EN_CURSO',
    equipo: null,
    xSonometro: null,
    ySonometro: null,
    zSonometro: null,
    distanciaSonometroBoca: null,
    distanciaSonometroBocaUnit: 'm',
    nivelAcustico: null,
    nivelAcusticoUnit: 'db',
    observaciones: null,
    equipoOptions: [],
    serieOptions: [],
    disparoOptions: [],
  },
};

export function withAcousticLevelIntroduction() {
  return signalStoreFeature(
    withState(initialState),
    withComputed((store, shotAcousticLevelService = inject(ShotAcousticLevelService)) => ({
      isLoadingAcousticLevel: computed(() => shotAcousticLevelService.shotAcousticLevelResource.isLoading()),
      isSavingAcousticLevel: computed(() => shotAcousticLevelService.updateShotAcousticLevelResource.isLoading()),
    })),
    withMethods((store, shotAcousticLevelService = inject(ShotAcousticLevelService)) => ({
      async loadShotAcousticLevel(fireTrialId: string, seriesId: string, shotId: string): Promise<void> {
        try {
          const response = await shotAcousticLevelService.fetchShotAcousticLevel(fireTrialId, seriesId, shotId);
          if (response?.acousticLevelData) {
            const data = response.acousticLevelData;
            patchState(store, (state) => ({
              acousticLevelIntroduction: {
                ...state.acousticLevelIntroduction,
                equipo: data.soundLevelMeterId ?? state.acousticLevelIntroduction.equipo,
                xSonometro: data.soundLevelMeterX ?? state.acousticLevelIntroduction.xSonometro,
                ySonometro: data.soundLevelMeterY ?? state.acousticLevelIntroduction.ySonometro,
                zSonometro: data.soundLevelMeterZ ?? state.acousticLevelIntroduction.zSonometro,
                distanciaSonometroBoca:
                  data.soundLevelMeterMuzzleDistance ?? state.acousticLevelIntroduction.distanciaSonometroBoca,
                nivelAcustico: data.acousticLevel ?? state.acousticLevelIntroduction.nivelAcustico,
                observaciones: data.observations ?? state.acousticLevelIntroduction.observaciones,
              },
            }));
          }
        } catch (e) {
          console.error('Error loading AcousticLevel', e);
        }
      },
      async saveShotAcousticLevel(
        fireTrialId: string,
        seriesId: string,
        shotId: string,
        requestBody: ShotAcousticLevelRequest,
      ): Promise<void> {
        await shotAcousticLevelService.updateShotAcousticLevel(fireTrialId, seriesId, shotId, requestBody);
      },
      /** Actualiza los campos del widget Introducción datos nivel acústico */
      updateAcousticLevelIntroduction(updates: Partial<AcousticLevelIntroductionState>): void {
        patchState(store, (state) => ({
          acousticLevelIntroduction: { ...state.acousticLevelIntroduction, ...updates },
        }));
      },
      cacheAcousticLevelEquipmentDraft(key: string, remote: Partial<AcousticLevelIntroductionState>): void {
        patchState(store, (state) => {
          const current = state.acousticLevelEquipmentDrafts[key];
          if (current?.baseline !== null && current?.baseline !== undefined) return {};
          return {
            acousticLevelEquipmentDrafts: {
              ...state.acousticLevelEquipmentDrafts,
              [key]: { draft: current?.draft ?? structuredClone(remote), baseline: structuredClone(remote) },
            },
          };
        });
      },
      updateAcousticLevelEquipmentDraft(key: string, draft: Partial<AcousticLevelIntroductionState>): void {
        patchState(store, (state) => ({
          acousticLevelEquipmentDrafts: {
            ...state.acousticLevelEquipmentDrafts,
            [key]: {
              draft: structuredClone(draft),
              baseline: state.acousticLevelEquipmentDrafts[key]?.baseline ?? null,
            },
          },
        }));
      },
      saveAcousticLevelEquipmentDraft(key: string, saved: Partial<AcousticLevelIntroductionState>): void {
        patchState(store, (state) => ({
          acousticLevelEquipmentDrafts: {
            ...state.acousticLevelEquipmentDrafts,
            [key]: { draft: structuredClone(saved), baseline: structuredClone(saved) },
          },
        }));
      },
    })),
  );
}
