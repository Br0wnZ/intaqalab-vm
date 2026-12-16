import type { Signal } from '@angular/core';
import { Component, ViewEncapsulation, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { isDesEnvironment } from '@intaqalab/config';
import { Role, injectCurrentUserRole } from '@intaqalab/core';
import { PlanningConditionsService, injectTrialShots } from '@intaqalab/data-access-planning';
import { IntaIconComponent, SoundLevelMeterInput, type SoundLevelMeterValue, StopClick } from '@intaqalab/ui';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import type { MaoTopographyState } from '../../../+state/execution.store';
import { ExecutionStore } from '../../../+state/execution.store';
import { ShotMaoTopographyService } from '../../../data-access';
import { ReadonlyContentDirective } from '../../directives/readonly-content.directive';
import type { WidgetFormState } from '../../models/execution-grid.models';
import type { ShotMaoTopographyResponse } from '../../models/shot-mao-topography.models';
import { WidgetStateService } from '../../services/widget-state.service';
import { BaseFormWidgetComponent } from '../base-widget.component';
import { createSelectionGuard, shotSelectionKey } from '../utils/selection-guard';
import {
  buildDisparoOptions,
  mapPlanningSeriesToOptions,
  resolveInitialShotSelection,
} from '../utils/selection-options';
import { ShotEditButton } from '../utils/shot-edit-button';
import { injectShotFormLock } from '../utils/shot-form-lock';
import type {
  MaoTopographyMassConfigDialogData,
  MaoTopographyMassConfigDialogResult,
} from './mao-topography-mass-config-dialog';
import { MaoTopographyMassConfigDialog } from './mao-topography-mass-config-dialog';
import { fromPosition, numToField, parseNum, toPosition } from './mao-topography.mapper';

interface MaoTopographySelectForm {
  serie: string | null;
  disparo: string | null;
  observador: string | null;
}

@Component({
  selector: 'inta-mao-topography',
  providers: [PlanningConditionsService],
  imports: [
    FormField,
    ReadonlyContentDirective,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatSelectModule,
    MatTooltipModule,
    StopClick,
    TranslatePipe,
    IntaIconComponent,
    SoundLevelMeterInput,
    ShotEditButton,
  ],
  template: `
    <div class="h-full rounded-2xl bg-white p-4 flex flex-col gap-4 overflow-auto">
      <!-- Header -->
      <div class="flex items-center gap-2 shrink-0 flex-wrap">
        <div class="flex items-center gap-1.5 shrink-0">
          <ui-inta-icon name="edit_line" color="var(--inta-button)" />
          <h3 class="text-sm font-semibold text-gray-700 leading-tight truncate">
            {{ 'TRIAL_EXECUTION.WIDGETS.MAO_TOPOGRAPHY.TITLE' | translate }}
          </h3>
        </div>

        <!-- Serie -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-44">
          <mat-select
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.MAO_TOPOGRAPHY.SERIE_PLACEHOLDER' | translate"
            [formField]="selectForm.serie"
            (selectionChange)="onSerieSelected($event.value)"
          >
            @for (opt of serieOptions(); track opt.value) {
              <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <!-- Disparo -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-32">
          <mat-select
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.MAO_TOPOGRAPHY.DISPARO_PLACEHOLDER' | translate"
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
          {{ 'TRIAL_EXECUTION.WIDGETS.MAO_TOPOGRAPHY.CURRENT_SHOT_BTN' | translate }}
        </button>

        <inta-shot-edit-button [lock]="shotLock" />

        <div class="flex-1"></div>

        @if (canShowCalibryControls()) {
          <button
            uiStopClick
            mat-icon-button
            type="button"
            class="!w-7 !h-7 !p-0 flex items-center justify-center text-client-primary hover:text-client-primary/80"
            [attr.aria-label]="calibryActionLabelKey() | translate"
            [matTooltip]="calibryActionLabelKey() | translate"
            [disabled]="isRecalculatingCalibry() || !canRecalculateCalibry() || isDirty() || isTrialReadOnly()"
            (click)="recalculateCalibryCalculation()"
          >
            <mat-icon class="!text-[18px] !w-[18px] !h-[18px]" [class.animate-spin]="isRecalculatingCalibry()">
              sync
            </mat-icon>
          </button>
          @if (calibryErrorMessage(); as message) {
            <span role="alert" class="text-xs text-client-error">
              {{ 'TRIAL_EXECUTION.WIDGETS.SEGUIMIENTO.CALIBRY_STATUS_ERROR' | translate }}: {{ message }}
            </span>
          }
        }

        <!-- Aplicar configuración masiva -->
        <button mat-flat-button color="primary" type="button" [disabled]="isTrialReadOnly()" (click)="openMassConfig()">
          {{ 'TRIAL_EXECUTION.WIDGETS.MAO_TOPOGRAPHY.MASS_CONFIG_BTN' | translate }}
        </button>

        <!-- Estado del disparo -->
        @if (shotLock.statusLabel(); as status) {
          <span
            class="px-2.5 py-0.5 rounded-full text-xs font-semibold shrink-0 self-start"
            [class]="shotLock.statusClass()"
          >
            {{ status | translate }}
          </span>
        }
      </div>

      <!-- Fields: 4 columns layout -->
      <div
        class="flex-1 grid grid-cols-1 md:grid-cols-4 gap-x-4 gap-y-8 items-end content-start min-h-0 pt-2.5 pb-2 overflow-y-auto"
        [intaReadonlyContent]="shotLock.readOnly()"
      >
        <!-- Pieza Position -->
        <ui-sound-level-meter-input
          size="small"
          class="col-span-1 md:col-span-3"
          [label]="'TRIAL_EXECUTION.WIDGETS.MAO_TOPOGRAPHY.PIEZA_GROUP_LABEL' | translate"
          [placeholder]="'0'"
          [unitOptions]="metersOptions"
          [disabled]="readOnly()"
          [value]="piezaPosition()"
          (valueChange)="piezaPosition.set($event)"
        />

        <!-- Blanco Position -->
        @if (blancoEnabled()) {
          <ui-sound-level-meter-input
            size="small"
            class="col-span-1 md:col-span-3"
            [label]="'TRIAL_EXECUTION.WIDGETS.MAO_TOPOGRAPHY.BLANCO_GROUP_LABEL' | translate"
            [placeholder]="'0'"
            [unitOptions]="metersOptions"
            [disabled]="readOnly()"
            [value]="blancoPosition()"
            (valueChange)="blancoPosition.set($event)"
          />
        }

        <!-- Observador -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="col-span-1 md:col-span-1 w-full">
          <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.MAO_TOPOGRAPHY.OBSERVADOR_LABEL' | translate }}</mat-label>
          <mat-select
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.MAO_TOPOGRAPHY.OBSERVADOR_PLACEHOLDER' | translate"
            [formField]="selectForm.observador"
          >
            @for (opt of observadorOptions(); track opt.value) {
              <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>
    </div>
  `,
  styles: [
    `
      inta-mao-topography ui-sound-level-meter-input {
        width: 100%;
      }
      inta-mao-topography ui-sound-level-meter-input > .relative > .flex {
        gap: 0.25rem !important;
        padding-left: 0.375rem !important;
        padding-right: 0.375rem !important;
      }
    `,
  ],
  encapsulation: ViewEncapsulation.None,
})
export class MaoTopography extends BaseFormWidgetComponent {
  readonly widgetId = input.required<string>();
  override readonly widgetStateService = inject(WidgetStateService);
  readonly #store = inject(ExecutionStore);
  readonly #shotMaoTopographyService = inject(ShotMaoTopographyService);
  readonly #dialog = inject(MatDialog);
  readonly #trialShots = injectTrialShots();
  readonly #conditionsService = inject(PlanningConditionsService);
  readonly #userRoles = injectCurrentUserRole();
  readonly #isDesEnvironment = isDesEnvironment();
  protected readonly isTrialReadOnly = computed(() => this.#store.isTrialReadOnly());

  protected readonly canShowCalibryControls = computed(
    () => this.#isDesEnvironment && this.#userRoles().includes(Role.INTAQALAB_ADMIN),
  );
  protected readonly canRecalculateCalibry = computed(
    () => this.canShowCalibryControls() && Boolean(this.#store.fireTrialId()),
  );
  protected readonly calibryRequest = computed(() => {
    const request = this.#store.calibryRequests().CET_MAO;
    return request.fireTrialId === this.#store.fireTrialId() ? request : null;
  });
  protected readonly isRecalculatingCalibry = computed(() => this.calibryRequest()?.isRecalculating ?? false);
  protected readonly calibryErrorMessage = computed(() => this.calibryRequest()?.error ?? '');
  protected readonly calibryActionLabelKey = computed(() =>
    this.isRecalculatingCalibry()
      ? 'TRIAL_EXECUTION.WIDGETS.SEGUIMIENTO.RECALCULATING_CALIBRY'
      : 'TRIAL_EXECUTION.WIDGETS.SEGUIMIENTO.RECALCULATE_CALIBRY',
  );

  readonly #selectionKey = computed(() => shotSelectionKey(this.formModel().serie, this.formModel().disparo));
  readonly #selectionGuard = createSelectionGuard(() => this.#selectionKey());
  readonly #lastLoadedActiveSelection = signal<string | null>(null);
  readonly #remoteObservations = signal<string | null>(null);

  // ── Unit options ──────────────────────────────────────────────────────────
  protected readonly metersOptions = [{ value: 'm', label: 'm' }];

  // ── Options from store ────────────────────────────────────────────────────
  protected readonly observadorOptions = computed(() => this.#store.maoTopography().observadorOptions);
  protected readonly blancoEnabled = computed(() => {
    const { serie, disparo } = this.formModel();
    const resource = this.#conditionsService.conditionsResource;
    if (!serie || !disparo || resource.isLoading() || resource.error() || !resource.hasValue()) {
      return false;
    }
    return Boolean(
      resource
        .value()
        .series.find((series) => series.seriesId === serie)
        ?.shots.find((shot) => shot.shotId === disparo)?.targetTypeId,
    );
  });
  protected readonly serieOptions = computed(() =>
    mapPlanningSeriesToOptions(this.#trialShots.series() ?? this.#store.planningSeries(), []),
  );
  protected readonly disparoOptions = computed(() =>
    buildDisparoOptions({
      selectedSerie: this.formModel().serie,
      executionProgress: this.#store.executionProgress(),
      planningSeries: this.#trialShots.series() ?? this.#store.planningSeries(),
    }),
  );

  // ── Position signals ──────────────────────────────────────────────────────
  protected readonly piezaPosition = signal<SoundLevelMeterValue | null>(null);
  protected readonly blancoPosition = signal<SoundLevelMeterValue | null>(null);

  // ── Select form (Signal Forms for dirty tracking of selectors) ────────────
  protected readonly formModel = signal<MaoTopographySelectForm>({
    serie: this.#store.maoTopography().serie,
    disparo: this.#store.maoTopography().disparo,
    observador: this.#store.maoTopography().observador,
  });
  protected readonly selectForm = form(this.formModel);

  // ── Shot Form Lock ────────────────────────────────────────────────────────
  protected readonly shotLock = injectShotFormLock({
    selectedSerieId: () => this.formModel().serie,
    selectedShotId: () => this.formModel().disparo,
    allowUnfiredShots: true,
  });
  protected readonly readOnly = computed(() => !this.#store.executionCapabilities().canEditSetup);

  // ── Snapshot for numeric dirty tracking ───────────────────────────────────
  readonly #savedSnapshot = signal<{
    piezaPosition: SoundLevelMeterValue | null;
    blancoPosition: SoundLevelMeterValue | null;
  }>({
    piezaPosition: this.piezaPosition(),
    blancoPosition: this.blancoPosition(),
  });

  // ── Dirty: any numeric field differs from snapshot ─────────────────────────
  // Nota: selectores serie/disparo son de consulta (solo disparan GET) — nunca cuentan en dirty.
  protected readonly isDirty = computed(() => {
    const snap = this.#savedSnapshot();
    return (
      JSON.stringify(this.piezaPosition()) !== JSON.stringify(snap.piezaPosition) ||
      JSON.stringify(this.blancoPosition()) !== JSON.stringify(snap.blancoPosition)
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
    this.#applyFieldsFromStore();
    this.#syncSnapshot();

    let lastCalibryRevision = this.#store.maoCalibryRevision();
    effect(() => {
      const revision = this.#store.maoCalibryRevision();
      if (revision === lastCalibryRevision) return;
      lastCalibryRevision = revision;
      untracked(() => {
        if (this.calibryRequest()?.calculation?.status === 'UP_TO_DATE' && !this.isDirty()) {
          void this.#loadSelectedShotData(true);
        }
      });
    });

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

  protected recalculateCalibryCalculation(): void {
    const fireTrialId = this.#store.fireTrialId();
    if (this.isTrialReadOnly() || !this.canRecalculateCalibry() || !fireTrialId || this.isDirty()) return;
    void this.#store.recalculateCalibryCalculation(fireTrialId, 'CET_MAO');
  }

  onSerieSelected(serie: string | null): void {
    this.formModel.update((m) => ({ ...m, serie }));
    this.#setSelection(serie, this.disparoOptions()[0]?.value ?? null);
  }

  onDisparoSelected(disparo: string | null): void {
    this.formModel.update((m) => ({ ...m, disparo }));
    this.#store.updateMaoTopography({ disparo });
    void this.#loadSelectedShotData();
  }

  #setSelection(serie: string | null, disparo: string | null): void {
    this.formModel.update((m) => ({
      ...m,
      serie,
      disparo,
    }));
    this.#store.updateMaoTopography({ serie, disparo });
    void this.#loadSelectedShotData();
  }

  async #loadSelectedShotData(preserveEdits = false): Promise<void> {
    const fireTrialId = this.#store.fireTrialId();
    const { serie, disparo } = this.formModel();
    const selectionKey = this.#selectionKey();
    const ticket = this.#selectionGuard.begin();

    if (!fireTrialId || !serie || !disparo) {
      return;
    }

    this.#conditionsService.load(fireTrialId);
    this.#conditionsService.reload();

    try {
      const response = await this.#shotMaoTopographyService.fetchShotMaoTopography(fireTrialId, serie, disparo);
      if (!ticket.isFresh(selectionKey) || (preserveEdits && this.isDirty())) {
        return;
      }
      this.#applyRemoteShotData(response);
    } catch {
      if (!ticket.isFresh(selectionKey) || (preserveEdits && this.isDirty())) {
        return;
      }
      this.#clearShotData();
    }
  }

  #applyRemoteShotData(response: ShotMaoTopographyResponse): void {
    const data = response?.maoTopographyData ?? null;

    if (!data) {
      this.#clearShotData();
      return;
    }

    this.#remoteObservations.set(data?.observations ?? null);

    this.#store.updateMaoTopography({
      xPieza: data?.pieceX ?? null,
      yPieza: data?.pieceY ?? null,
      zPieza: data?.pieceZ ?? null,
      xBlanco: data?.targetX ?? null,
      yBlanco: data?.targetY ?? null,
      zBlanco: data?.targetZ ?? null,
    });

    this.#applyFieldsFromStore();
    this.shotLock.lock();
    this.#syncSnapshot();
  }

  #clearShotData(): void {
    this.#remoteObservations.set(null);
    this.formModel.update((model) => ({ ...model, observador: null }));
    this.#store.updateMaoTopography({
      observador: null,
      xPieza: null,
      yPieza: null,
      zPieza: null,
      xBlanco: null,
      yBlanco: null,
      zBlanco: null,
    });
    this.#applyFieldsFromStore();
    this.shotLock.lock();
    this.#syncSnapshot();
  }

  resetForm(): void {
    const stored = this.#store.maoTopography();
    this.formModel.set({
      serie: stored.serie,
      disparo: stored.disparo,
      observador: stored.observador,
    });
    this.#applyFieldsFromStore();
    this.shotLock.lock();
    this.#syncSnapshot();
  }

  async saveForm(): Promise<void> {
    if (this.shotLock.readOnly()) return;
    const { serie, disparo, observador } = this.formModel();
    const pieza = fromPosition(this.piezaPosition());
    const blanco = fromPosition(this.blancoPosition());

    const xPieza = parseNum(pieza.x);
    const yPieza = parseNum(pieza.y);
    const zPieza = parseNum(pieza.z);
    const xBlanco = parseNum(blanco.x);
    const yBlanco = parseNum(blanco.y);
    const zBlanco = parseNum(blanco.z);

    const updates: Partial<MaoTopographyState> = {
      serie,
      disparo,
      observador,
      xPieza,
      yPieza,
      zPieza,
      xBlanco,
      yBlanco,
      zBlanco,
    };

    this.#store.updateMaoTopography(updates);

    // Propagate to radar trayectography widget
    this.#store.updateRadarTrayectographyMaoData({
      xPieza,
      yPieza,
      zPieza,
    });

    const fireTrialId = this.#store.fireTrialId();
    if (fireTrialId && serie && disparo) {
      await this.#shotMaoTopographyService.updateShotMaoTopography(fireTrialId, serie, disparo, {
        pieceX: xPieza,
        pieceY: yPieza,
        pieceZ: zPieza,
        targetX: xBlanco,
        targetY: yBlanco,
        targetZ: zBlanco,
        observations: this.#remoteObservations(),
      });
    }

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
    if (this.isTrialReadOnly()) return;

    const pieza = fromPosition(this.piezaPosition());
    const blanco = fromPosition(this.blancoPosition());
    const current = {
      xPieza: pieza.x,
      yPieza: pieza.y,
      zPieza: pieza.z,
      xBlanco: blanco.x,
      yBlanco: blanco.y,
      zBlanco: blanco.z,
    };

    const fireTrialId = this.#store.fireTrialId() ?? null;
    const planningSeries = this.#trialShots.series() ?? this.#store.planningSeries() ?? [];
    const executionSeries = this.#store.executionProgress()?.series ?? [];
    const shotIdsBySeries = Object.fromEntries(
      this.serieOptions().map((option) => {
        const plannedShots = planningSeries.find((series) => series.id === option.value)?.shots;
        const executedShots = executionSeries.find((series) => series.seriesId === option.value)?.shots;
        const allShotIds = plannedShots?.length
          ? plannedShots.map((shot) => shot.id)
          : (executedShots?.map((shot) => shot.shotId) ?? []);
        const firedShotIds = new Set(
          executedShots?.filter((shot) => shot.status === 'FIRED').map((shot) => shot.shotId) ?? [],
        );
        const shotIds = allShotIds.filter((shotId) => !firedShotIds.has(shotId));
        return [option.value, shotIds];
      }),
    );
    const data: MaoTopographyMassConfigDialogData = {
      fireTrialId,
      serieOptions: this.serieOptions(),
      shotIdsBySeries,
      observadorOptions: this.observadorOptions(),
      current: {
        ...current,
        observador: this.formModel().observador,
      },
    };

    const ref = this.#dialog.open<
      MaoTopographyMassConfigDialog,
      MaoTopographyMassConfigDialogData,
      MaoTopographyMassConfigDialogResult
    >(MaoTopographyMassConfigDialog, {
      width: '800px',
      maxWidth: '800px',
      data,
    });

    const result = await firstValueFrom(ref.afterClosed());

    if (result?.action !== 'apply') return;
    if (result.observador !== undefined) {
      this.formModel.update((m) => ({ ...m, observador: result.observador ?? null }));
    }

    const { serie, disparo } = this.formModel();
    if (serie && disparo && result.updatedShotIds.includes(disparo)) {
      await this.#loadSelectedShotData();
    }
  }

  // ── Private helpers ───────────────────────────────────────────────────────
  #syncSnapshot(): void {
    this.#savedSnapshot.set({
      piezaPosition: this.piezaPosition(),
      blancoPosition: this.blancoPosition(),
    });
  }

  #applyFieldsFromStore(): void {
    const stored = this.#store.maoTopography();
    this.piezaPosition.set(
      toPosition(numToField(stored.xPieza, 'm'), numToField(stored.yPieza, 'm'), numToField(stored.zPieza, 'm')),
    );
    this.blancoPosition.set(
      toPosition(numToField(stored.xBlanco, 'm'), numToField(stored.yBlanco, 'm'), numToField(stored.zBlanco, 'm')),
    );
  }
}
