import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { provideTestingEnvironment } from '@intaqalab/config';
import type { PlanningSeriesItem, TrialMeasuresResponse } from '@intaqalab/data-access-planning';
import { QualificationTypeEnum } from '@intaqalab/models';
import { provideTranslateService } from '@ngx-translate/core';
import { render, screen } from '@testing-library/angular';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { JltStatus, TechUnitStatus } from '../../../+state/execution.store';
import { ExecutionStore } from '../../../+state/execution.store';
import { EquipmentPlanningService } from '../../../services/equipment-planning.service';
import type { PlanningMagnitudeSelection } from '../../models';
import { EquipmentMagnitudeTagEnum as MeasurementTag } from '../../models';
import { WidgetStateService } from '../../services/widget-state.service';
import { ExecutionPrepJltWidgetComponent } from './execution-prep-jlt-widget';

const mockSeries: PlanningSeriesItem[] = [
  {
    id: 'serie-1',
    name: 'Serie 1',
    shots: [
      { id: 'shot-1-1', globalNumber: 1 },
      { id: 'shot-1-2', globalNumber: 2 },
    ],
  },
  {
    id: 'serie-2',
    name: 'Serie 2',
    shots: [
      { id: 'shot-2-1', globalNumber: 3 },
      { id: 'shot-2-2', globalNumber: 4 },
    ],
  },
];

const mockInitialJltStatus: JltStatus = {
  sanitary: true,
  security: true,
  boat: true,
  observations: '',
};

const mockTechUnits: TechUnitStatus[] = [
  {
    id: 'velocidades',
    labelKey: 'TRIAL_EXECUTION.WIDGETS.EXEC_PREP_TECH.PROFILES.VELOCIDADES',
    ready: true,
    observations: '',
  },
  {
    id: 'presiones',
    labelKey: 'TRIAL_EXECUTION.WIDGETS.EXEC_PREP_TECH.PROFILES.PRESIONES',
    ready: false,
    observations: '',
  },
];

const initialMeasures: TrialMeasuresResponse = {
  series: [
    {
      seriesId: 'serie-1',
      measures: {
        topographyMeasures: [],
        munitionsMeasures: [],
        armamentMeasures: [],
        ballisticsMeasures: [],
      },
    },
    {
      seriesId: 'serie-2',
      measures: {
        topographyMeasures: [],
        munitionsMeasures: [],
        armamentMeasures: [],
        ballisticsMeasures: [],
      },
    },
  ],
};

const initialMeasureCatalog: PlanningMagnitudeSelection[] = [];

function createMockStore(overrides?: {
  activeSerieId?: string | null;
  activeShotId?: string | null;
  planningSeries?: PlanningSeriesItem[] | null;
}) {
  return {
    activeSerieId: signal<string | null>(overrides?.activeSerieId ?? 'serie-1'),
    activeShotId: signal<string | null>(overrides?.activeShotId ?? 'shot-1-1'),
    planningSeries: signal(overrides?.planningSeries ?? mockSeries),
    executionProgress: signal(null),
    executionState: signal<{
      status: string;
      activeSeriesId: string | null;
      activeShotId: string | null;
      updatedAt: string;
    } | null>({
      status: 'ACTIVE',
      activeSeriesId: 'serie-1',
      activeShotId: 'shot-1-1',
      updatedAt: '2026-01-01T00:00:00Z',
    }),
    isLoadingExecutionState: signal(false),
    jltStatus: signal(mockInitialJltStatus),
    techUnits: signal(mockTechUnits),
    isReadyForExecution: signal(true),
    fireTrialId: signal('trial-123'),
    isExecutionStarted: signal(false),
    isLoadingJltPreparation: signal(false),
    isTrialReadOnly: vi.fn().mockReturnValue(false),
    executionCapabilities: vi.fn().mockReturnValue({
      canEditSetup: true,
      canUpdateParticipatingEquipment: true,
      canRegisterNewShots: true,
      canEditExecutedShots: true,
      isReadOnly: false,
    }),
    setOptimisticActiveShot: vi.fn(),
    selectJltShot: vi.fn(),
    fireJltShot: vi.fn(),
    updateJltStatus: vi.fn(),
    saveJltReadiness: vi.fn(),
    loadJltPreparation: vi.fn(),
  };
}

let mockPlanningMeasures: ReturnType<typeof signal<TrialMeasuresResponse | undefined>>;
let mockMeasureCatalog: ReturnType<typeof signal<readonly PlanningMagnitudeSelection[]>>;

function createMockEquipmentPlanningService() {
  return {
    trialMeasuresResource: {
      value: mockPlanningMeasures,
      hasValue: () => mockPlanningMeasures() !== undefined,
    },
    catalog: mockMeasureCatalog,
  };
}

function createMockWidgetStateService() {
  return {
    updateWidgetFormState: vi.fn(),
    registerWidgetInstance: vi.fn(),
    unregisterWidgetInstance: vi.fn(),
    dirtyWidgets: signal([]),
    hasUnsavedChanges: signal(false),
    placedWidgets: signal([]),
  };
}

describe('ExecutionPrepJltWidgetComponent', () => {
  let mockStore: ReturnType<typeof createMockStore>;
  let mockWidgetStateService: ReturnType<typeof createMockWidgetStateService>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockStore = createMockStore();
    mockWidgetStateService = createMockWidgetStateService();
    mockPlanningMeasures = signal(initialMeasures);
    mockMeasureCatalog = signal(initialMeasureCatalog);
  });

  const renderWidget = (widgetId = 'test-prep-jlt') =>
    render(ExecutionPrepJltWidgetComponent, {
      componentInputs: { widgetId },
      providers: [
        provideTestingEnvironment(),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ExecutionStore, useValue: mockStore },
        { provide: EquipmentPlanningService, useValue: createMockEquipmentPlanningService() },
        { provide: WidgetStateService, useValue: mockWidgetStateService },
        provideTranslateService(),
      ],
    });

  it('renders without errors', async () => {
    await renderWidget();
    expect(
      screen.getByRole('heading', { level: 3, name: 'TRIAL_EXECUTION.WIDGETS.EXEC_PREP_JLT.TITLE' }),
    ).toBeInTheDocument();
  });

  it('saves JLT preparation before execution starts without registering a shot', async () => {
    mockStore.activeSerieId.set(null);
    mockStore.activeShotId.set(null);
    mockStore.executionCapabilities.mockReturnValue({
      canEditSetup: true,
      canUpdateParticipatingEquipment: false,
      canRegisterNewShots: false,
      canEditExecutedShots: false,
      isReadOnly: false,
    });
    const { fixture } = await renderWidget();
    fixture.componentInstance.updateJlt('sanitary', false);
    await fixture.componentInstance.saveForm();
    expect(mockStore.updateJltStatus).toHaveBeenCalledWith({ ...mockInitialJltStatus, sanitary: false });
    expect(mockStore.saveJltReadiness).toHaveBeenCalledWith('trial-123', 'serie-1');
    expect(mockStore.selectJltShot).not.toHaveBeenCalled();
    expect(mockStore.fireJltShot).not.toHaveBeenCalled();
  });

  it('does not set optimistic active shot in store when changing series in the widget', async () => {
    const { fixture } = await renderWidget();
    fixture.detectChanges();

    // Cambiar de serie en el widget (como hace el selector del header del widget)
    fixture.componentInstance.setActiveSerie('serie-2');
    fixture.detectChanges();

    // Localmente en el widget cambia la serie y el primer disparo disponible de esa serie
    expect(fixture.componentInstance.selectedSerie()).toBe('serie-2');
    expect(fixture.componentInstance.selectedShot()).toBe('shot-2-1');
    expect(fixture.componentInstance.resolvedShotId()).toBe('shot-2-1');

    // En el store NO debe haberse llamado a setOptimisticActiveShot (no se pone en curso)
    expect(mockStore.setOptimisticActiveShot).not.toHaveBeenCalled();
    expect(mockStore.activeSerieId()).toBe('serie-1');
    expect(mockStore.activeShotId()).toBe('shot-1-1');
  });

  it('sets optimistic active shot and calls selectJltShot only when selectCurrentShot is invoked', async () => {
    const { fixture } = await renderWidget();
    fixture.detectChanges();

    // Cambiar de serie a serie-2
    fixture.componentInstance.setActiveSerie('serie-2');
    fixture.detectChanges();

    expect(mockStore.setOptimisticActiveShot).not.toHaveBeenCalled();
    expect(mockStore.selectJltShot).not.toHaveBeenCalled();

    // Pulsar "Seleccionar disparo"
    fixture.componentInstance.selectCurrentShot();
    fixture.detectChanges();

    // Ahora sí se llama con la serie y disparo seleccionados
    expect(mockStore.setOptimisticActiveShot).toHaveBeenCalledWith('serie-2', 'shot-2-1');
    expect(mockStore.selectJltShot).toHaveBeenCalledWith('trial-123', 'shot-2-1');
  });

  it('allows changing the local active shot before confirming selection', async () => {
    const { fixture } = await renderWidget();
    fixture.detectChanges();

    fixture.componentInstance.setActiveSerie('serie-2');
    fixture.componentInstance.setActiveShot('shot-2-2');
    fixture.detectChanges();

    expect(fixture.componentInstance.resolvedShotId()).toBe('shot-2-2');
    expect(mockStore.setOptimisticActiveShot).not.toHaveBeenCalled();

    fixture.componentInstance.selectCurrentShot();
    fixture.detectChanges();

    expect(mockStore.setOptimisticActiveShot).toHaveBeenCalledWith('serie-2', 'shot-2-2');
    expect(mockStore.selectJltShot).toHaveBeenCalledWith('trial-123', 'shot-2-2');
  });

  it('calls loadJltPreparation when reload is invoked or reload button clicked', async () => {
    const { fixture } = await renderWidget();
    fixture.detectChanges();

    mockStore.loadJltPreparation.mockClear();

    const reloadButton = screen.getByRole('button', {
      name: 'TRIAL_EXECUTION.WIDGETS.EXEC_PREP_JLT.RELOAD',
    });
    expect(reloadButton).toBeInTheDocument();

    reloadButton.click();
    fixture.detectChanges();

    expect(mockStore.loadJltPreparation).toHaveBeenCalledWith('trial-123', 'serie-1');
  });

  it('disables firing when execution is not in progress', async () => {
    mockStore.executionState.set({
      status: 'PAUSED',
      activeSeriesId: 'serie-1',
      activeShotId: 'shot-1-1',
      updatedAt: '2026-01-01T00:00:00Z',
    });
    const { fixture } = await renderWidget();
    fixture.detectChanges();

    const fireButton = screen.getByRole('button', {
      name: 'TRIAL_EXECUTION.WIDGETS.EXEC_PREP_JLT.FIRE',
    });
    expect(fireButton).toBeDisabled();

    fixture.componentInstance.fireSelectedShot();
    expect(mockStore.fireJltShot).not.toHaveBeenCalled();
  });

  it('allows firing when execution is active and readiness checks pass', async () => {
    const { fixture } = await renderWidget();
    fixture.detectChanges();

    const fireButton = screen.getByRole('button', {
      name: 'TRIAL_EXECUTION.WIDGETS.EXEC_PREP_JLT.FIRE',
    });
    expect(fireButton).toBeEnabled();

    fixture.componentInstance.fireSelectedShot();
    expect(mockStore.fireJltShot).toHaveBeenCalledWith('trial-123');
  });

  it('keeps action buttons stable while execution state reloads', async () => {
    const { fixture } = await renderWidget();
    fixture.detectChanges();

    const selectButton = screen.getByRole('button', {
      name: 'TRIAL_EXECUTION.WIDGETS.EXEC_PREP_JLT.SELECT_SHOT',
    });
    const fireButton = screen.getByRole('button', {
      name: 'TRIAL_EXECUTION.WIDGETS.EXEC_PREP_JLT.FIRE',
    });
    expect(selectButton).toBeEnabled();
    expect(fireButton).toBeEnabled();

    mockStore.isLoadingExecutionState.set(true);
    mockStore.executionState.set(null);
    fixture.detectChanges();

    expect(selectButton).toBeEnabled();
    expect(fireButton).toBeEnabled();

    mockStore.executionState.set({
      status: 'PAUSED',
      activeSeriesId: 'serie-1',
      activeShotId: 'shot-1-1',
      updatedAt: '2026-01-01T00:01:00Z',
    });
    mockStore.isLoadingExecutionState.set(false);
    fixture.detectChanges();

    expect(selectButton).toBeEnabled();
    expect(fireButton).toBeDisabled();
  });

  it('shows and checks only technical units planned for the selected series', async () => {
    mockPlanningMeasures.set({
      series: initialMeasures.series.map((serie) =>
        serie.seriesId === 'serie-1'
          ? {
              ...serie,
              measures: {
                ...serie.measures,
                ballisticsMeasures: [{ id: 'measure-velocity', name: 'Initial velocity' }],
              },
            }
          : serie,
      ),
    });
    mockMeasureCatalog.set([
      {
        id: 'measure-velocity',
        magnitudeCode: 'BAL_INITIAL_VELOCITY',
        magnitudeLabel: 'Initial velocity',
        qualificationType: QualificationTypeEnum.QUANTITATIVE,
        measurements: [MeasurementTag.VELOCIDAD_INICIAL],
      },
    ]);

    const { fixture } = await renderWidget();
    fixture.detectChanges();

    expect(fixture.componentInstance.techUnits().map((unit) => unit.id)).toEqual(['velocidades']);
    expect(screen.getByText('TRIAL_EXECUTION.WIDGETS.EXEC_PREP_TECH.PROFILES.VELOCIDADES')).toBeInTheDocument();
    expect(screen.queryByText('TRIAL_EXECUTION.WIDGETS.EXEC_PREP_TECH.PROFILES.PRESIONES')).not.toBeInTheDocument();
    expect(fixture.componentInstance.isAllReady()).toBe(true);
    expect(fixture.componentInstance.canFireShot()).toBe(true);

    fixture.componentInstance.setActiveSerie('serie-2');
    fixture.detectChanges();

    expect(fixture.componentInstance.techUnits()).toEqual([]);
    expect(fixture.componentInstance.isAllReady()).toBe(true);
  });

  it('keeps firing disabled until planning measures are loaded', async () => {
    mockPlanningMeasures.set(undefined);
    const { fixture } = await renderWidget();
    fixture.detectChanges();

    expect(fixture.componentInstance.isAllReady()).toBe(false);
    expect(fixture.componentInstance.canFireShot()).toBe(false);
  });
});
