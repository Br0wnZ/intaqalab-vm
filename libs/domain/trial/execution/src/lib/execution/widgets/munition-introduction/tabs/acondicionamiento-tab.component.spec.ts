import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideTestingEnvironment } from '@intaqalab/config';
import { AuthService, Role } from '@intaqalab/core';
import { TemperatureUnitEnum, type TrialCreateModifyForm, TrialStatus } from '@intaqalab/models';
import { patchState } from '@ngrx/signals';
import { unprotected } from '@ngrx/signals/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { fireEvent, render, screen, waitFor } from '@testing-library/angular';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ExecutionStore } from '../../../../+state/execution.store';
import { ShotMunitionService } from '../../../../data-access';
import { CalibryStatusField } from '../../../../execution/directives/calibry-status-field.directive';
import { MunitionAcondicionamientoTabComponent } from './acondicionamiento-tab.component';

const inProgressTrial: TrialCreateModifyForm = {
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

describe('MunitionAcondicionamientoTabComponent', () => {
  const runSetup = async () => {
    const view = await render(MunitionAcondicionamientoTabComponent, {
      providers: [
        provideTestingEnvironment(),
        provideHttpClient(),
        provideHttpClientTesting(),
        ExecutionStore,
        provideTranslateService(),
      ],
    });

    const store = TestBed.inject(ExecutionStore);
    return { view, store };
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders the component and fields correctly', async () => {
    await runSetup();
    expect(screen.getByText('TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.COMPONENTE_LABEL')).toBeInTheDocument();
    expect(screen.getByText('TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.TIEMPO_CAMARA_LABEL')).toBeInTheDocument();
    expect(screen.getByText('TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.EQUIPO_LABEL')).toBeInTheDocument();
    expect(screen.getByText('TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.TEMPERATURA_LABEL')).toBeInTheDocument();
    expect(screen.getByText('TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.OBSERVACIONES_LABEL')).toBeInTheDocument();
    expect(
      screen.getByText('TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.TEMPERATURA_PROGRAMADA_LABEL'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.FECHA_HORA_ENTRADA_LABEL'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.FECHA_HORA_SALIDA_LABEL'),
    ).toBeInTheDocument();
  });

  it('recalculates conditioning with Calibry and refreshes the selected shot data', async () => {
    const { view, store } = await runSetup();
    TestBed.inject(AuthService).setRoles([Role.INTAQALAB_ADMIN]);
    patchState(unprotected(store), {
      fireTrialId: 'trial-123',
      fireTrial: inProgressTrial,
    });
    store.updateMunitionIntroductionSelector({ serie: 'series-1', disparo: 'shot-1' });
    store.loadMunitionIntroductionRemoteResponse(
      {
        munitionData: [{ componentId: 'munition-local', conditioningData: { programmedTemperature: 15 } }],
      },
      'munition-local',
    );
    view.fixture.detectChanges();

    const calculation = { procedure: 'CET_ACON_MUNI' as const, status: 'UP_TO_DATE' as const };
    const recalculateSpy = vi.spyOn(store, 'recalculateCalibryCalculation').mockResolvedValue(calculation);
    const fetchShotSpy = vi.spyOn(TestBed.inject(ShotMunitionService), 'fetchShotMunition').mockResolvedValue({
      calibryCalculation: { status: 'UP_TO_DATE' },
      munitionData: [
        {
          componentId: 'f164dc7c-95b5-4527-a638-579bac4a15c6',
          conditioningData: { programmedTemperature: 18.8 },
        },
      ],
    });

    const refreshButton = screen.getByRole('button', {
      name: 'TRIAL_EXECUTION.WIDGETS.SEGUIMIENTO.RECALCULATE_CALIBRY',
    });
    expect(refreshButton.parentElement?.className).toContain('flex');
    expect(refreshButton.parentElement?.className).toContain('gap-1');

    fireEvent.click(refreshButton);

    await waitFor(() => {
      expect(recalculateSpy).toHaveBeenCalledWith('trial-123', 'CET_ACON_MUNI');
      expect(fetchShotSpy).toHaveBeenCalledWith('trial-123', 'series-1', 'shot-1');
      expect(store.munitionIntroduction().calibryCalculation?.status).toBe('UP_TO_DATE');
      expect(store.munitionIntroduction().acondicionamiento.temperaturaCorregida).toBe(18.8);
    });
    expect(
      screen.getByRole('textbox', {
        name: 'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.TEMPERATURA_PROGRAMADA_LABEL',
      }),
    ).toHaveValue(view.fixture.componentInstance.temperaturaCorregidaDisplay());
  });

  it('starts not dirty', async () => {
    const { view } = await runSetup();
    expect(view.fixture.componentInstance.isDirty()).toBe(false);
  });

  it('uses execution GET temperature and preserves its Planning ownership flag', async () => {
    const { view, store } = await runSetup();
    store.updateMunitionIntroductionAcondicionamiento({
      temperatura: -5,
      temperaturaUnit: TemperatureUnitEnum.CELSIUS,
      temperaturaReadOnly: true,
    });
    view.fixture.componentInstance.applyData(store.munitionIntroduction().acondicionamiento);

    expect(view.fixture.componentInstance.temperaturaFromCamara()).toBe(-5);
    expect(
      screen.getByRole('textbox', {
        name: 'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.TEMPERATURA_LABEL',
      }),
    ).toHaveAttribute('readonly');
    expect(view.fixture.componentInstance.getFormUpdates()).toMatchObject({
      temperatura: -5,
      temperaturaUnit: TemperatureUnitEnum.CELSIUS,
      temperaturaReadOnly: true,
    });
  });

  it('renders programmed temperature as readonly localized value with Calibry status feedback', async () => {
    const { view, store } = await runSetup();
    store.updateMunitionIntroductionAcondicionamiento({ temperaturaCorregida: 12.345 });
    store.loadMunitionIntroductionRemoteResponse({
      calibryCalculation: { status: 'UP_TO_DATE' },
      munitionData: [],
    });
    view.fixture.detectChanges();

    const programmedTemperature = screen.getByRole('textbox', {
      name: 'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.TEMPERATURA_PROGRAMADA_LABEL',
    });
    expect(programmedTemperature).toHaveAttribute('readonly');
    expect(programmedTemperature).toHaveValue(view.fixture.componentInstance.temperaturaCorregidaDisplay());

    const calibryField = view.fixture.debugElement.query(By.directive(CalibryStatusField));
    expect(calibryField).toBeDefined();
    expect(calibryField.nativeElement).toHaveAttribute('data-calibry-state', 'up-to-date');
  });

  it('allows editing and saving temperature when GET marks it as editable', async () => {
    const { view, store } = await runSetup();
    store.updateMunitionIntroductionAcondicionamiento({
      temperatura: 18,
      temperaturaUnit: TemperatureUnitEnum.CELSIUS,
      temperaturaReadOnly: false,
    });
    view.fixture.componentInstance.applyData(store.munitionIntroduction().acondicionamiento);
    view.fixture.detectChanges();

    const input = screen.getByRole('textbox', {
      name: 'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.TEMPERATURA_LABEL',
    });
    expect(input).not.toHaveAttribute('readonly');

    fireEvent.input(input, { target: { value: '21' } });

    expect(view.fixture.componentInstance.temperaturaField()).toBe(21);
    expect(view.fixture.componentInstance.isDirty()).toBe(true);
    expect(view.fixture.componentInstance.getFormUpdates()).toMatchObject({ temperatura: 21 });
  });

  it('allows editing the entry date and time', async () => {
    const { view } = await runSetup();
    const input = screen.getByLabelText('TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.FECHA_HORA_ENTRADA_LABEL');

    expect(input).toHaveAttribute('type', 'datetime-local');
    expect(input).toHaveAttribute('step', '1');
    expect(input).not.toHaveAttribute('readonly');

    fireEvent.input(input, { target: { value: '2026-10-21T09:30:01' } });

    expect(view.fixture.componentInstance.fechaHoraEntradaField()).toBe('2026-10-21T09:30:01');
  });

  it('allows editing the exit date and time', async () => {
    const { view } = await runSetup();
    const input = screen.getByLabelText('TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.FECHA_HORA_SALIDA_LABEL');

    expect(input).toHaveAttribute('type', 'datetime-local');
    expect(input).toHaveAttribute('step', '1');
    expect(input).not.toHaveAttribute('readonly');

    fireEvent.input(input, { target: { value: '2026-10-21T10:45:02' } });

    expect(view.fixture.componentInstance.fechaHoraSalidaField()).toBe('2026-10-21T10:45:02');
  });

  it('save updates the store', async () => {
    const { view, store } = await runSetup();
    const storeSpy = vi.spyOn(store, 'updateMunitionIntroductionAcondicionamiento');

    view.fixture.componentInstance.save();

    expect(storeSpy).toHaveBeenCalled();
  });

  it('reset restores form model from store', async () => {
    const { view } = await runSetup();
    view.fixture.componentInstance.acondFormModel.set({
      componente: 'test-comp',
      camara: 'test-camara',
    });

    view.fixture.componentInstance.reset();

    expect(view.fixture.componentInstance.acondFormModel().componente).toBeNull();
  });
});
