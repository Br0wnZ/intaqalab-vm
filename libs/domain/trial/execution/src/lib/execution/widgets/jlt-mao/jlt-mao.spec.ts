import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import type { Provider } from '@angular/core';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { MatSelectHarness } from '@angular/material/select/testing';
import { provideTestingEnvironment } from '@intaqalab/config';
import { AuthService, Role } from '@intaqalab/core';
import { PlanningPicketsService, PlanningSeriesService } from '@intaqalab/data-access-planning';
import { TimeUnitEnum, type TrialCreateModifyForm, TrialStatus } from '@intaqalab/models';
import { type AppLocale, LOCALE_SIGNAL } from '@intaqalab/utils';
import { patchState } from '@ngrx/signals';
import { unprotected } from '@ngrx/signals/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';

import { ExecutionStore } from '../../../+state/execution.store';
import {
  CalibryCalculationService,
  ExecutionStateService,
  PlanningFuseService,
  ShotJltMaoService,
} from '../../../data-access';
import type { ShotJltMaoResponse } from '../../models/shot-jlt-mao.models';
import { JltMaoAngleUnitEnum as AngleUnitEnum } from '../../models/shot-jlt-mao.models';
import { WidgetStateService } from '../../services/widget-state.service';
import { JltMao } from './jlt-mao';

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

describe('JltMao', () => {
  const renderWidget = async (providers: Provider[] = []) => {
    const view = await render(JltMao, {
      componentInputs: { widgetId: 'test-jlt-mao' },
      providers: [
        provideTestingEnvironment(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: WidgetStateService, useValue: mockWidgetStateService },
        ExecutionStore,
        provideTranslateService(),
        ...providers,
      ],
    });
    patchState(unprotected(TestBed.inject(ExecutionStore)), { fireTrial: inProgressTrialForm });
    return view;
  };

  it('renders without errors and starts clean', async () => {
    const { fixture } = await renderWidget();
    expect(
      screen.getByRole('heading', { level: 3, name: 'TRIAL_EXECUTION.WIDGETS.JLT_MAO.TITLE' }),
    ).toBeInTheDocument();
    expect(fixture.componentInstance.formState().dirty).toBe(false);
  });

  it('keeps OLT and picket mutually exclusive and disables angular difference when OLT is provided', async () => {
    const { fixture } = await renderWidget();
    const component = fixture.componentInstance;
    TestBed.inject(AuthService).setRoles([Role.INTAQALAB_ADMIN]);
    component['formModel'].set({ serie: 'series', disparo: 'shot', piqueta: null });

    expect(component['oltReadOnly']()).toBe(false);
    expect(component['piquetaDisabled']()).toBe(false);
    expect(component['angularDifferenceReadOnly']()).toBe(false);

    component.onOltChanged({ value: '40', unit: AngleUnitEnum.MILS });

    expect(component['piquetaDisabled']()).toBe(true);
    expect(component['angularDifferenceReadOnly']()).toBe(true);
    component.onPiquetaSelected('123');
    expect(component['formModel']().piqueta).toBeNull();

    component.onOltChanged(null);
    expect(component['piquetaDisabled']()).toBe(false);
    expect(component['angularDifferenceReadOnly']()).toBe(false);
    component.onPiquetaSelected('123');

    expect(component['oltField']()).toBeNull();
    expect(component['oltReadOnly']()).toBe(true);
    expect(component['piquetaDisabled']()).toBe(false);
    expect(component['angularDifferenceReadOnly']()).toBe(false);
    component.onOltChanged({ value: '50', unit: AngleUnitEnum.MILS });
    expect(component['oltField']()).toBeNull();
  });

  it('displays the picket serial number when the selector is enabled', async () => {
    const { fixture } = await renderWidget();
    const component = fixture.componentInstance;
    TestBed.inject(AuthService).setRoles([Role.INTAQALAB_ADMIN]);
    component['oltField'].set(null);
    TestBed.inject(PlanningPicketsService).resource.set({
      totalElements: 1,
      items: [
        {
          id: 21804,
          tag: 'IT-00013390',
          serialNumber: 'B-4',
          denominationId: null,
          denominationName: null,
          modelName: 'PIQUETA',
          modelId: 10668,
        },
      ],
    });

    expect(component['piquetaDisabled']()).toBe(false);
    expect(component['piquetaOptions']()).toEqual([{ value: '21804', label: 'B-4' }]);
  });

  it('shows OLT as placeholder only when empty OLT field is editable', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    TestBed.inject(AuthService).setRoles([Role.INTAQALAB_ADMIN]);
    fixture.componentInstance['formModel'].set({ serie: 'series-1', disparo: 'shot-1', piqueta: null });
    store.updateJltMao({ serie: 'series-1', disparo: 'shot-1' });
    store.applyShotJltMaoResponse({
      jltMaoData: { lineOfFireOrientation: null, lineOfFireOrientationReadOnly: false },
    });
    fixture.componentInstance.resetForm();
    fixture.detectChanges();

    expect(screen.getByPlaceholderText('OLT')).toBeInTheDocument();

    store.applyShotJltMaoResponse({
      jltMaoData: { lineOfFireOrientation: null, lineOfFireOrientationReadOnly: true },
    });
    fixture.componentInstance.resetForm();
    fixture.detectChanges();

    expect(screen.getByPlaceholderText('0,000')).toBeInTheDocument();
  });

  it('disables JLT MAO header inputs for FIRED shots', async () => {
    const { fixture } = await renderWidget();
    fixture.componentInstance.onSerieSelected('series');
    fixture.componentInstance.onDisparoSelected('fired');
    TestBed.inject(ExecutionStateService).executionProgressResource.set({
      series: [
        {
          seriesId: 'series',
          shots: [{ shotId: 'fired', status: 'FIRED', updatedAt: '' }],
        },
      ],
    });
    fixture.detectChanges();

    expect(screen.getByPlaceholderText('TRIAL_EXECUTION.WIDGETS.JLT_MAO.TTN_PLACEHOLDER')).toBeDisabled();
  });

  it('shows a loading skeleton while selected shot data is being fetched', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    let resolveFetch: ((response: ShotJltMaoResponse) => void) | undefined;
    const pendingFetch = new Promise<ShotJltMaoResponse>((resolve) => {
      resolveFetch = resolve;
    });
    vi.spyOn(TestBed.inject(ShotJltMaoService), 'fetchShotJltMao').mockReturnValue(pendingFetch);
    patchState(unprotected(store), { fireTrialId: 'trial-loading' });
    fixture.componentInstance['formModel'].set({ serie: 'series-1', disparo: 'shot-1', piqueta: null });
    fixture.componentInstance.onDisparoSelected('shot-1');
    fixture.detectChanges();

    expect(fixture.componentInstance['isLoading']()).toBe(true);
    expect(
      screen.queryByRole('heading', { level: 3, name: 'TRIAL_EXECUTION.WIDGETS.JLT_MAO.TITLE' }),
    ).not.toBeInTheDocument();

    if (!resolveFetch) {
      throw new Error('Expected selected-shot request to be pending');
    }
    resolveFetch({ jltMaoData: { theoreticalInitialVelocity: 812 } });

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(fixture.componentInstance['isLoading']()).toBe(false);
      expect(
        screen.getByRole('heading', { level: 3, name: 'TRIAL_EXECUTION.WIDGETS.JLT_MAO.TITLE' }),
      ).toBeInTheDocument();
    });
  });

  it('shows a translated load error and retries selected shot data', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const fetch = vi
      .spyOn(TestBed.inject(ShotJltMaoService), 'fetchShotJltMao')
      .mockRejectedValue(new Error('Request failed'));
    patchState(unprotected(store), { fireTrialId: 'trial-error' });
    fixture.componentInstance['formModel'].set({ serie: 'series-1', disparo: 'shot-1', piqueta: null });
    fixture.componentInstance.onDisparoSelected('shot-1');

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(
        screen.getByRole('heading', { name: 'TRIAL_EXECUTION.WIDGETS.JLT_MAO.LOAD_ERROR_TITLE' }),
      ).toBeInTheDocument();
    });
    expect(screen.getByText('TRIAL_EXECUTION.WIDGETS.JLT_MAO.LOAD_ERROR_DETAIL')).toBeInTheDocument();

    fetch.mockResolvedValue({ jltMaoData: { theoreticalInitialVelocity: 812 } });
    await userEvent.setup().click(screen.getByRole('button', { name: 'TRIAL_EXECUTION.WIDGETS.SEGUIMIENTO.RELOAD' }));

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(
        screen.getByRole('heading', { level: 3, name: 'TRIAL_EXECUTION.WIDGETS.JLT_MAO.TITLE' }),
      ).toBeInTheDocument();
    });
    expect(fetch).toHaveBeenCalledWith('trial-error', 'series-1', 'shot-1');
  });

  it('does not expose a Calibry refresh action or reload the selected shot when recalculation completes', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    patchState(unprotected(store), { fireTrialId: 'trial-calibry' });
    fixture.componentInstance['formModel'].set({ serie: 'series-1', disparo: 'shot-1', piqueta: null });
    const fetch = vi.spyOn(TestBed.inject(ShotJltMaoService), 'fetchShotJltMao').mockResolvedValue({
      jltMaoData: { theoreticalInitialVelocity: 812.3456789 },
    });
    vi.spyOn(TestBed.inject(CalibryCalculationService), 'recalculateCalibryCalculation').mockResolvedValue({
      procedure: 'CET_MAO',
      status: 'UP_TO_DATE',
    });
    await store.recalculateCalibryCalculation('trial-calibry', 'CET_MAO');
    fixture.detectChanges();
    expect(fetch).not.toHaveBeenCalled();
    expect(
      screen.queryByRole('button', { name: 'TRIAL_EXECUTION.WIDGETS.SEGUIMIENTO.RECALCULATE_CALIBRY' }),
    ).not.toBeInTheDocument();
  });

  it('shows HTTP 200 Calibry errors without reloading the shot', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    TestBed.inject(AuthService).setRoles([Role.INTAQALAB_ADMIN]);
    patchState(unprotected(store), { fireTrialId: 'trial-calibry' });
    const fetch = vi.spyOn(TestBed.inject(ShotJltMaoService), 'fetchShotJltMao');
    vi.spyOn(TestBed.inject(CalibryCalculationService), 'recalculateCalibryCalculation').mockResolvedValue({
      procedure: 'CET_MAO',
      status: 'ERROR',
      error: { code: 'CALIBRY_UNAVAILABLE', message: 'Calibry unavailable' },
    });
    await store.recalculateCalibryCalculation('trial-calibry', 'CET_MAO');
    fixture.detectChanges();
    expect(screen.getByRole('alert')).toHaveTextContent('Calibry unavailable');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('uses backend flags and Calibry results without querying Planning fuse data', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const fuse = vi.spyOn(TestBed.inject(PlanningFuseService), 'fetchPlanningFuseGraduation');
    store.applyShotJltMaoResponse({
      jltMaoData: {
        lineOfFireOrientation: 15.123456789,
        lineOfFireOrientationUnit: AngleUnitEnum.DEGREES,
        lineOfFireOrientationReadOnly: true,
        shootingAngle: 0,
        shootingAngleReadOnly: true,
        shootingAngleUnit: AngleUnitEnum.RAD,
        fuseGraduation: 3.46,
        fuseGraduationReadOnly: true,
        picketId: 21250,
      },
      calibryResult: {
        picketBearing: -3054.652735081932,
        picketBearingUnit: AngleUnitEnum.MILS,
        calculatedAngularDifference: 545.347264918068,
      },
    });
    fixture.componentInstance.resetForm();
    fixture.detectChanges();
    const component = fixture.componentInstance;
    expect(component['oltDisplayField']()).toEqual({ value: '15.123456789', unit: AngleUnitEnum.DEGREES });
    expect(component['angularDifferenceDisplayField']()?.value).toBe('545.347264918068');
    expect(component['anguloTiroReadOnly']()).toBe(true);
    expect(component['graduacionEspoletaReadOnly']()).toBe(true);
    expect(component.formState().dirty).toBe(false);
    const picket = await TestbedHarnessEnvironment.loader(fixture).getHarness(
      MatSelectHarness.with({
        label: 'TRIAL_EXECUTION.WIDGETS.JLT_MAO.PIQUETA_LABEL',
      }),
    );
    expect(await picket.isDisabled()).toBe(true);
    component.onOltChanged({ value: '40', unit: AngleUnitEnum.MILS });
    component.onOltChanged({ value: '40', unit: AngleUnitEnum.MILS });
    expect(component.formState().dirty).toBe(false);
    expect(fuse).not.toHaveBeenCalled();
  });

  it('refreshes only Calibry results when execution state updatedAt changes', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const component = fixture.componentInstance;
    const shotService = TestBed.inject(ShotJltMaoService);
    const fetch = vi.spyOn(shotService, 'fetchShotJltMao').mockResolvedValue({
      jltMaoData: { theoreticalInitialVelocity: 1 },
      calibryCalculation: { status: 'UP_TO_DATE' },
      calibryResult: {
        picketBearing: 400,
        picketBearingUnit: AngleUnitEnum.MILS,
        calculatedAngularDifference: 444,
        calculatedAngularDifferenceUnit: AngleUnitEnum.MILS,
        actualLineOfFireOrientation: 555,
        actualLineOfFireOrientationUnit: AngleUnitEnum.MILS,
      },
    });
    patchState(unprotected(store), { fireTrialId: 'trial-refresh' });
    store.updateJltMao({ serie: 'series-1', disparo: 'shot-1' });
    component['formModel'].set({ serie: 'series-1', disparo: 'shot-1', piqueta: null });
    store.applyShotJltMaoResponse({
      jltMaoData: {
        theoreticalInitialVelocity: 100,
        lineOfFireOrientation: null,
        lineOfFireOrientationReadOnly: true,
      },
      calibryCalculation: { status: 'PENDING' },
      calibryResult: {
        picketBearing: 200,
        picketBearingUnit: AngleUnitEnum.MILS,
        calculatedAngularDifference: 222,
        calculatedAngularDifferenceUnit: AngleUnitEnum.MILS,
        actualLineOfFireOrientation: 333,
        actualLineOfFireOrientationUnit: AngleUnitEnum.MILS,
      },
    });
    component.resetForm();
    component['velocidadInicialField'].set({ value: '999', unit: 'm/s' });

    const executionState = TestBed.inject(ExecutionStateService).executionStateResource;
    executionState.set({
      status: 'ACTIVE',
      activeSeriesId: null,
      activeShotId: null,
      updatedAt: '2026-12-03T10:00:00Z',
    });
    fixture.detectChanges();

    executionState.set({
      status: 'ACTIVE',
      activeSeriesId: null,
      activeShotId: null,
      updatedAt: '2026-12-03T10:01:00Z',
    });
    fixture.detectChanges();

    await vi.waitFor(() => {
      expect(fetch).toHaveBeenCalledWith('trial-refresh', 'series-1', 'shot-1');
      expect(store.jltMao().remote?.calibryResult?.calculatedAngularDifference).toBe(444);
    });

    expect(store.jltMao().remote?.jltMaoData?.theoreticalInitialVelocity).toBe(100);
    expect(component['velocidadInicialField']()).toEqual({ value: '999', unit: 'm/s' });
    expect(component['angularDifferenceDisplayField']()?.value).toBe('444');
    expect(component['oltDisplayField']()?.value).toBe('555');
    expect(component['calibryStatusLabel']()).toBe('TRIAL_EXECUTION.WIDGETS.SEGUIMIENTO.CALIBRY_STATUS_UP_TO_DATE');
    expect(component.formState().dirty).toBe(true);
  });

  it('keeps returned manual values editable and resets missing data between shots', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    vi.spyOn(TestBed.inject(ShotJltMaoService), 'fetchShotJltMao')
      .mockResolvedValueOnce({
        jltMaoData: { shootingAngle: 3.46, fuseGraduation: 0, theoreticalInitialVelocity: 812 },
      })
      .mockResolvedValueOnce({ jltMaoData: null, calibryResult: null });
    patchState(unprotected(store), { fireTrialId: 'trial-123' });
    fixture.componentInstance['formModel'].set({ serie: 'series', disparo: 'one', piqueta: null });
    fixture.componentInstance.onDisparoSelected('one');
    await vi.waitFor(() => expect(store.jltMao().anguloTiro).toBe(3.46));
    expect(fixture.componentInstance['anguloTiroReadOnly']()).toBe(false);
    expect(fixture.componentInstance['graduacionEspoletaReadOnly']()).toBe(false);
    fixture.componentInstance.onDisparoSelected('two');
    await vi.waitFor(() => expect(store.jltMao().remote?.jltMaoData).toBeNull());
    expect(fixture.componentInstance['velocidadInicialField']()).toBeNull();
    expect(fixture.componentInstance['graduacionEspoletaField']()).toBeNull();
    expect(fixture.componentInstance.formState().dirty).toBe(false);
  });

  it('omits all locked fields and units from PUT and applies its authoritative response', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    const response: ShotJltMaoResponse = {
      jltMaoData: { lineOfFireOrientationReadOnly: true, shootingAngleReadOnly: true, fuseGraduationReadOnly: true },
    };
    store.updateJltMao({ serie: 'series', disparo: 'shot' });
    store.applyShotJltMaoResponse(response);
    fixture.componentInstance.resetForm();
    patchState(unprotected(store), { fireTrialId: 'trial-123' });
    fixture.componentInstance['velocidadInicialField'].set({ value: '812.345678901', unit: 'm/s' });
    const update = vi.spyOn(TestBed.inject(ShotJltMaoService), 'updateShotJltMao').mockResolvedValue({
      ...response,
      jltMaoData: { ...response.jltMaoData, theoreticalInitialVelocity: 812.345678901 },
    });
    await fixture.componentInstance.saveForm();
    const body = update.mock.calls[0]?.[3];
    expect(body).toBeDefined();
    for (const key of [
      'shootingAngle',
      'shootingAngleUnit',
      'lineOfFireOrientation',
      'lineOfFireOrientationUnit',
      'fuseGraduation',
      'fuseGraduationUnit',
      'picketId',
      'angularDifference',
      'angularDifferenceUnit',
    ]) {
      expect(body).not.toHaveProperty(key);
    }
    expect(body?.theoreticalInitialVelocity).toBe(812.345678901);
    expect(store.jltMao().velocidadInicialTeorica).toBe(812.345678901);
    expect(fixture.componentInstance.formState().dirty).toBe(false);
  });

  it('excludes FIRED shots from bulk configuration targets', async () => {
    const open = vi.fn().mockReturnValue({
      afterClosed: () =>
        of({
          action: 'apply',
          series: ['series'],
          anguloTiro: { value: '5', unit: AngleUnitEnum.MILS },
          velocidadInicial: { value: '812.345678901', unit: 'm/s' },
          orientation: { lineOfFireOrientation: 600, seriesIds: ['series'] },
          picketId: 21250,
        }),
    });
    const { fixture } = await renderWidget([{ provide: MatDialog, useValue: { open } }]);
    const service = TestBed.inject(ShotJltMaoService);
    const store = TestBed.inject(ExecutionStore);
    const fetch = vi.spyOn(service, 'fetchBulkShotJltMao').mockImplementation(async (_trial, _series, shot) => ({
      jltMaoData: { shootingAngleReadOnly: shot === 'three', lineOfFireOrientationReadOnly: shot === 'three' },
    }));
    const bulk = vi.spyOn(service, 'bulkConfigureJltMao').mockResolvedValue({ updatedShotIds: ['one', 'two'] });
    TestBed.inject(PlanningSeriesService).load('trial');
    TestBed.tick();
    TestBed.inject(HttpTestingController)
      .expectOne((req) => req.url.endsWith('/planning/series'))
      .flush([{ id: 'series', name: 'Series', shots: [{ id: 'one' }, { id: 'two' }, { id: 'three' }] }]);
    await vi.waitFor(() => expect(fixture.componentInstance['serieOptions']()).toHaveLength(1));
    patchState(unprotected(store), { fireTrialId: 'trial' });
    TestBed.inject(ExecutionStateService).executionProgressResource.set({
      series: [
        {
          seriesId: 'series',
          shots: [
            { shotId: 'one', status: 'ACTIVE', updatedAt: '' },
            { shotId: 'two', status: 'FIRED', updatedAt: '' },
            { shotId: 'three', status: 'PENDING', updatedAt: '' },
          ],
        },
      ],
    });
    await fixture.componentInstance.openMassConfig();
    expect(fetch).toHaveBeenCalledWith('trial', 'series', 'one');
    expect(fetch).toHaveBeenCalledWith('trial', 'series', 'three');
    expect(fetch).not.toHaveBeenCalledWith('trial', 'series', 'two');
    expect(bulk).toHaveBeenCalledExactlyOnceWith('trial', {
      assignedShotIds: ['one', 'three'],
      theoreticalInitialVelocity: 812.345678901,
    });
  });

  it.each<{ locale: AppLocale; input: string }>([
    { locale: 'es-ES', input: '3,46' },
    { locale: 'en-US', input: '3.46' },
  ])('saves exact numeric values after editing and repeated blur in $locale', async ({ locale, input }) => {
    const { fixture } = await renderWidget([{ provide: LOCALE_SIGNAL, useValue: signal<AppLocale>(locale) }]);
    const store = TestBed.inject(ExecutionStore);
    store.updateJltMao({ serie: 'series', disparo: 'shot' });
    store.applyShotJltMaoResponse({ jltMaoData: { theoreticalInitialVelocity: 812.345678901 } });
    fixture.componentInstance.resetForm();
    fixture.detectChanges();
    const user = userEvent.setup();
    const field = screen.getByPlaceholderText('TRIAL_EXECUTION.WIDGETS.JLT_MAO.VELOCIDAD_INICIAL_PLACEHOLDER');
    await user.click(field);
    await user.clear(field);
    await user.type(field, input);
    await user.tab();
    await user.click(field);
    await user.tab();
    patchState(unprotected(store), { fireTrialId: 'trial' });
    const update = vi
      .spyOn(TestBed.inject(ShotJltMaoService), 'updateShotJltMao')
      .mockResolvedValue({ jltMaoData: { theoreticalInitialVelocity: 3.46 } });
    await fixture.componentInstance.saveForm();
    expect(update.mock.calls[0]?.[3].theoreticalInitialVelocity).toBe(3.46);
    expect(store.jltMao().velocidadInicialTeorica).toBe(3.46);
    expect(fixture.componentInstance.formState().dirty).toBe(false);

    await user.click(field);
    await user.clear(field);
    await user.paste(locale === 'es-ES' ? '812,345678901' : '812.345678901');
    await user.tab();
    await user.click(field);
    await user.tab();
    update.mockResolvedValue({ jltMaoData: { theoreticalInitialVelocity: 812.345678901 } });
    await fixture.componentInstance.saveForm();
    expect(update.mock.lastCall?.[3].theoreticalInitialVelocity).toBe(812.345678901);
  });

  it('keeps edits dirty and does not update the radar when PUT fails', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    store.updateJltMao({ serie: 'series', disparo: 'shot' });
    fixture.componentInstance.resetForm();
    patchState(unprotected(store), { fireTrialId: 'trial' });
    fixture.componentInstance['velocidadInicialField'].set({ value: '800.123456789', unit: 'm/s' });
    const radar = vi.spyOn(store, 'updateRadarTrayectographyMaoData');
    vi.spyOn(TestBed.inject(ShotJltMaoService), 'updateShotJltMao').mockRejectedValue(new Error('PUT failed'));
    await expect(fixture.componentInstance.saveForm()).rejects.toThrow('PUT failed');
    expect(radar).not.toHaveBeenCalled();
    expect(fixture.componentInstance.formState().dirty).toBe(true);
    expect(store.jltMao().velocidadInicialTeorica).toBeNull();
  });

  it.each<AppLocale>(['es-ES', 'en-US'])(
    'saves every visible edited field, including grouped integers, in %s',
    async (locale) => {
      const { fixture } = await renderWidget([{ provide: LOCALE_SIGNAL, useValue: signal<AppLocale>(locale) }]);
      const store = TestBed.inject(ExecutionStore);
      store.updateJltMao({ serie: 'series', disparo: 'shot' });
      store.applyShotJltMaoResponse({ jltMaoData: {} });
      fixture.componentInstance.resetForm();
      fixture.detectChanges();
      const user = userEvent.setup();
      await user.type(screen.getByPlaceholderText('TRIAL_EXECUTION.WIDGETS.JLT_MAO.TTN_PLACEHOLDER'), 'TTN-15');
      const flightTime = screen.getByPlaceholderText('TRIAL_EXECUTION.WIDGETS.JLT_MAO.TIEMPO_VUELO_PLACEHOLDER');
      await user.type(flightTime, '1234567');
      await user.tab();
      expect(flightTime).toHaveValue(locale === 'es-ES' ? '1.234.567' : '1,234,567');
      const distance = screen.getByPlaceholderText(
        'TRIAL_EXECUTION.WIDGETS.JLT_MAO.DISTANCIA_FUNCIONAMIENTO_PLACEHOLDER',
      );
      await user.type(distance, '2345678');
      await user.tab();
      expect(distance).toHaveValue(locale === 'es-ES' ? '2.345.678' : '2,345,678');
      patchState(unprotected(store), { fireTrialId: 'trial' });
      const update = vi.spyOn(TestBed.inject(ShotJltMaoService), 'updateShotJltMao').mockResolvedValue({
        jltMaoData: { numericFiringTable: 'TTN-15', theoreticalFlightTime: 1234567, functioningDistance: 2345678 },
      });
      await fixture.componentInstance.saveForm();
      expect(update.mock.lastCall?.[3]).toMatchObject({
        numericFiringTable: 'TTN-15',
        theoreticalFlightTime: 1234567,
        functioningDistance: 2345678,
      });
    },
  );

  it('preserves backend units and exposes calculation failures to non-admin users', async () => {
    const { fixture } = await renderWidget();
    const store = TestBed.inject(ExecutionStore);
    TestBed.inject(AuthService).setRoles([Role.INTAQALAB_VIEWER]);
    store.updateJltMao({ serie: 'series', disparo: 'shot' });
    const response: ShotJltMaoResponse = {
      jltMaoData: {
        theoreticalFlightTime: 812.345678901,
        theoreticalFlightTimeUnit: TimeUnitEnum.MS,
        shootingAngle: 3.46123456789,
        shootingAngleUnit: AngleUnitEnum.RAD,
      },
      calibryCalculation: { status: 'ERROR', error: { code: 'MAO_ERROR', message: 'Backend calculation failed' } },
    };
    store.applyShotJltMaoResponse(response);
    fixture.componentInstance.resetForm();
    fixture.detectChanges();
    expect(screen.getByRole('status')).toHaveTextContent('TRIAL_EXECUTION.WIDGETS.SEGUIMIENTO.CALIBRY_STATUS_ERROR');
    expect(screen.getByRole('alert')).toHaveTextContent('Backend calculation failed');
    expect(fixture.componentInstance['tiempoVueloField']()).toEqual({ value: '812.345678901', unit: TimeUnitEnum.MS });
    TestBed.inject(AuthService).setRoles([Role.INTAQALAB_ADMIN]);
    patchState(unprotected(store), { fireTrialId: 'trial' });
    const update = vi.spyOn(TestBed.inject(ShotJltMaoService), 'updateShotJltMao').mockResolvedValue(response);
    await fixture.componentInstance.saveForm();
    expect(update.mock.lastCall?.[3]).toMatchObject({
      theoreticalFlightTime: 812.345678901,
      theoreticalFlightTimeUnit: TimeUnitEnum.MS,
      shootingAngle: 3.46123456789,
      shootingAngleUnit: AngleUnitEnum.RAD,
    });
  });
});
