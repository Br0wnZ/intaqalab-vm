/* eslint-disable @typescript-eslint/no-empty-function */
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import type { Provider } from '@angular/core';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { provideTestingEnvironment } from '@intaqalab/config';
import { PlanningSeriesService } from '@intaqalab/data-access-planning';
import { DistanceUnitEnum, PressureUnitEnum, type TrialCreateModifyForm, TrialStatus } from '@intaqalab/models';
import { type AppLocale, LOCALE_SIGNAL } from '@intaqalab/utils';
import { patchState } from '@ngrx/signals';
import { unprotected } from '@ngrx/signals/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ExecutionStore } from '../../../+state/execution.store';
import {
  EquipmentSelectionService,
  EquipmentSensorsService,
  ShotManometerPressuresService,
} from '../../../data-access';
import { ExecutionService } from '../../../services/execution.service';
import { EquipmentMeasurementGroupEnum, EquipmentTypeEnum } from '../../models';
import type { ShotManometerPressuresResponse } from '../../models/shot-manometer-pressures.models';
import { WidgetStateService } from '../../services/widget-state.service';
import { ManometerIntroduction } from './manometer-introduction';
import { buildManometerEquipmentValue } from './manometer-introduction.mapper';

const mockWidgetStateService = {
  updateWidgetFormState: () => {},
  registerWidgetInstance: () => {},
  unregisterWidgetInstance: () => {},
  addWidget: () => {},
  placedWidgets: () => [],
};

const mockEquipmentSensorsService = {
  loadSensors: vi.fn(async (itemId: number) => {
    if (itemId === 21805) return [{ id: 21806, name: 'Curve A', channelNum: 1 }];
    if (itemId === 21811) return [{ id: 21813, name: 'Curve B', channelNum: 1 }];
    return [];
  }),
};

const mockManometerResponse: ShotManometerPressuresResponse = {
  calibryCalculation: { status: 'UP_TO_DATE', calculatedAt: '2026-03-03T10:15:30Z', error: null },
  manometerPressuresData: [
    {
      pressureGaugeId: 21805,
      curveId: 21806,
      crusherId: 21062,
      probeId: 21063,
      h1: 125.4,
      h1Unit: DistanceUnitEnum.UM,
      h2: 126.1,
      h2Unit: DistanceUnitEnum.UM,
      h3: 125.8,
      h3Unit: DistanceUnitEnum.UM,
      h4: 126.0,
      h4Unit: DistanceUnitEnum.UM,
      h5: 125.6,
      h5Unit: DistanceUnitEnum.UM,
      observations: 'Lecturas remotas OK',
      averageHeight: 4.81,
      averageHeightUnit: DistanceUnitEnum.MM,
      pressure: 3065.1346922749963,
      pressureUnit: PressureUnitEnum.BAR,
    },
    {
      pressureGaugeId: 21811,
      curveId: 21813,
      crusherId: 21062,
      probeId: 21063,
      h1: 200,
      h1Unit: DistanceUnitEnum.UM,
      observations: 'Segundo manómetro',
      averageHeight: 4.82,
      averageHeightUnit: DistanceUnitEnum.MM,
      pressure: 3035.406274,
      pressureUnit: PressureUnitEnum.BAR,
    },
  ],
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

describe('ManometerIntroduction', () => {
  const renderWidget = async (widgetId = 'test-widget', customProviders: Provider[] = []) => {
    const view = await render(ManometerIntroduction, {
      inputs: { widgetId },
      providers: [
        provideTestingEnvironment(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: WidgetStateService, useValue: mockWidgetStateService },
        { provide: EquipmentSensorsService, useValue: mockEquipmentSensorsService },
        ExecutionStore,
        ExecutionService,
        ...customProviders,
        provideTranslateService(),
      ],
    });
    patchState(unprotected(TestBed.inject(ExecutionStore)), { fireTrial: inProgressTrialForm });
    return view;
  };

  const setShotProgress = async (
    store: InstanceType<typeof ExecutionStore>,
    serie: string,
    disparo: string,
    status: 'PENDING' | 'ACTIVE' | 'FIRED',
    activeShot: { serie: string; disparo: string } | null = null,
  ): Promise<void> => {
    if (!store.fireTrialId()) {
      TestBed.inject(ExecutionService).getExecutionProgress('trial-123');
    }
    TestBed.tick();
    TestBed.inject(HttpTestingController)
      .expectOne((request) => request.url.endsWith('/fire-trials/trial-123/execution/progress'))
      .flush({
        series: [
          {
            seriesId: serie,
            shots: [{ shotId: disparo, status, updatedAt: '2026-12-14T00:00:00Z' }],
          },
        ],
      });
    TestBed.tick();
    patchState(unprotected(store), {
      activeSerieId: activeShot?.serie ?? null,
      activeShotId: activeShot?.disparo ?? null,
    });
  };

  it('renders without errors', async () => {
    await renderWidget();
    expect(
      screen.getByRole('heading', { level: 3, name: 'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.TITLE' }),
    ).toBeInTheDocument();
  });

  it('renders combined equipment and curve selectors', async () => {
    const { fixture } = await renderWidget();
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const selects = await loader.getAllHarnesses(MatSelectHarness);
    expect(selects).toHaveLength(11);
  });

  it('formState starts clean (not dirty)', async () => {
    const { fixture } = await renderWidget();
    expect(fixture.componentInstance.formState().dirty).toBe(false);
    expect(fixture.componentInstance.formState().widgetId).toBe('test-widget');
  });

  it('keeps form fields locked until selected shot is FIRED', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    fixture.componentInstance['selectorFormModel'].set({ serie: 'series-1', disparo: 'shot-1' });
    await setShotProgress(store, 'series-1', 'shot-1', 'ACTIVE', { serie: 'series-1', disparo: 'shot-1' });

    expect(fixture.componentInstance['readOnly']()).toBe(true);

    await setShotProgress(store, 'series-1', 'shot-1', 'FIRED', { serie: 'series-1', disparo: 'shot-1' });

    expect(fixture.componentInstance['readOnly']()).toBe(false);
  });

  it('allows editing a historical fired shot after enabling historical edit', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    fixture.componentInstance['selectorFormModel'].set({ serie: 'series-1', disparo: 'shot-1' });
    await setShotProgress(store, 'series-1', 'shot-1', 'FIRED', { serie: 'series-1', disparo: 'shot-2' });

    expect(fixture.componentInstance['readOnly']()).toBe(true);
    expect(fixture.componentInstance['shotLock'].canEnableHistoricalEdit()).toBe(true);

    fixture.componentInstance['shotLock'].enableHistoricalEdit();

    expect(fixture.componentInstance['readOnly']()).toBe(false);
  });

  it('formState has widgetId equal to provided input', async () => {
    const { fixture } = await renderWidget('my-manometer-widget');
    expect(fixture.componentInstance.formState().widgetId).toBe('my-manometer-widget');
  });

  it('updates shot options for each selected series using planned global numbers', async () => {
    const { fixture } = await renderWidget();
    const executionService = TestBed.inject(ExecutionService);
    const http = TestBed.inject(HttpTestingController);

    TestBed.inject(PlanningSeriesService).load('trial-123');
    executionService.getExecutionProgress('trial-123');
    TestBed.tick();
    http
      .expectOne((request) => request.url.endsWith('/fire-trials/trial-123/planning/series'))
      .flush([
        {
          id: '7ff24e04-691c-43c9-9b94-ae97e490c6f9',
          name: 'Serie Inicio',
          shots: [
            { id: '630aab68-5cce-4326-86d6-d05cf80dd20f', globalNumber: 1 },
            { id: 'e14c1530-75c8-4393-9127-41d5c5dd84d2', globalNumber: 2 },
            { id: '6d6a6937-2068-4055-a457-cf8ae97b500a', globalNumber: 3 },
          ],
        },
        {
          id: '8b0b70dd-a2a5-46ac-abfb-1d0fb266475c',
          name: 'Serie final',
          shots: [
            { id: '752ecd60-8759-4a18-910b-6cfac18954ce', globalNumber: 4 },
            { id: '5751e1a8-b721-4411-9458-76934c87f0f6', globalNumber: 5 },
            { id: '01dff358-d7a9-4ab1-877e-05dbf4dfeff3', globalNumber: 6 },
            { id: '88c7d672-31c7-4ab2-bfce-9bf947285ace', globalNumber: 7 },
          ],
        },
        {
          id: 'd1148642-146a-49db-af70-f499d162577d',
          name: 'serie 3',
          shots: [
            { id: '56897bb6-c91a-4ba9-b3b9-d0aacdc76db2', globalNumber: 8 },
            { id: 'bd193c60-2076-4c02-a3f8-99a19e8e9e3f', globalNumber: 9 },
          ],
        },
      ]);
    http
      .expectOne((request) => request.url.endsWith('/fire-trials/trial-123/execution/progress'))
      .flush({ series: [] });
    await fixture.whenStable();

    const [serieSelect, shotSelect] = screen.getAllByRole('combobox');
    if (!serieSelect || !shotSelect) throw new Error('Expected serie and shot selectors to be rendered');
    const serieLabels = ['Serie Inicio', 'Serie final', 'serie 3'];
    const expectedShotLabels = [
      ['Disparo 1', 'Disparo 2', 'Disparo 3'],
      ['Disparo 4', 'Disparo 5', 'Disparo 6', 'Disparo 7'],
      ['Disparo 8', 'Disparo 9'],
    ];

    for (let serieIndex = 0; serieIndex < expectedShotLabels.length; serieIndex++) {
      await userEvent.click(serieSelect);
      await userEvent.click(screen.getByRole('option', { name: serieLabels[serieIndex] }));
      await userEvent.click(shotSelect);
      expect(screen.getAllByRole('option').map((option) => option.textContent?.trim())).toEqual(
        expectedShotLabels[serieIndex],
      );
      await userEvent.keyboard('{Escape}');
    }
  });

  it('saveForm persists data to the store and calls ExecutionService', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const execService = TestBed.inject(ShotManometerPressuresService);
    const updateSpy = vi.spyOn(execService, 'updateShotManometerPressures').mockResolvedValue(mockManometerResponse);

    store.setFireTrialId('trial-123');
    fixture.componentInstance['selectorFormModel'].set({ serie: 'funcionamiento-1', disparo: 'disparo-1' });
    await setShotProgress(store, 'funcionamiento-1', 'disparo-1', 'FIRED', {
      serie: 'funcionamiento-1',
      disparo: 'disparo-1',
    });
    fixture.componentInstance['h1Field'].set({ value: '125.4', unit: DistanceUnitEnum.UM });

    await fixture.componentInstance.saveForm();

    expect(store.manometerIntroduction().h1).toBe(125.4);
    expect(store.manometerIntroduction().serie).toBe('funcionamiento-1');
    expect(store.manometerIntroduction().disparo).toBe('disparo-1');
    expect(updateSpy).toHaveBeenCalledWith('trial-123', 'funcionamiento-1', 'disparo-1', expect.any(Object));
  });

  it('saves all manometer records for the selected shot and keeps draft isolated by shot', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const service = TestBed.inject(ShotManometerPressuresService);
    const updateSpy = vi
      .spyOn(service, 'updateShotManometerPressures')
      .mockImplementation(async (_fireTrialId, _seriesId, _shotId, body) => ({
        calibryCalculation: { status: 'PENDING' },
        manometerPressuresData: body,
      }));
    store.setFireTrialId('trial-123');
    await setShotProgress(store, 'series-a', 'shot-a', 'FIRED', { serie: 'series-a', disparo: 'shot-a' });
    store.setManometerPressures([
      { pressureGaugeId: 101, h1: 10 },
      { pressureGaugeId: 102, h1: 20 },
    ]);
    fixture.componentInstance['selectorFormModel'].set({ serie: 'series-a', disparo: 'shot-a' });
    fixture.componentInstance['dataFormModel'].set({
      manometro: '101',
      curveId: null,
      crusher: 'crusher-1',
      micrometroPalpador: 'probe-1',
    });
    fixture.componentInstance['h1Field'].set({ value: '15', unit: DistanceUnitEnum.UM });

    await fixture.componentInstance.saveForm();

    const payload = updateSpy.mock.calls[0]?.[3];
    expect(payload).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ pressureGaugeId: 101, h1: 15 }),
        expect.objectContaining({ pressureGaugeId: 102, h1: 20 }),
      ]),
    );
    expect(store.manometerPressureDrafts()[JSON.stringify(['series-a', 'shot-a'])]).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ pressureGaugeId: 101, h1: 15 }),
        expect.objectContaining({ pressureGaugeId: 102, h1: 20 }),
      ]),
    );
  });

  it('saveForm handles errors gracefully when executionService throws', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const execService = TestBed.inject(ShotManometerPressuresService);
    vi.spyOn(execService, 'updateShotManometerPressures').mockRejectedValue(new Error('Network error'));

    store.setFireTrialId('trial-123');
    fixture.componentInstance['selectorFormModel'].set({ serie: 'funcionamiento-1', disparo: 'disparo-1' });
    await setShotProgress(store, 'funcionamiento-1', 'disparo-1', 'FIRED', {
      serie: 'funcionamiento-1',
      disparo: 'disparo-1',
    });

    await expect(fixture.componentInstance.saveForm()).rejects.toThrow('Network error');
  });

  it('resetForm restores values from the store', async () => {
    const { fixture } = await renderWidget();
    fixture.componentInstance.resetForm();
    const stored = TestBed.inject(ExecutionStore).manometerIntroduction();
    const expected = stored.h1 !== null ? { value: stored.h1.toString(), unit: stored.h1Unit } : null;
    expect(fixture.componentInstance['h1Field']()).toEqual(expected);
    expect(fixture.componentInstance['selectorFormModel']().serie).toBe(stored.serie);
  });

  it.each([
    {
      locale: 'es-ES',
      averageMicrometers: '4812,3',
      pressureMpa: '260,525',
      averageMillimeters: '4,8123',
      pressureBar: '2605,25',
    },
    {
      locale: 'en-US',
      averageMicrometers: '4,812.3',
      pressureMpa: '260.525',
      averageMillimeters: '4.8123',
      pressureBar: '2,605.25',
    },
  ] as const)(
    'displays Calibry outputs using $locale and selected units without recalculating them',
    async (values) => {
      const { fixture } = await renderWidget('test-widget', [
        { provide: LOCALE_SIGNAL, useValue: signal<AppLocale>(values.locale) },
      ]);
      const store = TestBed.inject(ExecutionStore);
      store.updateManometerIntroduction({
        averageHeight: 4.8123,
        averageHeightUnit: DistanceUnitEnum.MM,
        presion: 2605.25,
        presionUnit: PressureUnitEnum.BAR,
      });

      expect(fixture.componentInstance['alturaMediaDisplay']()).toBe(values.averageMicrometers);
      expect(fixture.componentInstance['averageHeightDisplayUnit']()).toBe(DistanceUnitEnum.UM);
      expect(fixture.componentInstance['presionDisplay']()).toBe(values.pressureMpa);
      expect(fixture.componentInstance['isDirty']()).toBe(false);

      fixture.componentInstance.onAverageHeightDisplayUnitChanged(DistanceUnitEnum.MM);
      fixture.componentInstance.onPressureDisplayUnitChanged(PressureUnitEnum.BAR);
      expect(fixture.componentInstance['alturaMediaDisplay']()).toBe(values.averageMillimeters);
      expect(fixture.componentInstance['presionDisplay']()).toBe(values.pressureBar);
      expect(store.manometerIntroduction().averageHeight).toBe(4.8123);
      expect(store.manometerIntroduction().presion).toBe(2605.25);
      expect(fixture.componentInstance['isDirty']()).toBe(false);

      store.updateManometerIntroduction({ averageHeight: null });
      expect(fixture.componentInstance['alturaMediaDisplay']()).toBe('—');
    },
  );

  it('fetches shot manometer pressures data and applies to form and store', async () => {
    const { fixture } = await renderWidget();
    const execService = TestBed.inject(ShotManometerPressuresService);
    const sensorsService = TestBed.inject(EquipmentSensorsService);
    const store = TestBed.inject(ExecutionStore);

    vi.spyOn(execService, 'fetchShotManometerPressures').mockResolvedValue(mockManometerResponse);
    store.setFireTrialId('trial-123');

    fixture.componentInstance.onSerieSelected('funcionamiento-1');
    fixture.componentInstance.onDisparoSelected('disparo-2');

    await vi.waitFor(() => {
      expect(execService.fetchShotManometerPressures).toHaveBeenCalledWith(
        'trial-123',
        'funcionamiento-1',
        'disparo-2',
      );
    });

    expect(store.manometerIntroduction().h1).toBe(125.4);
    expect(fixture.componentInstance['h1Field']()).toEqual({ value: '125.4', unit: DistanceUnitEnum.UM });
    expect(fixture.componentInstance['manometerEquipmentValue']()).toBe(
      buildManometerEquipmentValue('21805', '21062', '21063'),
    );
    await vi.waitFor(() => {
      expect(sensorsService.loadSensors).toHaveBeenCalledWith(21805);
      expect(fixture.componentInstance['curveOptions']()).toEqual([{ id: '21806', name: 'Curve A' }]);
    });
    expect(store.manometerIntroduction().calibryCalculation?.status).toBe('UP_TO_DATE');
    expect(fixture.componentInstance['calibryStatusLabel']()).toBe(
      'TRIAL_EXECUTION.WIDGETS.SEGUIMIENTO.CALIBRY_STATUS_UP_TO_DATE',
    );
    expect(fixture.componentInstance['calibryStatus']()).toBe('UP_TO_DATE');
  });

  it('restores Calibry outputs when revisiting a shot with unchanged manometer inputs', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const service = TestBed.inject(ShotManometerPressuresService);
    const fetchSpy = vi
      .spyOn(service, 'fetchShotManometerPressures')
      .mockImplementation(async (_fireTrialId, _seriesId, shotId) =>
        shotId === 'shot-b'
          ? { calibryCalculation: { status: 'PENDING' }, manometerPressuresData: [] }
          : mockManometerResponse,
      );
    store.setFireTrialId('trial-123');

    fixture.componentInstance['selectorFormModel'].set({ serie: 'series-a', disparo: 'shot-a' });
    fixture.componentInstance.onDisparoSelected('shot-a');
    await vi.waitFor(() => expect(store.manometerIntroduction().averageHeight).toBe(4.81));

    fixture.componentInstance.onDisparoSelected('shot-b');
    await vi.waitFor(() => expect(store.manometerIntroduction().calibryCalculation?.status).toBe('PENDING'));

    fixture.componentInstance.onDisparoSelected('shot-a');
    await vi.waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(3);
      expect(store.manometerIntroduction().averageHeight).toBe(4.81);
      expect(store.manometerIntroduction().presion).toBe(3065.1346922749963);
    });

    expect(fixture.componentInstance['alturaMediaDisplay']()).not.toBe('—');
    expect(fixture.componentInstance['presionDisplay']()).not.toBe('—');

    fixture.componentInstance['h1Field'].set({ value: '126.4', unit: DistanceUnitEnum.UM });
    fixture.componentInstance.onHeightUnitChanged('h1', DistanceUnitEnum.UM);
    expect(
      store
        .manometerPressureDrafts()
        [JSON.stringify(['series-a', 'shot-a'])]?.find((entry) => entry.pressureGaugeId === 21805)?.h1,
    ).toBe(126.4);
    expect(
      store
        .manometerPressureDrafts()
        [JSON.stringify(['series-a', 'shot-a'])]?.find((entry) => entry.pressureGaugeId === 21805)?.averageHeight,
    ).toBeUndefined();
    expect(store.manometerIntroduction().averageHeight).toBeNull();
    expect(store.manometerIntroduction().presion).toBeNull();

    fixture.componentInstance.onDisparoSelected('shot-b');
    await vi.waitFor(() => expect(store.manometerIntroduction().calibryCalculation?.status).toBe('PENDING'));
    fixture.componentInstance.onDisparoSelected('shot-a');
    await vi.waitFor(() => {
      expect(store.manometerIntroduction().h1).toBe(126.4);
      expect(
        store.manometerIntroduction().manometerPressures.find((entry) => entry.pressureGaugeId === 21805)
          ?.averageHeight,
      ).toBeNull();
      expect(store.manometerIntroduction().averageHeight).toBeNull();
      expect(store.manometerIntroduction().presion).toBeNull();
    });
  });

  it('setCurrentShot selects active shot from store and triggers load', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const execService = TestBed.inject(ShotManometerPressuresService);

    vi.spyOn(execService, 'fetchShotManometerPressures').mockResolvedValue(mockManometerResponse);
    store.setFireTrialId('trial-123');

    fixture.componentInstance.setCurrentShot();

    expect(fixture.componentInstance['selectorFormModel']().serie).toBe(store.activeSerieId());
    expect(fixture.componentInstance['selectorFormModel']().disparo).toBe(store.activeShotId());
  });

  it('loads shot-assigned manometer, crusher, and probe combinations', async () => {
    const catalogSpy = vi
      .spyOn(EquipmentSelectionService.prototype, 'loadEquipmentItemsByCategories')
      .mockResolvedValue({
        [EquipmentTypeEnum.PRESSURE_GAUGE]: [
          { id: '1', label: 'Gauge 1' },
          { id: '4', label: 'Gauge 2' },
          { id: '7', label: 'Gauge 3' },
        ],
        [EquipmentTypeEnum.CRUSHER]: [
          { id: '2', label: 'Crusher 1' },
          { id: '5', label: 'Crusher 2' },
          { id: '8', label: 'Crusher 3' },
        ],
        [EquipmentTypeEnum.PROBE]: [
          { id: '3', label: 'Probe 1' },
          { id: '6', label: 'Probe 2' },
          { id: '9', label: 'Probe 3' },
        ],
        [EquipmentTypeEnum.DOPPLER_RADAR]: [{ id: 'radar-1', label: 'Radar 1' }],
        [EquipmentTypeEnum.ANTENNA]: [{ id: 'antenna-1', label: 'Antenna 1' }],
      });

    const { fixture } = await renderWidget();
    fixture.componentInstance['selectorFormModel'].set({ serie: 'series-1', disparo: 'shot-1' });
    const executionService = TestBed.inject(EquipmentSelectionService);
    const http = TestBed.inject(HttpTestingController);
    executionService.getEquipmentSelector('trial-123');
    TestBed.tick();
    http
      .expectOne((request) => request.url.endsWith('/fire-trials/trial-123/execution/equipment-selection'))
      .flush([
        {
          measurementGroup: EquipmentMeasurementGroupEnum.MANOMETER_PRESSURE,
          selections: [
            {
              equipmentItemId: 1,
              categoryId: EquipmentTypeEnum.PRESSURE_GAUGE,
              seriesIds: ['series-1'],
              shotIds: ['shot-1'],
            },
            {
              equipmentItemId: 2,
              categoryId: EquipmentTypeEnum.CRUSHER,
              seriesIds: ['series-1'],
              shotIds: ['shot-1'],
            },
            {
              equipmentItemId: 3,
              categoryId: EquipmentTypeEnum.PROBE,
              seriesIds: ['series-1'],
              shotIds: ['shot-1'],
            },
            {
              equipmentItemId: 4,
              categoryId: EquipmentTypeEnum.PRESSURE_GAUGE,
              seriesIds: ['series-1'],
              shotIds: ['shot-2'],
            },
            {
              equipmentItemId: 5,
              categoryId: EquipmentTypeEnum.CRUSHER,
              seriesIds: ['series-1'],
              shotIds: ['shot-2'],
            },
            {
              equipmentItemId: 6,
              categoryId: EquipmentTypeEnum.PROBE,
              seriesIds: ['series-1'],
              shotIds: ['shot-2'],
            },
            {
              equipmentItemId: 7,
              categoryId: EquipmentTypeEnum.PRESSURE_GAUGE,
              seriesIds: ['series-2'],
              shotIds: ['shot-3'],
            },
            {
              equipmentItemId: 8,
              categoryId: EquipmentTypeEnum.CRUSHER,
              seriesIds: ['series-2'],
              shotIds: ['shot-3'],
            },
            {
              equipmentItemId: 9,
              categoryId: EquipmentTypeEnum.PROBE,
              seriesIds: ['series-2'],
              shotIds: ['shot-3'],
            },
          ],
        },
        {
          measurementGroup: EquipmentMeasurementGroupEnum.INITIAL_VELOCITY,
          selections: [
            {
              equipmentItemId: 4,
              categoryId: EquipmentTypeEnum.DOPPLER_RADAR,
              seriesIds: ['series-1'],
              shotIds: ['shot-1'],
            },
            {
              equipmentItemId: 5,
              categoryId: EquipmentTypeEnum.ANTENNA,
              seriesIds: ['series-1'],
              shotIds: ['shot-1'],
            },
          ],
        },
      ]);
    await fixture.whenStable();

    expect(fixture.componentInstance['equipmentOptions']()).toEqual([
      { value: buildManometerEquipmentValue('1', '2', '3'), label: 'Gauge 1 / Crusher 1 / Probe 1' },
    ]);
    fixture.componentInstance.onSerieSelected('series-1');
    fixture.componentInstance.onDisparoSelected('shot-2');
    expect(fixture.componentInstance['equipmentOptions']()).toEqual([
      { value: buildManometerEquipmentValue('4', '5', '6'), label: 'Gauge 2 / Crusher 2 / Probe 2' },
    ]);
    fixture.componentInstance.onSerieSelected('series-2');
    fixture.componentInstance.onDisparoSelected('shot-3');
    expect(fixture.componentInstance['equipmentOptions']()).toEqual([
      { value: buildManometerEquipmentValue('7', '8', '9'), label: 'Gauge 3 / Crusher 3 / Probe 3' },
    ]);
    expect(catalogSpy).toHaveBeenCalledWith([
      EquipmentTypeEnum.PRESSURE_GAUGE,
      EquipmentTypeEnum.CRUSHER,
      EquipmentTypeEnum.PROBE,
    ]);
  });

  it('does not show assigned equipment options when the equipment GET is empty', async () => {
    vi.spyOn(EquipmentSelectionService.prototype, 'loadEquipmentItemsByCategories').mockResolvedValue({});

    const { fixture } = await renderWidget();
    fixture.componentInstance['dataFormModel'].set({
      manometro: 'missing-gauge',
      curveId: null,
      crusher: 'missing-crusher',
      micrometroPalpador: 'missing-probe',
    });
    await fixture.whenStable();

    expect(fixture.componentInstance['equipmentOptions']()).toEqual([]);
  });

  it('stores a combined equipment selection with the manometer row', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const manometerId = '21805';
    fixture.componentInstance.onEquipmentSelected(buildManometerEquipmentValue(manometerId, '21062', '21063'));

    expect(fixture.componentInstance['dataFormModel']()).toEqual({
      manometro: manometerId,
      curveId: null,
      crusher: '21062',
      micrometroPalpador: '21063',
    });
    expect(store.manometerIntroduction().manometerPressures).toContainEqual(
      expect.objectContaining({ pressureGaugeId: 21805, crusherId: 21062, probeId: 21063 }),
    );
    expect(
      store.manometerIntroduction().manometerPressures.filter((entry) => entry.pressureGaugeId === 21805),
    ).toHaveLength(1);
  });

  it('switches form data when another manometer is selected', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    store.setManometerPressures(mockManometerResponse.manometerPressuresData ?? []);

    fixture.componentInstance.onEquipmentSelected(buildManometerEquipmentValue('21811', '21062', '21063'));

    expect(fixture.componentInstance['h1Field']()).toEqual({ value: '200', unit: DistanceUnitEnum.UM });
    expect(fixture.componentInstance['dataFormModel']()).toMatchObject({
      manometro: '21811',
      curveId: '21813',
      crusher: '21062',
      micrometroPalpador: '21063',
    });
  });

  it('keeps height input changes in the selected manometer draft', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const gaugeId = '21805';
    store.setManometerPressures([{ pressureGaugeId: gaugeId }]);
    fixture.componentInstance['dataFormModel'].set({
      manometro: gaugeId,
      curveId: null,
      crusher: null,
      micrometroPalpador: null,
    });

    const input = document.createElement('input');
    input.value = '321.5';
    const event = new Event('input');
    Object.defineProperty(event, 'target', { value: input });
    fixture.componentInstance.onHeightInput('h1', event);

    expect(store.manometerIntroduction().manometerPressures).toContainEqual(
      expect.objectContaining({ pressureGaugeId: 21805, h1: 321.5 }),
    );
  });
});
