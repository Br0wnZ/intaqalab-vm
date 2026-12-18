import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MEASURE_UNIT_LABELS, WeightUnitEnum } from '@intaqalab/models';
import { InputSelect, IntaIconComponent, StopClick } from '@intaqalab/ui';
import { deepEqual } from '@intaqalab/utils';
import { TranslatePipe } from '@ngx-translate/core';

import { ExecutionStore, type MunitionIntroWeightState } from '../../../../+state/execution.store';
import { injectBalanceEquipments } from '../inject-balance-equipments';
import type { InputFieldValue } from '../munition-introduction';
import { resolveBalanceKey, toDateTimeLocalInput } from '../munition-introduction.mapper';

export interface WeightFormModel {
  componente: string | null;
  balance: string | null;
}

interface BalanceFields {
  weight: number | null;
  weightAdded: number | null;
  weightRemoved: number | null;
  observations: string | null;
  weighingDateTime: string | null;
}

@Component({
  selector: 'inta-munition-pesos-tab',
  imports: [
    FormField,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    TranslatePipe,
    InputSelect,
    IntaIconComponent,
    StopClick,
  ],
  template: `
    <div class="flex-1 grid grid-cols-2 lg:grid-cols-4 gap-x-2 gap-y-1 min-h-0 items-center">
      <!-- Componente -->
      <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full">
        <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.COMPONENTE_LABEL' | translate }}</mat-label>
        <mat-select
          [placeholder]="'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.COMPONENTE_PLACEHOLDER' | translate"
          [formField]="weightForm.componente"
          (selectionChange)="onComponentChange($event.value)"
        >
          @for (opt of componenteOptions(); track opt.value) {
            <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      <!-- Balance (Equipo) -->
      <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full">
        <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.EQUIPO_LABEL' | translate }}</mat-label>
        <mat-select
          [placeholder]="'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.EQUIPO_PLACEHOLDER' | translate"
          [formField]="weightForm.balance"
          (selectionChange)="onBalanceChange($event.value)"
        >
          @for (opt of balanceOptions(); track opt.value) {
            <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
          }
        </mat-select>
        <button uiStopClick mat-icon-button matSuffix type="button" class="flex items-center justify-center">
          <ui-inta-icon name="settings" color="var(--inta-button)" class="!h-full !w-full scale-80" />
        </button>
      </mat-form-field>

      <!-- Weight -->
      @if (!isPolvo()) {
        <ui-input-select
          [label]="'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.PESO_LABEL' | translate"
          [opciones]="gramosOptions"
          [placeholder]="'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.PESO_PLACEHOLDER' | translate"
          [value]="weightField()"
          [disabled]="!canEditWeightData()"
          (valueChange)="weightField.set($event)"
        />
      } @else {
        <div class="flex flex-col justify-center gap-y-1 lg:row-span-2">
          <ui-input-select
            [label]="'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.PESO_LABEL' | translate"
            [opciones]="gramosOptions"
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.PESO_PLACEHOLDER' | translate"
            [value]="plannedWeight() ?? weightField()"
            [disabled]="!canEditWeightData() || plannedWeight() !== null"
            (valueChange)="weightField.set($event)"
          />
          <ui-input-select
            [label]="'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.PESO_RETIRADO_LABEL' | translate"
            [opciones]="gramosOptions"
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.PESO_RETIRADO_PLACEHOLDER' | translate"
            [value]="weightRemovedField()"
            [disabled]="!canEditWeightData()"
            (valueChange)="weightRemovedField.set($event)"
          />
          <ui-input-select
            [label]="'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.PESO_ANADIDO_LABEL' | translate"
            [opciones]="gramosOptions"
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.PESO_ANADIDO_PLACEHOLDER' | translate"
            [value]="weightAddedField()"
            [disabled]="!canEditWeightData()"
            (valueChange)="weightAddedField.set($event)"
          />
        </div>
      }

      <!-- Observations -->
      <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full row-span-2 h-full">
        <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.OBSERVACIONES_LABEL' | translate }}</mat-label>
        <textarea
          matInput
          rows="4"
          class="!resize-none"
          [disabled]="!canEditWeightData()"
          [placeholder]="'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.OBSERVACIONES_PLACEHOLDER' | translate"
          [value]="observationsField() ?? ''"
          (input)="observationsField.set($any($event.target).value || null)"
        ></textarea>
      </mat-form-field>

      <!-- Row 2 -->

      <!-- Weighing date-time -->
      <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full">
        <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.FECHA_HORA_LABEL' | translate }}</mat-label>
        <input
          id="munition-weighing-date-time"
          matInput
          type="datetime-local"
          step="1"
          [disabled]="!canEditWeightData()"
          [value]="weighingDateTimeField() ?? ''"
          [placeholder]="'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.FECHA_HORA_BTN' | translate"
          (click)="openWeighingDateTimePicker(weighingDateTimeInput)"
          (input)="weighingDateTimeField.set($any($event.target).value || null)"
          #weighingDateTimeInput
        />
        <button
          mat-icon-button
          matSuffix
          type="button"
          [disabled]="!canEditWeightData()"
          (click)="captureWeighingDateTime()"
        >
          <mat-icon class="!text-[16px] text-slate-400">schedule</mat-icon>
        </button>
      </mat-form-field>

      <!-- Weighing range (read-only, from API) -->
      <mat-form-field appearance="outline" floatLabel="always" subscriptSizing="dynamic" class="w-full">
        <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.RANGO_PESADA_LABEL' | translate }}</mat-label>
        <input
          id="munition-weighing-range"
          matInput
          type="text"
          readonly
          tabindex="-1"
          class="caret-transparent cursor-default pointer-events-none select-none"
          [value]="weighingRangeValue() ?? ''"
          [placeholder]="'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.RANGO_PESADA_PLACEHOLDER' | translate"
        />
        <span matTextSuffix>{{ weighingRangeUnit() ?? '—' }}</span>
      </mat-form-field>
    </div>
  `,
})
export class MunitionPesosTabComponent {
  readonly #store = inject(ExecutionStore);

  readonly componentChange = output<string>();

  readonly weightFormModel = signal<WeightFormModel>({
    componente: this.#store.munitionIntroduction().weight.componente,
    balance: this.#store.munitionIntroduction().weight.balance,
  });
  readonly weightForm = form(this.weightFormModel);
  readonly canEditWeightData = computed(() => {
    const { componente, balance } = this.weightFormModel();
    return Boolean(componente && balance);
  });

  #numToField(value: number | null, unit: string): InputFieldValue {
    return value !== null ? { value: value.toString(), unit } : null;
  }

  #parseNum(field: InputFieldValue): number | null {
    if (!field) return null;
    const n = parseFloat(field.value);
    return isNaN(n) ? null : n;
  }

  readonly weightField = signal<InputFieldValue>(
    this.#numToField(this.#store.munitionIntroduction().weight.weight, MEASURE_UNIT_LABELS[WeightUnitEnum.G]),
  );
  readonly weightAddedField = signal<InputFieldValue>(
    this.#numToField(this.#store.munitionIntroduction().weight.weightAdded, MEASURE_UNIT_LABELS[WeightUnitEnum.G]),
  );
  readonly weightRemovedField = signal<InputFieldValue>(
    this.#numToField(this.#store.munitionIntroduction().weight.weightRemoved, MEASURE_UNIT_LABELS[WeightUnitEnum.G]),
  );

  readonly observationsField = signal<string | null>(this.#store.munitionIntroduction().weight.observations);
  readonly weighingDateTimeField = signal<string | null>(
    toDateTimeLocalInput(this.#store.munitionIntroduction().weight.weighingDateTime),
  );

  // ── Active balance tracking (decoupled from immediate formField model update) ──
  readonly #activeBalanceKey = signal<string | null>(this.#store.munitionIntroduction().weight.balance);

  // ── Pristine baseline tracking for all balances of the active component ─────
  readonly #pristineBalances = signal<Record<string, BalanceFields>>({});
  readonly #pristineWithoutBalance = signal<BalanceFields>({
    weight: null,
    weightAdded: null,
    weightRemoved: null,
    observations: null,
    weighingDateTime: null,
  });

  #extractBalanceFields(entry: Partial<MunitionIntroWeightState> | null | undefined): BalanceFields {
    return {
      weight: entry?.weight ?? null,
      weightAdded: entry?.weightAdded ?? null,
      weightRemoved: entry?.weightRemoved ?? null,
      observations: entry?.observations ?? null,
      weighingDateTime: toDateTimeLocalInput(entry?.weighingDateTime),
    };
  }

  #syncPristineSnapshot(): void {
    const map = this.#store.munitionIntroduction().weightDataByBalance;
    const snapshot: Record<string, BalanceFields> = {};
    for (const [key, entry] of Object.entries(map)) {
      snapshot[key] = this.#extractBalanceFields(entry);
    }
    const activeKey = this.#activeBalanceKey() ?? this.weightFormModel().balance;
    if (activeKey && !snapshot[activeKey]) {
      snapshot[activeKey] = this.#extractBalanceFields(this.#buildCurrentWeightState(activeKey));
    }
    this.#pristineBalances.set(snapshot);
    if (!activeKey) {
      this.#pristineWithoutBalance.set(this.#extractBalanceFields(this.#store.munitionIntroduction().weight));
    }
  }

  // ── Dirty tracking: checks whether any balance differs from pristine server baseline ─────
  // Selecting a balance is a selector and does NOT mark the form dirty.
  readonly isDirty = computed(() => {
    const pristine = this.#pristineBalances();
    const activeKey = this.#activeBalanceKey() ?? this.weightFormModel().balance;
    const storeMap = this.#store.munitionIntroduction().weightDataByBalance;
    const activeFields: BalanceFields = {
      weight: this.#parseNum(this.weightField()),
      weightAdded: this.#parseNum(this.weightAddedField()),
      weightRemoved: this.#parseNum(this.weightRemovedField()),
      observations: this.observationsField(),
      weighingDateTime: this.weighingDateTimeField(),
    };

    if (!activeKey && !deepEqual(activeFields, this.#pristineWithoutBalance())) {
      return true;
    }

    const allKeys = new Set([...Object.keys(pristine), ...Object.keys(storeMap)]);
    if (activeKey) allKeys.add(activeKey);

    for (const key of allKeys) {
      const pristineForBalance = pristine[key] ?? {
        weight: null,
        weightAdded: null,
        weightRemoved: null,
        observations: null,
        weighingDateTime: null,
      };

      const currentForBalance: BalanceFields =
        key === activeKey ? activeFields : this.#extractBalanceFields(storeMap[key]);

      if (!deepEqual(currentForBalance, pristineForBalance)) {
        return true;
      }
    }

    return false;
  });

  readonly isValid = computed(() => this.weightForm().valid());

  readonly gramosOptions = [
    { value: MEASURE_UNIT_LABELS[WeightUnitEnum.G], label: MEASURE_UNIT_LABELS[WeightUnitEnum.G] },
    { value: MEASURE_UNIT_LABELS[WeightUnitEnum.KG], label: MEASURE_UNIT_LABELS[WeightUnitEnum.KG] },
  ];

  readonly componenteOptions = input<Array<{ value: string; label: string; category?: string }>>([]);
  readonly plannedWeight = input<InputFieldValue>(null);

  readonly #balances = injectBalanceEquipments(
    () => {
      const serie = this.#store.munitionIntroduction().serie ?? this.#store.activeSerieId();
      return serie ? [serie] : [];
    },
    () => {
      const disparo = this.#store.munitionIntroduction().disparo ?? this.#store.activeShotId();
      return disparo ? [disparo] : [];
    },
  );

  /**
   * Balanzas disponibles para el componente activo.
   * Prioriza las opciones que vienen del selector de equipos (equipment-selection)
   * filtradas por serie y disparo.
   */
  readonly balanceOptions = computed(() => {
    const injectedOptions = this.#balances.options();
    const remote = this.#store.munitionIntroduction().remoteMunitionResponse;
    const selectedComponentId =
      this.weightFormModel().componente ?? this.#store.munitionIntroduction().selectedComponentId;

    const comp = remote?.munitionData?.find((c) => c.componentId === selectedComponentId);
    const weightUnitByBalanceId = new Map<string, string>();
    for (const entry of comp?.weightData ?? []) {
      if (entry.balanceId === null || entry.balanceId === undefined) continue;
      const balanceId = resolveBalanceKey(entry.balanceId) ?? String(entry.balanceId);
      if (entry.weightUnit) weightUnitByBalanceId.set(balanceId, entry.weightUnit.toLowerCase());
    }

    return injectedOptions.map((opt) => ({
      value: opt.value,
      label: opt.label,
      unit: opt.unit ?? weightUnitByBalanceId.get(opt.value) ?? MEASURE_UNIT_LABELS[WeightUnitEnum.G],
    }));
  });

  readonly isPolvo = computed(() => {
    const componente = this.weightFormModel().componente;
    return this.componenteOptions().find((c) => c.value === componente)?.category === 'polvo';
  });

  readonly weighingRangeValue = computed(() => {
    const balanceKey = this.weightFormModel().balance;
    const stored = balanceKey ? this.#store.munitionIntroduction().weightDataByBalance[balanceKey] : null;
    if (stored?.weighingRange) return stored.weighingRange;
    const activeWeight = this.#store.munitionIntroduction().weight;
    if (activeWeight.weighingRange && activeWeight.balance === balanceKey) return activeWeight.weighingRange;
    return null;
  });

  readonly weighingRangeUnit = computed(() => {
    const balanceKey = this.weightFormModel().balance;
    return this.balanceOptions().find((b) => b.value === balanceKey)?.unit ?? null;
  });

  constructor() {
    this.#syncPristineSnapshot();
  }

  readonly balanceChange = output<string>();

  /**
   * Called when the user selects a different balance.
   * Persists current form data into the store for the previous balance,
   * then loads the persisted data for the newly selected balance.
   * Selecting a balance does NOT mark the form as dirty or touched.
   */
  onBalanceChange(newBalanceKey: string | null): void {
    if (!newBalanceKey) return;

    const prevBalance =
      this.#activeBalanceKey() && this.#activeBalanceKey() !== newBalanceKey
        ? this.#activeBalanceKey()
        : this.weightFormModel().balance !== newBalanceKey
          ? this.weightFormModel().balance
          : this.#activeBalanceKey();

    // 1. Persist current edits for the old balance before switching
    if (prevBalance && prevBalance !== newBalanceKey) {
      this.#store.updateMunitionIntroductionWeightByBalance(prevBalance, this.#buildCurrentWeightState(prevBalance));
    }

    // 2. Track new active balance
    this.#activeBalanceKey.set(newBalanceKey);
    this.weightFormModel.update((m) => ({ ...m, balance: newBalanceKey }));

    // 3. Switch active balance in the store (loads persisted or empty data)
    this.#store.setActiveMunitionBalance(newBalanceKey);

    // 4. Apply the stored data for the new balance to local fields
    const stored =
      this.#store.munitionIntroduction().weightDataByBalance[newBalanceKey] ??
      this.#store.munitionIntroduction().weight;
    this.#applyWeightState(stored, true);

    // 5. Notify parent so it can keep touched state clean
    this.balanceChange.emit(newBalanceKey);
  }

  onComponentChange(componente: string | null): void {
    if (componente) {
      this.componentChange.emit(componente);
    }
  }

  captureWeighingDateTime(): void {
    this.weighingDateTimeField.set(toDateTimeLocalInput(new Date().toISOString()));
  }

  openWeighingDateTimePicker(input: HTMLInputElement): void {
    if (typeof input.showPicker === 'function') {
      input.showPicker();
    }
  }

  getFormUpdates(): Partial<MunitionIntroWeightState> {
    const activeBalance = this.#activeBalanceKey() ?? this.weightFormModel().balance;
    return this.#buildCurrentWeightState(activeBalance);
  }

  applyData(data: Partial<MunitionIntroWeightState>): void {
    this.#applyWeightState(data);
    this.#activeBalanceKey.set(data.balance ?? null);
    this.#syncPristineSnapshot();
  }

  save(): void {
    const activeBalance = this.#activeBalanceKey() ?? this.weightFormModel().balance;
    const weightUpdates = this.#buildCurrentWeightState(activeBalance);
    if (activeBalance) {
      this.#store.updateMunitionIntroductionWeightByBalance(activeBalance, weightUpdates);
    }
    this.#store.updateMunitionIntroductionWeight(weightUpdates);
    this.#syncPristineSnapshot();
  }

  reset(): void {
    const stored = this.#store.munitionIntroduction().weight;
    this.#applyWeightState(stored);
    this.#activeBalanceKey.set(stored.balance ?? null);
    this.#syncPristineSnapshot();
  }

  // ── Private helpers ───────────────────────────────────────────────────────

  #buildCurrentWeightState(balanceKey: string | null): Partial<MunitionIntroWeightState> {
    const { componente } = this.weightFormModel();
    const existing = balanceKey ? this.#store.munitionIntroduction().weightDataByBalance[balanceKey] : null;
    return {
      componente,
      balance: balanceKey,
      weight: this.#parseNum(this.weightField()),
      weightAdded: this.#parseNum(this.weightAddedField()),
      weightRemoved: this.#parseNum(this.weightRemovedField()),
      weighingDateTime: this.weighingDateTimeField(),
      weighingRange: existing?.weighingRange ?? null,
      observations: this.observationsField(),
    };
  }

  #applyWeightState(data: Partial<MunitionIntroWeightState>, preserveComponent = false): void {
    this.weightFormModel.update((m) => ({
      ...m,
      componente: preserveComponent ? m.componente : data.componente !== undefined ? data.componente : m.componente,
      balance: data.balance !== undefined ? data.balance : m.balance,
    }));
    this.weightField.set(
      data.weight !== undefined && data.weight !== null
        ? this.#numToField(data.weight, MEASURE_UNIT_LABELS[WeightUnitEnum.G])
        : null,
    );
    this.weightAddedField.set(
      data.weightAdded !== undefined && data.weightAdded !== null
        ? this.#numToField(data.weightAdded, MEASURE_UNIT_LABELS[WeightUnitEnum.G])
        : null,
    );
    this.weightRemovedField.set(
      data.weightRemoved !== undefined && data.weightRemoved !== null
        ? this.#numToField(data.weightRemoved, MEASURE_UNIT_LABELS[WeightUnitEnum.G])
        : null,
    );
    this.observationsField.set(data.observations ?? null);
    this.weighingDateTimeField.set(toDateTimeLocalInput(data.weighingDateTime));
  }
}
