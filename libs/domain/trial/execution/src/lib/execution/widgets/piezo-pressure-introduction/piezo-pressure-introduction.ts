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
import { MatSelectModule } from '@angular/material/select';
import { injectTrialShots } from '@intaqalab/data-access-planning';
import { MEASURE_UNIT_LABELS, MeasureUnitEnum, TimeUnitEnum } from '@intaqalab/models';
import { IntaIconComponent } from '@intaqalab/ui';
import { createDirtyTracker } from '@intaqalab/utils';
import { TranslatePipe } from '@ngx-translate/core';

import { ExecutionStore } from '../../../+state/execution.store';
import { EquipmentSelectionService, ShotPressuresService } from '../../../data-access';
import { ReadonlyContentDirective } from '../../directives/readonly-content.directive';
import {
  EquipmentTypeEnum,
  type ShotDifferentialPressureData,
  type ShotPiezoPressureItem,
  type ShotPressuresResponse,
  type ShotTimesData,
} from '../../models';
import type { WidgetFormState } from '../../models/execution-grid.models';
import { WidgetStateService } from '../../services/widget-state.service';
import { BaseFormWidgetComponent } from '../base-widget.component';
import { FormTouchDirective } from '../directives/form-touch.directive';
import { uniqueEquipmentSelectorOptions, zipEquipmentSelectionRows } from '../utils/equipment-selector-options';
import { createSelectionGuard, shotSelectionKey } from '../utils/selection-guard';
import {
  mapSelectedShotStatus,
  mapSelectedShotStatusClass,
  mapSelectedShotStatusLabel,
  resolveInitialShotSelection,
} from '../utils/selection-options';
import { ShotEditButton } from '../utils/shot-edit-button';
import { injectShotFormLock } from '../utils/shot-form-lock';
import { injectInitialPiezoPressureEquipments } from './inject-initial-piezo-pressure-equipments';
import {
  buildDisparoOptions,
  buildPiezoEquipmentCombinedValue,
  buildShotPressuresRequest,
  extractPressuresResponse,
  mapPlanningSeriesToOptions,
  matchesEquipmentId,
  normalizeDifferentialPressure,
  normalizePiezoPressures,
  normalizeTimesData,
} from './piezo-pressure-introduction.mapper';
import { PiezoPressureDifferentialTab } from './tabs/piezo-pressure-differential-tab';
import { PiezoPressureSensorTab } from './tabs/piezo-pressure-sensor-tab';
import { PiezoPressureTimesTab } from './tabs/piezo-pressure-times-tab';

export type PiezoTab = 'cierre' | 'intermedio' | 'culote' | 'otro' | 'diferencial' | 'tiempos';

interface SelectorFormModel {
  serie: string | null;
  disparo: string | null;
}

@Component({
  selector: 'inta-piezo-pressure-introduction',
  imports: [
    FormField,
    ReadonlyContentDirective,
    FormTouchDirective,
    ShotEditButton,
    MatButtonModule,
    MatFormFieldModule,
    MatSelectModule,
    TranslatePipe,
    IntaIconComponent,
    PiezoPressureSensorTab,
    PiezoPressureDifferentialTab,
    PiezoPressureTimesTab,
  ],
  template: `
    <div class="h-full rounded-2xl border border-blue-200 bg-white p-3 flex flex-col gap-6 overflow-auto">
      <!-- ── Header ─────────────────────────────────────────────────────── -->
      <div class="flex items-center gap-2 shrink-0 flex-wrap">
        <!-- Icon + Title -->
        <div class="flex items-center gap-1.5 shrink-0">
          <ui-inta-icon name="edit_line" color="var(--inta-button)" />
          <h3 class="text-sm font-semibold text-gray-700 leading-tight truncate">
            {{ 'TRIAL_EXECUTION.WIDGETS.PIEZO_PRESSURE.TITLE' | translate }}
          </h3>
        </div>

        <!-- Serie -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-40">
          <mat-select
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.PIEZO_PRESSURE.SERIE_PLACEHOLDER' | translate"
            [formField]="selectorForm.serie"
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
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.PIEZO_PRESSURE.DISPARO_PLACEHOLDER' | translate"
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
          {{ 'TRIAL_EXECUTION.WIDGETS.PIEZO_PRESSURE.CURRENT_SHOT_BTN' | translate }}
        </button>

        <!-- Tab chips -->
        <div class="flex flex-wrap items-center gap-1.5 shrink-0">
          @for (tab of tabs; track tab.id) {
            <button
              type="button"
              class="px-3.5 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer"
              [class]="
                activeTab() === tab.id
                  ? 'bg-[var(--inta-button)] text-white shadow-sm'
                  : 'bg-purple-100 text-purple-700 hover:bg-purple-200'
              "
              (click)="activeTab.set(tab.id)"
            >
              {{ tab.label | translate }}
            </button>
          }
        </div>

        <div class="flex-1"></div>

        <inta-shot-edit-button [lock]="shotLock" />

        <!-- Estado del disparo -->
        <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 self-start" [class]="estadoClass()">
          {{ estadoLabel() }}
        </span>
      </div>

      <!-- ── Body ───────────────────────────────────────────────────────── -->
      <div
        intaFormTouch
        class="flex-1 min-h-0 flex flex-col"
        [intaReadonlyContent]="shotLock.readOnly()"
        #touch="intaFormTouch"
      >
        <!-- P. Cierre -->
        <inta-piezo-pressure-sensor-tab
          position="CLOSING"
          [class.hidden]="activeTab() !== 'cierre'"
          [model]="cierreItem()"
          [equipmentOptions]="piezoEquipmentOptions()"
          [pressureUnitOptions]="pressureUnitOptions"
          (modelChange)="onSensorModelChange('CLOSING', $event)"
        />

        <!-- P. Intermedio -->
        <inta-piezo-pressure-sensor-tab
          position="HALF"
          [class.hidden]="activeTab() !== 'intermedio'"
          [model]="intermedioItem()"
          [equipmentOptions]="piezoEquipmentOptions()"
          [pressureUnitOptions]="pressureUnitOptions"
          (modelChange)="onSensorModelChange('HALF', $event)"
        />

        <!-- P. Culote -->
        <inta-piezo-pressure-sensor-tab
          position="SHELL"
          [class.hidden]="activeTab() !== 'culote'"
          [model]="culoteItem()"
          [equipmentOptions]="piezoEquipmentOptions()"
          [pressureUnitOptions]="pressureUnitOptions"
          (modelChange)="onSensorModelChange('SHELL', $event)"
        />

        <!-- P. Otro -->
        <inta-piezo-pressure-sensor-tab
          position="OTHER"
          [class.hidden]="activeTab() !== 'otro'"
          [model]="otroItem()"
          [equipmentOptions]="piezoEquipmentOptions()"
          [pressureUnitOptions]="pressureUnitOptions"
          (modelChange)="onSensorModelChange('OTHER', $event)"
        />

        <!-- P. Diferencial -->
        <inta-piezo-pressure-differential-tab
          [class.hidden]="activeTab() !== 'diferencial'"
          [model]="differentialPressureData()"
          [pressureUnitOptions]="pressureUnitOptions"
          (modelChange)="onDifferentialModelChange($event)"
        />

        <!-- Tiempos -->
        <inta-piezo-pressure-times-tab
          [class.hidden]="activeTab() !== 'tiempos'"
          [model]="timesData()"
          [timeUnitOptions]="timeUnitOptions"
          (modelChange)="onTimesModelChange($event)"
        />
      </div>
    </div>
  `,
  encapsulation: ViewEncapsulation.None,
})
export class PiezoPressureIntroduction extends BaseFormWidgetComponent {
  readonly widgetId = input.required<string>();
  override readonly widgetStateService = inject(WidgetStateService);
  readonly #store = inject(ExecutionStore, { skipSelf: true });
  readonly #shotPressuresService = inject(ShotPressuresService);
  readonly #equipmentSelectionService = inject(EquipmentSelectionService);
  readonly #trialShots = injectTrialShots();

  // ── Opciones de unidad ──────────────────────────────────────────────────────
  protected readonly pressureUnitOptions = [
    { value: MeasureUnitEnum.BAR, label: MEASURE_UNIT_LABELS[MeasureUnitEnum.BAR] },
    { value: MeasureUnitEnum.MPA, label: MEASURE_UNIT_LABELS[MeasureUnitEnum.MPA] },
    { value: MeasureUnitEnum.KG_CM2, label: MEASURE_UNIT_LABELS[MeasureUnitEnum.KG_CM2] },
  ];

  protected readonly timeUnitOptions = [
    { value: TimeUnitEnum.MS, label: MEASURE_UNIT_LABELS[TimeUnitEnum.MS] },
    { value: TimeUnitEnum.S, label: MEASURE_UNIT_LABELS[TimeUnitEnum.S] },
  ];

  // ── Tabs ────────────────────────────────────────────────────────────────────
  protected readonly tabs: Array<{ id: PiezoTab; label: string }> = [
    { id: 'cierre', label: 'TRIAL_EXECUTION.WIDGETS.PIEZO_PRESSURE.TAB_CIERRE' },
    { id: 'intermedio', label: 'TRIAL_EXECUTION.WIDGETS.PIEZO_PRESSURE.TAB_INTERMEDIO' },
    { id: 'culote', label: 'TRIAL_EXECUTION.WIDGETS.PIEZO_PRESSURE.TAB_CULOTE' },
    { id: 'otro', label: 'TRIAL_EXECUTION.WIDGETS.PIEZO_PRESSURE.TAB_OTRO' },
    { id: 'diferencial', label: 'TRIAL_EXECUTION.WIDGETS.PIEZO_PRESSURE.TAB_DIFERENCIAL' },
    { id: 'tiempos', label: 'TRIAL_EXECUTION.WIDGETS.PIEZO_PRESSURE.TAB_TIEMPOS' },
  ];

  protected readonly activeTab = signal<PiezoTab>('cierre');

  // ── Carga remota ────────────────────────────────────────────────────────────
  readonly #selectionGuard = createSelectionGuard(() =>
    shotSelectionKey(this.selectorFormModel().serie, this.selectorFormModel().disparo),
  );
  readonly #lastLoadedActiveSelection = signal<string | null>(null);
  readonly #itemsByCategory = signal<Record<string, Array<{ id: string; label: string }>>>({});
  readonly #initialPiezoPressureEquipments = injectInitialPiezoPressureEquipments();

  // ── Modelos locales editables ───────────────────────────────────────────────
  protected readonly piezoPressures = signal<ShotPiezoPressureItem[]>(
    normalizePiezoPressures(this.#store.piezoPressureIntroduction().piezoPressures),
  );
  protected readonly differentialPressureData = signal<ShotDifferentialPressureData>(
    normalizeDifferentialPressure(this.#store.piezoPressureIntroduction().differentialPressureData),
  );
  protected readonly timesData = signal<ShotTimesData>(
    normalizeTimesData(this.#store.piezoPressureIntroduction().timesData),
  );

  // ── Helpers por posición ───────────────────────────────────────────────────
  protected readonly cierreItem = computed(() => this.#getItemByPosition('CLOSING'));
  protected readonly intermedioItem = computed(() => this.#getItemByPosition('HALF'));
  protected readonly culoteItem = computed(() => this.#getItemByPosition('SHELL'));
  protected readonly otroItem = computed(() => this.#getItemByPosition('OTHER'));

  #getItemByPosition(position: string): ShotPiezoPressureItem {
    const list = this.piezoPressures();
    const item = list.find((entry) => entry.position?.toUpperCase() === position.toUpperCase());
    return (
      item ?? {
        position,
        piezoelectricSensorId: null,
        amplifierId: null,
        dataAcquisitionSystemId: null,
        maxPressure: null,
        maxPressureUnit: MeasureUnitEnum.BAR,
        observations: null,
      }
    );
  }

  // ── Options: Series y Disparos dinámicos desde planning y progress ───────────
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

  // ── Options: Equipos desde API (con fallback a store) ────────────────────────
  /**
   * Opciones combinadas Captador / Registrador / Amplificador:
   * Combinaciones configuradas en el selector para la serie y disparo activos,
   * emparejadas por orden de configuración.
   * Formato de valor: "captadorId|registradorId|amplificadorId"
   */
  protected readonly piezoEquipmentOptions = computed(() => {
    const { serie, disparo } = this.selectorFormModel();
    if (!serie || !disparo) return [];

    const selections = this.#initialPiezoPressureEquipments().filter(
      (selection) => selection.seriesIds?.includes(serie) && selection.shotIds?.includes(disparo),
    );
    const itemsByCategory = this.#itemsByCategory();
    const captadores = selections
      .filter((selection) => selection.categoryId === EquipmentTypeEnum.PIEZOELECTRIC_SENSOR)
      .map((selection) => {
        const selectionId = String(selection.equipmentItemId);
        return (
          (itemsByCategory[EquipmentTypeEnum.PIEZOELECTRIC_SENSOR] ?? []).find((item) =>
            matchesEquipmentId(new Set([selectionId]), item.id),
          ) ?? null
        );
      });
    const registradorCatalog = [
      ...(itemsByCategory[EquipmentTypeEnum.DATA_ACQUISITION_SYSTEM] ?? []),
      ...(itemsByCategory[EquipmentTypeEnum.RECORDER] ?? []),
    ];
    const registradores = selections
      .filter(
        (selection) =>
          selection.categoryId === EquipmentTypeEnum.DATA_ACQUISITION_SYSTEM ||
          selection.categoryId === EquipmentTypeEnum.RECORDER,
      )
      .map((selection) => {
        const selectionId = String(selection.equipmentItemId);
        return registradorCatalog.find((item) => matchesEquipmentId(new Set([selectionId]), item.id)) ?? null;
      });
    const amplificadores = selections
      .filter((selection) => selection.categoryId === EquipmentTypeEnum.AMPLIFIER)
      .map((selection) => {
        const selectionId = String(selection.equipmentItemId);
        return (
          (itemsByCategory[EquipmentTypeEnum.AMPLIFIER] ?? []).find((item) =>
            matchesEquipmentId(new Set([selectionId]), item.id),
          ) ?? null
        );
      });

    const result = zipEquipmentSelectionRows([captadores, registradores, amplificadores]).flatMap(
      ([captador, registrador, amplificador]) => {
        if (!captador || !registrador || !amplificador) return [];
        const value = buildPiezoEquipmentCombinedValue(captador.id, registrador.id, amplificador.id);
        if (!value) return [];
        return [{ value, label: `${captador.label} / ${registrador.label} / ${amplificador.label}` }];
      },
    );
    return uniqueEquipmentSelectorOptions(result);
  });

  // ── Estado del disparo ──────────────────────────────────────────────────────
  protected readonly estadoDisparo = computed(() =>
    mapSelectedShotStatus(
      this.#store.executionProgress(),
      this.selectorFormModel().serie,
      this.selectorFormModel().disparo,
      this.#store.activeSerieId(),
      this.#store.activeShotId(),
      this.#store.piezoPressureIntroduction().estadoDisparo,
      this.#store.isExecutionStarted(),
    ),
  );

  protected readonly estadoLabel = computed(() => mapSelectedShotStatusLabel(this.estadoDisparo()));
  protected readonly estadoClass = computed(() => mapSelectedShotStatusClass(this.estadoDisparo()));

  // ── Selector form ────────────────────────────────────────────────────────────
  protected readonly selectorFormModel = signal<SelectorFormModel>({
    serie: this.#store.piezoPressureIntroduction().serie,
    disparo: this.#store.piezoPressureIntroduction().disparo,
  });
  protected readonly selectorForm = form(this.selectorFormModel);
  protected readonly shotLock = injectShotFormLock(() => ({
    serie: this.selectorFormModel().serie,
    disparo: this.selectorFormModel().disparo,
  }));

  // ── Snapshot para dirty tracking ─────────────────────────────────────────────
  readonly #dirtyTracker = createDirtyTracker(() => ({
    piezoPressures: this.piezoPressures(),
    differentialPressureData: this.differentialPressureData(),
    timesData: this.timesData(),
  }));

  protected readonly isDirty = this.#dirtyTracker.isDirty;

  // ── FormWidget implementation ────────────────────────────────────────────────
  protected readonly touchRef = viewChild('touch', { read: FormTouchDirective });

  readonly formState: Signal<WidgetFormState> = computed(() => ({
    widgetId: this.widgetId(),
    dirty: this.isDirty(),
    touched: this.touchRef()?.touched() ?? false,
    valid: true,
    hasChanges: this.isDirty(),
  }));

  constructor() {
    super();

    // Cargar catálogo de equipos desde la API
    this.#equipmentSelectionService
      ?.loadEquipmentItemsByCategories?.([
        EquipmentTypeEnum.PIEZOELECTRIC_SENSOR,
        EquipmentTypeEnum.AMPLIFIER,
        EquipmentTypeEnum.DATA_ACQUISITION_SYSTEM,
        EquipmentTypeEnum.RECORDER,
      ])
      ?.then((result) => this.#itemsByCategory.set(result));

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

  // ── Handlers de selección ────────────────────────────────────────────────────

  onSerieSelected(serie: string | null): void {
    const shotsInSerie = this.#getShotsForSerie(serie);
    this.#setSelection(serie, shotsInSerie[0] ?? null);
  }

  onDisparoSelected(disparo: string | null): void {
    this.#cacheCurrentShotDraft();
    const current = this.selectorFormModel();
    this.selectorFormModel.set({ ...current, disparo });
    this.#syncSelectionToStore(current.serie, disparo);
    void this.loadSelectedShotData();
  }

  setCurrentShot(): void {
    const serie = this.#store.activeSerieId() ?? this.selectorFormModel().serie;
    const disparo = this.#store.activeShotId() ?? this.selectorFormModel().disparo;
    this.#setSelection(serie, disparo);
  }

  #setSelection(serie: string | null, disparo: string | null): void {
    this.#cacheCurrentShotDraft();
    this.selectorFormModel.set({ serie, disparo });
    this.#syncSelectionToStore(serie, disparo);
    void this.loadSelectedShotData();
  }

  #getShotsForSerie(serieId: string | null): string[] {
    if (!serieId) {
      return [];
    }
    const progressShots = this.#store.executionProgress()?.series?.find((s) => s.seriesId === serieId)?.shots;
    if (progressShots?.length) {
      return progressShots.map((s) => s.shotId);
    }
    const planningShots = (this.#trialShots.series() ?? this.#store.planningSeries())?.find(
      (s) => s.id === serieId,
    )?.shots;
    if (planningShots?.length) {
      return planningShots.map((s) => s.id);
    }
    return [];
  }

  // ── Handlers de cambios de modelos ───────────────────────────────────────────

  onSensorModelChange(position: string, updated: ShotPiezoPressureItem): void {
    this.piezoPressures.update((list) => {
      const idx = list.findIndex((item) => item.position?.toUpperCase() === position.toUpperCase());
      const next = [...list];
      if (idx === -1) {
        next.push(updated);
      } else {
        next[idx] = updated;
      }
      return next;
    });
    this.#cacheCurrentShotDraft();
  }

  onDifferentialModelChange(data: ShotDifferentialPressureData): void {
    this.differentialPressureData.set(data);
    this.#cacheCurrentShotDraft();
  }

  onTimesModelChange(data: ShotTimesData): void {
    this.timesData.set(data);
    this.#cacheCurrentShotDraft();
  }

  // ── Ciclo de vida del formulario ─────────────────────────────────────────────

  resetForm(): void {
    const stored = this.#store.piezoPressureIntroduction();
    this.selectorFormModel.set({ serie: stored.serie, disparo: stored.disparo });
    this.piezoPressures.set(structuredClone(stored.piezoPressures));
    this.differentialPressureData.set(structuredClone(stored.differentialPressureData));
    this.timesData.set(structuredClone(stored.timesData));
    this.#cacheCurrentShotDraft();
    this.#syncSnapshot();
    this.shotLock.lock();
  }

  async saveForm(): Promise<void> {
    if (this.shotLock.readOnly()) {
      return;
    }
    const { serie, disparo } = this.selectorFormModel();
    const fireTrialId = this.#store.fireTrialId();
    const payload = buildShotPressuresRequest({
      piezoPressures: this.piezoPressures(),
      differentialPressureData: this.differentialPressureData(),
      timesData: this.timesData(),
    });

    // Actualizar store local
    this.#store.updatePiezoPressureIntroduction({
      serie,
      disparo,
      piezoPressures: payload.piezoPressures,
      differentialPressureData: payload.differentialPressureData ?? this.differentialPressureData(),
      timesData: payload.timesData ?? this.timesData(),
    });
    this.#cacheCurrentShotDraft();

    // PUT remoto si hay IDs válidos
    if (fireTrialId && serie && disparo) {
      const response = await this.#shotPressuresService.updateShotPressures(fireTrialId, serie, disparo, payload);
      this.applyRemoteShotData(response);
    }

    this.#syncSnapshot();
    this.shotLock.lock();
  }

  // ── Métodos internos ────────────────────────────────────────────────────────

  protected async loadSelectedShotData(): Promise<void> {
    const fireTrialId = this.#store.fireTrialId();
    const { serie, disparo } = this.selectorFormModel();
    const selectionKey = shotSelectionKey(serie, disparo);
    const ticket = this.#selectionGuard.begin();

    if (!fireTrialId || !serie || !disparo) {
      return;
    }

    try {
      const response = await this.#shotPressuresService.fetchShotPressures(fireTrialId, serie, disparo);
      if (!ticket.isFresh(selectionKey)) {
        return;
      }
      const cached = this.#store.piezoPressureDrafts()[this.#piezoDraftKey(serie, disparo)];
      this.applyRemoteShotData(cached ? { ...response, ...cached } : response);
    } catch {
      if (!ticket.isFresh(selectionKey)) {
        return;
      }
      const cached = this.#store.piezoPressureDrafts()[this.#piezoDraftKey(serie, disparo)];
      this.applyRemoteShotData(cached ?? null);
    }
  }

  protected applyRemoteShotData(response: ShotPressuresResponse | ShotPiezoPressureItem[] | null | undefined): void {
    const normalized = extractPressuresResponse(
      response && !Array.isArray(response) && 'piezoPressures' in response
        ? response
        : {
            piezoPressures: Array.isArray(response) ? response : [],
          },
    );

    this.piezoPressures.set(normalized.piezoPressures);
    this.differentialPressureData.set(normalized.differentialPressureData);
    this.timesData.set(normalized.timesData);

    this.#store.updatePiezoPressureIntroduction({
      piezoPressures: normalized.piezoPressures,
      differentialPressureData: normalized.differentialPressureData,
      timesData: normalized.timesData,
    });

    this.#cacheCurrentShotDraft();

    this.#syncSnapshot();
    this.shotLock.lock();
  }

  #syncSelectionToStore(serie: string | null, disparo: string | null): void {
    this.#store.updatePiezoPressureIntroduction({ serie, disparo });
  }

  #syncSnapshot(): void {
    this.#dirtyTracker.syncSnapshot();
  }

  #cacheCurrentShotDraft(): void {
    const { serie, disparo } = this.selectorFormModel();
    if (!serie || !disparo) return;
    this.#store.cachePiezoPressureDraft(this.#piezoDraftKey(serie, disparo), {
      piezoPressures: this.piezoPressures(),
      differentialPressureData: this.differentialPressureData(),
      timesData: this.timesData(),
    });
  }

  #piezoDraftKey(serie: string, disparo: string): string {
    return JSON.stringify([serie, disparo]);
  }
}
