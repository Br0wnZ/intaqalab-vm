import type { Signal } from '@angular/core';
import {
  Component,
  ViewEncapsulation,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { FormField, disabled, form } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { injectTrialShots } from '@intaqalab/data-access-planning';
import { ErrorState, InputSelect, InputSelectInput, IntaIconComponent, Skeleton, ValueTooltip } from '@intaqalab/ui';
import { LocaleDecimalInputDirective, RangePipe } from '@intaqalab/utils';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import type { JltMaoState } from '../../../+state/execution.store';
import { ExecutionStore } from '../../../+state/execution.store';
import { ShotJltMaoService } from '../../../data-access';
import { jltMaoAngleUnit, omitReadOnlyJltMaoFields } from '../../../data-access/execution/shot/shot-jlt-mao.mapper';
import { ReadonlyContentDirective } from '../../directives/readonly-content.directive';
import type { WidgetFormState } from '../../models/execution-grid.models';
import type { ShotJltMaoResponse } from '../../models/shot-jlt-mao.models';
import {
  JltMaoAngleUnitEnum as AngleUnitEnum,
  JLT_MAO_ANGLE_UNIT_LABELS as MEASURE_UNIT_LABELS,
} from '../../models/shot-jlt-mao.models';
import { WidgetStateService } from '../../services/widget-state.service';
import { BaseFormWidgetComponent } from '../base-widget.component';
import { createSelectionGuard, shotSelectionKey } from '../utils/selection-guard';
import {
  buildDisparoOptions,
  mapPlanningSeriesToOptions,
  mapSelectedShotStatus,
  mapSelectedShotStatusClass,
  mapSelectedShotStatusLabel,
  resolveInitialShotSelection,
} from '../utils/selection-options';
import { ShotEditButton } from '../utils/shot-edit-button';
import { injectShotFormLock } from '../utils/shot-form-lock';
import type { JltMaoMassConfigDialogResult } from './jlt-mao-mass-config-dialog';
import { JltMaoMassConfigDialog } from './jlt-mao-mass-config-dialog';
import type { JltMaoMassConfigFields } from './jlt-mao-mass-config.mapper';
import { mapJltMaoMassConfigToRequest } from './jlt-mao-mass-config.mapper';

type InputFieldValue = { value: number | string | null; unit: string } | null;

interface JltMaoSelectForm {
  serie: string | null;
  disparo: string | null;
  piqueta: string | null;
}

@Component({
  selector: 'inta-jlt-mao',
  imports: [
    FormField,
    ReadonlyContentDirective,
    ShotEditButton,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    TranslatePipe,
    Skeleton,
    ErrorState,
    RangePipe,
    InputSelect,
    InputSelectInput,
    IntaIconComponent,
    LocaleDecimalInputDirective,
    ValueTooltip,
  ],
  template: `
    @if (isLoading()) {
      <div
        aria-busy="true"
        class="h-full rounded-2xl border border-purple-200 bg-white p-2 flex flex-col gap-1.5 overflow-auto"
      >
        <div class="flex items-center gap-2 shrink-0 flex-wrap">
          <div class="flex items-center gap-1.5 shrink-0">
            <ui-skeleton variant="circle" width="20px" height="20px" animation="wave" />
            <ui-skeleton variant="text" width="132px" height="1rem" animation="wave" />
          </div>
          <ui-skeleton variant="rectangle" width="160px" height="40px" animation="wave" />
          <ui-skeleton variant="rectangle" width="120px" height="40px" animation="wave" />
          <ui-skeleton variant="button" width="128px" animation="wave" />
          <div class="flex-1"></div>
          <ui-skeleton variant="text" width="72px" height="1rem" animation="wave" />
          <ui-skeleton variant="text" width="144px" height="1rem" animation="wave" />
          <ui-skeleton variant="button" width="152px" animation="wave" />
          <ui-skeleton variant="rectangle" width="64px" height="40px" animation="wave" />
          <ui-skeleton variant="rectangle" width="160px" height="40px" animation="wave" />
          <ui-skeleton variant="button" width="28px" animation="wave" />
          <ui-skeleton variant="rectangle" width="72px" height="24px" animation="wave" />
        </div>

        <div class=""></div>

        <div class="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-x-3 gap-y-8 min-h-0 content-start mt-4">
          @for (i of 10 | range; track i) {
            <ui-skeleton variant="rectangle" width="100%" height="40px" animation="wave" />
          }
        </div>
      </div>
    } @else if (hasLoadError()) {
      <div
        class="h-full rounded-2xl border border-purple-200 bg-white p-4 flex flex-col items-center justify-center overflow-auto"
      >
        <ui-error-state
          [title]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.LOAD_ERROR_TITLE' | translate"
          [message]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.LOAD_ERROR_DETAIL' | translate"
        >
          <button mat-stroked-button type="button" (click)="retrySelectedShotLoad()">
            {{ 'TRIAL_EXECUTION.WIDGETS.SEGUIMIENTO.RELOAD' | translate }}
          </button>
        </ui-error-state>
      </div>
    } @else {
      <div class="h-full rounded-2xl border border-purple-200 bg-white p-2 flex flex-col gap-1.5 overflow-auto">
        <!-- Header -->
        <div class="flex items-center gap-2 shrink-0 flex-wrap">
          <!-- Icon + Title -->
          <div class="flex items-center gap-1.5 shrink-0">
            <div class="flex items-center justify-center shrink-0">
              <ui-inta-icon name="edit_line" color="var(--inta-button)" />
            </div>
            <h3 class="text-sm font-semibold text-gray-700 leading-tight truncat">
              {{ 'TRIAL_EXECUTION.WIDGETS.JLT_MAO.TITLE' | translate }}
            </h3>
          </div>

          <!-- Serie -->
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-40">
            <mat-select
              [placeholder]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.SERIE_PLACEHOLDER' | translate"
              [formField]="selectForm.serie"
              (selectionChange)="onSerieSelected($event.value)"
            >
              @for (opt of serieOptions(); track opt.value) {
                <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          <!-- Disparo -->
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-30">
            <mat-select
              [placeholder]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.DISPARO_PLACEHOLDER' | translate"
              [formField]="selectForm.disparo"
              (selectionChange)="onDisparoSelected($event.value)"
            >
              @for (opt of disparoOptions(); track opt.value) {
                <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          <!-- Disparo actual -->
          <button mat-flat-button color="primary" type="button" (click)="setCurrentShot()">
            {{ 'TRIAL_EXECUTION.WIDGETS.JLT_MAO.CURRENT_SHOT_BTN' | translate }}
          </button>

          <div class="flex-1"></div>

          @if (calibryStatusLabel(); as label) {
            <span role="status" class="text-xs text-slate-600">{{ label | translate }}</span>
          }
          @if (calibryErrorMessage(); as message) {
            <span role="alert" class="text-xs text-client-error">
              {{ 'TRIAL_EXECUTION.WIDGETS.SEGUIMIENTO.CALIBRY_STATUS_ERROR' | translate }}: {{ message }}
            </span>
          }

          <!-- Aplicar configuración masiva -->
          <button
            mat-flat-button
            color="primary"
            type="button"
            [disabled]="isOpeningMassConfig() || isTrialReadOnly()"
            (click)="openMassConfig()"
          >
            {{ 'TRIAL_EXECUTION.WIDGETS.JLT_MAO.MASS_CONFIG_BTN' | translate }}
          </button>

          <!-- TTN (Tabla de tiro numérica) -->
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-16">
            <input
              matInput
              [placeholder]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.TTN_PLACEHOLDER' | translate"
              [value]="ttnField() ?? ''"
              [disabled]="shotLock.readOnly()"
              (input)="onTtnInput($event)"
            />
          </mat-form-field>

          <!-- OLT: planificada, manual o calculada desde piqueta -->
          <ui-input-select
            uiValueTooltip
            uiValueTooltipPosition="above"
            label="OLT"
            floatLabel="always"
            class="w-40 shrink-0"
            [opciones]="angleOptions"
            [placeholder]="oltPlaceholder()"
            [value]="oltDisplayField()"
            [readOnly]="oltReadOnly() || shotLock.readOnly()"
            [unitDisabled]="false"
            [variant]="oltReadOnly() || shotLock.readOnly() ? 'computed' : 'default'"
            [uiValueTooltipValue]="oltDisplayField()?.value"
            (valueChange)="onOltChanged($event)"
          >
            <input inputSelectInput libLocalDecimal [decimals]="2" />
          </ui-input-select>

          <inta-shot-edit-button [lock]="shotLock" />

          <!-- Estado del disparo -->
          <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 self-start" [class]="estadoClass()">
            {{ estadoLabel() }}
          </span>
        </div>

        <!-- Divider -->
        <div class=""></div>

        <!-- Fields: 5 columns × 2 rows -->
        <div
          class="flex-1 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-x-3 gap-y-8 min-h-0 content-start mt-4"
          [intaReadonlyContent]="shotLock.readOnly()"
        >
          <!-- ── Row 1 ─────────────────────────────────────────────────────── -->

          <!-- Piqueta (selector) -->
          <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full">
            <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.JLT_MAO.PIQUETA_LABEL' | translate }}</mat-label>
            <mat-select
              [placeholder]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.PIQUETA_PLACEHOLDER' | translate"
              [formField]="selectForm.piqueta"
              (selectionChange)="onPiquetaSelected($event.value)"
            >
              <mat-option [value]="null">—</mat-option>
              @for (opt of piquetaOptions(); track opt.value) {
                <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          <!-- Velocidad inicial teórica -->
          <ui-input-select
            floatLabel="always"
            [label]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.VELOCIDAD_INICIAL_LABEL' | translate"
            [opciones]="fieldUnitOptions(velocidadInicialField(), 'm/s')"
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.VELOCIDAD_INICIAL_PLACEHOLDER' | translate"
            [value]="velocidadInicialField()"
            (valueChange)="velocidadInicialField.set($event)"
          >
            <input inputSelectInput libLocalDecimal [decimals]="2" />
          </ui-input-select>

          <!-- Distancia prevista pique -->
          <ui-input-select
            floatLabel="always"
            [label]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.DISTANCIA_PIQUE_LABEL' | translate"
            [opciones]="fieldUnitOptions(distanciaPiqueField(), 'm')"
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.DISTANCIA_PIQUE_PLACEHOLDER' | translate"
            [value]="distanciaPiqueDisplayField()"
            [readOnly]="distanciaPiqueReadOnly()"
            [variant]="distanciaPiqueReadOnly() ? 'computed' : 'default'"
            (valueChange)="distanciaPiqueField.set($event)"
          >
            <input inputSelectInput libLocalDecimal [decimals]="2" />
          </ui-input-select>

          <!-- Deriva tabular -->
          <ui-input-select
            floatLabel="always"
            [label]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.DERIVA_TABULAR_LABEL' | translate"
            [opciones]="angleOptions"
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.DERIVA_TABULAR_PLACEHOLDER' | translate"
            [value]="derivaTabularField()"
            (valueChange)="derivaTabularField.set($event)"
          >
            <input inputSelectInput libLocalDecimal [decimals]="2" />
          </ui-input-select>

          <!-- Tiempo vuelo teórico -->
          <ui-input-select
            floatLabel="always"
            [label]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.TIEMPO_VUELO_LABEL' | translate"
            [opciones]="fieldUnitOptions(tiempoVueloField(), 's')"
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.TIEMPO_VUELO_PLACEHOLDER' | translate"
            [value]="tiempoVueloField()"
            (valueChange)="tiempoVueloField.set($event)"
          >
            <input inputSelectInput libLocalDecimal [decimals]="2" />
          </ui-input-select>

          <!-- ── Row 2 ─────────────────────────────────────────────────────── -->

          <!-- Diferencia angular -->
          <ui-input-select
            floatLabel="always"
            [label]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.DIFERENCIA_ANGULAR_LABEL' | translate"
            [opciones]="angleOptions"
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.DIFERENCIA_ANGULAR_PLACEHOLDER' | translate"
            [value]="angularDifferenceDisplayField()"
            [readOnly]="angularDifferenceReadOnly()"
            [variant]="angularDifferenceReadOnly() ? 'computed' : 'default'"
            (valueChange)="onAngularDifferenceChanged($event)"
          >
            <input inputSelectInput libLocalDecimal [decimals]="2" />
          </ui-input-select>

          <!-- Ángulo de tiro -->
          <ui-input-select
            floatLabel="always"
            [label]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.ANGULO_TIRO_LABEL' | translate"
            [opciones]="angleOptions"
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.ANGULO_TIRO_PLACEHOLDER' | translate"
            [value]="anguloTiroDisplayField()"
            [readOnly]="anguloTiroReadOnly()"
            [variant]="anguloTiroReadOnly() ? 'computed' : 'default'"
            (valueChange)="onAnguloTiroChanged($event)"
          >
            <input inputSelectInput libLocalDecimal [decimals]="2" />
          </ui-input-select>

          <!-- Graduación espoleta -->
          <ui-input-select
            floatLabel="always"
            [label]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.GRADUACION_ESPOLETA_LABEL' | translate"
            [opciones]="fieldUnitOptions(graduacionEspoletaField(), 's')"
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.GRADUACION_ESPOLETA_PLACEHOLDER' | translate"
            [value]="graduacionEspoletaDisplayField()"
            [readOnly]="graduacionEspoletaReadOnly()"
            [variant]="graduacionEspoletaReadOnly() ? 'computed' : 'default'"
            (valueChange)="onGraduacionEspoletaChanged($event)"
          >
            <input inputSelectInput libLocalDecimal [decimals]="2" />
          </ui-input-select>

          <!-- Altura de funcionamiento -->
          <ui-input-select
            floatLabel="always"
            [label]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.ALTURA_FUNCIONAMIENTO_LABEL' | translate"
            [opciones]="fieldUnitOptions(alturaFuncionamientoField(), 'm')"
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.ALTURA_FUNCIONAMIENTO_PLACEHOLDER' | translate"
            [value]="alturaFuncionamientoDisplayField()"
            [readOnly]="alturaFuncionamientoReadOnly()"
            [variant]="alturaFuncionamientoReadOnly() ? 'computed' : 'default'"
            (valueChange)="alturaFuncionamientoField.set($event)"
          >
            <input inputSelectInput libLocalDecimal [decimals]="2" />
          </ui-input-select>

          <!-- Distancia de funcionamiento -->
          <ui-input-select
            floatLabel="always"
            [label]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.DISTANCIA_FUNCIONAMIENTO_LABEL' | translate"
            [opciones]="fieldUnitOptions(distanciaFuncionamientoField(), 'm')"
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.JLT_MAO.DISTANCIA_FUNCIONAMIENTO_PLACEHOLDER' | translate"
            [value]="distanciaFuncionamientoField()"
            (valueChange)="distanciaFuncionamientoField.set($event)"
          >
            <input inputSelectInput libLocalDecimal [decimals]="2" />
          </ui-input-select>
        </div>
      </div>
    }
  `,
  encapsulation: ViewEncapsulation.None,
})
export class JltMao extends BaseFormWidgetComponent {
  readonly widgetId = input.required<string>();
  override readonly widgetStateService = inject(WidgetStateService);
  readonly #store = inject(ExecutionStore, { skipSelf: true });
  readonly #canEditSetup = computed(() => this.#store.executionCapabilities().canEditSetup);
  protected readonly isTrialReadOnly = computed(() => this.#store.isTrialReadOnly());
  readonly #shotJltMaoService = inject(ShotJltMaoService);
  // PlanningFuseService is no longer queried: W15 GET supplies fuseGraduation and its read-only flag.
  readonly #dialog = inject(MatDialog);
  protected readonly isOpeningMassConfig = signal(false);
  protected readonly isLoading = signal(false);
  protected readonly hasLoadError = signal(false);
  readonly #trialShots = injectTrialShots();
  protected readonly calibryRequest = computed(() => {
    const request = this.#store.calibryRequests().CET_MAO;
    return request.fireTrialId === this.#store.fireTrialId() ? request : null;
  });
  protected readonly calibryErrorMessage = computed(
    () => this.calibryRequest()?.error || this.#store.jltMao().remote?.calibryCalculation?.error?.message || '',
  );
  protected readonly calibryStatusLabel = computed(() => {
    const status = this.#store.jltMao().remote?.calibryCalculation?.status;
    if (!status) return null;
    return status === 'NO_DATA'
      ? 'TRIAL_EXECUTION.WIDGETS.SEGUIMIENTO.NO_DATA'
      : `TRIAL_EXECUTION.WIDGETS.SEGUIMIENTO.CALIBRY_STATUS_${status}`;
  });
  readonly #selectionKey = computed(() => shotSelectionKey(this.formModel().serie, this.formModel().disparo));
  readonly #selectionGuard = createSelectionGuard(() => this.#selectionKey());
  readonly #lastLoadedActiveSelection = signal<string | null>(null);
  #lastExecutionStateVersion: { fireTrialId: string; updatedAt: string } | null = null;
  #calibryRefreshRequestId = 0;

  // ── Unit options ──────────────────────────────────────────────────────────
  protected readonly angleOptions = [AngleUnitEnum.DEGREES, AngleUnitEnum.MILS, AngleUnitEnum.RAD].map((unit) => ({
    value: unit,
    label: MEASURE_UNIT_LABELS[unit],
  }));
  protected fieldUnitOptions(field: InputFieldValue, fallback: string) {
    const unit = field?.unit ?? fallback;
    const labels: Readonly<Record<string, string>> = MEASURE_UNIT_LABELS;
    return [{ value: unit, label: labels[unit] ?? unit }];
  }

  // ── Options from store ────────────────────────────────────────────────────
  protected readonly piquetaOptions = computed(() => {
    const resource = this.#shotJltMaoService.picketsResource;
    return resource.hasValue()
      ? resource.value().items.map((item) => ({
          value: String(item.id),
          label: item.serialNumber || [item.denominationName, item.tag].filter(Boolean).join(' / '),
        }))
      : this.#store.jltMao().piquetaOptions;
  });
  protected readonly serieOptions = computed(() =>
    mapPlanningSeriesToOptions(this.#trialShots.series() ?? this.#store.planningSeries()),
  );
  protected readonly disparoOptions = computed(() =>
    buildDisparoOptions({
      selectedSerie: this.formModel().serie,
      executionProgress: this.#store.executionProgress(),
      planningSeries: this.#trialShots.series() ?? this.#store.planningSeries(),
    }),
  );

  /* Legacy Planning projections and local MAO calculations retained for reference.
     W15 GET now resolves Planning values, read-only flags and Calibry results.
  protected readonly plannedOltValue = computed(() => {
    const conditions = this.#store.planningConditions();
    const { serie, disparo } = this.formModel();
    if (!serie || !disparo) return null;
    const shot = conditions?.series
      .find((item) => item.seriesId === serie)
      ?.shots.find((item) => item.shotId === disparo);
    return shot?.orientation ?? null;
  });

  protected readonly plannedRange = computed(() => {
    const conditions = this.#store.planningConditions();
    const { serie, disparo } = this.formModel();
    return (
      conditions?.series.find((item) => item.seriesId === serie)?.shots.find((item) => item.shotId === disparo)
        ?.range ?? null
    );
  });

  protected readonly plannedFunctioningHeight = computed(() => {
    const conditions = this.#store.planningConditions();
    const { serie, disparo } = this.formModel();
    return (
      conditions?.series.find((item) => item.seriesId === serie)?.shots.find((item) => item.shotId === disparo)
        ?.functioningHeight ?? null
    );
  });

  protected readonly plannedOlt = computed(() => {
    const conditions = this.#store.planningConditions();
    const { serie, disparo } = this.formModel();
    if (!serie || !disparo) return this.#store.jltMaoPlannedOlt();
    const shot = conditions?.series
      .find((item) => item.seriesId === serie)
      ?.shots.find((item) => item.shotId === disparo);
    if (!shot || shot.orientation === undefined || shot.orientation === null) {
      return this.#store.jltMaoPlannedOlt();
    }

    const unit = shot.orientationUnit ?? conditions?.units?.orientation ?? AngleUnitEnum.MILS;
    return this.#angleToMils(shot.orientation, unit);
  });

  protected readonly plannedOltUnit = computed(() => {
    const conditions = this.#store.planningConditions();
    const { serie, disparo } = this.formModel();
    const shot = conditions?.series
      .find((item) => item.seriesId === serie)
      ?.shots.find((item) => item.shotId === disparo);
    return shot?.orientationUnit ?? conditions?.units?.orientation ?? AngleUnitEnum.MILS;
  });

  protected readonly oltDisplayUnit = linkedSignal({
    source: () => ({ selection: this.#selectionKey(), unit: this.plannedOltUnit() }),
    computation: ({ unit }) => unit,
  });

  protected readonly plannedShootingAngle = computed(() => {
    const conditions = this.#store.planningConditions();
    const { serie, disparo } = this.formModel();
    if (!serie || !disparo) return null;
    const shot = conditions?.series
      .find((item) => item.seriesId === serie)
      ?.shots.find((item) => item.shotId === disparo);
    if (!shot) return null;

    const rawAngle = shot.angle ?? shot.shootingAngle;
    if (rawAngle === undefined || rawAngle === null) return null;

    const unit =
      shot.angleUnit ??
      shot.shootingAngleUnit ??
      conditions?.units?.angle ??
      conditions?.units?.shootingAngle ??
      conditions?.units?.orientation ??
      AngleUnitEnum.MILS;
    return unit === AngleUnitEnum.DEGREES ? rawAngle * (6400 / 360) : rawAngle;
  });

  protected readonly plannedFuseGraduation = signal<number | null>(null);
  protected readonly remoteFuseGraduation = signal<number | null>(null);
  protected readonly conditionsFuseGraduation = computed(() => {
    const conditions = this.#store.planningConditions();
    const { serie, disparo } = this.formModel();
    return (
      conditions?.series.find((item) => item.seriesId === serie)?.shots.find((item) => item.shotId === disparo)
        ?.fuseGraduation ?? null
    );
  });

  protected readonly hasManualOlt = computed(() => this.#parseNum(this.oltField()) !== null);
  protected readonly distanciaPiqueReadOnly = computed(() => !this.#canEditSetup() || this.plannedRange() !== null);
  protected readonly alturaFuncionamientoReadOnly = computed(
    () => !this.#canEditSetup() || this.plannedFunctioningHeight() !== null,
  );
  protected readonly oltReadOnly = computed(
    () => !this.#canEditSetup() || this.plannedOlt() !== null || this.formModel().piqueta !== null,
  );
  protected readonly piquetaDisabled = computed(
    () => !this.#canEditSetup() || this.plannedOlt() !== null || this.hasManualOlt(),
  );
  protected readonly angularDifferenceReadOnly = computed(
    () => !this.#canEditSetup() || this.plannedOlt() !== null || this.hasManualOlt(),
  );
  protected readonly anguloTiroReadOnly = computed(() => !this.#canEditSetup() || this.plannedShootingAngle() !== null);
  protected readonly graduacionEspoletaReadOnly = computed(
    () =>
      !this.#canEditSetup() ||
      this.plannedFuseGraduation() !== null ||
      this.conditionsFuseGraduation() !== null ||
      this.remoteFuseGraduation() !== null,
  );

  protected readonly calculatedOlt = computed(() => {
    const piqueta = this.piquetaOptions().find((item) => item.value === this.formModel().piqueta);
    const maoTopography = this.#store.maoTopography();
    const angularDifference = this.#parseNum(this.diferenciaAngularField());
    if (!piqueta || maoTopography.xPieza === null || maoTopography.yPieza === null || angularDifference === null) {
      return null;
    }
    const bearing = Math.atan2(piqueta.y - maoTopography.yPieza, piqueta.x - maoTopography.xPieza);
    return angularDifference + bearing * (3200 / Math.PI);
  });
  protected readonly effectiveOlt = computed(
    () => this.plannedOlt() ?? (this.formModel().piqueta ? this.calculatedOlt() : this.#parseNum(this.oltField())),
  );
  protected readonly effectiveShootingAngle = computed(
    () => this.plannedShootingAngle() ?? this.#parseNum(this.anguloTiroField()),
  );
  protected readonly effectiveFuseGraduation = computed(
    () =>
      this.plannedFuseGraduation() ??
      this.conditionsFuseGraduation() ??
      this.remoteFuseGraduation() ??
      this.#parseNum(this.graduacionEspoletaField()),
  );
  protected readonly distanciaPiqueDisplayField = computed<InputFieldValue>(() =>
    this.#numToField(this.plannedRange() ?? this.#parseNum(this.distanciaPiqueField()), 'm'),
  );
  protected readonly alturaFuncionamientoDisplayField = computed<InputFieldValue>(() =>
    this.#numToField(this.plannedFunctioningHeight() ?? this.#parseNum(this.alturaFuncionamientoField()), 'm'),
  );
  protected readonly calculatedAngularDifference = computed(() => {
    const olt = this.plannedOlt() ?? (this.hasManualOlt() ? this.#parseNum(this.oltField()) : null);
    const referenceOlt = this.plannedOlt();
    return olt !== null && referenceOlt !== null ? olt - referenceOlt : null;
  });
  protected readonly oltDisplayField = computed<InputFieldValue>(() => {
    const value = this.effectiveOlt();
    const unit = this.oltDisplayUnit();
    const plannedValue = this.plannedOltValue();
    const displayValue =
      plannedValue !== null && unit === this.plannedOltUnit()
        ? plannedValue
        : value === null
          ? null
          : this.#milsToAngle(value, unit);
    return this.#numToField(displayValue, unit);
  });
  protected readonly anguloTiroDisplayField = computed<InputFieldValue>(() =>
    this.#numToField(this.effectiveShootingAngle(), 'oo'),
  );
  protected readonly graduacionEspoletaDisplayField = computed<InputFieldValue>(() =>
    this.#numToField(this.effectiveFuseGraduation(), 's'),
  );
  protected readonly angularDifferenceDisplayField = computed<InputFieldValue>(() =>
    this.angularDifferenceReadOnly()
      ? this.#numToField(this.calculatedAngularDifference(), 'oo')
      : this.diferenciaAngularField(),
  );
  */

  protected readonly remoteData = computed(() => this.#store.jltMao().remote?.jltMaoData);
  protected readonly distanciaPiqueReadOnly = computed(() => !this.#canEditSetup());
  protected readonly alturaFuncionamientoReadOnly = computed(() => !this.#canEditSetup());
  protected readonly oltReadOnly = computed(
    () =>
      !this.#canEditSetup() ||
      Boolean(this.remoteData()?.lineOfFireOrientationReadOnly) ||
      this.formModel().piqueta !== null,
  );
  protected readonly piquetaDisabled = computed(
    () =>
      !this.#canEditSetup() ||
      Boolean(this.remoteData()?.lineOfFireOrientationReadOnly) ||
      this.#parseNum(this.oltField()) !== null,
  );
  protected readonly angularDifferenceReadOnly = computed(
    () =>
      !this.#canEditSetup() ||
      Boolean(this.remoteData()?.lineOfFireOrientationReadOnly) ||
      this.#parseNum(this.oltField()) !== null,
  );
  protected readonly anguloTiroReadOnly = computed(
    () => !this.#canEditSetup() || Boolean(this.remoteData()?.shootingAngleReadOnly),
  );
  protected readonly graduacionEspoletaReadOnly = computed(
    () => !this.#canEditSetup() || Boolean(this.remoteData()?.fuseGraduationReadOnly),
  );
  protected readonly oltDisplayUnit = linkedSignal(
    () => this.remoteData()?.lineOfFireOrientationUnit ?? AngleUnitEnum.MILS,
  );
  protected readonly oltDisplayField = computed<InputFieldValue>(() => {
    const field = this.oltField();
    const calculated = this.#store.jltMao().remote?.calibryResult?.actualLineOfFireOrientation;
    const value = this.#parseNum(field) ?? calculated ?? null;
    const sourceUnit = field?.unit ?? AngleUnitEnum.MILS;
    const unit = this.oltDisplayUnit();
    return this.#numToField(
      value === null || sourceUnit === unit
        ? value
        : this.#milsToAngle(this.#angleToMils(value, jltMaoAngleUnit(sourceUnit)), unit),
      unit,
    );
  });
  protected readonly oltPlaceholder = computed(() =>
    this.oltDisplayField() === null && !this.oltReadOnly() && !this.shotLock.readOnly() ? 'OLT' : '0,000',
  );
  protected readonly distanciaPiqueDisplayField = computed(() => this.distanciaPiqueField());
  protected readonly alturaFuncionamientoDisplayField = computed(() => this.alturaFuncionamientoField());
  protected readonly anguloTiroDisplayField = computed(() => this.anguloTiroField());
  protected readonly graduacionEspoletaDisplayField = computed(() => this.graduacionEspoletaField());
  protected readonly angularDifferenceDisplayField = computed<InputFieldValue>(() =>
    this.remoteData()?.lineOfFireOrientationReadOnly
      ? this.#numToField(
          this.#store.jltMao().remote?.calibryResult?.calculatedAngularDifference ?? null,
          AngleUnitEnum.MILS,
        )
      : this.diferenciaAngularField(),
  );

  // ── Estado del disparo ────────────────────────────────────────────────────
  protected readonly estadoDisparo = computed(() =>
    mapSelectedShotStatus(
      this.#store.executionProgress(),
      this.formModel().serie,
      this.formModel().disparo,
      this.#store.activeSerieId(),
      this.#store.activeShotId(),
      this.#store.jltMao().estadoDisparo,
      this.#store.isExecutionStarted(),
    ),
  );

  protected readonly estadoLabel = computed(() => mapSelectedShotStatusLabel(this.estadoDisparo()));
  protected readonly estadoClass = computed(() => mapSelectedShotStatusClass(this.estadoDisparo()));

  // ── Numeric field signals (ui-input-select) ───────────────────────────────
  protected readonly velocidadInicialField = signal<InputFieldValue>(
    this.#numToField(this.#store.jltMao().velocidadInicialTeorica, 'm/s'),
  );
  protected readonly distanciaPiqueField = signal<InputFieldValue>(
    this.#numToField(this.#store.jltMao().distanciaPrevistaPique, 'm'),
  );
  protected readonly derivaTabularField = signal<InputFieldValue>(
    this.#numToField(this.#store.jltMao().derivaTabular, AngleUnitEnum.MILS),
  );
  protected readonly tiempoVueloField = signal<InputFieldValue>(
    this.#numToField(this.#store.jltMao().tiempoVueloTeorico, 's'),
  );
  protected readonly diferenciaAngularField = signal<InputFieldValue>(
    this.#numToField(this.#store.jltMao().diferenciaAngular, AngleUnitEnum.MILS),
  );
  protected readonly anguloTiroField = signal<InputFieldValue>(
    this.#numToField(this.#store.jltMao().anguloTiro, AngleUnitEnum.MILS),
  );
  protected readonly graduacionEspoletaField = signal<InputFieldValue>(
    this.#numToField(this.#store.jltMao().graduacionEspoleta, 's'),
  );
  protected readonly alturaFuncionamientoField = signal<InputFieldValue>(
    this.#numToField(this.#store.jltMao().alturaFuncionamiento, 'm'),
  );
  protected readonly distanciaFuncionamientoField = signal<InputFieldValue>(
    this.#numToField(this.#store.jltMao().distanciaFuncionamiento, 'm'),
  );

  // ── TTN plain signal (not part of Signal Form — matInput does not accept null) ──
  protected readonly ttnField = signal<string | null>(this.#store.jltMao().ttn);
  protected readonly oltField = signal<InputFieldValue>(this.#numToField(this.#store.jltMao().olt, AngleUnitEnum.MILS));

  // ── Select form ───────────────────────────────────────────────────────────
  protected readonly formModel = signal<JltMaoSelectForm>({
    serie: this.#store.jltMao().serie,
    disparo: this.#store.jltMao().disparo,
    piqueta: this.#store.jltMao().piqueta,
  });
  protected readonly selectForm = form(this.formModel, (path) => {
    disabled(path.piqueta, () => this.piquetaDisabled());
  });
  protected readonly shotLock = injectShotFormLock({
    selectedSerieId: () => this.formModel().serie,
    selectedShotId: () => this.formModel().disparo,
    allowUnfiredShots: true,
  });

  // ── Dirty tracking includes TTN (separate signal) ─────────────────────────
  readonly #savedTtn = signal<string | null>(this.ttnField());

  // ── Snapshot for numeric dirty tracking ───────────────────────────────────
  readonly #savedSnapshot = signal({
    olt: this.oltField(),
    piqueta: this.formModel().piqueta,
    velocidadInicial: this.velocidadInicialField(),
    distanciaPique: this.distanciaPiqueField(),
    derivaTabular: this.derivaTabularField(),
    tiempoVuelo: this.tiempoVueloField(),
    diferenciaAngular: this.diferenciaAngularField(),
    anguloTiro: this.anguloTiroField(),
    graduacionEspoleta: this.graduacionEspoletaField(),
    alturaFuncionamiento: this.alturaFuncionamientoField(),
    distanciaFuncionamiento: this.distanciaFuncionamientoField(),
  });

  // ── Dirty tracking ────────────────────────────────────────────────────────
  // Nota: selectores serie/disparo son de consulta (solo disparan GET) — nunca cuentan en dirty.
  protected readonly isDirty = computed(() => {
    if (this.ttnField() !== this.#savedTtn()) return true;
    const snap = this.#savedSnapshot();
    return (
      JSON.stringify(this.oltField()) !== JSON.stringify(snap.olt) ||
      this.formModel().piqueta !== snap.piqueta ||
      JSON.stringify(this.velocidadInicialField()) !== JSON.stringify(snap.velocidadInicial) ||
      JSON.stringify(this.distanciaPiqueField()) !== JSON.stringify(snap.distanciaPique) ||
      JSON.stringify(this.derivaTabularField()) !== JSON.stringify(snap.derivaTabular) ||
      JSON.stringify(this.tiempoVueloField()) !== JSON.stringify(snap.tiempoVuelo) ||
      JSON.stringify(this.diferenciaAngularField()) !== JSON.stringify(snap.diferenciaAngular) ||
      JSON.stringify(this.anguloTiroField()) !== JSON.stringify(snap.anguloTiro) ||
      JSON.stringify(this.graduacionEspoletaField()) !== JSON.stringify(snap.graduacionEspoleta) ||
      JSON.stringify(this.alturaFuncionamientoField()) !== JSON.stringify(snap.alturaFuncionamiento) ||
      JSON.stringify(this.distanciaFuncionamientoField()) !== JSON.stringify(snap.distanciaFuncionamiento)
    );
  });

  // ── FormWidget implementation ─────────────────────────────────────────────
  readonly formState: Signal<WidgetFormState> = computed(() => ({
    widgetId: this.widgetId(),
    dirty: this.isDirty(),
    touched: this.isDirty(),
    valid: true,
    hasChanges: this.isDirty(),
  }));

  constructor() {
    super();

    effect(() => {
      const state = this.#store.executionState();
      const fireTrialId = this.#store.fireTrialId();
      if (!state || !fireTrialId) return;

      const previous = this.#lastExecutionStateVersion;
      this.#lastExecutionStateVersion = { fireTrialId, updatedAt: state.updatedAt };
      if (!previous || previous.fireTrialId !== fireTrialId || previous.updatedAt === state.updatedAt) return;

      const { serie, disparo } = untracked(() => this.formModel());
      if (!serie || !disparo) return;

      const selectionKey = shotSelectionKey(serie, disparo);
      untracked(() => void this.#refreshCalibryResult(fireTrialId, serie, disparo, selectionKey));
    });

    /* Legacy Planning effects disabled: backend response is W15's sole source of values.
    effect(() => {
      const plannedOlt = this.plannedOlt();
      if (plannedOlt === null || this.formModel().piqueta === null) return;
      untracked(() => this.formModel.update((model) => ({ ...model, piqueta: null })));
    });

    effect(() => {
      const piqueta = this.formModel().piqueta;
      if (piqueta === null) return;
      untracked(() => this.oltField.set(null));
    });

    effect(() => {
      const plannedShootingAngle = this.plannedShootingAngle();
      if (plannedShootingAngle === null) return;
      untracked(() => {
        this.anguloTiroField.set(this.#numToField(plannedShootingAngle, 'oo'));
        this.#store.updateJltMao({ anguloTiro: plannedShootingAngle });
        this.#syncSnapshot();
      });
    });

    effect(() => {
      const plannedOlt = this.plannedOlt();
      if (plannedOlt === null) return;
      untracked(() => {
        this.oltField.set(this.#numToField(plannedOlt, 'oo'));
        this.#store.updateJltMao({ olt: plannedOlt });
        this.#syncSnapshot();
      });
    });

    */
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
        this.#shotJltMaoService.loadPickets();
        this.#lastLoadedActiveSelection.set(selectionKey);
        this.#setSelection(activeSerieId, activeShotId);
      });
    });
  }

  onSerieSelected(serie: string | null): void {
    const nextDisparo = serie
      ? (buildDisparoOptions({
          selectedSerie: serie,
          executionProgress: this.#store.executionProgress(),
          planningSeries: this.#trialShots.series() ?? this.#store.planningSeries(),
        })[0]?.value ?? null)
      : null;
    this.#setSelection(serie, nextDisparo);
  }

  onDisparoSelected(disparo: string | null): void {
    this.formModel.update((m) => ({ ...m, disparo }));
    this.#store.updateJltMao({ disparo });
    void this.#loadSelectedShotData();
  }

  onPiquetaSelected(piqueta: string | null): void {
    if (this.piquetaDisabled()) return;
    this.formModel.update((model) => ({ ...model, piqueta }));
    if (piqueta !== null) {
      this.oltField.set(null);
    }
  }

  onOltChanged(olt: InputFieldValue): void {
    if (this.shotLock.readOnly() || this.oltReadOnly()) return;
    const currentUnit = this.oltDisplayUnit();
    if (olt && olt.unit !== currentUnit) {
      this.oltDisplayUnit.set(jltMaoAngleUnit(olt.unit));
      return;
    }

    this.oltField.set(olt);
    if (this.#parseNum(olt) !== null) {
      this.formModel.update((model) => ({ ...model, piqueta: null }));
    }
  }

  protected onTtnInput(event: Event): void {
    if (this.shotLock.readOnly()) return;
    const target = event.target as HTMLInputElement | null;
    this.ttnField.set(target?.value || null);
  }

  onAngularDifferenceChanged(value: InputFieldValue): void {
    if (!this.angularDifferenceReadOnly()) {
      this.diferenciaAngularField.set(value);
    }
  }

  onAnguloTiroChanged(value: InputFieldValue): void {
    if (this.anguloTiroReadOnly()) return;
    this.anguloTiroField.set(value);
  }

  onGraduacionEspoletaChanged(value: InputFieldValue): void {
    if (this.graduacionEspoletaReadOnly()) return;
    this.graduacionEspoletaField.set(value);
  }

  #setSelection(serie: string | null, disparo: string | null): void {
    this.formModel.update((m) => ({
      ...m,
      serie,
      disparo,
    }));
    this.#store.updateJltMao({ serie, disparo });
    void this.#loadSelectedShotData();
  }

  async #loadSelectedShotData(): Promise<void> {
    this.#calibryRefreshRequestId += 1;
    const fireTrialId = this.#store.fireTrialId();
    const { serie, disparo } = this.formModel();
    const selectionKey = this.#selectionKey();
    const ticket = this.#selectionGuard.begin();

    if (!fireTrialId || !serie || !disparo) {
      this.isLoading.set(false);
      this.hasLoadError.set(false);
      return;
    }

    this.isLoading.set(true);
    this.hasLoadError.set(false);

    try {
      const response = await this.#shotJltMaoService.fetchShotJltMao(fireTrialId, serie, disparo);
      if (!ticket.isFresh(selectionKey)) {
        return;
      }
      /* Legacy fuse query retained: W15 GET now includes the resolved value and permission.
      let plannedFuseGraduation: number | null = null;
      try {
        plannedFuseGraduation = await this.#planningFuseService.fetchPlanningFuseGraduation(
          fireTrialId,
          serie,
          disparo,
        );
      } catch {
        plannedFuseGraduation = null;
      }
      if (!ticket.isFresh(selectionKey)) {
        return;
      }
      this.plannedFuseGraduation.set(plannedFuseGraduation);
      this.#applyRemoteShotData(response, plannedFuseGraduation);
      */
      this.#applyRemoteShotData(response);
    } catch (error) {
      if (!ticket.isFresh(selectionKey)) {
        return;
      }
      this.hasLoadError.set(true);
      console.error('Failed to load JLT MAO', error);
    } finally {
      if (ticket.isFresh(selectionKey)) {
        this.isLoading.set(false);
      }
    }
  }

  protected retrySelectedShotLoad(): void {
    void this.#loadSelectedShotData();
  }

  async #refreshCalibryResult(
    fireTrialId: string,
    serie: string,
    disparo: string,
    selectionKey: string,
  ): Promise<void> {
    const requestId = ++this.#calibryRefreshRequestId;
    try {
      const response = await this.#shotJltMaoService.fetchShotJltMao(fireTrialId, serie, disparo);
      if (
        requestId !== this.#calibryRefreshRequestId ||
        this.#store.fireTrialId() !== fireTrialId ||
        this.#selectionKey() !== selectionKey
      ) {
        return;
      }

      const remote = this.#store.jltMao().remote;
      this.#store.updateJltMao({
        remote: {
          ...(remote ?? {}),
          ...(response.calibryCalculation !== undefined ? { calibryCalculation: response.calibryCalculation } : {}),
          calibryResult: response.calibryResult ?? null,
        },
      });
    } catch (error) {
      console.error('Failed to refresh JLT MAO Calibry result', error);
    }
  }

  #applyRemoteShotData(response: ShotJltMaoResponse): void {
    const { serie, disparo } = this.formModel();
    this.#store.updateJltMao({ serie, disparo });
    this.#store.applyShotJltMaoResponse(response);
    this.resetForm();
    /* Legacy Planning merge retained; backend now supplies all values, units and flags.
    const data = response?.jltMaoData;
    this.remoteFuseGraduation.set(data?.fuseGraduation ?? null);
    const plannedShootingAngle = this.plannedShootingAngle();
    const plannedOlt = this.plannedOlt();
    const shootingAngle = plannedShootingAngle ?? data?.shootingAngle ?? null;
    const fuseGraduation = plannedFuseGraduation ?? this.conditionsFuseGraduation() ?? data?.fuseGraduation ?? null;
    const remoteOlt = plannedOlt ?? data?.lineOfFireOrientation ?? null;
    const remotePiqueta = remoteOlt === null ? (data?.stakeId ?? null) : null;
    if (!data) {
      this.#store.updateJltMao({
        olt: remoteOlt,
        piqueta: remotePiqueta,
        anguloTiro: shootingAngle,
        graduacionEspoleta: fuseGraduation,
      });
      this.oltField.set(this.#numToField(remoteOlt, 'oo'));
      this.formModel.update((model) => ({ ...model, piqueta: remotePiqueta }));
      this.anguloTiroField.set(this.#numToField(shootingAngle, 'oo'));
      this.graduacionEspoletaField.set(this.#numToField(fuseGraduation, 's'));
      this.#syncSnapshot();
      return;
    }

    this.#store.updateJltMao({
      olt: remoteOlt,
      piqueta: remotePiqueta,
      ttn: data.numericFiringTable ?? null,
      velocidadInicialTeorica: data.theoreticalInitialVelocity ?? null,
      distanciaPrevistaPique: data.plannedImpactDistance ?? null,
      derivaTabular: data.tabularDrift ?? null,
      tiempoVueloTeorico: data.theoreticalFlightTime ?? null,
      diferenciaAngular: data.angularDifference ?? null,
      anguloTiro: shootingAngle,
      graduacionEspoleta: fuseGraduation,
      alturaFuncionamiento: data.functioningHeight ?? null,
      distanciaFuncionamiento: data.functioningDistance ?? null,
    });

    if (data.numericFiringTable !== undefined) this.ttnField.set(data.numericFiringTable ?? null);
    this.oltField.set(this.#numToField(remoteOlt, 'oo'));
    this.formModel.update((model) => ({ ...model, piqueta: remotePiqueta }));
    if (data.theoreticalInitialVelocity !== undefined)
      this.velocidadInicialField.set(this.#numToField(data.theoreticalInitialVelocity, 'm/s'));
    if (data.plannedImpactDistance !== undefined)
      this.distanciaPiqueField.set(this.#numToField(data.plannedImpactDistance, 'm'));
    if (data.tabularDrift !== undefined) this.derivaTabularField.set(this.#numToField(data.tabularDrift, 'oo'));
    if (data.theoreticalFlightTime !== undefined)
      this.tiempoVueloField.set(this.#numToField(data.theoreticalFlightTime, 's'));
    if (data.angularDifference !== undefined)
      this.diferenciaAngularField.set(this.#numToField(data.angularDifference, 'oo'));
    this.anguloTiroField.set(this.#numToField(shootingAngle, 'oo'));
    this.graduacionEspoletaField.set(this.#numToField(fuseGraduation, 's'));
    if (data.functioningHeight !== undefined)
      this.alturaFuncionamientoField.set(this.#numToField(data.functioningHeight, 'm'));
    if (data.functioningDistance !== undefined)
      this.distanciaFuncionamientoField.set(this.#numToField(data.functioningDistance, 'm'));

    this.#savedTtn.set(this.ttnField());
    this.shotLock.lock();
    this.#syncSnapshot();
    */
  }

  resetForm(): void {
    const stored = this.#store.jltMao();
    this.ttnField.set(stored.ttn);
    const data = stored.remote?.jltMaoData;
    this.oltField.set(this.#numToField(stored.olt, data?.lineOfFireOrientationUnit ?? AngleUnitEnum.MILS));
    this.formModel.set({
      serie: stored.serie,
      disparo: stored.disparo,
      piqueta: stored.piqueta,
    });
    this.velocidadInicialField.set(
      this.#numToField(stored.velocidadInicialTeorica, data?.theoreticalInitialVelocityUnit ?? 'm/s'),
    );
    this.distanciaPiqueField.set(
      this.#numToField(stored.distanciaPrevistaPique, data?.plannedImpactDistanceUnit ?? 'm'),
    );
    this.derivaTabularField.set(this.#numToField(stored.derivaTabular, data?.tabularDriftUnit ?? AngleUnitEnum.MILS));
    this.tiempoVueloField.set(this.#numToField(stored.tiempoVueloTeorico, data?.theoreticalFlightTimeUnit ?? 's'));
    this.diferenciaAngularField.set(
      this.#numToField(stored.diferenciaAngular, data?.angularDifferenceUnit ?? AngleUnitEnum.MILS),
    );
    this.anguloTiroField.set(this.#numToField(stored.anguloTiro, data?.shootingAngleUnit ?? AngleUnitEnum.MILS));
    this.graduacionEspoletaField.set(this.#numToField(stored.graduacionEspoleta, data?.fuseGraduationUnit ?? 's'));
    this.alturaFuncionamientoField.set(
      this.#numToField(stored.alturaFuncionamiento, data?.functioningHeightUnit ?? 'm'),
    );
    this.distanciaFuncionamientoField.set(
      this.#numToField(stored.distanciaFuncionamiento, data?.functioningDistanceUnit ?? 'm'),
    );
    this.shotLock.lock();
    this.#savedTtn.set(this.ttnField());
    this.#syncSnapshot();
  }

  async saveForm(): Promise<void> {
    if (this.shotLock.readOnly()) return;
    const { serie, disparo, piqueta } = this.formModel();
    const ttn = this.ttnField();
    const velocidadInicialTeorica = this.#parseNum(this.velocidadInicialField());
    const distanciaPrevistaPique = this.#parseNum(this.distanciaPiqueField());
    const derivaTabular = this.#parseNum(this.derivaTabularField());
    const tiempoVueloTeorico = this.#parseNum(this.tiempoVueloField());
    const diferenciaAngular = this.#parseNum(this.diferenciaAngularField());
    const olt = this.#parseNum(this.oltField());
    const anguloTiro = this.#parseNum(this.anguloTiroField());
    const graduacionEspoleta = this.#parseNum(this.graduacionEspoletaField());
    const alturaFuncionamiento = this.#parseNum(this.alturaFuncionamientoField());
    const distanciaFuncionamiento = this.#parseNum(this.distanciaFuncionamientoField());

    const updates: Partial<JltMaoState> = {
      serie,
      disparo,
      ttn,
      piqueta,
      olt,
      velocidadInicialTeorica,
      distanciaPrevistaPique,
      derivaTabular,
      tiempoVueloTeorico,
      diferenciaAngular,
      anguloTiro,
      graduacionEspoleta,
      alturaFuncionamiento,
      distanciaFuncionamiento,
    };

    const fireTrialId = this.#store.fireTrialId();
    if (fireTrialId && serie && disparo) {
      const response = await this.#shotJltMaoService.updateShotJltMao(
        fireTrialId,
        serie,
        disparo,
        omitReadOnlyJltMaoFields(
          {
            numericFiringTable: ttn,
            lineOfFireOrientation: olt,
            lineOfFireOrientationUnit: jltMaoAngleUnit(this.oltField()?.unit),
            picketId: piqueta === null ? null : Number(piqueta),
            theoreticalInitialVelocity: velocidadInicialTeorica,
            theoreticalInitialVelocityUnit: this.remoteData()?.theoreticalInitialVelocityUnit,
            plannedImpactDistance: distanciaPrevistaPique,
            plannedImpactDistanceUnit: this.remoteData()?.plannedImpactDistanceUnit,
            tabularDrift: derivaTabular,
            tabularDriftUnit: jltMaoAngleUnit(this.derivaTabularField()?.unit),
            theoreticalFlightTime: tiempoVueloTeorico,
            theoreticalFlightTimeUnit: this.remoteData()?.theoreticalFlightTimeUnit,
            angularDifference: diferenciaAngular,
            angularDifferenceUnit: jltMaoAngleUnit(this.diferenciaAngularField()?.unit),
            shootingAngle: anguloTiro,
            shootingAngleUnit: jltMaoAngleUnit(this.anguloTiroField()?.unit),
            fuseGraduation: graduacionEspoleta,
            fuseGraduationUnit: this.remoteData()?.fuseGraduationUnit,
            functioningHeight: alturaFuncionamiento,
            functioningHeightUnit: this.remoteData()?.functioningHeightUnit,
            functioningDistance: distanciaFuncionamiento,
            functioningDistanceUnit: this.remoteData()?.functioningDistanceUnit,
          },
          [this.remoteData()],
        ),
      );
      this.#applyRemoteShotData(response);
    } else {
      this.#store.updateJltMao(updates);
    }

    const saved = this.#store.jltMao();
    this.#store.updateRadarTrayectographyMaoData({
      alcancePrevistoPique: saved.distanciaPrevistaPique,
      velocidadInicialTeorica: saved.velocidadInicialTeorica,
      tiempoVueloTeorico: saved.tiempoVueloTeorico,
      graduacionEspoleta: saved.graduacionEspoleta,
      anguloTiro: saved.anguloTiro,
      derivaTabular: saved.derivaTabular,
    });

    this.#savedTtn.set(this.ttnField());
    this.shotLock.lock();
    this.#syncSnapshot();
  }

  setCurrentShot(): void {
    const { activeSerieId, activeShotId } = this.#store;
    const serie = activeSerieId() ?? this.formModel().serie;
    const disparo = activeShotId() ?? this.formModel().disparo;
    this.#setSelection(serie, disparo);
  }

  async openMassConfig(): Promise<void> {
    if (this.isTrialReadOnly() || this.isOpeningMassConfig()) return;
    this.isOpeningMassConfig.set(true);
    try {
      await this.#configureMassShots();
    } finally {
      this.isOpeningMassConfig.set(false);
    }
  }

  async #configureMassShots(): Promise<void> {
    const fireTrialId = this.#store.fireTrialId();
    if (!fireTrialId) throw new Error('Missing fire trial for JLT MAO bulk configuration');
    const shotIdsBySeries = this.#getSeriesShotIds();
    const backendShots: Record<string, ShotJltMaoResponse[]> = {};
    for (const [seriesId, shotIds] of Object.entries(shotIdsBySeries)) {
      backendShots[seriesId] = [];
      // The imperative GET resource has one trigger; load sequentially to avoid cancelling sibling requests.
      for (const shotId of shotIds) {
        backendShots[seriesId].push(await this.#shotJltMaoService.fetchBulkShotJltMao(fireTrialId, seriesId, shotId));
      }
    }
    const current: JltMaoMassConfigFields = {
      velocidadInicial: null,
      distanciaPique: null,
      derivaTabular: null,
      tiempoVuelo: null,
      diferenciaAngular: null,
      anguloTiro: null,
      graduacionEspoleta: null,
      alturaFuncionamiento: null,
      distanciaFuncionamiento: null,
    };
    const ref = this.#dialog.open<JltMaoMassConfigDialog, unknown, JltMaoMassConfigDialogResult>(
      JltMaoMassConfigDialog,
      {
        width: '800px',
        maxWidth: '800px',
        data: {
          fireTrialId,
          shotIdsBySeries,
          backendShots,
          serieOptions: this.serieOptions(),
          piquetaOptions: this.piquetaOptions(),
          currentPiqueta: null,
          currentTtn: null,
          current,
        },
      },
    );
    const result = await firstValueFrom(ref.afterClosed());
    if (result?.action !== 'apply') return;
    const selectedSeries = [...new Set(result.series ?? [])];
    if (selectedSeries.length === 0 || selectedSeries.some((id) => !shotIdsBySeries[id]?.length)) {
      throw new Error('Invalid JLT MAO bulk target selection');
    }
    const request = mapJltMaoMassConfigToRequest(
      result,
      current,
      selectedSeries.flatMap((id) => shotIdsBySeries[id]),
      result.orientation?.lineOfFireOrientation,
      result.orientation?.lineOfFireOrientationUnit,
    );
    if (!request) throw new Error('No editable JLT MAO bulk fields');
    if (result.ttn !== undefined) request.numericFiringTable = result.ttn;
    if (result.picketId !== undefined) request.picketId = result.picketId;
    const targets = selectedSeries.flatMap((id) => backendShots[id].map((shot) => shot.jltMaoData));
    const body = omitReadOnlyJltMaoFields(request, targets);
    if (Object.keys(body).length === 1) throw new Error('All selected JLT MAO fields are read-only');
    await this.#shotJltMaoService.bulkConfigureJltMao(fireTrialId, body);
    await this.#loadSelectedShotData();
  }

  #getSeriesShotIds(): Record<string, string[]> {
    const planningSeries = this.#trialShots.series() ?? this.#store.planningSeries() ?? [];
    const executionSeries = this.#store.executionProgress()?.series ?? [];
    return Object.fromEntries(
      this.serieOptions().map(({ value: id }) => {
        const shotIds =
          planningSeries.find((series) => series.id === id)?.shots?.map((shot) => shot.id) ??
          executionSeries.find((series) => series.seriesId === id)?.shots.map((shot) => shot.shotId) ??
          [];
        const firedShotIds = new Set(
          executionSeries
            .find((series) => series.seriesId === id)
            ?.shots.filter((shot) => shot.status === 'FIRED')
            .map((shot) => shot.shotId) ?? [],
        );
        return [id, shotIds.filter((shotId) => !firedShotIds.has(shotId))];
      }),
    );
  }

  /* Legacy mass configuration Planning projections retained for reference.
     Permissions and displayed values now come exclusively from each target's W15 GET.
  async openMassConfig(): Promise<void> {
    const fireTrialId = this.#store.fireTrialId();
    let planningMunitions: TrialMunitionsRawItem | null = null;
    if (fireTrialId) {
      try {
        planningMunitions = await this.#planningMunitions.fetchMunitions(fireTrialId);
      } catch {
        // Fail closed: no se pueden comparar configuraciones sin los datos de planificación.
      }
    }

    const planningConditions = this.#store.planningConditions();
    const seriesConfigurations = planningMunitions
      ? this.#getSeriesConfigurations(planningMunitions, planningConditions)
      : [];
    const planningConfigurationsReady = Boolean(planningConditions && planningMunitions);

    // Diálogo parte de un formulario limpio: baseline vacío para que solo se envíen los campos rellenados.
    const current: JltMaoMassConfigFields = {
      velocidadInicial: null,
      distanciaPique: null,
      derivaTabular: null,
      tiempoVuelo: null,
      diferenciaAngular: null,
      anguloTiro: null,
      graduacionEspoleta: null,
      alturaFuncionamiento: null,
      distanciaFuncionamiento: null,
    };
    const ref = this.#dialog.open<JltMaoMassConfigDialog, unknown, JltMaoMassConfigDialogResult>(
      JltMaoMassConfigDialog,
      {
        width: '800px',
        maxWidth: '800px',
        data: {
          fireTrialId,
          shotIdsBySeries: this.#getSeriesShotIds(),
          serieOptions: this.serieOptions(),
          planningConditionsReady: Boolean(planningConditions),
          planningConfigurationsReady,
          seriesConfigurations,
          seriesOrientations: this.#getSeriesOrientations(),
          seriesPlannedValues: this.#getSeriesPlannedValues(planningMunitions, planningConditions),
          piquetaOptions: this.#store.jltMao().piquetaOptions,
          piecePosition: {
            x: this.#store.maoTopography().xPieza,
            y: this.#store.maoTopography().yPieza,
          },
          currentPiqueta: null,
          current,
        },
      },
    );

    const result = await firstValueFrom(ref.afterClosed());
    if (result?.action !== 'apply') return;

    const selectedSeries = result.series ?? [];
    const selectedSignatures = selectedSeries.map(
      (seriesId) => seriesConfigurations.find((series) => series.seriesId === seriesId)?.signature,
    );
    if (
      !fireTrialId ||
      !planningConfigurationsReady ||
      selectedSeries.length === 0 ||
      selectedSignatures.some((signature) => signature === null || signature === undefined) ||
      new Set(selectedSignatures).size !== 1
    ) {
      return;
    }

    const planningSeries = this.#trialShots.series() ?? this.#store.planningSeries() ?? [];
    const executionSeries = this.#store.executionProgress()?.series ?? [];
    const selectedShotGroups = selectedSeries.map((seriesId) => {
      const plannedShots = planningSeries.find((series) => series.id === seriesId)?.shots;
      const executedShots = executionSeries.find((series) => series.seriesId === seriesId)?.shots;
      const shotIds = plannedShots?.length
        ? plannedShots.map((shot) => shot.id)
        : (executedShots?.map((shot) => shot.shotId) ?? []);
      return shotIds;
    });
    if (selectedShotGroups.some((shotIds) => shotIds.length === 0)) return;

    const assignedShotIds = [...new Set(selectedShotGroups.flat())];
    const manualSeriesIds = result.orientation?.seriesIds ?? [];
    const manualShotIds = selectedSeries.flatMap((seriesId, index) =>
      manualSeriesIds.includes(seriesId) ? (selectedShotGroups[index] ?? []) : [],
    );
    const manualShotIdSet = new Set(manualShotIds);
    const shotGroups = [
      {
        shotIds: assignedShotIds.filter((shotId) => !manualShotIdSet.has(shotId)),
        orientation: undefined,
      },
      {
        shotIds: assignedShotIds.filter((shotId) => manualShotIdSet.has(shotId)),
        orientation: result.orientation,
      },
    ];
    for (const group of shotGroups) {
      if (group.shotIds.length === 0) continue;
      const values = {
        ...result,
        diferenciaAngular: group.orientation ? result.diferenciaAngular : undefined,
      };
      const request = mapJltMaoMassConfigToRequest(
        values,
        current,
        group.shotIds,
        group.orientation?.lineOfFireOrientation,
      );
      if (!request) continue;
      await this.#shotJltMaoService.bulkConfigureJltMao(fireTrialId, request);
    }

    await this.#loadSelectedShotData();
  }

  #getSeriesConfigurations(
    munitions: TrialMunitionsRawItem,
    conditions: PlanningConditionsResponse | undefined,
  ): { seriesId: string; signature: string | null }[] {
    const planningSeries = this.#trialShots.series() ?? this.#store.planningSeries() ?? [];
    const executionSeries = this.#store.executionProgress()?.series ?? [];

    return this.serieOptions().map(({ value: seriesId }) => {
      const plannedShots = planningSeries.find((series) => series.id === seriesId)?.shots;
      const executedShots = executionSeries.find((series) => series.seriesId === seriesId)?.shots;
      const shotIds = plannedShots?.length
        ? plannedShots.map((shot) => shot.id)
        : (executedShots?.map((shot) => shot.shotId) ?? []);

      if (shotIds.length === 0) return { seriesId, signature: null };

      const shotConfigurations = shotIds.map((shotId) => {
        const conditionShot = conditions?.series
          .find((series) => series.seriesId === seriesId)
          ?.shots.find((shot) => shot.shotId === shotId);
        if (!conditionShot) return null;
        const munitionConfiguration = this.#munitionConfigurationsForShot(munitions, seriesId, shotId);
        if (munitionConfiguration === null) return null;
        return this.#stableSerialize({
          conditions: this.#conditionConfiguration(conditionShot, conditions?.units),
          munitions: munitionConfiguration,
        });
      });
      return {
        seriesId,
        signature: shotConfigurations.some((configuration) => configuration === null)
          ? null
          : JSON.stringify(shotConfigurations.sort()),
      };
    });
  }

  #conditionConfiguration(
    shot: PlanningConditionsShot | undefined,
    units: PlanningConditionsUnits | undefined,
  ): unknown {
    if (!shot) return null;
    return {
      units: units ?? null,
      targetTypeId: shot.targetTypeId ?? null,
      orientation: shot.orientation ?? null,
      orientationUnit: shot.orientationUnit ?? null,
      shootingAngle: shot.shootingAngle ?? null,
      shootingAngleUnit: shot.shootingAngleUnit ?? null,
      angle: shot.angle ?? null,
      angleUnit: shot.angleUnit ?? null,
      range: shot.range ?? null,
      functioningHeight: shot.functioningHeight ?? null,
      nominalSpeed: shot.nominalSpeed ?? null,
      fuseWorkingModeId: shot.fuseWorkingModeId ?? null,
      fuseMeasurement: shot.fuseMeasurement ?? null,
      fuseGraduation: shot.fuseGraduation ?? null,
    };
  }

  #munitionConfigurationsForShot(munitions: TrialMunitionsRawItem, seriesId: string, shotId: string): string[] | null {
    const series = munitions.series.find((item) => item.seriesId === seriesId);
    if (!series) return null;
    return series.configurations
      .filter((config) => !config.assignedShotIds?.length || config.assignedShotIds.includes(shotId))
      .map((config) =>
        this.#stableSerialize({
          munitionTypeId: config.munitionTypeId ?? null,
          denomination: config.denomination,
          batch: config.batch ?? null,
          clientNumber: config.clientNumber ?? null,
          reconditioning: config.reconditioning ?? null,
          maxAllowedErrors: config.maxAllowedErrors ?? null,
          observations: config.observations ?? null,
          components: config.components
            .map((component: BackendMunitionComponent) => ({
              munitionTypeId: component.munitionTypeId ?? null,
              type: component.type ?? null,
              denomination: component.denomination ?? null,
              fuseWorkingMode: component.fuseWorkingMode ?? null,
              fuseWorkingModeId: component.fuseWorkingModeId ?? null,
              typeId: component.typeId ?? null,
              denominationId: component.denominationId ?? null,
              batch: component.batch ?? null,
              loadingZoneValue: component.loadingZoneValue ?? null,
              quantity: component.quantity ?? null,
              reconditioning: component.reconditioning ?? null,
              clientNumber: component.clientNumber ?? null,
              observations: component.observations ?? null,
              fuseMeasurement: component.fuseMeasurement ?? null,
              maxAllowedErrors: component.maxAllowedErrors ?? null,
            }))
            .map((component) => this.#stableSerialize(component))
            .sort(),
        }),
      )
      .sort();
  }

  #stableSerialize(value: unknown): string {
    if (Array.isArray(value)) return `[${value.map((item) => this.#stableSerialize(item)).join(',')}]`;
    if (value !== null && typeof value === 'object') {
      const entries = Object.entries(value).sort(([left], [right]) => left.localeCompare(right));
      return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${this.#stableSerialize(item)}`).join(',')}}`;
    }
    return JSON.stringify(value) ?? 'null';
  }

  #getSeriesShotIds(): Record<string, string[]> {
    const planningSeries = this.#trialShots.series() ?? this.#store.planningSeries() ?? [];
    const executionSeries = this.#store.executionProgress()?.series ?? [];
    const result: Record<string, string[]> = {};
    for (const opt of this.serieOptions()) {
      const seriesId = opt.value;
      const plannedShots = planningSeries.find((series) => series.id === seriesId)?.shots;
      const executedShots = executionSeries.find((series) => series.seriesId === seriesId)?.shots;
      const shotIds = plannedShots?.length
        ? plannedShots.map((shot) => shot.id)
        : (executedShots?.map((shot) => shot.shotId) ?? []);
      result[seriesId] = shotIds;
    }
    return result;
  }

  #getSeriesOrientations(): {
    seriesId: string;
    orientations: (number | null)[];
    sourceOrientations: { value: number | null; unit: AngleUnitEnum }[];
  }[] {
    const planningSeries = this.#trialShots.series() ?? this.#store.planningSeries() ?? [];
    const executionSeries = this.#store.executionProgress()?.series ?? [];
    const conditions = this.#store.planningConditions();

    return this.serieOptions().map(({ value: seriesId }) => {
      const plannedShots = planningSeries.find((series) => series.id === seriesId)?.shots;
      const executedShots = executionSeries.find((series) => series.seriesId === seriesId)?.shots;
      const shotIds = plannedShots?.length
        ? plannedShots.map((shot) => shot.id)
        : (executedShots?.map((shot) => shot.shotId) ?? []);
      const conditionSeries = conditions?.series.find((series) => series.seriesId === seriesId);

      return {
        seriesId,
        orientations: shotIds.map((shotId) => {
          const shot = conditionSeries?.shots.find((conditionShot) => conditionShot.shotId === shotId);
          if (shot?.orientation === undefined || shot.orientation === null) return null;
          const unit = shot.orientationUnit ?? conditions?.units?.orientation ?? AngleUnitEnum.MILS;
          return this.#angleToMils(shot.orientation, unit);
        }),
        sourceOrientations: shotIds.map((shotId) => {
          const shot = conditionSeries?.shots.find((conditionShot) => conditionShot.shotId === shotId);
          const unit = shot?.orientationUnit ?? conditions?.units?.orientation ?? AngleUnitEnum.MILS;
          return { value: shot?.orientation ?? null, unit };
        }),
      };
    });
  }

  #getSeriesPlannedValues(
    munitions: TrialMunitionsRawItem | null,
    conditions: PlanningConditionsResponse | undefined,
  ): {
    seriesId: string;
    ranges: (number | null)[];
    shootingAngles: (number | null)[];
    fuseGraduations: (number | null)[];
    functioningHeights: (number | null)[];
  }[] {
    const planningSeries = this.#trialShots.series() ?? this.#store.planningSeries() ?? [];
    const executionSeries = this.#store.executionProgress()?.series ?? [];

    return this.serieOptions().map(({ value: seriesId }) => {
      const plannedShots = planningSeries.find((series) => series.id === seriesId)?.shots;
      const executedShots = executionSeries.find((series) => series.seriesId === seriesId)?.shots;
      const shotIds = plannedShots?.length
        ? plannedShots.map((shot) => shot.id)
        : (executedShots?.map((shot) => shot.shotId) ?? []);
      const conditionSeries = conditions?.series.find((series) => series.seriesId === seriesId);

      const ranges = shotIds.map((shotId) => {
        const shot = conditionSeries?.shots.find((s) => s.shotId === shotId);
        return shot?.range ?? null;
      });

      const shootingAngles = shotIds.map((shotId) => {
        const shot = conditionSeries?.shots.find((s) => s.shotId === shotId);
        if (!shot) return null;
        const rawAngle = shot.angle ?? shot.shootingAngle;
        if (rawAngle === undefined || rawAngle === null) return null;
        const unit =
          shot.angleUnit ??
          shot.shootingAngleUnit ??
          conditions?.units?.angle ??
          conditions?.units?.shootingAngle ??
          conditions?.units?.orientation ??
          AngleUnitEnum.MILS;
        return unit === AngleUnitEnum.DEGREES ? rawAngle * (6400 / 360) : rawAngle;
      });

      const functioningHeights = shotIds.map((shotId) => {
        const shot = conditionSeries?.shots.find((s) => s.shotId === shotId);
        return shot?.functioningHeight ?? null;
      });

      const fuseGraduations = shotIds.map((shotId) => {
        const shot = conditionSeries?.shots.find((s) => s.shotId === shotId);
        if (shot?.fuseGraduation !== undefined && shot?.fuseGraduation !== null) {
          return shot.fuseGraduation;
        }
        if (munitions) {
          const seriesMunitions = munitions.series.find((item) => item.seriesId === seriesId);
          if (seriesMunitions) {
            for (const config of seriesMunitions.configurations) {
              const assigned = config.assignedShotIds ?? [];
              if (assigned.length > 0 && !assigned.includes(shotId)) continue;
              for (const comp of config.components) {
                if (this.#isEspoletaComponent(comp) && typeof comp.fuseMeasurement === 'number') {
                  return comp.fuseMeasurement;
                }
              }
            }
          }
        }
        if (shot?.fuseMeasurement !== undefined && shot?.fuseMeasurement !== null) {
          return shot.fuseMeasurement;
        }
        return null;
      });

      return {
        seriesId,
        ranges,
        shootingAngles,
        fuseGraduations,
        functioningHeights,
      };
    });
  }

  #isEspoletaComponent(component: BackendMunitionComponent): boolean {
    const typeStr = (component.type?.type ?? component.typeId?.type ?? '').toUpperCase();
    const label = (component.type?.label ?? component.typeId?.label ?? '').toLowerCase();
    return typeStr === 'ESPOLETA' || typeStr === 'FUZE' || label.includes('espoleta') || label.includes('fuze');
  }
  */

  // ── Private helpers ───────────────────────────────────────────────────────

  #numToField(v: number | null, unit: string): InputFieldValue {
    return v !== null ? { value: String(v), unit } : null;
  }

  #parseNum(field: InputFieldValue): number | null {
    if (field?.value === null || field?.value === undefined || field?.value === '') return null;
    if (typeof field.value === 'number') {
      return Number.isFinite(field.value) ? field.value : null;
    }
    const n = parseFloat(field.value.toString().replace(',', '.'));
    return isNaN(n) ? null : n;
  }

  #angleToMils(value: number, unit: AngleUnitEnum): number {
    if (unit === AngleUnitEnum.DEGREES) return value * (6400 / 360);
    if (unit === AngleUnitEnum.RAD) return value * (3200 / Math.PI);
    return value;
  }

  #milsToAngle(value: number, unit: AngleUnitEnum): number {
    if (unit === AngleUnitEnum.DEGREES) return value * (360 / 6400);
    if (unit === AngleUnitEnum.RAD) return value * (Math.PI / 3200);
    return value;
  }

  #syncSnapshot(): void {
    this.#savedSnapshot.set({
      olt: this.oltField(),
      piqueta: this.formModel().piqueta,
      velocidadInicial: this.velocidadInicialField(),
      distanciaPique: this.distanciaPiqueField(),
      derivaTabular: this.derivaTabularField(),
      tiempoVuelo: this.tiempoVueloField(),
      diferenciaAngular: this.diferenciaAngularField(),
      anguloTiro: this.anguloTiroField(),
      graduacionEspoleta: this.graduacionEspoletaField(),
      alturaFuncionamiento: this.alturaFuncionamientoField(),
      distanciaFuncionamiento: this.distanciaFuncionamientoField(),
    });
  }
}
