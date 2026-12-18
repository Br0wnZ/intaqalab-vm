/* eslint-disable testing-library/no-node-access */
/* eslint-disable @typescript-eslint/no-unused-vars */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import type { Provider } from '@angular/core';
import { Service, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { By } from '@angular/platform-browser';
import { provideTestingEnvironment } from '@intaqalab/config';
import { TrialsDataService } from '@intaqalab/data-access';
import { PlanningConditionsService } from '@intaqalab/data-access-planning';
import { TrialStatus } from '@intaqalab/models';
import { patchState } from '@ngrx/signals';
import { unprotected } from '@ngrx/signals/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { render } from '@testing-library/angular';
import { describe, expect, it, vi } from 'vitest';

import { ExecutionStore } from '../../../+state/execution.store';
import { ExecutionStateService, ShotMunitionService } from '../../../data-access';
import { ExecutionService } from '../../../services/execution.service';
import { EquipmentTypeEnum, type ShotMunitionResponse } from '../../models';
import { WidgetStateService } from '../../services/widget-state.service';
import { MunitionIntroduction } from './munition-introduction';

@Service({ autoProvided: false })
class MockTrialsDataService {
  readonly byIdResource = {
    value: signal({
      id: 'b5b4eab5-4e5d-7f6a-1b4c-4d5e6f7a8b9c',
      trialNumber: '034A/25',
      client: { id: 'client-1', name: 'RHEINMETALL EXPAL MUNITIONS' },
      description: 'Proyectil de 155 mm SMK RP ERG2A1',
      status: 'IN_PROGRESS',
    }),
    isLoading: signal(false),
    error: signal(null),
  };
  loadById(id: string) {
    /* empty */
  }
}

const mockWidgetStateService = {
  updateWidgetFormState: () => {
    /* noop */
  },
  registerWidgetInstance: () => {
    /* noop */
  },
  unregisterWidgetInstance: () => {
    /* noop */
  },
  addWidget: () => {
    /* noop */
  },
  placedWidgets: () => [],
};

const mockMunitionResponse: ShotMunitionResponse = {
  calibryCalculation: { status: 'UP_TO_DATE', calculatedAt: '2026-08-21T07:55:10Z', error: null },
  munitionData: [
    {
      componentId: 'granada-01',
      identificationData: {
        denominationId: 'den-01',
        batch: 'lote-01',
        clientNumber: 'CL-001',
        fuseWorkingModeId: 'percusion',
        fuseGraduation: 5.5,
        observations: 'Ident granada',
      },
      weightData: [
        {
          balanceId: 21031,
          weight: 43.5,
          weightAdded: 0,
          weightRemoved: 0,
          weighingDateTime: '2026-08-21T10:34:12Z',
          weighingRange: '0 - 500',
          observations: 'Weight granada bal 1',
        },
        {
          balanceId: 21032,
          weight: 43.6,
          weightAdded: 0,
          weightRemoved: 0,
          weighingDateTime: '2026-08-21T10:40:00Z',
          weighingRange: '0 - 2000',
          observations: 'Weight granada bal 2',
        },
      ],
      conditioningData: {
        climaticChamberId: 21045,
        chamberEntryDateTime: '2026-08-21T08:00:00Z',
        chamberExitDateTime: '2026-08-21T10:30:00Z',
        temperature: 20,
        programmedTemperature: 21,
        temperatureReadOnly: true,
        observations: 'Acond granada',
      },
    },
    {
      componentId: 'espoleta-01',
      identificationData: {
        denominationId: 'den-02',
        batch: 'lote-03',
        clientNumber: 'CL-002',
        fuseWorkingModeId: 'tiempo',
        fuseGraduation: 12.0,
        observations: 'Ident espoleta',
      },
      weightData: [
        {
          balanceId: 21031,
          weight: 520.0,
          weightAdded: 0,
          weightRemoved: 0,
          weighingDateTime: '2026-08-21T09:15:00Z',
          weighingRange: '0 - 500',
          observations: 'Weight espoleta',
        },
      ],
      conditioningData: {
        climaticChamberId: 21045,
        chamberEntryDateTime: '2026-08-21T08:00:00Z',
        chamberExitDateTime: '2026-08-21T10:30:00Z',
        temperature: 20,
        programmedTemperature: 21,
        temperatureReadOnly: true,
        observations: 'Acond espoleta',
      },
    },
  ],
};

describe('MunitionIntroduction', () => {
  const VALID_SHOT_UUID = '3fa85f64-5717-4562-b3fc-2c963f66bfa2';
  const VALID_SHOT_UUID_2 = '3fa85f64-5717-4562-b3fc-2c963f66bfa3';

  const renderWidget = (widgetId = 'test-widget', customProviders: Provider[] = []) =>
    render(MunitionIntroduction, {
      inputs: { widgetId },
      providers: [
        provideTestingEnvironment(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: WidgetStateService, useValue: mockWidgetStateService },
        ExecutionStore,
        ExecutionService,
        { provide: TrialsDataService, useClass: MockTrialsDataService },
        ...customProviders,
        provideTranslateService(),
      ],
    });

  it('renders without errors', async () => {
    await renderWidget();
    expect(document.querySelector('h3')).toBeTruthy();
  });

  it('formState starts clean (not dirty)', async () => {
    const { fixture } = await renderWidget();
    expect(fixture.componentInstance.formState().dirty).toBe(false);
    expect(fixture.componentInstance.formState().widgetId).toBe('test-widget');
  });

  it('enables global save when weight changes before a balance is selected', async () => {
    const { fixture } = await renderWidget('test-widget', [
      { provide: WidgetStateService, useClass: WidgetStateService },
    ]);
    const widgetState = TestBed.inject(WidgetStateService);
    TestBed.inject(ExecutionStore).setOptimisticActiveShot('serie-1', 'shot-1');
    fixture.componentInstance['selectorFormModel'].set({ serie: 'serie-1', disparo: 'shot-1' });
    const pesosTab = fixture.componentInstance.pesosTab();
    if (!pesosTab) throw new Error('Pesos tab not rendered');

    pesosTab.weightField.set({ value: '99', unit: 'g' });

    await vi.waitFor(() => {
      expect(fixture.componentInstance.formState().dirty).toBe(true);
      expect(widgetState.hasUnsavedChanges()).toBe(true);
    });
  });

  it('formState has widgetId equal to provided input', async () => {
    const { fixture } = await renderWidget('munition-widget-1');
    expect(fixture.componentInstance.formState().widgetId).toBe('munition-widget-1');
  });

  it('activeTab starts on identificacion', async () => {
    const { fixture } = await renderWidget();
    expect(fixture.componentInstance['activeTab']()).toBe('identificacion');
  });

  it('shows massive configuration button only on acondicionamiento tab', async () => {
    const { fixture } = await renderWidget();
    const root = fixture.nativeElement as HTMLElement;
    const hasMassiveConfigButton = () =>
      Array.from(root.querySelectorAll<HTMLButtonElement>('button')).some((button) =>
        button.textContent?.includes('MASSIVE_CONFIG_BTN'),
      );

    expect(hasMassiveConfigButton()).toBe(false);

    fixture.componentInstance['activeTab'].set('acondicionamiento');
    fixture.detectChanges();
    expect(hasMassiveConfigButton()).toBe(true);

    fixture.componentInstance['activeTab'].set('pesos');
    fixture.detectChanges();
    expect(hasMassiveConfigButton()).toBe(false);
  });

  it('updates displayed status when selected shot changes', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const executionService = TestBed.inject(ExecutionStateService);

    store.setOptimisticActiveShot('active-serie', 'active-shot');
    executionService.executionProgressResource.set({
      series: [
        {
          seriesId: 'serie-1',
          shots: [
            { shotId: 'shot-fired', status: 'FIRED', updatedAt: '2026-10-05T10:00:00Z' },
            { shotId: 'shot-pending', status: 'PENDING', updatedAt: '2026-10-05T10:01:00Z' },
          ],
        },
      ],
    });

    fixture.componentInstance.onSerieSelected('serie-1');
    fixture.componentInstance.onDisparoSelected('shot-fired');
    expect(fixture.componentInstance['estadoDisparo']()).toBe('EJECUTADA');
    expect(fixture.componentInstance['estadoLabel']()).toBe('Ejecutado');

    fixture.componentInstance.onDisparoSelected('shot-pending');
    expect(fixture.componentInstance['estadoDisparo']()).toBe('PENDIENTE');
    expect(fixture.componentInstance['estadoLabel']()).toBe('Pendiente');
  });

  it('selects the first shot regardless of status when changing series', async () => {
    const { fixture } = await renderWidget();
    const executionService = TestBed.inject(ExecutionStateService);

    executionService.executionProgressResource.set({
      series: [
        {
          seriesId: 'serie-2',
          shots: [
            { shotId: 'shot-fired', status: 'FIRED', updatedAt: '2026-10-05T10:00:00Z' },
            { shotId: 'shot-pending', status: 'PENDING', updatedAt: '2026-10-05T10:01:00Z' },
            { shotId: 'shot-active', status: 'ACTIVE', updatedAt: '2026-10-05T10:02:00Z' },
          ],
        },
      ],
    });

    fixture.componentInstance.onSerieSelected('serie-2');

    expect(fixture.componentInstance['selectorFormModel']()).toEqual({
      serie: 'serie-2',
      disparo: 'shot-fired',
    });
  });

  it('selects the active shot when active selection becomes available on initialization', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);

    store.setOptimisticActiveShot('serie-active', 'shot-active');
    store.setFireTrialId('trial-123');
    TestBed.tick();

    expect(fixture.componentInstance['selectorFormModel']()).toEqual({
      serie: 'serie-active',
      disparo: 'shot-active',
    });
  });

  it('saveForm persists selection to the store and calls ExecutionService', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const execService = TestBed.inject(ShotMunitionService);
    const updateSpy = vi.spyOn(execService, 'updateShotMunition').mockResolvedValue(mockMunitionResponse);

    store.setFireTrialId('trial-123');
    fixture.componentInstance['selectorFormModel'].set({ serie: 'calentamiento', disparo: 'disparo-1' });

    await fixture.componentInstance.saveForm();

    expect(store.munitionIntroduction().serie).toBe('calentamiento');
    expect(store.munitionIntroduction().disparo).toBe('disparo-1');
    expect(updateSpy).toHaveBeenCalledWith('trial-123', 'calentamiento', 'disparo-1', expect.any(Object));
  });

  it('includes current weight data and UTC timestamp when no balance is selected', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const trial = store.fireTrial();
    if (!trial) throw new Error('Trial fixture is missing');
    patchState(unprotected(store), {
      fireTrial: { ...trial, status: TrialStatus.PLANNED },
      fireTrialId: 'trial-123',
    });
    fixture.componentInstance['selectorFormModel'].set({ serie: 'series-1', disparo: 'shot-1' });

    const pesos = fixture.componentInstance.pesosTab();
    if (!pesos) throw new Error('Pesos tab not rendered');
    pesos.weightFormModel.set({ componente: 'granada-01', balance: null });
    pesos.weightField.set({ value: '42.5', unit: 'g' });
    pesos.weighingDateTimeField.set('2026-08-21T10:35:01');

    const update = vi
      .spyOn(TestBed.inject(ShotMunitionService), 'updateShotMunition')
      .mockResolvedValue({ munitionData: [] });
    await fixture.componentInstance.saveForm();

    const component = update.mock.calls[0]?.[3].components[0];
    expect(component?.weightData).toEqual([
      expect.objectContaining({
        balanceId: null,
        weight: 42.5,
        weighingDateTime: new Date('2026-08-21T10:35:01').toISOString().replace(/\.\d{3}Z$/, 'Z'),
      }),
    ]);
  });

  it('saveForm handles errors gracefully when executionService throws', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const execService = TestBed.inject(ShotMunitionService);
    vi.spyOn(execService, 'updateShotMunition').mockRejectedValue(new Error('Network error'));

    store.setFireTrialId('trial-123');
    fixture.componentInstance['selectorFormModel'].set({ serie: 'calentamiento', disparo: 'disparo-1' });

    await expect(fixture.componentInstance.saveForm()).rejects.toThrow('Network error');
  });

  it('resetForm restores values from the store', async () => {
    const { fixture } = await renderWidget();
    fixture.componentInstance.resetForm();
    const stored = TestBed.inject(ExecutionStore).munitionIntroduction();
    expect(fixture.componentInstance['selectorFormModel']().serie).toBe(stored.serie);
  });

  it('saveForm delegates to child tabs', async () => {
    const { fixture } = await renderWidget();
    const identTab = fixture.componentInstance.identTab();
    const pesosTab = fixture.componentInstance.pesosTab();
    const acondTab = fixture.componentInstance.acondTab();
    expect(identTab).toBeDefined();
    expect(pesosTab).toBeDefined();
    expect(acondTab).toBeDefined();
    if (!identTab || !pesosTab || !acondTab) throw new Error('Tabs not rendered');
    const identSpy = vi.spyOn(identTab, 'save');
    const pesosSpy = vi.spyOn(pesosTab, 'save');
    const acondSpy = vi.spyOn(acondTab, 'save');

    const store = TestBed.inject(ExecutionStore);
    store.setOptimisticActiveShot('serie-1', 'disparo-1');
    fixture.componentInstance['selectorFormModel'].set({ serie: 'serie-1', disparo: 'disparo-1' });
    await fixture.componentInstance.saveForm();

    expect(identSpy).toHaveBeenCalled();
    expect(pesosSpy).toHaveBeenCalled();
    expect(acondSpy).toHaveBeenCalled();
  });

  it.each([TrialStatus.PLANNED, TrialStatus.IN_PROGRESS])(
    'allows editing all tabs when trial is %s',
    async (trialStatus) => {
      const { fixture } = await renderWidget();
      const store = TestBed.inject(ExecutionStore);
      const trial = store.fireTrial();
      if (!trial) throw new Error('Trial fixture is missing');
      patchState(unprotected(store), {
        fireTrial: { ...trial, status: trialStatus },
        fireTrialId: 'trial-123',
      });
      TestBed.inject(ExecutionStateService).executionProgressResource.set({
        series: [
          {
            seriesId: 'series-1',
            shots: [{ shotId: 'shot-1', status: 'PENDING', updatedAt: '2026-10-05T10:00:00Z' }],
          },
        ],
      });
      store.loadMunitionIntroductionRemoteResponse(mockMunitionResponse, 'granada-01');
      fixture.componentInstance['selectorFormModel'].set({ serie: 'series-1', disparo: 'shot-1' });
      fixture.detectChanges();
      const ident = fixture.componentInstance.identTab();
      const pesos = fixture.componentInstance.pesosTab();
      const acond = fixture.componentInstance.acondTab();
      if (!ident || !pesos || !acond) throw new Error('Munition tabs are missing');
      const stored = store.munitionIntroduction();
      ident.applyData(stored.identificacion);
      pesos.applyData(stored.weight);
      acond.applyData(stored.acondicionamiento);
      ident.observacionesField.set('Prepared identification');
      pesos.weightField.set({ value: '999', unit: 'g' });
      acond.observacionesField.set('Prepared conditioning');
      const saveWeights = vi.spyOn(pesos, 'save');
      const saveConditioning = vi.spyOn(acond, 'save');
      const update = vi
        .spyOn(TestBed.inject(ShotMunitionService), 'updateShotMunition')
        .mockResolvedValue(mockMunitionResponse);
      expect(fixture.componentInstance['shotLock'].readOnly()).toBe(false);
      expect(fixture.debugElement.query(By.css('inta-munition-identificacion-tab')).nativeElement).not.toHaveAttribute(
        'inert',
      );
      expect(fixture.debugElement.query(By.css('inta-munition-pesos-tab')).nativeElement).not.toHaveAttribute('inert');
      expect(
        fixture.debugElement.query(By.css('inta-munition-acondicionamiento-tab')).nativeElement,
      ).not.toHaveAttribute('inert');

      // Saving includes edits from every tab, independently of visible tab.
      fixture.componentInstance['activeTab'].set('pesos');
      await fixture.componentInstance.saveForm();
      expect(update).toHaveBeenCalledOnce();
      const component = update.mock.calls[0]?.[3].components[0];
      expect(component?.identificationData?.observations).toBe('Prepared identification');
      expect(component?.weightData?.[0]?.weight).toBe(999);
      expect(component?.conditioningData?.chamberEntryDateTime).toBe('2026-08-21T08:00:00Z');
      expect(component?.conditioningData?.observations).toBe('Prepared conditioning');
      expect(saveWeights).toHaveBeenCalledOnce();
      expect(saveConditioning).toHaveBeenCalledOnce();
    },
  );

  it('locks all tabs and prevents saving when selected shot is FIRED', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const trial = store.fireTrial();
    if (!trial) throw new Error('Trial fixture is missing');
    patchState(unprotected(store), {
      fireTrial: { ...trial, status: TrialStatus.IN_PROGRESS },
      fireTrialId: 'trial-123',
    });
    TestBed.inject(ExecutionStateService).executionProgressResource.set({
      series: [
        {
          seriesId: 'series-1',
          shots: [{ shotId: 'shot-1', status: 'FIRED', updatedAt: '2026-10-05T10:00:00Z' }],
        },
      ],
    });
    fixture.componentInstance['selectorFormModel'].set({ serie: 'series-1', disparo: 'shot-1' });
    fixture.detectChanges();

    expect(fixture.componentInstance['shotLock'].readOnly()).toBe(true);
    for (const selector of [
      'inta-munition-identificacion-tab',
      'inta-munition-pesos-tab',
      'inta-munition-acondicionamiento-tab',
    ]) {
      expect(fixture.debugElement.query(By.css(selector)).nativeElement).toHaveAttribute('inert');
    }

    const update = vi.spyOn(TestBed.inject(ShotMunitionService), 'updateShotMunition');
    await fixture.componentInstance.saveForm();
    expect(update).not.toHaveBeenCalled();
  });

  it('resetForm delegates to child tabs', async () => {
    const { fixture } = await renderWidget();
    const identTab = fixture.componentInstance.identTab();
    const pesosTab = fixture.componentInstance.pesosTab();
    const acondTab = fixture.componentInstance.acondTab();
    expect(identTab).toBeDefined();
    expect(pesosTab).toBeDefined();
    expect(acondTab).toBeDefined();
    if (!identTab || !pesosTab || !acondTab) throw new Error('Tabs not rendered');
    const identSpy = vi.spyOn(identTab, 'reset');
    const pesosSpy = vi.spyOn(pesosTab, 'reset');
    const acondSpy = vi.spyOn(acondTab, 'reset');

    fixture.componentInstance.resetForm();

    expect(identSpy).toHaveBeenCalled();
    expect(pesosSpy).toHaveBeenCalled();
    expect(acondSpy).toHaveBeenCalled();
  });

  it('fetches shot munition data and applies to tabs and store', async () => {
    const { fixture } = await renderWidget();
    const execService = TestBed.inject(ShotMunitionService);
    const store = TestBed.inject(ExecutionStore);

    vi.spyOn(execService, 'fetchShotMunition').mockResolvedValue(mockMunitionResponse);
    store.setFireTrialId('trial-123');

    fixture.componentInstance.onSerieSelected('funcionamiento-1');
    fixture.componentInstance.onDisparoSelected(VALID_SHOT_UUID);

    // Wait for async load to finish
    await vi.waitFor(() => {
      expect(execService.fetchShotMunition).toHaveBeenCalledWith('trial-123', 'funcionamiento-1', VALID_SHOT_UUID);
    });

    expect(store.munitionIntroduction().identificacion.denominacion).toBe('den-01');
    expect(store.munitionIntroduction().calibryCalculation?.status).toBe('UP_TO_DATE');
    expect(store.munitionIntroduction().acondicionamiento.temperaturaReadOnly).toBe(true);
  });

  it('fetches shot munition data for every newly selected shot', async () => {
    const { fixture } = await renderWidget();
    const execService = TestBed.inject(ShotMunitionService);
    const store = TestBed.inject(ExecutionStore);
    const fetchSpy = vi.spyOn(execService, 'fetchShotMunition').mockResolvedValue(mockMunitionResponse);

    store.setFireTrialId('trial-123');
    fixture.componentInstance['selectorFormModel'].set({ serie: 'serie-1', disparo: 'shot-initial' });

    fixture.componentInstance.onDisparoSelected(VALID_SHOT_UUID);
    fixture.componentInstance.onDisparoSelected(VALID_SHOT_UUID_2);

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(fetchSpy).toHaveBeenNthCalledWith(1, 'trial-123', 'serie-1', VALID_SHOT_UUID);
    expect(fetchSpy).toHaveBeenNthCalledWith(2, 'trial-123', 'serie-1', VALID_SHOT_UUID_2);
  });

  it('refreshes only Calibry conditioning values when state updatedAt changes on the active tab', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const executionStateService = TestBed.inject(ExecutionStateService);
    const shotMunitionService = TestBed.inject(ShotMunitionService);
    const fireTrialId = 'trial-calibry-refresh';
    const seriesId = 'series-calibry-refresh';
    const shotId = 'shot-calibry-refresh';
    const initialComponent = mockMunitionResponse.munitionData[0];
    if (!initialComponent) throw new Error('Munition fixture component is missing');
    const initialResponse: ShotMunitionResponse = {
      ...mockMunitionResponse,
      munitionData: [initialComponent],
    };
    const updatedResponse: ShotMunitionResponse = {
      calibryCalculation: { status: 'CALCULATING' },
      munitionData: [
        {
          componentId: 'f164dc7c-95b5-4527-a638-579bac4a15c6',
          conditioningData: {
            programmedTemperature: 26.75,
            observations: 'Remote observation must not replace draft',
          },
        },
      ],
    };
    const fetchSpy = vi.spyOn(shotMunitionService, 'fetchShotMunition').mockResolvedValue(updatedResponse);

    store.setFireTrialId(fireTrialId);
    store.updateMunitionIntroductionSelector({ serie: seriesId, disparo: shotId });
    store.loadMunitionIntroductionRemoteResponse(initialResponse, 'granada-01');
    fixture.componentInstance['selectorFormModel'].set({ serie: seriesId, disparo: shotId });
    fixture.componentInstance['activeTab'].set('acondicionamiento');
    fixture.detectChanges();

    const conditioningTab = fixture.componentInstance.acondTab();
    if (!conditioningTab) throw new Error('Acondicionamiento tab not rendered');
    conditioningTab.applyData(store.munitionIntroduction().acondicionamiento);
    conditioningTab.observacionesField.set('Unsaved local draft');

    executionStateService.executionStateResource.set({
      status: 'ACTIVE',
      activeSeriesId: null,
      activeShotId: null,
      updatedAt: '2026-12-17T10:00:00Z',
    });
    TestBed.tick();
    expect(fetchSpy).not.toHaveBeenCalled();

    executionStateService.executionStateResource.set({
      status: 'ACTIVE',
      activeSeriesId: null,
      activeShotId: null,
      updatedAt: '2026-12-17T10:01:00Z',
    });
    TestBed.tick();

    await vi.waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledExactlyOnceWith(fireTrialId, seriesId, shotId);
      expect(store.munitionIntroduction().acondicionamiento.temperaturaCorregida).toBe(26.75);
      expect(store.munitionIntroduction().calibryCalculation?.status).toBe('CALCULATING');
    });
    expect(store.munitionIntroduction().acondicionamiento.observaciones).toBe('Acond granada');
    expect(conditioningTab.observacionesField()).toBe('Unsaved local draft');
    expect(conditioningTab.isDirty()).toBe(true);
    fixture.detectChanges();
    const programmedTemperatureInput = fixture.debugElement.query(
      By.css('input[aria-label="TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.TEMPERATURA_PROGRAMADA_LABEL"]'),
    );
    expect((programmedTemperatureInput.nativeElement as HTMLInputElement).value).toBe(
      conditioningTab.temperaturaCorregidaDisplay(),
    );
    expect(
      store.munitionIntroduction().remoteMunitionResponse?.munitionData[0]?.conditioningData?.programmedTemperature,
    ).toBe(26.75);
  });

  it('does not refresh munition data for execution state changes while another tab is active', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const executionStateService = TestBed.inject(ExecutionStateService);
    const fetchSpy = vi.spyOn(TestBed.inject(ShotMunitionService), 'fetchShotMunition');

    store.setFireTrialId('trial-inactive-tab');
    store.updateMunitionIntroductionSelector({ serie: 'series-1', disparo: 'shot-1' });
    fixture.componentInstance['selectorFormModel'].set({ serie: 'series-1', disparo: 'shot-1' });
    fixture.detectChanges();

    executionStateService.executionStateResource.set({
      status: 'ACTIVE',
      activeSeriesId: null,
      activeShotId: null,
      updatedAt: '2026-12-17T10:00:00Z',
    });
    TestBed.tick();
    executionStateService.executionStateResource.set({
      status: 'ACTIVE',
      activeSeriesId: null,
      activeShotId: null,
      updatedAt: '2026-12-17T10:01:00Z',
    });
    TestBed.tick();

    expect(fixture.componentInstance['activeTab']()).toBe('identificacion');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('fills missing batch from available warehouse stock matching denomination', async () => {
    const { fixture } = await renderWidget();
    const execService = TestBed.inject(ShotMunitionService);
    const store = TestBed.inject(ExecutionStore);
    const responseWithoutBatch: ShotMunitionResponse = {
      munitionData: [
        {
          componentId: 'granada-01',
          identificationData: { denominationId: 'den-01', batch: null },
        },
      ],
    };

    const httpMock = TestBed.inject(HttpTestingController);
    vi.spyOn(execService, 'fetchShotMunition').mockResolvedValue(responseWithoutBatch);
    store.setFireTrialId('trial-123');

    fixture.componentInstance.onSerieSelected('funcionamiento-1');
    fixture.componentInstance.onDisparoSelected(VALID_SHOT_UUID);

    await vi.waitFor(() => {
      expect(fixture.componentInstance.identTab()?.identFormModel().denominacion).toBe('den-01');
    });

    for (let i = 0; i < 4; i++) {
      await Promise.resolve();
      TestBed.tick();
      httpMock
        .match((r) => r.url.includes('/stock'))
        .forEach((req) =>
          req.flush({
            items: [
              { denomination: { id: 'den-other' }, batch: 'LOT-OTHER' },
              { denomination: { id: 'den-01' }, batch: 'LOT-MATCHED' },
              { denomination: { id: 'den-01' }, batch: 'LOT-MATCHED-2' },
            ],
          }),
        );
    }

    const optionValues = fixture.componentInstance
      .identTab()
      ?.filteredLoteOptions()
      .map((option) => option.value);
    expect(optionValues).toEqual(expect.arrayContaining(['LOT-MATCHED', 'LOT-MATCHED-2']));
    expect(store.munitionIntroduction().identificacion.lote).toBeNull();
  });

  it('setCurrentShot selects active shot from store and triggers load', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const execService = TestBed.inject(ShotMunitionService);

    vi.spyOn(execService, 'fetchShotMunition').mockResolvedValue(mockMunitionResponse);
    store.setFireTrialId('trial-123');

    fixture.componentInstance.setCurrentShot();

    expect(fixture.componentInstance['selectorFormModel']().serie).toBe(store.activeSerieId());
    expect(fixture.componentInstance['selectorFormModel']().disparo).toBe(store.activeShotId());
  });

  it('keeps unsaved component and balance drafts when switching components', async () => {
    const { fixture } = await renderWidget();
    const execService = TestBed.inject(ShotMunitionService);
    const store = TestBed.inject(ExecutionStore);

    vi.spyOn(execService, 'fetchShotMunition').mockResolvedValue(mockMunitionResponse);
    store.setFireTrialId('trial-123');

    fixture.componentInstance.onSerieSelected('funcionamiento-1');
    fixture.componentInstance.onDisparoSelected(VALID_SHOT_UUID);

    await vi.waitFor(() => {
      expect(execService.fetchShotMunition).toHaveBeenCalled();
    });

    // 1. Initial component is granada-01
    expect(store.munitionIntroduction().selectedComponentId).toBe('granada-01');
    expect(fixture.componentInstance.identTab()?.identFormModel().componente).toBe('granada-01');
    expect(fixture.componentInstance.identTab()?.identFormModel().denominacion).toBe('den-01');
    expect(fixture.componentInstance.pesosTab()?.weightFormModel().balance).toBe('bal-01');
    expect(fixture.componentInstance.pesosTab()?.weightField()?.value).toBe('43.5');

    // 2. User edits without saving
    fixture.componentInstance.pesosTab()?.weightField.set({ value: '999', unit: 'g' });
    expect(fixture.componentInstance.pesosTab()?.isDirty()).toBe(true);

    // 3. User changes component to espoleta-01
    fixture.componentInstance.onComponentChange('espoleta-01');

    // 4. Shows fields for espoleta-01 and balance reset
    expect(store.munitionIntroduction().selectedComponentId).toBe('espoleta-01');
    expect(fixture.componentInstance.identTab()?.identFormModel().componente).toBe('espoleta-01');
    expect(fixture.componentInstance.identTab()?.identFormModel().denominacion).toBe('den-02');
    expect(fixture.componentInstance.pesosTab()?.weightFormModel().balance).toBe('bal-01');
    expect(fixture.componentInstance.pesosTab()?.weightField()?.value).toBe('520');
    expect(fixture.componentInstance.pesosTab()?.isDirty()).toBe(false);

    // 5. User switches back to granada-01 without saving -> in-memory edit remains available.
    fixture.componentInstance.onComponentChange('granada-01');
    expect(fixture.componentInstance.pesosTab()?.weightField()?.value).toBe('999');
    expect(fixture.componentInstance.formState().dirty).toBe(true);
  });

  it('sends all component drafts in the supported munition array request', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const service = TestBed.inject(ShotMunitionService);
    const response: ShotMunitionResponse = {
      munitionData: [
        { componentId: 'component-a', identificationData: { batch: 'A' }, weightData: [], conditioningData: null },
        { componentId: 'component-b', identificationData: { batch: 'B' }, weightData: [], conditioningData: null },
      ],
    };
    const updateSpy = vi.spyOn(service, 'updateShotMunition').mockResolvedValue(response);
    store.setFireTrialId('trial-123');
    store.setOptimisticActiveShot('series-1', 'shot-1');
    store.updateMunitionIntroductionSelector({ serie: 'series-1', disparo: 'shot-1' });
    store.loadMunitionIntroductionRemoteResponse(response, 'component-a');
    fixture.componentInstance['selectorFormModel'].set({ serie: 'series-1', disparo: 'shot-1' });
    fixture.detectChanges();

    const identificationTab = fixture.componentInstance.identTab();
    if (!identificationTab) throw new Error('Identification tab is missing');
    identificationTab.observacionesField.set('Draft A');
    fixture.componentInstance.onComponentChange('component-b');
    const componentBTab = fixture.componentInstance.identTab();
    if (!componentBTab) throw new Error('Identification tab is missing after switching component');
    componentBTab.observacionesField.set('Draft B');
    fixture.componentInstance.onComponentChange('component-a');
    expect(fixture.componentInstance.identTab()?.observacionesField()).toBe('Draft A');

    await fixture.componentInstance.saveForm();

    const payload = updateSpy.mock.calls[0]?.[3];
    expect(payload?.components).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          componentId: 'component-a',
          identificationData: expect.objectContaining({ observations: 'Draft A' }),
        }),
        expect.objectContaining({
          componentId: 'component-b',
          identificationData: expect.objectContaining({ observations: 'Draft B' }),
        }),
      ]),
    );
  });

  it('keeps balance options empty across components when no balance equipment is selected', async () => {
    const { fixture } = await renderWidget();
    const execService = TestBed.inject(ShotMunitionService);
    const store = TestBed.inject(ExecutionStore);

    vi.spyOn(execService, 'fetchShotMunition').mockResolvedValue(mockMunitionResponse);
    store.setFireTrialId('trial-123');

    fixture.componentInstance.onSerieSelected('funcionamiento-1');
    fixture.componentInstance.onDisparoSelected(VALID_SHOT_UUID);

    await vi.waitFor(() => {
      expect(execService.fetchShotMunition).toHaveBeenCalled();
    });
    TestBed.tick();
    const balanceItemsRequest = TestBed.inject(HttpTestingController).expectOne(
      (request) =>
        request.url.includes('/equipment/items') && request.params.get('categoryId') === EquipmentTypeEnum.BALANCE,
    );
    balanceItemsRequest.flush({
      totalElements: 2,
      items: [
        { id: 21031, denominationName: 'Balance 500g', tag: 'BAL-01' },
        { id: 21032, denominationName: 'Balance 2kg', tag: 'BAL-02' },
      ],
    });
    await vi.waitFor(() => {
      TestBed.tick();
      expect(fixture.componentInstance.pesosTab()?.balanceOptions()).toEqual([]);
    });

    const granadaOptions = fixture.componentInstance.pesosTab()?.balanceOptions();
    expect(granadaOptions).toEqual([]);

    fixture.componentInstance.onComponentChange('espoleta-01');

    const espoletaOptions = fixture.componentInstance.pesosTab()?.balanceOptions();
    expect(espoletaOptions).toEqual([]);
    expect(fixture.componentInstance.pesosTab()?.weightFormModel().balance).toBe('bal-01');
  });

  it('does not mark form as dirty or touched when merely selecting a different balance', async () => {
    const { fixture } = await renderWidget();
    const execService = TestBed.inject(ShotMunitionService);
    const store = TestBed.inject(ExecutionStore);

    vi.spyOn(execService, 'fetchShotMunition').mockResolvedValue(mockMunitionResponse);
    store.setFireTrialId('trial-123');

    fixture.componentInstance.onSerieSelected('funcionamiento-1');
    fixture.componentInstance.onDisparoSelected(VALID_SHOT_UUID);

    await vi.waitFor(() => {
      expect(execService.fetchShotMunition).toHaveBeenCalled();
    });

    const pesosTab = fixture.componentInstance.pesosTab();
    expect(pesosTab).toBeDefined();
    if (!pesosTab) throw new Error('pesosTab not rendered');
    expect(pesosTab.weightFormModel().balance).toBe('bal-01');
    expect(fixture.componentInstance.formState().dirty).toBe(false);
    expect(fixture.componentInstance.formState().touched).toBe(false);

    // Switch balance to bal-02
    pesosTab.onBalanceChange('bal-02');

    expect(pesosTab.weightFormModel().balance).toBe('bal-02');
    expect(pesosTab.weightField()?.value).toBe('43.6');
    expect(pesosTab.isDirty()).toBe(false);
    expect(fixture.componentInstance.formState().dirty).toBe(false);
    expect(fixture.componentInstance.formState().touched).toBe(false);
  });

  it('keeps component drafts dirty across balance and component switches', async () => {
    const { fixture } = await renderWidget();
    const execService = TestBed.inject(ShotMunitionService);
    const store = TestBed.inject(ExecutionStore);

    vi.spyOn(execService, 'fetchShotMunition').mockResolvedValue(mockMunitionResponse);
    store.setFireTrialId('trial-123');

    fixture.componentInstance.onSerieSelected('funcionamiento-1');
    fixture.componentInstance.onDisparoSelected(VALID_SHOT_UUID);

    await vi.waitFor(() => {
      expect(execService.fetchShotMunition).toHaveBeenCalled();
    });

    const pesosTab = fixture.componentInstance.pesosTab();
    expect(pesosTab).toBeDefined();
    if (!pesosTab) throw new Error('pesosTab not rendered');

    // 1. Edit bal-01
    pesosTab.weightField.set({ value: '99', unit: 'g' });
    expect(pesosTab.isDirty()).toBe(true);
    expect(fixture.componentInstance.formState().dirty).toBe(true);

    // 2. Switch to bal-02: bal-01 edits saved in memory, form remains dirty
    pesosTab.onBalanceChange('bal-02');
    expect(pesosTab.isDirty()).toBe(true);
    expect(pesosTab.weightField()?.value).toBe('43.6');

    // 3. Edit bal-02 as well
    pesosTab.weightField.set({ value: '100', unit: 'g' });
    expect(pesosTab.isDirty()).toBe(true);

    // 4. Switch back to bal-01: retrieves 99 from memory
    pesosTab.onBalanceChange('bal-01');
    expect(pesosTab.weightField()?.value).toBe('99');

    // 5. Change component to espoleta-01: show its data without discarding granada draft.
    fixture.componentInstance.onComponentChange('espoleta-01');

    expect(store.munitionIntroduction().selectedComponentId).toBe('espoleta-01');
    expect(pesosTab.weightFormModel().balance).toBe('bal-01');
    expect(pesosTab.weightField()?.value).toBe('520');
    expect(pesosTab.isDirty()).toBe(false);
    expect(fixture.componentInstance.formState().dirty).toBe(true);
    expect(fixture.componentInstance.formState().touched).toBe(false);
  });

  it('uses Planning for component options but execution GET for identification values', async () => {
    const { fixture } = await renderWidget();
    const execService = TestBed.inject(ShotMunitionService);
    const store = TestBed.inject(ExecutionStore);
    const httpMock = TestBed.inject(HttpTestingController);

    vi.spyOn(execService, 'fetchShotMunition').mockResolvedValue({ munitionData: [] });

    const flushData = {
      types: [
        { id: 'type-do', name: 'Disparo Organizado', category: 'MUNITION' },
        { id: 'type-esp', name: 'Espoleta', category: 'MUNITION_COMPONENT' },
        { id: 'type-gm', name: 'Granada mortero', category: 'MUNITION' },
      ],
      planning: {
        series: [
          {
            seriesId: 'serie-inicial',
            configurations: [
              {
                id: 'config-do',
                seriesId: 'serie-inicial',
                munitionTypeId: 'type-do',
                denomination: {
                  id: 'denom-do',
                  name: 'Disparo Organizado 155mm',
                  batch: 'LOT-DO-001',
                  clientNumber: 'DO-001',
                },
                components: [
                  {
                    id: 'comp-esp',
                    componentTypeId: 'type-esp',
                    denomination: { id: 'denom-esp', name: 'Espoleta 4AP', batch: 'LOT-ESP-002', clientNumber: '34' },
                  },
                ],
              },
            ],
          },
          {
            seriesId: 'serie-aseguramiento',
            configurations: [
              {
                id: 'config-gm',
                seriesId: 'serie-aseguramiento',
                munitionTypeId: 'type-gm',
                denomination: {
                  id: 'denom-gm',
                  name: 'Granada mortero 81 mm HC',
                  batch: 'LOT-GM-003',
                  clientNumber: 'GM-001',
                },
              },
            ],
          },
        ],
      },
      denominations: [
        { id: 'denom-do', name: 'Disparo Organizado 155mm', componentTypeId: 'type-do' },
        { id: 'denom-esp', name: 'Espoleta 4AP', componentTypeId: 'type-esp' },
        { id: 'denom-gm', name: 'Granada mortero 81 mm HC', componentTypeId: 'type-gm' },
      ],
    };

    store.setFireTrialId('trial-123');

    for (let i = 0; i < 4; i++) {
      await Promise.resolve();
      TestBed.tick();
      httpMock.match((r) => r.url.includes('/munition-types')).forEach((r) => r.flush({ items: flushData.types }));
      httpMock.match((r) => r.url.includes('planning/munitions')).forEach((r) => r.flush(flushData.planning));
      httpMock
        .match((r) => r.url.includes('/denominations'))
        .forEach((r) => r.flush({ items: flushData.denominations }));
    }

    // 1. Select initial series: Planning supplies component labels and categories only.
    fixture.componentInstance.onSerieSelected('serie-inicial');

    for (let i = 0; i < 4; i++) {
      await Promise.resolve();
      TestBed.tick();
    }

    expect(fixture.componentInstance['componenteOptions']()).toHaveLength(2);
    expect(fixture.componentInstance['componenteOptions']().map((c) => c.label)).toEqual([
      'Disparo Organizado',
      'Espoleta',
    ]);

    expect(fixture.componentInstance.identTab()?.identFormModel().componente).toBe('type-do');
    expect(fixture.componentInstance.identTab()?.identFormModel().denominacion).toBeNull();
    expect(fixture.componentInstance.identTab()?.identFormModel().lote).toBeNull();
    expect(fixture.componentInstance.identTab()?.numeroClienteField()).toBeNull();

    // 2. Changing component does not seed identification fields from Planning.
    fixture.componentInstance.onComponentChange('type-esp');

    expect(fixture.componentInstance.identTab()?.identFormModel().componente).toBe('type-esp');
    expect(fixture.componentInstance.identTab()?.identFormModel().denominacion).toBeNull();
    expect(fixture.componentInstance.identTab()?.identFormModel().lote).toBeNull();
    expect(fixture.componentInstance.identTab()?.numeroClienteField()).toBeNull();

    store.loadMunitionIntroductionRemoteResponse(
      {
        munitionData: [
          {
            componentId: 'type-esp',
            identificationData: { clientNumber: '2345' },
            weightData: [],
            conditioningData: null,
          },
        ],
      },
      'type-esp',
    );
    fixture.componentInstance.onComponentChange('type-esp');
    expect(fixture.componentInstance.identTab()?.numeroClienteField()).toBe('2345');

    // 3. Select assurance series: Planning still scopes the available components.
    fixture.componentInstance.onSerieSelected('serie-aseguramiento');

    for (let i = 0; i < 4; i++) {
      await Promise.resolve();
      TestBed.tick();
    }

    expect(fixture.componentInstance['componenteOptions']()).toHaveLength(1);
    expect(fixture.componentInstance['componenteOptions']()[0].label).toBe('Granada mortero');

    expect(fixture.componentInstance.identTab()?.identFormModel().componente).toBe('type-gm');
    expect(fixture.componentInstance.identTab()?.identFormModel().denominacion).toBeNull();
    expect(fixture.componentInstance.identTab()?.identFormModel().lote).toBeNull();
    expect(fixture.componentInstance.identTab()?.numeroClienteField()).toBeNull();
  });

  it('loads and displays all denominations for component when planning specifies component without denomination', async () => {
    const { fixture } = await renderWidget();
    const execService = TestBed.inject(ShotMunitionService);
    const store = TestBed.inject(ExecutionStore);
    const httpMock = TestBed.inject(HttpTestingController);

    vi.spyOn(execService, 'fetchShotMunition').mockResolvedValue({ munitionData: [] });

    const flushDataUnassigned = {
      types: [{ id: 'type-esp', name: 'Espoleta', category: 'MUNITION_COMPONENT' }],
      planning: {
        series: [
          {
            seriesId: 'serie-unassigned',
            configurations: [
              {
                id: 'config-unassigned',
                seriesId: 'serie-unassigned',
                munitionTypeId: 'type-esp',
              },
            ],
          },
        ],
      },
      stockItems: [
        {
          id: 'stock-wh-1',
          munitionType: { id: 'type-esp', name: 'Espoleta' },
          denomination: { id: 'denom-wh-1', name: 'Espoleta M578' },
          batch: 'LOT-WH-1',
        },
        {
          id: 'stock-wh-2',
          munitionType: { id: 'type-esp', name: 'Espoleta' },
          denomination: { id: 'denom-wh-2', name: 'Espoleta 4AP' },
          batch: 'LOT-WH-2',
        },
      ],
    };

    store.setFireTrialId('trial-unassigned-denom');
    fixture.componentInstance.onSerieSelected('serie-unassigned');
    fixture.componentInstance.onDisparoSelected('shot-unassigned');

    for (let i = 0; i < 6; i++) {
      await Promise.resolve();
      TestBed.tick();
      httpMock
        .match((r) => r.url.includes('/munition-types'))
        .forEach((r) => r.flush({ items: flushDataUnassigned.types }));
      httpMock.match((r) => r.url.includes('planning/munitions')).forEach((r) => r.flush(flushDataUnassigned.planning));
      httpMock
        .match((r) => r.url.endsWith('/fire-trials') && r.params.get('trialNumber') === '034A/25')
        .forEach((r) =>
          r.flush({
            page: 1,
            pageSize: 200,
            totalElements: 1,
            items: [{ id: 'trial-unassigned-denom', trialNumber: '034A/25' }],
          }),
        );
      httpMock
        .match((r) => r.url.includes('/warehouse/stock'))
        .forEach((r) =>
          r.flush({
            page: 1,
            pageSize: 200,
            totalElements: flushDataUnassigned.stockItems.length,
            items: flushDataUnassigned.stockItems,
          }),
        );
    }

    const identTab = fixture.componentInstance.identTab();
    expect(identTab).toBeDefined();

    // Component is set to Espoleta
    expect(identTab?.identFormModel().componente).toBe('type-esp');

    // Denomination is not preselected because planning did not inform it
    expect(identTab?.identFormModel().denominacion).toBeNull();

    // All warehouse denominations for this component type are loaded in options
    const filteredDenoms = identTab?.filteredDenominacionOptions() ?? [];
    expect(filteredDenoms).toHaveLength(2);
    expect(filteredDenoms.map((d) => d.value)).toEqual(['denom-wh-1', 'denom-wh-2']);
    expect(filteredDenoms.map((d) => d.label)).toEqual(['Espoleta M578', 'Espoleta 4AP']);

    store.loadMunitionIntroductionRemoteResponse(
      {
        munitionData: [
          {
            componentId: 'type-esp',
            identificationData: { denominationId: 'denom-wh-2' },
            weightData: [],
            conditioningData: null,
          },
        ],
      },
      'type-esp',
    );
    fixture.componentInstance.onComponentChange('type-esp');

    // A denomination already received for this component takes precedence over empty planning data.
    expect(identTab?.identFormModel().denominacion).toBe('denom-wh-2');

    // User selects one denomination
    identTab?.identFormModel.update((m) => ({ ...m, denominacion: 'denom-wh-1' }));
    identTab?.onDenominacionChange('denom-wh-1');
    expect(identTab?.identFormModel().denominacion).toBe('denom-wh-1');

    for (let i = 0; i < 4; i++) {
      await Promise.resolve();
      TestBed.tick();
      httpMock
        .match((r) => r.url.includes('/stock'))
        .forEach((r) =>
          r.flush({
            items: [
              { denomination: { id: 'denom-wh-1' }, batch: 'LOT-WH-1' },
              { denomination: { id: 'denom-wh-1' }, batch: 'LOT-WH-1-2' },
            ],
          }),
        );
    }

    expect(identTab?.filteredLoteOptions().map((o) => o.value)).toEqual(
      expect.arrayContaining(['LOT-WH-1', 'LOT-WH-1-2']),
    );
  });

  it('loads and filters the global warehouse denomination catalog when component has no planning mapping', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const httpMock = TestBed.inject(HttpTestingController);

    store.setFireTrialId('trial-unmapped');
    fixture.componentInstance.onSerieSelected('serie-1');
    fixture.componentInstance.onDisparoSelected('shot-1');
    fixture.componentInstance.onComponentChange('type-esp');

    for (let i = 0; i < 6; i++) {
      await Promise.resolve();
      TestBed.tick();
      httpMock
        .match((r) => r.url.endsWith('/fire-trials') && r.params.get('trialNumber') === '034A/25')
        .forEach((r) =>
          r.flush({
            page: 1,
            pageSize: 200,
            totalElements: 1,
            items: [{ id: 'trial-unmapped', trialNumber: '034A/25' }],
          }),
        );
      httpMock
        .match((r) => r.url.includes('/warehouse/stock'))
        .forEach((r) =>
          r.flush({
            page: 1,
            pageSize: 200,
            totalElements: 2,
            items: [
              {
                id: 'stock-esp-1',
                denomination: { id: 'denom-esp-1', name: 'Espoleta M578' },
                munitionType: { id: 'type-esp', name: 'Espoleta' },
                batch: 'LOT-ESP-1',
              },
              {
                id: 'stock-gr-1',
                denomination: { id: 'denom-gr-1', name: 'Granada M107' },
                munitionType: { id: 'type-gr', name: 'Granada' },
                batch: 'LOT-GR-1',
              },
            ],
          }),
        );
    }

    expect(fixture.componentInstance.identTab()?.filteredDenominacionOptions()).toHaveLength(1);
    expect(store.munitionIntroduction().identificacion.componente).toBe('type-esp');
    expect(
      fixture.componentInstance
        .identTab()
        ?.filteredDenominacionOptions()
        .map((option) => option.value),
    ).toEqual(['denom-esp-1']);
  });

  it('does not display modo funcionamiento or graduacion de espoleta when active component is a projectile', async () => {
    const { fixture } = await renderWidget();
    fixture.componentInstance.onComponentChange('granada-01');
    fixture.detectChanges();

    const identTab = fixture.componentInstance.identTab();
    expect(identTab?.isProyectil()).toBe(true);
    expect(identTab?.isEspoleta()).toBe(false);

    const el = fixture.nativeElement as HTMLElement;
    expect(el).not.toHaveTextContent('TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.MODO_FUNCIONAMIENTO_LABEL');
    expect(el).not.toHaveTextContent('TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.GRADUACION_ESPOLETA_LABEL');
  });

  it('hydrates fuse identification from execution GET instead of planning conditions', async () => {
    const mockConditionsService = {
      conditionsResource: {
        value: signal({
          series: [
            {
              seriesId: 'calentamiento',
              shots: [
                {
                  shotId: 'disparo-1',
                  fuseWorkingModeId: 'tiempo',
                  fuseGraduation: 7.25,
                },
              ],
            },
          ],
        }),
      },
      load: vi.fn(),
      reload: vi.fn(),
    };

    const { fixture } = await renderWidget('test-widget', [
      { provide: PlanningConditionsService, useValue: mockConditionsService },
    ]);

    const store = TestBed.inject(ExecutionStore);
    store.updateMunitionIntroductionSelector({ serie: 'calentamiento', disparo: 'disparo-1' });
    store.loadMunitionIntroductionRemoteResponse(
      {
        munitionData: [
          {
            componentId: 'espoleta-01',
            identificationData: { fuseWorkingModeId: 'execution-mode', fuseGraduation: 6.5 },
          },
        ],
      },
      'espoleta-01',
    );
    fixture.componentInstance.onSerieSelected('calentamiento');
    fixture.componentInstance.onDisparoSelected('disparo-1');
    fixture.componentInstance.onComponentChange('espoleta-01');
    fixture.detectChanges();

    const identTab = fixture.componentInstance.identTab();
    expect(identTab?.isEspoleta()).toBe(true);
    expect(identTab?.plannedModoFuncionamiento()).toBeNull();
    expect(identTab?.plannedGraduacionEspoleta()).toBeNull();
    expect(identTab?.identFormModel().modoFuncionamiento).toBe('execution-mode');
    expect(identTab?.graduacionEspoletaField()).toEqual({ value: '6.5', unit: 's' });
  });

  it('waits for real shot UUIDs before loading munition and does not call with mocked shot ID', async () => {
    const { fixture } = await renderWidget();
    const execService = TestBed.inject(ShotMunitionService);
    const store = TestBed.inject(ExecutionStore);
    const fetchSpy = vi.spyOn(execService, 'fetchShotMunition').mockResolvedValue(mockMunitionResponse);

    store.setFireTrialId('39a1ad65-f27c-4629-af94-5dbd711197ed');
    fixture.detectChanges();

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(fixture.componentInstance['serieOptions']()).toEqual([]);
    expect(fixture.componentInstance['disparoOptions']()).toEqual([]);

    const seriesId = 'e73f5270-b09d-4b85-8ce5-1570bd3d2db1';
    const shotId = 'fbcb0883-a4d8-4b36-a104-2a3d42d3c061';
    store.setOptimisticActiveShot(seriesId, shotId);

    await vi.waitFor(() =>
      expect(fetchSpy).toHaveBeenCalledExactlyOnceWith('39a1ad65-f27c-4629-af94-5dbd711197ed', seriesId, shotId),
    );
  });
});
