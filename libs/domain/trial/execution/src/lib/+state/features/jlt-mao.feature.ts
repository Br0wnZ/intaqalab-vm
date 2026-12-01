import { computed, inject } from '@angular/core';
import { patchState, signalStoreFeature, withComputed, withMethods, withState } from '@ngrx/signals';

import { ShotJltMaoService } from '../../data-access';
import { omitReadOnlyJltMaoFields } from '../../data-access/execution/shot/shot-jlt-mao.mapper';
import type { ShotJltMaoRequest, ShotJltMaoResponse } from '../../execution/models/shot-jlt-mao.models';
import type { CalibryPiquetaOption, JltMaoState } from '../execution-state.models';

interface JltMaoSlice {
  jltMao: JltMaoState;
}

const initialState: JltMaoSlice = {
  jltMao: {
    remote: null,
    serie: null,
    disparo: null,
    estadoDisparo: 'EN_CURSO',
    ttn: null,
    olt: null,
    piqueta: null,
    velocidadInicialTeorica: null,
    distanciaPrevistaPique: null,
    derivaTabular: null,
    tiempoVueloTeorico: null,
    diferenciaAngular: null,
    anguloTiro: null,
    graduacionEspoleta: null,
    alturaFuncionamiento: null,
    distanciaFuncionamiento: null,
    piquetaOptions: [],
    serieOptions: [],
    disparoOptions: [],
  },
};

export function withJltMao() {
  return signalStoreFeature(
    withState(initialState),
    withComputed((store, shotJltMaoService = inject(ShotJltMaoService)) => ({
      isLoadingJltMao: computed(() => shotJltMaoService.shotJltMaoResource.isLoading()),
      isSavingJltMao: computed(() => shotJltMaoService.isSaving()),
      /* Legacy Planning projection retained for reference. W15 GET now owns values and read-only flags.
        jltMaoPlannedOlt: computed((): number | null => {
          const s = store.jltMao();
          if (!s.serie || !s.disparo) {
            return null;
          }
          const conditions = conditionsService.conditionsResource.value();
          if (!conditions?.series) {
            return null;
          }
          const targetSeries = conditions.series.find((serie) => serie.seriesId === s.serie);
          const targetShot = targetSeries?.shots?.find((shot) => shot.shotId === s.disparo);
          if (targetShot?.orientation === undefined || targetShot.orientation === null) {
            return null;
          }
          const unit = conditions.units?.orientation ?? AngleUnitEnum.MILS;
          if (unit === AngleUnitEnum.DEGREES) {
            return targetShot.orientation * (6400 / 360);
          }
          return targetShot.orientation;
        }),
        */
      jltMaoPlannedOlt: computed(() => {
        const data = store.jltMao().remote?.jltMaoData;
        return data?.lineOfFireOrientationReadOnly ? (data.lineOfFireOrientation ?? null) : null;
      }),
      derivaPunteriaCalculada: computed(() => {
        return store.jltMao().remote?.calibryResult?.actualLineOfFireOrientation ?? store.jltMao().olt;
      }),
    })),
    withMethods((store) => ({
      applyShotJltMaoResponse(response: ShotJltMaoResponse): void {
        const data = response.jltMaoData;
        patchState(store, (state) => ({
          jltMao: {
            ...state.jltMao,
            remote: response,
            ttn: data?.numericFiringTable ?? null,
            olt: data?.lineOfFireOrientation ?? null,
            piqueta: data?.picketId === null || data?.picketId === undefined ? null : String(data.picketId),
            velocidadInicialTeorica: data?.theoreticalInitialVelocity ?? null,
            distanciaPrevistaPique: data?.plannedImpactDistance ?? null,
            derivaTabular: data?.tabularDrift ?? null,
            tiempoVueloTeorico: data?.theoreticalFlightTime ?? null,
            diferenciaAngular: data?.angularDifference ?? null,
            anguloTiro: data?.shootingAngle ?? null,
            graduacionEspoleta: data?.fuseGraduation ?? null,
            alturaFuncionamiento: data?.functioningHeight ?? null,
            distanciaFuncionamiento: data?.functioningDistance ?? null,
          },
        }));
      },
    })),
    withMethods((store, shotJltMaoService = inject(ShotJltMaoService)) => ({
      async loadShotJltMao(fireTrialId: string, seriesId: string, shotId: string): Promise<void> {
        try {
          const response = await shotJltMaoService.fetchShotJltMao(fireTrialId, seriesId, shotId);
          store.applyShotJltMaoResponse(response);
        } catch (e) {
          console.error('Error loading JltMao', e);
        }
      },
      async saveShotJltMao(
        fireTrialId: string,
        seriesId: string,
        shotId: string,
        requestBody: ShotJltMaoRequest,
      ): Promise<void> {
        const response = await shotJltMaoService.updateShotJltMao(
          fireTrialId,
          seriesId,
          shotId,
          omitReadOnlyJltMaoFields(requestBody, [store.jltMao().remote?.jltMaoData]),
        );
        store.applyShotJltMaoResponse(response);
      },
      /** Actualiza los campos del widget JLT MAO */
      updateJltMao(updates: Partial<JltMaoState>): void {
        patchState(store, (state) => ({
          jltMao: { ...state.jltMao, ...updates },
        }));
      },

      /** Reemplaza la lista de piquetas (cuando se integre con la API de Calibry) */
      setJltMaoPiquetaOptions(options: CalibryPiquetaOption[]): void {
        patchState(store, (state) => ({
          jltMao: { ...state.jltMao, piquetaOptions: options },
        }));
      },
    })),
  );
}
