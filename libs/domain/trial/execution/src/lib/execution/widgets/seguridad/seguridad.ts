import type { Signal } from '@angular/core';
import { Component, ViewEncapsulation, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { injectTrialShots } from '@intaqalab/data-access-planning';
import { IntaIconComponent } from '@intaqalab/ui';
import { TranslatePipe } from '@ngx-translate/core';

import type { SeguridadState } from '../../../+state/execution-state.models';
import { ExecutionStore } from '../../../+state/execution.store';
import { ReadonlyContentDirective } from '../../directives/readonly-content.directive';
import type { WidgetFormState } from '../../models/execution-grid.models';
import { WidgetStateService } from '../../services/widget-state.service';
import { BaseFormWidgetComponent } from '../base-widget.component';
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

type SeguridadTab = 'convencional' | 'alta-velocidad';

interface SeguridadSelectsModel {
  serie: string | null;
  disparo: string | null;
  pruebaCamara: string | null;
  pruebaGrabador: string | null;
  pruebaCanal: string | null;
  blancoCamara: string | null;
  blancoGrabador: string | null;
  blancoCanal: string | null;
  bocaCamara: string | null;
  bocaGrabador: string | null;
  bocaCanal: string | null;
  cierreCamara: string | null;
  cierreGrabador: string | null;
  cierreCanal: string | null;
  piqueCamara: string | null;
  piqueGrabador: string | null;
  piqueCanal: string | null;
}

@Component({
  selector: 'inta-seguridad',
  imports: [
    FormField,
    ReadonlyContentDirective,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    TranslatePipe,
    IntaIconComponent,
    ShotEditButton,
  ],
  template: `
    <div class="h-full rounded-2xl bg-white p-4 flex flex-col gap-2">
      <!-- ── Header ──────────────────────────────────────────────────────── -->
      <div class="flex items-center justify-between shrink-0">
        <div class="flex items-center gap-2">
          <ui-inta-icon name="edit_line" color="var(--inta-button)" />
          <h3 class="text-sm font-semibold text-gray-700 leading-tight truncate">
            {{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.TITLE' | translate }}
          </h3>
        </div>
        <div class="flex items-center gap-1.5 shrink-0 self-start">
          <inta-shot-edit-button [lock]="shotLock" />
          <span class="px-2.5 py-0.5 rounded-full text-xs font-semibold" [class]="estadoClass()">
            {{ estadoLabel() }}
          </span>
        </div>
      </div>

      <!-- ── Serie + Disparo ─────────────────────────────────────────────── -->
      <div class="flex gap-2 shrink-0">
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="flex-1 small-select">
          <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.SERIE_LABEL' | translate }}</mat-label>
          <mat-select [formField]="myForm.serie" (selectionChange)="onSerieSelected($event.value)">
            @for (opt of serieOptions(); track opt.value) {
              <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
        <mat-form-field appearance="outline" subscriptSizing="dynamic" class="flex-1 small-select">
          <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.DISPARO_LABEL' | translate }}</mat-label>
          <mat-select [formField]="myForm.disparo" (selectionChange)="onDisparoSelected($event.value)">
            @for (opt of disparoOptions(); track opt.value) {
              <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>

      <!-- ── Actions + Tabs ─────────────────────────────────────────────── -->
      <div class="flex items-center gap-2 shrink-0 flex-wrap">
        <button mat-flat-button type="button" class="!p-2 !h-auto" (click)="setCurrentShot()">
          {{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.CURRENT_SHOT_BTN' | translate }}
        </button>
        <div class="flex items-center gap-2 ml-auto">
          <button
            type="button"
            class="text-xs font-medium px-3 py-1 rounded-full transition-colors whitespace-nowrap cursor-pointer"
            [class]="
              activeTab() === 'alta-velocidad'
                ? 'bg-[var(--inta-button)] text-white'
                : 'bg-[var(--inta-button)]/50 text-white'
            "
            (click)="setTab('alta-velocidad')"
          >
            {{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.TAB_ALTA_VELOCIDAD' | translate }}
          </button>
          <button
            type="button"
            class="text-xs font-medium px-3 py-1 rounded-full transition-colors whitespace-nowrap cursor-pointer"
            [class]="
              activeTab() === 'convencional'
                ? 'bg-[var(--inta-button)] text-white'
                : 'bg-[var(--inta-button)]/50 text-white'
            "
            (click)="setTab('convencional')"
          >
            {{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.TAB_CONVENCIONAL' | translate }}
          </button>
        </div>
      </div>

      <!-- Divider -->
      <div class="border-t-1 border-gray-200"></div>

      <!-- ── Scrollable content ──────────────────────────────────────────── -->
      <div
        class="flex-1 overflow-y-auto min-h-0 flex flex-col gap-3 pr-0.5 [&>div:not(:last-child)]:border-b-1 [&>div:not(:last-child)]:border-gray-200 [&>div:not(:last-child)]:pb-3"
        [intaReadonlyContent]="shotLock.readOnly()"
      >
        @if (activeTab() === 'convencional') {
          <!-- ── Prueba block ──────────────────────────────────────────── -->
          <div class="flex flex-col gap-2">
            <div class="grid grid-cols-3 gap-2">
              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="small-select">
                <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.CAMARA_LABEL' | translate }}</mat-label>
                <mat-select [formField]="myForm.pruebaCamara" (selectionChange)="onDraftChanged()">
                  @for (opt of camaraOptions(); track opt.value) {
                    <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="small-select">
                <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.GRABADOR_LABEL' | translate }}</mat-label>
                <mat-select [formField]="myForm.pruebaGrabador" (selectionChange)="onDraftChanged()">
                  @for (opt of grabadorOptions(); track opt.value) {
                    <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="small-select">
                <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.CANAL_LABEL' | translate }}</mat-label>
                <mat-select [formField]="myForm.pruebaCanal" (selectionChange)="onDraftChanged()">
                  @for (opt of canalOptions(); track opt.value) {
                    <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            </div>
            <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full" class="small-textarea">
              <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.PRUEBA_LABEL' | translate }}</mat-label>
              <textarea
                matInput
                rows="5"
                class="resize-none"
                [value]="pruebaTexto() ?? ''"
                (input)="pruebaTexto.set(pruebaInput.value || null); onDraftChanged()"
                #pruebaInput
              ></textarea>
            </mat-form-field>
          </div>
        }

        @if (activeTab() === 'alta-velocidad') {
          <!-- ── Blanco block ──────────────────────────────────────────── -->
          <div class="flex flex-col gap-2">
            <div class="grid grid-cols-3 gap-2">
              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="small-select">
                <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.CAMARA_LABEL' | translate }}</mat-label>
                <mat-select [formField]="myForm.blancoCamara" (selectionChange)="onDraftChanged()">
                  @for (opt of camaraOptions(); track opt.value) {
                    <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="small-select">
                <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.GRABADOR_LABEL' | translate }}</mat-label>
                <mat-select [formField]="myForm.blancoGrabador" (selectionChange)="onDraftChanged()">
                  @for (opt of grabadorOptions(); track opt.value) {
                    <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="small-select">
                <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.CANAL_LABEL' | translate }}</mat-label>
                <mat-select [formField]="myForm.blancoCanal" (selectionChange)="onDraftChanged()">
                  @for (opt of canalOptions(); track opt.value) {
                    <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            </div>
            <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full" class="small-textarea">
              <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.BLANCO_LABEL' | translate }}</mat-label>
              <textarea
                matInput
                rows="4"
                class="resize-none"
                [value]="blancoTexto() ?? ''"
                (input)="blancoTexto.set(blancoInput.value || null); onDraftChanged()"
                #blancoInput
              ></textarea>
            </mat-form-field>
          </div>

          <!-- ── Boca block ────────────────────────────────────────────── -->
          <div class="flex flex-col gap-2">
            <div class="grid grid-cols-3 gap-2">
              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="small-select">
                <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.CAMARA_LABEL' | translate }}</mat-label>
                <mat-select [formField]="myForm.bocaCamara" (selectionChange)="onDraftChanged()">
                  @for (opt of camaraOptions(); track opt.value) {
                    <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="small-select">
                <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.GRABADOR_LABEL' | translate }}</mat-label>
                <mat-select [formField]="myForm.bocaGrabador" (selectionChange)="onDraftChanged()">
                  @for (opt of grabadorOptions(); track opt.value) {
                    <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="small-select">
                <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.CANAL_LABEL' | translate }}</mat-label>
                <mat-select [formField]="myForm.bocaCanal" (selectionChange)="onDraftChanged()">
                  @for (opt of canalOptions(); track opt.value) {
                    <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            </div>
            <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full" class="small-textarea">
              <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.BOCA_LABEL' | translate }}</mat-label>
              <textarea
                matInput
                rows="4"
                class="resize-none"
                [value]="bocaTexto() ?? ''"
                (input)="bocaTexto.set(bocaInput.value || null); onDraftChanged()"
                #bocaInput
              ></textarea>
            </mat-form-field>
          </div>

          <!-- ── Cierre block ──────────────────────────────────────────── -->
          <div class="flex flex-col gap-2">
            <div class="grid grid-cols-3 gap-2">
              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="small-select">
                <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.CAMARA_LABEL' | translate }}</mat-label>
                <mat-select [formField]="myForm.cierreCamara" (selectionChange)="onDraftChanged()">
                  @for (opt of camaraOptions(); track opt.value) {
                    <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="small-select">
                <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.GRABADOR_LABEL' | translate }}</mat-label>
                <mat-select [formField]="myForm.cierreGrabador" (selectionChange)="onDraftChanged()">
                  @for (opt of grabadorOptions(); track opt.value) {
                    <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="small-select">
                <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.CANAL_LABEL' | translate }}</mat-label>
                <mat-select [formField]="myForm.cierreCanal" (selectionChange)="onDraftChanged()">
                  @for (opt of canalOptions(); track opt.value) {
                    <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            </div>
            <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full" class="small-textarea">
              <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.CIERRE_LABEL' | translate }}</mat-label>
              <textarea
                matInput
                rows="4"
                class="resize-none"
                [value]="cierreTexto() ?? ''"
                (input)="cierreTexto.set(cierreInput.value || null); onDraftChanged()"
                #cierreInput
              ></textarea>
            </mat-form-field>
          </div>

          <!-- ── Pique block ───────────────────────────────────────────── -->
          <div class="flex flex-col gap-2">
            <div class="grid grid-cols-3 gap-2">
              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="small-select">
                <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.CAMARA_LABEL' | translate }}</mat-label>
                <mat-select [formField]="myForm.piqueCamara" (selectionChange)="onDraftChanged()">
                  @for (opt of camaraOptions(); track opt.value) {
                    <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="small-select">
                <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.GRABADOR_LABEL' | translate }}</mat-label>
                <mat-select [formField]="myForm.piqueGrabador" (selectionChange)="onDraftChanged()">
                  @for (opt of grabadorOptions(); track opt.value) {
                    <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
              <mat-form-field appearance="outline" subscriptSizing="dynamic" class="small-select">
                <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.CANAL_LABEL' | translate }}</mat-label>
                <mat-select [formField]="myForm.piqueCanal" (selectionChange)="onDraftChanged()">
                  @for (opt of canalOptions(); track opt.value) {
                    <mat-option [value]="opt.value">{{ opt.label }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            </div>
            <mat-form-field appearance="outline" subscriptSizing="dynamic" class="w-full" class="small-textarea">
              <mat-label>{{ 'TRIAL_EXECUTION.WIDGETS.SEGURIDAD.PIQUE_LABEL' | translate }}</mat-label>
              <textarea
                matInput
                rows="4"
                class="resize-none"
                [value]="piqueTexto() ?? ''"
                (input)="piqueTexto.set(piqueInput.value || null); onDraftChanged()"
                #piqueInput
              ></textarea>
            </mat-form-field>
          </div>
        }
      </div>
    </div>
  `,
  encapsulation: ViewEncapsulation.None,
})
export class SeguridadWidget extends BaseFormWidgetComponent {
  readonly widgetId = input.required<string>();
  override readonly widgetStateService = inject(WidgetStateService);
  readonly #store = inject(ExecutionStore, { skipSelf: true });
  readonly #trialShots = injectTrialShots();
  #hasManualSelection = false;

  protected readonly shotLock = injectShotFormLock(() => ({
    serie: this.formModel().serie,
    disparo: this.formModel().disparo,
  }));

  // ── UI state ──────────────────────────────────────────────────────────────
  protected readonly activeTab = signal<SeguridadTab>('convencional');

  // ── Options from store ────────────────────────────────────────────────────
  protected readonly serieOptions = computed(() =>
    mapPlanningSeriesToOptions(
      this.#trialShots.series() ?? this.#store.planningSeries(),
      this.#store.seguridad().serieOptions,
    ),
  );
  protected readonly disparoOptions = computed(() =>
    buildDisparoOptions({
      selectedSerie: this.formModel().serie,
      executionProgress: this.#store.executionProgress(),
      planningSeries: this.#trialShots.series() ?? this.#store.planningSeries(),
      storedOptions: this.#store.seguridad().disparoOptions,
    }),
  );
  protected readonly camaraOptions = computed(() => this.#store.seguridad().camaraOptions);
  protected readonly grabadorOptions = computed(() => this.#store.seguridad().grabadorOptions);
  protected readonly canalOptions = computed(() => this.#store.seguridad().canalOptions);

  // ── Estado del disparo ────────────────────────────────────────────────────
  protected readonly estadoDisparo = computed(() =>
    mapSelectedShotStatus(
      this.#store.executionProgress(),
      this.formModel().serie,
      this.formModel().disparo,
      this.#store.activeSerieId(),
      this.#store.activeShotId(),
      this.#store.seguridad().estadoDisparo,
      this.#store.isExecutionStarted(),
    ),
  );

  protected readonly estadoLabel = computed(() => mapSelectedShotStatusLabel(this.estadoDisparo()));
  protected readonly estadoClass = computed(() => mapSelectedShotStatusClass(this.estadoDisparo()));

  // ── Form model (selects) ──────────────────────────────────────────────────
  protected readonly formModel = signal<SeguridadSelectsModel>(this.#selectsFromStore());
  protected readonly myForm = form(this.formModel);
  readonly #activeDraftSelection = signal({
    serie: this.formModel().serie,
    disparo: this.formModel().disparo,
  });

  // ── Text signals (textareas) ──────────────────────────────────────────────
  protected readonly pruebaTexto = signal<string | null>(this.#store.seguridad().prueba.texto);
  protected readonly blancoTexto = signal<string | null>(this.#store.seguridad().blanco.texto);
  protected readonly bocaTexto = signal<string | null>(this.#store.seguridad().boca.texto);
  protected readonly cierreTexto = signal<string | null>(this.#store.seguridad().cierre.texto);
  protected readonly piqueTexto = signal<string | null>(this.#store.seguridad().pique.texto);

  // ── Dirty tracking via snapshot ───────────────────────────────────────────
  readonly #savedSnapshot = signal(this.#currentSnapshot());

  protected readonly isDirty = computed(() => {
    const current = JSON.stringify(this.#currentSnapshot());
    const saved = JSON.stringify(this.#savedSnapshot());
    return current !== saved;
  });

  // ── FormWidget implementation ─────────────────────────────────────────────
  readonly formState: Signal<WidgetFormState> = computed(() => ({
    widgetId: this.widgetId(),
    dirty: this.isDirty(),
    touched: this.isDirty(),
    valid: this.myForm().valid(),
    hasChanges: this.isDirty(),
  }));

  constructor() {
    super();
    effect(() => {
      const selection = resolveInitialShotSelection({
        seriesOptions: this.serieOptions(),
        activeSerieId: this.#store.activeSerieId(),
        activeShotId: this.#store.activeShotId(),
        getShotOptions: (serieId) =>
          buildDisparoOptions({
            selectedSerie: serieId,
            executionProgress: this.#store.executionProgress(),
            planningSeries: this.#trialShots.series() ?? this.#store.planningSeries(),
            storedOptions: this.#store.seguridad().disparoOptions,
          }),
      });
      if (this.#hasManualSelection || !selection.serie || !selection.disparo) return;
      untracked(() => {
        this.#switchShot(selection.serie, selection.disparo);
      });
    });
  }

  onSerieSelected(serie: string | null): void {
    this.#hasManualSelection = true;
    const disparo =
      buildDisparoOptions({
        selectedSerie: serie,
        executionProgress: this.#store.executionProgress(),
        planningSeries: this.#trialShots.series() ?? this.#store.planningSeries(),
        storedOptions: this.#store.seguridad().disparoOptions,
      })[0]?.value ?? null;
    this.#switchShot(serie, disparo);
  }

  onDisparoSelected(disparo: string | null): void {
    this.#hasManualSelection = true;
    this.#switchShot(this.formModel().serie, disparo);
  }

  setCurrentShot(): void {
    this.#switchShot(
      this.#store.activeSerieId() ?? this.formModel().serie,
      this.#store.activeShotId() ?? this.formModel().disparo,
    );
  }

  setTab(tab: SeguridadTab): void {
    this.activeTab.set(tab);
  }

  resetForm(): void {
    const { serie, disparo } = this.#activeDraftSelection();
    const key = this.#draftKey(serie, disparo);
    const baseline = key ? this.#store.seguridadShotDrafts()[key]?.baseline : undefined;
    const restored = baseline ?? this.#emptyShotState(serie, disparo);
    if (key) this.#store.updateSeguridadShotDraft(key, restored);
    this.#applyShotState(restored);
    this.#savedSnapshot.set(this.#currentSnapshot());
    this.shotLock.lock();
  }

  async saveForm(): Promise<void> {
    if (this.shotLock.readOnly()) return;
    const { serie, disparo } = this.#activeDraftSelection();
    const stateForShot = this.#stateFromForm(serie, disparo);
    this.#store.updateSeguridad(stateForShot);
    const key = this.#draftKey(serie, disparo);
    if (key) this.#store.saveSeguridadShotDraft(key, stateForShot);
    this.#savedSnapshot.set(this.#currentSnapshot());
    this.shotLock.lock();
  }

  onDraftChanged(): void {
    this.#persistCurrentDraft();
  }

  // ── Private helpers ───────────────────────────────────────────────────────
  #selectsFromState(s: SeguridadState): SeguridadSelectsModel {
    return {
      serie: s.serie,
      disparo: s.disparo,
      pruebaCamara: s.prueba.camara,
      pruebaGrabador: s.prueba.grabador,
      pruebaCanal: s.prueba.canal,
      blancoCamara: s.blanco.camara,
      blancoGrabador: s.blanco.grabador,
      blancoCanal: s.blanco.canal,
      bocaCamara: s.boca.camara,
      bocaGrabador: s.boca.grabador,
      bocaCanal: s.boca.canal,
      cierreCamara: s.cierre.camara,
      cierreGrabador: s.cierre.grabador,
      cierreCanal: s.cierre.canal,
      piqueCamara: s.pique.camara,
      piqueGrabador: s.pique.grabador,
      piqueCanal: s.pique.canal,
    };
  }

  #selectsFromStore(): SeguridadSelectsModel {
    return this.#selectsFromState(this.#store.seguridad());
  }

  #draftKey(serie: string | null, disparo: string | null): string | null {
    return serie && disparo ? JSON.stringify([serie, disparo]) : null;
  }

  #switchShot(serie: string | null, disparo: string | null): void {
    const currentSelection = this.#activeDraftSelection();
    const currentKey = this.#draftKey(currentSelection.serie, currentSelection.disparo);
    const nextKey = this.#draftKey(serie, disparo);

    if (currentKey === nextKey) {
      if (nextKey && !this.#store.seguridadShotDrafts()[nextKey]) {
        const currentState = this.#stateFromForm(serie, disparo);
        this.#store.initializeSeguridadShotDraft(nextKey, currentState);
      }
      this.formModel.update((current) => ({ ...current, serie, disparo }));
      this.#savedSnapshot.set(this.#currentSnapshot());
      return;
    }

    this.#persistCurrentDraft();
    this.#activeDraftSelection.set({ serie, disparo });
    this.formModel.update((current) => ({ ...current, serie, disparo }));

    if (!nextKey) {
      this.#applyShotState(this.#emptyShotState(serie, disparo));
      this.#savedSnapshot.set(this.#currentSnapshot());
      this.shotLock.lock();
      return;
    }

    const savedDraft = this.#store.seguridadShotDrafts()[nextKey];
    const nextState = savedDraft?.draft ?? this.#emptyShotState(serie, disparo);
    if (!savedDraft) this.#store.initializeSeguridadShotDraft(nextKey, nextState);
    this.#applyShotState(nextState);
    this.#savedSnapshot.set(this.#currentSnapshot());
    this.shotLock.lock();
  }

  #persistCurrentDraft(): void {
    const { serie, disparo } = this.#activeDraftSelection();
    const key = this.#draftKey(serie, disparo);
    if (!key) return;
    const currentState = this.#stateFromForm(serie, disparo);
    if (!this.#store.seguridadShotDrafts()[key]) {
      this.#store.initializeSeguridadShotDraft(key, currentState);
    }
    this.#store.updateSeguridadShotDraft(key, currentState);
  }

  #stateFromForm(serie: string | null, disparo: string | null): SeguridadState {
    const model = this.formModel();
    return {
      ...this.#store.seguridad(),
      serie,
      disparo,
      prueba: {
        camara: model.pruebaCamara,
        grabador: model.pruebaGrabador,
        canal: model.pruebaCanal,
        texto: this.pruebaTexto(),
      },
      blanco: {
        camara: model.blancoCamara,
        grabador: model.blancoGrabador,
        canal: model.blancoCanal,
        texto: this.blancoTexto(),
      },
      boca: { camara: model.bocaCamara, grabador: model.bocaGrabador, canal: model.bocaCanal, texto: this.bocaTexto() },
      cierre: {
        camara: model.cierreCamara,
        grabador: model.cierreGrabador,
        canal: model.cierreCanal,
        texto: this.cierreTexto(),
      },
      pique: {
        camara: model.piqueCamara,
        grabador: model.piqueGrabador,
        canal: model.piqueCanal,
        texto: this.piqueTexto(),
      },
    };
  }

  #emptyShotState(serie: string | null, disparo: string | null): SeguridadState {
    const block = { camara: null, grabador: null, canal: null, texto: null };
    return {
      ...this.#store.seguridad(),
      serie,
      disparo,
      prueba: { ...block },
      blanco: { ...block },
      boca: { ...block },
      cierre: { ...block },
      pique: { ...block },
    };
  }

  #applyShotState(stateForShot: SeguridadState): void {
    this.formModel.set(this.#selectsFromState(stateForShot));
    this.pruebaTexto.set(stateForShot.prueba.texto);
    this.blancoTexto.set(stateForShot.blanco.texto);
    this.bocaTexto.set(stateForShot.boca.texto);
    this.cierreTexto.set(stateForShot.cierre.texto);
    this.piqueTexto.set(stateForShot.pique.texto);
    this.#store.updateSeguridad(stateForShot);
  }

  #currentSnapshot() {
    return {
      ...this.formModel(),
      pruebaTexto: this.pruebaTexto(),
      blancoTexto: this.blancoTexto(),
      bocaTexto: this.bocaTexto(),
      cierreTexto: this.cierreTexto(),
      piqueTexto: this.piqueTexto(),
    };
  }
}
