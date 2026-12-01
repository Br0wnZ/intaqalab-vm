import { Component, input, output } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import type { PlanningSeriesShotItem } from '@intaqalab/data-access-planning';
import type { PlanningValueReferences } from '@intaqalab/planning';
import { ErrorState, SaveButton, Skeleton, SkeletonTable } from '@intaqalab/ui';
import { TranslatePipe } from '@ngx-translate/core';

import type { PlanningChange, PlanningModification } from '../../../../data-access/planning-modifications';
import type { ModificationClassificationChangeEvent } from '../modify-planning-dialog.models';
import type { PlanningChangeInclusionChangeEvent } from '../modify-planning-dialog.models';
import { ModificationsTable, type PlanningModificationRow } from './modifications-table';

@Component({
  selector: 'inta-planning-modifications-tab',
  imports: [
    MatButtonModule,
    MatIconModule,
    ErrorState,
    SaveButton,
    Skeleton,
    SkeletonTable,
    TranslatePipe,
    ModificationsTable,
  ],
  template: `
    <div class="flex flex-col gap-4 py-4 h-full">
      @if (isLoading()) {
        <div class="flex-1 min-h-0 flex flex-col gap-4">
          <ui-skeleton-table animation="wave" [rows]="6" [columns]="7" />
          <div class="flex justify-end pt-3 border-t border-gray-200">
            <ui-skeleton variant="button" width="150px" animation="wave" />
          </div>
        </div>
      } @else if (isLoadError()) {
        <div class="flex-1 min-h-0 flex items-center justify-center">
          <ui-error-state
            [title]="'TRIAL_EXECUTION.PLANNING_MODIFICATION.DIALOG.LOAD_FAILED_TITLE' | translate"
            [message]="'TRIAL_EXECUTION.PLANNING_MODIFICATION.DIALOG.LOAD_FAILED_DETAIL' | translate"
          >
            <button mat-stroked-button type="button" (click)="retryLoadChanges.emit()">
              {{ 'COMMONS.RETRY' | translate }}
            </button>
          </ui-error-state>
        </div>
      } @else {
        @if (hasPendingModifications()) {
          <div
            role="status"
            class="flex items-start gap-3 p-4 rounded-lg border border-amber-300 bg-amber-50 text-amber-900"
          >
            <mat-icon class="text-amber-600 shrink-0 mt-0.5">lock</mat-icon>
            <div class="flex flex-col gap-1">
              <span class="font-semibold text-sm">
                {{ 'TRIAL_EXECUTION.PLANNING_MODIFICATION.BLOCKED_MODAL.TITLE' | translate }}
              </span>
              <p class="text-sm m-0">
                {{ 'TRIAL_EXECUTION.PLANNING_MODIFICATION.BLOCKED_MODAL.MESSAGE' | translate }}
              </p>
            </div>
          </div>
        }

        @if (validationErrors().length > 0) {
          <div role="alert" class="flex items-start gap-3 p-4 rounded-lg border border-red-300 bg-red-50 text-red-900">
            <mat-icon class="text-red-600 shrink-0 mt-0.5">warning</mat-icon>
            <div class="flex flex-col gap-1">
              <span class="font-semibold text-sm">
                {{
                  'TRIAL_EXECUTION.PLANNING_MODIFICATION.VALIDATION.PENDING_WARNING_COUNT'
                    | translate: { count: validationErrors().length }
                }}
              </span>
              <ul class="list-disc pl-5 m-0 text-sm space-y-0.5">
                @for (error of validationErrors(); track error) {
                  <li>{{ error | translate }}</li>
                }
              </ul>
            </div>
          </div>
        }

        @if (errorMessage()) {
          <div
            role="alert"
            class="flex items-center gap-2 p-3 rounded-lg border border-red-300 bg-red-50 text-red-800 text-sm"
          >
            <mat-icon class="text-red-600 shrink-0">error_outline</mat-icon>
            <span>{{ errorMessage() | translate }}</span>
          </div>
        }

        <div class="flex-1 min-h-0 overflow-y-auto">
          <inta-modifications-table
            [modifications]="modifications()"
            [shots]="shots()"
            [valueReferences]="valueReferences()"
            [disabled]="hasPendingModifications() || isSaving() || canRetry()"
            (classificationChange)="classificationChange.emit($event)"
            (includeChange)="includeChange.emit($event)"
          />
        </div>

        <div class="flex items-center justify-end gap-3 pt-3 border-t border-gray-200 shrink-0">
          <ui-save-button
            label="TRIAL_EXECUTION.PLANNING_MODIFICATION.DIALOG.SAVE_BTN"
            [isSaving]="isSaving()"
            [isDisabled]="(!canSave() && !canRetry()) || hasPendingModifications()"
            (save)="saveChanges.emit()"
          />
        </div>
      }
    </div>
  `,
})
export class PlanningModificationsTab {
  readonly shots = input<ReadonlyArray<PlanningSeriesShotItem>>([]);
  readonly valueReferences = input<PlanningValueReferences>({});
  readonly modifications = input<ReadonlyArray<PlanningModificationRow>>([]);
  readonly validationErrors = input<ReadonlyArray<string>>([]);
  readonly hasPendingModifications = input<boolean>(false);
  readonly isSaving = input<boolean>(false);
  readonly isLoading = input<boolean>(false);
  readonly isLoadError = input<boolean>(false);
  readonly canSave = input<boolean>(false);
  readonly canRetry = input<boolean>(false);
  readonly errorMessage = input<string | null>(null);

  readonly classificationChange = output<ModificationClassificationChangeEvent>();
  readonly includeChange = output<PlanningChangeInclusionChangeEvent>();
  readonly saveChanges = output<void>();
  readonly retryLoadChanges = output<void>();
}
