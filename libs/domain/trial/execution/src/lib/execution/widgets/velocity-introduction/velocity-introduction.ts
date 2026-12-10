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
import { FormField, disabled, form } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { injectTrialShots } from '@intaqalab/data-access-planning';
import { CadenceUnitEnum, MEASURE_UNIT_LABELS, MeasureUnitEnum, SpeedUnitEnum } from '@intaqalab/models';
import { InputSelect, InputSelectInput, IntaIconComponent } from '@intaqalab/ui';
import { LocaleDecimalInputDirective, deepEqual } from '@intaqalab/utils';
import { TranslatePipe } from '@ngx-translate/core';

import { ExecutionStore } from '../../../+state/execution.store';
import { EquipmentSelectionService, ShotVelocitiesService } from '../../../data-access';
import { ReadonlyContentDirective } from '../../directives/readonly-content.directive';
import type { ShotVelocityItem } from '../../models';
import { EquipmentTypeEnum } from '../../models';
import type { WidgetFormState } from '../../models/execution-grid.models';
import { WidgetStateService } from '../../services/widget-state.service';
import { BaseFormWidgetComponent } from '../base-widget.component';
import { FormTouchDirective } from '../directives/form-touch.directive';
import { uniqueEquipmentSelectorOptions, zipEquipmentSelectionRows } from '../utils/equipment-selector-options';
import { createSelectionGuard, shotSelectionKey } from '../utils/selection-guard';
import {
  buildDisparoOptions,
  mapSelectedShotStatusClass,
  mapSelectedShotStatusLabel,
  resolveInitialShotSelection,
} from '../utils/selection-options';
import { ShotEditButton } from '../utils/shot-edit-button';
import { injectShotFormLock } from '../utils/shot-form-lock';
import { injectInitialVelocityEquipments } from './inject-initial-velocity-equipments';
import {
  type InputFieldValue,
  buildRadarAntenaCombinedValue,
  mapPlanningSeriesToOptions,
  mapShotStatusToEstadoDisparo,
  mapVelocityFormToRequest,
  mapVelocityItemToState,
  numToField,
  parseNum,
  splitRadarAntenaCombinedValue,
} from './velocity-introduction.mapper';

interface SelectorFormModel {
  serie: string | null;
  disparo: string | null;
}

/** Valor compuesto "radarId|antennaId" para el selector único Radar / Antena */
interface DataFormModel {
  radarAntena: string | null;
}

@Component({
  selector: 'inta-velocity-introduction',
  imports: [
    FormField,
    ReadonlyContentDirective,
    FormTouchDirective,
    ShotEditButton,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    TranslatePipe,
    InputSelect,
    InputSelectInput,
    IntaIconComponent,
    LocaleDecimalInputDirective,
  ],
  template: `
    <div class="h-full rounded-2xl bg-white p-3 flex flex-col gap-4 overflow-auto">
      <!-- ── Header ──────────────────────────────────────────────────────── -->
      <div class="flex items-center gap-2 shrink-0 flex-wrap">
        <!-- Icon + Title -->
        <div class="flex items-center gap-1.5 shrink-0">
          <ui-inta-icon name="edit_line" color="var(--inta-button)" />
          <h3 class="text-sm font-semibold text-gray-700 leading-tight truncate">
            {{ 'TRIAL_EXECUTION.WIDGETS.VELOCITY_INTRODUCTION.TITLE' | translate }}
          </h3>
        </div>

        <!-- Serie -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-44">
          <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.VELOCITY_INTRODUCTION.SERIE_PLACEHOLDER' | translate }}</mat-label>
          <mat-select [formField]="selectorForm.serie" (selectionChange)="onSerieSelected($event.value)">
            @for (opt of serieOptions(); track opt.value) {
              <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <!-- Disparo -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-30">
          <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.VELOCITY_INTRODUCTION.DISPARO_PLACEHOLDER' | translate }}</mat-label>
          <mat-select [formField]="selectorForm.disparo" (selectionChange)="onDisparoSelected($event.value)">
            @for (opt of disparoOptions(); track opt.value) {
              <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <!-- Disparo actual -->
        <button mat-flat-button color="primary" type="button" (click)="setCurrentShot()">
          {{ 'TRIAL_EXECUTION.WIDGETS.VELOCITY_INTRODUCTION.CURRENT_SHOT_BTN' | translate }}
        </button>

        <div class="flex-1"></div>

        <inta-shot-edit-button [lock]="shotLock" />

        <!-- Estado del disparo -->
        <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 self-start" [class]="estadoClass()">
          {{ estadoLabel() }}
        </span>
      </div>

      <!-- Divider -->
      <div class=""></div>

      <!-- ── Body ────────────────────────────────────────────────────────── -->
      <div
        intaFormTouch
        class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2 min-h-0 items-end"
        [intaReadonlyContent]="readOnly()"
        #touch="intaFormTouch"
      >
        <!-- Row 1 -->

        <!-- Radar / Antena (selector único con combinaciones del equipo seleccionado) -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full col-span-2">
          <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.VELOCITY_INTRODUCTION.RADAR_ANTENA_LABEL' | translate }}</mat-label>
          <mat-select
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.VELOCITY_INTRODUCTION.RADAR_ANTENA_PLACEHOLDER' | translate"
            [formField]="dataForm.radarAntena"
            (selectionChange)="onEquipmentSelected($event.value)"
          >
            @for (opt of radarAntenaOptions(); track opt.value) {
              <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <!-- Velocidad -->
        <ui-input-select
          [label]="'TRIAL_EXECUTION.WIDGETS.VELOCITY_INTRODUCTION.VELOCIDAD_LABEL' | translate"
          [opciones]="msOptions"
          [placeholder]="'TRIAL_EXECUTION.WIDGETS.VELOCITY_INTRODUCTION.VELOCIDAD_PLACEHOLDER' | translate"
          [value]="velocidadField()"
          [readOnly]="readOnly()"
          (valueChange)="onVelocityChange($event)"
        >
          <input inputSelectInput libLocalDecimal [decimals]="2" />
        </ui-input-select>

        <!-- Observaciones (spans 2 rows) -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full row-span-2 h-full">
          <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.VELOCITY_INTRODUCTION.OBSERVACIONES_LABEL' | translate }}</mat-label>
          <textarea
            matInput
            rows="4"
            class="!resize-none"
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.VELOCITY_INTRODUCTION.OBSERVACIONES_PLACEHOLDER' | translate"
            [disabled]="readOnly()"
            [value]="observacionesField() ?? ''"
            (input)="onObservationsChange($any($event.target).value || null)"
          ></textarea>
        </mat-form-field>

        <!-- Row 2 -->

        <!-- Incert. Software -->
        <ui-input-select
          [label]="'TRIAL_EXECUTION.WIDGETS.VELOCITY_INTRODUCTION.INCERT_SOFTWARE_LABEL' | translate"
          [opciones]="msOptions"
          [placeholder]="'TRIAL_EXECUTION.WIDGETS.VELOCITY_INTRODUCTION.VELOCIDAD_PLACEHOLDER' | translate"
          [value]="incertidumbreSoftwareField()"
          [readOnly]="readOnly()"
          (valueChange)="onSoftwareUncertaintyChange($event)"
        >
          <input inputSelectInput libLocalDecimal [decimals]="2" />
        </ui-input-select>

        <!-- Pérdida -->
        <ui-input-select
          [label]="'TRIAL_EXECUTION.WIDGETS.VELOCITY_INTRODUCTION.PERDIDA_LABEL' | translate"
          [opciones]="msOptions"
          [placeholder]="'TRIAL_EXECUTION.WIDGETS.VELOCITY_INTRODUCTION.PERDIDA_PLACEHOLDER' | translate"
          [value]="perdidaField()"
          [readOnly]="readOnly()"
          (valueChange)="onVelocityLossChange($event)"
        >
          <input inputSelectInput libLocalDecimal [decimals]="2" />
        </ui-input-select>

        <!-- Cadencia -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full">
          <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.VELOCITY_INTRODUCTION.CADENCIA_LABEL' | translate }}</mat-label>
          <input
            matInput
            type="number"
            libLocalDecimal
            class="tabular-nums"
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.VELOCITY_INTRODUCTION.CADENCIA_PLACEHOLDER' | translate"
            [disabled]="readOnly()"
            [value]="cadenciaNumeric()"
            (input)="onCadenciaChange($any($event.target).value)"
          />
          <span matSuffix class="pr-4 text-sm text-gray-700">{{ cadenceUnitLabel() }}</span>
        </mat-form-field>
      </div>
    </div>
  `,
  encapsulation: ViewEncapsulation.None,
})
export class VelocityIntroduction extends BaseFormWidgetComponent {
  readonly widgetId = input.required<string>();
  override readonly widgetStateService = inject(WidgetStateService);
  readonly #store = inject(ExecutionStore, { skipSelf: true });
  readonly #shotVelocitiesService = inject(ShotVelocitiesService);
  readonly #equipmentSelectionService = inject(EquipmentSelectionService);
  readonly #trialShots = injectTrialShots();
  readonly #selectionKey = computed(() =>
    shotSelectionKey(this.selectorFormModel().serie, this.selectorFormModel().disparo),
  );
  readonly #selectionGuard = createSelectionGuard(() => this.#selectionKey());
  readonly #lastLoadedActiveSelection = signal<string | null>(null);
  readonly #itemsByCategory = signal<Record<string, Array<{ id: string; label: string }>>>({});
  readonly #initialVelocityEquipments = injectInitialVelocityEquipments();
  readonly #activeEquipmentValue = signal<string | null>(
    buildRadarAntenaCombinedValue(
      this.#store.velocityIntroduction().radarDoppler,
      this.#store.velocityIntroduction().antena,
    ),
  );

  constructor() {
    super();

    // Cargar items de radar y antena desde la API para construir las opciones combinadas
    this.#equipmentSelectionService
      ?.loadEquipmentItemsByCategories?.([EquipmentTypeEnum.DOPPLER_RADAR, EquipmentTypeEnum.ANTENNA])
      ?.then((result) => this.#itemsByCategory.set(result));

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
        this.#setSelection(activeSerieId, activeShotId);
        this.#lastLoadedActiveSelection.set(selectionKey);
      });
    });
  }

  // ── Unit options ───────────────────────────────────────────────────────────
  protected readonly msOptions = [
    { value: MeasureUnitEnum.M_S, label: MEASURE_UNIT_LABELS[MeasureUnitEnum.M_S] },
    { value: MeasureUnitEnum.KM_H, label: MEASURE_UNIT_LABELS[MeasureUnitEnum.KM_H] },
  ];
  protected readonly cadenceUnitLabel = computed(
    () => MEASURE_UNIT_LABELS[this.#store.velocityIntroduction().cadenciaUnit || CadenceUnitEnum.SPM],
  );
  protected readonly softwareUncertaintyUnitLabel = computed(
    () => MEASURE_UNIT_LABELS[this.#store.velocityIntroduction().incertidumbreSoftwareUnit || SpeedUnitEnum.M_S],
  );

  // ── Options from store ─────────────────────────────────────────────────────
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

  /**
   * Opciones combinadas Radar / Antena: equipos emparejados por configuración de origen.
   * Formato de valor: "radarId|antennaId"
   */
  protected readonly radarAntenaOptions = computed(() => {
    const { serie, disparo } = this.selectorFormModel();
    if (!serie || !disparo) return [];

    const selections = this.#initialVelocityEquipments().filter(
      (selection) => selection.seriesIds?.includes(serie) && selection.shotIds?.includes(disparo),
    );
    const itemsByCategory = this.#itemsByCategory();
    const radares = selections
      .filter((selection) => selection.categoryId === EquipmentTypeEnum.DOPPLER_RADAR)
      .map((selection) => {
        const itemId = String(selection.equipmentItemId);
        return (itemsByCategory[EquipmentTypeEnum.DOPPLER_RADAR] ?? []).find((item) => item.id === itemId) ?? null;
      });
    const antenas = selections
      .filter((selection) => selection.categoryId === EquipmentTypeEnum.ANTENNA)
      .map((selection) => {
        const itemId = String(selection.equipmentItemId);
        return (itemsByCategory[EquipmentTypeEnum.ANTENNA] ?? []).find((item) => item.id === itemId) ?? null;
      });
    const result: Array<{ value: string; label: string }> = [];
    for (const [radar, antena] of zipEquipmentSelectionRows([radares, antenas])) {
      if (!radar || !antena) continue;
      const value = buildRadarAntenaCombinedValue(radar.id, antena.id);
      if (!value) continue;
      result.push({ value, label: `${radar.label} / ${antena.label}` });
    }

    const configurations = this.#getCurrentShotConfigurations();
    const configuredOptions = configurations.flatMap((configuration) => {
      const radarId =
        configuration.radarDopplerId === undefined || configuration.radarDopplerId === null
          ? null
          : String(configuration.radarDopplerId);
      const antennaId =
        configuration.antennaId === undefined || configuration.antennaId === null
          ? null
          : String(configuration.antennaId);
      const value = buildRadarAntenaCombinedValue(radarId, antennaId);
      if (!value) return [];

      const radarLabel =
        (itemsByCategory[EquipmentTypeEnum.DOPPLER_RADAR] ?? []).find((item) => item.id === radarId)?.label ?? radarId;
      const antennaLabel =
        (itemsByCategory[EquipmentTypeEnum.ANTENNA] ?? []).find((item) => item.id === antennaId)?.label ?? antennaId;
      return [{ value, label: `${radarLabel} / ${antennaLabel}` }];
    });

    return uniqueEquipmentSelectorOptions([...configuredOptions, ...result]);
  });

  protected readonly selectedSeriesProgress = computed(() => {
    const selectedSerie = this.selectorFormModel().serie;
    return selectedSerie
      ? (this.#store.executionProgress()?.series.find((serie) => serie.seriesId === selectedSerie) ?? null)
      : null;
  });

  protected readonly selectedShotProgress = computed(() => {
    const selectedShot = this.selectorFormModel().disparo;
    const series = this.selectedSeriesProgress();
    return selectedShot ? (series?.shots.find((shot) => shot.shotId === selectedShot) ?? null) : null;
  });

  protected readonly shotLock = injectShotFormLock(() => ({
    serie: this.selectorFormModel().serie,
    disparo: this.selectorFormModel().disparo,
  }));

  protected readonly isCurrentShot = this.shotLock.isCurrentShot;
  protected readonly isUnexecutedShot = this.shotLock.isUnexecutedShot;
  protected readonly isHistoricalFiredShot = this.shotLock.isHistoricalFiredShot;
  protected readonly historicalEditEnabled = this.shotLock.historicalEditEnabled;
  protected readonly canEnableHistoricalEdit = this.shotLock.canEnableHistoricalEdit;
  protected readonly readOnly = this.shotLock.readOnly;

  // ── Read-only: incertidumbre del software ─────────────────────────────────
  protected readonly incertidumbreSoftwareField = signal<InputFieldValue>(
    numToField(
      this.#store.velocityIntroduction().incertidumbreSoftware,
      this.#store.velocityIntroduction().incertidumbreSoftwareUnit || SpeedUnitEnum.M_S,
    ),
  );

  // ── Estado del disparo ─────────────────────────────────────────────────────
  protected readonly estadoDisparo = computed(() => {
    if (this.#store.isExecutionStarted && !this.#store.isExecutionStarted()) {
      return 'PENDIENTE';
    }
    return this.isCurrentShot()
      ? 'EN_CURSO'
      : mapShotStatusToEstadoDisparo(
          this.selectedShotProgress()?.status,
          this.#store.velocityIntroduction().estadoDisparo,
        );
  });

  protected readonly estadoLabel = computed(() => mapSelectedShotStatusLabel(this.estadoDisparo()));
  protected readonly estadoClass = computed(() => mapSelectedShotStatusClass(this.estadoDisparo()));

  // ── Form models ────────────────────────────────────────────────────────────
  protected readonly selectorFormModel = signal<SelectorFormModel>({
    serie: this.#store.velocityIntroduction().serie,
    disparo: this.#store.velocityIntroduction().disparo,
  });
  protected readonly selectorForm = form(this.selectorFormModel);

  protected readonly dataFormModel = signal<DataFormModel>({
    radarAntena: buildRadarAntenaCombinedValue(
      this.#store.velocityIntroduction().radarDoppler,
      this.#store.velocityIntroduction().antena,
    ),
  });
  protected readonly dataForm = form(this.dataFormModel, (path) => {
    disabled(path.radarAntena, () => this.readOnly());
  });

  // ── Plain signals ──────────────────────────────────────────────────────────
  protected readonly velocidadField = signal<InputFieldValue>(
    numToField(this.#store.velocityIntroduction().velocidad, MeasureUnitEnum.M_S),
  );
  protected readonly perdidaField = signal<InputFieldValue>(
    numToField(this.#store.velocityIntroduction().perdida, MeasureUnitEnum.M_S),
  );
  protected readonly cadenciaField = signal<InputFieldValue>(
    numToField(this.#store.velocityIntroduction().cadencia, MeasureUnitEnum.SPM),
  );
  protected readonly cadenciaNumeric = computed<number | null>(() => parseNum(this.cadenciaField()));
  protected readonly observacionesField = signal<string | null>(this.#store.velocityIntroduction().observaciones);

  // ── Dirty state comparado contra snapshots remotos por disparo ─────────────
  protected readonly currentConfigurationsByShot = computed(() => {
    const configurations = { ...this.#store.velocityIntroductionConfigurationsByShot() };
    const { serie, disparo } = this.selectorFormModel();
    const item = this.#buildCurrentConfiguration();
    if (serie && disparo && item) {
      const key = this.#shotKey(serie, disparo);
      configurations[key] = this.#upsertConfiguration(configurations[key] ?? [], item);
    }
    return configurations;
  });

  protected readonly isDirty = computed(() => {
    const baseline = this.#store.velocityIntroductionBaselineByShot();
    return Object.entries(this.currentConfigurationsByShot()).some(
      ([key, configurations]) => Object.hasOwn(baseline, key) && !deepEqual(configurations, baseline[key]),
    );
  });

  // ── FormWidget implementation ──────────────────────────────────────────────
  protected readonly touchRef = viewChild('touch', { read: FormTouchDirective });

  readonly formState: Signal<WidgetFormState> = computed(() => ({
    widgetId: this.widgetId(),
    dirty: this.isDirty(),
    touched: this.touchRef()?.touched() ?? false,
    valid: this.selectorForm().valid() && this.dataForm().valid(),
    hasChanges: this.isDirty(),
  }));

  onSerieSelected(serie: string | null): void {
    this.#persistCurrentConfiguration();
    this.selectorFormModel.update((current) => ({ ...current, serie }));
    this.#setSelection(serie, this.disparoOptions()[0]?.value ?? null);
  }

  onDisparoSelected(disparo: string | null): void {
    this.#persistCurrentConfiguration();
    const current = this.selectorFormModel();
    this.selectorFormModel.set({
      ...current,
      disparo,
    });

    this.#syncSelectionToStore(current.serie, disparo);
    void this.#loadSelectedShotData();
  }

  setCurrentShot(): void {
    const serie = this.#store.activeSerieId() ?? this.selectorFormModel().serie;
    const disparo = this.#store.activeShotId() ?? this.selectorFormModel().disparo;

    this.#persistCurrentConfiguration();
    this.#setSelection(serie, disparo);
  }

  #setSelection(serie: string | null, disparo: string | null): void {
    this.selectorFormModel.update((m) => ({
      ...m,
      serie,
      disparo,
    }));

    this.#syncSelectionToStore(serie, disparo);
    void this.#loadSelectedShotData();
  }

  onCadenciaChange(value: string): void {
    const trimmed = value?.trim();
    this.cadenciaField.set(trimmed ? { value: trimmed, unit: CadenceUnitEnum.SPM } : null);
    this.#persistCurrentConfiguration();
  }

  onEquipmentSelected(value: string | null): void {
    this.#persistCurrentConfiguration();
    this.#activeEquipmentValue.set(value);
    this.dataFormModel.set({ radarAntena: value });
    this.#applySelectedConfiguration(this.#getCurrentShotConfigurations(), value);
  }

  onVelocityChange(value: InputFieldValue): void {
    this.velocidadField.set(value);
    this.#persistCurrentConfiguration();
  }

  onSoftwareUncertaintyChange(value: InputFieldValue): void {
    this.incertidumbreSoftwareField.set(value);
    this.#persistCurrentConfiguration();
  }

  onVelocityLossChange(value: InputFieldValue): void {
    this.perdidaField.set(value);
    this.#persistCurrentConfiguration();
  }

  onObservationsChange(value: string | null): void {
    this.observacionesField.set(value);
    this.#persistCurrentConfiguration();
  }

  enableHistoricalEdit(): void {
    this.shotLock.enableHistoricalEdit();
  }

  resetForm(): void {
    const { serie, disparo } = this.selectorFormModel();
    if (!serie || !disparo) return;
    const key = this.#shotKey(serie, disparo);
    const baseline = this.#store.velocityIntroductionBaselineByShot()[key] ?? [];
    this.#store.setVelocityIntroductionConfigurations(serie, disparo, baseline);
    this.#applySelectedConfiguration(baseline, this.#activeEquipmentValue());
  }

  async saveForm(): Promise<void> {
    if (this.readOnly()) {
      return;
    }

    this.#persistCurrentConfiguration();
    const fireTrialId = this.#store.fireTrialId();
    if (!fireTrialId) return;

    const baseline = this.#store.velocityIntroductionBaselineByShot();
    const dirtyShots = Object.entries(this.currentConfigurationsByShot()).filter(
      ([key, configurations]) => Object.hasOwn(baseline, key) && !deepEqual(configurations, baseline[key]),
    );

    for (const [key, configurations] of dirtyShots) {
      const selection = this.#selectionFromKey(key);
      if (!selection) continue;

      try {
        const response = await this.#shotVelocitiesService.updateShotVelocity(
          fireTrialId,
          selection.serie,
          selection.disparo,
          configurations,
        );
        this.#store.setVelocityIntroductionSavedConfigurations(selection.serie, selection.disparo, response.velocities);
      } catch (error) {
        console.error('Failed to save shot velocity', error);
        throw error;
      }
    }

    const currentItem = this.#buildCurrentConfiguration();
    if (currentItem) {
      this.#store.updateVelocityIntroduction(
        mapVelocityItemToState(
          currentItem,
          this.selectorFormModel().serie,
          this.selectorFormModel().disparo,
          this.estadoDisparo(),
        ),
      );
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

    const cached = this.#store.getVelocityIntroductionConfigurations(serie, disparo);
    if (cached !== null) {
      this.#applySelectedConfiguration(cached, this.#activeEquipmentValue(), true);
      return;
    }

    try {
      const response = await this.#shotVelocitiesService.fetchShotVelocities(fireTrialId, serie, disparo);
      if (!ticket.isFresh(selectionKey)) {
        return;
      }
      this.#store.cacheVelocityIntroductionConfigurations(serie, disparo, response.velocities ?? []);
      const configurations = this.#store.getVelocityIntroductionConfigurations(serie, disparo) ?? [];
      this.#applySelectedConfiguration(configurations, this.#activeEquipmentValue(), true);
    } catch {
      if (!ticket.isFresh(selectionKey)) {
        return;
      }
      this.#store.setVelocityIntroductionBaseline(serie, disparo, []);
      this.#applySelectedConfiguration([], this.#activeEquipmentValue());
    }
  }

  #syncSelectionToStore(serie: string | null, disparo: string | null): void {
    this.#store.updateVelocityIntroduction({
      serie,
      disparo,
      estadoDisparo: this.estadoDisparo(),
    });
  }

  #shotKey(serie: string, disparo: string): string {
    return JSON.stringify([serie, disparo]);
  }

  #selectionFromKey(key: string): { serie: string; disparo: string } | null {
    try {
      const parsed: unknown = JSON.parse(key);
      if (
        Array.isArray(parsed) &&
        parsed.length === 2 &&
        typeof parsed[0] === 'string' &&
        typeof parsed[1] === 'string'
      ) {
        return { serie: parsed[0], disparo: parsed[1] };
      }
    } catch {
      return null;
    }
    return null;
  }

  #getCurrentShotConfigurations(): ShotVelocityItem[] {
    const { serie, disparo } = this.selectorFormModel();
    return serie && disparo ? (this.#store.getVelocityIntroductionConfigurations(serie, disparo) ?? []) : [];
  }

  #buildCurrentConfiguration(): ShotVelocityItem | null {
    const radarAntena = this.#activeEquipmentValue();
    if (!radarAntena) return null;

    const item = mapVelocityFormToRequest({
      radarAntena,
      initialVelocity: parseNum(this.velocidadField()),
      initialVelocityUnit: (this.velocidadField()?.unit as SpeedUnitEnum) || SpeedUnitEnum.M_S,
      softwareUncertainty: parseNum(this.incertidumbreSoftwareField()),
      softwareUncertaintyUnit: (this.incertidumbreSoftwareField()?.unit as SpeedUnitEnum) || SpeedUnitEnum.M_S,
      velocityLoss: parseNum(this.perdidaField()),
      velocityLossUnit: (this.perdidaField()?.unit as SpeedUnitEnum) || SpeedUnitEnum.M_S,
      cadence: parseNum(this.cadenciaField()),
      cadenceUnit: (this.cadenciaField()?.unit as CadenceUnitEnum) || CadenceUnitEnum.SPM,
      observations: this.observacionesField(),
    })[0];

    if (
      item?.radarDopplerId === undefined ||
      item.radarDopplerId === null ||
      item.antennaId === undefined ||
      item.antennaId === null
    ) {
      return null;
    }

    const { serie, disparo } = this.selectorFormModel();
    const existing =
      serie && disparo
        ? this.#getCurrentShotConfigurations().some(
            (configuration) =>
              configuration.radarDopplerId === item.radarDopplerId && configuration.antennaId === item.antennaId,
          )
        : false;
    const hasValues =
      item.initialVelocity !== null ||
      item.softwareUncertainty !== null ||
      item.velocityLoss !== null ||
      item.cadence !== null ||
      Boolean(item.observations);

    return existing || hasValues ? item : null;
  }

  #upsertConfiguration(configurations: ShotVelocityItem[], item: ShotVelocityItem): ShotVelocityItem[] {
    const index = configurations.findIndex(
      (configuration) =>
        configuration.radarDopplerId === item.radarDopplerId && configuration.antennaId === item.antennaId,
    );
    if (index === -1) return [...configurations, item];
    return configurations.map((configuration, currentIndex) => (currentIndex === index ? item : configuration));
  }

  #persistCurrentConfiguration(): void {
    const { serie, disparo } = this.selectorFormModel();
    const item = this.#buildCurrentConfiguration();
    if (!serie || !disparo || !item) return;

    this.#store.upsertVelocityIntroductionConfiguration(serie, disparo, item);
  }

  #applySelectedConfiguration(
    configurations: ShotVelocityItem[],
    requestedEquipment: string | null,
    selectFirstWhenMissing = false,
  ): void {
    const { serie, disparo } = this.selectorFormModel();
    const selectedConfiguration =
      configurations.find(
        (item) =>
          buildRadarAntenaCombinedValue(
            item.radarDopplerId === undefined || item.radarDopplerId === null ? null : String(item.radarDopplerId),
            item.antennaId === undefined || item.antennaId === null ? null : String(item.antennaId),
          ) === requestedEquipment,
      ) ?? (selectFirstWhenMissing ? configurations[0] : undefined);
    const equipmentValue = selectedConfiguration
      ? buildRadarAntenaCombinedValue(
          selectedConfiguration.radarDopplerId === undefined || selectedConfiguration.radarDopplerId === null
            ? null
            : String(selectedConfiguration.radarDopplerId),
          selectedConfiguration.antennaId === undefined || selectedConfiguration.antennaId === null
            ? null
            : String(selectedConfiguration.antennaId),
        )
      : requestedEquipment;
    const equipmentIds = splitRadarAntenaCombinedValue(equipmentValue);
    const nextState = mapVelocityItemToState(selectedConfiguration, serie, disparo, this.estadoDisparo(), {
      radarDoppler: equipmentIds.radarId,
      antena: equipmentIds.antennaId,
    });

    this.#activeEquipmentValue.set(equipmentValue);
    this.dataFormModel.set({ radarAntena: equipmentValue });
    this.#store.updateVelocityIntroduction(nextState);
    this.velocidadField.set(numToField(nextState.velocidad ?? null, nextState.velocidadUnit || SpeedUnitEnum.M_S));
    this.incertidumbreSoftwareField.set(
      numToField(nextState.incertidumbreSoftware ?? null, nextState.incertidumbreSoftwareUnit || SpeedUnitEnum.M_S),
    );
    this.perdidaField.set(numToField(nextState.perdida ?? null, nextState.perdidaUnit || SpeedUnitEnum.M_S));
    this.cadenciaField.set(numToField(nextState.cadencia ?? null, nextState.cadenciaUnit || CadenceUnitEnum.SPM));
    this.observacionesField.set(nextState.observaciones ?? null);
  }
}
