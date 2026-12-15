import { patchState, signalStoreFeature, withMethods, withState } from '@ngrx/signals';
import { DistanceUnitEnum, PressureUnitEnum } from '@intaqalab/models';

import type { ManometerIntroductionState } from '../execution-state.models';

interface ManometerIntroductionSlice {
  manometerIntroduction: ManometerIntroductionState;
  manometerPressureDrafts: Record<string, ManometerIntroductionState['manometerPressures']>;
}

const initialState: ManometerIntroductionSlice = {
  manometerPressureDrafts: {},
  manometerIntroduction: {
    serie: null,
    disparo: null,
    estadoDisparo: 'EN_CURSO',
    manometerPressures: [],
    manometro: null,
    curveId: null,
    crusher: null,
    micrometroPalpador: null,
    h1: null,
    h1Unit: DistanceUnitEnum.UM,
    h2: null,
    h2Unit: DistanceUnitEnum.UM,
    h3: null,
    h3Unit: DistanceUnitEnum.UM,
    h4: null,
    h4Unit: DistanceUnitEnum.UM,
    h5: null,
    h5Unit: DistanceUnitEnum.UM,
    presion: null,
    presionUnit: PressureUnitEnum.BAR,
    averageHeight: null,
    averageHeightUnit: DistanceUnitEnum.MM,
    calibryCalculation: null,
    observaciones: null,
    serieOptions: [],
    disparoOptions: [],
    manometroOptions: [],
    crusherOptions: [],
    micrometroPalpadorOptions: [],
  },
};

export function withManometerIntroduction() {
  return signalStoreFeature(
    withState(initialState),
    withMethods((store) => ({
      /** Actualiza selector de serie/disparo del widget Introducción datos presión manómetros */
      updateManometerIntroductionSelector(
        updates: Partial<Pick<ManometerIntroductionState, 'serie' | 'disparo'>>,
      ): void {
        patchState(store, (state) => ({
          manometerIntroduction: { ...state.manometerIntroduction, ...updates },
        }));
      },

      /** Actualiza los campos del widget Introducción datos presión manómetros */
      updateManometerIntroduction(updates: Partial<ManometerIntroductionState>): void {
        patchState(store, (state) => ({
          manometerIntroduction: { ...state.manometerIntroduction, ...updates },
        }));
      },

      setManometerPressures(manometerPressures: ManometerIntroductionState['manometerPressures']): void {
        patchState(store, (state) => ({
          manometerIntroduction: { ...state.manometerIntroduction, manometerPressures },
        }));
      },

      cacheManometerPressureDraft(key: string, entries: ManometerIntroductionState['manometerPressures']): void {
        patchState(store, (state) => ({
          manometerPressureDrafts: {
            ...state.manometerPressureDrafts,
            [key]: structuredClone(entries),
          },
        }));
      },

      upsertManometerPressure(entry: ManometerIntroductionState['manometerPressures'][number]): void {
        patchState(store, (state) => {
          const currentEntries = state.manometerIntroduction.manometerPressures;
          const entryIndex = currentEntries.findIndex(
            (currentEntry) =>
              (entry.pressureGaugeId !== null && entry.pressureGaugeId !== undefined
                ? currentEntry.pressureGaugeId === entry.pressureGaugeId
                : (currentEntry.pressureGaugeId === null || currentEntry.pressureGaugeId === undefined) &&
                  currentEntry.curveId === entry.curveId &&
                  currentEntry.crusherId === entry.crusherId &&
                  currentEntry.probeId === entry.probeId),
          );
          const nextEntries = [...currentEntries];

          if (entryIndex === -1) {
            nextEntries.push(entry);
          } else {
            nextEntries[entryIndex] = entry;
          }

          return {
            manometerIntroduction: { ...state.manometerIntroduction, manometerPressures: nextEntries },
          };
        });
      },
    })),
  );
}
