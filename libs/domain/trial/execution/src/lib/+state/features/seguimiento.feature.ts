import { HttpErrorResponse } from '@angular/common/http';
import { computed, inject } from '@angular/core';
import { patchState, signalStoreFeature, withComputed, withMethods, withState } from '@ngrx/signals';

import { CalibryCalculationService } from '../../data-access/execution/analytics/calibry-calculation.service';
import { ExecutionStateService } from '../../data-access/execution/state/execution-state.service';
import type {
  CalibryCalculationRequestState,
  CalibryProcedure,
  CalibryProcedureCalculation,
  ShotMeasurementsResponse,
} from '../../execution/models';
import type { SeguimientoState, SeguimientoTab } from '../execution-state.models';

interface SeguimientoSlice {
  seguimiento: SeguimientoState;
  calibryRequests: Record<CalibryProcedure, CalibryCalculationRequestState>;
  maoCalibryRevision: number;
}

const initialState: SeguimientoSlice = {
  calibryRequests: {
    CET_SEG_VEL: { fireTrialId: null, isRecalculating: false, calculation: null, error: null },
    CET_MAO: { fireTrialId: null, isRecalculating: false, calculation: null, error: null },
    CET_PRES_MAN: { fireTrialId: null, isRecalculating: false, calculation: null, error: null },
    CET_ACON_MUNI: { fireTrialId: null, isRecalculating: false, calculation: null, error: null },
  },
  maoCalibryRevision: 0,
  seguimiento: {
    activeTab: 'p-manom' as SeguimientoTab,
    presionVelocidadUnit: 'MPa',
    pesosUnit: 'g',
    activeTabs: ['velocidades', 'p-manom', 'p-pz-cie', 'p-pz-int', 'p-pz-cul', 'p-otro', 'p-ipg'] as SeguimientoTab[],
    numWeightScales: 2,
    numRadars: 2,
    numManometers: 3,
    numPiezoSensors: 1,
    series: [
      {
        serieId: 'funcionamiento-1',
        serieLabel: 'Serie 1',
        rows: [
          {
            disparo: 1,
            wcValues: [120, 16130],
            wpValues: [261.48, null],
            v0Values: [261.48, 261.48],
            v0c: 261.48,
            pManomValues: [261.48, 261.48, 261.48],
            pManomMean: 261.48,
            pMaxCierre: [261.48],
            pMaxIntermedio: [261.48],
            pMaxCulote: [261.48],
            pMaxOther: [261.48],
          },
          {
            disparo: 2,
            wcValues: [120, null],
            wpValues: [261.48, null],
            v0Values: [261.48, 261.48],
            v0c: 261.48,
            pManomValues: [261.48, 261.48, 261.48],
            pManomMean: 261.48,
            pMaxCierre: [261.48],
            pMaxIntermedio: [261.48],
            pMaxCulote: [261.48],
            pMaxOther: [261.48],
          },
          {
            disparo: 3,
            wcValues: [125, 16130],
            wpValues: [261.48, null],
            v0Values: [261.48, 261.48],
            v0c: 261.48,
            pManomValues: [261.48, 261.48, 261.48],
            pManomMean: 261.48,
            pMaxCierre: [261.48],
            pMaxIntermedio: [261.48],
            pMaxCulote: [261.48],
            pMaxOther: [261.48],
          },
          {
            disparo: 4,
            wcValues: [125, 16130],
            wpValues: [261.48, null],
            v0Values: [261.48, 261.48],
            v0c: 261.48,
            pManomValues: [261.48, 261.48, 261.48],
            pManomMean: 261.48,
            pMaxCierre: [261.48],
            pMaxIntermedio: [261.48],
            pMaxCulote: [261.48],
            pMaxOther: [261.48],
          },
        ],
      },
      {
        serieId: 'funcionamiento-2',
        serieLabel: 'Serie 2',
        rows: [
          {
            disparo: 1,
            wcValues: [122, 16200],
            wpValues: [263.1, null],
            v0Values: [263.1, 262.9],
            v0c: 263.0,
            pManomValues: [268.5, 267.8, 269.1],
            pManomMean: 268.47,
            pMaxCierre: [268.5],
            pMaxIntermedio: [267.8],
            pMaxCulote: [269.1],
            pMaxOther: [268.5],
          },
          {
            disparo: 2,
            wcValues: [122, 16200],
            wpValues: [263.1, null],
            v0Values: [262.8, 263.2],
            v0c: 263.0,
            pManomValues: [268.1, 267.5, 268.9],
            pManomMean: 268.17,
            pMaxCierre: [268.1],
            pMaxIntermedio: [267.5],
            pMaxCulote: [268.9],
            pMaxOther: [268.1],
          },
        ],
      },
    ],
  },
};

export function withSeguimiento() {
  return signalStoreFeature(
    withState(initialState),
    withComputed((store, service = inject(ExecutionStateService)) => ({
      isRecalculatingCalibry: computed(() => store.calibryRequests().CET_SEG_VEL.isRecalculating),
      calibryCalculationError: computed(() => store.calibryRequests().CET_SEG_VEL.error),
      shotMeasurements: computed((): ShotMeasurementsResponse | null => {
        const resource = service.shotMeasurementsResource;
        return resource.hasValue() ? resource.value() : null;
      }),
      shotMeasurementsLoading: computed(() => {
        const resource = service.shotMeasurementsResource;
        return resource.isLoading() && !resource.hasValue();
      }),
      shotMeasurementsRefreshing: computed(() => service.shotMeasurementsResource.isLoading()),
      shotMeasurementsError: computed(() => {
        const resource = service.shotMeasurementsResource;
        return resource.status() === 'error' && !resource.hasValue();
      }),
    })),
    withMethods(
      (
        store,
        executionStateService = inject(ExecutionStateService),
        calibryCalculationService = inject(CalibryCalculationService),
      ) => ({
        /** Actualiza los campos del widget Seguimiento */
        updateSeguimiento(updates: Partial<SeguimientoState>): void {
          patchState(store, (state) => ({
            seguimiento: { ...state.seguimiento, ...updates },
          }));
        },
        loadShotMeasurements(fireTrialId: string): void {
          executionStateService.getShotMeasurements(fireTrialId);
        },
        reloadShotMeasurements(): void {
          executionStateService.reloadShotMeasurements();
        },
        async recalculateCalibryCalculation(
          fireTrialId: string,
          procedure: CalibryProcedure,
        ): Promise<CalibryProcedureCalculation | null> {
          const current = store.calibryRequests()[procedure];
          if (current.isRecalculating && current.fireTrialId === fireTrialId) return null;
          const request: CalibryCalculationRequestState = {
            fireTrialId,
            isRecalculating: true,
            calculation: null,
            error: null,
          };
          patchState(store, (state) => ({
            calibryRequests: { ...state.calibryRequests, [procedure]: request },
          }));
          try {
            const calculation = await calibryCalculationService.recalculateCalibryCalculation(fireTrialId, procedure);
            if (store.calibryRequests()[procedure] !== request) return null;
            patchState(store, (state) => ({
              calibryRequests: {
                ...state.calibryRequests,
                [procedure]: {
                  ...request,
                  isRecalculating: false,
                  calculation,
                  error:
                    calculation.status === 'ERROR'
                      ? (calculation.error?.message ?? 'Calibry calculation failed')
                      : null,
                },
              },
              maoCalibryRevision:
                procedure === 'CET_MAO' && calculation.status === 'UP_TO_DATE'
                  ? state.maoCalibryRevision + 1
                  : state.maoCalibryRevision,
            }));
            if (procedure === 'CET_SEG_VEL') executionStateService.reloadShotMeasurements();
            return calculation;
          } catch (error) {
            if (store.calibryRequests()[procedure] !== request) return null;
            patchState(store, (state) => ({
              calibryRequests: {
                ...state.calibryRequests,
                [procedure]: {
                  ...request,
                  isRecalculating: false,
                  error:
                    error instanceof HttpErrorResponse || error instanceof Error
                      ? error.message
                      : 'Calibry calculation failed',
                },
              },
            }));
            return null;
          }
        },
      }),
    ),
  );
}
