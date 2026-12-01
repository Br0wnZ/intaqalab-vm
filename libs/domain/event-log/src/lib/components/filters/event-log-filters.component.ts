import { Component, ViewEncapsulation, computed, effect, inject, output, signal, untracked } from '@angular/core';
import { FormField, FormRoot, debounce, form, validate } from '@angular/forms/signals';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatButtonModule } from '@angular/material/button';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { TrialsDataService } from '@intaqalab/data-access';
import { ErrorState, Skeleton } from '@intaqalab/ui';
import { debouncedSignal } from '@intaqalab/utils';
import { TranslatePipe } from '@ngx-translate/core';

import { EventLogTrialSearchStore } from '../../+state/event-log-trial-search.store';
import {
  EventLogAction,
  EventLogCategory,
  type EventLogFiltersForm,
  type EventLogSearch,
  type EventLogTrialOption,
} from '../../utils-models/event-log-list.model';

@Component({
  selector: 'inta-event-log-filters',
  imports: [
    FormField,
    FormRoot,
    MatAutocompleteModule,
    MatButtonModule,
    MatInputModule,
    TranslatePipe,
    MatSelectModule,
    ErrorState,
    Skeleton,
  ],
  providers: [TrialsDataService, EventLogTrialSearchStore],
  template: `
    <form [formRoot]="form">
      <div class="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <div>
          <mat-form-field appearance="outline" floatLabel="always" subscriptSizing="dynamic" class="w-full">
            <mat-label>{{ 'TRIALS_LIST.FILTERS.TRIAL_NUMBER' | translate }}</mat-label>
            <input
              id="fire-trial-id"
              matInput
              [formField]="form.trialNumber"
              [matAutocomplete]="trialAutocomplete"
              [placeholder]="'TRIALS_LIST.FILTERS.TRIAL_NUMBER_PLACEHOLDER' | translate"
              (input)="setTrialNumber(trialNumberInput.value)"
              #trialNumberInput
            />
            <mat-autocomplete #trialAutocomplete="matAutocomplete">
              @if (isLoadingTrials()) {
                <mat-option disabled>
                  <span class="sr-only">{{ 'EVENT_LOG.FILTERS.TRIAL.LOADING' | translate }}</span>
                  <ui-skeleton variant="text" width="160px" height="20px" animation="wave" />
                </mat-option>
              } @else if (!trialSearchError()) {
                @for (trial of trialOptions(); track trial.id) {
                  <mat-option [value]="trial.trialNumber" (onSelectionChange)="selectTrial(trial, $event.isUserInput)">
                    {{ trial.trialNumber }}
                  </mat-option>
                } @empty {
                  @if (hasLoadedTrials() && form.trialNumber().value().trim() && !form.fireTrialId().value()) {
                    <mat-option disabled>{{ 'EVENT_LOG.FILTERS.TRIAL.NO_RESULTS' | translate }}</mat-option>
                  }
                }
              }
            </mat-autocomplete>
            @if (form.trialNumber().invalid()) {
              <mat-error>{{ 'EVENT_LOG.FILTERS.TRIAL.SELECT_REQUIRED' | translate }}</mat-error>
            }
          </mat-form-field>
          @if (trialSearchError()) {
            <div role="alert">
              <ui-error-state
                [title]="'EVENT_LOG.FILTERS.TRIAL.LOAD_FAILED_TITLE' | translate"
                [message]="'EVENT_LOG.FILTERS.TRIAL.LOAD_FAILED_DETAIL' | translate"
              />
            </div>
          }
        </div>

        <mat-form-field appearance="outline" class="w-full" [subscriptSizing]="'dynamic'">
          <mat-label>{{ 'EVENT_LOG.FILTERS.CATEGORY.LABEL' | translate }}</mat-label>
          <mat-select
            multiple
            [formField]="form.category"
            [placeholder]="'EVENT_LOG.FILTERS.CATEGORY.PLACEHOLDER' | translate"
          >
            @for (category of categoryOptions; track category) {
              <mat-option [value]="category">{{ 'EVENT_LOG.CATEGORIES.' + category | translate }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <mat-form-field appearance="outline" class="w-full" [subscriptSizing]="'dynamic'">
          <mat-label>{{ 'EVENT_LOG.FILTERS.ACTION.LABEL' | translate }}</mat-label>
          <mat-select
            multiple
            [formField]="form.action"
            [placeholder]="'EVENT_LOG.FILTERS.ACTION.PLACEHOLDER' | translate"
          >
            @for (action of actionOptions; track action) {
              <mat-option [value]="action">{{ 'EVENT_LOG.ACTIONS.' + action | translate }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <mat-form-field appearance="outline" class="w-full" [subscriptSizing]="'dynamic'">
          <mat-label>{{ 'EVENT_LOG.FILTERS.ACTOR.LABEL' | translate }}</mat-label>
          <input
            id="event-log-actor"
            matInput
            type="search"
            [formField]="form.actor"
            [placeholder]="'EVENT_LOG.FILTERS.ACTOR.PLACEHOLDER' | translate"
          />
        </mat-form-field>

        <mat-form-field appearance="outline" class="w-full" [subscriptSizing]="'dynamic'">
          <mat-label>{{ 'EVENT_LOG.FILTERS.OCCURRED_AT_FROM.LABEL' | translate }}</mat-label>
          <input
            id="event-log-occurred-at-from"
            matInput
            type="datetime-local"
            step="60"
            [max]="formModel().occurredAtTo || maxDateTime"
            [value]="formModel().occurredAtFrom"
            [placeholder]="'EVENT_LOG.FILTERS.OCCURRED_AT_FROM.PLACEHOLDER' | translate"
            (click)="openPicker(occurredAtFromInput)"
            (input)="setOccurredAt('occurredAtFrom', occurredAtFromInput.value)"
            #occurredAtFromInput
          />
        </mat-form-field>

        <mat-form-field appearance="outline" class="w-full" [subscriptSizing]="'dynamic'">
          <mat-label>{{ 'EVENT_LOG.FILTERS.OCCURRED_AT_TO.LABEL' | translate }}</mat-label>
          <input
            id="event-log-occurred-at-to"
            matInput
            type="datetime-local"
            step="60"
            [min]="formModel().occurredAtFrom"
            [max]="maxDateTime"
            [value]="formModel().occurredAtTo"
            [placeholder]="'EVENT_LOG.FILTERS.OCCURRED_AT_TO.PLACEHOLDER' | translate"
            (click)="openPicker(occurredAtToInput)"
            (input)="setOccurredAt('occurredAtTo', occurredAtToInput.value)"
            #occurredAtToInput
          />
        </mat-form-field>

        <mat-form-field appearance="outline" class="w-full" [subscriptSizing]="'dynamic'">
          <mat-label>{{ 'EVENT_LOG.FILTERS.FIELD.LABEL' | translate }}</mat-label>
          <input
            id="event-log-field"
            matInput
            type="search"
            [formField]="form.field"
            [placeholder]="'EVENT_LOG.FILTERS.FIELD.PLACEHOLDER' | translate"
          />
        </mat-form-field>

        <mat-form-field appearance="outline" class="w-full" [subscriptSizing]="'dynamic'">
          <mat-label>{{ 'EVENT_LOG.FILTERS.VALUE.LABEL' | translate }}</mat-label>
          <input
            id="event-log-value"
            matInput
            type="search"
            [formField]="form.value"
            [placeholder]="'EVENT_LOG.FILTERS.VALUE.PLACEHOLDER' | translate"
          />
        </mat-form-field>
      </div>

      <div class="w-full flex justify-end mt-4 mb-4 pr-4">
        <div>
          <button
            mat-stroked-button
            type="button"
            class="mr-4"
            [disabled]="formModel() === defaultFormValues"
            (click)="clearFilters()"
          >
            {{ 'WHAREHOUSE_MANAGMENT.STOCK_LIST.CLEAN_FILTERS_BUTTON' | translate }}
          </button>
        </div>

        <div>
          <button
            mat-flat-button
            type="submit"
            [disabled]="!(form().dirty() && form().errorSummary().length === 0) || formModel() === defaultFormValues"
          >
            {{ 'COMMONS.SEARCH' | translate }}
          </button>
        </div>
      </div>
    </form>
  `,
  styles: ``,
  encapsulation: ViewEncapsulation.None,
})
export class EventLogFiltersComponent {
  readonly #trialSearch = inject(EventLogTrialSearchStore);
  readonly filtersData = output<EventLogSearch>();

  protected readonly trialOptions = computed(() => this.#trialSearch.items());
  protected readonly isLoadingTrials = computed(() => this.#trialSearch.isLoading());
  protected readonly hasLoadedTrials = computed(() => this.#trialSearch.hasLoaded());
  protected readonly trialSearchError = computed(() => this.#trialSearch.error());
  protected readonly categoryOptions = Object.values(EventLogCategory);
  protected readonly actionOptions = Object.values(EventLogAction);

  protected readonly maxDateTime = '9999-12-31T23:59';

  protected defaultFormValues = {
    fireTrialId: '',
    trialNumber: '',
    category: [],
    occurredAtFrom: '',
    occurredAtTo: '',
    action: [],
    actor: '',
    field: '',
    value: '',
  };

  readonly formModel = signal<EventLogFiltersForm>(this.defaultFormValues);

  readonly form = form(
    this.formModel,
    (schemaPath) => {
      validate(schemaPath.trialNumber, ({ value, valueOf }) =>
        value().trim() && !valueOf(schemaPath.fireTrialId)
          ? { kind: 'trialSelection', message: 'EVENT_LOG.FILTERS.TRIAL.SELECT_REQUIRED' }
          : undefined,
      );
      debounce(schemaPath.actor, 300);
      debounce(schemaPath.field, 300);
      debounce(schemaPath.value, 300);
    },
    {
      submission: {
        action: async () => {
          this.search();
        },
      },
    },
  );

  readonly #trialQuery = debouncedSignal(
    computed(() => ({
      trialNumber: this.form.trialNumber().value(),
      fireTrialId: this.form.fireTrialId().value(),
    })),
    300,
  );

  constructor() {
    effect(() => {
      const { trialNumber, fireTrialId } = this.#trialQuery();
      untracked(() => this.#trialSearch.search(fireTrialId ? '' : trialNumber));
    });
  }

  protected setTrialNumber(trialNumber: string): void {
    this.formModel.update((model) => ({ ...model, fireTrialId: '', trialNumber }));
    this.#trialSearch.search('');
  }

  protected selectTrial(trial: EventLogTrialOption, isUserInput: boolean): void {
    if (!isUserInput) return;
    this.formModel.update((model) => ({ ...model, fireTrialId: trial.id, trialNumber: trial.trialNumber }));
    this.form.trialNumber().markAsDirty();
    this.#trialSearch.search('');
  }

  protected openPicker(input: HTMLInputElement): void {
    if (typeof input.showPicker === 'function') {
      input.showPicker();
    }
  }

  protected setOccurredAt(
    field: keyof Pick<EventLogFiltersForm, 'occurredAtFrom' | 'occurredAtTo'>,
    value: string,
  ): void {
    this.formModel.update((model) => ({ ...model, [field]: value }));
    this.form[field]().markAsDirty();
  }

  search(): void {
    const criteria = this.formModel();

    this.filtersData.emit({
      fireTrialId: criteria.fireTrialId,
      category: criteria.category,
      occurredAtFrom: criteria.occurredAtFrom,
      occurredAtTo: criteria.occurredAtTo,
      action: criteria.action,
      actor: criteria.actor,
      field: criteria.field,
      value: criteria.value,
    });
  }

  protected clearFilters() {
    this.formModel.set(this.defaultFormValues);
    this.#trialSearch.search('');

    this.filtersData.emit({});
  }
}
