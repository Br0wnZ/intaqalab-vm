import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { SaveButton } from '@intaqalab/ui';
import { TranslatePipe } from '@ngx-translate/core';

import type {
  EventLogExportColumnsDialogData,
  EventLogExportColumnsDialogResult,
  EventLogXlsxColumnOption,
} from '../../utils-models/event-log-list.model';

@Component({
  selector: 'inta-export-columns-dialog',
  imports: [MatButtonModule, MatCheckboxModule, MatDialogModule, SaveButton, TranslatePipe],
  template: `
    <h2 mat-dialog-title>{{ 'EVENT_LOG.EXPORT.TITLE' | translate }}</h2>
    <mat-dialog-content>
      <p class="mb-4 text-client-secondary">{{ 'EVENT_LOG.EXPORT.DESCRIPTION' | translate }}</p>
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
        @for (column of data.columns; track column.key) {
          <mat-checkbox [checked]="selected().has(column.key)" (change)="toggle(column.key, $event.checked)">
            {{ column.label | translate }}
          </mat-checkbox>
        }
      </div>
      @if (selectedColumns().length === 0) {
        <p role="alert" class="mt-4 text-client-error">{{ 'EVENT_LOG.EXPORT.SELECT_REQUIRED' | translate }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-stroked-button type="button" [mat-dialog-close]="{ action: 'cancel' }">
        {{ 'COMMONS.CANCEL' | translate }}
      </button>
      <ui-save-button
        label="COMMONS.ACCEPT"
        [isSaving]="false"
        [isDisabled]="selectedColumns().length === 0"
        (save)="confirm()"
      />
    </mat-dialog-actions>
  `,
})
export class ExportColumnsDialog {
  readonly #dialogRef = inject(MatDialogRef<ExportColumnsDialog, EventLogExportColumnsDialogResult>);
  protected readonly data = inject<EventLogExportColumnsDialogData>(MAT_DIALOG_DATA);
  protected readonly selected = signal(new Set(this.data.columns.map((column) => column.key)));
  protected readonly selectedColumns = computed(() =>
    this.data.columns
      .filter((column) => this.selected().has(column.key))
      .flatMap((column) => ('columns' in column ? column.columns : [column.key])),
  );

  protected toggle(column: EventLogXlsxColumnOption['key'], checked: boolean): void {
    this.selected.update((current) => {
      const selected = new Set(current);
      if (checked) selected.add(column);
      else selected.delete(column);
      return selected;
    });
  }

  protected confirm(): void {
    if (this.selectedColumns().length === 0) return;
    this.#dialogRef.close({ action: 'confirm', columns: this.selectedColumns() });
  }
}
