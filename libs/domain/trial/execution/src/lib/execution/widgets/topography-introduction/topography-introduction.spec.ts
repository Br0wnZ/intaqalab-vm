/* eslint-disable @typescript-eslint/no-empty-function */
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideTestingEnvironment } from '@intaqalab/config';
import { type TrialCreateModifyForm, TrialStatus } from '@intaqalab/models';
import { patchState } from '@ngrx/signals';
import { unprotected } from '@ngrx/signals/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ExecutionStore } from '../../../+state/execution.store';
import { EquipmentSelectionService, ShotTopographyService } from '../../../data-access';
import { ExecutionService } from '../../../services/execution.service';
import { EquipmentTypeEnum } from '../../models';
import { WidgetStateService } from '../../services/widget-state.service';
import { TopographyIntroductionWidget } from './topography-introduction';

const mockWidgetStateService = {
  updateWidgetFormState: () => {},
  addWidget: () => {},
  placedWidgets: () => [],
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

describe('TopographyIntroductionWidget', () => {
  afterEach(() => vi.restoreAllMocks());

  const renderWidget = async (widgetId = 'test-widget') => {
    const view = await render(TopographyIntroductionWidget, {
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

  it('renders without errors', async () => {
    await renderWidget();
    expect(
      screen.getByRole('heading', {
        level: 3,
        name: 'TRIAL_EXECUTION.WIDGETS.TOPOGRAPHY_INTRODUCTION.TITLE',
      }),
    ).toBeInTheDocument();
  });

  it('only offers chronometers returned by equipment selection and removes duplicates', async () => {
    vi.spyOn(EquipmentSelectionService.prototype, 'loadEquipmentItemsByCategories').mockResolvedValue({
      [EquipmentTypeEnum.CHRONOMETER]: [
        { id: '101', label: 'Assigned chronometer' },
        { id: '102', label: 'Unassigned chronometer' },
      ],
    });
    const { fixture } = await renderWidget();
    TestBed.inject(ExecutionService).equipmentSelectorResource.set([
      {
        measurementGroup: 'TIME',
        selections: [
          { categoryId: EquipmentTypeEnum.CHRONOMETER, equipmentItemId: 101 },
          { categoryId: EquipmentTypeEnum.CHRONOMETER, equipmentItemId: 101 },
          { categoryId: EquipmentTypeEnum.BALANCE, equipmentItemId: 103 },
        ],
      },
    ]);
    fixture.detectChanges();

    expect(fixture.componentInstance['equipoOptions']()).toEqual([{ value: '101', label: 'Assigned chronometer' }]);
  });

  it('does not offer catalog or stored equipment when equipment selection is empty', async () => {
    vi.spyOn(EquipmentSelectionService.prototype, 'loadEquipmentItemsByCategories').mockResolvedValue({
      [EquipmentTypeEnum.CHRONOMETER]: [{ id: '101', label: 'Catalog chronometer' }],
    });
    const { fixture } = await renderWidget();
    TestBed.inject(ExecutionStore).updateTopographyIntroduction({
      equipoOptions: [{ value: 'legacy', label: 'Stored chronometer' }],
    });
    TestBed.inject(ExecutionService).equipmentSelectorResource.set([]);
    fixture.detectChanges();

    expect(fixture.componentInstance['equipoOptions']()).toEqual([]);
  });

  it('offers no equipment when selection contains no chronometers', async () => {
    const { fixture } = await renderWidget();
    TestBed.inject(ExecutionService).equipmentSelectorResource.set([
      {
        measurementGroup: 'WEIGHT',
        selections: [{ categoryId: EquipmentTypeEnum.BALANCE, equipmentItemId: 103 }],
      },
    ]);
    fixture.detectChanges();

    expect(fixture.componentInstance['equipoOptions']()).toEqual([]);
  });

  it('formState starts clean (not dirty)', async () => {
    const { fixture } = await renderWidget();
    expect(fixture.componentInstance.formState().dirty).toBe(false);
    expect(fixture.componentInstance.formState().widgetId).toBe('test-widget');
  });

  it('allows typing a flight time and keeps its value after blur', async () => {
    const user = userEvent.setup();
    const { fixture } = await renderWidget();
    fixture.componentInstance.onSerieSelected('series-1');
    fixture.componentInstance.onDisparoSelected('shot-1');
    fixture.detectChanges();

    const flightTime = screen.getByRole('textbox', {
      name: 'TRIAL_EXECUTION.WIDGETS.TOPOGRAPHY_INTRODUCTION.TIEMPO_VUELO_LABEL',
    });

    await user.clear(flightTime);
    await user.type(flightTime, '12');
    await user.tab();

    expect(flightTime).toHaveValue('12');
    expect(fixture.componentInstance['tiempoVueloField']()).toEqual({ value: 12, unit: 's' });
  });

  it('saveForm persists data to the store', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    fixture.componentInstance.onSerieSelected('series-1');
    fixture.componentInstance.onDisparoSelected('shot-1');
    fixture.detectChanges();

    fixture.componentInstance['tiempoVueloField'].set({ value: 12.5, unit: 's' });
    await fixture.componentInstance.saveForm();
    expect(store.topographyIntroduction().tiempoVuelo).toBe(12.5);
  });

  it('resetForm restores values from the store', async () => {
    const { fixture } = await renderWidget();
    fixture.componentInstance.resetForm();
    const stored = TestBed.inject(ExecutionStore).topographyIntroduction();
    expect(fixture.componentInstance['formModel']().serie).toBe(stored.serie);
    expect(fixture.componentInstance['formModel']().equipo).toBe(stored.equipo);
  });

  it('setCurrentShot copies activeSerieId/activeShotId from the store', async () => {
    const { fixture } = await renderWidget();
    fixture.componentInstance.setCurrentShot();
    expect(fixture.componentInstance['formModel']().serie).toBeNull();
    expect(fixture.componentInstance['formModel']().disparo).toBeNull();
  });

  it('calls fetchShotTopography on selection when trialId, serie and shot are present', async () => {
    const { fixture } = await renderWidget();
    const execService = TestBed.inject(ShotTopographyService);
    const store = TestBed.inject(ExecutionStore);
    const fetchSpy = vi.spyOn(execService, 'fetchShotTopography').mockResolvedValue({
      topographyData: {
        chronometerId: 'chrono-1',
        flightTime: 12.5,
      },
    });

    store.setFireTrialId('trial-123');
    fixture.componentInstance.onSerieSelected('s-1');
    fixture.componentInstance.onDisparoSelected('d-1');

    await vi.waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith('trial-123', 's-1', 'd-1');
    });
  });

  it('keeps unsaved values per chronometer and sends only selected configuration', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const service = TestBed.inject(ShotTopographyService);
    vi.spyOn(service, 'fetchShotTopography').mockResolvedValue({
      topographyData: { chronometerId: '101', flightTime: 12.5 },
    });
    const updateSpy = vi.spyOn(service, 'updateShotTopography').mockResolvedValue({
      topographyData: { chronometerId: '102', flightTime: 20 },
    });

    store.setFireTrialId('trial-123');
    store.setOptimisticActiveShot('series-1', 'shot-1');
    fixture.componentInstance['formModel'].set({ serie: 'series-1', disparo: 'shot-1', equipo: null });
    fixture.componentInstance.onDisparoSelected('shot-1');
    await vi.waitFor(() =>
      expect(fixture.componentInstance['tiempoVueloField']()).toEqual({ value: '12.5', unit: 's' }),
    );

    fixture.componentInstance.onEquipmentSelected('102');
    expect(fixture.componentInstance['tiempoVueloField']()).toBeNull();
    fixture.componentInstance.onFlightTimeChange({ value: '20', unit: 's' });

    fixture.componentInstance.onEquipmentSelected('101');
    expect(fixture.componentInstance['tiempoVueloField']()).toEqual({ value: '12.5', unit: 's' });
    fixture.componentInstance.onEquipmentSelected('102');
    expect(fixture.componentInstance['tiempoVueloField']()).toEqual({ value: '20', unit: 's' });

    await fixture.componentInstance.saveForm();
    expect(updateSpy).toHaveBeenCalledWith(
      'trial-123',
      'series-1',
      'shot-1',
      expect.objectContaining({ chronometerId: 102, flightTime: 20 }),
    );
  });
});
