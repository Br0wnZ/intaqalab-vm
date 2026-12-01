import { DatePipe, JsonPipe, KeyValuePipe } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatPaginatorModule, type PageEvent } from '@angular/material/paginator';
import { MatSortModule, type Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { ErrorState, SkeletonTable } from '@intaqalab/ui';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { EventLogStore } from '../../+state/event-log.store';
import { EventLogMapperService } from '../../services/event-log-mapper.service';
import type {
  EventLogExportColumnsDialogData,
  EventLogExportColumnsDialogResult,
  EventLogSearch,
} from '../../utils-models/event-log-list.model';
import { ExportColumnsDialog } from '../export-columns-dialog/export-columns-dialog';
import { EventLogFiltersComponent } from '../filters/event-log-filters.component';

@Component({
  selector: 'inta-event-log-list',
  imports: [
    EventLogFiltersComponent,
    TranslatePipe,
    MatButtonModule,
    MatExpansionModule,
    MatPaginatorModule,
    MatSortModule,
    MatTableModule,
    DatePipe,
    KeyValuePipe,
    ErrorState,
    SkeletonTable,
  ],
  providers: [EventLogStore],
  template: `
    <inta-event-log-filters (filtersData)="onSearch($event)" />

    <div class="w-full flex justify-start mb-4 mt-4 gap-4">
      <button
        matButton="elevated"
        color="primary"
        type="button"
        class="flex justify-center items-center ml-4"
        (click)="exportPDF()"
      >
        <span>{{ 'EVENT_LOG.FILTERS.EXPORT_PDF_BUTTON' | translate }}</span>
      </button>
      <button
        matButton="elevated"
        color="primary"
        type="button"
        class="flex justify-center items-center"
        [disabled]="isExportingXlsx()"
        (click)="exportExcel()"
      >
        <span>{{ 'EVENT_LOG.FILTERS.EXPORT_EXCEL_BUTTON' | translate }}</span>
      </button>
    </div>

    <section [attr.aria-label]="'EVENT_LOG.LIST.TITLE' | translate" [attr.aria-busy]="isLoading()">
      @if (isLoading() && items().length === 0) {
        <ui-skeleton-table animation="wave" [rows]="pageSize()" [columns]="displayedColumns.length" />
      } @else if (error()) {
        <div role="alert">
          <ui-error-state
            [title]="'EVENT_LOG.LIST.LOAD_FAILED_TITLE' | translate"
            [message]="'EVENT_LOG.LIST.LOAD_FAILED_DETAIL' | translate"
          />
        </div>
      } @else {
        <div class="overflow-x-auto">
          <table
            mat-table
            matSort
            class="w-full"
            [class.opacity-60]="isLoading()"
            [dataSource]="items()"
            [matSortActive]="sortField() ?? ''"
            [matSortDirection]="sortDirection()"
            (matSortChange)="onSort($event)"
          >
            <ng-container matColumnDef="occurredAt">
              <th
                *matHeaderCellDef
                mat-header-cell
                mat-sort-header
                class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100"
              >
                {{ 'EVENT_LOG.LIST_LABELS.DATE' | translate }}
              </th>
              <td
                *matCellDef="let entry"
                mat-cell
                class="px-6 py-4 text-sm text-gray-900 !bg-white whitespace-nowrap align-top"
              >
                <time [attr.datetime]="entry.occurredAt">{{ entry.occurredAt | date: 'dd/MM/yyyy HH:mm:ss' }}</time>
              </td>
            </ng-container>

            <ng-container matColumnDef="category">
              <th
                *matHeaderCellDef
                mat-header-cell
                mat-sort-header
                class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100"
              >
                {{ 'EVENT_LOG.FILTERS.CATEGORY.LABEL' | translate }}
              </th>
              <td *matCellDef="let entry" mat-cell class="px-6 py-4 text-sm text-gray-900 !bg-white align-top">
                {{ 'EVENT_LOG.CATEGORIES.' + entry.category | translate }}
              </td>
            </ng-container>

            <ng-container matColumnDef="action">
              <th
                *matHeaderCellDef
                mat-header-cell
                mat-sort-header
                class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100"
              >
                {{ 'EVENT_LOG.LIST_LABELS.ACTION' | translate }}
              </th>
              <td *matCellDef="let entry" mat-cell class="px-6 py-4 text-sm text-gray-900 !bg-white align-top">
                <span class="font-medium">{{ 'EVENT_LOG.ACTIONS.' + entry.action | translate }}</span>
                @if (entry.operation) {
                  <p>{{ entry.operation }}</p>
                }
                @if (entry.bulk) {
                  <p class="text-client-secondary">{{ 'EVENT_LOG.FILTERS.BULK' | translate }}</p>
                }
              </td>
            </ng-container>

            <ng-container matColumnDef="actor">
              <th
                *matHeaderCellDef
                mat-header-cell
                mat-sort-header
                class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100"
              >
                {{ 'EVENT_LOG.LIST_LABELS.USER' | translate }}
              </th>
              <td *matCellDef="let entry" mat-cell class="px-6 py-4 text-sm text-gray-900 !bg-white align-top">
                {{ entry.actor.username }}
              </td>
            </ng-container>

            <ng-container matColumnDef="entityLabel">
              <th
                *matHeaderCellDef
                mat-header-cell
                mat-sort-header
                class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100"
              >
                {{ 'EVENT_LOG.LIST.ENTITY' | translate }}
              </th>
              <td *matCellDef="let entry" mat-cell class="px-6 py-4 text-sm text-gray-900 !bg-white align-top">
                <p class="font-medium">{{ entry.entity.label || entry.entity.id }}</p>
                <p class="text-xs text-client-secondary">{{ entry.entity.type }}</p>
              </td>
            </ng-container>

            <ng-container matColumnDef="context">
              <th *matHeaderCellDef mat-header-cell class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100">
                {{ 'EVENT_LOG.LIST.CONTEXT' | translate }}
              </th>
              <td *matCellDef="let entry" mat-cell class="px-6 py-4 text-sm text-gray-900 !bg-white align-top">
                @for (trial of entry.fireTrials; track trial.id) {
                  <p>{{ 'TRIALS_LIST.FILTERS.TRIAL_NUMBER' | translate }}: {{ trial.trialNumber }}</p>
                }
                @for (reference of entry.context; track $index) {
                  <p>
                    <span class="text-client-secondary">{{ reference.type }}:</span>
                    {{ reference.label || reference.id }}
                  </p>
                }
                @if (entry.fireTrials.length === 0 && entry.context.length === 0) {
                  <span>{{ 'EVENT_LOG.LIST.NO_VALUE' | translate }}</span>
                }
              </td>
            </ng-container>

            <ng-container matColumnDef="changes">
              <th *matHeaderCellDef mat-header-cell class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100">
                {{ 'EVENT_LOG.LIST.CHANGES' | translate }}
              </th>
              <td *matCellDef="let entry" mat-cell class="px-6 py-4 text-sm text-gray-900 !bg-white min-w-64 align-top">
                <dl class="flex flex-col gap-3">
                  @for (change of entry.changes; track $index) {
                    <div class="break-words">
                      <dt class="font-medium">{{ 'EVENT_LOG.FILTERS.FIELD.LABEL' | translate }}: {{ change.field }}</dt>
                      <dd>
                        <span class="text-client-secondary">{{ 'EVENT_LOG.LIST.OLD_VALUE' | translate }}:</span>
                        <span class="whitespace-pre-wrap">{{ change.oldDisplay ?? formatValue(change.oldValue) }}</span>
                      </dd>
                      <dd>
                        <span class="text-client-secondary">{{ 'EVENT_LOG.LIST.NEW_VALUE' | translate }}:</span>
                        <span class="whitespace-pre-wrap">{{ change.newDisplay ?? formatValue(change.newValue) }}</span>
                      </dd>
                    </div>
                  } @empty {
                    <dd>{{ 'EVENT_LOG.LIST.NO_VALUE' | translate }}</dd>
                  }
                </dl>
              </td>
            </ng-container>

            <ng-container matColumnDef="details">
              <th *matHeaderCellDef mat-header-cell class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100">
                {{ 'EVENT_LOG.LIST.DETAILS' | translate }}
              </th>
              <td *matCellDef="let entry" mat-cell class="px-6 py-4 text-sm text-gray-900 !bg-white min-w-64 align-top">
                <mat-expansion-panel class="!bg-white !shadow-none">
                  <mat-expansion-panel-header>
                    <mat-panel-title>{{ 'EVENT_LOG.LIST.DETAILS' | translate }}</mat-panel-title>
                  </mat-expansion-panel-header>
                  <dl class="flex flex-col gap-2 text-sm break-all">
                    <div>
                      <dt class="font-medium">{{ 'EVENT_LOG.LIST.EVENT_ID' | translate }}</dt>
                      <dd>{{ entry.id }}</dd>
                    </div>
                    <div>
                      <dt class="font-medium">{{ 'EVENT_LOG.LIST.CLIENT_IP' | translate }}</dt>
                      <dd>{{ entry.clientIp }}</dd>
                    </div>
                    <div>
                      <dt class="font-medium">{{ 'EVENT_LOG.LIST.CORRELATION_ID' | translate }}</dt>
                      <dd>{{ entry.correlationId }}</dd>
                    </div>
                    @for (attribute of entry.attributes | keyvalue; track attribute.key) {
                      <div>
                        <dt class="font-medium">{{ attribute.key }}</dt>
                        <dd class="whitespace-pre-wrap">{{ formatValue(attribute.value) }}</dd>
                      </div>
                    }
                  </dl>
                </mat-expansion-panel>
              </td>
            </ng-container>

            <tr *matHeaderRowDef="displayedColumns" mat-header-row></tr>
            <tr *matRowDef="let row; columns: displayedColumns" mat-row class="hover:bg-gray-50 transition-colors"></tr>
            <tr *matNoDataRow>
              <td
                class="px-6 py-4 text-sm text-gray-900 !bg-white text-center"
                [attr.colspan]="displayedColumns.length"
              >
                <p role="status">{{ 'EVENT_LOG.LIST.EMPTY' | translate }}</p>
              </td>
            </tr>
          </table>
        </div>

        <mat-paginator
          class="!bg-white"
          [length]="totalElements()"
          [pageIndex]="pageIndex()"
          [pageSize]="pageSize()"
          [pageSizeOptions]="[5, 10, 25, 50]"
          [attr.aria-label]="'EVENT_LOG.LIST.PAGINATION' | translate"
          (page)="onPage($event)"
        />
      }
    </section>
  `,
})
export class EventLogListComponent {
  readonly #store = inject(EventLogStore);
  readonly #dialog = inject(MatDialog);
  readonly #mapper = inject(EventLogMapperService);
  readonly #json = new JsonPipe();
  readonly #filters = signal<EventLogSearch>({});

  protected readonly items = computed(() => this.#store.items());
  protected readonly totalElements = computed(() => this.#store.totalElements());
  protected readonly isLoading = computed(() => this.#store.isLoading());
  protected readonly error = computed(() => this.#store.error());
  protected readonly isExportingXlsx = computed(() => this.#store.isExportingXlsx());
  protected readonly displayedColumns = [
    'occurredAt',
    'category',
    'action',
    'actor',
    'entityLabel',
    'context',
    'changes',
    'details',
  ];

  pageIndex = signal(0);
  pageSize = signal(10);
  sortField = signal<string | undefined>(undefined);
  sortDirection = signal<'asc' | 'desc' | ''>('');

  constructor() {
    effect(() => {
      const page = this.pageIndex() + 1;
      const pageSize = this.pageSize();
      const sort = this.sortDirection() && this.sortField() ? `${this.sortField()};${this.sortDirection()}` : undefined;

      this.#store.search({ ...this.#filters(), page, pageSize, sort });
    });

    effect(() => {
      const file = this.#store.xlsxFile();
      if (!file) return;

      this.#downloadBlob(file.blob, file.fileName);
      untracked(() => this.#store.resetXlsxExport());
    });
  }
  protected exportPDF() {
    alert('Exportando PDF');
  }

  protected async exportExcel(): Promise<void> {
    const dialogRef = this.#dialog.open<
      ExportColumnsDialog,
      EventLogExportColumnsDialogData,
      EventLogExportColumnsDialogResult
    >(ExportColumnsDialog, {
      width: '640px',
      data: { columns: this.#mapper.toXlsxColumnOptions(this.items()) },
    });
    const result = await firstValueFrom(dialogRef.afterClosed());
    if (result?.action === 'confirm') {
      this.#store.exportXlsx(result.columns);
    }
  }

  protected onPage(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
  }

  protected onSearch(criteria: EventLogSearch): void {
    this.pageIndex.set(0);
    this.#filters.set(criteria);
  }

  protected onSort(event: Sort): void {
    this.pageIndex.set(0);
    this.sortField.set(event.active);
    this.sortDirection.set(event.direction);
  }

  protected formatValue(value: unknown): string {
    return value === null || value === undefined
      ? '—'
      : typeof value === 'string'
        ? value
        : this.#json.transform(value);
  }

  #downloadBlob(blob: Blob, fileName: string): void {
    const url = window.URL.createObjectURL(blob);
    const downloadLink = document.createElement('a');
    downloadLink.href = url;
    downloadLink.download = fileName;
    document.body.appendChild(downloadLink);
    downloadLink.click();
    document.body.removeChild(downloadLink);
    window.URL.revokeObjectURL(url);
  }
}
