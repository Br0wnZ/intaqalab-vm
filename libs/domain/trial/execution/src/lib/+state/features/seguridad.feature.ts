import { patchState, signalStoreFeature, withMethods, withState } from '@ngrx/signals';

import type { SeguridadShotDraft, SeguridadState } from '../execution-state.models';

interface SeguridadSlice {
  seguridad: SeguridadState;
  seguridadShotDrafts: Record<string, SeguridadShotDraft>;
}

const initialState: SeguridadSlice = {
  seguridadShotDrafts: {},
  seguridad: {
    serie: 'funcionamiento-1',
    disparo: 'disparo-3',
    estadoDisparo: 'EN_CURSO',
    serieOptions: [
      { value: 'funcionamiento-1', label: 'Funcionamiento I' },
      { value: 'funcionamiento-2', label: 'Funcionamiento II' },
    ],
    disparoOptions: [
      { value: 'disparo-1', label: 'Disparo 1' },
      { value: 'disparo-2', label: 'Disparo 2' },
      { value: 'disparo-3', label: 'Disparo 3' },
    ],
    camaraOptions: [
      { value: 'camara-001', label: 'Cámara 001' },
      { value: 'camara-002', label: 'Cámara 002' },
      { value: 'camara-003', label: 'Cámara 003' },
    ],
    grabadorOptions: [
      { value: 'grabador-001', label: 'Grabador 001' },
      { value: 'grabador-002', label: 'Grabador 002' },
    ],
    canalOptions: [
      { value: 'canal-1', label: 'Canal 1' },
      { value: 'canal-2', label: 'Canal 2' },
      { value: 'canal-3', label: 'Canal 3' },
      { value: 'canal-4', label: 'Canal 4' },
    ],
    prueba: { camara: null, grabador: null, canal: null, texto: null },
    blanco: { camara: null, grabador: null, canal: null, texto: null },
    boca: { camara: null, grabador: null, canal: null, texto: null },
    cierre: { camara: null, grabador: null, canal: null, texto: null },
    pique: { camara: null, grabador: null, canal: null, texto: null },
  },
};

export function withSeguridad() {
  return signalStoreFeature(
    withState(initialState),
    withMethods((store) => ({
      /** Inicializa draft y baseline del disparo sin sobrescribir datos ya editados. */
      initializeSeguridadShotDraft(key: string, initial: SeguridadState): void {
        patchState(store, (state) => {
          if (state.seguridadShotDrafts[key]) return {};
          const snapshot = structuredClone(initial);
          return {
            seguridadShotDrafts: {
              ...state.seguridadShotDrafts,
              [key]: { draft: snapshot, baseline: structuredClone(snapshot) },
            },
          };
        });
      },

      /** Conserva edición local; mantiene baseline hasta guardar explícitamente. */
      updateSeguridadShotDraft(key: string, draft: SeguridadState): void {
        patchState(store, (state) => {
          const existing = state.seguridadShotDrafts[key];
          const clonedDraft = structuredClone(draft);
          return {
            seguridadShotDrafts: {
              ...state.seguridadShotDrafts,
              [key]: {
                draft: clonedDraft,
                baseline: existing ? existing.baseline : structuredClone(clonedDraft),
              },
            },
          };
        });
      },

      /** Confirma draft actual como baseline tras guardar. */
      saveSeguridadShotDraft(key: string, stateForShot: SeguridadState): void {
        patchState(store, (state) => {
          const snapshot = structuredClone(stateForShot);
          return {
            seguridadShotDrafts: {
              ...state.seguridadShotDrafts,
              [key]: { draft: snapshot, baseline: structuredClone(snapshot) },
            },
          };
        });
      },

      /** Actualiza el estado del widget Seguridad */
      updateSeguridad(updates: Partial<SeguridadState>): void {
        patchState(store, (state) => ({
          seguridad: { ...state.seguridad, ...updates },
        }));
      },
    })),
  );
}
