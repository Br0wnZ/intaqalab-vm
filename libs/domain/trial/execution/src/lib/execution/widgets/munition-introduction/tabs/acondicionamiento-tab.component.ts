import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { isDesEnvironment } from '@intaqalab/config';
import { Role, injectCurrentUserRole } from '@intaqalab/core';
import { IntaIconComponent } from '@intaqalab/ui';
import { LOCALE_SIGNAL, LocaleDecimalInputDirective, createDirtyTracker, formatPreciseNumber } from '@intaqalab/utils';
import { TranslatePipe } from '@ngx-translate/core';

import {
  ExecutionStore,
  type MunitionIntroAcondicionamientoState,
  type MunitionIntroCamaraOption,
} from '../../../../+state/execution.store';
import { ShotMunitionService } from '../../../../data-access';
import { CalibryStatusField } from '../../../../execution/directives/calibry-status-field.directive';
import { EquipmentTypeEnum } from '../../../models';
import { injectClimaticChamberEquipments } from '../inject-climatic-chamber-equipments';
import type { AcondFormModel } from '../munition-introduction';
import { mapShotMunitionResponseToLocalComponentIds, toDateTimeLocalInput } from '../munition-introduction.mapper';

@Component({
  selector: 'inta-munition-acondicionamiento-tab',
  imports: [
    FormField,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    TranslatePipe,
    IntaIconComponent,
    LocaleDecimalInputDirective,
    CalibryStatusField,
  ],
  template: `
    <div class="flex-1 grid grid-cols-2 lg:grid-cols-5 gap-x-2 gap-y-4 min-h-0 content-start">
      <!-- Componente -->
      <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full self-end">
        <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.COMPONENTE_LABEL' | translate }}</mat-label>
        <mat-select
          [placeholder]="'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.COMPONENTE_PLACEHOLDER' | translate"
          [formField]="acondForm.componente"
          (selectionChange)="onComponentChange($event.value)"
        >
          @for (opt of componenteOptions(); track opt.value) {
            <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      <!-- Tiempo en cámara -->
      <div class="flex flex-col gap-1 self-end">
        <span class="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
          {{ 'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.TIEMPO_CAMARA_LABEL' | translate }}
        </span>
        <div class="flex items-center h-[44px] px-3 rounded-lg border border-slate-100 bg-slate-50">
          <span class="text-sm text-slate-700 font-medium tabular-nums">{{ tiempoEnCamara() ?? '—' }}</span>
        </div>
      </div>

      <!-- Equipo (Cámara) -->
      <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full self-end">
        <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.EQUIPO_LABEL' | translate }}</mat-label>
        <mat-select
          [placeholder]="'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.CAMARA_PLACEHOLDER' | translate"
          [formField]="acondForm.camara"
        >
          @for (opt of camaraOptions(); track opt.value) {
            <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
          }
        </mat-select>
        <button
          mat-icon-button
          matSuffix
          type="button"
          class="flex items-center justify-center"
          (click)="$event.stopPropagation()"
        >
          <ui-inta-icon name="settings" color="var(--inta-button)" class="!h-full !w-full scale-80" />
        </button>
      </mat-form-field>

      <!-- Temperatura -->
      <div class="flex flex-col gap-1 self-end">
        <span class="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">
          {{ 'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.TEMPERATURA_LABEL' | translate }}
        </span>
        <div class="flex h-[44px] rounded-lg border border-slate-200 overflow-hidden">
          <div class="flex-1 flex items-center px-3 bg-white">
            <input
              placeholder="—"
              libLocalDecimal
              class="w-full bg-transparent text-sm font-semibold text-green-600 tabular-nums outline-none"
              [attr.aria-label]="'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.TEMPERATURA_LABEL' | translate"
              [decimalValue]="temperaturaFromCamara()"
              [readonly]="!temperaturaEditable()"
              (decimalValueChange)="temperaturaField.set($event)"
            />
          </div>
          <div
            class="flex items-center gap-0.5 px-2 border-l border-slate-200 bg-slate-50 text-xs font-medium text-slate-600 min-w-[52px] justify-center"
          >
            °C
            <mat-icon class="!text-[14px] !w-[14px] !h-[14px]">expand_more</mat-icon>
          </div>
        </div>
      </div>

      <!-- Observaciones -->
      <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full row-span-2 h-full">
        <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.OBSERVACIONES_LABEL' | translate }}</mat-label>
        <textarea
          matInput
          rows="4"
          class="!resize-none"
          [placeholder]="'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.OBSERVACIONES_PLACEHOLDER' | translate"
          [value]="observacionesField() ?? ''"
          (input)="observacionesField.set($any($event.target).value || null)"
        ></textarea>
      </mat-form-field>

      <!-- Row 2 -->

      <!-- Temperatura programada -->
      <div class="flex min-w-0 items-center gap-1 self-end">
        <mat-form-field
          appearance="outline"
          subscriptSizing="dynamic"
          class="min-w-0 flex-1"
          [intaCalibryStatus]="calibryStatus()"
        >
          <mat-label>
            {{ 'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.TEMPERATURA_PROGRAMADA_LABEL' | translate }}
          </mat-label>
          <input
            id="munition-conditioning-programmed-temperature"
            matInput
            readonly
            class="!px-2 !font-semibold tabular-nums"
            [value]="temperaturaCorregidaDisplay() ?? '—'"
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.TEMPERATURA_PROGRAMADA_LABEL' | translate"
            [attr.aria-label]="'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.TEMPERATURA_PROGRAMADA_LABEL' | translate"
          />
          <span matSuffix class="mr-2 text-xs font-medium text-slate-600">°C</span>
        </mat-form-field>
        @if (canShowCalibryControls()) {
          <button
            mat-icon-button
            type="button"
            class="shrink-0"
            [attr.aria-label]="calibryActionLabelKey() | translate"
            [disabled]="isRecalculatingCalibry() || !canRecalculateCalibry() || isDirty()"
            (click)="recalculateCalibryCalculation()"
          >
            <mat-icon [class.animate-spin]="isRecalculatingCalibry()">sync</mat-icon>
          </button>
        }
      </div>

      <!-- Vacío -->
      <div></div>

      <!-- Fecha y hora entrada -->
      <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full self-end">
        <mat-label>
          {{ 'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.FECHA_HORA_ENTRADA_LABEL' | translate }}
        </mat-label>
        <input
          id="munition-conditioning-entry-date-time"
          matInput
          type="datetime-local"
          step="1"
          [value]="fechaHoraEntradaField() ?? ''"
          [placeholder]="'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.FECHA_HORA_BTN' | translate"
          (click)="openFechaHoraEntradaPicker(fechaHoraEntradaInput)"
          (input)="fechaHoraEntradaField.set($any($event.target).value || null)"
          #fechaHoraEntradaInput
        />
        <button
          mat-icon-button
          matSuffix
          type="button"
          style="color: var(--inta-button)"
          (click)="captureFechaHoraEntrada()"
        >
          <mat-icon>play_circle_outline</mat-icon>
        </button>
      </mat-form-field>

      <!-- Fecha y hora salida -->
      <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full self-end">
        <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.FECHA_HORA_SALIDA_LABEL' | translate }}</mat-label>
        <input
          id="munition-conditioning-exit-date-time"
          matInput
          type="datetime-local"
          step="1"
          [value]="fechaHoraSalidaField() ?? ''"
          [placeholder]="'TRIAL_EXECUTION.WIDGETS.MUNITION_INTRODUCTION.FECHA_HORA_BTN' | translate"
          (click)="openFechaHoraSalidaPicker(fechaHoraSalidaInput)"
          (input)="fechaHoraSalidaField.set($any($event.target).value || null)"
          #fechaHoraSalidaInput
        />
        <button
          mat-icon-button
          matSuffix
          type="button"
          style="color: var(--inta-button)"
          (click)="captureFechaHoraSalida()"
        >
          <mat-icon>stop_circle</mat-icon>
        </button>
      </mat-form-field>
    </div>
  `,
})
export class MunitionAcondicionamientoTabComponent {
  readonly #store = inject(ExecutionStore);
  readonly #shotMunitionService = inject(ShotMunitionService);
  readonly #locale = inject(LOCALE_SIGNAL);
  readonly #userRoles = injectCurrentUserRole();
  readonly #isDesEnvironment = isDesEnvironment();

  readonly componentChange = output<string>();

  readonly acondFormModel = signal<AcondFormModel>({
    camara: this.#store.munitionIntroduction().acondicionamiento.camara,
    componente: this.#store.munitionIntroduction().acondicionamiento.componente,
  });
  readonly acondForm = form(this.acondFormModel);

  readonly observacionesField = signal<string | null>(
    this.#store.munitionIntroduction().acondicionamiento.observaciones,
  );
  readonly fechaHoraEntradaField = signal<string | null>(
    toDateTimeLocalInput(this.#store.munitionIntroduction().acondicionamiento.fechaHoraEntrada),
  );
  readonly fechaHoraSalidaField = signal<string | null>(
    toDateTimeLocalInput(this.#store.munitionIntroduction().acondicionamiento.fechaHoraSalida),
  );
  readonly temperaturaField = signal<number | null>(this.#store.munitionIntroduction().acondicionamiento.temperatura);

  // ── Dirty por valor: revertir un campo a su valor guardado vuelve a limpiar el formulario ──
  readonly #dirtyTracker = createDirtyTracker(() => ({
    camara: this.acondFormModel().camara,
    componente: this.acondFormModel().componente,
    observaciones: this.observacionesField(),
    fechaHoraEntrada: this.fechaHoraEntradaField(),
    fechaHoraSalida: this.fechaHoraSalidaField(),
    temperatura: this.temperaturaField(),
  }));

  readonly isDirty = this.#dirtyTracker.isDirty;

  readonly canShowCalibryControls = computed(
    () => this.#isDesEnvironment && this.#userRoles().includes(Role.INTAQALAB_ADMIN),
  );
  readonly canRecalculateCalibry = computed(() => {
    const munitionIntroduction = this.#store.munitionIntroduction();
    return (
      this.canShowCalibryControls() &&
      !this.#store.isTrialReadOnly() &&
      Boolean(this.#store.fireTrialId() && munitionIntroduction.serie && munitionIntroduction.disparo)
    );
  });
  readonly #calibryRequest = computed(() => {
    const request = this.#store.calibryRequests().CET_ACON_MUNI;
    return request.fireTrialId === this.#store.fireTrialId() ? request : null;
  });
  readonly calibryStatus = computed(() => this.#store.munitionIntroduction().calibryCalculation?.status ?? null);
  readonly isRecalculatingCalibry = computed(() => this.#calibryRequest()?.isRecalculating ?? false);
  readonly calibryActionLabelKey = computed(() =>
    this.isRecalculatingCalibry()
      ? 'TRIAL_EXECUTION.WIDGETS.SEGUIMIENTO.RECALCULATING_CALIBRY'
      : 'TRIAL_EXECUTION.WIDGETS.SEGUIMIENTO.RECALCULATE_CALIBRY',
  );

  readonly isValid = computed(() => this.acondForm().valid());

  readonly #climaticChambers = injectClimaticChamberEquipments(() => {
    const serie = this.#store.munitionIntroduction().serie ?? this.#store.activeSerieId();
    return serie ? [serie] : [];
  });

  readonly plannedComponenteOptions = input<
    Array<{ value: string; label: string; category?: string; componentId?: string }>
  >([]);

  readonly componenteOptions = computed<
    Array<{ value: string; label: string; category?: string; componentId?: string }>
  >(() => {
    const fromInput = this.plannedComponenteOptions();
    return fromInput.length > 0
      ? fromInput
      : this.#store
          .munitionIntroduction()
          .componenteOptions.map(({ value, label, category }) => ({ value, label, category }));
  });
  readonly camaraOptions = computed<MunitionIntroCamaraOption[]>(() => {
    const chamberOptions = this.#climaticChambers.options();
    if (chamberOptions.length > 0) return chamberOptions;

    const seen = new Set<string>();
    const activeSerie = this.#store.munitionIntroduction().serie ?? this.#store.activeSerieId();
    return (
      this.#store
        .equipmentSelectorRemote()
        ?.flatMap((group) =>
          group.selections.flatMap((selection): MunitionIntroCamaraOption[] => {
            if (selection.categoryId !== EquipmentTypeEnum.CLIMATIC_CHAMBER) return [];
            if (activeSerie && selection.seriesIds?.length && !selection.seriesIds.includes(activeSerie)) {
              return [];
            }

            const equipmentId = selection.equipmentItemId ?? selection.equipmentDenominationId;
            if (equipmentId === undefined) return [];

            const value = String(equipmentId);
            return [{ value, label: value }];
          }),
        )
        .filter((option) => {
          if (seen.has(option.value)) return false;
          seen.add(option.value);
          return true;
        }) ?? []
    );
  });

  readonly temperaturaCorregidaDisplay = computed(() => {
    const t = this.#store.munitionIntroduction().acondicionamiento.temperaturaCorregida;
    return t !== null ? formatPreciseNumber(t, this.#locale()) : null;
  });

  readonly temperaturaEditable = computed(
    () => this.#store.munitionIntroduction().acondicionamiento.temperaturaReadOnly === false,
  );

  readonly temperaturaFromCamara = computed(() => {
    const conditioning = this.#store.munitionIntroduction().acondicionamiento;
    if (conditioning.temperaturaReadOnly !== null) return this.temperaturaField();

    const camara = this.acondFormModel().camara;
    return this.camaraOptions().find((c) => c.value === camara)?.temperatura ?? null;
  });

  readonly tiempoEnCamara = computed(() => {
    const entrada = this.fechaHoraEntradaField();
    const salida = this.fechaHoraSalidaField();
    if (!entrada || !salida) return null;
    const diffMs = new Date(salida).getTime() - new Date(entrada).getTime();
    if (diffMs < 0) return null;
    const h = Math.floor(diffMs / 3600000)
      .toString()
      .padStart(2, '0');
    const m = Math.floor((diffMs % 3600000) / 60000)
      .toString()
      .padStart(2, '0');
    const s = Math.floor((diffMs % 60000) / 1000)
      .toString()
      .padStart(2, '0');
    return `${h}:${m}:${s}`;
  });

  async recalculateCalibryCalculation(): Promise<void> {
    const fireTrialId = this.#store.fireTrialId();
    const { serie, disparo, selectedComponentId } = this.#store.munitionIntroduction();
    if (!fireTrialId || !serie || !disparo || !this.canRecalculateCalibry() || this.isDirty()) return;

    try {
      const calculation = await this.#store.recalculateCalibryCalculation(fireTrialId, 'CET_ACON_MUNI');
      if (
        !calculation ||
        calculation.status !== 'UP_TO_DATE' ||
        this.#store.fireTrialId() !== fireTrialId ||
        this.#store.munitionIntroduction().serie !== serie ||
        this.#store.munitionIntroduction().disparo !== disparo ||
        this.isDirty()
      ) {
        return;
      }

      const response = await this.#shotMunitionService.fetchShotMunition(fireTrialId, serie, disparo);
      if (
        this.#store.fireTrialId() !== fireTrialId ||
        this.#store.munitionIntroduction().serie !== serie ||
        this.#store.munitionIntroduction().disparo !== disparo ||
        this.isDirty()
      ) {
        return;
      }

      const selectedComponentOption = this.componenteOptions().find((option) => option.value === selectedComponentId);
      const localResponse = mapShotMunitionResponseToLocalComponentIds(response, this.componenteOptions());
      this.#store.patchMunitionIntroductionCalibryRefresh(
        localResponse,
        selectedComponentId,
        selectedComponentOption?.componentId,
      );
      this.applyData(this.#store.munitionIntroduction().acondicionamiento);
    } catch (error) {
      console.error('Failed to recalculate munition conditioning with Calibry', error);
    }
  }

  captureFechaHoraEntrada(): void {
    this.fechaHoraEntradaField.set(toDateTimeLocalInput(new Date()));
  }

  openFechaHoraEntradaPicker(input: HTMLInputElement): void {
    if (typeof input.showPicker === 'function') {
      input.showPicker();
    }
  }

  openFechaHoraSalidaPicker(input: HTMLInputElement): void {
    if (typeof input.showPicker === 'function') {
      input.showPicker();
    }
  }

  captureFechaHoraSalida(): void {
    this.fechaHoraSalidaField.set(toDateTimeLocalInput(new Date()));
  }

  getFormUpdates(): Partial<MunitionIntroAcondicionamientoState> {
    const { camara, componente } = this.acondFormModel();
    return {
      camara,
      componente,
      fechaHoraEntrada: this.fechaHoraEntradaField(),
      fechaHoraSalida: this.fechaHoraSalidaField(),
      temperatura: this.temperaturaField(),
      temperaturaUnit: this.#store.munitionIntroduction().acondicionamiento.temperaturaUnit,
      temperaturaReadOnly: this.#store.munitionIntroduction().acondicionamiento.temperaturaReadOnly,
      observaciones: this.observacionesField(),
    };
  }

  onComponentChange(componente: string | null): void {
    if (componente) {
      this.componentChange.emit(componente);
    }
  }

  applyData(data: Partial<MunitionIntroAcondicionamientoState>): void {
    this.acondFormModel.update((m) => ({
      ...m,
      camara: data.camara !== undefined ? data.camara : null,
      componente: data.componente !== undefined ? data.componente : m.componente,
    }));
    this.observacionesField.set(data.observaciones ?? null);
    this.fechaHoraEntradaField.set(toDateTimeLocalInput(data.fechaHoraEntrada));
    this.fechaHoraSalidaField.set(toDateTimeLocalInput(data.fechaHoraSalida));
    this.temperaturaField.set(data.temperatura ?? null);
    this.#dirtyTracker.syncSnapshot();
  }

  save(): void {
    const acondUpdates = this.getFormUpdates();
    this.#store.updateMunitionIntroductionAcondicionamiento(acondUpdates);
    this.#dirtyTracker.syncSnapshot();
  }

  reset(): void {
    const stored = this.#store.munitionIntroduction().acondicionamiento;
    this.acondFormModel.set({
      camara: stored.camara,
      componente: stored.componente,
    });
    this.observacionesField.set(stored.observaciones);
    this.fechaHoraEntradaField.set(toDateTimeLocalInput(stored.fechaHoraEntrada));
    this.fechaHoraSalidaField.set(toDateTimeLocalInput(stored.fechaHoraSalida));
    this.temperaturaField.set(stored.temperatura);
    this.#dirtyTracker.syncSnapshot();
  }

  // Se expone el model de formulario por si el padre lo necesita para config masiva
  getFormModel(): AcondFormModel {
    return this.acondFormModel();
  }
}
