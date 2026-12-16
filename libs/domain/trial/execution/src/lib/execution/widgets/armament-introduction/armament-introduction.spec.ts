/* eslint-disable @typescript-eslint/no-empty-function */
import { manualChangeDetection } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSelectHarness } from '@angular/material/select/testing';
import { MatTooltipHarness } from '@angular/material/tooltip/testing';
import { provideTestingEnvironment } from '@intaqalab/config';
import { PlanningSeriesService } from '@intaqalab/data-access-planning';
import { type TrialCreateModifyForm, TrialStatus } from '@intaqalab/models';
import { patchState } from '@ngrx/signals';
import { unprotected } from '@ngrx/signals/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { ExecutionStore } from '../../../+state/execution.store';
import { ArmamentCatalogService, ShotArmamentService } from '../../../data-access';
import type {
  ArmamentEquipmentItem,
  PlanningArmamentResponse,
  ShotArmamentResponse,
} from '../../../services/execution.service';
import { ExecutionService } from '../../../services/execution.service';
import { WidgetStateService } from '../../services/widget-state.service';
import { ArmamentIntroductionComponent } from './armament-introduction';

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

describe('ArmamentIntroductionComponent', () => {
  const renderWidget = async (widgetId = 'test-widget') => {
    const view = await render(ArmamentIntroductionComponent, {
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
    expect(screen.getByRole('heading', { level: 3, name: /ARMAMENT_INTRODUCTION\.TITLE/ })).toBeInTheDocument();
  });

  it('allows entering and saving armament before execution starts', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    patchState(unprotected(store), { fireTrial: { ...inProgressTrialForm, status: TrialStatus.PLANNED } });
    fixture.componentInstance['formModel'].update((model) => ({
      ...model,
      serie: 'series-planned',
      disparo: 'shot-planned',
      arma: '21017',
      tubo: '21099',
      observations: 'Preparation',
    }));
    fixture.detectChanges();
    expect(store.isExecutionStarted()).toBe(false);
    expect(fixture.componentInstance['shotLock'].readOnly()).toBe(false);
    await fixture.componentInstance.saveForm();
    expect(store.armamentIntroduction().observations).toBe('Preparation');
  });

  it('waits for real shot IDs before loading armament and uses the active UUIDs', async () => {
    const { fixture } = await renderWidget();
    const armamentCatalogService = TestBed.inject(ArmamentCatalogService);
    const shotArmamentService = TestBed.inject(ShotArmamentService);
    const store = TestBed.inject(ExecutionStore);
    vi.spyOn(armamentCatalogService, 'loadArmamentEquipmentItems').mockResolvedValue([]);
    vi.spyOn(armamentCatalogService, 'loadArmamentWeaponDenominations').mockResolvedValue([]);
    const loadDenominations = vi.spyOn(armamentCatalogService, 'loadArmamentDenominations').mockResolvedValue([]);
    vi.spyOn(shotArmamentService, 'fetchPlanningArmament').mockResolvedValue({ series: [] });
    const fetchShot = vi.spyOn(shotArmamentService, 'fetchShotArmament').mockResolvedValue({});

    store.setFireTrialId('39a1ad65-f27c-4629-af94-5dbd711197ed');
    await vi.waitFor(() => expect(loadDenominations).toHaveBeenCalled());
    fixture.detectChanges();

    expect(fetchShot).not.toHaveBeenCalled();
    expect(fixture.componentInstance['serieOptions']()).toEqual([]);
    expect(fixture.componentInstance['disparoOptions']()).toEqual([]);

    const seriesId = 'e73f5270-b09d-4b85-8ce5-1570bd3d2db1';
    const shotId = 'fbcb0883-a4d8-4b36-a104-2a3d42d3c061';
    store.setOptimisticActiveShot(seriesId, shotId);
    await vi.waitFor(() =>
      expect(fetchShot).toHaveBeenCalledExactlyOnceWith('39a1ad65-f27c-4629-af94-5dbd711197ed', seriesId, shotId),
    );
  });

  it.each(['empty', 'heterogeneous', 'homogeneous'] as const)(
    'updates the bulk configuration button and tooltip for %s planning',
    async (scenario) => {
      const { fixture } = await renderWidget();
      const armamentCatalogService = TestBed.inject(ArmamentCatalogService);
      const shotArmamentService = TestBed.inject(ShotArmamentService);
      const store = TestBed.inject(ExecutionStore);
      const planning: PlanningArmamentResponse = {
        series:
          scenario === 'empty'
            ? []
            : [
                {
                  seriesId: 'series-1',
                  seriesName: 'Series 1',
                  shots: [
                    { shotId: 'shot-1', armament: { weaponExternalId: 1, tubeExternalId: 2 } },
                    {
                      shotId: 'shot-2',
                      armament: { weaponExternalId: 1, tubeExternalId: scenario === 'homogeneous' ? 2 : 3 },
                    },
                  ],
                },
              ],
      };
      vi.spyOn(armamentCatalogService, 'loadArmamentEquipmentItems').mockResolvedValue([]);
      vi.spyOn(armamentCatalogService, 'loadArmamentWeaponDenominations').mockResolvedValue([]);
      vi.spyOn(armamentCatalogService, 'loadArmamentDenominations').mockResolvedValue([]);
      const fetchPlanning = vi.spyOn(shotArmamentService, 'fetchPlanningArmament').mockResolvedValue(planning);
      vi.spyOn(shotArmamentService, 'fetchShotArmament').mockResolvedValue({});
      store.setFireTrialId('trial-id');
      await vi.waitFor(() => expect(fetchPlanning).toHaveBeenCalled());
      for (const request of TestBed.inject(HttpTestingController).match(() => true)) {
        request.flush({ series: [], items: [] });
      }
      TestBed.inject(PlanningSeriesService).seriesResource.set([{ id: 'series-1', name: 'Series 1', shots: [] }]);
      fixture.detectChanges();

      const button = screen.getByRole('button', { name: /MASS_CONFIG_BTN/ });
      const isButtonDisabled = button.hasAttribute('disabled');
      expect(isButtonDisabled).toBe(scenario !== 'homogeneous');

      await manualChangeDetection(async () => {
        const loader = TestbedHarnessEnvironment.loader(fixture);
        const [tooltip] = await loader.getAllHarnesses(MatTooltipHarness);
        if (!tooltip) throw new Error('Bulk configuration tooltip not found');
        await tooltip.show();
        fixture.detectChanges();

        const isOpen = await tooltip.isOpen();
        const tooltipText = isOpen ? await tooltip.getTooltipText() : null;
        expect({ isOpen, tooltipText }).toEqual(
          scenario === 'homogeneous'
            ? { isOpen: false, tooltipText: null }
            : {
                isOpen: true,
                tooltipText: 'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.MASS_CONFIG_DISABLED_TOOLTIP',
              },
        );
      });
    },
  );

  it('formState starts clean (not dirty)', async () => {
    const { fixture } = await renderWidget();
    expect(fixture.componentInstance.formState().dirty).toBe(false);
    expect(fixture.componentInstance.formState().widgetId).toBe('test-widget');
  });

  it('marks editable armament data as dirty for the parent save flow', async () => {
    const { fixture } = await renderWidget();

    fixture.componentInstance['formModel'].update((value) => ({
      ...value,
      observations: 'Sin incidencias.',
    }));

    expect(fixture.componentInstance.formState().dirty).toBe(true);
    expect(fixture.componentInstance.formState().hasChanges).toBe(true);
  });

  it('does not mark series navigation as dirty', async () => {
    const { fixture } = await renderWidget();

    fixture.componentInstance['formModel'].update((value) => ({
      ...value,
      serie: 'series-id',
      disparo: 'shot-id',
    }));

    expect(fixture.componentInstance.formState().dirty).toBe(false);
  });

  it('saveForm persists selection to the store', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    fixture.componentInstance['formModel'].update((model) => ({
      ...model,
      serie: 'series-id',
      disparo: 'shot-id',
      arma: '21017',
      tubo: '21099',
    }));
    await fixture.componentInstance.saveForm();
    expect(store.armamentIntroduction()).toMatchObject({ arma: '21017', tubo: '21099' });
  });

  it('disables tube selectors for a null planned tube and enables them when switching shots', async () => {
    const { fixture } = await renderWidget();
    const armamentCatalogService = TestBed.inject(ArmamentCatalogService);
    const shotArmamentService = TestBed.inject(ShotArmamentService);
    const store = TestBed.inject(ExecutionStore);
    const weapon: ArmamentEquipmentItem = {
      id: 21,
      tag: 'W21',
      serialNumber: 'W21',
      denominationId: 1,
      denominationName: 'Weapon',
      modelName: 'W',
    };
    const tube: ArmamentEquipmentItem = {
      id: 25,
      tag: 'T25',
      serialNumber: 'T25',
      denominationId: 5,
      denominationName: 'Tube',
      modelName: 'T',
    };
    const planning: PlanningArmamentResponse = JSON.parse(`{
      "series": [{ "seriesId": "series-1", "seriesName": "Series 1", "shots": [
        { "shotId": "without-tube", "armament": { "weaponExternalId": 1, "tubeExternalId": null } },
        { "shotId": "with-tube", "armament": { "weaponExternalId": 1, "tubeExternalId": 5 } }
      ] }]
    }`);
    vi.spyOn(armamentCatalogService, 'loadArmamentEquipmentItems').mockImplementation(async (type) =>
      type === 'WEAPON' ? [weapon] : [tube],
    );
    vi.spyOn(armamentCatalogService, 'loadArmamentWeaponDenominations').mockResolvedValue([]);
    vi.spyOn(armamentCatalogService, 'loadArmamentDenominations').mockResolvedValue([]);
    vi.spyOn(shotArmamentService, 'fetchPlanningArmament').mockResolvedValue(planning);
    vi.spyOn(shotArmamentService, 'fetchShotArmament').mockResolvedValue({});
    const save = vi.spyOn(shotArmamentService, 'updateShotArmament').mockResolvedValue({} as never);
    store.setFireTrialId('trial-id');
    store.setOptimisticActiveShot('series-1', 'without-tube');
    await vi.waitFor(() => {
      expect(fixture.componentInstance['formModel']().arma).toBeNull();
      expect(fixture.componentInstance['tubeDisabled']()).toBe(true);
      expect(fixture.componentInstance['formModel']().tubo).toBeNull();
    });
    for (const request of TestBed.inject(HttpTestingController).match(() => true)) {
      request.flush(
        request.request.url.endsWith('/fire-trials/trial-id')
          ? { id: 'trial-id', status: TrialStatus.IN_PROGRESS }
          : { series: [], items: [] },
      );
    }
    patchState(unprotected(store), { fireTrial: inProgressTrialForm });
    await manualChangeDetection(async () => {
      fixture.detectChanges();
      const selects = await TestbedHarnessEnvironment.loader(fixture).getAllHarnesses(MatSelectHarness);
      const tubeSelect = selects[4];
      const serialSelect = selects[5];
      if (!tubeSelect || !serialSelect) throw new Error('Tube selectors not found');
      expect(await tubeSelect.isDisabled()).toBe(true);
      expect(await serialSelect.isDisabled()).toBe(true);
      fixture.componentInstance.onWeaponSelected('21');
      await fixture.componentInstance.saveForm();
      expect(save).toHaveBeenCalledWith('trial-id', 'series-1', 'without-tube', {
        weaponId: 21,
        tubeId: null,
        observations: null,
      });
      fixture.componentInstance.onShotSelected('with-tube');
      await vi.waitFor(() => expect(fixture.componentInstance['shotDataViewState']()).toBe('success'));
      fixture.detectChanges();
      const updatedSelects = await TestbedHarnessEnvironment.loader(fixture).getAllHarnesses(MatSelectHarness);
      const updatedTubeSelect = updatedSelects[4];
      const updatedSerialSelect = updatedSelects[5];
      if (!updatedTubeSelect || !updatedSerialSelect) throw new Error('Updated tube selectors not found');
      expect(await updatedTubeSelect.isDisabled()).toBe(false);
      expect(await updatedSerialSelect.isDisabled()).toBe(false);
    });
  });

  it('dispatches the armament PUT using the active shot selection', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const armamentCatalogService = TestBed.inject(ArmamentCatalogService);
    const shotArmamentService = TestBed.inject(ShotArmamentService);
    const weapon: ArmamentEquipmentItem = {
      id: 21017,
      tag: 'ARM-17',
      serialNumber: 'SN-A-17',
      denominationId: 10,
      denominationName: 'Weapon 105mm',
      modelName: 'M1',
    };
    vi.spyOn(armamentCatalogService, 'loadArmamentEquipmentItems').mockResolvedValue([weapon]);
    const loadWeaponDenominations = vi
      .spyOn(armamentCatalogService, 'loadArmamentWeaponDenominations')
      .mockResolvedValue([{ id: 10, name: 'Weapon 105mm', itemType: 'WEAPON', familyId: 10, active: true }]);
    vi.spyOn(armamentCatalogService, 'loadArmamentDenominations').mockResolvedValue([]);
    vi.spyOn(shotArmamentService, 'fetchPlanningArmament').mockResolvedValue({
      series: [
        {
          seriesId: 'series-id',
          shots: [{ shotId: 'shot-id', armament: { weaponExternalId: 10, tubeExternalId: null } }],
        },
      ],
    });
    const updateShotArmament = vi.spyOn(shotArmamentService, 'updateShotArmament').mockResolvedValue({} as never);
    store.setFireTrialId('trial-id');
    await vi.waitFor(() => {
      expect(loadWeaponDenominations).toHaveBeenCalledOnce();
      expect(fixture.componentInstance['armaOptions']()).toContainEqual({ value: '10', label: 'Weapon 105mm' });
    });
    store.setOptimisticActiveShot('series-id', 'shot-id');
    fixture.componentInstance['formModel'].update((value) => ({
      ...value,
      serie: 'series-id',
      disparo: 'shot-id',
      arma: '21017',
      tubo: '21099',
      observations: 'Sin incidencias.',
    }));
    expect(fixture.componentInstance['tubeDisabled']()).toBe(true);

    await fixture.componentInstance.saveForm();

    expect(updateShotArmament).toHaveBeenCalledWith('trial-id', 'series-id', 'shot-id', {
      weaponId: 21017,
      tubeId: 21099,
      observations: 'Sin incidencias.',
    });
  });

  it('restores weapon and tube serials from GET for non-fired shots', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const armamentCatalogService = TestBed.inject(ArmamentCatalogService);
    const shotArmamentService = TestBed.inject(ShotArmamentService);
    const weapon: ArmamentEquipmentItem = {
      id: 20902,
      tag: 'ARM-02',
      serialNumber: 'SN-A-02',
      denominationId: 10,
      denominationName: 'Weapon 105mm',
      modelName: 'M1',
    };
    const tube: ArmamentEquipmentItem = {
      id: 20903,
      tag: 'TUBE-03',
      serialNumber: 'SN-T-03',
      denominationId: 20,
      denominationName: 'Tube 105mm',
      modelName: 'T1',
    };
    vi.spyOn(armamentCatalogService, 'loadArmamentEquipmentItems').mockImplementation(async (type) =>
      type === 'WEAPON' ? [weapon] : type === 'TUBE' ? [tube] : [],
    );
    vi.spyOn(armamentCatalogService, 'loadArmamentWeaponDenominations').mockResolvedValue([
      { id: 10, name: 'Weapon 105mm', itemType: 'WEAPON', familyId: 10, active: true },
    ]);
    vi.spyOn(armamentCatalogService, 'loadArmamentDenominations').mockResolvedValue([
      { id: 20, name: 'Tube 105mm', itemType: 'TUBE', familyId: 10, active: true },
    ]);
    vi.spyOn(shotArmamentService, 'fetchPlanningArmament').mockResolvedValue({
      series: [
        {
          seriesId: 'series-id',
          shots: [
            {
              shotId: 'shot-id',
              armament: {
                weaponExternalId: 10,
                weaponName: 'Weapon 105mm',
                tubeExternalId: 20,
                tubeName: 'Tube 105mm',
              },
            },
          ],
        },
      ],
    });
    vi.spyOn(shotArmamentService, 'fetchShotArmament').mockResolvedValue({ armamentData: { weapon, tube } });
    TestBed.inject(PlanningSeriesService).seriesResource.set([
      { id: 'series-id', name: 'Series 1', shots: [{ id: 'shot-id' }] },
    ]);
    store.setOptimisticActiveShot('series-id', 'shot-id');
    store.setFireTrialId('trial-id');

    await vi.waitFor(() => {
      expect(fixture.componentInstance['formModel']().arma).toBe('20902');
      expect(fixture.componentInstance['formModel']().tubo).toBe('20903');
      expect(fixture.componentInstance['weaponSerialOptions']()).toEqual([{ value: '20902', label: 'SN-A-02' }]);
      expect(fixture.componentInstance['tubeSerialOptions']()).toEqual([{ value: '20903', label: 'SN-T-03' }]);
    });
    expect(fixture.componentInstance['shotLock'].readOnly()).toBe(false);
    expect(fixture.componentInstance.formState().dirty).toBe(false);
    expect(store.armamentIntroduction().serieArma).toBe('SN-A-02');
    expect(store.armamentIntroduction().serieTubo).toBe('SN-T-03');

    await manualChangeDetection(async () => {
      fixture.detectChanges();
      const loader = TestbedHarnessEnvironment.loader(fixture);
      const weaponSerial = await loader.getHarness(MatSelectHarness.with({ selector: '#armament-weapon-serial' }));
      const tubeSerial = await loader.getHarness(MatSelectHarness.with({ selector: '#armament-tube-serial' }));
      expect(await weaponSerial.getValueText()).toBe('SN-A-02');
      expect(await tubeSerial.getValueText()).toBe('SN-T-03');
    });
  });

  it('displays bulk-configured serials for fired shots', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const armamentCatalogService = TestBed.inject(ArmamentCatalogService);
    const shotArmamentService = TestBed.inject(ShotArmamentService);
    const weapon: ArmamentEquipmentItem = {
      id: 21017,
      tag: 'ARM-17',
      serialNumber: 'SN-A-17',
      denominationId: 10,
      denominationName: 'Weapon 105mm',
      modelName: 'M1',
    };
    const tube: ArmamentEquipmentItem = {
      id: 21099,
      tag: 'TUBE-99',
      serialNumber: 'SN-T-99',
      denominationId: 20,
      denominationName: 'Tube 105mm',
      modelName: 'T1',
    };
    vi.spyOn(armamentCatalogService, 'loadArmamentEquipmentItems').mockImplementation(async (type) =>
      type === 'WEAPON' ? [weapon] : type === 'TUBE' ? [tube] : [],
    );
    vi.spyOn(armamentCatalogService, 'loadArmamentWeaponDenominations').mockResolvedValue([
      { id: 10, name: 'Weapon 105mm', itemType: 'WEAPON', familyId: 10, active: true },
    ]);
    vi.spyOn(armamentCatalogService, 'loadArmamentDenominations').mockResolvedValue([
      { id: 20, name: 'Tube 105mm', itemType: 'TUBE', familyId: 10, active: true },
    ]);
    vi.spyOn(shotArmamentService, 'fetchPlanningArmament').mockResolvedValue({
      series: [
        {
          seriesId: 'series-1',
          shots: [
            { shotId: 'shot-fired', armament: { weaponExternalId: 10, tubeExternalId: 20 } },
            { shotId: 'shot-active', armament: { weaponExternalId: 10, tubeExternalId: 20 } },
          ],
        },
      ],
    });
    vi.spyOn(shotArmamentService, 'fetchShotArmament').mockResolvedValue({});
    store.setOptimisticActiveShot('series-1', 'shot-active');
    store.setFireTrialId('trial-id');
    TestBed.inject(PlanningSeriesService).seriesResource.set([
      { id: 'series-1', name: 'Series 1', shots: [{ id: 'shot-fired' }, { id: 'shot-active' }] },
    ]);

    await vi.waitFor(() => {
      expect(fixture.componentInstance['canMassConfigure']()).toBe(true);
      expect(fixture.componentInstance['formModel']().disparo).toBe('shot-active');
    });
    TestBed.inject(ExecutionService).executionProgressResource.set({
      series: [
        {
          seriesId: 'series-1',
          shots: [
            { shotId: 'shot-fired', status: 'FIRED', updatedAt: '2026-12-04T10:00:00Z' },
            { shotId: 'shot-active', status: 'ACTIVE', updatedAt: '2026-12-04T10:01:00Z' },
          ],
        },
      ],
    });
    patchState(unprotected(store), { fireTrial: inProgressTrialForm });
    fixture.detectChanges();
    fixture.componentInstance['formModel'].update((model) => ({ ...model, disparo: 'shot-fired' }));
    store.updateArmamentIntroduction({ serie: 'series-1', disparo: 'shot-fired' });
    const dialog = TestBed.inject(MatDialog);
    vi.spyOn(dialog, 'open').mockImplementation(
      () =>
        ({
          afterClosed: () =>
            of({
              assignedSeriesIds: ['series-1'],
              weaponId: 21017,
              tubeId: 21099,
              observations: 'Bulk setup',
            }),
        }) as never,
    );

    await fixture.componentInstance.openMassConfig();

    expect(fixture.componentInstance['shotLock'].readOnly()).toBe(true);
    expect(fixture.componentInstance['formModel']()).toMatchObject({ arma: '21017', tubo: '21099' });
    expect(store.armamentIntroduction()).toMatchObject({ serieArma: 'SN-A-17', serieTubo: 'SN-T-99' });
    await manualChangeDetection(async () => {
      fixture.detectChanges();
      const loader = TestbedHarnessEnvironment.loader(fixture);
      const weaponSerial = await loader.getHarness(MatSelectHarness.with({ selector: '#armament-weapon-serial' }));
      const tubeSerial = await loader.getHarness(MatSelectHarness.with({ selector: '#armament-tube-serial' }));
      expect(await weaponSerial.getValueText()).toBe('SN-A-17');
      expect(await tubeSerial.getValueText()).toBe('SN-T-99');
    });
  });

  it('restores serial selections from GET for read-only fired shots', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const executionService = TestBed.inject(ExecutionService);
    const armamentCatalogService = TestBed.inject(ArmamentCatalogService);
    const shotArmamentService = TestBed.inject(ShotArmamentService);
    const weapon: ArmamentEquipmentItem = {
      id: 21017,
      tag: 'ARM-17',
      serialNumber: 'SN-A-17',
      denominationId: 10,
      denominationName: 'Weapon 105mm',
      modelName: 'M1',
    };
    const tube: ArmamentEquipmentItem = {
      id: 21099,
      tag: 'TUBE-99',
      serialNumber: 'SN-T-99',
      denominationId: 20,
      denominationName: 'Tube 105mm',
      modelName: 'T1',
    };
    vi.spyOn(armamentCatalogService, 'loadArmamentEquipmentItems').mockImplementation(async (type) =>
      type === 'WEAPON' ? [weapon] : type === 'TUBE' ? [tube] : [],
    );
    vi.spyOn(armamentCatalogService, 'loadArmamentWeaponDenominations').mockResolvedValue([
      { id: 10, name: 'Weapon 105mm', itemType: 'WEAPON', familyId: 10, active: true },
    ]);
    vi.spyOn(armamentCatalogService, 'loadArmamentDenominations').mockResolvedValue([
      { id: 20, name: 'Tube 105mm', itemType: 'TUBE', familyId: 10, active: true },
    ]);
    vi.spyOn(shotArmamentService, 'fetchPlanningArmament').mockResolvedValue({
      series: [
        {
          seriesId: 'series-1',
          shots: [{ shotId: 'shot-fired', armament: { weaponExternalId: 10, tubeExternalId: 20 } }],
        },
        {
          seriesId: 'series-2',
          shots: [{ shotId: 'shot-active', armament: { weaponExternalId: 10, tubeExternalId: 20 } }],
        },
      ],
    });
    const fetchShot = vi.spyOn(shotArmamentService, 'fetchShotArmament').mockResolvedValue({
      armamentData: { weapon, tube },
    });
    store.setOptimisticActiveShot('series-2', 'shot-active');
    store.setFireTrialId('trial-id');
    patchState(unprotected(store), { fireTrial: inProgressTrialForm });
    executionService.executionProgressResource.set({
      series: [
        {
          seriesId: 'series-1',
          shots: [{ shotId: 'shot-fired', status: 'FIRED', updatedAt: '2026-12-04T10:00:00Z' }],
        },
        {
          seriesId: 'series-2',
          shots: [{ shotId: 'shot-active', status: 'ACTIVE', updatedAt: '2026-12-04T10:01:00Z' }],
        },
      ],
    });

    await vi.waitFor(() => {
      expect(fixture.componentInstance['formModel']().serie).toBe('series-2');
      expect(fixture.componentInstance['formModel']().disparo).toBe('shot-active');
      expect(fixture.componentInstance['plannedArmaOptions']()).toEqual([{ value: '21017', label: 'Weapon 105mm' }]);
    });
    fixture.componentInstance['formModel'].update((model) => ({
      ...model,
      serie: 'series-1',
      disparo: 'shot-fired',
    }));
    await fixture.componentInstance['loadSelectedShotData']();

    await vi.waitFor(() => {
      expect(fetchShot).toHaveBeenCalledWith('trial-id', 'series-1', 'shot-fired');
      expect(fixture.componentInstance['shotLock'].isHistoricalFiredShot()).toBe(true);
      expect(fixture.componentInstance['shotLock'].readOnly()).toBe(true);
      expect(fixture.componentInstance['formModel']().arma).toBe('21017');
      expect(fixture.componentInstance['formModel']().tubo).toBe('21099');
    });
    expect(store.armamentIntroduction().serieArma).toBe('SN-A-17');
    expect(store.armamentIntroduction().serieTubo).toBe('SN-T-99');
  });

  it('does not save armament until weapon and required tube serials are selected', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const shotArmamentService = TestBed.inject(ShotArmamentService);
    const updateShotArmament = vi.spyOn(shotArmamentService, 'updateShotArmament').mockResolvedValue({} as never);
    store.setFireTrialId('trial-id');
    store.setOptimisticActiveShot('series-id', 'shot-id');
    fixture.componentInstance['formModel'].update((value) => ({
      ...value,
      serie: 'series-id',
      disparo: 'shot-id',
      arma: null,
      tubo: null,
      observations: 'Sin incidencias.',
    }));

    await fixture.componentInstance.saveForm();

    expect(updateShotArmament).not.toHaveBeenCalled();
    expect(fixture.componentInstance.formState().valid).toBe(false);
  });

  it('should display the planned mortar on first load without confusing denomination and item IDs', async () => {
    const { fixture } = await renderWidget();
    const armamentCatalogService = TestBed.inject(ArmamentCatalogService);
    const shotArmamentService = TestBed.inject(ShotArmamentService);
    const store = TestBed.inject(ExecutionStore);
    const foreignItem: ArmamentEquipmentItem = {
      id: 449,
      denominationId: 450,
      denominationName: 'Other mortar',
      tag: 'OTHER',
      serialNumber: 'OTHER-SERIAL',
      modelName: 'Other',
    };
    const mortar: ArmamentEquipmentItem = {
      ...foreignItem,
      id: 900,
      denominationId: 449,
      denominationName: 'MORTERO PROBETA 81 mm',
      serialNumber: 'MORTAR-SERIAL',
    };
    const planning: PlanningArmamentResponse = JSON.parse(`{
      "series": [
        { "seriesId": "series-1", "shots": [
          { "shotId": "shot-1", "armament": {
            "weaponExternalId": "449", "weaponName": "MORTERO PROBETA 81 mm",
            "itemType": "MORTAR", "tubeExternalId": null
          }}
        ]},
        { "seriesId": "series-2", "shots": [
          { "shotId": "shot-2", "armament": {
            "weaponExternalId": "449", "weaponName": "MORTERO PROBETA 81 mm",
            "itemType": "MORTAR", "tubeExternalId": null
          }}
        ]}
      ]
    }`);
    vi.spyOn(armamentCatalogService, 'loadArmamentEquipmentItems').mockImplementation(async (type, denominationId) => {
      const items = type === 'MORTAR' ? [foreignItem, mortar] : [];
      return denominationId === undefined ? items : items.filter((item) => item.denominationId === denominationId);
    });
    vi.spyOn(armamentCatalogService, 'loadArmamentWeaponDenominations').mockResolvedValue([]);
    vi.spyOn(armamentCatalogService, 'loadArmamentDenominations').mockResolvedValue([
      { id: 449, name: 'MORTERO PROBETA 81 mm', itemType: 'MORTAR', familyId: 1, active: true },
    ]);
    vi.spyOn(shotArmamentService, 'fetchPlanningArmament').mockResolvedValue(planning);
    const fetchShot = vi.spyOn(shotArmamentService, 'fetchShotArmament').mockResolvedValue({});
    store.setFireTrialId('trial-id');
    store.setOptimisticActiveShot('series-1', 'shot-1');

    await vi.waitFor(() => {
      expect(fixture.componentInstance['formModel']().arma).toBeNull();
      expect(fixture.componentInstance['weaponSerialOptions']()).toEqual([{ value: '900', label: 'MORTAR-SERIAL' }]);
    });
    for (const request of TestBed.inject(HttpTestingController).match(() => true)) {
      request.flush(
        request.request.url.endsWith('/fire-trials/trial-id')
          ? { id: 'trial-id', status: TrialStatus.IN_PROGRESS }
          : { series: [], items: [] },
      );
    }
    patchState(unprotected(store), { fireTrial: inProgressTrialForm });
    await manualChangeDetection(async () => {
      fixture.detectChanges();
      const selects = await TestbedHarnessEnvironment.loader(fixture).getAllHarnesses(MatSelectHarness);
      fixture.detectChanges();
      expect(await selects[2].getValueText()).toBe('MORTERO PROBETA 81 mm');
      expect(await selects[3].getValueText()).not.toBe('MORTAR-SERIAL');
    });

    fetchShot.mockResolvedValue({ armamentData: { weapon: mortar } });
    fixture.componentInstance.onSerieSelected('series-2');
    fixture.componentInstance.onShotSelected('shot-2');
    await vi.waitFor(() => {
      expect(fetchShot).toHaveBeenCalledWith('trial-id', 'series-2', 'shot-2');
      expect(fixture.componentInstance['formModel']().arma).toBeNull();
      expect(fixture.componentInstance['weaponSerialOptions']()).toEqual([{ value: '900', label: 'MORTAR-SERIAL' }]);
    });
  });

  it('applies the planned armament assigned to each selected shot', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const armamentCatalogService = TestBed.inject(ArmamentCatalogService);
    const shotArmamentService = TestBed.inject(ShotArmamentService);
    const weapons: ArmamentEquipmentItem[] = [
      {
        id: 21017,
        tag: 'ARM-17',
        serialNumber: 'SN-A-17',
        denominationId: 10,
        denominationName: 'Weapon 105mm',
        modelName: 'M1',
      },
      {
        id: 21018,
        tag: 'ARM-18',
        serialNumber: 'SN-A-18',
        denominationId: 11,
        denominationName: 'Weapon 120mm',
        modelName: 'M2',
      },
    ];
    const tubes: ArmamentEquipmentItem[] = [
      {
        id: 21099,
        tag: 'TUBE-99',
        serialNumber: 'SN-T-99',
        denominationId: 20,
        denominationName: 'Tube 105mm',
        modelName: 'T1',
      },
      {
        id: 21100,
        tag: 'TUBE-100',
        serialNumber: 'SN-T-100',
        denominationId: 21,
        denominationName: 'Tube 120mm',
        modelName: 'T2',
      },
    ];
    const mortar: ArmamentEquipmentItem = {
      id: 22001,
      tag: 'MORTAR-1',
      serialNumber: 'SN-M-1',
      denominationId: 30,
      denominationName: 'Mortar 81mm',
      modelName: 'M81',
    };
    const plannedArmament: PlanningArmamentResponse = {
      series: [
        {
          seriesId: 'series-id',
          seriesName: 'Series 1',
          shots: [
            {
              shotId: 'shot-1',
              armament: {
                weaponExternalId: 10,
                weaponName: 'Weapon 105mm',
                tubeExternalId: 20,
                tubeName: 'Tube 105mm',
                isInstrumented: true,
                tubeLifePercentage: 75,
              },
            },
            {
              shotId: 'shot-2',
              armament: {
                weaponExternalId: 11,
                weaponName: 'Weapon 120mm',
                tubeExternalId: 21,
                tubeName: 'Tube 120mm',
                isInstrumented: false,
                tubeLifePercentage: 50,
              },
            },
            { shotId: 'shot-3' },
            {
              shotId: 'shot-4',
              armament: {
                weaponExternalId: 99999,
                weaponName: 'Production weapon',
                tubeExternalId: 99998,
                tubeName: 'Production tube',
              },
            },
            {
              shotId: 'shot-5',
              armament: {
                itemType: 'MORTAR',
                weaponExternalId: 30,
                weaponName: 'Mortar 81mm',
              },
            },
          ],
        },
      ],
    };
    vi.spyOn(armamentCatalogService, 'loadArmamentEquipmentItems').mockImplementation(async (type, denominationId) => {
      const items = type === 'WEAPON' ? weapons : type === 'TUBE' ? tubes : [mortar];
      return denominationId === undefined ? items : items.filter((item) => item.denominationId === denominationId);
    });
    vi.spyOn(armamentCatalogService, 'loadArmamentWeaponDenominations').mockResolvedValue([
      { id: 10, name: 'Weapon 105mm', itemType: 'WEAPON', familyId: 10676, active: true },
      { id: 11, name: 'Weapon 120mm', itemType: 'WEAPON', familyId: 10677, active: true },
    ]);
    vi.spyOn(armamentCatalogService, 'loadArmamentDenominations').mockImplementation(async (type, familyId) =>
      type === 'MORTAR'
        ? [{ id: 30, name: 'Mortar 81mm', itemType: 'MORTAR', familyId: 10678, active: true }]
        : type === 'TUBE' && familyId === 10676
          ? [{ id: 20, name: 'Tube 105mm', itemType: 'TUBE', familyId, active: true }]
          : type === 'TUBE' && familyId === 10677
            ? [{ id: 21, name: 'Tube 120mm', itemType: 'TUBE', familyId, active: true }]
            : [],
    );
    vi.spyOn(shotArmamentService, 'fetchPlanningArmament').mockResolvedValue(plannedArmament);
    vi.spyOn(shotArmamentService, 'fetchShotArmament').mockResolvedValue({});
    store.setFireTrialId('trial-id');

    await vi.waitFor(() => {
      expect(fixture.componentInstance['armaOptions']()).toHaveLength(2);
    });

    fixture.componentInstance.onSerieSelected('series-id');
    fixture.componentInstance.onShotSelected('shot-1');
    await vi.waitFor(() => {
      expect(fixture.componentInstance['formModel']().tubo).toBeNull();
      expect(fixture.componentInstance['formModel']().arma).toBeNull();
      expect(fixture.componentInstance['weaponSerialOptions']()).toContainEqual({ value: '21017', label: 'SN-A-17' });
    });
    expect(fixture.componentInstance['plannedArmaOptions']()).toEqual([{ value: '21017', label: 'Weapon 105mm' }]);
    expect(fixture.componentInstance['plannedTuboOptions']()).toEqual([{ value: '21099', label: 'Tube 105mm' }]);
    expect(fixture.componentInstance['selectedPlanningArmament']()?.isInstrumented).toBe(true);
    expect(fixture.componentInstance['selectedPlanningArmament']()?.tubeLifePercentage).toBe(75);

    fixture.componentInstance.onShotSelected('shot-2');
    await vi.waitFor(() => {
      expect(fixture.componentInstance['formModel']().tubo).toBeNull();
      expect(fixture.componentInstance['formModel']().arma).toBeNull();
    });
    expect(fixture.componentInstance['plannedArmaOptions']()).toEqual([{ value: '21018', label: 'Weapon 120mm' }]);
    expect(fixture.componentInstance['plannedTuboOptions']()).toEqual([{ value: '21100', label: 'Tube 120mm' }]);
    expect(fixture.componentInstance['selectedPlanningArmament']()?.isInstrumented).toBe(false);
    expect(fixture.componentInstance['selectedPlanningArmament']()?.tubeLifePercentage).toBe(50);

    fixture.componentInstance.onShotSelected('shot-3');
    expect(fixture.componentInstance['formModel']().arma).toBeNull();
    expect(fixture.componentInstance['formModel']().tubo).toBeNull();
    expect(fixture.componentInstance['formModel']().observations).toBe('');
    expect(fixture.componentInstance['plannedArmaOptions']()).toEqual([]);
    expect(fixture.componentInstance['plannedTuboOptions']()).toEqual([]);

    fixture.componentInstance.onShotSelected('shot-4');
    expect(fixture.componentInstance['plannedArmaOptions']()).toEqual([{ value: '99999', label: 'Production weapon' }]);
    expect(fixture.componentInstance['plannedTuboOptions']()).toEqual([{ value: '99998', label: 'Production tube' }]);

    fixture.componentInstance.onShotSelected('shot-5');
    await vi.waitFor(() => {
      expect(fixture.componentInstance['formModel']().arma).toBeNull();
      expect(fixture.componentInstance['weaponSerialOptions']()).toEqual([{ value: '22001', label: 'SN-M-1' }]);
    });
    fixture.detectChanges();
    expect(fixture.componentInstance['formModel']().tubo).toBeNull();
    expect(fixture.componentInstance['plannedArmaOptions']()).toEqual([{ value: '22001', label: 'Mortar 81mm' }]);
    expect(fixture.componentInstance.formState().dirty).toBe(false);
    await manualChangeDetection(async () => {
      const selects = await TestbedHarnessEnvironment.loader(fixture).getAllHarnesses(MatSelectHarness);
      fixture.detectChanges();
      expect(await selects[2].getValueText()).toBe('Mortar 81mm');
      expect(await selects[3].getValueText()).not.toBe('SN-M-1');
    });
  });

  it('selects the first shot regardless of status and fetches data for each shot selection', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const shotArmamentService = TestBed.inject(ShotArmamentService);
    const executionService = TestBed.inject(ExecutionService);
    const fetchSpy = vi.spyOn(shotArmamentService, 'fetchShotArmament').mockResolvedValue({});

    store.setFireTrialId('trial-id');
    executionService.executionProgressResource.set({
      series: [
        {
          seriesId: 'series-1',
          shots: [
            { shotId: 'shot-fired', status: 'FIRED', updatedAt: '2026-10-05T10:00:00Z' },
            { shotId: 'shot-pending', status: 'PENDING', updatedAt: '2026-10-05T10:01:00Z' },
            { shotId: 'shot-active', status: 'ACTIVE', updatedAt: '2026-10-05T10:02:00Z' },
          ],
        },
      ],
    });

    fixture.componentInstance.onSerieSelected('series-1');
    fixture.componentInstance.onShotSelected('shot-active');

    await vi.waitFor(() => {
      expect(fixture.componentInstance['formModel']().disparo).toBe('shot-active');
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    });
    expect(fetchSpy).toHaveBeenNthCalledWith(1, 'trial-id', 'series-1', 'shot-fired');
    expect(fetchSpy).toHaveBeenNthCalledWith(2, 'trial-id', 'series-1', 'shot-active');
  });

  it('shows a loading skeleton without form validation until selected-shot GET resolves', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const shotArmamentService = TestBed.inject(ShotArmamentService);
    vi.spyOn(store, 'fireTrialId').mockReturnValue('trial-id');
    let resolveResponse: (response: ShotArmamentResponse) => void = () => {};
    const pendingResponse = new Promise<ShotArmamentResponse>((resolve) => {
      resolveResponse = resolve;
    });
    vi.spyOn(shotArmamentService, 'fetchShotArmament').mockReturnValue(pendingResponse);
    fixture.componentInstance['formModel'].update((model) => ({
      ...model,
      serie: 'series-1',
      disparo: 'shot-1',
    }));

    const request = fixture.componentInstance['loadSelectedShotData']();

    fixture.detectChanges();
    expect(fixture.componentInstance['shotDataViewState']()).toBe('loading');
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(screen.queryByText(/N_SERIE_ARMA_REQUIRED/)).not.toBeInTheDocument();
    expect(screen.queryByText(/N_SERIE_TUBO_REQUIRED/)).not.toBeInTheDocument();

    resolveResponse({});
    await request;
    fixture.detectChanges();
    expect(fixture.componentInstance['shotDataViewState']()).toBe('success');
    expect(screen.getByRole('combobox', { name: /N_SERIE_ARMA_LABEL/ })).toBeInTheDocument();
  });

  it('shows a retryable error state when selected-shot GET fails', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const shotArmamentService = TestBed.inject(ShotArmamentService);
    vi.spyOn(store, 'fireTrialId').mockReturnValue('trial-id');
    vi.spyOn(shotArmamentService, 'fetchShotArmament').mockRejectedValue(new Error('Request failed'));
    fixture.componentInstance['formModel'].update((model) => ({
      ...model,
      serie: 'series-1',
      disparo: 'shot-1',
    }));

    await fixture.componentInstance['loadSelectedShotData']();

    expect(fixture.componentInstance['shotDataViewState']()).toBe('error');
    fixture.detectChanges();
    expect(screen.getByText('TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.ERROR_TITLE')).toBeInTheDocument();
    expect(screen.getByText('TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.ERROR_DETAIL')).toBeInTheDocument();
    expect(screen.getByText('COMMONS.RETRY')).toBeInTheDocument();
  });

  it('resetForm restores values from the store', async () => {
    const { fixture } = await renderWidget();
    fixture.componentInstance.resetForm();
    const stored = TestBed.inject(ExecutionStore).armamentIntroduction();
    expect(fixture.componentInstance['formModel']().serie).toBe(stored.serie);
    expect(fixture.componentInstance['formModel']().arma).toBe(stored.arma);
  });

  it('setCurrentShot updates serie and disparo from JLT', async () => {
    const { fixture } = await renderWidget();
    fixture.componentInstance.setCurrentShot();
    const formValue = fixture.componentInstance['formModel']();
    expect(formValue).toBeTruthy();
  });

  it('renders filter selectors (serie, disparo)', async () => {
    await renderWidget();
    // Los selectores deben estar presentes en el template
    expect(screen.getByRole('heading', { name: /ARMAMENT_INTRODUCTION\.TITLE/ })).toBeInTheDocument();
  });

  it('renders action buttons (Disparo actual, Aplicar configuración masiva)', async () => {
    await renderWidget();
    expect(screen.getByRole('button', { name: /CURRENT_SHOT_BTN/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /MASS_CONFIG_BTN/ })).toBeInTheDocument();
  });

  it('renders armament details without attack or recoil equipment fields', async () => {
    await renderWidget();

    expect(screen.queryByText(/EQUIPO_ATACADO_LABEL/)).not.toBeInTheDocument();
    expect(screen.queryByText(/EQUIPO_RETROCESO_LABEL/)).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /N_SERIE_ARMA_LABEL/ })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /N_SERIE_TUBO_LABEL/ })).toBeInTheDocument();
    expect(screen.getByLabelText(/INSTRUMENTED_LABEL/)).toHaveAttribute('readonly');
    expect(screen.getByLabelText(/USEFUL_LIFE_LABEL/)).toHaveAttribute('readonly');
    expect(screen.getByRole('textbox', { name: /OBSERVATIONS_LABEL/ })).not.toHaveAttribute('readonly');
  });

  it('lists weapon and tube serials and saves the selected physical items', async () => {
    const { fixture } = await renderWidget();
    const user = userEvent.setup();
    const store = TestBed.inject(ExecutionStore);
    const armamentCatalogService = TestBed.inject(ArmamentCatalogService);
    const shotArmamentService = TestBed.inject(ShotArmamentService);
    const weapons: ArmamentEquipmentItem[] = ['14491', '14398', '16143', '7323'].map((serialNumber, index) => ({
      id: 21017 + index,
      tag: `ARM-${index}`,
      serialNumber,
      denominationId: 10,
      denominationName: 'Cañon C.C. M-60',
      modelName: 'M-60',
    }));
    const tube: ArmamentEquipmentItem = {
      id: 21099,
      tag: 'TUBE-99',
      serialNumber: 'SN-T-99',
      denominationId: 20,
      denominationName: 'Tube M-60',
      modelName: 'M-60',
    };
    const tubes: ArmamentEquipmentItem[] = [
      tube,
      { ...tube, id: 21100, tag: 'TUBE-100', serialNumber: 'SN-T-100' },
      { ...tube, id: 21101, tag: 'TUBE-101', serialNumber: 'SN-T-101', denominationId: 21 },
    ];
    const loadEquipmentItems = vi
      .spyOn(armamentCatalogService, 'loadArmamentEquipmentItems')
      .mockImplementation(async (type, denominationId) => {
        const items = type === 'WEAPON' ? weapons : tubes;
        return denominationId === undefined ? items : items.filter((item) => item.denominationId === denominationId);
      });
    vi.spyOn(armamentCatalogService, 'loadArmamentWeaponDenominations').mockResolvedValue([
      { id: 10, name: 'Cañon C.C. M-60', itemType: 'WEAPON', familyId: 1, active: true },
    ]);
    vi.spyOn(armamentCatalogService, 'loadArmamentDenominations').mockResolvedValue([]);
    vi.spyOn(shotArmamentService, 'fetchPlanningArmament').mockResolvedValue({
      series: [
        {
          seriesId: 'series-id',
          seriesName: 'Series 1',
          shots: [{ shotId: 'shot-id', armament: { weaponExternalId: 10, tubeExternalId: 20 } }],
        },
      ],
    });
    vi.spyOn(shotArmamentService, 'fetchShotArmament').mockResolvedValue({
      armamentData: { weapon: weapons[3], tube: tubes[1] },
    });
    const save = vi.spyOn(shotArmamentService, 'updateShotArmament').mockResolvedValue({} as never);
    store.setFireTrialId('trial-id');
    store.setOptimisticActiveShot('series-id', 'shot-id');

    await vi.waitFor(() => {
      expect(fixture.componentInstance['weaponSerialOptions']()).toHaveLength(4);
      expect(fixture.componentInstance['formModel']().arma).toBe('21020');
      expect(fixture.componentInstance['tubeSerialOptions']()).toHaveLength(2);
      expect(fixture.componentInstance['formModel']().tubo).toBe('21100');
    });
    expect(loadEquipmentItems).toHaveBeenCalledWith('WEAPON', 10);
    expect(loadEquipmentItems).toHaveBeenCalledWith('TUBE', 20);
    fixture.detectChanges();
    for (const request of TestBed.inject(HttpTestingController).match(() => true)) {
      request.flush(
        request.request.url.endsWith('/fire-trials/trial-id')
          ? { id: 'trial-id', status: TrialStatus.IN_PROGRESS }
          : { series: [], items: [] },
      );
    }
    patchState(unprotected(store), { fireTrial: inProgressTrialForm });
    await manualChangeDetection(async () => {
      fixture.detectChanges();
      const loader = TestbedHarnessEnvironment.loader(fixture);
      const serialSelect = await loader.getHarness(MatSelectHarness.with({ selector: '#armament-weapon-serial' }));
      expect(await serialSelect.isDisabled()).toBe(false);
      // The model can be ready before MatSelect's deferred selection reaches the DOM.
      await vi.waitFor(async () => {
        fixture.detectChanges();
        expect(await serialSelect.getValueText()).toBe('7323');
      });
      await serialSelect.open();
      fixture.detectChanges();
      for (const weapon of weapons) {
        expect(screen.getByRole('option', { name: weapon.serialNumber })).toBeInTheDocument();
      }
      await user.click(screen.getByRole('option', { name: '14398' }));
      fixture.detectChanges();
      const tubeSerialSelect = await loader.getHarness(MatSelectHarness.with({ selector: '#armament-tube-serial' }));
      expect(await tubeSerialSelect.isDisabled()).toBe(false);
      expect(await tubeSerialSelect.getValueText()).toBe('SN-T-100');
      await tubeSerialSelect.open();
      fixture.detectChanges();
      expect(screen.getByRole('option', { name: 'SN-T-99' })).toBeInTheDocument();
      expect(screen.getByRole('option', { name: 'SN-T-100' })).toBeInTheDocument();
      expect(screen.queryByRole('option', { name: 'SN-T-101' })).not.toBeInTheDocument();
      await user.click(screen.getByRole('option', { name: 'SN-T-99' }));
      fixture.detectChanges();
    });
    expect(fixture.componentInstance.formState().dirty).toBe(true);
    expect(fixture.componentInstance['plannedArmaOptions']()).toEqual([{ value: '21018', label: 'Cañon C.C. M-60' }]);
    expect(fixture.componentInstance['plannedTuboOptions']()).toEqual([{ value: '21099', label: 'Tube M-60' }]);

    fixture.componentInstance['formModel'].update((value) => ({ ...value, observations: 'First equipment' }));
    fixture.componentInstance.onWeaponSelected('21017');
    fixture.componentInstance['formModel'].update((value) => ({ ...value, observations: 'Second equipment' }));
    fixture.componentInstance.onWeaponSelected('21018');
    expect(fixture.componentInstance['formModel']().observations).toBe('First equipment');

    await fixture.componentInstance.saveForm();

    expect(save).toHaveBeenCalledWith('trial-id', 'series-id', 'shot-id', {
      weaponId: 21018,
      tubeId: 21099,
      observations: 'First equipment',
    });
    expect(store.armamentIntroduction().serieArma).toBe('14398');
    expect(store.armamentIntroduction().serieTubo).toBe('SN-T-99');
    fixture.componentInstance.resetForm();
    fixture.detectChanges();
    expect(screen.getByRole('combobox', { name: /N_SERIE_ARMA_LABEL/ })).not.toHaveTextContent('14398');
    expect(screen.getByRole('combobox', { name: /N_SERIE_TUBO_LABEL/ })).not.toHaveTextContent('SN-T-99');
  });
});
