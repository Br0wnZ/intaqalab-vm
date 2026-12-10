import { computed, inject } from '@angular/core';
import { patchState, signalStoreFeature, withComputed, withMethods, withState } from '@ngrx/signals';

import { ShotIpgPressuresService } from '../../data-access';
import type { ShotIpgPressures, ShotIpgPressuresRequest } from '../../execution/models/shot-ipg-pressures.models';
import type { MedidasPresionIpgState } from '../execution-state.models';

interface MedidasPresionIpgSlice {
  medidasPresionIpg: MedidasPresionIpgState;
  ipgPressureDrafts: Record<string, ShotIpgPressures[]>;
}

const initialState: MedidasPresionIpgSlice = {
  ipgPressureDrafts: {},
  medidasPresionIpg: {
    serie: null,
    disparo: null,
    estadoDisparo: 'EN_CURSO',
    sensorIpg: null,
    micromodulo: null,
    pmax: null,
    observaciones: null,
    serieOptions: [],
    disparoOptions: [],
    sensorIpgOptions: [
      { value: '21081', label: 'Sensor IPG 01 / SN-IPG-01' },
      { value: '21083', label: 'Sensor IPG 02 / SN-IPG-02' },
    ],
    micromoduloOptions: [
      { value: '21082', label: 'Micromódulo 01 / SN-MIC-01' },
      { value: '21084', label: 'Micromódulo 02 / SN-MIC-02' },
    ],
  },
};

export function withIpgPressureMeasurementsState() {
  return signalStoreFeature(
    withState(initialState),
    withComputed((_store, shotIpgPressuresService = inject(ShotIpgPressuresService)) => ({
      isLoadingShotIpgPressures: computed(() => shotIpgPressuresService.shotIpgPressuresResource.isLoading()),
      isSavingShotIpgPressures: computed(() => shotIpgPressuresService.updateShotIpgPressuresResource.isLoading()),
    })),
    withMethods((store, shotIpgPressuresService = inject(ShotIpgPressuresService)) => ({
      /** Conserva en memoria todas las parejas IPG del disparo. */
      cacheIpgPressureDraft(key: string, entries: ShotIpgPressures[]): void {
        patchState(store, (state) => ({
          ipgPressureDrafts: {
            ...state.ipgPressureDrafts,
            [key]: structuredClone(entries),
          },
        }));
      },

      async loadShotIpgPressures(fireTrialId: string, seriesId: string, shotId: string): Promise<void> {
        try {
          const response = await shotIpgPressuresService.fetchShotIpgPressures(fireTrialId, seriesId, shotId);
          const entries = response?.ipgPressuresData ?? [];
          const data = entries[0];
          patchState(store, (state) => ({
            ipgPressureDrafts: {
              ...state.ipgPressureDrafts,
              [JSON.stringify([seriesId, shotId])]: structuredClone(entries),
            },
            medidasPresionIpg: {
              ...state.medidasPresionIpg,
              sensorIpg:
                data?.ipgSensorId !== null && data?.ipgSensorId !== undefined ? String(data.ipgSensorId) : null,
              micromodulo:
                data?.micromoduleId !== null && data?.micromoduleId !== undefined ? String(data.micromoduleId) : null,
              pmax: data?.maxPressure ?? null,
              observaciones: data?.observations ?? null,
            },
          }));
        } catch (e) {
          console.error('Error loading ShotIpgPressures', e);
        }
      },
      async saveShotIpgPressures(
        fireTrialId: string,
        seriesId: string,
        shotId: string,
        requestBody: ShotIpgPressuresRequest,
      ): Promise<void> {
        const response = await shotIpgPressuresService.updateShotIpgPressures(
          fireTrialId,
          seriesId,
          shotId,
          requestBody,
        );
        patchState(store, (state) => ({
          ipgPressureDrafts: {
            ...state.ipgPressureDrafts,
            [JSON.stringify([seriesId, shotId])]: structuredClone(
              response?.ipgPressuresData ?? requestBody.ipgPressuresData,
            ),
          },
        }));
      },
      updateMedidasPresionIpgSelector(updates: Partial<Pick<MedidasPresionIpgState, 'serie' | 'disparo'>>): void {
        patchState(store, (state) => ({
          medidasPresionIpg: { ...state.medidasPresionIpg, ...updates },
        }));
      },
      updateMedidasPresionIpg(updates: Partial<MedidasPresionIpgState>): void {
        patchState(store, (state) => ({
          medidasPresionIpg: { ...state.medidasPresionIpg, ...updates },
        }));
      },
      updateIpgPressureMeasurements(updates: Partial<MedidasPresionIpgState>): void {
        patchState(store, (state) => ({
          medidasPresionIpg: { ...state.medidasPresionIpg, ...updates },
        }));
      },
      updateMedidasPresionIpgStateSelector(updates: Partial<Pick<MedidasPresionIpgState, 'serie' | 'disparo'>>): void {
        patchState(store, (state) => ({
          medidasPresionIpg: { ...state.medidasPresionIpg, ...updates },
        }));
      },
      updateMedidasPresionIpgState(updates: Partial<MedidasPresionIpgState>): void {
        patchState(store, (state) => ({
          medidasPresionIpg: { ...state.medidasPresionIpg, ...updates },
        }));
      },
    })),
  );
}

export const withMedidasPresionIpg = withIpgPressureMeasurementsState;
