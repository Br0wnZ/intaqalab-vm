import { patchState, signalStoreFeature, withMethods, withState } from '@ngrx/signals';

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
    crusher: null,
    micrometroPalpador: null,
    h1: null,
    h1Unit: 'μm',
    h2: null,
    h2Unit: 'μm',
    h3: null,
    h3Unit: 'μm',
    h4: null,
    h4Unit: 'μm',
    h5: null,
    h5Unit: 'μm',
    presion: null,
    presionUnit: 'MPa',
    observaciones: null,
    serieOptions: [],
    disparoOptions: [],
    manometroOptions: [
      { value: 'manometro-PN6-SN001', label: 'Manómetro PN6 / SN001' },
      { value: 'manometro-PN10-SN002', label: 'Manómetro PN10 / SN002' },
    ],
    crusherOptions: [
      { value: 'crusher-cobre-SN101', label: 'Crusher Cobre / SN101' },
      { value: 'crusher-plomo-SN102', label: 'Crusher Plomo / SN102' },
    ],
    micrometroPalpadorOptions: [
      { value: 'micrometro-SN201', label: 'Micrómetro palpador / SN201' },
      { value: 'micrometro-SN202', label: 'Micrómetro palpador / SN202' },
    ],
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
              currentEntry.pressureGaugeId === entry.pressureGaugeId &&
              currentEntry.crusherId === entry.crusherId &&
              currentEntry.probeId === entry.probeId,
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
