/* eslint-disable @typescript-eslint/no-empty-function */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { provideTestingEnvironment } from '@intaqalab/config';
import { AuthService, Role } from '@intaqalab/core';
import { PlanningConditionsService } from '@intaqalab/data-access-planning';
import { type TrialCreateModifyForm, TrialStatus } from '@intaqalab/models';
import { patchState } from '@ngrx/signals';
import { unprotected } from '@ngrx/signals/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { ExecutionStore } from '../../../+state/execution.store';
import { CalibryCalculationService, ExecutionStateService, ShotMaoTopographyService } from '../../../data-access';
import { WidgetStateService } from '../../services/widget-state.service';
import { MaoTopography } from './mao-topography';
import { MaoTopographyMassConfigDialog } from './mao-topography-mass-config-dialog';

const mockWidgetStateService = {
  updateWidgetFormState: () => {},
  addWidget: () => {},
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

describe('MaoTopography', () => {
  const renderWidget = async (widgetId = 'test-mao-topo') => {
    const view = await render(MaoTopography, {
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
    // Se parchea el estado directamente para no disparar GETs pendientes.
    patchState(unprotected(TestBed.inject(ExecutionStore)), { fireTrial: inProgressTrialForm });
    return view;
  };

  it('renders without errors', async () => {
    await renderWidget();
    expect(
      screen.getByRole('heading', { level: 3, name: 'TRIAL_EXECUTION.WIDGETS.MAO_TOPOGRAPHY.TITLE' }),
    ).toBeInTheDocument();
  });

  it('hides the Calibry action for non-admins and guards direct invocation', async () => {
    const { fixture } = await renderWidget();
    TestBed.inject(AuthService).setRoles([Role.INTAQALAB_VIEWER]);
    const recalculate = vi.spyOn(TestBed.inject(ExecutionStore), 'recalculateCalibryCalculation');
    fixture.detectChanges();
    fixture.componentInstance['recalculateCalibryCalculation']();
    expect(
      screen.queryByRole('button', { name: 'TRIAL_EXECUTION.WIDGETS.SEGUIMIENTO.RECALCULATE_CALIBRY' }),
    ).not.toBeInTheDocument();
    expect(recalculate).not.toHaveBeenCalled();
  });

  it('calculates CET_MAO and reloads topography for the selected shot', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    TestBed.inject(AuthService).setRoles([Role.INTAQALAB_ADMIN]);
    patchState(unprotected(store), { fireTrialId: 'trial-calibry' });
    fixture.componentInstance['formModel'].set({ serie: 'series-1', disparo: 'shot-1', observador: null });
    const fetch = vi.spyOn(TestBed.inject(ShotMaoTopographyService), 'fetchShotMaoTopography').mockResolvedValue({
      maoTopographyData: { pieceX: 123.456789, pieceY: 200, pieceZ: 3 },
    });
    const conditions = fixture.debugElement.injector.get(PlanningConditionsService);
    vi.spyOn(conditions, 'load').mockImplementation(() => undefined);
    vi.spyOn(conditions, 'reload').mockImplementation(() => undefined);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne((req) => req.url.endsWith('/planning/series')).flush([]);
    http.expectOne((req) => req.url.endsWith('/execution/equipment-selection')).flush([]);
    await userEvent.setup().click(
      screen.getByRole('button', {
        name: 'TRIAL_EXECUTION.WIDGETS.SEGUIMIENTO.RECALCULATE_CALIBRY',
      }),
    );
    expect(
      screen.getByRole('button', { name: 'TRIAL_EXECUTION.WIDGETS.SEGUIMIENTO.RECALCULATING_CALIBRY' }),
    ).toBeDisabled();
    const request = http.expectOne((req) => req.url.endsWith('/calibry-calculation'));
    expect(request.request.params.get('procedure')).toBe('CET_MAO');
    request.flush([{ procedure: 'CET_MAO', status: 'UP_TO_DATE', calculatedAt: null, error: null }]);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fetch).toHaveBeenCalledWith('trial-calibry', 'series-1', 'shot-1');
      expect(store.maoTopography().xPieza).toBe(123.456789);
      expect(fixture.componentInstance.formState().dirty).toBe(false);
    });
    http.verify();
  });

  it('preserves local coordinates when another MAO widget completes recalculation', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    TestBed.inject(AuthService).setRoles([Role.INTAQALAB_ADMIN]);
    patchState(unprotected(store), { fireTrialId: 'trial-calibry' });
    fixture.componentInstance['piezaPosition'].set({ x: 123.456789, y: 200, z: 3, unit: 'm' });
    const fetch = vi.spyOn(TestBed.inject(ShotMaoTopographyService), 'fetchShotMaoTopography');
    vi.spyOn(TestBed.inject(CalibryCalculationService), 'recalculateCalibryCalculation').mockResolvedValue({
      procedure: 'CET_MAO',
      status: 'UP_TO_DATE',
    });
    await store.recalculateCalibryCalculation('trial-calibry', 'CET_MAO');
    fixture.detectChanges();
    expect(fetch).not.toHaveBeenCalled();
    expect(fixture.componentInstance['piezaPosition']()?.x).toBe(123.456789);
    expect(fixture.componentInstance.formState().dirty).toBe(true);
    expect(
      screen.getByRole('button', { name: 'TRIAL_EXECUTION.WIDGETS.SEGUIMIENTO.RECALCULATE_CALIBRY' }),
    ).toBeDisabled();
  });

  it('formState starts clean (not dirty)', async () => {
    const { fixture } = await renderWidget();
    const state = fixture.componentInstance.formState();
    expect(state.dirty).toBe(false);
    expect(state.touched).toBe(false);
    expect(state.hasChanges).toBe(false);
  });

  it('reloads conditions and renders target coordinates only for shots with a target type', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const httpMock = TestBed.inject(HttpTestingController);
    vi.spyOn(TestBed.inject(ShotMaoTopographyService), 'fetchShotMaoTopography').mockResolvedValue({});
    const conditions = {
      series: [
        {
          seriesId: 'series-1',
          shots: [{ shotId: 'shot-1' }, { shotId: 'shot-2', targetTypeId: 'target-1' }],
        },
      ],
    };
    const expectTargetHidden = (hidden: boolean) => {
      fixture.detectChanges();
      for (const coordinate of ['X', 'Y', 'Z']) {
        const inputs = screen.getAllByRole<HTMLInputElement>('textbox', { name: coordinate });
        expect(inputs).toHaveLength(hidden ? 1 : 2);
        for (const input of inputs) {
          expect(input).toBeEnabled();
        }
      }
    };

    expectTargetHidden(true);
    store.setFireTrialId('trial-123');
    fixture.componentInstance.onSerieSelected('series-1');
    fixture.componentInstance.onDisparoSelected('shot-1');
    TestBed.tick();
    const initialRequests = httpMock.match((request) => request.url.endsWith('/planning/conditions'));
    expect(initialRequests.length).toBeGreaterThan(0);
    for (const request of initialRequests) request.flush(conditions);
    const resource = fixture.debugElement.injector.get(PlanningConditionsService).conditionsResource;
    await vi.waitFor(() => expect(resource.isLoading()).toBe(false));
    expectTargetHidden(true);

    fixture.componentInstance.onDisparoSelected('shot-2');
    expectTargetHidden(true);
    TestBed.tick();
    const interruptedRequest = httpMock.expectOne((request) => request.url.endsWith('/planning/conditions'));
    fixture.componentInstance.onDisparoSelected('shot-1');
    TestBed.tick();
    expect(interruptedRequest.cancelled).toBe(true);
    httpMock.expectOne((request) => request.url.endsWith('/planning/conditions')).flush(conditions);
    await vi.waitFor(() => expect(resource.isLoading()).toBe(false));
    expectTargetHidden(true);

    fixture.componentInstance.onDisparoSelected('shot-2');
    TestBed.tick();
    httpMock.expectOne((request) => request.url.endsWith('/planning/conditions')).flush(conditions);
    await vi.waitFor(() => expect(resource.isLoading()).toBe(false));
    expectTargetHidden(false);

    fixture.componentInstance.onDisparoSelected('shot-1');
    expectTargetHidden(true);
    TestBed.tick();
    httpMock.expectOne((request) => request.url.endsWith('/planning/conditions')).flush(conditions);
    await vi.waitFor(() => expect(resource.isLoading()).toBe(false));
    expectTargetHidden(true);

    fixture.componentInstance.onDisparoSelected('shot-2');
    TestBed.tick();
    httpMock
      .expectOne((request) => request.url.endsWith('/planning/conditions'))
      .flush('Unavailable', { status: 500, statusText: 'Server Error' });
    await vi.waitFor(() => expect(resource.error()).toBeTruthy());
    expectTargetHidden(true);
  });

  it('formState reports the correct widgetId', async () => {
    const { fixture } = await renderWidget();
    expect(fixture.componentInstance.formState().widgetId).toBe('test-mao-topo');
  });

  it('saveForm persists selection to the store', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    await fixture.componentInstance.saveForm();
    const stored = store.maoTopography();
    expect(stored).toBeDefined();
    expect(stored.serie).toBeNull();
    expect(stored.disparo).toBeNull();
    expect(stored.observador).toBeNull();
  });

  it('resetForm restores values from the store', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    store.updateMaoTopography({ observador: 'obs-01' });

    fixture.componentInstance.resetForm();

    const formValues = (
      fixture.componentInstance as unknown as {
        formModel: () => { observador: string | null };
      }
    ).formModel();
    expect(formValues.observador).toBe('obs-01');
  });

  it('sends the entered comma decimal to the backend without rounding after blur', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const service = TestBed.inject(ShotMaoTopographyService);
    const fetchSpy = vi.spyOn(service, 'fetchShotMaoTopography').mockResolvedValue({
      maoTopographyData: { pieceX: 1.23456789 },
    });
    const updateSpy = vi.spyOn(service, 'updateShotMaoTopography').mockResolvedValue({});
    store.setFireTrialId('trial-123');
    fixture.componentInstance.onSerieSelected('series-1');
    fixture.componentInstance.onDisparoSelected('shot-1');
    await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledWith('trial-123', 'series-1', 'shot-1'));
    fixture.detectChanges();
    const [pieceXInput] = screen.getAllByRole('textbox', { name: 'X' });
    if (!pieceXInput) throw new Error('Piece X input was not rendered');
    expect(pieceXInput).toHaveValue('1,23456789');
    const user = userEvent.setup();
    await user.clear(pieceXInput);
    await user.type(pieceXInput, '3,46');
    await user.tab();

    await fixture.componentInstance.saveForm();

    expect(updateSpy).toHaveBeenCalledWith(
      'trial-123',
      'series-1',
      'shot-1',
      expect.objectContaining({ pieceX: 3.46 }),
    );
    expect(store.maoTopography().xPieza).toBe(3.46);
    expect(pieceXInput).toHaveValue('3,46');
    expect(fixture.componentInstance.formState().dirty).toBe(false);
  });

  it('numeric fields default to null when store has no data', async () => {
    const { fixture } = await renderWidget();
    const component = fixture.componentInstance as unknown as {
      piezaPosition: () => { x: number | null; y: number | null; z: number | null; unit: string } | null;
    };
    expect(component.piezaPosition()).toBeNull();
  });

  it('maoTopographyDistanciaBocaBlanco is null without full coords', async () => {
    await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    expect(store.maoTopographyDistanciaBocaBlanco()).toBeNull();
  });

  it('maoTopographyDistanciaBocaBlanco computes distance when all coords are set', async () => {
    await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    store.updateMaoTopography({
      xPieza: 0,
      yPieza: 0,
      zPieza: 0,
      xBlanco: 3,
      yBlanco: 4,
      zBlanco: 0,
    });
    // sqrt(3² + 4² + 0²) = 5
    expect(store.maoTopographyDistanciaBocaBlanco()).toBe(5);
  });

  it('calls fetchShotMaoTopography on selection when trialId, serie and shot are present', async () => {
    const { fixture } = await renderWidget();
    const execService = TestBed.inject(ShotMaoTopographyService);
    const store = TestBed.inject(ExecutionStore);
    const fetchSpy = vi.spyOn(execService, 'fetchShotMaoTopography').mockResolvedValue({
      maoTopographyData: {
        pieceX: 10,
        pieceY: 20,
        pieceZ: 30,
      },
    });

    store.setFireTrialId('trial-123');
    fixture.componentInstance.onSerieSelected('s-1');
    fixture.componentInstance.onDisparoSelected('d-1');

    await vi.waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith('trial-123', 's-1', 'd-1');
    });
  });

  it.each([
    { selectedSerie: 'series-2', expectedShot: 'shot-2-1' },
    { selectedSerie: 'series-empty', expectedShot: null },
  ])('selects $expectedShot when switching to $selectedSerie', async ({ selectedSerie, expectedShot }) => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const execService = TestBed.inject(ShotMaoTopographyService);
    const httpMock = TestBed.inject(HttpTestingController);
    const fetchSpy = vi.spyOn(execService, 'fetchShotMaoTopography').mockResolvedValue({
      maoTopographyData: { pieceX: 10, pieceY: 20, pieceZ: 30 },
    });

    store.setFireTrialId('trial-123');
    TestBed.tick();
    httpMock
      .expectOne((request) => request.url.endsWith('/planning/series'))
      .flush([
        { id: 'series-1', name: 'Serie 1', shots: [{ id: 'shot-1-1' }] },
        { id: 'series-2', name: 'Serie 2', shots: [{ id: 'shot-2-1' }, { id: 'shot-2-2' }] },
        { id: 'series-empty', name: 'Empty series', shots: [] },
      ]);
    TestBed.tick();
    await vi.waitFor(() => expect(store.planningSeries()).toHaveLength(3));
    fixture.componentInstance.onSerieSelected('series-1');
    fixture.componentInstance.onDisparoSelected('shot-1-1');
    fetchSpy.mockClear();

    fixture.componentInstance.onSerieSelected(selectedSerie);

    expect(store.maoTopography()).toMatchObject({ serie: selectedSerie, disparo: expectedShot });
    const expectedCalls = expectedShot === null ? [] : [['trial-123', selectedSerie, expectedShot]];
    expect(fetchSpy.mock.calls).toEqual(expectedCalls);
  });

  it('passes target context to the dialog without posting from the parent', async () => {
    const dialogResult = {
      action: 'apply' as const,
      updatedShotIds: ['shot-1'],
      observador: null,
    };
    const dialogOpen = vi.fn().mockReturnValue({ afterClosed: () => of(dialogResult) });
    const { fixture } = await render(MaoTopography, {
      inputs: { widgetId: 'test-mao-topo' },
      providers: [
        provideTestingEnvironment(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: WidgetStateService, useValue: mockWidgetStateService },
        { provide: MatDialog, useValue: { open: dialogOpen } },
        ExecutionStore,
        provideTranslateService(),
      ],
    });
    const store = TestBed.inject(ExecutionStore);
    const executionService = TestBed.inject(ShotMaoTopographyService);
    const httpMock = TestBed.inject(HttpTestingController);
    const bulkSpy = vi.spyOn(executionService, 'bulkConfigureMaoTopography');
    vi.spyOn(executionService, 'fetchShotMaoTopography').mockResolvedValue({});

    store.setFireTrialId('trial-123');
    TestBed.tick();
    const planningSeriesRequest = httpMock.expectOne((request) => request.url.endsWith('/planning/series'));
    planningSeriesRequest.flush([{ id: 'series-1', name: 'Serie 1', shots: [{ id: 'shot-1' }, { id: 'shot-2' }] }]);
    TestBed.tick();
    await vi.waitFor(() => expect(store.planningSeries()).toHaveLength(1));
    TestBed.inject(ExecutionStateService).executionProgressResource.set({
      series: [
        {
          seriesId: 'series-1',
          shots: [
            { shotId: 'shot-1', status: 'ACTIVE', updatedAt: '' },
            { shotId: 'shot-2', status: 'FIRED', updatedAt: '' },
          ],
        },
      ],
    });
    patchState(unprotected(store), { fireTrial: inProgressTrialForm });
    fixture.detectChanges();
    expect(fixture.componentInstance['isTrialReadOnly']()).toBe(false);

    await fixture.componentInstance.openMassConfig();

    expect(dialogOpen).toHaveBeenCalledWith(
      MaoTopographyMassConfigDialog,
      expect.objectContaining({
        data: expect.objectContaining({
          fireTrialId: 'trial-123',
          shotIdsBySeries: { 'series-1': ['shot-1'] },
        }),
      }),
    );
    expect(bulkSpy).not.toHaveBeenCalled();
  });

  it('clears fields when the selected shot has no topography data', async () => {
    const { fixture } = await renderWidget();
    const execService = TestBed.inject(ShotMaoTopographyService);
    const store = TestBed.inject(ExecutionStore);
    const component = fixture.componentInstance as unknown as {
      formModel: () => { observador: string | null };
      piezaPosition: (() => { x: number | null; y: number | null; z: number | null; unit: string } | null) & {
        set: (value: { x: number | null; y: number | null; z: number | null; unit: string } | null) => void;
      };
    };
    vi.spyOn(execService, 'fetchShotMaoTopography').mockResolvedValue({ maoTopographyData: null });
    store.updateMaoTopography({
      observador: 'obs-01',
      xPieza: 10,
      yPieza: 20,
      zPieza: 30,
      xBlanco: 40,
      yBlanco: 50,
      zBlanco: 60,
    });
    component.piezaPosition.set({ x: 10, y: 20, z: 30, unit: 'm' });
    fixture.detectChanges();

    store.setFireTrialId('trial-123');
    fixture.componentInstance.onSerieSelected('s-1');
    fixture.componentInstance.onDisparoSelected('d-1');

    await vi.waitFor(() => {
      expect(store.maoTopography()).toMatchObject({
        observador: null,
        xPieza: null,
        yPieza: null,
        zPieza: null,
        xBlanco: null,
        yBlanco: null,
        zBlanco: null,
      });
    });

    expect(component.piezaPosition()).toBeNull();
    expect(component.formModel().observador).toBeNull();

    const [pieceXInput] = screen.getAllByRole<HTMLInputElement>('textbox', { name: 'X' });
    if (!pieceXInput) throw new Error('Piece X input was not rendered');
    await userEvent.setup().click(pieceXInput);
    expect(pieceXInput).toHaveValue('');
  });

  it('clears previous shot values when the selected shot GET has no response', async () => {
    const { fixture } = await renderWidget();
    const execService = TestBed.inject(ShotMaoTopographyService);
    const store = TestBed.inject(ExecutionStore);
    const fetchSpy = vi.spyOn(execService, 'fetchShotMaoTopography').mockRejectedValue(new Error('No response'));
    const component = fixture.componentInstance as unknown as {
      piezaPosition: (() => { x: number | null; y: number | null; z: number | null; unit: string } | null) & {
        set: (value: { x: number | null; y: number | null; z: number | null; unit: string } | null) => void;
      };
    };
    store.updateMaoTopography({ xPieza: 10, yPieza: 20, zPieza: 30 });
    component.piezaPosition.set({ x: 10, y: 20, z: 30, unit: 'm' });
    fixture.detectChanges();
    store.setFireTrialId('trial-123');

    fixture.componentInstance.onSerieSelected('s-1');
    fixture.componentInstance.onDisparoSelected('d-1');

    await vi.waitFor(() => expect(fetchSpy).toHaveBeenCalledWith('trial-123', 's-1', 'd-1'));
    await vi.waitFor(() => expect(component.piezaPosition()).toBeNull());
    expect(store.maoTopography()).toMatchObject({ xPieza: null, yPieza: null, zPieza: null });
  });
});
