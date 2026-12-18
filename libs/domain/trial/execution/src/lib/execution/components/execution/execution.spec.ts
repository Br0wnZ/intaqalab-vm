import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MatDialogHarness } from '@angular/material/dialog/testing';
import { MatMenuHarness } from '@angular/material/menu/testing';
import { MatSlideToggleHarness } from '@angular/material/slide-toggle/testing';
import { ActivatedRoute } from '@angular/router';
import { provideTestingEnvironment } from '@intaqalab/config';
import { AuthService, Role } from '@intaqalab/core';
import { TrialsDataService } from '@intaqalab/data-access';
import {
  PlanningArmamentService,
  PlanningConditionsService,
  PlanningMeasuresService,
  PlanningMunitionsService,
  PlanningSeriesService,
} from '@intaqalab/data-access-planning';
import { type FireTrial, QualificationTypeEnum, TrialStatus } from '@intaqalab/models';
import { createMockResource } from '@intaqalab/utils/testing/core';
import { provideTranslateService } from '@ngx-translate/core';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { ToastrService } from 'ngx-toastr';
import { of } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ExecutionStore } from '../../../+state/execution.store';
import {
  EquipmentSelectionService,
  ExecutionPlanningService,
  ExecutionReadinessService,
  ExecutionStateService,
  ExecutionTransitionService,
  JltPreparationService,
  PlanningChangesService,
  PlanningModificationsService,
  SecurityCountdownService,
  WidgetPreferencesService,
} from '../../../data-access';
import { EquipmentPlanningService } from '../../../services/equipment-planning.service';
import type {
  EquipmentSelectorResponse,
  EquipmentSelectorUpdateResponse,
  ExecutionProgressResponse,
  ExecutionStateResponse,
  ExecutionWidgetLayout,
  JltPreparationResponse,
  JltReadinessItem,
  JltShotDataResponse,
  PlanningArmamentResponse,
  PlanningConditionsResponse,
  PlanningSeriesItem,
  ProfileReadinessItem,
  ProfilesReadinessResponse,
  SecurityCountdownResponse,
  ShotArmamentResponse,
  ShotPressuresResponse,
  ShotVelocitiesResponse,
} from '../../../services/execution.service';
import { ExecutionService } from '../../../services/execution.service';
import { EquipmentSelectorDialog } from '../../dialogs/equipment-selector-dialog';
import { EquipmentSelectorStore } from '../../dialogs/equipment-selector.store';
import { EquipmentMagnitudeTagEnum, type PlanningMagnitudeSelection } from '../../models';
import { WidgetId } from '../../models/widget-id.enum';
import { WidgetStateService } from '../../services/widget-state.service';
import { Execution } from './execution';

type MockExecutionService = ReturnType<typeof createMockExecutionService>;

function createMockExecutionService(
  preferencesByUser: ExecutionWidgetLayout | null = null,
  updatedPreferencesByUser: ExecutionWidgetLayout | null = null,
) {
  return {
    planningSeriesResource: createMockResource<PlanningSeriesItem[]>([]),
    planningConditionsResource: createMockResource<PlanningConditionsResponse>({ series: [] }),
    executionStateResource: createMockResource<ExecutionStateResponse>({
      status: 'IN_PROGRESS',
      activeSeriesId: 'serie-1',
      activeShotId: 'shot-1',
      updatedAt: '2026-08-19T10:00:00Z',
    }),
    executionProgressResource: createMockResource<ExecutionProgressResponse>({
      series: [
        {
          seriesId: 'serie-1',
          shots: [
            {
              shotId: 'shot-1',
              status: 'FIRED',
              updatedAt: '2026-08-19T10:05:00Z',
            },
            {
              shotId: 'shot-2',
              status: 'ACTIVE',
              updatedAt: '2026-08-19T10:10:00Z',
            },
          ],
        },
      ],
    }),
    securityCountdownResource: createMockResource<SecurityCountdownResponse>({
      status: 'INACTIVE',
      targetEndTime: null,
      remainingSeconds: null,
    }),
    updateSecurityCountdownResource: createMockResource<SecurityCountdownResponse>(),
    startResource: createMockResource<void>(),
    pauseResource: createMockResource<void>(),
    interruptResource: createMockResource<void>(),
    resumeResource: createMockResource<void>(),
    cancelResource: createMockResource<void>(),
    finishResource: createMockResource<void>(),
    approvePlanningResource: createMockResource<void>(),
    preferencesByRoleResource: createMockResource<ExecutionWidgetLayout>(),
    updatePreferencesByRoleResource: createMockResource<ExecutionWidgetLayout>(),
    preferencesByUserResource: createMockResource<ExecutionWidgetLayout | null>(preferencesByUser),
    updatePreferencesByUserResource: createMockResource<ExecutionWidgetLayout | null>(updatedPreferencesByUser),
    profilesReadinessResource: createMockResource<ProfilesReadinessResponse>({
      profilesReadiness: [],
    }),
    setSeriesReadinessResource: createMockResource<ProfileReadinessItem>(),
    jltPreparationResource: createMockResource<JltPreparationResponse>(),
    setJltReadinessResource: createMockResource<JltReadinessItem>(),
    selectShotResource: createMockResource<void>(),
    fireShotResource: createMockResource<void>(),
    equipmentSelectorResource: createMockResource<EquipmentSelectorResponse>([]),
    updateEquipmentSelectorResource: createMockResource<EquipmentSelectorUpdateResponse>(),
    jltShotDataResource: createMockResource<JltShotDataResponse>(),
    updateJltShotDataResource: createMockResource<JltShotDataResponse>(),
    shotVelocitiesResource: createMockResource<ShotVelocitiesResponse>(),
    updateShotVelocitiesResource: createMockResource<ShotVelocitiesResponse>(),
    shotPressuresResource: createMockResource<ShotPressuresResponse>(),
    updateShotPressuresResource: createMockResource<ShotPressuresResponse>(),
    updateShotArmamentResource: createMockResource<ShotArmamentResponse>(),

    getPlanningSeries: vi.fn(),
    getPlanningConditions: vi.fn(),
    getExecutionState: vi.fn(),
    getExecutionProgress: vi.fn(),
    getSecurityCountdownState: vi.fn(),
    updateSecurityCountdown: vi.fn(),
    startExecution: vi.fn().mockResolvedValue(undefined),
    pauseExecution: vi.fn().mockResolvedValue(undefined),
    interruptExecution: vi.fn().mockResolvedValue(undefined),
    resumeExecution: vi.fn().mockResolvedValue(undefined),
    reactivateExecution: vi.fn().mockResolvedValue(undefined),
    cancelExecution: vi.fn().mockResolvedValue(undefined),
    finishExecution: vi.fn().mockResolvedValue(undefined),
    updateExecutionPlanning: vi.fn(),
    approveExecutionPlanning: vi.fn(),
    getPreferencesByRole: vi.fn(),
    updatePreferencesByRole: vi.fn(),
    getPreferencesByUser: vi.fn(),
    updatePreferencesByUser: vi.fn(),
    getProfilesReadiness: vi.fn(),
    setSeriesProfileReadiness: vi.fn().mockResolvedValue([]),
    setProfileReadiness: vi.fn().mockResolvedValue([]),
    resetSetProfileReadiness: vi.fn(),
    getJltPreparation: vi.fn(),
    setJltReadiness: vi.fn(),
    selectShot: vi.fn(),
    fireShot: vi.fn(),
    getEquipmentSelector: vi.fn(),
    loadEquipmentItemsByCategories: vi.fn().mockResolvedValue({}),
    updateEquipmentSelector: vi.fn(),
    getJltShotData: vi.fn(),
    fetchJltShotData: vi.fn(),
    setJltShotData: vi.fn(),
    updateJltShotData: vi.fn().mockResolvedValue({} as JltShotDataResponse),
    getShotVelocities: vi.fn(),
    fetchShotVelocities: vi.fn(),
    setShotVelocity: vi.fn(),
    updateShotVelocity: vi.fn().mockResolvedValue({} as ShotVelocitiesResponse),
    getShotPressures: vi.fn(),
    fetchShotPressures: vi.fn(),
    setShotPressure: vi.fn(),
    updateShotPressures: vi.fn().mockResolvedValue({ piezoPressures: [] }),
    loadArmamentEquipmentItems: vi.fn().mockResolvedValue([]),
    fetchPlanningArmament: vi.fn().mockResolvedValue({ series: [] } as PlanningArmamentResponse),
    fetchShotArmament: vi.fn().mockResolvedValue({} as ShotArmamentResponse),
    setShotArmament: vi.fn(),
    updateShotArmament: vi.fn().mockResolvedValue({} as ShotArmamentResponse),
  };
}

function createTrialsDataServiceMock(status = TrialStatus.IN_PROGRESS) {
  return {
    byIdResource: createMockResource<FireTrial>({
      id: 'b5b4eab5-4e5d-7f6a-1b4c-4d5e6f7a8b9c',
      trialNumber: '034A/25',
      client: { id: 'client-1', name: 'RHEINMETALL EXPAL MUNITIONS' },
      description: 'Proyectil de 155 mm SMK RP ERG2A1',
      status,
    } as unknown as FireTrial),
    loadById: vi.fn(),
  };
}

describe('Execution', () => {
  const setup = async ({
    fireTrialId = 'b5b4eab5-4e5d-7f6a-1b4c-4d5e6f7a8b9c',
    executionService = createMockExecutionService(),
    roles = [Role.INTAQALAB_ADMIN],
    isPlanningLoading = false,
    trialStatus = TrialStatus.IN_PROGRESS,
  }: {
    fireTrialId?: string;
    executionService?: MockExecutionService;
    roles?: Role[];
    isPlanningLoading?: boolean;
    trialStatus?: TrialStatus;
  } = {}) => {
    const user = userEvent.setup();
    const trialsDataService = createTrialsDataServiceMock(trialStatus);
    const toastrService = { warning: vi.fn() };
    const plannedMeasures = Object.values(EquipmentMagnitudeTagEnum).map((tag, index) => ({
      id: `measure-${index}`,
      tag,
    }));
    const equipmentPlanningService = {
      load: vi.fn(),
      trialMeasuresResource: {
        hasValue: () => true,
        value: () => ({
          series: [
            {
              seriesId: 'serie-1',
              measures: { ballisticsMeasures: plannedMeasures.map(({ id }) => ({ id })) },
            },
          ],
        }),
        reload: vi.fn(),
      },
      catalog: () =>
        plannedMeasures.map(
          ({ id, tag }) =>
            ({
              id,
              magnitudeCode: id,
              magnitudeLabel: id,
              qualificationType: QualificationTypeEnum.QUANTITATIVE,
              measurements: [tag],
            }) satisfies PlanningMagnitudeSelection,
        ),
      isLoading: () => isPlanningLoading,
    };

    const view = await render(Execution, {
      providers: [
        provideTestingEnvironment(),
        provideHttpClient(),
        provideHttpClientTesting(),
        ExecutionStore,
        {
          provide: PlanningSeriesService,
          useValue: {
            seriesResource: createMockResource<PlanningSeriesItem[]>([
              {
                id: 'serie-1',
                name: 'Serie 1',
                shots: [
                  { id: 'shot-1', globalNumber: 1 },
                  { id: 'shot-2', globalNumber: 2 },
                ],
              },
            ]),
            load: vi.fn(),
            reload: vi.fn(),
          },
        },
        {
          provide: EquipmentPlanningService,
          useValue: equipmentPlanningService,
        },
        {
          provide: PlanningMeasuresService,
          useValue: {
            measuresResource: createMockResource({ series: [] }),
            load: vi.fn(),
            reload: vi.fn(),
          },
        },
        {
          provide: PlanningConditionsService,
          useValue: {
            conditionsResource: createMockResource<PlanningConditionsResponse>({ series: [] }),
            load: vi.fn(),
            reload: vi.fn(),
          },
        },
        { provide: PlanningMunitionsService, useValue: { load: vi.fn(), reload: vi.fn() } },
        { provide: PlanningArmamentService, useValue: { load: vi.fn(), reload: vi.fn() } },
        {
          provide: TrialsDataService,
          useValue: trialsDataService,
        },
        {
          provide: ExecutionService,
          useValue: executionService,
        },
        {
          provide: EquipmentSelectionService,
          useValue: executionService,
        },
        {
          provide: ExecutionStateService,
          useValue: executionService,
        },
        {
          provide: ExecutionReadinessService,
          useValue: executionService,
        },
        {
          provide: JltPreparationService,
          useValue: executionService,
        },
        {
          provide: WidgetPreferencesService,
          useValue: executionService,
        },
        {
          provide: SecurityCountdownService,
          useValue: executionService,
        },
        {
          provide: ExecutionPlanningService,
          useValue: executionService,
        },
        {
          provide: ExecutionTransitionService,
          useValue: executionService,
        },
        {
          provide: PlanningChangesService,
          useValue: { fetch: vi.fn().mockResolvedValue([]), load: vi.fn(), reload: vi.fn() },
        },
        {
          provide: PlanningModificationsService,
          useValue: {
            fetchModifications: vi.fn().mockResolvedValue([]),
          },
        },
        {
          provide: ToastrService,
          useValue: toastrService,
        },
        {
          provide: AuthService,
          useValue: {
            getUserData: () => ({
              preferred_username: 'test_user',
              name: 'Test User',
              roles: ['SYSTEM_ADMIN'],
            }),
            userRoles: signal<Role[]>(roles),
            hasRole: () => true,
            hasAnyRole: () => true,
          },
        },
        {
          provide: ActivatedRoute,
          useValue: {
            params: of({ fireTrialId }),
            snapshot: {
              params: { fireTrialId },
              paramMap: {
                get: (key: string) => (key === 'fireTrialId' ? fireTrialId : null),
              },
            },
          },
        },
        provideTranslateService(),
      ],
    });

    const rootLoader = TestbedHarnessEnvironment.documentRootLoader(view.fixture);
    const loader = TestbedHarnessEnvironment.loader(view.fixture);

    return {
      user,
      view,
      rootLoader,
      loader,
      executionService,
      trialsDataService,
      toastrService,
      equipmentPlanningService,
    };
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(globalThis, 'setInterval').mockReturnValue(0 as unknown as ReturnType<typeof setInterval>);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('requests equipment selector data when initialized with an active fire trial', async () => {
    const { executionService } = await setup({ fireTrialId: 'trial-abc' });
    expect(executionService.getEquipmentSelector).toHaveBeenCalledWith('trial-abc');
  });

  it('loads planned measures for the active trial', async () => {
    const { equipmentPlanningService } = await setup({ fireTrialId: 'trial-abc' });

    expect(equipmentPlanningService.load).toHaveBeenCalledWith('trial-abc');
  });

  it('keeps the widget catalog empty while planned measures are loading', async () => {
    const { view } = await setup({ isPlanningLoading: true });

    expect(view.fixture.componentInstance.isWidgetCatalogLoading()).toBe(true);
    expect(view.fixture.componentInstance.widgets()).toEqual([]);
  });

  it('renders the execution basic details', async () => {
    await setup();
    expect(screen.getByText('034A/25')).toBeInTheDocument();
    expect(screen.getByText('Cliente: RHEINMETALL EXPAL MUNITIONS')).toBeInTheDocument();
    expect(screen.getByText('Proyectil de 155 mm SMK RP ERG2A1')).toBeInTheDocument();
    expect(screen.getByText('UTILS_TRIALS.TRIAL_STATUS.IN_PROGRESS')).toBeInTheDocument();
  });

  it('shows active shot history with the widget status badge', async () => {
    const { loader } = await setup();
    const historyMenu = await loader.getHarness(MatMenuHarness.with({ triggerText: /TRIAL_EXECUTION\.PROGRESS/i }));

    await historyMenu.open();

    const activeShotBadges = screen.getAllByText('En curso').filter((badge) => badge.classList.contains('bg-blue-100'));
    expect(activeShotBadges.length).toBeGreaterThan(0);
    expect(activeShotBadges[0]).toHaveClass('text-blue-700');
  });

  it('includes the active shot when execution progress omits it', async () => {
    const executionService = createMockExecutionService();
    executionService.executionProgressResource = createMockResource<ExecutionProgressResponse>({
      series: [
        {
          seriesId: 'serie-1',
          shots: [{ shotId: 'shot-2', status: 'PENDING', updatedAt: '2026-08-19T10:10:00Z' }],
        },
      ],
    });

    const { loader } = await setup({ executionService });
    const historyMenu = await loader.getHarness(MatMenuHarness.with({ triggerText: /TRIAL_EXECUTION\.PROGRESS/i }));

    await historyMenu.open();

    const activeShotBadges = screen.getAllByText('En curso').filter((badge) => badge.classList.contains('bg-blue-100'));
    expect(activeShotBadges).toHaveLength(1);
    expect(activeShotBadges[0]).toHaveClass('text-blue-700');
    expect(screen.getByText('Pendiente')).toHaveClass('bg-slate-100', 'text-slate-700');
  });

  it('keeps the shell mounted when execution state resource is in error', async () => {
    const executionService = createMockExecutionService();
    const executionStateError = new Error('execution state failed');

    executionService.executionStateResource._setError(executionStateError);

    await setup({ executionService });

    expect(screen.getByText('034A/25')).toBeInTheDocument();
    expect(screen.getByText('Cliente: RHEINMETALL EXPAL MUNITIONS')).toBeInTheDocument();
  });

  it('shows friendly feedback and keeps widget panel open when widget does not fit', async () => {
    const { view, toastrService } = await setup();
    const widgetStateService = view.fixture.debugElement.injector.get(WidgetStateService);

    widgetStateService.addWidget(WidgetId.EXECUTION_PREP_JLT, 3);
    widgetStateService.addWidget(WidgetId.EXECUTION_PREP_JLT, 3);
    widgetStateService.addWidget(WidgetId.EXECUTION_PREP_JLT, 3);
    view.fixture.componentInstance.isWidgetsPanelOpen.set(true);

    view.fixture.componentInstance.addWidget('prep-tech-video');

    expect(toastrService.warning).toHaveBeenCalledWith(
      'TRIAL_EXECUTION.WIDGET_NO_SPACE_MESSAGE',
      'TRIAL_EXECUTION.WIDGET_NO_SPACE_TITLE',
      { timeOut: 5000, progressBar: true, closeButton: true },
    );
    expect(view.fixture.componentInstance.isWidgetsPanelOpen()).toBe(true);
  });

  it('toggles the widgets sidebar panel visibility', async () => {
    const { user } = await setup();

    const toggleBtn = screen.getByRole('button', { name: /TRIAL_EXECUTION\.WIDGETS_BTN/i });
    expect(toggleBtn).toBeInTheDocument();
    await user.click(toggleBtn);

    const libraryTitle = screen.getByText('TRIAL_EXECUTION.WIDGET_LIBRARY_TITLE');
    expect(libraryTitle).toBeInTheDocument();
  });

  it('filters widget list and allows adding widget from side panel', async () => {
    const { user, view } = await setup();
    const widgetStateService = view.fixture.debugElement.injector.get(WidgetStateService);

    const toggleBtn = screen.getByRole('button', { name: /TRIAL_EXECUTION\.WIDGETS_BTN/i });
    await user.click(toggleBtn);

    const searchInput = screen.getByPlaceholderText('TRIAL_EXECUTION.SEARCH_WIDGET_PLACEHOLDER');
    await user.type(searchInput, 'non_existing_widget_xyz');

    expect(screen.getByText('TRIAL_EXECUTION.NO_WIDGETS_FOUND')).toBeInTheDocument();

    await user.clear(searchInput);

    const addButtons = screen.getAllByRole('button', { name: /TRIAL_EXECUTION\.ADD/i });
    expect(addButtons.length).toBeGreaterThan(0);
    await user.click(addButtons[0]);

    expect(widgetStateService.placedWidgets().length).toBeGreaterThan(0);
  }, 15000);

  it('shows all role-visible widgets when admin enables the catalog bypass', async () => {
    const { user, view } = await setup();
    const panelButton = screen.getByRole('button', { name: /TRIAL_EXECUTION\.WIDGETS_BTN/i });
    await user.click(panelButton);

    const showAllToggle = await TestbedHarnessEnvironment.loader(view.fixture).getHarness(
      MatSlideToggleHarness.with({ label: /TRIAL_EXECUTION\.WIDGET_LIBRARY\.SHOW_ALL/i }),
    );
    await showAllToggle.toggle();

    expect(view.fixture.componentInstance.showAllWidgets()).toBe(true);
    expect(view.fixture.componentInstance.widgets().length).toBeGreaterThan(0);
  });

  it('does not render admin catalog bypass for non-admin users', async () => {
    const { user } = await setup({ roles: [Role.INTAQALAB_BALLISTICS_UNIT_TECHNICIAN] });
    const panelButton = screen.getByRole('button', { name: /TRIAL_EXECUTION\.WIDGETS_BTN/i });
    await user.click(panelButton);

    expect(
      screen.queryByRole('switch', { name: /TRIAL_EXECUTION\.WIDGET_LIBRARY\.SHOW_ALL/i }),
    ).not.toBeInTheDocument();
  });

  it('allows toggling the edit mode via slide toggle', async () => {
    const { loader } = await setup();
    const slideToggle = await loader.getHarness(MatSlideToggleHarness.with({ label: /TRIAL_EXECUTION\.EDIT_PANEL/i }));

    expect(await slideToggle.isChecked()).toBe(false);
    await slideToggle.toggle();
    expect(await slideToggle.isChecked()).toBe(true);
  });

  it('shows pause, interrupt, cancel, and finish for in-progress trials', async () => {
    const { loader } = await setup();

    const menu = await loader.getHarness(MatMenuHarness.with({ triggerText: /TRIAL_EXECUTION\.ACTIONS/i }));
    await menu.open();

    expect(await menu.getItems({ text: /TRIAL_EXECUTION\.ACTION_PAUSE/i })).toHaveLength(1);
    expect(await menu.getItems({ text: /TRIAL_EXECUTION\.ACTION_STOP/i })).toHaveLength(1);
    expect(await menu.getItems({ text: /TRIAL_EXECUTION\.ACTION_CANCEL/i })).toHaveLength(1);
    expect(await menu.getItems({ text: /TRIAL_EXECUTION\.ACTION_FINISH/i })).toHaveLength(1);
    expect(await menu.getItems({ text: /TRIAL_EXECUTION\.ACTION_RESUME/i })).toHaveLength(0);
    expect(await menu.getItems({ text: /TRIAL_EXECUTION\.ACTION_START/i })).toHaveLength(0);
  });

  it('shows only the standalone start button for planned trials', async () => {
    const { user, executionService } = await setup({ trialStatus: TrialStatus.PLANNED });

    expect(screen.queryByRole('button', { name: /TRIAL_EXECUTION\.ACTIONS/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /TRIAL_EXECUTION\.ACTION_START/i }));
    expect(executionService.startExecution).toHaveBeenCalledWith('b5b4eab5-4e5d-7f6a-1b4c-4d5e6f7a8b9c');
  });

  it('reactivates canceled trials through the standalone reactivate button', async () => {
    const { user, executionService } = await setup({ trialStatus: TrialStatus.CANCELLED });

    expect(screen.queryByRole('button', { name: /TRIAL_EXECUTION\.ACTIONS/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /TRIAL_EXECUTION\.ACTION_START/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /TRIAL_EXECUTION\.ACTION_REACTIVATE/i }));
    expect(executionService.reactivateExecution).toHaveBeenCalledWith('b5b4eab5-4e5d-7f6a-1b4c-4d5e6f7a8b9c');
    expect(executionService.resumeExecution).not.toHaveBeenCalled();
  });

  it('shows resume and permitted planning actions in menu for interrupted trials', async () => {
    const { loader } = await setup({ trialStatus: TrialStatus.INTERRUPTED });
    const menu = await loader.getHarness(MatMenuHarness.with({ triggerText: /TRIAL_EXECUTION\.ACTIONS/i }));
    await menu.open();

    expect(await menu.getItems({ text: /TRIAL_EXECUTION\.ACTION_RESUME/i })).toHaveLength(1);
    expect(await menu.getItems({ text: /TRIAL_EXECUTION\.ACTION_MODIFY_PLANNING/i })).toHaveLength(1);
    expect(await menu.getItems({ text: /TRIAL_EXECUTION\.ACTION_CANCEL/i })).toHaveLength(0);
  });

  it('shows resume and cancel actions in menu for started trials', async () => {
    const { loader } = await setup({ trialStatus: TrialStatus.STARTED });
    const menu = await loader.getHarness(MatMenuHarness.with({ triggerText: /TRIAL_EXECUTION\.ACTIONS/i }));

    await menu.open();

    expect(await menu.getItems({ text: /TRIAL_EXECUTION\.ACTION_RESUME/i })).toHaveLength(1);
    expect(await menu.getItems({ text: /TRIAL_EXECUTION\.ACTION_CANCEL/i })).toHaveLength(1);
    expect(await menu.getItems({ text: /TRIAL_EXECUTION\.ACTION_PAUSE/i })).toHaveLength(0);
    expect(await menu.getItems({ text: /TRIAL_EXECUTION\.ACTION_STOP/i })).toHaveLength(0);
    expect(await menu.getItems({ text: /TRIAL_EXECUTION\.ACTION_FINISH/i })).toHaveLength(0);
  });

  it('opens the actions menu and can trigger the interrupt dialog', async () => {
    const { loader, rootLoader } = await setup();

    const menu = await loader.getHarness(MatMenuHarness.with({ triggerText: /TRIAL_EXECUTION\.ACTIONS/i }));
    await menu.open();

    const interruptItem = await menu.getItems({ text: /TRIAL_EXECUTION\.ACTION_STOP/i });
    expect(interruptItem.length).toBe(1);
    await interruptItem[0].click();

    const dialogs = await rootLoader.getAllHarnesses(MatDialogHarness);
    expect(dialogs.length).toBe(1);

    const dialogTitle = await dialogs[0].getTitleText();
    expect(dialogTitle).toMatch(/TRIAL_EXECUTION\.DIALOGS\.INTERRUPT_EXECUTION\.TITLE|Interrumpir prueba de fuego/);
  });

  it('opens the actions menu and can trigger the pause and cancel dialogs', async () => {
    const { loader, rootLoader } = await setup();

    const menu = await loader.getHarness(MatMenuHarness.with({ triggerText: /TRIAL_EXECUTION\.ACTIONS/i }));

    // Pause Dialog
    await menu.open();
    const pauseItem = await menu.getItems({ text: /TRIAL_EXECUTION\.ACTION_PAUSE/i });
    expect(pauseItem.length).toBe(1);
    await pauseItem[0].click();

    let dialogs = await rootLoader.getAllHarnesses(MatDialogHarness);
    expect(dialogs.length).toBe(1);
    await dialogs[0].close();

    // Cancel Dialog
    await menu.open();
    const cancelItem = await menu.getItems({ text: /TRIAL_EXECUTION\.ACTION_CANCEL/i });
    expect(cancelItem.length).toBe(1);
    await cancelItem[0].click();

    dialogs = await rootLoader.getAllHarnesses(MatDialogHarness);
    expect(dialogs.length).toBe(1);
    const cancelTitle = await dialogs[0].getTitleText();
    expect(cancelTitle).toMatch(/TRIAL_EXECUTION\.DIALOGS\.CANCEL_EXECUTION\.TITLE|Cancelar prueba de fuego/);
  });

  it('opens equipment selector dialog when clicking selector button', async () => {
    TestBed.overrideComponent(EquipmentSelectorDialog, {
      set: {
        providers: [
          {
            provide: EquipmentPlanningService,
            useValue: {
              load: vi.fn(),
              trialMeasuresResource: {
                status: signal('resolved'),
                hasValue: () => true,
                value: () => ({ series: [] }),
              },
              catalogResource: { status: signal('resolved'), value: () => ({ items: [] }) },
              catalog: () => [],
              isLoading: () => false,
              error: () => null,
            },
          },
          EquipmentSelectorStore,
        ],
      },
    });
    const { loader, rootLoader } = await setup();

    const equipmentBtn = await loader.getHarness(
      MatButtonHarness.with({ text: /TRIAL_EXECUTION\.DIALOGS\.EQUIPMENT_SELECTOR\.BTN_LABEL/i }),
    );
    await equipmentBtn.click();

    const dialogs = await rootLoader.getAllHarnesses(MatDialogHarness);
    expect(dialogs.length).toBe(1);
    await dialogs[0].close();
  });

  it('disables equipment selector button when user lacks equipment permissions', async () => {
    const { loader } = await setup({ roles: [Role.INTAQALAB_VIEWER] });

    const equipmentBtn = await loader.getHarness(
      MatButtonHarness.with({ text: /TRIAL_EXECUTION\.DIALOGS\.EQUIPMENT_SELECTOR\.BTN_LABEL/i }),
    );
    expect(await equipmentBtn.isDisabled()).toBe(true);
  });

  describe('User Preferences Layout', () => {
    it('loads preferences on init and paints widgets using WidgetId enum', async () => {
      const executionService = createMockExecutionService({ widgetsLayout: [WidgetId.EXECUTION_PREP_JLT] });
      const { view } = await setup({
        fireTrialId: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
        executionService,
      });

      const widgetStateService = view.fixture.debugElement.injector.get(WidgetStateService);
      view.fixture.detectChanges();

      expect(executionService.getPreferencesByUser).toHaveBeenCalledWith(
        '3fa85f64-5717-4562-b3fc-2c963f66afa6',
        'test_user',
      );

      expect(widgetStateService.placedWidgets().length).toBe(1);
      expect(widgetStateService.placedWidgets()[0].type).toBe(WidgetId.EXECUTION_PREP_JLT);
    });

    it('restores the technical preparation profile from its preference ID', async () => {
      const executionService = createMockExecutionService({ widgetsLayout: ['prep-tech-presiones'] });
      const { view } = await setup({
        fireTrialId: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
        executionService,
      });

      const widgetStateService = view.fixture.debugElement.injector.get(WidgetStateService);
      view.fixture.detectChanges();

      expect(widgetStateService.placedWidgets()).toEqual([
        expect.objectContaining({
          type: WidgetId.EXECUTION_PREP_TECH,
          techProfile: 'presiones',
        }),
      ]);
    });

    it('saves preferences on destroy using WidgetId enum', async () => {
      const executionService = createMockExecutionService({ widgetsLayout: [WidgetId.EXECUTION_PREP_JLT] });
      const { view } = await setup({
        fireTrialId: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
        executionService,
      });

      const widgetStateService = view.fixture.debugElement.injector.get(WidgetStateService);
      view.fixture.detectChanges();

      expect(widgetStateService.placedWidgets().map((widget) => widget.type)).toEqual([WidgetId.EXECUTION_PREP_JLT]);

      view.fixture.destroy();

      expect(executionService.updatePreferencesByUser).toHaveBeenCalledWith(
        '3fa85f64-5717-4562-b3fc-2c963f66afa6',
        'test_user',
        [WidgetId.EXECUTION_PREP_JLT],
      );
    });

    it('saves each technical preparation profile with its own preference ID', async () => {
      const executionService = createMockExecutionService({ widgetsLayout: [] });
      const { view } = await setup({
        fireTrialId: '3fa85f64-5717-4562-b3fc-2c963f66afa6',
        executionService,
      });

      view.fixture.componentInstance.addWidget('prep-tech-video');
      view.fixture.detectChanges();
      view.fixture.destroy();

      expect(executionService.updatePreferencesByUser).toHaveBeenCalledWith(
        '3fa85f64-5717-4562-b3fc-2c963f66afa6',
        'test_user',
        ['prep-tech-video'],
      );
    });

    it('clears execution state polling interval on destroy', async () => {
      const spyClearInterval = vi.spyOn(globalThis, 'clearInterval');
      const { view } = await setup();
      view.fixture.detectChanges();

      view.fixture.destroy();

      expect(spyClearInterval).toHaveBeenCalled();
    });
  });

  it('saves dirty widget forms from parent', async () => {
    const executionService = createMockExecutionService();
    const { view } = await setup({ executionService });
    const widgetStateService = view.fixture.debugElement.injector.get(WidgetStateService);

    const placedWidgetId = widgetStateService.addWidget(WidgetId.JLT_SHOT_DATA, 1);
    widgetStateService.updateWidgetFormState(placedWidgetId, {
      widgetId: placedWidgetId,
      dirty: true,
      touched: true,
      valid: true,
      hasChanges: true,
    });
    const saveAllDirtyForms = vi.spyOn(widgetStateService, 'saveAllDirtyForms').mockResolvedValue();

    await view.fixture.componentInstance.saveAllChanges();

    expect(saveAllDirtyForms).toHaveBeenCalledOnce();
    expect(executionService.setJltShotData).not.toHaveBeenCalled();
  });

  it('starts saving all dirty widget forms before awaiting their completion', async () => {
    const executionService = createMockExecutionService();
    const { view } = await setup({ executionService });
    const widgetStateService = view.fixture.debugElement.injector.get(WidgetStateService);

    const callOrder: string[] = [];
    const widget1Id = widgetStateService.addWidget(WidgetId.JLT_SHOT_DATA, 1);
    const widget2Id = widgetStateService.addWidget(WidgetId.ARMAMENT_INTRODUCTION, 1);

    widgetStateService.registerWidgetInstance(widget1Id, {
      formState: signal({ widgetId: widget1Id, dirty: true, touched: true, valid: true, hasChanges: true }),
      resetForm: vi.fn(),
      saveForm: vi.fn().mockImplementation(async () => {
        callOrder.push('widget1');
      }),
    });

    widgetStateService.registerWidgetInstance(widget2Id, {
      formState: signal({ widgetId: widget2Id, dirty: true, touched: true, valid: true, hasChanges: true }),
      resetForm: vi.fn(),
      saveForm: vi.fn().mockImplementation(async () => {
        callOrder.push('widget2');
      }),
    });

    widgetStateService.updateWidgetFormState(widget1Id, {
      widgetId: widget1Id,
      dirty: true,
      touched: true,
      valid: true,
      hasChanges: true,
    });
    widgetStateService.updateWidgetFormState(widget2Id, {
      widgetId: widget2Id,
      dirty: true,
      touched: true,
      valid: true,
      hasChanges: true,
    });

    const saving = view.fixture.componentInstance.saveAllChanges();

    expect(callOrder).toEqual(['widget1', 'widget2']);
    await saving;
  });

  it('shows warning toast when saving fails with 409 conflict', async () => {
    const { view, toastrService, user } = await setup();
    const widgetStateService = view.fixture.debugElement.injector.get(WidgetStateService);

    const widgetId = widgetStateService.addWidget(WidgetId.JLT_SHOT_DATA, 1);
    view.fixture.detectChanges();

    widgetStateService.updateWidgetFormState(widgetId, {
      widgetId,
      dirty: true,
      touched: true,
      valid: true,
      hasChanges: true,
    });
    vi.spyOn(widgetStateService, 'saveAllDirtyForms').mockRejectedValue(
      new HttpErrorResponse({ status: 409, statusText: 'Conflict' }),
    );
    view.fixture.detectChanges();

    const saveButton = screen.getByRole('button', { name: 'COMMONS.SAVE' });
    await user.click(saveButton);

    expect(toastrService.warning).toHaveBeenCalledWith('TRIAL_EXECUTION.ERRORS.SHOT_SAVE_CONFLICT', undefined, {
      timeOut: 5000,
      progressBar: true,
      closeButton: true,
    });
    expect(view.fixture.componentInstance.isSaving()).toBe(false);
  });

  it('rethrows non-409 errors when saving fails without showing conflict warning', async () => {
    const { view, toastrService } = await setup();
    const widgetStateService = view.fixture.debugElement.injector.get(WidgetStateService);

    const serverError = new HttpErrorResponse({ status: 500, statusText: 'Internal Server Error' });
    vi.spyOn(widgetStateService, 'saveAllDirtyForms').mockRejectedValue(serverError);

    await expect(view.fixture.componentInstance.saveAllChanges()).rejects.toBe(serverError);
    expect(toastrService.warning).not.toHaveBeenCalled();
    expect(view.fixture.componentInstance.isSaving()).toBe(false);
  });
});
