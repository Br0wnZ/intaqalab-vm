import type { Signal } from '@angular/core';
import { Component, ViewEncapsulation, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { injectTrialShots } from '@intaqalab/data-access-planning';
import { InputSelect, IntaIconComponent, SoundLevelMeterInput, type SoundLevelMeterValue } from '@intaqalab/ui';
import { deepEqual } from '@intaqalab/utils';
import { TranslatePipe } from '@ngx-translate/core';

import type { AcousticLevelIntroductionState } from '../../../+state/execution-state.models';
import { ExecutionStore } from '../../../+state/execution.store';
import { ShotAcousticLevelService } from '../../../data-access';
import { ReadonlyContentDirective } from '../../directives/readonly-content.directive';
import type { WidgetFormState } from '../../models/execution-grid.models';
import type { ShotAcousticLevel, ShotAcousticLevelResponse } from '../../models/shot-acoustic-level.models';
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
import { injectAcousticLevelEquipments } from './inject-acoustic-level-equipments';

type InputFieldValue = { value: string; unit: string } | null;

interface SelectorFormModel {
  serie: string | null;
  disparo: string | null;
}

interface DataFormModel {
  equipo: string | null;
}

@Component({
  selector: 'inta-acoustic-level-introduction',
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
    InputSelect,
    IntaIconComponent,
    SoundLevelMeterInput,
  ],
  template: `
    <div class="h-full rounded-2xl bg-white p-3 flex flex-col gap-2">
      <!-- ── Header ──────────────────────────────────────────────────────── -->
      <div class="flex items-center gap-2 shrink-0 flex-nowrap overflow-hidden pt-2">
        <!-- Icon + Title -->
        <div class="flex items-center gap-1.5 shrink-0">
          <ui-inta-icon name="edit_line" color="var(--inta-button)" />
          <h3 class="text-sm font-semibold text-gray-700 leading-tight whitespace-nowrap">
            {{ 'TRIAL_EXECUTION.WIDGETS.ACOUSTIC_LEVEL_INTRODUCTION.TITLE' | translate }}
          </h3>
        </div>

        <!-- Serie -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-28 shrink-0">
          <mat-label>
            {{ 'TRIAL_EXECUTION.WIDGETS.ACOUSTIC_LEVEL_INTRODUCTION.SERIE_PLACEHOLDER' | translate }}
          </mat-label>
          <mat-select [formField]="selectorForm.serie" (selectionChange)="onSerieSelected($event.value)">
            @for (opt of serieOptions(); track opt.value) {
              <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <!-- Disparo -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-20 shrink-0">
          <mat-label>
            {{ 'TRIAL_EXECUTION.WIDGETS.ACOUSTIC_LEVEL_INTRODUCTION.DISPARO_PLACEHOLDER' | translate }}
          </mat-label>
          <mat-select [formField]="selectorForm.disparo" (selectionChange)="onDisparoSelected($event.value)">
            @for (opt of disparoOptions(); track opt.value) {
              <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <!-- Disparo actual -->
        <button mat-flat-button color="primary" type="button" class="shrink-0 h-9 text-sm" (click)="setCurrentShot()">
          {{ 'TRIAL_EXECUTION.WIDGETS.ACOUSTIC_LEVEL_INTRODUCTION.CURRENT_SHOT_BTN' | translate }}
        </button>

        <div class="flex-1 min-w-0"></div>

        <inta-shot-edit-button [lock]="shotLock" />

        <!-- Estado del disparo -->
        <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 self-start" [class]="estadoClass()">
          {{ estadoLabel() }}
        </span>
      </div>

      <!-- ── Body ────────────────────────────────────────────────────────── -->
      <div
        class="flex-1 grid grid-cols-4 gap-x-3 gap-y-2 mt-2 items-start content-start min-h-0 overflow-hidden"
        [intaReadonlyContent]="shotLock.readOnly()"
      >
        <!-- Row 1: Equipo, Distancia, Nivel, Observaciones (row-span-2) -->

        <!-- Equipo (Sonómetro) -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full mt-2">
          <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.ACOUSTIC_LEVEL_INTRODUCTION.EQUIPO_LABEL' | translate }}</mat-label>
          <mat-select
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.ACOUSTIC_LEVEL_INTRODUCTION.EQUIPO_PLACEHOLDER' | translate"
            [formField]="dataForm.equipo"
            (selectionChange)="onEquipmentSelected($event.value)"
          >
            @for (opt of equipoOptions(); track opt.value) {
              <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <!-- Distancia sonómetro-boca -->
        <ui-input-select
          subscriptSizing="dynamic"
          class="mt-2"
          [label]="'TRIAL_EXECUTION.WIDGETS.ACOUSTIC_LEVEL_INTRODUCTION.DISTANCIA_BOCA_LABEL' | translate"
          [opciones]="mOptions"
          [placeholder]="'TRIAL_EXECUTION.WIDGETS.ACOUSTIC_LEVEL_INTRODUCTION.DISTANCIA_BOCA_PLACEHOLDER' | translate"
          [value]="distanciaBocaField()"
          (valueChange)="onDistanceChange($event)"
        />

        <!-- Nivel acústico -->
        <ui-input-select
          class="mt-2"
          [label]="'TRIAL_EXECUTION.WIDGETS.ACOUSTIC_LEVEL_INTRODUCTION.NIVEL_ACUSTICO_LABEL' | translate"
          [opciones]="dbOptions"
          [placeholder]="'TRIAL_EXECUTION.WIDGETS.ACOUSTIC_LEVEL_INTRODUCTION.NIVEL_ACUSTICO_PLACEHOLDER' | translate"
          [value]="nivelAcusticoField()"
          (valueChange)="onAcousticLevelChange($event)"
        />

        <!-- Observaciones (spans 2 rows) -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full row-span-2 mt-2">
          <mat-label>
            {{ 'TRIAL_EXECUTION.WIDGETS.ACOUSTIC_LEVEL_INTRODUCTION.OBSERVACIONES_LABEL' | translate }}
          </mat-label>
          <textarea
            matInput
            rows="3"
            class="!resize-none"
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.ACOUSTIC_LEVEL_INTRODUCTION.OBSERVACIONES_PLACEHOLDER' | translate"
            [value]="observacionesField() ?? ''"
            (input)="onObservacionesInput($event)"
          ></textarea>
        </mat-form-field>

        <!-- Row 2: Posición Sonómetro (X, Y, Z) - ocupa 3 columnas -->
        <ui-sound-level-meter-input
          class="col-span-3 mt-2"
          [label]="'TRIAL_EXECUTION.WIDGETS.ACOUSTIC_LEVEL_INTRODUCTION.SONOMETRO_POSITION_LABEL' | translate"
          [xLabel]="'TRIAL_EXECUTION.WIDGETS.ACOUSTIC_LEVEL_INTRODUCTION.X_SONOMETRO_LABEL' | translate"
          [yLabel]="'TRIAL_EXECUTION.WIDGETS.ACOUSTIC_LEVEL_INTRODUCTION.Y_SONOMETRO_LABEL' | translate"
          [zLabel]="'TRIAL_EXECUTION.WIDGETS.ACOUSTIC_LEVEL_INTRODUCTION.Z_SONOMETRO_LABEL' | translate"
          [placeholder]="'0'"
          [unitOptions]="mOptions"
          [disabled]="readOnly()"
          [value]="sonometroPositionField()"
          (valueChange)="onPositionChange($event)"
        />
      </div>
    </div>
  `,
  encapsulation: ViewEncapsulation.None,
})
export class AcousticLevelIntroduction extends BaseFormWidgetComponent {
  readonly widgetId = input.required<string>();
  override readonly widgetStateService = inject(WidgetStateService);
  readonly #store = inject(ExecutionStore, { skipSelf: true });
  readonly #acousticLevelService = inject(ShotAcousticLevelService);

  readonly #trialShots = injectTrialShots();

  readonly #selectionKey = computed(() =>
    shotSelectionKey(this.selectorFormModel().serie, this.selectorFormModel().disparo),
  );
  readonly #selectionGuard = createSelectionGuard(() => this.#selectionKey());
  readonly #lastLoadedActiveSelection = signal<string | null>(null);
  readonly #activeEquipment = signal<string | null>(this.#store.acousticLevelIntroduction().equipo);
  readonly #activeShotSelection = signal({
    serie: this.#store.acousticLevelIntroduction().serie,
    disparo: this.#store.acousticLevelIntroduction().disparo,
  });
  readonly #acousticEquipments = injectAcousticLevelEquipments({
    seriesFilter: () => this.selectorFormModel().serie,
    shotFilter: () => this.selectorFormModel().disparo,
  });

  // ── Unit options ───────────────────────────────────────────────────────────
  protected readonly mOptions = [{ value: 'm', label: 'm' }];
  protected readonly dbOptions = [{ value: 'db', label: 'db' }];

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
  protected readonly equipoOptions = this.#acousticEquipments.options;

  // ── ReadOnly State ─────────────────────────────────────────────────────────
  protected readonly readOnly = computed(() => this.#store.isTrialReadOnly());

  // ── Estado del disparo ─────────────────────────────────────────────────────
  protected readonly estadoDisparo = computed(() =>
    mapSelectedShotStatus(
      this.#store.executionProgress(),
      this.selectorFormModel().serie,
      this.selectorFormModel().disparo,
      this.#store.activeSerieId(),
      this.#store.activeShotId(),
      this.#store.acousticLevelIntroduction().estadoDisparo,
      this.#store.isExecutionStarted(),
    ),
  );

  protected readonly estadoLabel = computed(() => mapSelectedShotStatusLabel(this.estadoDisparo()));
  protected readonly estadoClass = computed(() => mapSelectedShotStatusClass(this.estadoDisparo()));

  // ── Form models ────────────────────────────────────────────────────
  protected readonly selectorFormModel = signal<SelectorFormModel>({
    serie: this.#store.acousticLevelIntroduction().serie,
    disparo: this.#store.acousticLevelIntroduction().disparo,
  });
  protected readonly selectorForm = form(this.selectorFormModel);
  protected readonly shotLock = injectShotFormLock(() => ({
    serie: this.selectorFormModel().serie,
    disparo: this.selectorFormModel().disparo,
  }));

  protected readonly dataFormModel = signal<DataFormModel>({
    equipo: this.#store.acousticLevelIntroduction().equipo,
  });
  protected readonly dataForm = form(this.dataFormModel);

  // ── Plain signals ──────────────────────────────────────────────────────────
  protected readonly distanciaBocaField = signal<InputFieldValue>(
    this.#numToField(this.#store.acousticLevelIntroduction().distanciaSonometroBoca, 'm'),
  );
  protected readonly nivelAcusticoField = signal<InputFieldValue>(
    this.#numToField(this.#store.acousticLevelIntroduction().nivelAcustico, 'db'),
  );
  protected readonly sonometroPositionField = signal<SoundLevelMeterValue | null>({
    x: this.#store.acousticLevelIntroduction().xSonometro,
    y: this.#store.acousticLevelIntroduction().ySonometro,
    z: this.#store.acousticLevelIntroduction().zSonometro,
    unit: 'm',
  });
  protected readonly observacionesField = signal<string | null>(this.#store.acousticLevelIntroduction().observaciones);

  readonly #currentEquipmentKey = computed(() => {
    const { serie, disparo } = this.#activeShotSelection();
    const equipo = this.#activeEquipment();
    return serie && disparo && equipo ? this.#equipmentDraftKey(serie, disparo, equipo) : null;
  });

  protected readonly isDirty = computed(() => {
    const key = this.#currentEquipmentKey();
    if (!key) return false;
    const entry = this.#store.acousticLevelEquipmentDrafts()[key];
    return !deepEqual(this.#currentConfiguration(), this.#normalizeConfiguration(entry?.baseline, null));
  });

  // ── FormWidget implementation ──────────────────────────────────────────────
  readonly formState: Signal<WidgetFormState> = computed(() => ({
    widgetId: this.widgetId(),
    dirty: this.isDirty(),
    touched: this.isDirty(),
    valid: this.selectorForm().valid() && this.dataForm().valid(),
    hasChanges: this.isDirty(),
  }));

  constructor() {
    super();

    effect(() => {
      const fireTrialId = this.#store.fireTrialId();
      const selection = resolveInitialShotSelection({
        seriesOptions: this.serieOptions() ?? [],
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
    this.#persistCurrentConfiguration();
    this.selectorFormModel.update((m) => ({ ...m, serie }));
    this.#setSelection(serie, this.disparoOptions()?.[0]?.value ?? null);
  }

  onDisparoSelected(disparo: string | null): void {
    this.#persistCurrentConfiguration();
    this.selectorFormModel.update((m) => ({ ...m, disparo }));
    this.#activeShotSelection.set({ serie: this.selectorFormModel().serie, disparo });
    this.#store.updateAcousticLevelIntroduction({ disparo });
    void this.#loadSelectedShotData();
  }

  onEquipmentSelected(equipo: string | null): void {
    this.#persistCurrentConfiguration();
    this.#activeEquipment.set(equipo);
    this.#applySelectedConfiguration(equipo, this.#findEquipmentDraft(equipo)?.draft);
  }

  onDistanceChange(value: InputFieldValue): void {
    this.distanciaBocaField.set(value);
    this.#persistCurrentConfiguration();
  }

  onAcousticLevelChange(value: InputFieldValue): void {
    this.nivelAcusticoField.set(value);
    this.#persistCurrentConfiguration();
  }

  onPositionChange(value: SoundLevelMeterValue | null): void {
    this.sonometroPositionField.set(value);
    this.#persistCurrentConfiguration();
  }

  onObservacionesInput(event: Event): void {
    const target = event.target as HTMLTextAreaElement | null;
    this.observacionesField.set(target?.value || null);
    this.#persistCurrentConfiguration();
  }

  #setSelection(serie: string | null, disparo: string | null): void {
    this.#persistCurrentConfiguration();
    this.selectorFormModel.update((m) => ({
      ...m,
      serie,
      disparo,
    }));
    this.#activeShotSelection.set({ serie, disparo });
    this.#store.updateAcousticLevelIntroduction({ serie, disparo });
    void this.#loadSelectedShotData();
  }

  async #loadSelectedShotData(): Promise<void> {
    const fireTrialId = this.#store.fireTrialId();
    const { serie, disparo } = this.selectorFormModel();
    const selectionKey = this.#selectionKey();
    const ticket = this.#selectionGuard.begin();

    if (!fireTrialId || !serie || !disparo) {
      return;
    }

    const cached = this.#findEquipmentDraft(this.#activeEquipment());
    if (cached) {
      this.#applySelectedConfiguration(this.#activeEquipment(), cached.draft);
      return;
    }

    try {
      const response = await this.#acousticLevelService.fetchShotAcousticLevel(fireTrialId, serie, disparo);
      if (!ticket.isFresh(selectionKey)) {
        return;
      }
      this.#applyRemoteShotData(response);
    } catch {
      if (!ticket.isFresh(selectionKey)) {
        return;
      }
      this.#applySelectedConfiguration(this.#activeEquipment(), undefined);
    }
  }

  #applyRemoteShotData(response: ShotAcousticLevelResponse): void {
    const data = response?.acousticLevelData;
    const equipo = data?.soundLevelMeterId ?? this.#activeEquipment();
    const remote: Partial<AcousticLevelIntroductionState> = data
      ? {
          equipo,
          xSonometro: data.soundLevelMeterX ?? null,
          ySonometro: data.soundLevelMeterY ?? null,
          zSonometro: data.soundLevelMeterZ ?? null,
          distanciaSonometroBoca: data.soundLevelMeterMuzzleDistance ?? null,
          nivelAcustico: data.acousticLevel ?? null,
          observaciones: data.observations ?? null,
        }
      : {};

    const { serie, disparo } = this.#activeShotSelection();
    if (equipo && serie && disparo && data) {
      this.#store.cacheAcousticLevelEquipmentDraft(this.#equipmentDraftKey(serie, disparo, equipo), remote);
    }
    const cached = this.#findEquipmentDraft(equipo);
    this.#activeEquipment.set(equipo);
    this.#applySelectedConfiguration(equipo, cached?.draft ?? remote);
  }

  setCurrentShot(): void {
    const { activeSerieId, activeShotId } = this.#store;
    const serie = activeSerieId() ?? this.selectorFormModel().serie;
    const disparo = activeShotId() ?? this.selectorFormModel().disparo;
    this.#setSelection(serie, disparo);
  }

  resetForm(): void {
    const stored = this.#store.acousticLevelIntroduction();
    this.#persistCurrentConfiguration();
    this.selectorFormModel.set({ serie: stored.serie, disparo: stored.disparo });
    this.#activeShotSelection.set({ serie: stored.serie, disparo: stored.disparo });
    this.#activeEquipment.set(stored.equipo);
    const baseline = this.#findEquipmentDraft(stored.equipo)?.baseline;
    this.#applySelectedConfiguration(stored.equipo, baseline ?? undefined);
    this.shotLock.lock();
  }

  async saveForm(): Promise<void> {
    if (this.shotLock.readOnly()) {
      return;
    }
    const { serie, disparo } = this.selectorFormModel();
    const equipo = this.#activeEquipment();
    const position = this.sonometroPositionField();
    const updates = this.#currentConfiguration();
    this.#persistCurrentConfiguration();
    this.#store.updateAcousticLevelIntroduction(updates);

    const fireTrialId = this.#store.fireTrialId();
    if (fireTrialId && serie && disparo) {
      const response = await this.#acousticLevelService.updateShotAcousticLevel(fireTrialId, serie, disparo, {
        soundLevelMeterId: equipo,
        soundLevelMeterX: position?.x ?? null,
        soundLevelMeterY: position?.y ?? null,
        soundLevelMeterZ: position?.z ?? null,
        soundLevelMeterMuzzleDistance: this.#parseNum(this.distanciaBocaField()),
        acousticLevel: this.#parseNum(this.nivelAcusticoField()),
        observations: this.observacionesField(),
      });
      const saved = response.acousticLevelData ? this.#mapRemoteAcousticData(response.acousticLevelData) : updates;
      const key = equipo ? this.#equipmentDraftKey(serie, disparo, equipo) : null;
      if (key) this.#store.saveAcousticLevelEquipmentDraft(key, saved);
      this.#applySelectedConfiguration(equipo, saved);
    }

    this.shotLock.lock();
  }

  // ── Public helper (used in template) ──────────────────────────────────────
  parseNum(raw: string): number | null {
    if (!raw || raw.trim() === '') return null;
    const n = parseFloat(raw);
    return isNaN(n) ? null : n;
  }

  // ── Private helpers ────────────────────────────────────────────────────────
  #numToField(value: number | null, unit: string): InputFieldValue {
    return value !== null ? { value: value.toString(), unit } : null;
  }

  #parseNum(field: InputFieldValue): number | null {
    if (!field) return null;
    const n = parseFloat(field.value);
    return isNaN(n) ? null : n;
  }

  #equipmentDraftKey(serie: string | null, disparo: string | null, equipo: string | null): string {
    return JSON.stringify([serie, disparo, equipo]);
  }

  #findEquipmentDraft(equipo: string | null) {
    const { serie, disparo } = this.#activeShotSelection();
    if (!serie || !disparo || !equipo) return null;
    return this.#store.acousticLevelEquipmentDrafts()[this.#equipmentDraftKey(serie, disparo, equipo)] ?? null;
  }

  #currentConfiguration(): Partial<AcousticLevelIntroductionState> {
    const position = this.sonometroPositionField();
    return {
      equipo: this.#activeEquipment(),
      xSonometro: position?.x ?? null,
      ySonometro: position?.y ?? null,
      zSonometro: position?.z ?? null,
      distanciaSonometroBoca: this.#parseNum(this.distanciaBocaField()),
      distanciaSonometroBocaUnit: this.distanciaBocaField()?.unit ?? 'm',
      nivelAcustico: this.#parseNum(this.nivelAcusticoField()),
      nivelAcusticoUnit: this.nivelAcusticoField()?.unit ?? 'db',
      observaciones: this.observacionesField(),
    };
  }

  #normalizeConfiguration(
    configuration: Partial<AcousticLevelIntroductionState> | null | undefined,
    equipo: string | null,
  ) {
    return {
      equipo: configuration?.equipo ?? equipo,
      xSonometro: configuration?.xSonometro ?? null,
      ySonometro: configuration?.ySonometro ?? null,
      zSonometro: configuration?.zSonometro ?? null,
      distanciaSonometroBoca: configuration?.distanciaSonometroBoca ?? null,
      distanciaSonometroBocaUnit: configuration?.distanciaSonometroBocaUnit ?? 'm',
      nivelAcustico: configuration?.nivelAcustico ?? null,
      nivelAcusticoUnit: configuration?.nivelAcusticoUnit ?? 'db',
      observaciones: configuration?.observaciones ?? null,
    };
  }

  #mapRemoteAcousticData(data: ShotAcousticLevel): Partial<AcousticLevelIntroductionState> {
    return {
      equipo: data.soundLevelMeterId ?? this.#activeEquipment(),
      xSonometro: data.soundLevelMeterX ?? null,
      ySonometro: data.soundLevelMeterY ?? null,
      zSonometro: data.soundLevelMeterZ ?? null,
      distanciaSonometroBoca: data.soundLevelMeterMuzzleDistance ?? null,
      distanciaSonometroBocaUnit: 'm',
      nivelAcustico: data.acousticLevel ?? null,
      nivelAcusticoUnit: 'db',
      observaciones: data.observations ?? null,
    };
  }

  #applySelectedConfiguration(
    equipo: string | null,
    configuration: Partial<AcousticLevelIntroductionState> | undefined,
  ): void {
    const normalized = this.#normalizeConfiguration(configuration, equipo);
    this.#activeEquipment.set(equipo);
    this.dataFormModel.set({ equipo });
    this.distanciaBocaField.set(
      this.#numToField(normalized.distanciaSonometroBoca, normalized.distanciaSonometroBocaUnit),
    );
    this.nivelAcusticoField.set(this.#numToField(normalized.nivelAcustico, normalized.nivelAcusticoUnit));
    this.sonometroPositionField.set({
      x: normalized.xSonometro,
      y: normalized.ySonometro,
      z: normalized.zSonometro,
      unit: 'm',
    });
    this.observacionesField.set(normalized.observaciones);
    this.#store.updateAcousticLevelIntroduction(normalized);
  }

  #persistCurrentConfiguration(): void {
    const key = this.#currentEquipmentKey();
    if (!key || !this.#activeEquipment()) return;
    this.#store.updateAcousticLevelEquipmentDraft(key, this.#currentConfiguration());
  }
}
