import { Location } from '@angular/common';
import type { OnDestroy } from '@angular/core';
import { Component, ViewEncapsulation, inject, signal } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { PlanningTrialContextService } from '@intaqalab/data-access-planning';
import { ErrorState, Skeleton } from '@intaqalab/ui';
import { explicitEffect, injectParams } from '@intaqalab/utils';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { EquipmentSelectionService } from '../../../data-access';
import type { TrialSelectorDialogResult } from '../../dialogs/trial-selector-dialog';
import { TrialSelectorDialog } from '../../dialogs/trial-selector-dialog';
import { ExecutionPageFacade } from '../../services/execution-page-facade.service';
import { WidgetStateService } from '../../services/widget-state.service';
import { WidgetLibrary } from '../../widgets/widget-library/widget-library';
import { ExecutionGridComponent } from './execution-grid/execution-grid';
import { ExecutionHeader } from './execution-header/execution-header';

@Component({
  selector: 'inta-execution',
  imports: [TranslatePipe, ErrorState, Skeleton, ExecutionGridComponent, ExecutionHeader, WidgetLibrary],
  providers: [WidgetStateService, ExecutionPageFacade],
  template: `
    <div class="h-screen flex flex-col bg-gray-50 overflow-hidden">
      <inta-execution-header
        [executionData]="executionData()"
        [shotInfo]="shotInfo()"
        [hasUnsavedChanges]="hasUnsavedChanges()"
        [canSaveChanges]="canSaveChanges()"
        [isSaving]="isSaving()"
        [editMode]="isEditMode()"
        [canSelectEquipment]="canSelectEquipment()"
        [canModifyPlanning]="canModifyPlanning()"
        [canViewModifications]="canViewModifications()"
        [userRoles]="userRoles()"
        (startRequested)="startExecution()"
        (pauseRequested)="pauseExecution()"
        (resumeRequested)="resumeExecution()"
        (reactivateRequested)="reactivateExecution()"
        (interruptRequested)="interruptExecution()"
        (cancelRequested)="cancelExecution()"
        (finishRequested)="finishExecution()"
        (modifyPlanning)="openModifyPlanning()"
        (viewModifications)="openClientModifications()"
        (equipmentSelectorRequested)="openEquipmentSelector()"
        (saveRequested)="saveAllChanges()"
        (widgetsPanelToggleRequested)="toggleWidgetsPanel()"
        (editModeToggleRequested)="toggleEditMode()"
      />

      @if (isLoading()) {
        <div class="flex-1 my-6 bg-white rounded-lg shadow-sm overflow-hidden p-6 flex flex-col gap-6">
          <div class="flex items-center justify-between">
            <ui-skeleton variant="text" animation="wave" width="35%" height="2rem" />
            <ui-skeleton variant="button" animation="wave" width="120px" />
          </div>
          <ui-skeleton variant="rectangle" animation="wave" width="100%" height="100%" />
        </div>
      } @else if (loadError()) {
        <div class="flex-1 my-6 bg-white rounded-lg shadow-sm overflow-hidden flex items-center">
          <ui-error-state
            [title]="'TRIAL_EXECUTION.ERRORS.LOAD_FAILED_TITLE' | translate"
            [message]="'TRIAL_EXECUTION.ERRORS.LOAD_FAILED_DETAIL' | translate"
          />
        </div>
      } @else {
        <div class="flex-1 my-6 bg-white rounded-lg shadow-sm overflow-hidden flex flex-col">
          <inta-execution-grid [editMode]="isEditMode()" />
        </div>
      }

      <inta-widget-library
        [widgets]="widgets()"
        [isLoading]="isWidgetCatalogLoading()"
        [isAdmin]="isAdmin()"
        [showAllWidgets]="showAllWidgets()"
        [isOpen]="isWidgetsPanelOpen()"
        [placedWidgets]="placedWidgets()"
        (selected)="addWidget($event)"
        (closed)="closeWidgetsPanel()"
        (showAllWidgetsChange)="toggleShowAllWidgets()"
      />
    </div>
  `,
  encapsulation: ViewEncapsulation.None,
})
export class Execution implements OnDestroy {
  readonly #dialog = inject(MatDialog);
  readonly #location = inject(Location);
  readonly #router = inject(Router);
  readonly #executionFacade = inject(ExecutionPageFacade);
  readonly #equipmentSelectionService = inject(EquipmentSelectionService);
  readonly #planningTrialContext = inject(PlanningTrialContextService);
  readonly #fireTrialId = injectParams('fireTrialId');
  #trialSelectorOpen = false;

  readonly executionData = this.#executionFacade.executionData;
  readonly shotInfo = this.#executionFacade.shotInfo;
  readonly widgets = this.#executionFacade.widgets;
  readonly isWidgetCatalogLoading = this.#executionFacade.isWidgetCatalogLoading;
  readonly showAllWidgets = this.#executionFacade.showAllWidgets;
  readonly isAdmin = this.#executionFacade.isAdmin;
  readonly hasUnsavedChanges = this.#executionFacade.hasUnsavedChanges;
  readonly canSaveChanges = this.#executionFacade.canSaveChanges;
  readonly isSaving = this.#executionFacade.isSaving;
  readonly isLoading = this.#executionFacade.isLoading;
  readonly loadError = this.#executionFacade.loadError;
  readonly placedWidgets = this.#executionFacade.placedWidgets;
  readonly canSelectEquipment = this.#executionFacade.canSelectEquipment;
  readonly canModifyPlanning = this.#executionFacade.canModifyPlanning;
  readonly canViewModifications = this.#executionFacade.canViewModifications;
  readonly userRoles = this.#executionFacade.userRoles;
  readonly isWidgetsPanelOpen = signal(false);
  readonly isEditMode = signal(false);

  // eslint-disable-next-line no-unused-private-class-members
  readonly #routeSyncEffect = explicitEffect([this.#fireTrialId], ([fireTrialId]) => {
    if (fireTrialId) {
      this.#planningTrialContext.setTrial({ fireTrialId });
      this.#executionFacade.initialize(fireTrialId);
      this.#equipmentSelectionService.getEquipmentSelector(fireTrialId);
      return;
    }
    this.#planningTrialContext.clear();
    void this.#openTrialSelectorDialog();
  });

  ngOnDestroy(): void {
    this.#executionFacade.persistPreferences();
    this.#planningTrialContext.clear();
  }

  toggleWidgetsPanel(): void {
    this.isWidgetsPanelOpen.update((isOpen) => !isOpen);
  }

  closeWidgetsPanel(): void {
    this.isWidgetsPanelOpen.set(false);
  }

  toggleEditMode(): void {
    this.isEditMode.update((isEditMode) => !isEditMode);
  }

  startExecution(): Promise<void> {
    return this.#executionFacade.startExecution();
  }

  pauseExecution(): Promise<void> {
    return this.#executionFacade.pauseExecution();
  }

  resumeExecution(): Promise<void> {
    return this.#executionFacade.resumeExecution();
  }

  reactivateExecution(): Promise<void> {
    return this.#executionFacade.reactivateExecution();
  }

  interruptExecution(): Promise<void> {
    return this.#executionFacade.interruptExecution();
  }

  cancelExecution(): Promise<void> {
    return this.#executionFacade.cancelExecution();
  }

  finishExecution(): Promise<void> {
    return this.#executionFacade.finishExecution();
  }

  openModifyPlanning(): Promise<void> {
    return this.#executionFacade.openModifyPlanning();
  }

  openClientModifications(): Promise<void> {
    return this.#executionFacade.openClientModifications();
  }

  openEquipmentSelector(): Promise<void> {
    return this.#executionFacade.openEquipmentSelector();
  }

  addWidget(widgetId: string): void {
    if (this.#executionFacade.addWidget(widgetId)) {
      this.closeWidgetsPanel();
    }
  }

  toggleShowAllWidgets(): void {
    this.#executionFacade.toggleShowAllWidgets();
  }

  saveAllChanges(): Promise<void> {
    return this.#executionFacade.saveAllChanges();
  }

  async #openTrialSelectorDialog(): Promise<void> {
    if (this.#trialSelectorOpen) {
      return;
    }
    this.#trialSelectorOpen = true;

    const result = await firstValueFrom(
      this.#dialog
        .open<TrialSelectorDialog, void, TrialSelectorDialogResult>(TrialSelectorDialog, {
          width: '1100px',
          maxWidth: '95vw',
          maxHeight: '90vh',
          disableClose: true,
        })
        .afterClosed(),
    );
    this.#trialSelectorOpen = false;

    if (!result || result.action === 'cancel') {
      this.#location.back();
      return;
    }
    await this.#router.navigate(['/execution', result.trial.id], { replaceUrl: true });
  }
}
