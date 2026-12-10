import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { Component, input, output, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatButtonHarness } from '@angular/material/button/testing';
import { MAT_DIALOG_DATA, MatDialog, MatDialogRef } from '@angular/material/dialog';
import { MatTabHarness } from '@angular/material/tabs/testing';
import { provideTestingEnvironment } from '@intaqalab/config';
import { PlanningSeriesService } from '@intaqalab/data-access-planning';
import { type FireTrial, type TrialCreateModifyForm, TrialStatus } from '@intaqalab/models';
import {
  FeaturePlanningGeneralDataShellComponent,
  type PlanningFormSnapshotEvent,
  type PlanningSection,
  type PlanningSectionSaveAvailability,
  type PlanningShellMode,
} from '@intaqalab/planning';
import { createMockResource } from '@intaqalab/utils/testing/core';
import { provideTranslateService } from '@ngx-translate/core';
import { render, screen } from '@testing-library/angular';
import { ToastrService } from 'ngx-toastr';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  type ApplyPlanningChangesRequest,
  type CreatePlanningChangesRequest,
  PlanningChangesService,
  PlanningChangesStore,
} from '../../../data-access/planning-modifications';
import type { PlanningChange } from '../../models/planning-changes.models';
import { ModifyPlanningDialog } from './modify-planning-dialog';
import type { ModifyPlanningDialogData } from './modify-planning-dialog.models';

@Component({
  selector: 'inta-feature-planning-general-data-shell',
  template: '<div data-testid="planning-shell-stub">{{ mode() }}</div>',
})
class PlanningShellStub {
  readonly trial = input<TrialCreateModifyForm>();
  readonly trialId = input<FireTrial['id']>();
  readonly mode = input<PlanningShellMode>('planning');
  readonly executedShotIds = input<ReadonlyArray<string>>([]);
  readonly forcedReadonly = input(false);
  readonly sectionSaveAvailability = input<PlanningSectionSaveAvailability>({});
  readonly isSavingPlanningChanges = input(false);
  readonly planningFormChanged = output<PlanningFormSnapshotEvent>();
  readonly saveSection = output<PlanningSection>();
}

const mockTrial: TrialCreateModifyForm = {
  code: 'PT-2026-001',
  hasAssociatedTrial: false,
  hasLinkedTrial: false,
  associatedTrial: '',
  associatedTrialView: '',
  linkedTrial: '',
  linkedTrialView: '',
  description: 'Initial description',
  type: 'type-1',
  client: 'client-1',
  clientReference: 'REF-01',
  requestedDate: '2026-11-19',
  observations: '',
  status: TrialStatus.INTERRUPTED,
};

const defaultDialogData: ModifyPlanningDialogData = {
  fireTrialId: 'trial-123',
  fireTrial: mockTrial,
  executedShotIds: signal<ReadonlyArray<string>>(['shot-1']),
  executionProgressReady: signal(true),
};

const createdChange: PlanningChange = {
  id: 'change-1',
  resourceType: 'PLANNING_INFO',
  resourceId: 'trial-123',
  seriesId: null,
  shotId: null,
  field: 'goal',
  operation: 'UPDATE',
  oldValue: 'Initial goal',
  newValue: 'Updated goal',
  status: 'DRAFT',
  requiresApproval: false,
  requestedByClient: false,
  createdBy: 'user-1',
  createdAt: '2026-11-25T10:00:00Z',
  decidedBy: null,
  decidedAt: null,
};

function snapshots(goal = 'Updated goal', valid = true): PlanningFormSnapshotEvent[] {
  const baseline = {
    model: {
      goal: 'Initial goal',
      observations: '',
      requeriments: 'Requirements',
      additionalInfo: '',
      maxEmissionDates: 20,
      percentageTechnicalUnits: 40,
      percentageEndTrial: 60,
      daysSignReport: 1,
      hypochelometricReviewBefore: false,
      hypochelometricReviewAfter: false,
    },
    ratingCriteria: {},
    ratingCriteriaUnits: {},
  };
  const current = structuredClone(baseline);
  current.model.goal = goal;

  return [
    { section: 'general-data', baseline, current, valid },
    { section: 'series-and-shots', baseline: [], current: [], valid: true },
    {
      section: 'shooting-conditions',
      baseline: { series: [], units: {} },
      current: { series: [], units: {} },
      valid: true,
    },
    {
      section: 'munitions',
      baseline: { series: [], persistedConfigurationIds: [] },
      current: { series: [], persistedConfigurationIds: [] },
      valid: true,
    },
    { section: 'armament', baseline: [], current: [], valid: true },
    {
      section: 'measures',
      baseline: { series: [], seriesConfiguration: false },
      current: { series: [], seriesConfiguration: false },
      valid: true,
    },
  ];
}

describe('ModifyPlanningDialog', () => {
  type CreateMock = (fireTrialId: string, body: CreatePlanningChangesRequest) => Promise<PlanningChange[]>;
  type ApplyMock = (fireTrialId: string, body: ApplyPlanningChangesRequest) => Promise<PlanningChange[]>;

  let resource: ReturnType<typeof createMockResource<PlanningChange[]>>;
  let service: {
    resource: typeof resource;
    load: ReturnType<typeof vi.fn>;
    reload: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn<CreateMock>>;
    apply: ReturnType<typeof vi.fn<ApplyMock>>;
  };
  let closeMock: ReturnType<typeof vi.fn>;
  let dialogMock: { open: ReturnType<typeof vi.fn> };
  let successMock: ReturnType<typeof vi.fn>;
  let errorMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    resource = createMockResource<PlanningChange[]>([]);
    service = {
      resource,
      load: vi.fn(),
      reload: vi.fn(),
      create: vi.fn<CreateMock>(),
      apply: vi.fn<ApplyMock>(),
    };
    closeMock = vi.fn();
    dialogMock = { open: vi.fn().mockReturnValue({ afterClosed: () => of(false) }) };
    successMock = vi.fn();
    errorMock = vi.fn();
  });

  const setup = async (data: ModifyPlanningDialogData = defaultDialogData) => {
    TestBed.overrideComponent(ModifyPlanningDialog, {
      remove: { imports: [FeaturePlanningGeneralDataShellComponent] },
      add: { imports: [PlanningShellStub] },
    });

    const view = await render(ModifyPlanningDialog, {
      providers: [
        { provide: MatDialogRef, useValue: { close: closeMock } },
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: PlanningChangesService, useValue: service },
        { provide: PlanningSeriesService, useValue: { seriesResource: createMockResource([]) } },
        { provide: ToastrService, useValue: { success: successMock, error: errorMock } },
        provideTranslateService(),
        provideTestingEnvironment(),
      ],
      componentProviders: [{ provide: MatDialog, useValue: dialogMock }],
    });
    return { view };
  };

  function sendSnapshots(instance: ModifyPlanningDialog, goal = 'Updated goal', valid = true): void {
    for (const event of snapshots(goal, valid)) instance.onPlanningFormChanged(event);
  }

  it('should load changes on entering the Modifications tab', async () => {
    const { view } = await setup();

    expect(service.load).not.toHaveBeenCalled();
    expect(screen.getByTestId('planning-shell-stub')).toHaveTextContent('execution-modification');
    expect(screen.getByText('TRIAL_EXECUTION.PLANNING_MODIFICATION.DIALOG.TITLE_WITH_CODE')).toBeInTheDocument();

    const loader = TestbedHarnessEnvironment.loader(view.fixture);
    const tabs = await loader.getAllHarnesses(MatTabHarness);
    await tabs[1].select();

    expect(service.load).toHaveBeenCalledExactlyOnceWith('trial-123');
    await tabs[0].select();
    await tabs[1].select();
    expect(service.load).toHaveBeenCalledTimes(2);
  });

  it('should show a load error with retry when fetching changes fails', async () => {
    resource._setValue(undefined);
    resource._setError(new Error('Network error'));
    const { view } = await setup();
    const loader = TestbedHarnessEnvironment.loader(view.fixture);
    const tabs = await loader.getAllHarnesses(MatTabHarness);
    await tabs[1].select();

    expect(screen.getByText('TRIAL_EXECUTION.PLANNING_MODIFICATION.DIALOG.LOAD_FAILED_TITLE')).toBeInTheDocument();

    const buttons = await loader.getAllHarnesses(MatButtonHarness);
    let retryButton: MatButtonHarness | undefined;
    for (const button of buttons) {
      if ((await button.getText()).includes('COMMONS.RETRY')) {
        retryButton = button;
        break;
      }
    }
    if (!retryButton) throw new Error('Retry button was not rendered');

    await retryButton.click();
    expect(service.reload).toHaveBeenCalledOnce();
  });

  it('should display reference names from planning snapshots in existing remote changes', async () => {
    resource._setValue([
      { ...createdChange, resourceType: 'ARMAMENT', field: 'weaponExternalId', oldValue: '12', newValue: '19' },
    ]);
    const { view } = await setup();
    view.fixture.componentInstance.onPlanningFormChanged({
      section: 'armament',
      baseline: [{ shots: [{ armament: { weaponExternalId: '12', weaponName: 'Original weapon' } }] }],
      current: [],
      valueReferences: { weaponExternalId: [{ id: 19, name: 'Selected weapon' }] },
    });
    view.fixture.detectChanges();
    const loader = TestbedHarnessEnvironment.loader(view.fixture);
    const tabs = await loader.getAllHarnesses(MatTabHarness);
    await tabs[1].select();

    expect(screen.getByRole('cell', { name: 'Original weapon' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Selected weapon' })).toBeInTheDocument();
    expect(service.create).not.toHaveBeenCalled();
  });

  it('should keep editors available while progress loads, then pass fired IDs to shot-level guards', async () => {
    const executionProgressReady = signal(false);
    const executedShotIds = signal<ReadonlyArray<string>>([]);
    const { view } = await setup({
      ...defaultDialogData,
      executionProgressReady,
      executedShotIds,
    });
    const instance = view.fixture.componentInstance;

    expect(instance['isLocked']()).toBe(false);
    expect(instance['canSave']()).toBe(false);

    executedShotIds.set(['shot-1']);
    executionProgressReady.set(true);
    view.fixture.detectChanges();

    expect(instance['isLocked']()).toBe(false);
    expect(instance['executedShotIds']()).toEqual(['shot-1']);
  });

  it('should save valid section changes as DRAFT without applying them', async () => {
    const { view } = await setup();
    const instance = view.fixture.componentInstance;
    sendSnapshots(instance);
    view.fixture.detectChanges();

    expect(screen.queryByText('1')).not.toBeInTheDocument();
    expect(instance['modifications']()).toEqual([]);
    expect(instance['sectionSaveAvailability']()['general-data']).toBe(true);
    const changesStore = view.fixture.debugElement.injector.get(PlanningChangesStore);
    expect(changesStore.fireTrialId()).toBe('trial-123');
    expect(changesStore.canSave()).toBe(false);
    expect(changesStore.savePhase()).toBe('idle');

    service.create.mockResolvedValue([createdChange]);
    await instance.onSaveSection('general-data');
    expect(changesStore.error()).toBeNull();

    expect(service.create).toHaveBeenCalledWith('trial-123', {
      changes: [
        {
          resourceType: 'PLANNING_INFO',
          resourceId: 'trial-123',
          field: 'goal',
          operation: 'UPDATE',
          oldValue: 'Initial goal',
          newValue: 'Updated goal',
        },
      ],
    });
    expect(service.apply).not.toHaveBeenCalled();
    expect(changesStore.localChanges()).toEqual([]);
    expect(successMock).toHaveBeenCalledOnce();
    expect(closeMock).not.toHaveBeenCalled();
  });

  it('should keep unsupported series changes visible and prevent them from being sent to the changes API', async () => {
    const { view } = await setup();
    const instance = view.fixture.componentInstance;
    sendSnapshots(instance, 'Initial goal');
    instance.onPlanningFormChanged({
      section: 'series-and-shots',
      baseline: [{ id: 'series-1', name: 'Initial series' }],
      current: [{ id: 'series-1', name: 'Updated series' }],
      valid: true,
    });
    view.fixture.detectChanges();

    const changesStore = view.fixture.debugElement.injector.get(PlanningChangesStore);
    expect(changesStore.validationErrors()).toContain(
      'TRIAL_EXECUTION.PLANNING_MODIFICATION.VALIDATION.UNSUPPORTED_CHANGES',
    );
    expect(instance['canSave']()).toBe(false);
    await instance.onSaveChanges();
    expect(service.create).not.toHaveBeenCalled();
  });

  it('should keep local planning edits available while pending changes prevent saving', async () => {
    resource._setValue([{ ...createdChange, id: 'pending-1', status: 'PENDING' }]);
    const { view } = await setup();
    const instance = view.fixture.componentInstance;
    sendSnapshots(instance);
    view.fixture.detectChanges();

    expect(instance['isLocked']()).toBe(false);
    expect(instance['canSave']()).toBe(false);
    expect(view.fixture.debugElement.injector.get(PlanningChangesStore).localChanges().length).toBeGreaterThan(0);
  });

  it('should allow local editing while execution progress loads and keep save disabled', async () => {
    const data: ModifyPlanningDialogData = {
      ...defaultDialogData,
      executedShotIds: signal<ReadonlyArray<string>>([]),
      executionProgressReady: signal(false),
    };
    const { view } = await setup(data);
    const instance = view.fixture.componentInstance;
    sendSnapshots(instance);
    view.fixture.detectChanges();

    expect(instance['isLocked']()).toBe(false);
    expect(instance['canSave']()).toBe(false);
    expect(view.fixture.debugElement.injector.get(PlanningChangesStore).localChanges().length).toBeGreaterThan(0);
  });

  it('should persist pending-shot changes but keep fired-shot changes local-only', async () => {
    const pendingShotId = 'shot-pending';
    const firedShotId = 'shot-fired';
    const data: ModifyPlanningDialogData = {
      ...defaultDialogData,
      executedShotIds: signal<ReadonlyArray<string>>([firedShotId]),
      executionProgressReady: signal(true),
    };
    const { view } = await setup(data);
    const instance = view.fixture.componentInstance;
    instance.onPlanningFormChanged({
      section: 'shooting-conditions',
      baseline: {
        series: [
          {
            seriesId: 'series-1',
            shots: [
              { shotId: pendingShotId, elevation: 10 },
              { shotId: firedShotId, elevation: 20 },
            ],
          },
        ],
      },
      current: {
        series: [
          {
            seriesId: 'series-1',
            shots: [
              { shotId: pendingShotId, elevation: 11 },
              { shotId: firedShotId, elevation: 21 },
            ],
          },
        ],
      },
      valid: true,
    });

    const changes = view.fixture.debugElement.injector.get(PlanningChangesStore).localChanges();
    expect(changes.find((change) => change.resourceId === pendingShotId)).toMatchObject({ persistable: true });
    expect(changes.find((change) => change.resourceId === firedShotId)).toMatchObject({
      persistable: false,
      localOnlyReason: 'EXECUTED_SHOT',
    });
  });

  it('should request confirmation before discarding local form changes', async () => {
    const { view } = await setup();
    const instance = view.fixture.componentInstance;
    sendSnapshots(instance);
    dialogMock.open.mockReturnValue({ afterClosed: () => of(false) });
    await instance.onClose();
    expect(dialogMock.open).toHaveBeenCalledOnce();
    expect(closeMock).not.toHaveBeenCalled();

    dialogMock.open.mockReturnValue({ afterClosed: () => of(true) });
    await instance.onClose();
    expect(closeMock).toHaveBeenCalledWith({ saved: false, hasAcceptedChanges: false, hasPendingChanges: false });
  });
});
