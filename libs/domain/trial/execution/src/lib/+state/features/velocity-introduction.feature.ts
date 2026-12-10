import { inject } from '@angular/core';
import { CadenceUnitEnum, SpeedUnitEnum } from '@intaqalab/models';
import { patchState, signalStoreFeature, withMethods, withState } from '@ngrx/signals';

import { ShotVelocitiesService } from '../../data-access';
import type { ShotVelocityItem } from '../../execution/models/shot-velocities.models';
import type { VelocityIntroductionState } from '../execution-state.models';

interface VelocityIntroductionSlice {
  velocityIntroduction: VelocityIntroductionState;
  /** Borradores efímeros agrupados por serie y disparo. */
  velocityIntroductionConfigurationsByShot: Record<string, ShotVelocityItem[]>;
  /** Último estado remoto guardado, usado para reset y detección de cambios. */
  velocityIntroductionBaselineByShot: Record<string, ShotVelocityItem[]>;
}

const initialState: VelocityIntroductionSlice = {
  velocityIntroductionConfigurationsByShot: {},
  velocityIntroductionBaselineByShot: {},
  velocityIntroduction: {
    serie: null,
    disparo: null,
    estadoDisparo: 'EN_CURSO',
    radarDoppler: null,
    antena: null,
    velocidad: null,
    velocidadUnit: SpeedUnitEnum.M_S,
    incertidumbreSoftware: null,
    incertidumbreSoftwareUnit: SpeedUnitEnum.M_S,
    perdida: null,
    perdidaUnit: SpeedUnitEnum.M_S,
    cadencia: null,
    cadenciaUnit: CadenceUnitEnum.SPM,
    observaciones: null,
    serieOptions: [],
    disparoOptions: [],
    radarDopplerOptions: [
      { value: 'W700I_SN8302', label: 'W700I_SN8302 / SL-520A_SN6124' },
      { value: 'W700I_SN9001', label: 'W700I_SN9001 / SL-520A_SN7200' },
    ],
    antenaOptions: [
      { value: 'SL520A_SN6124', label: 'W700I_SN8302 / SL-520A_SN6124' },
      { value: 'SL520A_SN7200', label: 'W700I_SN9001 / SL-520A_SN7200' },
    ],
  },
};

const shotKey = (serie: string, disparo: string): string => JSON.stringify([serie, disparo]);

const sameEquipment = (left: ShotVelocityItem, right: ShotVelocityItem): boolean =>
  left.radarDopplerId === right.radarDopplerId && left.antennaId === right.antennaId;

export function withVelocityIntroduction() {
  return signalStoreFeature(
    withState(initialState),
    withMethods((store, shotVelocitiesService = inject(ShotVelocitiesService)) => ({
      /** Actualiza los campos del widget Introducción datos velocidades */
      updateVelocityIntroduction(updates: Partial<VelocityIntroductionState>): void {
        patchState(store, (state) => ({
          velocityIntroduction: { ...state.velocityIntroduction, ...updates },
        }));
      },

      /** Devuelve null si todavía no se ha consultado este disparo. */
      getVelocityIntroductionConfigurations(serie: string, disparo: string): ShotVelocityItem[] | null {
        const configurations = store.velocityIntroductionConfigurationsByShot();
        const key = shotKey(serie, disparo);
        return Object.hasOwn(configurations, key) ? (configurations[key] ?? []) : null;
      },

      /** Hidrata GET una sola vez; nunca pisa borradores ya existentes en memoria. */
      cacheVelocityIntroductionConfigurations(serie: string, disparo: string, items: ShotVelocityItem[]): void {
        const key = shotKey(serie, disparo);
        patchState(store, (state) => {
          const hasDraft = Object.hasOwn(state.velocityIntroductionConfigurationsByShot, key);
          const hasBaseline = Object.hasOwn(state.velocityIntroductionBaselineByShot, key);
          return {
            ...(hasDraft
              ? {}
              : {
                  velocityIntroductionConfigurationsByShot: {
                    ...state.velocityIntroductionConfigurationsByShot,
                    [key]: structuredClone(items),
                  },
                }),
            ...(hasBaseline
              ? {}
              : {
                  velocityIntroductionBaselineByShot: {
                    ...state.velocityIntroductionBaselineByShot,
                    [key]: structuredClone(items),
                  },
                }),
          };
        });
      },

      /** Sustituye colección tras guardar o descartar cambios. */
      setVelocityIntroductionConfigurations(serie: string, disparo: string, items: ShotVelocityItem[]): void {
        const key = shotKey(serie, disparo);
        patchState(store, (state) => ({
          velocityIntroductionConfigurationsByShot: {
            ...state.velocityIntroductionConfigurationsByShot,
            [key]: structuredClone(items),
          },
        }));
      },

      /** Marca respuesta confirmada por PUT como nueva baseline y borrador. */
      setVelocityIntroductionSavedConfigurations(serie: string, disparo: string, items: ShotVelocityItem[]): void {
        const key = shotKey(serie, disparo);
        patchState(store, (state) => ({
          velocityIntroductionConfigurationsByShot: {
            ...state.velocityIntroductionConfigurationsByShot,
            [key]: structuredClone(items),
          },
          velocityIntroductionBaselineByShot: {
            ...state.velocityIntroductionBaselineByShot,
            [key]: structuredClone(items),
          },
        }));
      },

      /** Define baseline sin marcar una lectura fallida como cargada. */
      setVelocityIntroductionBaseline(serie: string, disparo: string, items: ShotVelocityItem[]): void {
        const key = shotKey(serie, disparo);
        patchState(store, (state) => ({
          velocityIntroductionBaselineByShot: {
            ...state.velocityIntroductionBaselineByShot,
            [key]: structuredClone(items),
          },
        }));
      },

      /** Actualiza solo la pareja radar-antena editada y conserva las demás. */
      upsertVelocityIntroductionConfiguration(serie: string, disparo: string, item: ShotVelocityItem): void {
        const key = shotKey(serie, disparo);
        patchState(store, (state) => {
          const current = state.velocityIntroductionConfigurationsByShot[key] ?? [];
          const index = current.findIndex((configuration) => sameEquipment(configuration, item));
          const next = [...current];
          if (index === -1) next.push(structuredClone(item));
          else next[index] = structuredClone(item);
          return {
            velocityIntroductionConfigurationsByShot: {
              ...state.velocityIntroductionConfigurationsByShot,
              [key]: next,
            },
          };
        });
      },

      /** Guarda los datos de velocidad del disparo en el backend */
      saveVelocityIntroduction(fireTrialId: string): void {
        const vel = store.velocityIntroduction();
        if (!vel.serie || !vel.disparo) {
          return;
        }

        const configurations = store.velocityIntroductionConfigurationsByShot();
        const key = shotKey(vel.serie, vel.disparo);
        const cached = Object.hasOwn(configurations, key) ? (configurations[key] ?? []) : null;
        shotVelocitiesService.setShotVelocity(
          fireTrialId,
          vel.serie,
          vel.disparo,
          cached ?? [
            {
              radarDopplerId: vel.radarDoppler ? Number(vel.radarDoppler) || null : null,
              antennaId: vel.antena ? Number(vel.antena) || null : null,
              initialVelocity: vel.velocidad,
              initialVelocityUnit: vel.velocidadUnit || SpeedUnitEnum.M_S,
              softwareUncertainty: vel.incertidumbreSoftware,
              softwareUncertaintyUnit: vel.incertidumbreSoftwareUnit || SpeedUnitEnum.M_S,
              velocityLoss: vel.perdida,
              velocityLossUnit: vel.perdidaUnit || SpeedUnitEnum.M_S,
              cadence: vel.cadencia,
              cadenceUnit: vel.cadenciaUnit || CadenceUnitEnum.SPM,
              observations: vel.observaciones,
            },
          ],
        );
      },
    })),
  );
}
