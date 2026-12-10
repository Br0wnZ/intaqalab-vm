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
import { MatSelectModule } from '@angular/material/select';
import { injectTrialShots } from '@intaqalab/data-access-planning';
import { IntaIconComponent } from '@intaqalab/ui';
import { deepEqual } from '@intaqalab/utils';
import { TranslatePipe } from '@ngx-translate/core';

import type {
  TrayectografiaFuncionamientosState,
  TrayectografiaTrayectoriaState,
  TrayectografiaTrazasState,
} from '../../../+state/execution-state.models';
import { ExecutionStore } from '../../../+state/execution.store';
import { ShotTrajectographyService } from '../../../data-access';
import { ReadonlyContentDirective } from '../../directives/readonly-content.directive';
import type { WidgetFormState } from '../../models/execution-grid.models';
import type { ShotTrajectography, ShotTrajectographyResponse } from '../../models/shot-trajectography.models';
import { WidgetStateService } from '../../services/widget-state.service';
import { BaseFormWidgetComponent } from '../base-widget.component';
import { createSelectionGuard, shotSelectionKey } from '../utils/selection-guard';
import { mapSelectedShotStatus, resolveInitialShotSelection } from '../utils/selection-options';
import { ShotEditButton } from '../utils/shot-edit-button';
import { injectShotFormLock } from '../utils/shot-form-lock';
import { TrayectografiaFuncionamientosTabComponent } from './tabs/funcionamientos-tab.component';
import { TrayectografiasTrayectoriasTabComponent } from './tabs/trayectorias-tab.component';
import { TrayectografiaTrazasTabComponent } from './tabs/trazas-tab.component';
import {
  buildDisparoOptions,
  mapPlanningSeriesToOptions,
  mapRemoteToTrayectografiaState,
  mapShotStatusToClass,
  mapShotStatusToLabel,
  mapTrayectografiaStateToRequest,
} from './trayectografia-introduction.mapper';

export type TrayectografiaTab = 'trayectorias' | 'funcionamientos' | 'trazas';

interface SelectorFormModel {
  serie: string | null;
  disparo: string | null;
}

@Component({
  selector: 'inta-trayectografia-introduction',
  imports: [
    FormField,
    ReadonlyContentDirective,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatSelectModule,
    TranslatePipe,
    TrayectografiasTrayectoriasTabComponent,
    TrayectografiaFuncionamientosTabComponent,
    TrayectografiaTrazasTabComponent,
    IntaIconComponent,
    ShotEditButton,
  ],
  template: `
    <div class="h-full rounded-2xl bg-white p-4 flex flex-col gap-2">
      <!-- ── Header ──────────────────────────────────────────────────────── -->
      <div class="flex items-center gap-2 shrink-0 flex-wrap">
        <!-- Icon + Title -->
        <div class="flex items-center gap-1.5 shrink-0">
          <ui-inta-icon name="edit_line" color="var(--inta-button)" />
          <h3 class="text-sm font-semibold text-gray-700 leading-tight truncate">
            {{ 'TRIAL_EXECUTION.WIDGETS.TRAYECTOGRAFIA_INTRODUCTION.TITLE' | translate }}
          </h3>
        </div>

        <!-- Serie -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-44">
          <mat-select
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.TRAYECTOGRAFIA_INTRODUCTION.SERIE_PLACEHOLDER' | translate"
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
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.TRAYECTOGRAFIA_INTRODUCTION.DISPARO_PLACEHOLDER' | translate"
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
          {{ 'TRIAL_EXECUTION.WIDGETS.TRAYECTOGRAFIA_INTRODUCTION.CURRENT_SHOT_BTN' | translate }}
        </button>

        <div class="flex-1"></div>

        <!-- Tab chips -->
        <div class="flex items-start gap-1 shrink-0 h-full lg:mr-4">
          <button
            type="button"
            class="px-2.5 py-0.5 rounded-full text-md font-semibold transition-colors cursor-pointer"
            [class]="
              activeTab() === 'trayectorias'
                ? 'bg-[var(--inta-button)] hover:bg-[var(--inta-button-hover)] text-white'
                : 'border border-violet-300 text-violet-700 hover:bg-violet-50'
            "
            (click)="activeTab.set('trayectorias')"
          >
            {{ 'TRIAL_EXECUTION.WIDGETS.TRAYECTOGRAFIA_INTRODUCTION.TAB_TRAYECTORIAS' | translate }}
          </button>
          <button
            type="button"
            class="px-2.5 py-0.5 rounded-full text-md font-semibold transition-colors cursor-pointer"
            [class]="
              activeTab() === 'funcionamientos'
                ? 'bg-[var(--inta-button)] hover:bg-[var(--inta-button-hover)] text-white'
                : 'border border-violet-300 text-violet-700 hover:bg-violet-50'
            "
            (click)="activeTab.set('funcionamientos')"
          >
            {{ 'TRIAL_EXECUTION.WIDGETS.TRAYECTOGRAFIA_INTRODUCTION.TAB_FUNCIONAMIENTOS' | translate }}
          </button>
          <button
            type="button"
            class="px-2.5 py-0.5 rounded-full text-md font-semibold transition-colors cursor-pointer"
            [class]="
              activeTab() === 'trazas'
                ? 'bg-[var(--inta-button)] hover:bg-[var(--inta-button-hover)] text-white'
                : 'border border-violet-300 text-violet-700 hover:bg-violet-50'
            "
            (click)="activeTab.set('trazas')"
          >
            {{ 'TRIAL_EXECUTION.WIDGETS.TRAYECTOGRAFIA_INTRODUCTION.TAB_TRAZAS' | translate }}
          </button>
        </div>

        <!-- Estado del disparo -->
        <div class="flex items-center gap-1.5 shrink-0 self-start">
          <inta-shot-edit-button [lock]="shotLock" />
          <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold" [class]="estadoClass()">
            {{ estadoLabel() }}
          </span>
        </div>
      </div>

      <!-- Divider -->
      <div class=""></div>

      <!-- ── Tab bodies ───────────────────────────────────────────────────── -->
      <!-- [class.hidden] preserva el estado interno de cada tab -->
      <div class="flex-1 min-h-0" [intaReadonlyContent]="shotLock.readOnly()">
        <inta-trayectografia-trayectorias-tab
          [class.hidden]="activeTab() !== 'trayectorias'"
          [equipo]="equipoField()"
          (equipoChange)="onEquipoChange($event)"
        />
        <inta-trayectografia-funcionamientos-tab
          [class.hidden]="activeTab() !== 'funcionamientos'"
          [equipo]="equipoField()"
          (equipoChange)="onEquipoChange($event)"
        />
        <inta-trayectografia-trazas-tab
          [class.hidden]="activeTab() !== 'trazas'"
          [equipo]="equipoField()"
          (equipoChange)="onEquipoChange($event)"
        />
      </div>
    </div>
  `,
  encapsulation: ViewEncapsulation.None,
})
export class TrayectografiaIntroductionWidget extends BaseFormWidgetComponent {
  readonly widgetId = input.required<string>();
  override readonly widgetStateService = inject(WidgetStateService);
  readonly #store = inject(ExecutionStore, { skipSelf: true });
  readonly #shotTrajectographyService = inject(ShotTrajectographyService);
  readonly #trialShots = injectTrialShots();

  readonly #selectionKey = computed(() =>
    shotSelectionKey(this.selectorFormModel().serie, this.selectorFormModel().disparo),
  );
  readonly #selectionGuard = createSelectionGuard(() => this.#selectionKey());
  readonly #lastLoadedActiveSelection = signal<string | null>(null);
  readonly #activeEquipment = signal<string | null>(this.#store.trayectografiaIntroduction().equipo);
  readonly #activeShotSelection = signal({
    serie: this.#store.trayectografiaIntroduction().serie,
    disparo: this.#store.trayectografiaIntroduction().disparo,
  });

  // ── UI state ───────────────────────────────────────────────────────────────
  protected readonly activeTab = signal<TrayectografiaTab>('trayectorias');

  // ── ViewChildren para delegar estado ──────────────────────────────────────
  readonly trayectoriasTab = viewChild(TrayectografiasTrayectoriasTabComponent);
  readonly funcionamientosTab = viewChild(TrayectografiaFuncionamientosTabComponent);
  readonly trazasTab = viewChild(TrayectografiaTrazasTabComponent);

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

  // ── Estado del disparo ─────────────────────────────────────────────────────
  protected readonly estadoDisparo = computed(() =>
    mapSelectedShotStatus(
      this.#store.executionProgress(),
      this.selectorFormModel().serie,
      this.selectorFormModel().disparo,
      this.#store.activeSerieId(),
      this.#store.activeShotId(),
      this.#store.trayectografiaIntroduction().estadoDisparo,
      this.#store.isExecutionStarted(),
    ),
  );

  protected readonly estadoLabel = computed(() => mapShotStatusToLabel(this.estadoDisparo()));

  protected readonly estadoClass = computed(() => mapShotStatusToClass(this.estadoDisparo()));

  // ── Selector form (serie / disparo) ────────────────────────────────────────
  protected readonly selectorFormModel = signal<SelectorFormModel>({
    serie: this.#store.trayectografiaIntroduction().serie,
    disparo: this.#store.trayectografiaIntroduction().disparo,
  });
  protected readonly selectorForm = form(this.selectorFormModel);

  protected readonly shotLock = injectShotFormLock(() => ({
    serie: this.selectorFormModel().serie,
    disparo: this.selectorFormModel().disparo,
  }));

  readonly #currentEquipmentKey = computed(() => {
    const { serie, disparo } = this.#activeShotSelection();
    const equipo = this.#activeEquipment();
    return serie && disparo && equipo ? this.#equipmentDraftKey(serie, disparo, equipo) : null;
  });

  // ── Equipo — managed separately (cross-tab shared field) ──────────────────
  protected readonly equipoField = signal<string | null>(this.#store.trayectografiaIntroduction().equipo);
  readonly #equipmentSelectionSnapshot = signal<string | null>(this.#store.trayectografiaIntroduction().equipo);

  // ── Dirty / Valid aggregate ────────────────────────────────────────────────
  protected readonly isDirty = computed(() => {
    const key = this.#currentEquipmentKey();
    if (key) {
      const entry = this.#store.trayectografiaEquipmentDrafts()[key];
      if (!deepEqual(this.#currentConfiguration(), entry?.baseline ?? this.#emptyConfiguration(null))) {
        return true;
      }
    } else if (this.equipoField() !== this.#equipmentSelectionSnapshot()) {
      return true;
    }
    return (
      (this.trayectoriasTab()?.isDirty() ?? false) ||
      (this.funcionamientosTab()?.isDirty() ?? false) ||
      (this.trazasTab()?.isDirty() ?? false)
    );
  });

  protected readonly isValid = computed(() => {
    return (
      this.selectorForm().valid() &&
      (this.trayectoriasTab()?.isValid() ?? true) &&
      (this.funcionamientosTab()?.isValid() ?? true) &&
      (this.trazasTab()?.isValid() ?? true)
    );
  });

  // ── FormWidget implementation ──────────────────────────────────────────────
  readonly formState: Signal<WidgetFormState> = computed(() => ({
    widgetId: this.widgetId(),
    dirty: this.isDirty(),
    touched: this.isDirty(),
    valid: this.isValid(),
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
    this.#captureCurrentTabs();
    this.#persistCurrentConfiguration();
    this.selectorFormModel.update((m) => ({ ...m, serie }));
    this.#setSelection(serie, this.disparoOptions()?.[0]?.value ?? null);
  }

  onDisparoSelected(disparo: string | null): void {
    this.#captureCurrentTabs();
    this.#persistCurrentConfiguration();
    this.selectorFormModel.update((m) => ({ ...m, disparo }));
    this.#activeShotSelection.set({ serie: this.selectorFormModel().serie, disparo });
    this.#store.updateTrayectografiaSelector({ disparo });
    void this.#loadSelectedShotData();
  }

  #setSelection(serie: string | null, disparo: string | null): void {
    this.#captureCurrentTabs();
    this.#persistCurrentConfiguration();
    this.selectorFormModel.update((m) => ({
      ...m,
      serie,
      disparo,
    }));
    this.#activeShotSelection.set({ serie, disparo });
    this.#store.updateTrayectografiaSelector({ serie, disparo });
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
      const response = await this.#shotTrajectographyService.fetchShotTrajectography(fireTrialId, serie, disparo);
      if (!ticket.isFresh(selectionKey)) {
        return;
      }
      this.#applyRemoteShotData(response);
    } catch {
      if (!ticket.isFresh(selectionKey)) {
        return;
      }
      this.#applySelectedConfiguration(this.#activeEquipment(), this.#emptyConfiguration(this.#activeEquipment()));
    }
  }

  #applyRemoteShotData(response: ShotTrajectographyResponse): void {
    const remote = mapRemoteToTrayectografiaState(response);
    const equipo = remote.equipo ?? this.#activeEquipment();
    if (!equipo || !response.trajectographyData) {
      this.#applySelectedConfiguration(equipo, this.#emptyConfiguration(equipo));
      return;
    }

    const key = this.#equipmentDraftKey(this.#activeShotSelection().serie, this.#activeShotSelection().disparo, equipo);
    const normalized = this.#normalizedRemoteConfiguration(response, equipo);
    this.#store.cacheTrayectografiaEquipmentDraft(key, normalized);
    const cached = this.#findEquipmentDraft(equipo);
    this.#applySelectedConfiguration(equipo, cached?.draft ?? normalized);
  }

  onEquipoChange(value: string | null): void {
    this.#captureCurrentTabs();
    this.#persistCurrentConfiguration();
    this.#activeEquipment.set(value);
    this.#applySelectedConfiguration(value, this.#findEquipmentDraft(value)?.draft ?? this.#emptyConfiguration(value));
  }

  setCurrentShot(): void {
    const { activeSerieId, activeShotId } = this.#store;
    const serie = activeSerieId() ?? this.selectorFormModel().serie;
    const disparo = activeShotId() ?? this.selectorFormModel().disparo;
    this.#setSelection(serie, disparo);
  }

  resetForm(): void {
    const stored = this.#store.trayectografiaIntroduction();
    this.#persistCurrentConfiguration();
    this.selectorFormModel.set({ serie: stored.serie, disparo: stored.disparo });
    this.#activeShotSelection.set({ serie: stored.serie, disparo: stored.disparo });
    this.#activeEquipment.set(stored.equipo);
    this.#equipmentSelectionSnapshot.set(stored.equipo);
    const baseline = this.#findEquipmentDraft(stored.equipo)?.baseline;
    this.#applySelectedConfiguration(stored.equipo, baseline ?? this.#emptyConfiguration(stored.equipo));
    this.shotLock.lock();
  }

  async saveForm(): Promise<void> {
    if (this.shotLock.readOnly()) return;
    const { serie, disparo } = this.selectorFormModel();
    this.#persistCurrentConfiguration();
    this.#store.updateTrayectografiaSelector({ serie, disparo, equipo: this.#activeEquipment() });
    this.trayectoriasTab()?.save();
    this.funcionamientosTab()?.save();
    this.trazasTab()?.save();
    this.#persistCurrentConfiguration();

    const fireTrialId = this.#store.fireTrialId();
    if (fireTrialId && serie && disparo) {
      const payload = this.#currentConfiguration();
      const response = await this.#shotTrajectographyService.updateShotTrajectography(
        fireTrialId,
        serie,
        disparo,
        payload,
      );
      const saved = response.trajectographyData
        ? this.#normalizedRemoteConfiguration(response, this.#activeEquipment())
        : payload;
      const key = this.#equipmentDraftKey(serie, disparo, this.#activeEquipment());
      this.#store.saveTrayectografiaEquipmentDraft(key, saved);
      this.#applySelectedConfiguration(this.#activeEquipment(), saved);
      this.#equipmentSelectionSnapshot.set(this.#activeEquipment());
    }
    this.shotLock.lock();
  }

  #equipmentDraftKey(serie: string | null, disparo: string | null, equipo: string | null): string {
    return JSON.stringify([serie, disparo, equipo]);
  }

  #findEquipmentDraft(equipo: string | null) {
    const { serie, disparo } = this.#activeShotSelection();
    if (!serie || !disparo || !equipo) return null;
    return this.#store.trayectografiaEquipmentDrafts()[this.#equipmentDraftKey(serie, disparo, equipo)] ?? null;
  }

  #emptyConfiguration(equipo: string | null): ShotTrajectography {
    return { trajectographyRadarId: equipo, trajectoryData: {}, functioningData: {}, traceData: {} };
  }

  #normalizedRemoteConfiguration(response: ShotTrajectographyResponse, equipo: string | null): ShotTrajectography {
    const remote = mapRemoteToTrayectografiaState(response);
    const defaults = mapRemoteToTrayectografiaState({ trajectographyData: this.#emptyConfiguration(equipo) });
    const normalized = mapTrayectografiaStateToRequest({
      equipo: remote.equipo ?? equipo,
      trayectorias: { ...defaults.trayectorias, ...remote.trayectorias } as TrayectografiaTrayectoriaState,
      funcionamientos: {
        ...defaults.funcionamientos,
        ...remote.funcionamientos,
      } as TrayectografiaFuncionamientosState,
      trazas: { ...defaults.trazas, ...remote.trazas } as TrayectografiaTrazasState,
    });
    return normalized;
  }

  #currentConfiguration(): ShotTrajectography {
    const state = this.#store.trayectografiaIntroduction();
    return mapTrayectografiaStateToRequest({
      equipo: this.#activeEquipment(),
      trayectorias: state.trayectorias,
      funcionamientos: state.funcionamientos,
      trazas: state.trazas,
    });
  }

  #applySelectedConfiguration(equipo: string | null, configuration: ShotTrajectography): void {
    this.#activeEquipment.set(equipo);
    this.equipoField.set(equipo);
    this.#store.updateTrayectografiaSelector({ equipo });
    const mapped = mapRemoteToTrayectografiaState({ trajectographyData: configuration });
    this.#store.updateTrayectografiaTrayectorias(mapped.trayectorias ?? {});
    this.#store.updateTrayectografiaFuncionamientos(mapped.funcionamientos ?? {});
    this.#store.updateTrayectografiaTrazas(mapped.trazas ?? {});
    this.trayectoriasTab()?.reset();
    this.funcionamientosTab()?.reset();
    this.trazasTab()?.reset();
  }

  #persistCurrentConfiguration(): void {
    const key = this.#currentEquipmentKey();
    if (!key || !this.#activeEquipment()) return;
    this.#store.updateTrayectografiaEquipmentDraft(key, this.#currentConfiguration());
  }

  #captureCurrentTabs(): void {
    this.trayectoriasTab()?.save();
    this.funcionamientosTab()?.save();
    this.trazasTab()?.save();
  }
}
