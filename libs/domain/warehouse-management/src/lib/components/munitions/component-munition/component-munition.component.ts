import { Component, ViewEncapsulation, computed, effect, inject, input, output, signal } from '@angular/core';
import type { FieldTree } from '@angular/forms/signals';
import { FormField } from '@angular/forms/signals';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatButtonModule } from '@intaqalab/theme';
import { IntaSignalSelectComponent } from '@intaqalab/ui';
import { TranslatePipe } from '@ngx-translate/core';

import { DenominationsStore } from '../../../+state/denominations.store';
import { MunitionComponentStore } from '../../../+state/munition-component.store';
import { MunitionsDumpsStore } from '../../../+state/munition-dumps.store';
import type { DenominationModel } from '../../../models/denominations.model';
import type { MunitionIdentificationForm } from '../../../models/munition-stock.model';
import type { MunitionsDumpModel } from '../../../models/munitions-dumps.model';
import { getMunitionsPartitionedByCategory } from '../../../models/utils.model';

type RepositoryDenominations = Record<string, DenominationModel[]>;
@Component({
  selector: 'inta-component-munition',
  imports: [
    MatButtonModule,
    MatCardModule,
    TranslatePipe,
    IntaSignalSelectComponent,
    FormField,
    MatFormFieldModule,
    MatCheckboxModule,
    MatInputModule,
    MatIconModule,
    MatTooltipModule,
  ],
  template: `
    <div class="grid grid-cols-[minmax(0,1fr)_48px] gap-2 items-start">
      <div
        class="grid grid-cols-1 gap-4"
        [class.lg:grid-cols-4]="hasQuantity()"
        [class.lg:grid-cols-3]="!hasQuantity()"
      >
        <div>
          <ui-inta-signal-select
            appearance="outline"
            [id]="'munitionType'"
            [valueKey]="'id'"
            [labelKey]="'label'"
            [formField]="form().munitionTypeId"
            [label]="'WHAREHOUSE_MANAGMENT.MUNITION_CREATE.MUNITION_TYPE_LABEL' | translate"
            [placeholder]="'WHAREHOUSE_MANAGMENT.MUNITION_CREATE.MUNITION_TYPE_PLACEHOLDER' | translate"
            [options]="munitionTypes()"
            (selectionChange)="munitionTypeChangeHandler()"
          />
          @if (form().munitionTypeId().touched() && form().munitionTypeId().errors().length) {
            <div class="text-sm text-[var(--mat-sys-error)] space-y-1">
              <p>{{ 'COMMONS.REQUIRED_FIELD' | translate }}</p>
            </div>
          }
        </div>
        <div>
          <ui-inta-signal-select
            appearance="outline"
            [id]="'denomination'"
            [valueKey]="'id'"
            [labelKey]="'name'"
            [formField]="form().denominationId"
            [searchable]="true"
            [label]="'WHAREHOUSE_MANAGMENT.MUNITION_CREATE.DENOMINATION_LABEL' | translate"
            [placeholder]="'WHAREHOUSE_MANAGMENT.MUNITION_CREATE.DENOMINATION_PLACEHOLDER' | translate"
            [options]="denominationOptions()"
          />
          @if (form().munitionTypeId().value() && denominationOptions().length === 0) {
            <div role="alert" class="text-sm text-[var(--mat-sys-error)] space-y-1">
              <p>{{ 'WHAREHOUSE_MANAGMENT.MUNITION_CREATE.NO_DENOMINATIONS_ERROR' | translate }}</p>
            </div>
          } @else if (form().denominationId().touched() && form().denominationId().errors().length) {
            <div class="text-sm text-[var(--mat-sys-error)] space-y-1">
              <p>{{ 'COMMONS.REQUIRED_FIELD' | translate }}</p>
            </div>
          }
        </div>
        <div>
          <label for="batch" class="block text-sm font-medium text-gray-700 mb-2">
            {{ 'WHAREHOUSE_MANAGMENT.MUNITION_CREATE.BATCH_LABEL' | translate }}
          </label>
          <mat-form-field appearance="outline" class="w-full" [subscriptSizing]="'dynamic'">
            <input
              id="batch"
              matInput
              [formField]="form().batch"
              [placeholder]="'WHAREHOUSE_MANAGMENT.MUNITION_CREATE.BATCH_LABEL' | translate"
            />
          </mat-form-field>
          @if (form().batch().touched() && form().batch().errors().length) {
            <div class="text-sm text-[var(--mat-sys-error)] space-y-1">
              <p>{{ 'COMMONS.REQUIRED_FIELD' | translate }}</p>
            </div>
          }
        </div>

        @if (this.hasQuantity()) {
          <div>
            <label for="quantity" class="block text-sm font-medium text-gray-700 mb-2">
              {{ 'WHAREHOUSE_MANAGMENT.MUNITION_CREATE.QUANTITY_LABEL' | translate }}
            </label>
            <mat-form-field appearance="outline" class="w-full" [subscriptSizing]="'dynamic'">
              <input
                id="quantity"
                matInput
                type="number"
                [formField]="form().quantity!"
                [placeholder]="'WHAREHOUSE_MANAGMENT.MUNITION_CREATE.QUANTITY_LABEL' | translate"
              />
            </mat-form-field>
            @if (form().quantity!().touched() && form().quantity!().errors()) {
              @for (error of form().quantity!().errors(); track error) {
                @if (error.kind === 'greater_than_zero') {
                  <mat-error>{{ 'WHAREHOUSE_MANAGMENT.VALIDATIONS.GREATER_THAN_ZERO' | translate }}</mat-error>
                }
              }
            }
          </div>
        }
      </div>
      @if (canRemove()) {
        <button
          mat-icon-button
          type="button"
          class="mt-7 text-client-error"
          [attr.aria-label]="'COMMONS.DELETE' | translate"
          [matTooltip]="'COMMONS.DELETE' | translate"
          (click)="remove.emit()"
        >
          <mat-icon>close</mat-icon>
        </button>
      }
    </div>
  `,
  styles: ``,
  encapsulation: ViewEncapsulation.None,
})
export class ComponentMunitionComponent {
  readonly #denominationStore = inject(DenominationsStore);
  readonly #munitionsDumpsStore = inject(MunitionsDumpsStore);
  readonly #munitionComponentStore = inject(MunitionComponentStore);

  form = input.required<FieldTree<MunitionIdentificationForm>>();
  hasQuantity = input<boolean>(true);
  readonly canRemove = input(true);
  readonly remove = output<void>();

  readonly munitionsDumpList = computed(() => this.#munitionsDumpsStore.items() as MunitionsDumpModel[]);
  readonly munitionTypes = computed(() =>
    getMunitionsPartitionedByCategory(this.#munitionComponentStore.items(), 'MUNITION_COMPONENT'),
  );

  readonly #repositoryDenominations = signal<RepositoryDenominations>({});

  constructor() {
    effect(() => {
      const newData = this.#denominationStore.items();

      if (newData?.length) {
        const key = newData[0].munitionType.id.toLocaleLowerCase();
        this.#repositoryDenominations.update((repo) => ({
          ...repo,
          [key]: newData,
        }));
      }
    });
  }

  munitionTypeChangeHandler() {
    this.form().denominationId().controlValue.set('');
    const munitionTypeId = this.form().munitionTypeId().value();

    this.#denominationStore.search({ munitionTypeId, pageSize: 500, active: true });
  }

  readonly denominationOptions = computed<DenominationModel[]>(() => {
    const munitionTypeId = this.form().munitionTypeId().value().toLocaleLowerCase();
    return this.#repositoryDenominations()[munitionTypeId] ?? [];
  });
}
