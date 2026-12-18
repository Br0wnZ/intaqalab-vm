import type { Signal } from '@angular/core';
import {
  Component,
  ViewEncapsulation,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { isDesEnvironment } from '@intaqalab/config';
import { Role, injectCurrentUserRole } from '@intaqalab/core';
import { injectTrialShots } from '@intaqalab/data-access-planning';
import { DistanceUnitEnum, MEASURE_UNIT_LABELS, PressureUnitEnum } from '@intaqalab/models';
import { IntaIconComponent } from '@intaqalab/ui';
import {
  LOCALE_SIGNAL,
  LocaleDecimalInputDirective,
  NoNegativeValuesDirective,
  createDirtyTracker,
  formatPreciseNumber,
} from '@intaqalab/utils';
import { TranslatePipe } from '@ngx-translate/core';

import { ExecutionStore } from '../../../+state/execution.store';
import { EquipmentSensorsService, ShotManometerPressuresService } from '../../../data-access';
import { CalibryStatusField } from '../../directives/calibry-status-field.directive';
import { ReadonlyContentDirective } from '../../directives/readonly-content.directive';
import { EquipmentTypeEnum } from '../../models';
import type { WidgetFormState } from '../../models/execution-grid.models';
import type {
  ShotManometerPressures,
  ShotManometerPressuresResponse,
} from '../../models/shot-manometer-pressures.models';
import { WidgetStateService } from '../../services/widget-state.service';
import { BaseFormWidgetComponent } from '../base-widget.component';
import { FormTouchDirective } from '../directives/form-touch.directive';
import { uniqueEquipmentSelectorOptions, zipEquipmentSelectionRows } from '../utils/equipment-selector-options';
import { createSelectionGuard, shotSelectionKey } from '../utils/selection-guard';
import {
  buildDisparoOptions,
  mapSelectedShotStatus,
  mapSelectedShotStatusClass,
  mapSelectedShotStatusLabel,
  resolveInitialShotSelection,
} from '../utils/selection-options';
import { ShotEditButton } from '../utils/shot-edit-button';
import { injectShotFormLock } from '../utils/shot-form-lock';
import { injectManometerEquipments } from './inject-manometer-equipments';
import type { InputFieldValue } from './manometer-introduction.mapper';
import {
  buildManometerEquipmentValue,
  buildShotManometerPressureData,
  buildShotManometerPressuresRequest,
  convertDistanceValue,
  convertPressureValue,
  extractManometerPressuresData,
  mapPlanningSeriesToOptions,
  mapRemoteToManometerState,
  numToField,
  parseEquipmentId,
  parseNum,
  splitManometerEquipmentValue,
} from './manometer-introduction.mapper';

export type { InputFieldValue };

export interface SelectorFormModel {
  serie: string | null;
  disparo: string | null;
}

export interface DataFormModel {
  manometro: string | null;
  curveId: string | null;
  crusher: string | null;
  micrometroPalpador: string | null;
}

@Component({
  selector: 'inta-manometer-introduction',
  imports: [
    FormField,
    ReadonlyContentDirective,
    CalibryStatusField,
    FormTouchDirective,
    ShotEditButton,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    TranslatePipe,
    IntaIconComponent,
    NoNegativeValuesDirective,
    LocaleDecimalInputDirective,
  ],
  template: `
    <div class="h-full rounded-2xl bg-white p-4 flex flex-col gap-2 overflow-auto">
      <!-- ── Header ─────────────────────────────────────────────────────── -->
      <div class="flex items-center gap-2 shrink-0 flex-wrap">
        <!-- Icon + Title -->
        <div class="flex items-center gap-1.5 shrink-0">
          <ui-inta-icon name="edit_line" color="var(--inta-button)" />
          <h3 class="text-sm font-semibold text-gray-700 leading-tight truncate">
            {{ 'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.TITLE' | translate }}
          </h3>
        </div>

        <!-- Serie -->
        <mat-form-field appearance="outline" floatLabel="always" subscriptSizing="dynamic" class="w-44">
          <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.SERIE_PLACEHOLDER' | translate }}</mat-label>
          <mat-select
            [id]="widgetId() + '-series'"
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.SERIE_PLACEHOLDER' | translate"
            [formField]="selectorForm.serie"
            (selectionChange)="onSerieSelected($event.value)"
          >
            @for (opt of serieOptions(); track opt.value) {
              <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        <!-- Disparo -->
        <mat-form-field appearance="outline" floatLabel="always" subscriptSizing="dynamic" class="w-30">
          <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.DISPARO_PLACEHOLDER' | translate }}</mat-label>
          <mat-select
            [id]="widgetId() + '-shot'"
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.DISPARO_PLACEHOLDER' | translate"
            [formField]="selectorForm.disparo"
            (selectionChange)="onDisparoSelected($event.value)"
          >
            @for (opt of disparoOptions(); track opt.value) {
              <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <!-- Disparo actual -->
        <button mat-flat-button color="primary" type="button" (click)="setCurrentShot()">
          {{ 'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.CURRENT_SHOT_BTN' | translate }}
        </button>

        <div class="flex-1"></div>

        <inta-shot-edit-button [lock]="shotLock" />

        <!-- Estado del disparo -->
        <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 self-start" [class]="estadoClass()">
          {{ estadoLabel() }}
        </span>
        @if (canShowCalibryControls()) {
          <button
            mat-icon-button
            type="button"
            [attr.aria-label]="calibryActionLabelKey() | translate"
            [disabled]="isRecalculatingCalibry() || !canRecalculateCalibry() || isDirty() || readOnly()"
            (click)="recalculateCalibryCalculation()"
          >
            <mat-icon [class.animate-spin]="isRecalculatingCalibry()">sync</mat-icon>
          </button>
        }
      </div>

      <!-- Divider -->
      <div class=""></div>

      <div role="status" class="flex items-center gap-2 text-xs">
        <span class="rounded-full px-2.5 py-0.5 font-semibold" [class]="calibryStatusClass()">
          {{ calibryStatusLabel() | translate }}
        </span>
        @if (calibryError()) {
          <span class="text-client-error">{{ calibryError() }}</span>
        }
      </div>

      <!-- ── Body: flex container (data grid + observaciones) ──────────────── -->
      <div
        intaFormTouch
        class="flex-1 flex-wrap flex gap-2 min-h-0"
        [intaReadonlyContent]="readOnly()"
        #touch="intaFormTouch"
      >
        <!-- Independent selectors and outputs -->
        <div class="flex-1 flex justify-evenly flex-col gap-4">
          <div class="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-2">
            <mat-form-field
              appearance="outline"
              floatLabel="always"
              subscriptSizing="dynamic"
              class="w-full col-span-2 md:col-span-3"
            >
              <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.EQUIPMENT_LABEL' | translate }}</mat-label>
              <mat-select
                [id]="widgetId() + '-equipment'"
                [placeholder]="'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.EQUIPO_PLACEHOLDER' | translate"
                [value]="manometerEquipmentValue()"
                (selectionChange)="onEquipmentSelected($event.value)"
              >
                @for (option of equipmentOptions(); track option.value) {
                  <mat-option [value]="option.value">{{ option.label }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            <mat-form-field appearance="outline" floatLabel="always" subscriptSizing="dynamic" class="w-full">
              <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.CURVE_LABEL' | translate }}</mat-label>
              <mat-select
                [id]="widgetId() + '-curve'"
                [placeholder]="'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.CURVE_PLACEHOLDER' | translate"
                [value]="dataFormModel().curveId"
                [disabled]="!curveOptions().length || readOnly()"
                (selectionChange)="onCurveSelected($event.value)"
              >
                @for (curve of curveOptions(); track curve.id) {
                  <mat-option [value]="curve.id">{{ curve.name }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            <mat-form-field
              appearance="outline"
              floatLabel="always"
              subscriptSizing="dynamic"
              class="w-full"
              [intaCalibryStatus]="calibryStatus()"
            >
              <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.PRESION_LABEL' | translate }}</mat-label>
              <input
                matInput
                readonly
                class="tabular-nums italic text-slate-400"
                [id]="widgetId() + '-pressure-output'"
                [value]="presionDisplay()"
              />
              <mat-select
                matSuffix
                class="pr-4"
                [id]="widgetId() + '-pressure-unit'"
                [attr.aria-label]="'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.PRESION_LABEL' | translate"
                [value]="pressureDisplayUnit()"
                (selectionChange)="onPressureDisplayUnitChanged($event.value)"
              >
                @for (unit of pressureUnitOptions; track unit) {
                  <mat-option [value]="unit">{{ measureUnitLabels[unit] }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          </div>

          <!-- Row 2: H1 | H2 | H3 | H4 | H5 | Altura media -->
          <div class="grid grid-cols-2 lg:grid-cols-6 gap-2">
            <!-- H1 -->
            <mat-form-field appearance="outline" floatLabel="always" subscriptSizing="dynamic" class="w-full">
              <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.H1_LABEL' | translate }}</mat-label>
              <input
                matInput
                libNoNegativeValues
                libLocalDecimal
                inputmode="decimal"
                [id]="widgetId() + '-height-1'"
                [placeholder]="'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.H_PLACEHOLDER' | translate"
                [value]="h1Numeric()"
                (input)="onHeightInput('h1', $event)"
              />
              <mat-select
                matSuffix
                class="pr-4"
                [id]="widgetId() + '-height-1-unit'"
                [attr.aria-label]="'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.H1_LABEL' | translate"
                [value]="h1Field()?.unit ?? distanceUnitEnum.UM"
                (selectionChange)="onHeightUnitChanged('h1', $event.value)"
              >
                @for (opt of distanceUnitOptions; track opt.value) {
                  <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            <!-- H2 -->
            <mat-form-field appearance="outline" floatLabel="always" subscriptSizing="dynamic" class="w-full">
              <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.H2_LABEL' | translate }}</mat-label>
              <input
                matInput
                libNoNegativeValues
                libLocalDecimal
                inputmode="decimal"
                [id]="widgetId() + '-height-2'"
                [placeholder]="'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.H_PLACEHOLDER' | translate"
                [value]="h2Numeric()"
                (input)="onHeightInput('h2', $event)"
              />
              <mat-select
                matSuffix
                class="pr-4"
                [id]="widgetId() + '-height-2-unit'"
                [attr.aria-label]="'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.H2_LABEL' | translate"
                [value]="h2Field()?.unit ?? distanceUnitEnum.UM"
                (selectionChange)="onHeightUnitChanged('h2', $event.value)"
              >
                @for (opt of distanceUnitOptions; track opt.value) {
                  <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            <!-- H3 -->
            <mat-form-field appearance="outline" floatLabel="always" subscriptSizing="dynamic" class="w-full">
              <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.H3_LABEL' | translate }}</mat-label>
              <input
                matInput
                libNoNegativeValues
                libLocalDecimal
                inputmode="decimal"
                [id]="widgetId() + '-height-3'"
                [placeholder]="'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.H_PLACEHOLDER' | translate"
                [value]="h3Numeric()"
                (input)="onHeightInput('h3', $event)"
              />
              <mat-select
                matSuffix
                class="pr-4"
                [id]="widgetId() + '-height-3-unit'"
                [attr.aria-label]="'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.H3_LABEL' | translate"
                [value]="h3Field()?.unit ?? distanceUnitEnum.UM"
                (selectionChange)="onHeightUnitChanged('h3', $event.value)"
              >
                @for (opt of distanceUnitOptions; track opt.value) {
                  <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            <!-- H4 -->
            <mat-form-field appearance="outline" floatLabel="always" subscriptSizing="dynamic" class="w-full">
              <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.H4_LABEL' | translate }}</mat-label>
              <input
                matInput
                libNoNegativeValues
                libLocalDecimal
                inputmode="decimal"
                [id]="widgetId() + '-height-4'"
                [placeholder]="'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.H_PLACEHOLDER' | translate"
                [value]="h4Numeric()"
                (input)="onHeightInput('h4', $event)"
              />
              <mat-select
                matSuffix
                class="pr-4"
                [id]="widgetId() + '-height-4-unit'"
                [attr.aria-label]="'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.H4_LABEL' | translate"
                [value]="h4Field()?.unit ?? distanceUnitEnum.UM"
                (selectionChange)="onHeightUnitChanged('h4', $event.value)"
              >
                @for (opt of distanceUnitOptions; track opt.value) {
                  <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            <!-- H5 -->
            <mat-form-field appearance="outline" floatLabel="always" subscriptSizing="dynamic" class="w-full">
              <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.H5_LABEL' | translate }}</mat-label>
              <input
                matInput
                libNoNegativeValues
                libLocalDecimal
                inputmode="decimal"
                [id]="widgetId() + '-height-5'"
                [placeholder]="'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.H_PLACEHOLDER' | translate"
                [value]="h5Numeric()"
                (input)="onHeightInput('h5', $event)"
              />
              <mat-select
                matSuffix
                class="pr-4"
                [id]="widgetId() + '-height-5-unit'"
                [attr.aria-label]="'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.H5_LABEL' | translate"
                [value]="h5Field()?.unit ?? distanceUnitEnum.UM"
                (selectionChange)="onHeightUnitChanged('h5', $event.value)"
              >
                @for (opt of distanceUnitOptions; track opt.value) {
                  <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
                }
              </mat-select>
            </mat-form-field>

            <!-- Altura media (read-only computed) -->
            <mat-form-field
              appearance="outline"
              floatLabel="always"
              subscriptSizing="dynamic"
              class="w-full"
              [intaCalibryStatus]="calibryStatus()"
            >
              <mat-label>
                {{ 'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.ALTURA_MEDIA_LABEL' | translate }}
              </mat-label>
              <input
                matInput
                readonly
                class="tabular-nums italic text-slate-400"
                [id]="widgetId() + '-average-height'"
                [value]="alturaMediaDisplay()"
              />
              <mat-select
                matSuffix
                class="pr-4"
                [id]="widgetId() + '-average-height-unit'"
                [attr.aria-label]="'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.ALTURA_MEDIA_LABEL' | translate"
                [value]="averageHeightDisplayUnit()"
                (selectionChange)="onAverageHeightDisplayUnitChanged($event.value)"
              >
                @for (unit of averageHeightUnitOptions; track unit) {
                  <mat-option [value]="unit">{{ measureUnitLabels[unit] }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          </div>
        </div>

        <!-- Observaciones (fixed width, full height) -->
        <mat-form-field appearance="outline" floatLabel="always" subscriptSizing="dynamic" class="w-70 my-6">
          <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.OBSERVACIONES_LABEL' | translate }}</mat-label>
          <textarea
            matInput
            rows="4"
            class="!resize-none"
            [id]="widgetId() + '-observations'"
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.MANOMETER_INTRODUCTION.OBSERVACIONES_PLACEHOLDER' | translate"
            [value]="observacionesField() ?? ''"
            (input)="onObservacionesInput($event)"
          ></textarea>
        </mat-form-field>
      </div>
    </div>
  `,
  encapsulation: ViewEncapsulation.None,
})
export class ManometerIntroduction extends BaseFormWidgetComponent {
  readonly widgetId = input.required<string>();
  override readonly widgetStateService = inject(WidgetStateService);
  readonly #store = inject(ExecutionStore, { skipSelf: true });
  readonly #shotManometerPressuresService = inject(ShotManometerPressuresService);
  readonly #equipmentSensorsService = inject(EquipmentSensorsService);
  readonly #trialShots = injectTrialShots();
  readonly #locale = inject(LOCALE_SIGNAL);
  readonly #userRoles = injectCurrentUserRole();
  readonly #isDesEnvironment = isDesEnvironment();
  protected readonly measureUnitLabels = MEASURE_UNIT_LABELS;
  protected readonly pressureUnitOptions: readonly PressureUnitEnum[] = [
    PressureUnitEnum.MPA,
    PressureUnitEnum.BAR,
    PressureUnitEnum.KG_CM2,
  ];
  protected readonly averageHeightUnitOptions: readonly DistanceUnitEnum[] = [DistanceUnitEnum.UM, DistanceUnitEnum.MM];
  protected readonly pressureDisplayUnit = signal<PressureUnitEnum>(PressureUnitEnum.MPA);
  protected readonly averageHeightDisplayUnit = signal<DistanceUnitEnum>(DistanceUnitEnum.UM);
  protected readonly curveOptions = signal<Array<{ id: string; name: string }>>([]);
  protected readonly canShowCalibryControls = computed(
    () => this.#isDesEnvironment && this.#userRoles().includes(Role.INTAQALAB_ADMIN),
  );
  protected readonly canRecalculateCalibry = computed(
    () => this.canShowCalibryControls() && Boolean(this.#store.fireTrialId()),
  );
  protected readonly calibryRequest = computed(() => {
    const request = this.#store.calibryRequests().CET_PRES_MAN;
    return request.fireTrialId === this.#store.fireTrialId() ? request : null;
  });
  protected readonly isRecalculatingCalibry = computed(() => this.calibryRequest()?.isRecalculating ?? false);
  protected readonly calibryActionLabelKey = computed(() =>
    this.isRecalculatingCalibry()
      ? 'TRIAL_EXECUTION.WIDGETS.SEGUIMIENTO.RECALCULATING_CALIBRY'
      : 'TRIAL_EXECUTION.WIDGETS.SEGUIMIENTO.RECALCULATE_CALIBRY',
  );

  // ── Unit options ───────────────────────────────────────────────────────────
  protected readonly distanceUnitEnum = DistanceUnitEnum;
  protected readonly distanceUnitOptions = [
    { value: DistanceUnitEnum.UM, label: MEASURE_UNIT_LABELS[DistanceUnitEnum.UM] },
    { value: DistanceUnitEnum.MM, label: MEASURE_UNIT_LABELS[DistanceUnitEnum.MM] },
  ];

  // ── Carga remota y catálogo ────────────────────────────────────────────────
  readonly #selectionKey = computed(() =>
    shotSelectionKey(this.selectorFormModel().serie, this.selectorFormModel().disparo),
  );
  readonly #selectionGuard = createSelectionGuard(() => this.#selectionKey());
  readonly #lastLoadedActiveSelection = signal<string | null>(null);
  readonly #manometerEquipments = injectManometerEquipments(
    () => this.selectorFormModel().serie,
    () => this.selectorFormModel().disparo,
  );

  // ── Options from store & API ───────────────────────────────────────────────
  protected readonly serieOptions = computed(() =>
    mapPlanningSeriesToOptions(this.#trialShots.series() ?? this.#store.planningSeries()),
  );

  protected readonly disparoOptions = computed(() =>
    buildDisparoOptions({
      selectedSerie: this.selectorFormModel().serie,
      executionProgress: this.#store.executionProgress(),
      planningSeries: this.#trialShots.series() ?? this.#store.planningSeries(),
    }),
  );

  protected readonly manometerEquipmentValue = computed(() => {
    const { manometro, crusher, micrometroPalpador } = this.dataFormModel();
    return buildManometerEquipmentValue(manometro, crusher, micrometroPalpador);
  });
  protected readonly equipmentOptions = computed(() => {
    const optionsByCategory = this.#manometerEquipments.optionsByCategory();
    const pressureGauges = optionsByCategory[EquipmentTypeEnum.PRESSURE_GAUGE] ?? [];
    const crushers = optionsByCategory[EquipmentTypeEnum.CRUSHER] ?? [];
    const probes = optionsByCategory[EquipmentTypeEnum.PROBE] ?? [];
    const assignedOptions = zipEquipmentSelectionRows([pressureGauges, crushers, probes]).flatMap(
      ([pressureGauge, crusher, probe]) => {
        if (!pressureGauge || !probe) return [];
        const value = buildManometerEquipmentValue(pressureGauge.id, crusher?.id ?? null, probe.id);
        if (!value) return [];
        return [{ value, label: [pressureGauge.label, crusher?.label, probe.label].filter(Boolean).join(' / ') }];
      },
    );
    const configuredOptions = this.#store.manometerIntroduction().manometerPressures.flatMap((entry) => {
      if (
        entry.pressureGaugeId === null ||
        entry.pressureGaugeId === undefined ||
        entry.probeId === null ||
        entry.probeId === undefined
      ) {
        return [];
      }
      const pressureGaugeId = String(entry.pressureGaugeId);
      const crusherId = entry.crusherId === null || entry.crusherId === undefined ? null : String(entry.crusherId);
      const probeId = String(entry.probeId);
      const value = buildManometerEquipmentValue(pressureGaugeId, crusherId, probeId);
      if (!value) return [];
      const pressureGaugeLabel =
        pressureGauges.find((option) => option.id === pressureGaugeId)?.label ?? pressureGaugeId;
      const crusherLabel = crusherId ? (crushers.find((option) => option.id === crusherId)?.label ?? crusherId) : null;
      const probeLabel = probes.find((option) => option.id === probeId)?.label ?? probeId;
      return [{ value, label: [pressureGaugeLabel, crusherLabel, probeLabel].filter(Boolean).join(' / ') }];
    });

    return uniqueEquipmentSelectorOptions([...configuredOptions, ...assignedOptions]);
  });

  // ── Read-only outputs ──────────────────────────────────────────────────────
  protected readonly presionDisplay = computed(() => {
    const state = this.#store.manometerIntroduction();
    const converted = convertPressureValue(state.presion, state.presionUnit, this.pressureDisplayUnit());
    return converted !== null ? formatPreciseNumber(converted, this.#locale()) : '—';
  });
  protected readonly calibryStatus = computed(() => this.#store.manometerIntroduction().calibryCalculation?.status);
  protected readonly calibryStatusLabel = computed(() => {
    const status = this.#store.manometerIntroduction().calibryCalculation?.status;
    return status && status !== 'NO_DATA'
      ? `TRIAL_EXECUTION.WIDGETS.SEGUIMIENTO.CALIBRY_STATUS_${status}`
      : 'TRIAL_EXECUTION.WIDGETS.SEGUIMIENTO.NO_DATA';
  });
  protected readonly calibryStatusClass = computed(() => {
    switch (this.#store.manometerIntroduction().calibryCalculation?.status) {
      case 'UP_TO_DATE':
        return 'bg-client-success/10 text-client-success';
      case 'ERROR':
        return 'bg-client-error/10 text-client-error';
      case 'CALCULATING':
        return 'bg-client-primary/10 text-client-primary';
      case 'PENDING':
        return 'bg-client-warning/10 text-client-warning';
      default:
        return 'bg-slate-100 text-slate-600';
    }
  });
  protected readonly calibryError = computed(
    () =>
      this.calibryRequest()?.error ?? this.#store.manometerIntroduction().calibryCalculation?.error?.message ?? null,
  );

  // ── Estado del disparo ─────────────────────────────────────────────────────
  protected readonly estadoDisparo = computed(() =>
    mapSelectedShotStatus(
      this.#store.executionProgress(),
      this.selectorFormModel().serie,
      this.selectorFormModel().disparo,
      this.#store.activeSerieId(),
      this.#store.activeShotId(),
      this.#store.manometerIntroduction().estadoDisparo,
      this.#store.isExecutionStarted(),
    ),
  );

  protected readonly estadoLabel = computed(() => mapSelectedShotStatusLabel(this.estadoDisparo()));
  protected readonly estadoClass = computed(() => mapSelectedShotStatusClass(this.estadoDisparo()));

  // ── Form models ────────────────────────────────────────────────────────────
  protected readonly selectorFormModel = signal<SelectorFormModel>({
    serie: this.#store.manometerIntroduction().serie,
    disparo: this.#store.manometerIntroduction().disparo,
  });
  protected readonly selectorForm = form(this.selectorFormModel);
  protected readonly shotLock = injectShotFormLock(() => ({
    serie: this.selectorFormModel().serie,
    disparo: this.selectorFormModel().disparo,
  }));
  protected readonly isSelectedShotFired = computed(() => {
    const { serie, disparo } = this.selectorFormModel();
    if (!serie || !disparo) return false;
    return (
      this.#store
        .executionProgress()
        ?.series.find((progressSerie) => progressSerie.seriesId === serie)
        ?.shots.find((shot) => shot.shotId === disparo)?.status === 'FIRED'
    );
  });
  protected readonly readOnly = computed(() => {
    if (!this.isSelectedShotFired()) return true;
    if (this.shotLock.isCurrentShot()) {
      return !this.#store.executionCapabilities().canEditExecutedShots;
    }
    return this.shotLock.readOnly();
  });

  protected readonly dataFormModel = signal<DataFormModel>({
    manometro: this.#store.manometerIntroduction().manometro,
    curveId: this.#store.manometerIntroduction().curveId,
    crusher: this.#store.manometerIntroduction().crusher,
    micrometroPalpador: this.#store.manometerIntroduction().micrometroPalpador,
  });
  protected readonly dataForm = form(this.dataFormModel);

  // ── H1–H5 plain signals (InputFieldValue) ─────────────────────────────────
  protected readonly h1Field = signal<InputFieldValue>(
    numToField(this.#store.manometerIntroduction().h1, this.#store.manometerIntroduction().h1Unit),
  );
  protected readonly h2Field = signal<InputFieldValue>(
    numToField(this.#store.manometerIntroduction().h2, this.#store.manometerIntroduction().h2Unit),
  );
  protected readonly h3Field = signal<InputFieldValue>(
    numToField(this.#store.manometerIntroduction().h3, this.#store.manometerIntroduction().h3Unit),
  );
  protected readonly h4Field = signal<InputFieldValue>(
    numToField(this.#store.manometerIntroduction().h4, this.#store.manometerIntroduction().h4Unit),
  );
  protected readonly h5Field = signal<InputFieldValue>(
    numToField(this.#store.manometerIntroduction().h5, this.#store.manometerIntroduction().h5Unit),
  );
  protected readonly h1Numeric = computed<number | null>(() => parseNum(this.h1Field()));
  protected readonly h2Numeric = computed<number | null>(() => parseNum(this.h2Field()));
  protected readonly h3Numeric = computed<number | null>(() => parseNum(this.h3Field()));
  protected readonly h4Numeric = computed<number | null>(() => parseNum(this.h4Field()));
  protected readonly h5Numeric = computed<number | null>(() => parseNum(this.h5Field()));

  protected readonly observacionesField = signal<string | null>(this.#store.manometerIntroduction().observaciones);

  protected readonly alturaMediaDisplay = computed(() => {
    const state = this.#store.manometerIntroduction();
    const converted = convertDistanceValue(
      state.averageHeight,
      state.averageHeightUnit,
      this.averageHeightDisplayUnit(),
    );
    return converted !== null ? formatPreciseNumber(converted, this.#locale()) : '—';
  });

  // ── Snapshot for dirty tracking (selectores serie/disparo excluidos) ────────
  readonly #dirtyTracker = createDirtyTracker(() => ({
    manometro: this.dataFormModel().manometro,
    curveId: this.dataFormModel().curveId,
    crusher: this.dataFormModel().crusher,
    micrometroPalpador: this.dataFormModel().micrometroPalpador,
    h1: this.h1Field(),
    h2: this.h2Field(),
    h3: this.h3Field(),
    h4: this.h4Field(),
    h5: this.h5Field(),
    observaciones: this.observacionesField(),
  }));

  protected readonly isDirty = this.#dirtyTracker.isDirty;

  // ── FormWidget implementation ──────────────────────────────────────────────
  protected readonly touchRef = viewChild('touch', { read: FormTouchDirective });

  readonly formState: Signal<WidgetFormState> = computed(() => ({
    widgetId: this.widgetId(),
    dirty: this.isDirty(),
    touched: this.touchRef()?.touched() ?? false,
    valid: this.selectorForm().valid() && this.dataForm().valid(),
    hasChanges: this.isDirty(),
  }));

  constructor() {
    super();

    effect(() => {
      const manometerId = this.dataFormModel().manometro;
      untracked(() => {
        if (!manometerId) {
          this.curveOptions.set([]);
          return;
        }
        void this.#loadCurveOptions(manometerId);
      });
    });

    // Sincronizar y cargar el disparo activo cuando el store lo proporcione o cambie
    effect(() => {
      const fireTrialId = this.#store.fireTrialId();
      const selection = resolveInitialShotSelection({
        seriesOptions: this.serieOptions(),
        activeSerieId: this.#store.activeSerieId(),
        activeShotId: this.#store.activeShotId(),
        getShotOptions: (serieId) =>
          buildDisparoOptions({
            selectedSerie: serieId,
            executionProgress: this.#store.executionProgress(),
            planningSeries: this.#trialShots.series() ?? this.#store.planningSeries(),
          }),
      });
      const { serie: activeSerieId, disparo: activeShotId } = selection;

      if (!fireTrialId || !activeSerieId || !activeShotId) {
        return;
      }

      const selectionKey = `${activeSerieId}|${activeShotId}`;
      if (this.#lastLoadedActiveSelection() === selectionKey) {
        return;
      }

      untracked(() => {
        this.#lastLoadedActiveSelection.set(selectionKey);
        this.#setSelection(activeSerieId, activeShotId);
      });
    });
  }

  onSerieSelected(serie: string | null): void {
    this.#setSelection(serie, this.disparoOptions()[0]?.value ?? null);
  }

  onDisparoSelected(disparo: string | null): void {
    const current = this.selectorFormModel();
    this.#syncCurrentDraftToStore();
    this.selectorFormModel.set({
      ...current,
      disparo,
    });

    this.#syncSelectionToStore(current.serie, disparo);
    void this.#loadSelectedShotData();
  }

  onEquipmentSelected(value: string | null): void {
    const selection = splitManometerEquipmentValue(value);
    if (this.manometerEquipmentValue() === value) return;
    this.#syncCurrentDraftToStore();

    const entry = selection.manometro
      ? (this.#store
          .manometerIntroduction()
          .manometerPressures.find(
            (pressure) =>
              String(pressure.pressureGaugeId) === selection.manometro &&
              (pressure.crusherId === null || pressure.crusherId === undefined ? null : String(pressure.crusherId)) ===
                selection.crusher &&
              (pressure.probeId === null || pressure.probeId === undefined ? null : String(pressure.probeId)) ===
                selection.micrometroPalpador,
          ) ??
        this.#store
          .manometerIntroduction()
          .manometerPressures.find((pressure) => String(pressure.pressureGaugeId) === selection.manometro))
      : undefined;
    if (entry) {
      const currentRows = this.#store.manometerIntroduction().manometerPressures;
      this.#store.setManometerPressures(
        currentRows.map((row) => ({
          ...row,
          crusherId: parseEquipmentId(selection.crusher),
          probeId: parseEquipmentId(selection.micrometroPalpador),
        })),
      );
    }
    this.#applyDataToForm(entry, selection.manometro);
    this.dataFormModel.update((current) => ({
      ...current,
      crusher: selection.crusher,
      micrometroPalpador: selection.micrometroPalpador,
    }));
    this.#syncCurrentDraftToStore();
  }

  onCurveSelected(curveId: string | null): void {
    this.dataFormModel.update((current) => ({ ...current, curveId }));
    this.#syncCurrentDraftToStore();
  }

  onPressureDisplayUnitChanged(unit: PressureUnitEnum): void {
    this.pressureDisplayUnit.set(unit);
  }

  onAverageHeightDisplayUnitChanged(unit: DistanceUnitEnum): void {
    this.averageHeightDisplayUnit.set(unit);
  }

  onHeightInput(field: 'h1' | 'h2' | 'h3' | 'h4' | 'h5', event: Event): void {
    const value = event.target instanceof HTMLInputElement ? event.target.value : '';
    this.#updateHeightField(field, { value, unit: this.#getHeightField(field)?.unit ?? DistanceUnitEnum.UM });
  }

  onHeightUnitChanged(field: 'h1' | 'h2' | 'h3' | 'h4' | 'h5', unit: DistanceUnitEnum): void {
    this.#updateHeightField(field, { value: this.#getHeightField(field)?.value ?? '', unit });
  }

  onObservacionesInput(event: Event): void {
    const value = event.target instanceof HTMLTextAreaElement ? event.target.value : '';
    this.observacionesField.set(value || null);
    this.#syncCurrentDraftToStore();
  }

  setCurrentShot(): void {
    const serie = this.#store.activeSerieId() ?? this.selectorFormModel().serie;
    const disparo = this.#store.activeShotId() ?? this.selectorFormModel().disparo;

    this.#setSelection(serie, disparo);
  }

  #setSelection(serie: string | null, disparo: string | null): void {
    this.#syncCurrentDraftToStore();
    this.selectorFormModel.set({
      serie,
      disparo,
    });

    this.#syncSelectionToStore(serie, disparo);
    void this.#loadSelectedShotData();
  }

  resetForm(): void {
    const stored = this.#store.manometerIntroduction();
    this.selectorFormModel.set({ serie: stored.serie, disparo: stored.disparo });
    this.dataFormModel.set({
      manometro: stored.manometro,
      curveId: stored.curveId,
      crusher: stored.crusher,
      micrometroPalpador: stored.micrometroPalpador,
    });
    this.h1Field.set(numToField(stored.h1, stored.h1Unit));
    this.h2Field.set(numToField(stored.h2, stored.h2Unit));
    this.h3Field.set(numToField(stored.h3, stored.h3Unit));
    this.h4Field.set(numToField(stored.h4, stored.h4Unit));
    this.h5Field.set(numToField(stored.h5, stored.h5Unit));
    this.observacionesField.set(stored.observaciones);
    this.#syncSnapshot();
  }

  async saveForm(): Promise<void> {
    if (this.readOnly()) {
      return;
    }
    this.#syncCurrentDraftToStore();
    const { serie, disparo } = this.selectorFormModel();
    const fireTrialId = this.#store.fireTrialId();

    this.#store.updateManometerIntroduction({
      serie,
      disparo,
    });

    if (fireTrialId && serie && disparo) {
      const payload = buildShotManometerPressuresRequest(this.#store.manometerIntroduction().manometerPressures);

      try {
        const response = await this.#shotManometerPressuresService.updateShotManometerPressures(
          fireTrialId,
          serie,
          disparo,
          payload,
        );
        this.#applyRemoteShotData(response);
        this.#cacheCurrentShotDraft();
        this.#syncSnapshot();
        this.shotLock.lock();
      } catch (error) {
        console.error('Failed to save shot manometer pressures', error);
        throw error;
      }
    } else {
      this.#syncSnapshot();
      this.shotLock.lock();
    }
  }

  protected async recalculateCalibryCalculation(): Promise<void> {
    if (this.readOnly()) return;

    const fireTrialId = this.#store.fireTrialId();
    const { serie, disparo } = this.selectorFormModel();
    const selectionKey = this.#selectionKey();
    if (!this.canRecalculateCalibry() || !fireTrialId || !serie || !disparo || this.isDirty()) return;

    try {
      const calculation = await this.#store.recalculateCalibryCalculation(fireTrialId, 'CET_PRES_MAN');
      if (!calculation || this.#store.fireTrialId() !== fireTrialId) return;
      this.#store.updateManometerIntroduction({ calibryCalculation: calculation });
      if (calculation.status !== 'UP_TO_DATE' || this.#selectionKey() !== selectionKey) return;

      const response = await this.#shotManometerPressuresService.fetchShotManometerPressures(
        fireTrialId,
        serie,
        disparo,
      );
      if (this.#selectionKey() === selectionKey && !this.isDirty()) {
        this.#applyRemoteShotData(response);
        this.#syncSnapshot();
      }
    } catch (error) {
      console.error('Failed to recalculate manometer pressures with Calibry', error);
    }
  }

  async #loadSelectedShotData(): Promise<void> {
    const fireTrialId = this.#store.fireTrialId();
    const { serie, disparo } = this.selectorFormModel();
    const selectionKey = this.#selectionKey();
    const ticket = this.#selectionGuard.begin();

    if (!fireTrialId || !serie || !disparo) {
      return;
    }

    try {
      const response = await this.#shotManometerPressuresService.fetchShotManometerPressures(
        fireTrialId,
        serie,
        disparo,
      );
      if (!ticket.isFresh(selectionKey)) {
        return;
      }
      const cached = this.#store.manometerPressureDrafts()[this.#manometerDraftKey(serie, disparo)];
      this.#applyRemoteShotData({
        ...response,
        manometerPressuresData: this.#mergeCachedDraftWithRemoteData(cached, extractManometerPressuresData(response)),
      });
    } catch {
      if (!ticket.isFresh(selectionKey)) {
        return;
      }
      const cached = this.#store.manometerPressureDrafts()[this.#manometerDraftKey(serie, disparo)];
      this.#applyRemoteShotData({ manometerPressuresData: cached ?? null });
    }
  }

  #mergeCachedDraftWithRemoteData(
    cached: ShotManometerPressures[] | undefined,
    remote: ShotManometerPressures[],
  ): ShotManometerPressures[] {
    if (!cached?.length) return remote;

    const mergedRemote = remote.map((remoteEntry) => {
      const draft = cached.find((cachedEntry) => this.#sameManometerIdentity(cachedEntry, remoteEntry));
      if (!draft) return remoteEntry;

      const merged = { ...remoteEntry, ...draft };
      if (!this.#sameManometerInputs(draft, remoteEntry)) {
        return { ...merged, averageHeight: null, pressure: null };
      }

      return {
        ...merged,
        averageHeight: remoteEntry.averageHeight,
        averageHeightUnit: remoteEntry.averageHeightUnit,
        pressure: remoteEntry.pressure,
        pressureUnit: remoteEntry.pressureUnit,
      };
    });
    const draftOnly = cached.filter(
      (draft) => !remote.some((remoteEntry) => this.#sameManometerIdentity(draft, remoteEntry)),
    );

    return [...mergedRemote, ...draftOnly];
  }

  #sameManometerIdentity(first: ShotManometerPressures, second: ShotManometerPressures): boolean {
    if (first.pressureGaugeId !== null && first.pressureGaugeId !== undefined) {
      return first.pressureGaugeId === second.pressureGaugeId;
    }
    return (
      (second.pressureGaugeId === null || second.pressureGaugeId === undefined) &&
      (first.curveId ?? null) === (second.curveId ?? null) &&
      (first.crusherId ?? null) === (second.crusherId ?? null) &&
      (first.probeId ?? null) === (second.probeId ?? null)
    );
  }

  #sameManometerInputs(first: ShotManometerPressures, second: ShotManometerPressures): boolean {
    return (
      (first.pressureGaugeId ?? null) === (second.pressureGaugeId ?? null) &&
      (first.curveId ?? null) === (second.curveId ?? null) &&
      (first.crusherId ?? null) === (second.crusherId ?? null) &&
      (first.probeId ?? null) === (second.probeId ?? null) &&
      (first.h1 ?? null) === (second.h1 ?? null) &&
      (first.h1Unit ?? DistanceUnitEnum.UM) === (second.h1Unit ?? DistanceUnitEnum.UM) &&
      (first.h2 ?? null) === (second.h2 ?? null) &&
      (first.h2Unit ?? DistanceUnitEnum.UM) === (second.h2Unit ?? DistanceUnitEnum.UM) &&
      (first.h3 ?? null) === (second.h3 ?? null) &&
      (first.h3Unit ?? DistanceUnitEnum.UM) === (second.h3Unit ?? DistanceUnitEnum.UM) &&
      (first.h4 ?? null) === (second.h4 ?? null) &&
      (first.h4Unit ?? DistanceUnitEnum.UM) === (second.h4Unit ?? DistanceUnitEnum.UM) &&
      (first.h5 ?? null) === (second.h5 ?? null) &&
      (first.h5Unit ?? DistanceUnitEnum.UM) === (second.h5Unit ?? DistanceUnitEnum.UM) &&
      (first.observations ?? null) === (second.observations ?? null)
    );
  }

  #syncSelectionToStore(serie: string | null, disparo: string | null): void {
    this.#store.updateManometerIntroductionSelector({
      serie,
      disparo,
    });
  }

  #applyRemoteShotData(response: ShotManometerPressuresResponse): void {
    const data = extractManometerPressuresData(response);
    this.#store.setManometerPressures(data);
    this.#store.updateManometerIntroduction({ calibryCalculation: response.calibryCalculation ?? null });

    const selectedGauge = this.dataFormModel().manometro;
    const currentSelection = this.dataFormModel();
    const selectedData =
      data.find(
        (entry) =>
          String(entry.pressureGaugeId) === selectedGauge &&
          String(entry.crusherId) === currentSelection.crusher &&
          String(entry.probeId) === currentSelection.micrometroPalpador,
      ) ??
      data.find((entry) => String(entry.pressureGaugeId) === selectedGauge) ??
      data[0];
    const selectedManometer =
      selectedData?.pressureGaugeId === null || selectedData?.pressureGaugeId === undefined
        ? selectedGauge
        : String(selectedData.pressureGaugeId);
    this.#applyDataToForm(selectedData, selectedManometer);
    this.#syncSnapshot();
  }

  #applyDataToForm(data: ShotManometerPressures | undefined, manometro: string | null): void {
    const mapped = mapRemoteToManometerState({ manometerPressuresData: data ? [data] : [] }, manometro);
    this.#store.updateManometerIntroduction(mapped);
    this.dataFormModel.set({
      manometro,
      curveId: mapped.curveId,
      crusher: mapped.crusher,
      micrometroPalpador: mapped.micrometroPalpador,
    });
    this.h1Field.set(numToField(mapped.h1, mapped.h1Unit));
    this.h2Field.set(numToField(mapped.h2, mapped.h2Unit));
    this.h3Field.set(numToField(mapped.h3, mapped.h3Unit));
    this.h4Field.set(numToField(mapped.h4, mapped.h4Unit));
    this.h5Field.set(numToField(mapped.h5, mapped.h5Unit));
    this.observacionesField.set(mapped.observaciones);
  }

  #syncCurrentDraftToStore(manometro = this.dataFormModel().manometro): void {
    const { curveId, crusher, micrometroPalpador } = this.dataFormModel();
    const entry = buildShotManometerPressureData({
      manometro,
      curveId,
      crusher,
      micrometroPalpador,
      h1Field: this.h1Field(),
      h2Field: this.h2Field(),
      h3Field: this.h3Field(),
      h4Field: this.h4Field(),
      h5Field: this.h5Field(),
      observaciones: this.observacionesField(),
    });
    const hasProgressiveData = Boolean(
      manometro ||
      curveId ||
      crusher ||
      micrometroPalpador ||
      this.observacionesField() ||
      [this.h1Field(), this.h2Field(), this.h3Field(), this.h4Field(), this.h5Field()].some(
        (field) => parseNum(field) !== null,
      ),
    );
    if (hasProgressiveData) this.#store.upsertManometerPressure(entry);
    this.#store.updateManometerIntroduction(mapRemoteToManometerState({ manometerPressuresData: [entry] }, manometro));
    this.#cacheCurrentShotDraft();
  }

  #cacheCurrentShotDraft(): void {
    const { serie, disparo } = this.selectorFormModel();
    if (!serie || !disparo) return;
    this.#store.cacheManometerPressureDraft(
      this.#manometerDraftKey(serie, disparo),
      this.#store.manometerIntroduction().manometerPressures,
    );
  }

  #manometerDraftKey(serie: string, disparo: string): string {
    return JSON.stringify([serie, disparo]);
  }

  async #loadCurveOptions(manometerId: string | null): Promise<void> {
    this.curveOptions.set([]);
    if (!manometerId) return;
    const itemId = Number(manometerId);
    if (!Number.isInteger(itemId) || itemId <= 0) return;

    try {
      const sensors = await this.#equipmentSensorsService.loadSensors(itemId);
      if (this.dataFormModel().manometro !== manometerId) return;
      const options = sensors.map((sensor) => ({ id: String(sensor.id), name: sensor.name }));
      this.curveOptions.set(options);
    } catch {
      if (this.dataFormModel().manometro === manometerId) this.curveOptions.set([]);
    }
  }

  #getHeightField(field: 'h1' | 'h2' | 'h3' | 'h4' | 'h5'): InputFieldValue {
    switch (field) {
      case 'h1':
        return this.h1Field();
      case 'h2':
        return this.h2Field();
      case 'h3':
        return this.h3Field();
      case 'h4':
        return this.h4Field();
      case 'h5':
        return this.h5Field();
    }
  }

  #updateHeightField(field: 'h1' | 'h2' | 'h3' | 'h4' | 'h5', value: InputFieldValue): void {
    switch (field) {
      case 'h1':
        this.h1Field.set(value);
        break;
      case 'h2':
        this.h2Field.set(value);
        break;
      case 'h3':
        this.h3Field.set(value);
        break;
      case 'h4':
        this.h4Field.set(value);
        break;
      case 'h5':
        this.h5Field.set(value);
        break;
    }
    this.#syncCurrentDraftToStore();
  }

  #syncSnapshot(): void {
    this.#dirtyTracker.syncSnapshot();
  }
}
