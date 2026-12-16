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
import { FormField, disabled, form, required } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTooltipModule } from '@angular/material/tooltip';
import { getArmamentByShotId, injectTrialShots } from '@intaqalab/data-access-planning';
import { ErrorState, IntaIconComponent, Skeleton } from '@intaqalab/ui';
import { RangePipe, deepEqual } from '@intaqalab/utils';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';

import { ExecutionStore } from '../../../+state/execution.store';
import { ArmamentCatalogService, ShotArmamentService } from '../../../data-access';
import type { ShotArmamentRequest } from '../../../execution/models/armament.models';
import { ReadonlyContentDirective } from '../../directives/readonly-content.directive';
import type { ArmamentEquipmentDenomination, ArmamentEquipmentItem, PlanningArmamentResponse } from '../../models';
import type { WidgetFormState } from '../../models/execution-grid.models';
import { WidgetStateService } from '../../services/widget-state.service';
import { BaseFormWidgetComponent } from '../base-widget.component';
import { FormTouchDirective } from '../directives/form-touch.directive';
import { createSelectionGuard, shotSelectionKey } from '../utils/selection-guard';
import {
  buildDisparoOptions,
  mapPlanningSeriesToOptions,
  resolveInitialShotSelection,
} from '../utils/selection-options';
import { ShotEditButton } from '../utils/shot-edit-button';
import { injectShotFormLock } from '../utils/shot-form-lock';
import { getBulkCompatibleArmamentSeries } from './armament-bulk-compatibility';
import { ArmamentIntroductionMassConfigDialog } from './armament-introduction-mass-config-dialog';

interface ArmamentIntroductionSelectForm {
  serie: string | null;
  disparo: string | null;
  arma: string | null;
  tubo: string | null;
  observations: string;
}

@Component({
  selector: 'inta-armament-introduction',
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
    MatTooltipModule,
    TranslatePipe,
    ErrorState,
    IntaIconComponent,
    Skeleton,
    RangePipe,
  ],
  template: `
    <div class="h-full rounded-2xl bg-white px-4 py-2 flex flex-col gap-3 overflow-hidden">
      <!-- Header: Filtros -->
      <div class="flex items-center gap-2 shrink-0 flex-wrap">
        <!-- Icon + Title -->
        <div class="flex items-center gap-1.5 shrink-0">
          <div class="flex items-center gap-1.5 flex-1 self-start">
            <ui-inta-icon name="settings" color="var(--inta-button)" />
            <h3 class="text-sm font-semibold text-gray-700 leading-tight truncate">
              {{ 'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.TITLE' | translate }}
            </h3>
          </div>
        </div>

        <!-- Serie -->
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-40">
          <mat-select
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.SERIE_PLACEHOLDER' | translate"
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
            [placeholder]="'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.DISPARO_PLACEHOLDER' | translate"
            [formField]="selectForm.disparo"
            (selectionChange)="onShotSelected($event.value)"
          >
            @for (opt of disparoOptions(); track opt.value) {
              <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <!-- Disparo actual -->
        <button mat-flat-button color="primary" type="button" (click)="setCurrentShot()">
          {{ 'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.CURRENT_SHOT_BTN' | translate }}
        </button>

        <div class="flex-1"></div>

        <inta-shot-edit-button [lock]="shotLock" />

        <!-- Aplicar configuración masiva -->
        <span
          class="inline-flex"
          [matTooltip]="'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.MASS_CONFIG_DISABLED_TOOLTIP' | translate"
          [matTooltipDisabled]="canMassConfigure()"
          [attr.tabindex]="canMassConfigure() ? null : 0"
        >
          <button
            mat-flat-button
            color="primary"
            type="button"
            [disabled]="!canMassConfigure()"
            (click)="openMassConfig()"
          >
            {{ 'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.MASS_CONFIG_BTN' | translate }}
          </button>
        </span>
      </div>

      @if (shotDataViewState() === 'loading') {
        <div
          role="status"
          aria-busy="true"
          class="grid grid-cols-4 gap-3 min-h-0 content-start"
          [attr.aria-label]="'COMMONS.LOADING' | translate"
        >
          @for (field of 6 | range; track field) {
            <div aria-hidden="true" class="flex flex-col gap-1.5">
              <ui-skeleton variant="text" width="42%" animation="wave" />
              <ui-skeleton variant="rectangle" height="40px" animation="wave" />
            </div>
          }
          <div aria-hidden="true" class="col-span-2 flex flex-col gap-1.5">
            <ui-skeleton variant="text" width="35%" animation="wave" />
            <ui-skeleton variant="rectangle" height="40px" animation="wave" />
          </div>
        </div>
      } @else if (shotDataViewState() === 'error') {
        <div class="flex-1 min-h-0 flex items-center justify-center">
          <ui-error-state
            [title]="'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.ERROR_TITLE' | translate"
            [message]="'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.ERROR_DETAIL' | translate"
          >
            <button mat-stroked-button type="button" (click)="loadSelectedShotData()">
              {{ 'COMMONS.RETRY' | translate }}
            </button>
          </ui-error-state>
        </div>
      } @else {
        <div
          intaFormTouch
          class="grid grid-cols-4 gap-3 min-h-0 content-start"
          [intaReadonlyContent]="shotLock.readOnly()"
          #touch="intaFormTouch"
        >
          <!-- Arma -->
          <mat-form-field appearance="outline" floatLabel="always" subscriptSizing="dynamic" class="w-full">
            <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.ARMA_LABEL' | translate }}</mat-label>
            <mat-select
              [placeholder]="'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.ARMA_PLACEHOLDER' | translate"
              [value]="plannedArmaOptions()[0]?.value ?? null"
            >
              @for (opt of plannedArmaOptions(); track opt.value) {
                <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          <!-- Nº serie del arma -->
          <mat-form-field appearance="outline" floatLabel="always" subscriptSizing="dynamic" class="w-full">
            <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.N_SERIE_ARMA_LABEL' | translate }}</mat-label>
            <mat-select
              id="armament-weapon-serial"
              [placeholder]="'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.N_SERIE_ARMA_LABEL' | translate"
              [formField]="selectForm.arma"
              (selectionChange)="onWeaponSelected($event.value)"
            >
              @for (opt of weaponSerialOptions(); track opt.value) {
                <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
              }
            </mat-select>
            @if (selectForm.arma().touched() && selectForm.arma().invalid()) {
              <mat-error>
                {{ 'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.N_SERIE_ARMA_REQUIRED' | translate }}
              </mat-error>
            }
          </mat-form-field>

          <!-- Tubo -->
          <mat-form-field appearance="outline" floatLabel="always" subscriptSizing="dynamic" class="w-full">
            <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.TUBO_LABEL' | translate }}</mat-label>
            <mat-select
              [placeholder]="'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.TUBO_PLACEHOLDER' | translate"
              [value]="plannedTuboOptions()[0]?.value ?? null"
              [disabled]="tubeDisabled()"
            >
              @for (opt of plannedTuboOptions(); track opt.value) {
                <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          <!-- Nº serie del tubo -->
          <mat-form-field appearance="outline" floatLabel="always" subscriptSizing="dynamic" class="w-full">
            <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.N_SERIE_TUBO_LABEL' | translate }}</mat-label>
            <mat-select
              id="armament-tube-serial"
              [placeholder]="'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.N_SERIE_TUBO_LABEL' | translate"
              [formField]="selectForm.tubo"
              (selectionChange)="onTubeSelected($event.value)"
            >
              @for (opt of tubeSerialOptions(); track opt.value) {
                <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
              }
            </mat-select>
            @if (selectForm.tubo().touched() && selectForm.tubo().invalid()) {
              <mat-error>
                {{ 'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.N_SERIE_TUBO_REQUIRED' | translate }}
              </mat-error>
            }
          </mat-form-field>

          <mat-form-field appearance="outline" floatLabel="always" subscriptSizing="dynamic" class="w-full">
            <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.INSTRUMENTED_LABEL' | translate }}</mat-label>
            <input id="armament-instrumented" matInput readonly [value]="instrumentedLabel() | translate" />
          </mat-form-field>

          <mat-form-field appearance="outline" floatLabel="always" subscriptSizing="dynamic" class="w-full">
            <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.USEFUL_LIFE_LABEL' | translate }}</mat-label>
            <input id="armament-useful-life" matInput readonly [value]="usefulLifeLabel()" />
          </mat-form-field>

          <mat-form-field appearance="outline" floatLabel="always" subscriptSizing="dynamic" class="col-span-2 w-full">
            <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.OBSERVATIONS_LABEL' | translate }}</mat-label>
            <textarea
              id="armament-observations"
              matInput
              rows="1"
              class="!resize-none"
              [placeholder]="'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.OBSERVATIONS_PLACEHOLDER' | translate"
              [formField]="selectForm.observations"
              (input)="onObservationsInput($event)"
            ></textarea>
          </mat-form-field>
        </div>
      }
    </div>
  `,
  encapsulation: ViewEncapsulation.None,
})
export class ArmamentIntroductionComponent extends BaseFormWidgetComponent {
  readonly widgetId = input.required<string>();

  override readonly widgetStateService = inject(WidgetStateService);
  readonly #store = inject(ExecutionStore);
  readonly #dialog = inject(MatDialog);
  readonly #shotArmamentService = inject(ShotArmamentService);
  readonly #armamentCatalogService = inject(ArmamentCatalogService);
  readonly #trialShots = injectTrialShots();
  readonly #weaponItems = signal<ArmamentEquipmentItem[]>([]);
  readonly #weaponDenominations = signal<ArmamentEquipmentDenomination[]>([]);
  readonly #mortarDenominations = signal<ArmamentEquipmentDenomination[]>([]);
  readonly #tubeDenominations = signal<ArmamentEquipmentDenomination[]>([]);
  readonly #tubeDenominationRequestKey = signal<string | null>(null);
  readonly #tubeItems = signal<ArmamentEquipmentItem[]>([]);
  readonly #weaponSerialItems = signal<ArmamentEquipmentItem[]>([]);
  readonly #tubeSerialItems = signal<ArmamentEquipmentItem[]>([]);
  readonly #serialItemsRequestKey = signal<string | null>(null);
  readonly #planningArmament = signal<PlanningArmamentResponse | null>(null);
  protected readonly canMassConfigure = computed(() => {
    const compatible = getBulkCompatibleArmamentSeries(this.#planningArmament());
    return this.serieOptions().some((option) => compatible.has(option.value));
  });
  readonly #lastActiveSelection = signal<string | null>(null);
  readonly #selectorKey = computed(() => shotSelectionKey(this.formModel().serie, this.formModel().disparo));
  readonly #selectionGuard = createSelectionGuard(() => this.#selectorKey());
  readonly #shotDataState = signal<'loading' | 'error' | 'success' | null>(null);
  readonly #shotDataStateSelectionKey = signal<string | null>(null);
  protected readonly shotDataViewState = computed(() =>
    this.#shotDataStateSelectionKey() === this.#selectorKey() ? (this.#shotDataState() ?? 'success') : 'success',
  );
  readonly #activeShotSelection = signal({
    serie: this.#store.armamentIntroduction().serie,
    disparo: this.#store.armamentIntroduction().disparo,
  });

  // ── Signals de datos del store ────────────────────────────────────────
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
  protected readonly armaOptions = computed(() =>
    this.#weaponDenominations().map((denomination) => ({ value: String(denomination.id), label: denomination.name })),
  );
  protected readonly tuboOptions = computed(() => this.#toEquipmentOptions(this.#tubeItems(), 'tuboOptions'));
  protected readonly plannedArmaOptions = computed(() => {
    const armament = this.selectedPlanningArmament();
    const options = this.#plannedDenominationOptions(
      this.#weaponDenominationsForSelection(),
      this.#weaponItems(),
      armament?.weaponExternalId,
      armament?.weaponName,
    );
    const selected = this.#findSelectedItem(this.#weaponItems(), this.formModel().arma);
    const planned = this.#findSelectedItem(this.#weaponItems(), options[0]?.value ?? null);
    return selected && planned && selected.denominationId === planned.denominationId
      ? options.map((option) => ({ ...option, value: String(selected.id) }))
      : options;
  });
  protected readonly plannedTuboOptions = computed(() => {
    if (this.tubeDisabled()) return [];
    const armament = this.selectedPlanningArmament();
    const options = this.#plannedDenominationOptions(
      this.#tubeDenominations(),
      this.#tubeItems(),
      armament?.tubeExternalId,
      armament?.tubeName,
    );
    const selected = this.#findSelectedItem(this.#tubeItems(), this.formModel().tubo);
    const planned = this.#findSelectedItem(this.#tubeItems(), options[0]?.value ?? null);
    return selected && planned && selected.denominationId === planned.denominationId
      ? options.map((option) => ({ ...option, value: String(selected.id) }))
      : options;
  });

  // ── Signal Form ──────────────────────────────────────────────────────────
  protected readonly formModel = signal<ArmamentIntroductionSelectForm>(this.#formFromStore());

  protected readonly selectForm = form(this.formModel, (path) => {
    required(path.arma, {
      message: 'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.N_SERIE_ARMA_REQUIRED',
    });
    required(path.tubo, {
      message: 'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.N_SERIE_TUBO_REQUIRED',
    });
    disabled(path.tubo, () => this.tubeDisabled());
  });
  readonly #activeEquipmentIdentity = signal({
    arma: this.formModel().arma,
    tubo: this.formModel().tubo,
  });
  protected readonly shotLock = injectShotFormLock({
    selectedSerieId: () => this.formModel().serie,
    selectedShotId: () => this.formModel().disparo,
    allowBeforeExecution: true,
  });
  readonly #currentEquipmentKey = computed(() => {
    const { serie, disparo, arma, tubo } = this.formModel();
    const request = this.#requestForIdentity({ arma, tubo });
    return serie && disparo && request.weaponId !== null
      ? this.#equipmentDraftKey(serie, disparo, request.weaponId, request.tubeId)
      : null;
  });
  protected readonly isDirty = computed(() => {
    const key = this.#currentEquipmentKey();
    const current = this.#requestForActiveEquipment();
    const formValue = this.formModel();
    if (!key) {
      return (
        formValue.observations !== (this.selectedPlanningArmament()?.observations ?? '') ||
        formValue.arma !== this.#activeEquipmentIdentity().arma ||
        formValue.tubo !== this.#activeEquipmentIdentity().tubo
      );
    }
    const entry = this.#store.armamentEquipmentDrafts()[key];
    if (!entry || entry.baseline === null) {
      return (
        current.weaponId !== null ||
        current.tubeId !== null ||
        formValue.observations !== (this.selectedPlanningArmament()?.observations ?? '')
      );
    }
    const baseline = entry?.baseline ?? {
      weaponId: current.weaponId,
      tubeId: current.tubeId,
      observations: this.selectedPlanningArmament()?.observations ?? null,
    };
    return !deepEqual(current, baseline);
  });
  protected readonly weaponSerialOptions = computed(() => {
    return this.#weaponSerialItems()
      .filter((item) => item.serialNumber)
      .map((item) => ({ value: String(item.id), label: item.serialNumber }));
  });
  protected readonly selectedTubeSerial = computed(() =>
    this.tubeDisabled() ? '' : (this.#findSelectedItem(this.#tubeItems(), this.formModel().tubo)?.serialNumber ?? ''),
  );
  protected readonly tubeSerialOptions = computed(() => {
    if (this.tubeDisabled()) return [];
    return this.#tubeSerialItems()
      .filter((item) => item.serialNumber)
      .map((item) => ({ value: String(item.id), label: item.serialNumber }));
  });
  protected readonly selectedPlanningArmament = computed(() => {
    const { serie, disparo } = this.formModel();
    if (!serie || !disparo) return undefined;
    return getArmamentByShotId(this.#planningArmament(), serie, disparo)?.armament;
  });
  protected readonly tubeDisabled = computed(() => {
    const armament = this.selectedPlanningArmament();
    const itemType = (armament?.itemType ?? armament?.weaponType)?.toUpperCase();
    return itemType === 'MORTAR' || armament?.tubeExternalId === null;
  });
  readonly #weaponDenominationsForSelection = computed(() => {
    const armament = this.selectedPlanningArmament();
    const itemType = (armament?.itemType ?? armament?.weaponType ?? 'WEAPON').toUpperCase();
    return itemType === 'MORTAR' ? this.#mortarDenominations() : this.#weaponDenominations();
  });
  readonly #selectedWeaponDenomination = computed(() => {
    const armament = this.selectedPlanningArmament();
    return this.#findPlannedDenomination(
      this.#weaponDenominationsForSelection(),
      armament?.weaponExternalId,
      armament?.weaponName,
    );
  });
  protected readonly instrumentedLabel = computed(() =>
    this.selectedPlanningArmament()?.isInstrumented
      ? 'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.INSTRUMENTED_YES'
      : 'TRIAL_EXECUTION.WIDGETS.ARMAMENT_INTRODUCTION.INSTRUMENTED_NO',
  );
  protected readonly usefulLifeLabel = computed(() => {
    const percentage = this.selectedPlanningArmament()?.tubeLifePercentage;
    return percentage === undefined ? '' : `${percentage}%`;
  });

  // ── FormWidget implementation ────────────────────────────────────────────
  protected readonly touchRef = viewChild('touch', { read: FormTouchDirective });

  readonly formState: Signal<WidgetFormState> = computed(() => ({
    widgetId: this.widgetId(),
    dirty: this.isDirty(),
    touched: this.touchRef()?.touched() ?? false,
    valid: this.selectForm().valid(),
    hasChanges: this.isDirty(),
  }));

  resetForm(): void {
    const stored = this.#store.armamentIntroduction();
    this.#persistCurrentConfiguration();
    this.formModel.set(this.#formFromStore());
    this.#activeShotSelection.set({ serie: stored.serie, disparo: stored.disparo });
    this.#activeEquipmentIdentity.set({ arma: null, tubo: null });
    this.#store.updateArmamentIntroduction({ arma: null, serieArma: null, tubo: null, serieTubo: null });
  }

  async saveForm(): Promise<void> {
    if (this.shotLock.readOnly()) {
      return;
    }
    const formValue = this.formModel();
    if (!formValue.arma || (!this.tubeDisabled() && !formValue.tubo)) return;
    this.#activeShotSelection.set({ serie: formValue.serie, disparo: formValue.disparo });
    this.#activeEquipmentIdentity.set({ arma: formValue.arma, tubo: formValue.tubo });
    this.#persistCurrentConfiguration();
    const { serie, disparo } = this.#activeShotSelection();
    const { arma, observations } = formValue;
    const tubo = formValue.tubo;
    this.#store.updateArmamentIntroduction({
      serie,
      disparo,
      arma,
      serieArma: this.#findSelectedItem(this.#weaponItems(), arma)?.serialNumber ?? null,
      tubo,
      serieTubo: this.#findSelectedItem(this.#tubeItems(), tubo)?.serialNumber ?? null,
      observations,
    });

    const fireTrialId = this.#store.fireTrialId();
    const request = this.#requestForActiveEquipment();
    if (fireTrialId && serie && disparo) {
      try {
        const response = await this.#shotArmamentService.updateShotArmament(fireTrialId, serie, disparo, request);
        const savedRequest: ShotArmamentRequest = {
          weaponId:
            this.#numericEquipmentId(String(response.armamentData?.weapon?.id ?? request.weaponId)) ?? request.weaponId,
          tubeId: this.#numericEquipmentId(String(response.armamentData?.tube?.id ?? request.tubeId)) ?? request.tubeId,
          observations: response.armamentData?.observations ?? request.observations,
        };
        const key = this.#equipmentDraftKey(serie, disparo, request.weaponId, request.tubeId);
        this.#store.saveArmamentEquipmentDraft(key, savedRequest);
        this.#applyArmamentDraft(this.#activeEquipmentIdentity(), savedRequest);
        this.shotLock.lock();
      } catch (error) {
        console.error('Failed to save shot armament', error);
        throw error;
      }
    }
  }

  // ── Methods ──────────────────────────────────────────────────────────────

  /** Establece el disparo actual seleccionado por el JLT */
  setCurrentShot(): void {
    const serie = this.#store.activeSerieId();
    const disparo = this.#store.activeShotId();
    if (!serie || !disparo) return;
    this.#setSelection(serie, disparo);
  }

  onSerieSelected(serie: string | null): void {
    this.#persistCurrentConfiguration();
    const nextShot =
      buildDisparoOptions({
        selectedSerie: serie,
        executionProgress: this.#store.executionProgress(),
        planningSeries: this.#trialShots.series() ?? this.#store.planningSeries(),
      })[0]?.value ?? null;
    this.formModel.update((formValue) => ({
      ...formValue,
      serie,
      disparo: nextShot,
      arma: null,
      tubo: null,
      observations: '',
    }));
    this.#activeShotSelection.set({ serie, disparo: nextShot });
    this.#tubeDenominations.set([]);
    this.#tubeDenominationRequestKey.set(this.#selectorKey());
    this.#store.updateArmamentIntroduction({
      serie,
      disparo: nextShot,
      arma: null,
      serieArma: null,
      tubo: null,
      serieTubo: null,
    });
    this.#applyPlanningSelection();
    void this.#loadSelectedSerialItemsAfterTubeDenominations();
    void this.loadSelectedShotData();
  }

  onShotSelected(disparo: string | null): void {
    this.#persistCurrentConfiguration();
    this.formModel.update((formValue) => ({ ...formValue, disparo }));
    this.#activeShotSelection.update((selection) => ({ ...selection, disparo }));
    this.#store.updateArmamentIntroduction({ disparo, arma: null, serieArma: null, tubo: null, serieTubo: null });
    this.#applyPlanningSelection();
    void this.#loadSelectedSerialItemsAfterTubeDenominations();
    void this.loadSelectedShotData();
  }

  onWeaponSelected(arma: string | null): void {
    this.#persistCurrentConfiguration();
    const identity = { ...this.#activeEquipmentIdentity(), arma };
    this.#applyArmamentDraft(identity, this.#findArmamentDraft(identity)?.draft);
  }

  onTubeSelected(tubo: string | null): void {
    this.#persistCurrentConfiguration();
    const identity = { ...this.#activeEquipmentIdentity(), tubo };
    this.#applyArmamentDraft(identity, this.#findArmamentDraft(identity)?.draft);
  }

  onObservationsInput(event: Event): void {
    const target = event.target as HTMLTextAreaElement | null;
    this.formModel.update((current) => ({ ...current, observations: target?.value ?? current.observations }));
    this.#persistCurrentConfiguration();
  }
  constructor() {
    super();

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
      if (!fireTrialId || !activeSerieId || !activeShotId) return;

      const selectionKey = `${activeSerieId}|${activeShotId}`;
      if (this.#lastActiveSelection() === selectionKey) return;

      untracked(async () => {
        this.#lastActiveSelection.set(selectionKey);
        this.#setSelection(activeSerieId, activeShotId);
      });
    });

    effect(() => {
      const fireTrialId = this.#store.fireTrialId();
      if (!fireTrialId) return;

      untracked(() => {
        void this.#loadInitialData(fireTrialId);
      });
    });
  }

  async #loadInitialData(fireTrialId: string): Promise<void> {
    const weapons = await this.#armamentCatalogService.loadArmamentEquipmentItems('WEAPON');
    const [tubes, planningArmament, weaponDenominations, mortarDenominations] = await Promise.all([
      this.#armamentCatalogService.loadArmamentEquipmentItems('TUBE'),
      this.#shotArmamentService.fetchPlanningArmament(fireTrialId),
      this.#armamentCatalogService.loadArmamentWeaponDenominations(),
      this.#armamentCatalogService.loadArmamentDenominations('MORTAR'),
    ]);
    const hasMortars = planningArmament.series?.some((serie) =>
      serie.shots?.some((shot) => (shot.armament?.itemType ?? shot.armament?.weaponType)?.toUpperCase() === 'MORTAR'),
    );
    const mortars = hasMortars ? await this.#armamentCatalogService.loadArmamentEquipmentItems('MORTAR') : [];
    this.#weaponItems.set([...weapons, ...mortars]);
    this.#weaponDenominations.set(weaponDenominations);
    this.#mortarDenominations.set(mortarDenominations);
    this.#tubeItems.set(tubes);
    this.#planningArmament.set(planningArmament);
    this.#applyPlanningSelection();
    await this.#loadSelectedTubeDenominations();
    await this.#loadSelectedSerialItems();
    await this.loadSelectedShotData();
  }

  #formFromStore(): ArmamentIntroductionSelectForm {
    const stored = this.#store.armamentIntroduction();
    return {
      serie: stored.serie,
      disparo: stored.disparo,
      arma: null,
      tubo: null,
      observations: stored.observations,
    };
  }

  #setSelection(serie: string, disparo: string): void {
    this.#persistCurrentConfiguration();
    this.formModel.update((formValue) => ({ ...formValue, serie, disparo }));
    this.#activeShotSelection.set({ serie, disparo });
    this.#store.updateArmamentIntroduction({
      serie,
      disparo,
      arma: null,
      serieArma: null,
      tubo: null,
      serieTubo: null,
    });
    this.#applyPlanningSelection();
    void this.#loadSelectedSerialItemsAfterTubeDenominations();
    void this.loadSelectedShotData();
  }

  protected async loadSelectedShotData(): Promise<void> {
    const fireTrialId = this.#store.fireTrialId();
    const { serie, disparo } = this.formModel();
    if (!fireTrialId || !serie || !disparo) return;

    const selectionKey = this.#selectorKey();
    const ticket = this.#selectionGuard.begin();
    this.#shotDataStateSelectionKey.set(selectionKey);
    this.#shotDataState.set('loading');

    try {
      const response = await this.#shotArmamentService.fetchShotArmament(fireTrialId, serie, disparo);
      if (!ticket.isFresh(selectionKey)) return;
      const armament = response.armamentData;
      if (!armament) {
        this.#shotDataState.set('success');
        return;
      }
      const request: ShotArmamentRequest = {
        weaponId: armament.weapon?.id === undefined ? null : this.#numericEquipmentId(String(armament.weapon.id)),
        tubeId:
          this.tubeDisabled() || armament.tube?.id === undefined
            ? null
            : this.#numericEquipmentId(String(armament.tube.id)),
        observations: armament.observations ?? null,
      };
      const key = this.#equipmentDraftKey(serie, disparo, request.weaponId, request.tubeId);
      this.#store.cacheArmamentEquipmentDraft(key, request);
      const remoteWeapon = armament.weapon;
      const remoteTube = armament.tube;
      if (remoteWeapon?.serialNumber) {
        this.#weaponItems.update((items) =>
          items.some((item) => String(item.id) === String(remoteWeapon.id)) ? items : [...items, remoteWeapon],
        );
        this.#weaponSerialItems.update((items) =>
          items.some((item) => String(item.id) === String(remoteWeapon.id)) ? items : [...items, remoteWeapon],
        );
      }
      if (remoteTube?.serialNumber) {
        this.#tubeItems.update((items) =>
          items.some((item) => String(item.id) === String(remoteTube.id)) ? items : [...items, remoteTube],
        );
        this.#tubeSerialItems.update((items) =>
          items.some((item) => String(item.id) === String(remoteTube.id)) ? items : [...items, remoteTube],
        );
      }
      const arma =
        request.weaponId === null ? null : (this.#weaponItemId(String(request.weaponId)) ?? String(request.weaponId));
      const tubo = this.tubeDisabled() || request.tubeId === null ? null : String(request.tubeId);
      const weaponItem = remoteWeapon ?? this.#findSelectedItem(this.#weaponItems(), arma);
      const tubeItem = remoteTube ?? this.#findSelectedItem(this.#tubeItems(), tubo);
      const observations = armament.observations ?? this.selectedPlanningArmament()?.observations ?? '';
      this.#activeEquipmentIdentity.set({ arma, tubo });
      this.formModel.update((current) => ({
        ...current,
        arma,
        tubo,
        observations,
      }));
      this.#store.updateArmamentIntroduction({
        arma,
        serieArma: weaponItem?.serialNumber ?? null,
        tubo,
        serieTubo: tubeItem?.serialNumber ?? null,
        observations,
      });
      this.#shotDataState.set('success');
    } catch {
      if (!ticket.isFresh(selectionKey)) return;
      this.#activeEquipmentIdentity.set({ arma: null, tubo: null });
      this.formModel.update((current) => ({ ...current, arma: null, tubo: null }));
      this.#shotDataState.set('error');
    }
  }

  #applyPlanningSelection(): void {
    const armament = this.selectedPlanningArmament();
    this.formModel.update((formValue) => ({
      ...formValue,
      arma: null,
      tubo: null,
      observations: armament?.observations ?? '',
    }));
    this.#activeEquipmentIdentity.set({ arma: this.formModel().arma, tubo: this.formModel().tubo });
  }

  #findSelectedItem(
    items: ArmamentEquipmentItem[],
    idOrDenomination: string | null,
  ): ArmamentEquipmentItem | undefined {
    if (!idOrDenomination) return undefined;
    return (
      items.find((item) => String(item.id) === idOrDenomination) ??
      items.find((item) => String(item.denominationId) === idOrDenomination)
    );
  }

  #toEquipmentOptions(items: ArmamentEquipmentItem[], fallbackKey: 'tuboOptions') {
    if (!items.length) return this.#store.armamentIntroduction()[fallbackKey];
    return items.map((item) => ({ value: String(item.id), label: item.denominationName }));
  }

  #findEquipmentItemByExternalId(
    items: ArmamentEquipmentItem[],
    externalId: number | string | undefined,
    plannedName?: string,
  ): ArmamentEquipmentItem | undefined {
    const externalIdText = externalId === undefined ? undefined : String(externalId);
    const byId = externalIdText
      ? (items.find((candidate) => String(candidate.denominationId) === externalIdText) ??
        items.find((candidate) => String(candidate.id) === externalIdText))
      : undefined;
    if (byId) return byId;

    const normalizedName = plannedName?.trim().toLowerCase();
    return normalizedName
      ? items.find((candidate) => candidate.denominationName.trim().toLowerCase() === normalizedName)
      : undefined;
  }

  #findPlannedDenomination(
    denominations: ArmamentEquipmentDenomination[],
    externalId: number | string | undefined,
    plannedName?: string,
  ): ArmamentEquipmentDenomination | undefined {
    const externalIdText = externalId === undefined ? undefined : String(externalId);
    const byId = externalIdText
      ? denominations.find((denomination) => String(denomination.id) === externalIdText)
      : undefined;
    if (byId) return byId;

    const normalizedName = plannedName?.trim().toLowerCase();
    return normalizedName
      ? denominations.find((denomination) => denomination.name.trim().toLowerCase() === normalizedName)
      : undefined;
  }

  #plannedDenominationOptions(
    denominations: ArmamentEquipmentDenomination[],
    equipmentItems: ArmamentEquipmentItem[],
    externalId: number | string | undefined,
    plannedName?: string,
  ): { value: string; label: string }[] {
    if (externalId === undefined && !plannedName) return [];
    const denomination = this.#findPlannedDenomination(denominations, externalId, plannedName);
    const equipmentItem = this.#findEquipmentItemByExternalId(
      equipmentItems,
      denomination?.id ?? externalId,
      denomination?.name ?? plannedName,
    );
    const value = equipmentItem
      ? String(equipmentItem.id)
      : denomination
        ? String(denomination.id)
        : externalId === undefined
          ? ''
          : String(externalId);
    const label = denomination?.name ?? equipmentItem?.denominationName ?? plannedName ?? '';
    return value && label ? [{ value, label }] : [];
  }

  async #loadSelectedTubeDenominations(): Promise<void> {
    const selectionKey = this.#selectorKey();
    const familyId = this.#selectedWeaponDenomination()?.familyId;
    const requestKey = `${selectionKey}|${familyId ?? ''}`;
    this.#tubeDenominationRequestKey.set(requestKey);
    this.#tubeDenominations.set([]);
    if (familyId === undefined || this.tubeDisabled()) return;

    try {
      const denominations = await this.#armamentCatalogService.loadArmamentDenominations('TUBE', familyId);
      if (this.#tubeDenominationRequestKey() !== requestKey) return;
      this.#tubeDenominations.set(denominations);
    } catch {
      if (this.#tubeDenominationRequestKey() === requestKey) this.#tubeDenominations.set([]);
    }
  }

  async #loadSelectedSerialItemsAfterTubeDenominations(): Promise<void> {
    const selectionKey = this.#selectorKey();
    await this.#loadSelectedTubeDenominations();
    if (selectionKey !== this.#selectorKey()) return;
    await this.#loadSelectedSerialItems();
  }

  async #loadSelectedSerialItems(): Promise<void> {
    const selectionKey = this.#selectorKey();
    const armament = this.selectedPlanningArmament();
    const weaponDenomination = this.#selectedWeaponDenomination();
    const selectedWeaponItem = this.#findSelectedItem(this.#weaponItems(), this.formModel().arma);
    const weaponDenominationId =
      selectedWeaponItem?.denominationId ??
      (weaponDenomination
        ? Number(weaponDenomination.id)
        : this.#numericEquipmentId(
            armament?.weaponExternalId === undefined ? null : String(armament.weaponExternalId),
          ));
    const itemType = (armament?.itemType ?? armament?.weaponType)?.toUpperCase() === 'MORTAR' ? 'MORTAR' : 'WEAPON';
    const selectedTubeItem = this.#findSelectedItem(this.#tubeItems(), this.formModel().tubo);
    const tubeDenomination = this.tubeDisabled()
      ? undefined
      : this.#findPlannedDenomination(this.#tubeDenominations(), armament?.tubeExternalId, armament?.tubeName);
    const tubeDenominationId =
      selectedTubeItem?.denominationId ??
      (tubeDenomination
        ? Number(tubeDenomination.id)
        : this.#numericEquipmentId(armament?.tubeExternalId === undefined ? null : String(armament.tubeExternalId)));

    this.#serialItemsRequestKey.set(selectionKey);
    this.#weaponSerialItems.set([]);
    this.#tubeSerialItems.set([]);

    if (weaponDenominationId === null || !Number.isInteger(weaponDenominationId)) return;

    let weaponItems: ArmamentEquipmentItem[] = [];
    let tubeItems: ArmamentEquipmentItem[] = [];
    try {
      weaponItems = await this.#armamentCatalogService.loadArmamentEquipmentItems(itemType, weaponDenominationId);
    } catch {
      // Keep tube serial lookup independent from a failed weapon catalog request.
    }
    if (this.#serialItemsRequestKey() !== selectionKey || this.#selectorKey() !== selectionKey) return;

    if (tubeDenominationId !== null && Number.isInteger(tubeDenominationId)) {
      try {
        tubeItems = await this.#armamentCatalogService.loadArmamentEquipmentItems('TUBE', tubeDenominationId);
      } catch {
        // Keep weapon serials available when tube catalog request fails.
      }
    }
    if (this.#serialItemsRequestKey() !== selectionKey || this.#selectorKey() !== selectionKey) return;

    const selectedWeapon = this.#findSelectedItem(this.#weaponItems(), this.formModel().arma);
    const selectedTube = this.#findSelectedItem(this.#tubeItems(), this.formModel().tubo);
    this.#weaponSerialItems.set(
      selectedWeapon && !weaponItems.some((item) => String(item.id) === String(selectedWeapon.id))
        ? [...weaponItems, selectedWeapon]
        : weaponItems,
    );
    this.#tubeSerialItems.set(
      selectedTube && !tubeItems.some((item) => String(item.id) === String(selectedTube.id))
        ? [...tubeItems, selectedTube]
        : tubeItems,
    );
  }

  #weaponItemId(itemId: string): string | null {
    const item = this.#weaponItems().find((candidate) => String(candidate.id) === itemId);
    if (!item) return null;

    const armament = this.selectedPlanningArmament();
    const plannedDenominationId =
      this.#selectedWeaponDenomination()?.id ??
      this.#findEquipmentItemByExternalId(this.#weaponItems(), armament?.weaponExternalId, armament?.weaponName)
        ?.denominationId;
    if (plannedDenominationId !== undefined && String(item.denominationId) !== String(plannedDenominationId)) {
      return null;
    }

    return String(item.id);
  }

  #numericEquipmentId(value: string | null): number | null {
    if (!value) return null;
    const id = Number(value);
    return Number.isInteger(id) ? id : null;
  }

  #requestForIdentity(
    identity: { arma: string | null; tubo: string | null },
    observations: string | null = this.formModel().observations || null,
  ): ShotArmamentRequest {
    return {
      weaponId: this.#numericEquipmentId(identity.arma),
      tubeId: this.#numericEquipmentId(identity.tubo),
      observations,
    };
  }

  #requestForActiveEquipment(): ShotArmamentRequest {
    return this.#requestForIdentity(this.#activeEquipmentIdentity());
  }

  #equipmentDraftKey(serie: string, disparo: string, weaponId: number | null, tubeId: number | null): string {
    return JSON.stringify([serie, disparo, weaponId, tubeId]);
  }

  #findArmamentDraft(identity: { arma: string | null; tubo: string | null }) {
    const { serie, disparo } = this.#activeShotSelection();
    const request = this.#requestForIdentity(identity);
    if (!serie || !disparo || request.weaponId === null) return null;
    const key = this.#equipmentDraftKey(serie, disparo, request.weaponId, request.tubeId);
    return this.#store.armamentEquipmentDrafts()[key] ?? null;
  }

  #persistCurrentConfiguration(): void {
    const { serie, disparo } = this.#activeShotSelection();
    const request = this.#requestForActiveEquipment();
    if (!serie || !disparo || request.weaponId === null) return;
    const key = this.#equipmentDraftKey(serie, disparo, request.weaponId, request.tubeId);
    this.#store.updateArmamentEquipmentDraft(key, request);
  }

  #applyArmamentDraft(
    identity: { arma: string | null; tubo: string | null },
    draft: ShotArmamentRequest | undefined,
  ): void {
    const request = draft ?? this.#requestForIdentity(identity, this.selectedPlanningArmament()?.observations ?? null);
    const selectedIdentity = {
      arma: request.weaponId === null ? identity.arma : (this.#weaponItemId(String(request.weaponId)) ?? identity.arma),
      tubo: request.tubeId === null ? null : String(request.tubeId) || identity.tubo,
    };
    this.#activeEquipmentIdentity.set(selectedIdentity);
    const observations = request.observations ?? this.selectedPlanningArmament()?.observations ?? '';
    this.formModel.update((current) => ({
      ...current,
      arma: selectedIdentity.arma,
      tubo: selectedIdentity.tubo,
      observations,
    }));
    this.#store.updateArmamentIntroduction({
      arma: selectedIdentity.arma,
      serieArma: this.#findSelectedItem(this.#weaponItems(), selectedIdentity.arma)?.serialNumber ?? null,
      tubo: selectedIdentity.tubo,
      serieTubo: this.#findSelectedItem(this.#tubeItems(), selectedIdentity.tubo)?.serialNumber ?? null,
      observations,
    });
  }

  /** Abre el modal de configuración masiva */
  async openMassConfig(): Promise<void> {
    if (this.#store.isTrialReadOnly() || !this.canMassConfigure()) return;
    const state = this.#store.armamentIntroduction();
    const result = await firstValueFrom(
      this.#dialog
        .open(ArmamentIntroductionMassConfigDialog, {
          data: {
            fireTrialId: this.#store.fireTrialId() ?? '',
            serieOptions: this.serieOptions(),
            armaOptions: this.armaOptions(),
            weaponItems: this.#weaponItems(),
            tuboOptions: this.tuboOptions(),
            tubeItems: this.#tubeItems(),
            planningArmament: this.#planningArmament(),
            current: {
              arma: state.arma,
              tubo: state.tubo,
              observations: state.observations,
            },
          },
        })
        .afterClosed(),
    );

    if (result) {
      const selectedWeapon = this.#findSelectedItem(this.#weaponItems(), String(result.weaponId));
      const selectedTube =
        result.tubeId === null ? undefined : this.#findSelectedItem(this.#tubeItems(), String(result.tubeId));
      const serie = result.assignedSeriesIds[0] ?? state.serie;
      const disparo = state.disparo;
      const arma = selectedWeapon ? String(selectedWeapon.id) : String(result.weaponId);
      const tubo = result.tubeId === null ? null : selectedTube ? String(selectedTube.id) : String(result.tubeId);
      const request: ShotArmamentRequest = {
        weaponId: this.#numericEquipmentId(arma),
        tubeId: this.#numericEquipmentId(tubo),
        observations: result.observations || null,
      };

      this.#activeShotSelection.set({ serie, disparo });
      this.#activeEquipmentIdentity.set({ arma, tubo });
      this.formModel.update((current) => ({
        ...current,
        serie,
        disparo,
        arma,
        tubo,
        observations: result.observations,
      }));
      this.#store.updateArmamentIntroduction({
        serie,
        disparo,
        arma,
        serieArma: selectedWeapon?.serialNumber ?? null,
        tubo,
        serieTubo: selectedTube?.serialNumber ?? null,
        observations: result.observations,
      });
      if (serie && disparo && request.weaponId !== null) {
        const key = this.#equipmentDraftKey(serie, disparo, request.weaponId, request.tubeId);
        this.#store.saveArmamentEquipmentDraft(key, request);
      }
      this.#weaponSerialItems.update((items) =>
        selectedWeapon && !items.some((item) => String(item.id) === String(selectedWeapon.id))
          ? [...items, selectedWeapon]
          : items,
      );
      this.#tubeSerialItems.update((items) =>
        selectedTube && !items.some((item) => String(item.id) === String(selectedTube.id))
          ? [...items, selectedTube]
          : items,
      );
    }
  }
}
