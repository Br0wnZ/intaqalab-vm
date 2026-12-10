import { patchState, signalStoreFeature, withMethods, withState } from '@ngrx/signals';

import type { ShotVideoData } from '../../execution/models/shot-video-data.models';
import type { CalibryCameraOption, CalibryEquipmentOption } from '../execution-state.models';

export interface VideoEquipmentDraft {
  tipoVideo: 'AV' | 'C';
  equipment: string;
  camera: string | null;
  grabador: string | null;
  canal: string | null;
  magnitud: string | null;
  resultadoObservado: string;
  observaciones: string;
  measurements: ShotVideoData['measurements'];
}

export interface VideoDataIntroductionState {
  /** Serie de disparo seleccionada */
  serie: string | null;
  /** Disparo seleccionado */
  disparo: string | null;
  /** Tipo de vídeo: AV (alta velocidad) o C (convencional) */
  tipoVideo: 'AV' | 'C' | null;
  /** Cámara seleccionada (id de Calibry) */
  camera: string | null;
  /** Grabador seleccionado (id de Calibry) */
  grabador: string | null;
  /** Canal seleccionado (01-32) */
  canal: string | null;
  /** Magnitud seleccionada (id de la magnitud planificada) */
  magnitud: string | null;
  /** Resultado observado (texto libre) */
  resultadoObservado: string | null;
  /** Observaciones (texto libre) */
  observaciones: string | null;
  /** Estado del disparo seleccionado (read-only, procedente del widget JLT MAO o similar) */
  estadoDisparo: 'EN_CURSO' | 'PENDIENTE' | 'EJECUTADA' | null;
  /** Lista de series disponibles */
  serieOptions: { value: string; label: string }[];
  /** Lista de disparos disponibles */
  disparoOptions: { value: string; label: string }[];
  /** Lista de tipos de vídeo */
  tipoVideoOptions: { value: string; label: string }[];
  /** Lista de cámaras disponibles en Calibry (filtradas por familia de video) */
  cameraOptions: CalibryCameraOption[];
  /** Lista de grabadores disponibles en Calibry (filtrados por familia de sistemas de video) */
  grabadorOptions: CalibryEquipmentOption[];
  /** Lista de canales (01-32) */
  canalOptions: { value: string; label: string }[];
  /** Lista de magnitudes disponibles (procedentes de planificación) */
  magnitudOptions: { value: string; label: string }[];
}

interface VideoDataIntroductionSlice {
  videoDataIntroduction: VideoDataIntroductionState;
  videoEquipmentDrafts: Record<string, { draft: VideoEquipmentDraft; baseline: VideoEquipmentDraft | null }>;
}

const initialState: VideoDataIntroductionSlice = {
  videoEquipmentDrafts: {},
  videoDataIntroduction: {
    serie: null,
    disparo: null,
    tipoVideo: null,
    camera: null,
    grabador: null,
    canal: null,
    magnitud: null,
    resultadoObservado: null,
    observaciones: null,
    estadoDisparo: null,
    serieOptions: [],
    disparoOptions: [],
    tipoVideoOptions: [
      { value: 'AV', label: 'Video AV (alta velocidad)' },
      { value: 'C', label: 'Video C (convencional)' },
    ],
    cameraOptions: [],
    grabadorOptions: [],
    canalOptions: [],
    magnitudOptions: [],
  },
};

export function withVideoDataIntroduction() {
  return signalStoreFeature(
    withState(initialState),
    withMethods((store) => ({
      updateVideoDataIntroduction(updates: Partial<VideoDataIntroductionState>) {
        patchState(store, (state) => ({
          ...state,
          videoDataIntroduction: {
            ...state.videoDataIntroduction,
            ...updates,
          },
        }));
      },
      resetVideoDataIntroduction() {
        patchState(store, initialState);
      },
      cacheVideoEquipmentDraft(key: string, remote: VideoEquipmentDraft): void {
        patchState(store, (state) => {
          const current = state.videoEquipmentDrafts[key];
          if (current?.baseline !== null && current?.baseline !== undefined) return {};
          return {
            videoEquipmentDrafts: {
              ...state.videoEquipmentDrafts,
              [key]: { draft: current?.draft ?? structuredClone(remote), baseline: structuredClone(remote) },
            },
          };
        });
      },
      updateVideoEquipmentDraft(key: string, draft: VideoEquipmentDraft): void {
        patchState(store, (state) => ({
          videoEquipmentDrafts: {
            ...state.videoEquipmentDrafts,
            [key]: {
              draft: structuredClone(draft),
              baseline: state.videoEquipmentDrafts[key]?.baseline ?? null,
            },
          },
        }));
      },
      saveVideoEquipmentDraft(key: string, saved: VideoEquipmentDraft): void {
        patchState(store, (state) => ({
          videoEquipmentDrafts: {
            ...state.videoEquipmentDrafts,
            [key]: { draft: structuredClone(saved), baseline: structuredClone(saved) },
          },
        }));
      },
    })),
  );
}
