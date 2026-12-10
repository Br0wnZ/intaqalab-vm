import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTestingEnvironment } from '@intaqalab/config';
import { type TrialCreateModifyForm, TrialStatus } from '@intaqalab/models';
import { patchState } from '@ngrx/signals';
import { unprotected } from '@ngrx/signals/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { render, screen } from '@testing-library/angular';
import { describe, expect, it, vi } from 'vitest';

import { ExecutionStore } from '../../../+state/execution.store';
import { EquipmentSelectionService, ShotVideoService } from '../../../data-access';
import {
  EquipmentMeasurementGroupEnum,
  EquipmentTypeEnum,
  type TrialPlanningMeasuresResponse,
} from '../../models/equipment.models';
import { WidgetStateService } from '../../services/widget-state.service';
import { injectInitialVideoEquipments } from './inject-initial-video-equipments';
import { VideoDataIntroduction } from './video-data-introduction';

const mockWidgetStateService = {
  updateWidgetFormState: vi.fn(),
  addWidget: vi.fn(),
  placedWidgets: () => [],
  saveSuccessCount: signal(0),
};

const inProgressTrialForm: TrialCreateModifyForm = {
  code: 'TRIAL-1',
  hasAssociatedTrial: false,
  hasLinkedTrial: false,
  associatedTrial: '',
  associatedTrialView: '',
  linkedTrial: '',
  linkedTrialView: '',
  description: '',
  type: '',
  client: '',
  clientReference: '',
  requestedDate: '',
  observations: '',
  status: TrialStatus.IN_PROGRESS,
};

describe('VideoDataIntroduction', () => {
  const renderWidget = async (widgetId = 'test-video-data-introduction-widget') => {
    const view = await render(VideoDataIntroduction, {
      inputs: { widgetId },
      providers: [
        provideTestingEnvironment(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: WidgetStateService, useValue: mockWidgetStateService },
        ExecutionStore,
        provideTranslateService(),
      ],
    });
    patchState(unprotected(TestBed.inject(ExecutionStore)), { fireTrial: inProgressTrialForm });
    return view;
  };

  it('should create', async () => {
    const { fixture } = await renderWidget();
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('formState reports the correct widgetId', async () => {
    const { fixture } = await renderWidget();
    expect(fixture.componentInstance.formState().widgetId).toBe('test-video-data-introduction-widget');
  });

  it('formState starts clean (not dirty)', async () => {
    const { fixture } = await renderWidget();
    expect(fixture.componentInstance.formState().dirty).toBe(false);
    expect(fixture.componentInstance.formState().widgetId).toBe('test-video-data-introduction-widget');
  });

  it('keeps unsaved AV measurements isolated per camera and sends selected draft', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const videoService = TestBed.inject(ShotVideoService);
    const response = {
      highSpeedVideoData: {
        cameraId: 21051,
        recorderId: 21073,
        channel: 1,
        measurements: [{ measureId: 'measure-1', observedResult: 'original' }],
      },
      conventionalVideoData: null,
      observations: 'Common observation',
    };
    vi.spyOn(videoService, 'fetchShotVideoData').mockResolvedValue(response);
    const updateSpy = vi.spyOn(videoService, 'updateShotVideoData').mockResolvedValue(response);

    store.setFireTrialId('trial-123');
    store.setOptimisticActiveShot('series-1', 'shot-1');
    await vi.waitFor(() => expect(fixture.componentInstance['selectorModel']().resultadoObservado).toBe('original'));
    expect(Object.values(store.videoEquipmentDrafts()).map((entry) => entry.draft.equipment)).toContain(
      '21051|21073|01',
    );
    expect(
      store.videoEquipmentDrafts()[JSON.stringify(['series-1', 'shot-1', 'AV', '21051|21073|01'])]?.draft
        .resultadoObservado,
    ).toBe('original');

    fixture.componentInstance.onEquipmentSelected('21052|21073|02');
    expect(fixture.componentInstance['selectorModel']().resultadoObservado).toBe('');
    fixture.componentInstance.onMagnitudSelected('measure-1');
    fixture.componentInstance.updateResultadoObservado('other camera result');

    fixture.componentInstance.onEquipmentSelected('21051|21073|01');
    expect(
      store.videoEquipmentDrafts()[JSON.stringify(['series-1', 'shot-1', 'AV', '21051|21073|01'])]?.draft
        .resultadoObservado,
    ).toBe('original');
    expect(fixture.componentInstance['selectorModel']().resultadoObservado).toBe('original');
    fixture.componentInstance.onEquipmentSelected('21052|21073|02');
    expect(fixture.componentInstance['selectorModel']().resultadoObservado).toBe('other camera result');

    await fixture.componentInstance.saveForm();
    expect(updateSpy).toHaveBeenCalledWith(
      'trial-123',
      'series-1',
      'shot-1',
      expect.objectContaining({
        highSpeedVideoData: expect.objectContaining({
          cameraId: 21052,
          channel: 2,
          measurements: [{ measureId: 'measure-1', observedResult: 'other camera result' }],
        }),
      }),
    );
  });

  it('saveForm persists selection to the store', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    await fixture.componentInstance.saveForm();
    expect(store.videoDataIntroduction()).toBeDefined();
  });

  it('resetForm restores values from the store', async () => {
    const { fixture } = await renderWidget();
    fixture.componentInstance.resetForm();
    const stored = TestBed.inject(ExecutionStore).videoDataIntroduction();
    expect(fixture.componentInstance['selectorModel']().tipoVideo).toBe(stored.tipoVideo);
  });

  it('uses global shot numbers without a hash in shot options', async () => {
    vi.spyOn(EquipmentSelectionService.prototype, 'loadEquipmentItemsByCategories').mockResolvedValue({});
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const httpMock = TestBed.inject(HttpTestingController);

    store.setFireTrialId('trial-123');
    TestBed.tick();
    const planningSeriesRequest = httpMock.expectOne((request) => request.url.endsWith('/planning/series'));
    planningSeriesRequest.flush([
      {
        id: 'series-1',
        name: 'Serie 1',
        shots: [
          { id: 'shot-1', globalNumber: 12 },
          { id: 'shot-2', globalNumber: 3 },
        ],
      },
    ]);

    await vi.waitFor(() => expect(store.planningSeries()).toHaveLength(1));
    fixture.componentInstance['selectorModel'].update((value) => ({ ...value, serie: 'series-1' }));

    expect(fixture.componentInstance['disparoOptions']()).toEqual([
      { value: 'shot-1', label: 'Disparo 12' },
      { value: 'shot-2', label: 'Disparo 3' },
    ]);
  });

  it('injectInitialVideoEquipments extracts selections from resource for AV and C', () => {
    const mockExecutionService = {
      equipmentSelectorResource: {
        hasValue: () => true,
        value: () => [
          {
            measurementGroup: EquipmentMeasurementGroupEnum.HIGH_SPEED_VIDEO,
            selections: [
              {
                equipmentItemId: 101,
                categoryId: EquipmentTypeEnum.HIGH_SPEED_CAMERA,
              },
            ],
          },
          {
            measurementGroup: EquipmentMeasurementGroupEnum.CONVENTIONAL_VIDEO,
            selections: [
              {
                equipmentItemId: 202,
                categoryId: EquipmentTypeEnum.CONVENTIONAL_CAMERA,
              },
            ],
          },
        ],
      },
    };

    TestBed.configureTestingModule({
      providers: [{ provide: EquipmentSelectionService, useValue: mockExecutionService }],
    });

    const avSelections = TestBed.runInInjectionContext(() => injectInitialVideoEquipments(() => 'AV'));
    expect(avSelections()).toEqual([
      {
        equipmentItemId: 101,
        categoryId: EquipmentTypeEnum.HIGH_SPEED_CAMERA,
      },
    ]);

    const cSelections = TestBed.runInInjectionContext(() => injectInitialVideoEquipments(() => 'C'));
    expect(cSelections()).toEqual([
      {
        equipmentItemId: 202,
        categoryId: EquipmentTypeEnum.CONVENTIONAL_CAMERA,
      },
    ]);
  });

  it('equipmentOptions returns empty array when GET of equipment returns nothing (no hardcoded data)', async () => {
    vi.spyOn(EquipmentSelectionService.prototype, 'loadEquipmentItemsByCategories').mockResolvedValue({});
    const { fixture } = await renderWidget();
    const executionService = TestBed.inject(EquipmentSelectionService);

    Object.defineProperty(executionService, 'equipmentSelectorResource', {
      value: {
        hasValue: () => true,
        value: () => [],
      },
      configurable: true,
    });

    fixture.componentInstance['selectorModel'].update((v) => ({
      ...v,
      serie: 'series-1',
      disparo: 'shot-1',
      tipoVideo: 'AV',
    }));

    expect(fixture.componentInstance['equipmentOptions']()).toEqual([]);
    expect(fixture.componentInstance['canalOptions']()).toEqual([]);
  });

  it('equipmentOptions builds combined options for camera, recorder, and channel based on tag (AV or C)', async () => {
    vi.spyOn(EquipmentSelectionService.prototype, 'loadEquipmentItemsByCategories').mockResolvedValue({
      [EquipmentTypeEnum.HIGH_SPEED_CAMERA]: [{ id: 'cam-av-1', label: 'Photron SA-X2 / CAM-AV-001' }],
      [EquipmentTypeEnum.CONVENTIONAL_CAMERA]: [{ id: 'cam-c-1', label: 'Sony PXW-Z280 / CAM-C-001' }],
      [EquipmentTypeEnum.RECORDER]: [{ id: 'rec-1', label: 'Fastcam R1 / REC-001' }],
      [EquipmentTypeEnum.DATA_ACQUISITION_SYSTEM]: [{ id: 'daq-1', label: 'Yokogawa DL850 / DAQ-001' }],
    });

    const { fixture } = await renderWidget();
    const executionService = TestBed.inject(EquipmentSelectionService);

    Object.defineProperty(executionService, 'equipmentSelectorResource', {
      value: {
        hasValue: () => true,
        value: () => [
          {
            measurementGroup: EquipmentMeasurementGroupEnum.HIGH_SPEED_VIDEO,
            selections: [
              {
                equipmentItemId: 'cam-av-1',
                categoryId: EquipmentTypeEnum.HIGH_SPEED_CAMERA,
                channel: 1,
                seriesIds: ['series-1'],
                shotIds: ['shot-1'],
              },
              {
                equipmentItemId: 'rec-1',
                categoryId: EquipmentTypeEnum.RECORDER,
                channel: 1,
                seriesIds: ['series-1'],
                shotIds: ['shot-1'],
              },
            ],
          },
          {
            measurementGroup: EquipmentMeasurementGroupEnum.CONVENTIONAL_VIDEO,
            selections: [
              {
                equipmentItemId: 'cam-c-1',
                categoryId: EquipmentTypeEnum.CONVENTIONAL_CAMERA,
                channel: 2,
                seriesIds: ['series-1'],
                shotIds: ['shot-1'],
              },
            ],
          },
        ],
      },
      configurable: true,
    });

    fixture.componentInstance['selectorModel'].update((v) => ({
      ...v,
      serie: 'series-1',
      disparo: 'shot-1',
      tipoVideo: 'AV',
    }));

    await vi.waitFor(() => {
      expect(fixture.componentInstance['equipmentOptions']()).toEqual([
        {
          value: 'cam-av-1|rec-1|01',
          label: 'Photron SA-X2 / CAM-AV-001 / Fastcam R1 / REC-001 / Canal 01',
        },
      ]);
    });

    // Switch to conventional video tag (C)
    fixture.componentInstance.updateTipoVideo('C');
    expect(fixture.componentInstance['equipmentOptions']()).toEqual([
      {
        value: 'cam-c-1||02',
        label: 'Sony PXW-Z280 / CAM-C-001 / Canal 02',
      },
    ]);
  });

  it('onEquipmentSelected splits value and updates camera, grabador, and canal in the form', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);

    fixture.componentInstance.onEquipmentSelected('cam-av-1|rec-1|01');

    const model = fixture.componentInstance['selectorModel']();
    expect(model.equipment).toBe('cam-av-1|rec-1|01');
    expect(model.camera).toBe('cam-av-1');
    expect(model.grabador).toBe('rec-1');
    expect(model.canal).toBe('01');

    const stored = store.videoDataIntroduction();
    expect(stored.camera).toBe('cam-av-1');
    expect(stored.grabador).toBe('rec-1');
    expect(stored.canal).toBe('01');
  });

  it('loads initial shot data and preserves the other video block when saving', async () => {
    vi.spyOn(EquipmentSelectionService.prototype, 'loadEquipmentItemsByCategories').mockResolvedValue({});
    const { fixture } = await renderWidget();
    const shotVideoService = TestBed.inject(ShotVideoService);
    const store = TestBed.inject(ExecutionStore);
    const response = {
      highSpeedVideoData: {
        cameraId: 21051,
        recorderId: 21073,
        channel: 1,
        measurements: [
          { measureId: 'measure-1', observedResult: 'AV result' },
          { measureId: 'measure-av-other', observedResult: 'Other AV result' },
        ],
      },
      conventionalVideoData: {
        cameraId: 21052,
        recorderId: 21073,
        channel: 2,
        measurements: [{ measureId: 'measure-2', observedResult: 'C result' }],
      },
      observations: 'Shared observations',
    };
    const fetchSpy = vi.spyOn(shotVideoService, 'fetchShotVideoData').mockResolvedValue(response);
    const updateSpy = vi.spyOn(shotVideoService, 'updateShotVideoData').mockResolvedValue(response);

    store.setFireTrialId('trial-123');
    store.setOptimisticActiveShot('series-1', 'shot-1');

    await vi.waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith('trial-123', 'series-1', 'shot-1');
      expect(fixture.componentInstance['selectorModel']().camera).toBe('21051');
      expect(fixture.componentInstance['selectorModel']().equipment).toBe('21051|21073|01');
    });

    fixture.componentInstance['selectorModel'].update((value) => ({ ...value, camera: '21054' }));
    await fixture.componentInstance.saveForm();

    expect(updateSpy).toHaveBeenCalledWith('trial-123', 'series-1', 'shot-1', {
      highSpeedVideoData: {
        ...response.highSpeedVideoData,
        cameraId: 21054,
      },
      conventionalVideoData: response.conventionalVideoData,
      observations: 'Shared observations',
    });
  });

  it('resolves magnitudOptions from planned measures according to video type and selected series', async () => {
    vi.spyOn(EquipmentSelectionService.prototype, 'loadEquipmentItemsByCategories').mockResolvedValue({});
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const httpMock = TestBed.inject(HttpTestingController);

    const mockPlanningMeasures: TrialPlanningMeasuresResponse = {
      series: [
        {
          seriesId: 'series-1',
          seriesName: 'Serie 1',
          measures: {
            topographyMeasures: [],
            munitionsMeasures: [],
            armamentMeasures: [],
            ballisticsMeasures: [
              {
                id: 'meas-av-1',
                name: 'Vídeo Alta Velocidad en Blanco',
                unit: 'BALLISTICS',
                measurementArea: 'Cámaras de vídeo de alta velocidad y convencionales',
                magnitudeCode: 'BAL_CAMERA_HIGH_VELOCITY_TARJET',
                minLimit: null,
                maxLimit: null,
                deviation: null,
              },
              {
                id: 'meas-c-1',
                name: 'Vídeo Convencional en Boca',
                unit: 'BALLISTICS',
                measurementArea: 'Cámaras de vídeo de alta velocidad y convencionales',
                magnitudeCode: 'BAL_CAMERA_CONV_ENTRANCE',
                minLimit: null,
                maxLimit: null,
                deviation: null,
              },
            ],
          },
        },
      ],
    };

    store.setFireTrialId('trial-123');
    TestBed.tick();

    const allRequests = httpMock.match(() => true);
    for (const req of allRequests) {
      if (req.request.url.includes('/fire-trials/') && req.request.url.includes('/planning/measures')) {
        req.flush(mockPlanningMeasures);
      } else if (!req.request.url.includes('/fire-trials/') && req.request.url.includes('/measures')) {
        req.flush({ page: 1, pageSize: 100, totalElements: 0, items: [] });
      }
    }
    TestBed.tick();

    fixture.componentInstance['selectorModel'].update((m) => ({
      ...m,
      serie: 'series-1',
      tipoVideo: 'AV',
    }));

    await vi.waitFor(() => {
      expect(fixture.componentInstance['magnitudOptions']()).toEqual([
        {
          id: 'meas-av-1',
          value: 'meas-av-1',
          label: 'Vídeo Alta Velocidad en Blanco',
        },
      ]);
    });

    fixture.componentInstance['selectorModel'].update((m) => ({
      ...m,
      tipoVideo: 'C',
    }));

    await vi.waitFor(() => {
      expect(fixture.componentInstance['magnitudOptions']()).toEqual([
        {
          id: 'meas-c-1',
          value: 'meas-c-1',
          label: 'Vídeo Convencional en Boca',
        },
      ]);
    });
  });

  it('switches resultadoObservado between number input with min/max, select, and text depending on magnitude qualificationType', async () => {
    vi.spyOn(EquipmentSelectionService.prototype, 'loadEquipmentItemsByCategories').mockResolvedValue({});
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const httpMock = TestBed.inject(HttpTestingController);

    const mockPlanningMeasures: TrialPlanningMeasuresResponse = {
      series: [
        {
          seriesId: 'series-1',
          seriesName: 'Serie 1',
          measures: {
            topographyMeasures: [],
            munitionsMeasures: [],
            armamentMeasures: [],
            ballisticsMeasures: [
              {
                id: 'meas-quant-1',
                name: 'Vídeo Alta Velocidad en Blanco',
                unit: 'BALLISTICS',
                measurementArea: 'Cámaras',
                magnitudeCode: 'BAL_CAMERA_HIGH_VELOCITY_TARJET',
                minLimit: 10,
                maxLimit: 100,
                deviation: null,
              },
              {
                id: 'meas-qual-1',
                name: 'Vídeo Convencional en Boca',
                unit: 'BALLISTICS',
                measurementArea: 'Cámaras',
                magnitudeCode: 'BAL_CAMERA_CONV_ENTRANCE',
                minLimit: null,
                maxLimit: null,
                deviation: null,
              },
              {
                id: 'meas-qual-empty',
                name: 'Vídeo Convencional en Cierre',
                unit: 'BALLISTICS',
                measurementArea: 'Cámaras',
                magnitudeCode: 'BAL_CAMERA_CONV_SEAL',
                minLimit: null,
                maxLimit: null,
                deviation: null,
              },
            ],
          },
        },
      ],
    };

    const mockCatalog = {
      page: 1,
      pageSize: 100,
      totalElements: 3,
      items: [
        {
          id: 'meas-quant-1',
          magnitudeCode: 'BAL_CAMERA_HIGH_VELOCITY_TARJET',
          magnitudeLabel: 'Vídeo Alta Velocidad en Blanco',
          qualificationType: 'QUANTITATIVE',
          minValue: 0,
          maxValue: 200,
          measureUnit: 'FPS',
          measurements: ['HIGH_SPEED_VIDEO'],
        },
        {
          id: 'meas-qual-1',
          magnitudeCode: 'BAL_CAMERA_CONV_ENTRANCE',
          magnitudeLabel: 'Vídeo Convencional en Boca',
          qualificationType: 'QUALITATIVE',
          measurements: ['CONVENTIONAL_VIDEO'],
          values: [
            { code: 'CORRECT', name: { es: 'Correcto', en: 'Correct' }, active: true },
            { code: 'DEFECTIVE', name: { es: 'Defectuoso', en: 'Defective' }, active: true },
          ],
        },
        {
          id: 'meas-qual-empty',
          magnitudeCode: 'BAL_CAMERA_CONV_SEAL',
          magnitudeLabel: 'Vídeo Convencional en Cierre',
          qualificationType: 'QUALITATIVE',
          measurements: ['CONVENTIONAL_VIDEO'],
          values: [],
        },
      ],
    };

    store.setFireTrialId('trial-123');
    TestBed.tick();

    const allRequests2 = httpMock.match(() => true);
    for (const req of allRequests2) {
      if (req.request.url.includes('/fire-trials/') && req.request.url.includes('/planning/measures')) {
        req.flush(mockPlanningMeasures);
      } else if (!req.request.url.includes('/fire-trials/') && req.request.url.includes('/measures')) {
        req.flush(mockCatalog);
      }
    }
    TestBed.tick();

    fixture.componentInstance['selectorModel'].update((m) => ({
      ...m,
      serie: 'series-1',
      tipoVideo: 'AV',
      magnitud: 'meas-quant-1',
    }));
    fixture.detectChanges();

    // 1. Quantitative: input is type number and min/max are 10 and 100
    await vi.waitFor(() => {
      const config = fixture.componentInstance['observedResultControlConfig']();
      expect(config.type).toBe('numeric');
      expect(config.isQuantitative).toBe(true);
      expect(config.min).toBe(10);
      expect(config.max).toBe(100);
    });

    const numInput = screen.getByTestId<HTMLInputElement>('resultado-numeric-input');
    expect(numInput).toBeInTheDocument();
    expect(numInput.type).toBe('number');
    expect(numInput.min).toBe('10');
    expect(numInput.max).toBe('100');

    // Clamps max if exceeded
    fixture.componentInstance.updateResultadoObservado('150');
    expect(fixture.componentInstance['selectorModel']().resultadoObservado).toBe('100');

    // Clamps min on blur if below min
    fixture.componentInstance.updateResultadoObservado('5');
    fixture.componentInstance.onResultadoBlur();
    expect(fixture.componentInstance['selectorModel']().resultadoObservado).toBe('10');

    // 2. Qualitative with values: select is rendered
    fixture.componentInstance.onMagnitudSelected('meas-qual-1');
    fixture.detectChanges();

    await vi.waitFor(() => {
      const config = fixture.componentInstance['observedResultControlConfig']();
      expect(config.type).toBe('select');
      expect(config.options).toEqual([
        { value: 'CORRECT', label: 'Correcto' },
        { value: 'DEFECTIVE', label: 'Defectuoso' },
      ]);
    });

    const selectEl = screen.getByTestId('resultado-select');
    expect(selectEl).toBeInTheDocument();

    fixture.componentInstance.updateResultadoObservado('CORRECT');
    expect(fixture.componentInstance['selectorModel']().resultadoObservado).toBe('CORRECT');

    // 3. Qualitative without values: falls back to regular text input
    fixture.componentInstance.onMagnitudSelected('meas-qual-empty');
    fixture.detectChanges();

    await vi.waitFor(() => {
      const config = fixture.componentInstance['observedResultControlConfig']();
      expect(config.type).toBe('text');
    });

    const textInput = screen.getByTestId<HTMLInputElement>('resultado-text-input');
    expect(textInput).toBeInTheDocument();
    expect(textInput.type).toBe('text');
  });
});
