/* eslint-disable @typescript-eslint/no-empty-function */
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { MatSelectHarness } from '@angular/material/select/testing';
import { provideTestingEnvironment } from '@intaqalab/config';
import { CadenceUnitEnum, MeasureUnitEnum, SpeedUnitEnum } from '@intaqalab/models';
import { provideTranslateService } from '@ngx-translate/core';
import { render, screen } from '@testing-library/angular';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ExecutionStore } from '../../../+state/execution.store';
import { EquipmentSelectionService, ShotVelocitiesService } from '../../../data-access';
import {
  EquipmentMeasurementGroupEnum,
  EquipmentTypeEnum,
  type ShotVelocitiesResponse,
  type ShotVelocityItem,
} from '../../models';
import { WidgetStateService } from '../../services/widget-state.service';
import { VelocityIntroduction } from './velocity-introduction';

const mockWidgetStateService = {
  updateWidgetFormState: () => {},
  addWidget: () => {},
  placedWidgets: () => [],
};

const ACTIVE_SERIE_ID = 'funcionamiento-1';
const ACTIVE_SHOT_ID = 'shot-3';

describe('VelocityIntroduction', () => {
  const velocityState = signal({
    serie: null as string | null,
    disparo: null as string | null,
    estadoDisparo: 'EN_CURSO' as const,
    radarDoppler: null as string | null,
    antena: null as string | null,
    velocidad: null as number | null,
    velocidadUnit: SpeedUnitEnum.M_S,
    incertidumbreSoftware: null as number | null,
    incertidumbreSoftwareUnit: SpeedUnitEnum.M_S,
    perdida: null as number | null,
    perdidaUnit: SpeedUnitEnum.M_S,
    cadencia: null as number | null,
    cadenciaUnit: CadenceUnitEnum.SPM,
    observaciones: null as string | null,
    serieOptions: [
      { value: 'funcionamiento-1', label: 'Funcionamiento I' },
      { value: 'funcionamiento-2', label: 'Funcionamiento II' },
    ],
    disparoOptions: [
      { value: 'shot-1', label: 'Disparo 1' },
      { value: 'shot-2', label: 'Disparo 2' },
      { value: 'shot-3', label: 'Disparo 3' },
    ],
    radarDopplerOptions: [
      { value: '1', label: 'W700I_SN8302' },
      { value: '2', label: 'W700I_SN9001' },
    ],
    antenaOptions: [
      { value: '4', label: 'SL520A_SN6124' },
      { value: '5', label: 'SL520A_SN7200' },
    ],
  });
  const velocityConfigurationsByShot = signal<Record<string, ShotVelocityItem[]>>({});
  const velocityBaselineByShot = signal<Record<string, ShotVelocityItem[]>>({});
  const velocityShotKey = (serie: string, disparo: string): string => JSON.stringify([serie, disparo]);

  const activeSerieId = signal<string | null>(ACTIVE_SERIE_ID);
  const activeShotId = signal<string | null>(ACTIVE_SHOT_ID);
  const fireTrialId = signal<string | null>('trial-123');
  const isTrialReadOnly = signal(false);
  // El store real expone `executionCapabilities`; el doble las deriva del flag de solo lectura.
  const executionCapabilities = () => {
    const readOnly = isTrialReadOnly();
    return {
      canEditSetup: !readOnly,
      canUpdateParticipatingEquipment: !readOnly,
      canRegisterNewShots: !readOnly,
      canBrowseShots: true,
      canConfirmShotSelection: !readOnly,
      canFireShot: !readOnly,
      canEditExecutedShots: !readOnly,
      isReadOnly: readOnly,
    };
  };
  const planningSeries = signal([
    { id: 'funcionamiento-1', name: 'Funcionamiento I' },
    { id: 'funcionamiento-2', name: 'Funcionamiento II' },
  ]);
  const executionProgress = signal({
    series: [
      {
        seriesId: 'funcionamiento-1',
        shots: [
          { shotId: 'shot-1', status: 'FIRED' as const, updatedAt: '2026-03-03T10:15:30Z' },
          { shotId: 'shot-2', status: 'FIRED' as const, updatedAt: '2026-03-03T10:16:30Z' },
          { shotId: 'shot-3', status: 'ACTIVE' as const, updatedAt: '2026-03-03T10:17:30Z' },
          { shotId: 'shot-4', status: 'PENDING' as const, updatedAt: '2026-03-03T10:18:30Z' },
        ],
      },
      {
        seriesId: 'funcionamiento-2',
        shots: [{ shotId: 'shot-5', status: 'PENDING' as const, updatedAt: '2026-03-03T10:19:30Z' }],
      },
    ],
  });

  const mockStore = {
    velocityIntroduction: velocityState,
    taradoVelocidadChart: signal({ regression: { pendiente: 0.12 } }),
    planningSeries,
    executionProgress,
    activeSerieId,
    activeShotId,
    fireTrialId,
    isTrialReadOnly,
    executionCapabilities,
    updateVelocityIntroduction: (updates: Record<string, unknown>) => {
      velocityState.update((state) => ({ ...state, ...updates }));
    },
    velocityIntroductionConfigurationsByShot: velocityConfigurationsByShot,
    velocityIntroductionBaselineByShot: velocityBaselineByShot,
    getVelocityIntroductionConfigurations: (serie: string, disparo: string) => {
      const configurations = velocityConfigurationsByShot();
      const key = velocityShotKey(serie, disparo);
      return Object.hasOwn(configurations, key) ? (configurations[key] ?? []) : null;
    },
    cacheVelocityIntroductionConfigurations: (serie: string, disparo: string, items: ShotVelocityItem[]) => {
      const key = velocityShotKey(serie, disparo);
      if (!Object.hasOwn(velocityConfigurationsByShot(), key)) {
        velocityConfigurationsByShot.update((current) => ({ ...current, [key]: structuredClone(items) }));
      }
      if (!Object.hasOwn(velocityBaselineByShot(), key)) {
        velocityBaselineByShot.update((current) => ({ ...current, [key]: structuredClone(items) }));
      }
    },
    setVelocityIntroductionConfigurations: (serie: string, disparo: string, items: ShotVelocityItem[]) => {
      const key = velocityShotKey(serie, disparo);
      velocityConfigurationsByShot.update((current) => ({ ...current, [key]: structuredClone(items) }));
    },
    setVelocityIntroductionSavedConfigurations: (serie: string, disparo: string, items: ShotVelocityItem[]) => {
      const key = velocityShotKey(serie, disparo);
      velocityConfigurationsByShot.update((current) => ({ ...current, [key]: structuredClone(items) }));
      velocityBaselineByShot.update((current) => ({ ...current, [key]: structuredClone(items) }));
    },
    setVelocityIntroductionBaseline: (serie: string, disparo: string, items: ShotVelocityItem[]) => {
      const key = velocityShotKey(serie, disparo);
      velocityBaselineByShot.update((current) => ({ ...current, [key]: structuredClone(items) }));
    },
    upsertVelocityIntroductionConfiguration: (serie: string, disparo: string, item: ShotVelocityItem) => {
      const key = velocityShotKey(serie, disparo);
      velocityConfigurationsByShot.update((current) => {
        const configurations = current[key] ?? [];
        const index = configurations.findIndex(
          (configuration) =>
            configuration.radarDopplerId === item.radarDopplerId && configuration.antennaId === item.antennaId,
        );
        return {
          ...current,
          [key]:
            index === -1
              ? [...configurations, structuredClone(item)]
              : configurations.map((configuration, currentIndex) =>
                  currentIndex === index ? structuredClone(item) : configuration,
                ),
        };
      });
    },
  };

  const defaultRemoteResponse: ShotVelocitiesResponse = {
    velocities: [
      {
        radarDopplerId: 1,
        antennaId: 4,
        initialVelocity: 850.5,
        initialVelocityUnit: SpeedUnitEnum.M_S,
        softwareUncertainty: 0.5,
        softwareUncertaintyUnit: SpeedUnitEnum.M_S,
        cadence: 600,
        cadenceUnit: MeasureUnitEnum.SPM,
        velocityLoss: 2.1,
        velocityLossUnit: SpeedUnitEnum.M_S,
        observations: 'Velocidad dentro del rango esperado',
      },
      {
        radarDopplerId: 2,
        antennaId: 5,
        initialVelocity: 851.2,
        initialVelocityUnit: SpeedUnitEnum.M_S,
        softwareUncertainty: 0.6,
        softwareUncertaintyUnit: SpeedUnitEnum.M_S,
        cadence: 598,
        cadenceUnit: MeasureUnitEnum.SPM,
        velocityLoss: 2.3,
        velocityLossUnit: SpeedUnitEnum.M_S,
        observations: 'Segunda configuración de equipo',
      },
    ],
  };

  const mockExecutionService = {
    fetchShotVelocities: vi.fn().mockResolvedValue(defaultRemoteResponse),
    setShotVelocity: vi.fn(),
    updateShotVelocity: vi.fn((_trialId: string, _seriesId: string, _shotId: string, velocities: ShotVelocityItem[]) =>
      Promise.resolve({ velocities }),
    ),
    loadEquipmentItemsByCategories: vi.fn().mockResolvedValue({}),
    equipmentSelectorResource: {
      hasValue: vi.fn(() => true),
      value: vi.fn(() => [
        {
          measurementGroup: EquipmentMeasurementGroupEnum.INITIAL_VELOCITY,
          selections: [
            {
              equipmentItemId: 1,
              categoryId: EquipmentTypeEnum.DOPPLER_RADAR,
              seriesIds: [ACTIVE_SERIE_ID],
              shotIds: [ACTIVE_SHOT_ID],
            },
            {
              equipmentItemId: 4,
              categoryId: EquipmentTypeEnum.ANTENNA,
              seriesIds: [ACTIVE_SERIE_ID],
              shotIds: [ACTIVE_SHOT_ID],
            },
            {
              equipmentItemId: 2,
              categoryId: EquipmentTypeEnum.DOPPLER_RADAR,
              seriesIds: [ACTIVE_SERIE_ID],
              shotIds: [ACTIVE_SHOT_ID],
            },
            {
              equipmentItemId: 5,
              categoryId: EquipmentTypeEnum.ANTENNA,
              seriesIds: [ACTIVE_SERIE_ID],
              shotIds: [ACTIVE_SHOT_ID],
            },
            {
              equipmentItemId: 2,
              categoryId: EquipmentTypeEnum.DOPPLER_RADAR,
              seriesIds: ['funcionamiento-2'],
              shotIds: ['shot-5'],
            },
            {
              equipmentItemId: 5,
              categoryId: EquipmentTypeEnum.ANTENNA,
              seriesIds: ['funcionamiento-2'],
              shotIds: ['shot-5'],
            },
          ],
        },
        {
          measurementGroup: EquipmentMeasurementGroupEnum.HIGH_SPEED_VIDEO,
          selections: [{ equipmentItemId: 2, categoryId: EquipmentTypeEnum.DOPPLER_RADAR }],
        },
      ]),
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockExecutionService.loadEquipmentItemsByCategories.mockResolvedValue({});

    velocityState.set({
      serie: null,
      disparo: null,
      estadoDisparo: 'EN_CURSO',
      radarDoppler: null,
      antena: null,
      velocidad: null,
      velocidadUnit: SpeedUnitEnum.M_S,
      incertidumbreSoftware: null,
      incertidumbreSoftwareUnit: SpeedUnitEnum.M_S,
      perdida: null,
      perdidaUnit: SpeedUnitEnum.M_S,
      cadencia: null,
      cadenciaUnit: CadenceUnitEnum.SPM,
      observaciones: null,
      serieOptions: [
        { value: 'funcionamiento-1', label: 'Funcionamiento I' },
        { value: 'funcionamiento-2', label: 'Funcionamiento II' },
      ],
      disparoOptions: [
        { value: 'shot-1', label: 'Disparo 1' },
        { value: 'shot-2', label: 'Disparo 2' },
        { value: 'shot-3', label: 'Disparo 3' },
      ],
      radarDopplerOptions: [
        { value: '1', label: 'W700I_SN8302' },
        { value: '2', label: 'W700I_SN9001' },
      ],
      antenaOptions: [
        { value: '4', label: 'SL520A_SN6124' },
        { value: '5', label: 'SL520A_SN7200' },
      ],
    });

    activeSerieId.set(ACTIVE_SERIE_ID);
    activeShotId.set(ACTIVE_SHOT_ID);
    fireTrialId.set('trial-123');
    isTrialReadOnly.set(false);
    velocityConfigurationsByShot.set({});
    velocityBaselineByShot.set({});
  });

  const renderWidget = (widgetId = 'velocity-widget-1') =>
    render(VelocityIntroduction, {
      inputs: { widgetId },
      providers: [
        provideTestingEnvironment(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: WidgetStateService, useValue: mockWidgetStateService },
        { provide: ExecutionStore, useValue: mockStore },
        { provide: ShotVelocitiesService, useValue: mockExecutionService },
        { provide: EquipmentSelectionService, useValue: mockExecutionService },
        provideTranslateService(),
      ],
    });

  it('renders without errors and initializes widgetId', async () => {
    const { fixture } = await renderWidget('velocity-widget-1');
    expect(fixture.componentInstance.formState().widgetId).toBe('velocity-widget-1');
    expect(
      screen.getByRole('heading', {
        level: 3,
        name: 'TRIAL_EXECUTION.WIDGETS.VELOCITY_INTRODUCTION.TITLE',
      }),
    ).toBeInTheDocument();
  });

  it('shows each configured radar and antenna pair for initial velocity', async () => {
    mockExecutionService.fetchShotVelocities.mockResolvedValueOnce({ velocities: [] });
    mockExecutionService.loadEquipmentItemsByCategories.mockResolvedValue({
      [EquipmentTypeEnum.DOPPLER_RADAR]: [
        { id: '1', label: 'Selected radar' },
        { id: '2', label: 'Radar assigned to another shot' },
        { id: '3', label: 'Unselected radar' },
      ],
      [EquipmentTypeEnum.ANTENNA]: [
        { id: '4', label: 'Selected antenna' },
        { id: '5', label: 'Antenna assigned to another shot' },
      ],
    });

    const { fixture } = await renderWidget();
    await fixture.whenStable();

    expect(fixture.componentInstance['radarAntenaOptions']()).toEqual([
      { value: '1|4', label: 'Selected radar / Selected antenna' },
      { value: '2|5', label: 'Radar assigned to another shot / Antenna assigned to another shot' },
    ]);
  });

  it('keeps all assigned radar and antenna pairs when only one pair is configured', async () => {
    mockExecutionService.fetchShotVelocities.mockResolvedValueOnce({
      velocities: defaultRemoteResponse.velocities.slice(0, 1),
    });
    mockExecutionService.loadEquipmentItemsByCategories.mockResolvedValue({
      [EquipmentTypeEnum.DOPPLER_RADAR]: [
        { id: '1', label: 'Selected radar' },
        { id: '2', label: 'Second radar' },
      ],
      [EquipmentTypeEnum.ANTENNA]: [
        { id: '4', label: 'Selected antenna' },
        { id: '5', label: 'Second antenna' },
      ],
    });

    const { fixture } = await renderWidget();
    await fixture.whenStable();

    expect(fixture.componentInstance['radarAntenaOptions']()).toEqual([
      { value: '1|4', label: 'Selected radar / Selected antenna' },
      { value: '2|5', label: 'Second radar / Second antenna' },
    ]);
  });

  it('automatically sets selection from store active serie and active shot on init', async () => {
    const { fixture } = await renderWidget();
    await fixture.whenStable();

    expect(fixture.componentInstance['selectorFormModel']()).toEqual({
      serie: ACTIVE_SERIE_ID,
      disparo: ACTIVE_SHOT_ID,
    });
    expect(mockExecutionService.fetchShotVelocities).toHaveBeenCalledWith('trial-123', ACTIVE_SERIE_ID, ACTIVE_SHOT_ID);
  });

  it('shows the current shot as in progress when its progress status is stale', async () => {
    const previousProgress = executionProgress();
    executionProgress.update((progress) => ({
      ...progress,
      series: progress.series.map((series) => ({
        ...series,
        shots: series.shots.map((shot) =>
          shot.shotId === ACTIVE_SHOT_ID ? { ...shot, status: 'PENDING' as const } : shot,
        ),
      })),
    }));

    try {
      const { fixture } = await renderWidget();
      await fixture.whenStable();

      expect(fixture.componentInstance['estadoLabel']()).toBe('En curso');
    } finally {
      executionProgress.set(previousProgress);
    }
  });

  it('keeps unexecuted shots read-only even when they precede the active shot', async () => {
    const previousProgress = executionProgress();
    executionProgress.update((progress) => ({
      ...progress,
      series: progress.series.map((series) => ({
        ...series,
        shots: series.shots.map((shot) => (shot.shotId === 'shot-2' ? { ...shot, status: 'PENDING' as const } : shot)),
      })),
    }));

    try {
      const { fixture } = await renderWidget();
      await fixture.whenStable();

      fixture.componentInstance.onDisparoSelected('shot-2');
      await fixture.whenStable();

      expect(fixture.componentInstance['readOnly']()).toBe(true);
    } finally {
      executionProgress.set(previousProgress);
    }
  });

  it('hydrates form fields from remote shot velocities response', async () => {
    const { fixture } = await renderWidget();
    await fixture.whenStable();

    expect(fixture.componentInstance['dataFormModel']().radarAntena).toBe('1|4');
    expect(fixture.componentInstance['velocidadField']()).toEqual({
      value: '850.5',
      unit: MeasureUnitEnum.M_S,
    });
    expect(fixture.componentInstance['perdidaField']()).toEqual({
      value: '2.1',
      unit: MeasureUnitEnum.M_S,
    });
    expect(fixture.componentInstance['cadenciaField']()).toEqual({
      value: '600',
      unit: MeasureUnitEnum.SPM,
    });
    expect(fixture.componentInstance['incertidumbreSoftwareField']()).toEqual({
      value: '0.5',
      unit: MeasureUnitEnum.M_S,
    });
    expect(fixture.componentInstance['observacionesField']()).toBe('Velocidad dentro del rango esperado');
  });

  it('shows radar and antenna pairs returned remotely even when equipment assignment omits them', async () => {
    mockExecutionService.fetchShotVelocities.mockResolvedValueOnce({
      velocities: [
        {
          radarDopplerId: 18970,
          antennaId: 4712,
          initialVelocity: 968,
          initialVelocityUnit: SpeedUnitEnum.M_S,
          softwareUncertainty: 0.23,
          softwareUncertaintyUnit: SpeedUnitEnum.M_S,
          cadence: 1,
          cadenceUnit: CadenceUnitEnum.SPM,
          velocityLoss: 0.333,
          velocityLossUnit: SpeedUnitEnum.M_S,
          observations: 'Técnico 2',
        },
        {
          radarDopplerId: 10488,
          antennaId: 4707,
          initialVelocity: 969,
          initialVelocityUnit: SpeedUnitEnum.M_S,
          softwareUncertainty: 0.35,
          softwareUncertaintyUnit: SpeedUnitEnum.M_S,
          cadence: null,
          cadenceUnit: CadenceUnitEnum.SPM,
          velocityLoss: 0.9,
          velocityLossUnit: SpeedUnitEnum.M_S,
          observations: 'TECNICo 1',
        },
      ],
    });
    mockExecutionService.loadEquipmentItemsByCategories.mockResolvedValueOnce({
      [EquipmentTypeEnum.DOPPLER_RADAR]: [
        { id: '18970', label: 'Radar 18970' },
        { id: '10488', label: 'Radar 10488' },
      ],
      [EquipmentTypeEnum.ANTENNA]: [
        { id: '4712', label: 'Antenna 4712' },
        { id: '4707', label: 'Antenna 4707' },
      ],
    });

    const { fixture } = await renderWidget();
    await fixture.whenStable();

    expect(fixture.componentInstance['dataFormModel']().radarAntena).toBe('18970|4712');
    expect(fixture.componentInstance['radarAntenaOptions']()).toEqual([
      { value: '18970|4712', label: 'Radar 18970 / Antenna 4712' },
      { value: '10488|4707', label: 'Radar 10488 / Antenna 4707' },
    ]);

    const loader = TestbedHarnessEnvironment.loader(fixture);
    const matSelects = await loader.getAllHarnesses(MatSelectHarness);
    const radarAntenaSelect = matSelects[2];
    if (!radarAntenaSelect) throw new Error('Radar and antenna selector is missing');
    expect(await radarAntenaSelect.getValueText()).toBe('Radar 18970 / Antenna 4712');
  });

  it('allows editing software uncertainty for the active shot', async () => {
    const { fixture } = await renderWidget();
    await fixture.whenStable();

    const inputFields = screen
      .getAllByRole('textbox')
      .filter((element): element is HTMLInputElement => element instanceof HTMLInputElement);
    const softwareUncertaintyInput = inputFields[1];

    if (!softwareUncertaintyInput) {
      throw new Error('Software uncertainty input was not rendered');
    }

    expect(softwareUncertaintyInput).toHaveProperty('readOnly', false);
  });

  it('saveForm sends every equipment configuration and updates the baseline', async () => {
    const { fixture } = await renderWidget();
    await fixture.whenStable();

    fixture.componentInstance['velocidadField'].set({ value: '860.0', unit: MeasureUnitEnum.M_S });
    fixture.componentInstance['incertidumbreSoftwareField'].set({ value: '0.8', unit: SpeedUnitEnum.KM_H });
    fixture.componentInstance['observacionesField'].set('Actualizado con éxito');

    await fixture.componentInstance.saveForm();

    expect(mockExecutionService.updateShotVelocity).toHaveBeenCalledWith('trial-123', ACTIVE_SERIE_ID, ACTIVE_SHOT_ID, [
      expect.objectContaining({
        radarDopplerId: 1,
        antennaId: 4,
        initialVelocity: 860,
        initialVelocityUnit: MeasureUnitEnum.M_S,
        softwareUncertainty: 0.8,
        softwareUncertaintyUnit: SpeedUnitEnum.KM_H,
        observations: 'Actualizado con éxito',
      }),
      expect.objectContaining({ radarDopplerId: 2, antennaId: 5, initialVelocity: 851.2 }),
    ]);
    expect(fixture.componentInstance.formState().dirty).toBe(false);
  });

  it('keeps form data isolated while switching between equipment pairs', async () => {
    const { fixture } = await renderWidget();
    await fixture.whenStable();

    fixture.componentInstance.onEquipmentSelected('2|5');
    expect(fixture.componentInstance['velocidadField']()).toEqual({ value: '851.2', unit: MeasureUnitEnum.M_S });
    fixture.componentInstance['velocidadField'].set({ value: '900', unit: MeasureUnitEnum.M_S });

    fixture.componentInstance.onEquipmentSelected('1|4');
    expect(fixture.componentInstance['velocidadField']()).toEqual({ value: '850.5', unit: MeasureUnitEnum.M_S });

    fixture.componentInstance.onEquipmentSelected('2|5');
    expect(fixture.componentInstance['velocidadField']()).toEqual({ value: '900', unit: MeasureUnitEnum.M_S });

    await fixture.componentInstance.saveForm();

    const payload = mockExecutionService.updateShotVelocity.mock.calls[0]?.[3];
    expect(payload).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ radarDopplerId: 1, antennaId: 4, initialVelocity: 850.5 }),
        expect.objectContaining({ radarDopplerId: 2, antennaId: 5, initialVelocity: 900 }),
      ]),
    );
  });

  it('creates a draft for another assigned equipment pair absent from GET data', async () => {
    const [existingConfiguration] = defaultRemoteResponse.velocities;
    if (!existingConfiguration) throw new Error('Expected initial velocity configuration');
    mockExecutionService.fetchShotVelocities.mockResolvedValueOnce({ velocities: [existingConfiguration] });

    const { fixture } = await renderWidget();
    await fixture.whenStable();

    fixture.componentInstance.onEquipmentSelected('2|5');
    expect(fixture.componentInstance['dataFormModel']().radarAntena).toBe('2|5');
    expect(fixture.componentInstance['velocidadField']()).toBeNull();
    fixture.componentInstance['velocidadField'].set({ value: '900', unit: MeasureUnitEnum.M_S });

    await fixture.componentInstance.saveForm();

    const payload = mockExecutionService.updateShotVelocity.mock.calls[0]?.[3];
    expect(payload).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ radarDopplerId: 1, antennaId: 4, initialVelocity: 850.5 }),
        expect.objectContaining({ radarDopplerId: 2, antennaId: 5, initialVelocity: 900 }),
      ]),
    );
  });

  it('resetForm restores values from store', async () => {
    const { fixture } = await renderWidget();
    await fixture.whenStable();

    fixture.componentInstance['observacionesField'].set('Texto modificado');
    fixture.componentInstance['incertidumbreSoftwareField'].set({ value: '9', unit: SpeedUnitEnum.KM_H });
    expect(fixture.componentInstance.formState().dirty).toBe(true);

    fixture.componentInstance.resetForm();

    expect(fixture.componentInstance['observacionesField']()).toBe('Velocidad dentro del rango esperado');
    expect(fixture.componentInstance['incertidumbreSoftwareField']()).toEqual({
      value: '0.5',
      unit: MeasureUnitEnum.M_S,
    });
    expect(fixture.componentInstance.formState().dirty).toBe(false);
  });

  it('enables historical editing for fired shots', async () => {
    const { fixture } = await renderWidget();
    await fixture.whenStable();

    // Select fired shot-1
    fixture.componentInstance.onDisparoSelected('shot-1');
    await fixture.whenStable();

    expect(fixture.componentInstance['isHistoricalFiredShot']()).toBe(true);
    expect(fixture.componentInstance['readOnly']()).toBe(true);
    expect(fixture.componentInstance['canEnableHistoricalEdit']()).toBe(true);

    fixture.componentInstance.enableHistoricalEdit();
    expect(fixture.componentInstance['readOnly']()).toBe(false);
  });

  it('setCurrentShot resets selection to active shot', async () => {
    const { fixture } = await renderWidget();
    await fixture.whenStable();

    fixture.componentInstance.onDisparoSelected('shot-1');
    expect(fixture.componentInstance['selectorFormModel']().disparo).toBe('shot-1');

    fixture.componentInstance.setCurrentShot();
    expect(fixture.componentInstance['selectorFormModel']().disparo).toBe(ACTIVE_SHOT_ID);
  });
});
