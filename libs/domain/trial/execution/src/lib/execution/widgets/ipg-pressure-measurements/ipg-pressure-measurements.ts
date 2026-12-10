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
import { FormField, apply, form } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { injectTrialShots } from '@intaqalab/data-access-planning';
import { MeasureUnitEnum } from '@intaqalab/models';
import { IntaIconComponent } from '@intaqalab/ui';
import {
  LocaleDecimalInputDirective,
  NoNegativeValuesDirective,
  createDirtyTracker,
  nonNegativeSchema,
} from '@intaqalab/utils';
import { TranslatePipe } from '@ngx-translate/core';

import { ExecutionStore } from '../../../+state/execution.store';
import { EquipmentSelectionService, ShotIpgPressuresService } from '../../../data-access';
import { EquipmentTypeEnum, type ShotIpgPressuresRequest, type WidgetFormState } from '../../models';
import type { ShotIpgPressures } from '../../models/shot-ipg-pressures.models';
import { WidgetStateService } from '../../services/widget-state.service';
import { BaseFormWidgetComponent } from '../base-widget.component';
import { FormTouchDirective } from '../directives/form-touch.directive';
import { uniqueEquipmentSelectorOptions, zipEquipmentSelectionRows } from '../utils/equipment-selector-options';
import { createSelectionGuard, shotSelectionKey } from '../utils/selection-guard';
import {
  buildDisparoOptions,
  mapPlanningSeriesToOptions,
  mapSelectedShotStatus,
  mapSelectedShotStatusClass,
  mapSelectedShotStatusLabel,
  resolveInitialShotSelection,
} from '../utils/selection-options';
import { injectInitialIpgPressureEquipments } from './inject-initial-ipg-pressure-equipments';

interface SelectorFormModel {
  serie: string | null;
  disparo: string | null;
}

interface DataFormModel {
  sensorIpg: string | null;
  micromodulo: string | null;
  pmax: number | null;
  observaciones: string;
}

@Component({
  selector: 'inta-medidas-presion-ipg',
  imports: [
    FormField,
    FormTouchDirective,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    TranslatePipe,
    IntaIconComponent,
    NoNegativeValuesDirective,
    LocaleDecimalInputDirective,
  ],
  template: `
    <div class="h-full rounded-2xl bg-white p-3 flex flex-col gap-2 overflow-auto">
      <!-- ── Header ──────────────────────────────────────────────────────── -->
      <div class="flex items-center gap-2 shrink-0 flex-nowrap pt-1">
        <!-- Icon + Title -->
        <div class="flex items-center gap-1.5 shrink-0">
          <ui-inta-icon [name]="'edit_line'" [color]="'var(--inta-button)'" />
          <h3 class="text-sm font-semibold text-gray-700 leading-tight whitespace-nowrap">
            {{ 'TRIAL_EXECUTION.WIDGETS.MEDIDAS_PRESION_IPG.TITLE' | translate }}
          </h3>
        </div>

        <!-- Serie -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-36 shrink-0">
          <mat-label>
            {{ 'TRIAL_EXECUTION.WIDGETS.MEDIDAS_PRESION_IPG.SERIE_PLACEHOLDER' | translate }}
          </mat-label>
          <mat-select
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.MEDIDAS_PRESION_IPG.SERIE_PLACEHOLDER' | translate"
            [formField]="selectorForm.serie"
            (selectionChange)="onSerieSelected($event.value)"
          >
            @for (opt of serieOptions(); track opt.value) {
              <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <!-- Disparo -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-28 shrink-0">
          <mat-label>
            {{ 'TRIAL_EXECUTION.WIDGETS.MEDIDAS_PRESION_IPG.DISPARO_PLACEHOLDER' | translate }}
          </mat-label>
          <mat-select
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.MEDIDAS_PRESION_IPG.DISPARO_PLACEHOLDER' | translate"
            [formField]="selectorForm.disparo"
            (selectionChange)="onDisparoSelected($event.value)"
          >
            @for (opt of disparoOptions(); track opt.value) {
              <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <!-- Disparo actual -->
        <button mat-flat-button color="primary" type="button" class="shrink-0 h-9 text-sm" (click)="setCurrentShot()">
          {{ 'TRIAL_EXECUTION.WIDGETS.MEDIDAS_PRESION_IPG.CURRENT_SHOT_BTN' | translate }}
        </button>

        <div class="flex-1 min-w-0"></div>

        <!-- Estado del disparo -->
        <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0" [class]="estadoClass()">
          {{ estadoLabel() }}
        </span>
      </div>

      <!-- ── Body ────────────────────────────────────────────────────────── -->
      <div
        intaFormTouch
        class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-start min-h-0 mt-4"
        #touch="intaFormTouch"
      >
        <!-- Par de equipo IPG -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full">
          <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MEDIDAS_PRESION_IPG.PAIR_LABEL' | translate }}</mat-label>
          <mat-select
            [value]="activePairValue()"
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.MEDIDAS_PRESION_IPG.PAIR_LABEL' | translate"
            (selectionChange)="onIpgPairSelected($event.value)"
          >
            @for (opt of ipgPairOptions(); track opt.value) {
              <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <!-- Pmax -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full">
          <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MEDIDAS_PRESION_IPG.PMAX_LABEL' | translate }}</mat-label>
          <input
            matInput
            type="number"
            libNoNegativeValues
            libLocalDecimal
            class="tabular-nums"
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.MEDIDAS_PRESION_IPG.PMAX_PLACEHOLDER' | translate"
            [formField]="dataForm.pmax"
          />
          <span matSuffix class="pr-3 text-sm text-gray-500 font-medium">
            {{ 'TRIAL_EXECUTION.WIDGETS.MEDIDAS_PRESION_IPG.PMAX_UNIT' | translate }}
          </span>
        </mat-form-field>

        <!-- Observaciones -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full">
          <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MEDIDAS_PRESION_IPG.OBSERVACIONES_LABEL' | translate }}</mat-label>
          <textarea
            matInput
            rows="2"
            class="!resize-none"
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.MEDIDAS_PRESION_IPG.OBSERVACIONES_PLACEHOLDER' | translate"
            [formField]="dataForm.observaciones"
          ></textarea>
        </mat-form-field>
      </div>
    </div>
  `,
  encapsulation: ViewEncapsulation.None,
})
export class IpgPressureMeasurements extends BaseFormWidgetComponent {
  readonly widgetId = input<string>('medidas-presion-ipg');
  override readonly widgetStateService = inject(WidgetStateService);
  readonly #store = inject(ExecutionStore);
  readonly #shotIpgPressuresService = inject(ShotIpgPressuresService);
  readonly #equipmentSelectionService = inject(EquipmentSelectionService);
  readonly #trialShots = injectTrialShots();

  readonly #lastLoadedActiveSelection = signal<string | null>(null);
  readonly #itemsByCategory = signal<Record<string, Array<{ id: string; label: string }>>>({});
  readonly #initialIpgEquipments = injectInitialIpgPressureEquipments();
  readonly #ipgPressureEntries = signal<ShotIpgPressures[]>([]);

  readonly #selectionKey = computed(() =>
    shotSelectionKey(this.selectorFormModel().serie, this.selectorFormModel().disparo),
  );
  readonly #selectionGuard = createSelectionGuard(() => this.#selectionKey());

  // ── Options: Series y Disparos ─────────────────────────────────────────────
  protected readonly serieOptions = computed(() =>
    mapPlanningSeriesToOptions(
      this.#trialShots.series() ?? this.#store.planningSeries(),
      this.#store.medidasPresionIpg().serieOptions,
    ),
  );

  protected readonly disparoOptions = computed(() =>
    buildDisparoOptions({
      selectedSerie: this.selectorFormModel().serie,
      executionProgress: this.#store.executionProgress(),
      planningSeries: this.#trialShots.series() ?? this.#store.planningSeries(),
      storedOptions: this.#store.medidasPresionIpg().disparoOptions,
    }),
  );

  // ── Selected shot status ───────────────────────────────────────────────────
  protected readonly selectedShotStatus = computed(() =>
    mapSelectedShotStatus(
      this.#store.executionProgress(),
      this.selectorFormModel().serie,
      this.selectorFormModel().disparo,
      this.#store.activeSerieId(),
      this.#store.activeShotId(),
      this.#store.medidasPresionIpg().estadoDisparo,
      this.#store.isExecutionStarted(),
    ),
  );

  protected readonly estadoLabel = computed(() => mapSelectedShotStatusLabel(this.selectedShotStatus()));
  protected readonly estadoClass = computed(() => {
    const raw = this.selectedShotStatus();
    if (raw === 'EN_CURSO') return 'bg-green-100 text-green-700';
    if (raw === 'PENDIENTE') return 'bg-amber-100 text-amber-700';
    if (raw === 'EJECUTADA') return 'bg-slate-100 text-slate-600';
    return mapSelectedShotStatusClass(raw);
  });

  // ── Equipment Options (Sensor IPG & Micromódulo) ───────────────────────────
  protected readonly ipgPairOptions = computed(() => {
    const { serie, disparo } = this.selectorFormModel();
    const assigned = this.#initialIpgEquipments().filter(
      (selection) =>
        (!selection.seriesIds?.length || Boolean(serie && selection.seriesIds.includes(serie))) &&
        (!selection.shotIds?.length || Boolean(disparo && selection.shotIds.includes(disparo))),
    );
    const sensorCatalog = this.#itemsByCategory()[EquipmentTypeEnum.IPG_SENSOR] ?? [];
    const micromoduleCatalog = this.#itemsByCategory()[EquipmentTypeEnum.MICROMODULE] ?? [];
    const sensors = assigned
      .filter((selection) => selection.categoryId === EquipmentTypeEnum.IPG_SENSOR)
      .map((selection) => {
        const id = String(selection.equipmentItemId);
        return sensorCatalog.find((item) => item.id === id) ?? { id, label: `Sensor IPG #${id}` };
      });
    const micromodules = assigned
      .filter((selection) => selection.categoryId === EquipmentTypeEnum.MICROMODULE)
      .map((selection) => {
        const id = String(selection.equipmentItemId);
        return micromoduleCatalog.find((item) => item.id === id) ?? { id, label: `Micromódulo #${id}` };
      });
    const assignedOptions = zipEquipmentSelectionRows([sensors, micromodules]).flatMap(([sensor, micromodule]) =>
      sensor && micromodule
        ? [{ value: `${sensor.id}|${micromodule.id}`, label: `${sensor.label} / ${micromodule.label}` }]
        : [],
    );
    const fallbackOptions = zipEquipmentSelectionRows([
      this.#store.medidasPresionIpg().sensorIpgOptions,
      this.#store.medidasPresionIpg().micromoduloOptions,
    ]).flatMap(([sensor, micromodule]) =>
      sensor && micromodule
        ? [{ value: `${sensor.value}|${micromodule.value}`, label: `${sensor.label} / ${micromodule.label}` }]
        : [],
    );
    const configuredOptions = this.#ipgPressureEntries().flatMap((entry) => {
      if (entry.ipgSensorId === null || entry.micromoduleId === null) return [];
      const sensorId = String(entry.ipgSensorId);
      const micromoduleId = String(entry.micromoduleId);
      const sensorLabel = sensorCatalog.find((item) => item.id === sensorId)?.label ?? `Sensor IPG #${sensorId}`;
      const micromoduleLabel =
        micromoduleCatalog.find((item) => item.id === micromoduleId)?.label ?? `Micromódulo #${micromoduleId}`;
      return [{ value: `${sensorId}|${micromoduleId}`, label: `${sensorLabel} / ${micromoduleLabel}` }];
    });
    return uniqueEquipmentSelectorOptions([
      ...configuredOptions,
      ...(assignedOptions.length > 0 ? assignedOptions : fallbackOptions),
    ]);
  });

  protected readonly activePairValue = computed(() => {
    const { sensorIpg, micromodulo } = this.dataFormModel();
    return sensorIpg && micromodulo ? `${sensorIpg}|${micromodulo}` : null;
  });

  // ── Form Models ────────────────────────────────────────────────────────────
  protected readonly selectorFormModel = signal<SelectorFormModel>({
    serie: this.#store.medidasPresionIpg().serie,
    disparo: this.#store.medidasPresionIpg().disparo,
  });
  protected readonly selectorForm = form(this.selectorFormModel);

  protected readonly dataFormModel = signal<DataFormModel>({
    sensorIpg: this.#store.medidasPresionIpg().sensorIpg,
    micromodulo: this.#store.medidasPresionIpg().micromodulo,
    pmax: this.#store.medidasPresionIpg().pmax,
    observaciones: this.#store.medidasPresionIpg().observaciones ?? '',
  });
  protected readonly dataForm = form(this.dataFormModel, (f) => {
    apply(f.pmax, nonNegativeSchema);
  });

  // ── Dirty tracking ─────────────────────────────────────────────────────────
  readonly #dirtyTracker = createDirtyTracker(() => ({
    ipgPressureEntries: this.#ipgPressureEntries(),
    sensorIpg: this.dataFormModel().sensorIpg,
    micromodulo: this.dataFormModel().micromodulo,
    pmax: this.dataFormModel().pmax,
    observaciones: this.dataFormModel().observaciones,
  }));

  protected readonly isDirty = this.#dirtyTracker.isDirty;
  protected readonly touchRef = viewChild('touch', { read: FormTouchDirective });

  // ── FormWidget Contract ────────────────────────────────────────────────────
  readonly formState: Signal<WidgetFormState> = computed(() => ({
    widgetId: this.widgetId(),
    dirty: this.isDirty(),
    touched: this.touchRef()?.touched() ?? false,
    valid: this.selectorForm().valid() && this.dataForm().valid(),
    hasChanges: this.isDirty(),
  }));

  constructor() {
    super();

    this.#equipmentSelectionService
      .loadEquipmentItemsByCategories([EquipmentTypeEnum.IPG_SENSOR, EquipmentTypeEnum.MICROMODULE])
      .then((items) => this.#itemsByCategory.set(items))
      .catch((error: unknown) => {
        console.warn('Failed to load equipment catalog', error);
      });

    // Initial idempotent selection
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
    this.#syncActivePressureEntry();
    this.selectorFormModel.update((m) => ({ ...m, serie }));
    this.#setSelection(serie, this.disparoOptions()?.[0]?.value ?? null, false);
  }

  onDisparoSelected(disparo: string | null): void {
    this.#syncActivePressureEntry();
    this.selectorFormModel.update((m) => ({ ...m, disparo }));
    this.#clearCurrentShotEntries();
    this.#store.updateMedidasPresionIpgSelector({ disparo });
    void this.#loadSelectedShotData();
  }

  setCurrentShot(): void {
    const serie = this.#store.activeSerieId() ?? this.selectorFormModel().serie;
    const disparo = this.#store.activeShotId() ?? this.selectorFormModel().disparo;
    if (serie && disparo) {
      this.#setSelection(serie, disparo);
    }
  }

  #setSelection(serie: string | null, disparo: string | null, captureCurrent = true): void {
    if (captureCurrent) this.#syncActivePressureEntry();
    this.selectorFormModel.update((m) => ({ ...m, serie, disparo }));
    this.#clearCurrentShotEntries();
    this.#store.updateMedidasPresionIpgSelector({ serie, disparo });
    void this.#loadSelectedShotData();
  }

  async #loadSelectedShotData(): Promise<void> {
    const { serie, disparo } = this.selectorFormModel();
    const fireTrialId = this.#store.fireTrialId();
    if (!fireTrialId || !serie || !disparo) return;

    const key = this.#selectionKey();
    const ticket = this.#selectionGuard.begin();
    try {
      const response = await this.#shotIpgPressuresService.fetchShotIpgPressures(fireTrialId, serie, disparo);
      if (!ticket.isFresh(key)) return;
      const cached = this.#store.ipgPressureDrafts()[this.#ipgDraftKey(serie, disparo)];
      this.#applyIpgPressureEntries(cached ?? response?.ipgPressuresData ?? []);
    } catch {
      if (ticket.isFresh(key)) {
        const cached = this.#store.ipgPressureDrafts()[this.#ipgDraftKey(serie, disparo)];
        this.#applyIpgPressureEntries(cached ?? []);
      }
    }
  }

  onIpgPairSelected(value: string | null): void {
    this.#syncActivePressureEntry();
    const [sensorIpg, micromodulo] = value?.split('|') ?? [];
    if (!sensorIpg || !micromodulo) return;
    const entry = this.#ipgPressureEntries().find(
      (candidate) => String(candidate.ipgSensorId) === sensorIpg && String(candidate.micromoduleId) === micromodulo,
    );
    this.dataFormModel.set({
      sensorIpg,
      micromodulo,
      pmax: entry?.maxPressure ?? null,
      observaciones: entry?.observations ?? '',
    });
    this.#store.updateMedidasPresionIpg({
      sensorIpg,
      micromodulo,
      pmax: entry?.maxPressure ?? null,
      observaciones: entry?.observations ?? null,
    });
  }

  resetForm(): void {
    const stored = this.#store.medidasPresionIpg();
    const { serie, disparo } = this.selectorFormModel();
    const cached = serie && disparo ? this.#store.ipgPressureDrafts()[this.#ipgDraftKey(serie, disparo)] : undefined;
    const entries =
      cached ??
      (stored.sensorIpg && stored.micromodulo
        ? [
            {
              ipgSensorId: Number(stored.sensorIpg),
              micromoduleId: Number(stored.micromodulo),
              maxPressure: stored.pmax,
              maxPressureUnit: MeasureUnitEnum.BAR,
              observations: stored.observaciones,
            },
          ]
        : []);
    this.#applyIpgPressureEntries(entries);
    this.#dirtyTracker.syncSnapshot();
  }

  async saveForm(): Promise<void> {
    const { serie, disparo } = this.selectorFormModel();
    const fireTrialId = this.#store.fireTrialId();
    if (!fireTrialId || !serie || !disparo) return;

    this.#syncActivePressureEntry();
    const ipgPressuresData = this.#ipgPressureEntries().filter(
      (entry) => entry.ipgSensorId !== null && entry.micromoduleId !== null && entry.maxPressure !== null,
    );
    if (ipgPressuresData.length === 0) return;
    const request: ShotIpgPressuresRequest = {
      ipgPressuresData,
    };

    const response = await this.#shotIpgPressuresService.updateShotIpgPressures(fireTrialId, serie, disparo, request);
    this.#applyIpgPressureEntries(response?.ipgPressuresData ?? ipgPressuresData);
  }

  #applyIpgPressureEntries(entries: ShotIpgPressures[]): void {
    const normalized = structuredClone(entries);
    this.#ipgPressureEntries.set(normalized);
    const current = this.dataFormModel();
    const activeEntry =
      normalized.find(
        (entry) =>
          String(entry.ipgSensorId) === current.sensorIpg && String(entry.micromoduleId) === current.micromodulo,
      ) ?? normalized[0];
    const sensorIpg =
      activeEntry?.ipgSensorId === null || activeEntry?.ipgSensorId === undefined
        ? null
        : String(activeEntry.ipgSensorId);
    const micromodulo =
      activeEntry?.micromoduleId === null || activeEntry?.micromoduleId === undefined
        ? null
        : String(activeEntry.micromoduleId);
    const pmax = activeEntry?.maxPressure ?? null;
    const observaciones = activeEntry?.observations ?? '';
    this.dataFormModel.set({ sensorIpg, micromodulo, pmax, observaciones });
    this.#store.updateMedidasPresionIpg({
      sensorIpg,
      micromodulo,
      pmax,
      observaciones: observaciones || null,
    });
    const { serie, disparo } = this.selectorFormModel();
    if (serie && disparo) this.#cacheIpgPressureDraft(serie, disparo, normalized);
    this.#dirtyTracker.syncSnapshot();
  }

  #clearCurrentShotEntries(): void {
    this.#ipgPressureEntries.set([]);
    this.dataFormModel.set({ sensorIpg: null, micromodulo: null, pmax: null, observaciones: '' });
  }

  #syncActivePressureEntry(): void {
    const { sensorIpg, micromodulo, pmax, observaciones } = this.dataFormModel();
    if (!sensorIpg || !micromodulo) return;
    const sensorId = Number(sensorIpg);
    const micromoduleId = Number(micromodulo);
    if (!Number.isFinite(sensorId) || !Number.isFinite(micromoduleId)) return;
    const updated: ShotIpgPressures = {
      ipgSensorId: sensorId,
      micromoduleId,
      maxPressure: pmax,
      maxPressureUnit: MeasureUnitEnum.BAR,
      observations: observaciones || null,
    };
    const next = [...this.#ipgPressureEntries()];
    const index = next.findIndex((entry) => entry.ipgSensorId === sensorId && entry.micromoduleId === micromoduleId);
    if (index < 0) next.push(updated);
    else next[index] = updated;
    this.#ipgPressureEntries.set(next);
    const { serie, disparo } = this.selectorFormModel();
    if (serie && disparo) this.#cacheIpgPressureDraft(serie, disparo, next);
  }

  #cacheIpgPressureDraft(serie: string, disparo: string, entries: ShotIpgPressures[]): void {
    this.#store.cacheIpgPressureDraft(this.#ipgDraftKey(serie, disparo), entries);
  }

  #ipgDraftKey(serie: string, disparo: string): string {
    return JSON.stringify([serie, disparo]);
  }
}
