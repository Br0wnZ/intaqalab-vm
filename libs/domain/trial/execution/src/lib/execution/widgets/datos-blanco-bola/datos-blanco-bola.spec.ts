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
import { describe, expect, it } from 'vitest';

import { ExecutionStore } from '../../../+state/execution.store';
import { WidgetStateService } from '../../services/widget-state.service';
import { DatosBlancoBola } from './datos-blanco-bola';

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

describe('DatosBlancoBola', () => {
  const renderWidget = async (widgetId = 'test-datos-blanco-bola') => {
    const view = await render(DatosBlancoBola, {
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
      screen.getByRole('heading', { level: 3, name: 'TRIAL_EXECUTION.WIDGETS.DATOS_BLANCO_BOLA.TITLE' }),
    ).toBeInTheDocument();
  });

  it('formState widgetId matches input', async () => {
    const { fixture } = await renderWidget('my-widget-id');
    expect(fixture.componentInstance.formState().widgetId).toBe('my-widget-id');
  });

  it('allows saving ball data in PLANNED without an active shot', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    patchState(unprotected(store), { fireTrial: { ...inProgressTrialForm, status: TrialStatus.PLANNED } });
    fixture.componentInstance['blancoBolaPosition'].set({ x: 100.5, y: null, z: null, unit: 'm' });
    fixture.detectChanges();
    expect(store.isExecutionStarted()).toBe(false);
    expect(fixture.componentInstance['shotLock'].readOnly()).toBe(false);
    await fixture.componentInstance.saveForm();
    expect(store.datosBlancoBola().blancoBolax).toEqual({ value: '100.5', unit: 'm' });
    expect(fixture.componentInstance.formState().dirty).toBe(false);
  });

  it('formState starts clean (not dirty)', async () => {
    const { fixture } = await renderWidget();
    expect(fixture.componentInstance.formState().dirty).toBe(false);
    expect(fixture.componentInstance.formState().hasChanges).toBe(false);
  });

  it('setting a field marks widget as dirty', async () => {
    const { fixture } = await renderWidget();
    fixture.componentInstance['blancoBolaPosition'].set({ x: 123.4, y: null, z: null, unit: 'm' });
    expect(fixture.componentInstance.formState().dirty).toBe(true);
  });

  it('saveForm persists field values to the store', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    fixture.componentInstance['blancoBolaPosition'].set({ x: 100.5, y: null, z: null, unit: 'm' });
    await fixture.componentInstance.saveForm();
    expect(store.datosBlancoBola().blancoBolax).toEqual({ value: '100.5', unit: 'm' });
  });

  it('saveForm marks widget as clean', async () => {
    const { fixture } = await renderWidget();
    fixture.componentInstance['blancoBolaPosition'].set({ x: null, y: 50.0, z: null, unit: 'm' });
    await fixture.componentInstance.saveForm();
    expect(fixture.componentInstance.formState().dirty).toBe(false);
  });

  it('resetForm restores values from the store', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    fixture.componentInstance['bocaPiezaPosition'].set({ x: 999.9, y: null, z: null, unit: 'm' });
    fixture.componentInstance.resetForm();
    const stored = store.datosBlancoBola();
    expect(fixture.componentInstance['bocaPiezaPosition']()).toEqual({
      x: stored.bocaPiezaX?.value ? parseFloat(stored.bocaPiezaX.value) : null,
      y: stored.bocaPiezaY?.value ? parseFloat(stored.bocaPiezaY.value) : null,
      z: stored.bocaPiezaZ?.value ? parseFloat(stored.bocaPiezaZ.value) : null,
      unit: stored.bocaPiezaX?.unit ?? 'm',
    });
  });

  it('resetForm marks widget as clean', async () => {
    const { fixture } = await renderWidget();
    fixture.componentInstance['diametroBola'].set({ value: '0.155', unit: 'm' });
    fixture.componentInstance.resetForm();
    expect(fixture.componentInstance.formState().dirty).toBe(false);
  });

  it('setCurrentShot updates serie and disparo from active store state', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    fixture.componentInstance.setCurrentShot();
    const { serie, disparo } = fixture.componentInstance['selectorFormModel']();
    expect(serie).toBe(store.activeSerieId() ?? store.datosBlancoBola().serie);
    expect(disparo).toBe(store.activeShotId() ?? 'disparo-1');
  });

  it('datosBlancoBola state is defined in the store', async () => {
    await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    expect(store.datosBlancoBola()).toBeDefined();
    expect(store.datosBlancoBola().serieOptions.length).toBeGreaterThan(0);
    expect(store.datosBlancoBola().disparoOptions.length).toBeGreaterThan(0);
  });

  it('estadoLabel returns "En curso" for EN_CURSO state', async () => {
    const { fixture } = await renderWidget();
    expect(fixture.componentInstance['estadoLabel']()).toBe('En curso');
  });
});
