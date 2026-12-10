import type { OnInit } from '@angular/core';
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FormField, apply, applyEach, disabled, form, max, required } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import type { MasterData, TargetDimension, TargetThickness } from '@intaqalab/models';
import { MeasureUnitEnum, SHOT_CONDITIONS_UNIT_OPTIONS } from '@intaqalab/models';
import {
  Badge,
  ErrorState,
  InputSelect,
  InputSelectInput,
  IntaIconComponent,
  MatSelectClearable,
  Skeleton,
  SkeletonTable,
  ValueTooltip,
} from '@intaqalab/ui';
import {
  IntaDatePipe,
  LocaleDecimalInputDirective,
  NoNegativeValuesDirective,
  RangePipe,
  TrialStatusLabelPipe,
  boundedNumberSchema,
} from '@intaqalab/utils';
import { TranslatePipe } from '@ngx-translate/core';

import { PlanningGeneralDataStore } from '../../+state/planning-general-data.store';
import type { PlanningFormSnapshotEvent } from '../../models/planning-shell.model';
import type { Serie, Shot } from '../../models/shooting-conditions.model';
import { MAX_ANGULAR_VALUE, MAX_DISTANCE_VALUE, MAX_WEIGHT_VALUE } from '../../models/shooting-conditions.model';
import { ShootingConditionsService } from '../../services/shooting-conditions.service';
import { MassiveConfigurationDialog } from './massive-configuration-dialog/massive-configuration-dialog';
import { buildSeriesFromStore, mapDataToRequest } from './shooting-conditions.mapper';

@Component({
  selector: 'inta-shooting-conditions',
  imports: [
    TranslatePipe,
    FormsModule,
    MatExpansionModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSelectClearable,
    MatButtonModule,
    MatIconModule,
    MatTableModule,
    ValueTooltip,
    FormField,
    IntaDatePipe,
    Badge,
    TrialStatusLabelPipe,
    IntaIconComponent,
    NoNegativeValuesDirective,
    InputSelect,
    InputSelectInput,
    LocaleDecimalInputDirective,
    Skeleton,
    SkeletonTable,
    RangePipe,
    ErrorState,
  ],
  template: `
    @if (isLoadingView()) {
      <div class="w-full min-w-0 space-y-4">
        <!-- Header skeleton -->
        <div class="flex items-center justify-between mt-6 mb-8">
          <div class="flex gap-2">
            <ui-skeleton variant="rectangle" width="100px" height="36px" animation="wave" />
            <ui-skeleton variant="rectangle" width="100px" height="36px" animation="wave" />
          </div>
          <ui-skeleton variant="button" width="220px" height="40px" animation="wave" />
        </div>

        <!-- Expansion Panels skeleton -->
        <div class="flex flex-col gap-6">
          @for (i of 3 | range; track i) {
            <div class="border border-slate-200 rounded-xl overflow-hidden bg-gray-200">
              <div class="h-12 px-6 flex items-center justify-between bg-gray-200">
                <ui-skeleton variant="text" width="120px" height="1.25rem" animation="wave" />
                <ui-skeleton variant="circle" width="24px" height="24px" animation="wave" />
              </div>
              @if (i === 0) {
                <div class="p-4 bg-white space-y-4">
                  <ui-skeleton variant="text" width="180px" height="1.25rem" animation="wave" />
                  <ui-skeleton-table [rows]="2" [columns]="11" />
                </div>
              }
            </div>
          }
        </div>

        <!-- Action buttons skeleton -->
        <div class="mt-10 flex gap-4 justify-end">
          <ui-skeleton variant="button" width="140px" height="40px" animation="wave" />
          <ui-skeleton variant="button" width="100px" height="40px" animation="wave" />
        </div>
      </div>
    } @else if (viewError()) {
      <ui-error-state
        [title]="'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.ERRORS.LOAD_FAILED_TITLE' | translate"
        [message]="'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.ERRORS.LOAD_FAILED_DETAIL' | translate"
      />
    } @else {
      <div class="w-full min-w-0 space-y-4">
        <div class="flex items-center justify-between mt-6 mb-8">
          <div class="flex gap-2">
            <h2 class="bg-purple-200/50 text-purple-700 p-2 rounded-lg">
              {{ store.fireTrialCode() }}
            </h2>
            @if (store.fireTrial()?.status; as status) {
              <ui-badge [status]="status">
                {{ status | trialStatusLabel }}
              </ui-badge>
            }
          </div>
          @if (!readonly() && !detectPlanningChanges()) {
            <button mat-flat-button (click)="openMassiveConfigurationDialog()">
              {{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.ACTIONS.MASSIVE_CONFIG_BUTTON' | translate }}
            </button>
          }
        </div>
        <mat-accordion multi class="flex flex-col gap-6">
          @for (serie of seriesSignal(); track serie.seriesId; let serieIdx = $index) {
            <mat-expansion-panel
              class="!shadow-sm !border !border-slate-200 !rounded-xl overflow-hidden !m-0 !bg-gray-200"
              [expanded]="true"
            >
              <mat-expansion-panel-header class="!h-12 !bg-gray-200">
                <mat-panel-title class="flex items-center gap-2">
                  <h2 class="!font-medium !text-sm !text-gray-900">{{ serie.seriesName }}</h2>
                </mat-panel-title>
              </mat-expansion-panel-header>

              <div class="py-4 bg-white -mb-6 rounded-t-lg" [class.-mx-6]="!detectPlanningChanges()">
                <div class="flex items-center justify-between mb-4 px-4">
                  <h3 class="font-semibold text-sm text-gray-700">
                    {{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TITLE' | translate }}
                  </h3>
                </div>

                <div class="min-w-0 overflow-x-auto border border-slate-200">
                  <table
                    mat-table
                    class="w-full compact-table"
                    [class.min-w-max]="detectPlanningChanges()"
                    [dataSource]="serie.shots"
                    [trackBy]="trackByShotId"
                  >
                    <ng-container matColumnDef="globalNumber">
                      <th
                        *matHeaderCellDef
                        mat-header-cell
                        class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100"
                      >
                        {{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.SHOT' | translate }}
                      </th>
                      <td
                        *matCellDef="let shot; let i = index"
                        mat-cell
                        class="px-6 py-4 text-sm text-gray-900 !bg-white"
                      >
                        {{ shot.globalNumber || i + 1 }}
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="date">
                      <th
                        *matHeaderCellDef
                        mat-header-cell
                        class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100"
                      >
                        {{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.DATE' | translate }}
                      </th>
                      <td
                        *matCellDef="let shot; let i = index"
                        mat-cell
                        class="px-6 py-4 text-sm text-gray-900 !bg-white"
                      >
                        <mat-form-field
                          uiValueTooltip
                          appearance="outline"
                          class="w-full"
                          [subscriptSizing]="'dynamic'"
                        >
                          <mat-select clearable [formField]="getShotField(serieIdx, i).date">
                            @for (schedule of getTrialSchedulesResource.value(); track schedule.date) {
                              <mat-option class="truncate" [value]="schedule.date">
                                <span class="truncate">{{ schedule.date | intaDate }}</span>
                              </mat-option>
                            }
                          </mat-select>
                        </mat-form-field>
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="impactZoneId">
                      <th
                        *matHeaderCellDef
                        mat-header-cell
                        class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100"
                      >
                        {{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.IMPACT_ZONE' | translate }}
                      </th>
                      <td
                        *matCellDef="let shot; let i = index"
                        mat-cell
                        class="px-6 py-4 text-sm text-gray-900 !bg-white"
                      >
                        <mat-form-field
                          uiValueTooltip
                          appearance="outline"
                          class="w-full"
                          [subscriptSizing]="'dynamic'"
                        >
                          <mat-select clearable [formField]="getShotField(serieIdx, i).impactZoneId">
                            @for (zone of impactZones(); track zone.id) {
                              <mat-option class="truncate" [value]="zone.id">
                                <span class="truncate">{{ zone.label }}</span>
                              </mat-option>
                            }
                          </mat-select>
                        </mat-form-field>
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="targetTypeId">
                      <th
                        *matHeaderCellDef
                        mat-header-cell
                        class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100"
                      >
                        {{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.TARGET' | translate }}
                      </th>
                      <td
                        *matCellDef="let shot; let i = index"
                        mat-cell
                        class="px-6 py-4 text-sm text-gray-900 !bg-white"
                      >
                        <mat-form-field
                          uiValueTooltip
                          appearance="outline"
                          class="w-full"
                          [subscriptSizing]="'dynamic'"
                        >
                          <mat-select
                            clearable
                            [formField]="getShotField(serieIdx, i).targetTypeId"
                            (valueChange)="onTargetTypeChange(serieIdx, i, $event)"
                          >
                            @for (target of targetTypes(); track target.id) {
                              <mat-option class="truncate" [value]="target.id">
                                <span class="truncate">{{ target.label }}</span>
                              </mat-option>
                            }
                          </mat-select>
                        </mat-form-field>
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="targetMaterialId">
                      <th
                        *matHeaderCellDef
                        mat-header-cell
                        class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100"
                      >
                        {{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.TARGET_MATERIAL' | translate }}
                      </th>
                      <td
                        *matCellDef="let shot; let i = index"
                        mat-cell
                        class="px-6 py-4 text-sm text-gray-900 !bg-white"
                      >
                        @if (shot.targetTypeId) {
                          <mat-form-field
                            uiValueTooltip
                            appearance="outline"
                            class="w-full"
                            [subscriptSizing]="'dynamic'"
                          >
                            <mat-select clearable [formField]="getShotField(serieIdx, i).targetMaterialId">
                              @for (material of targetMaterials(); track material.id) {
                                <mat-option class="truncate" [value]="material.id">
                                  <span class="truncate">{{ material.label }}</span>
                                </mat-option>
                              }
                            </mat-select>
                          </mat-form-field>
                        }
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="targetDimensionsId">
                      <th
                        *matHeaderCellDef
                        mat-header-cell
                        class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100"
                      >
                        {{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.TARGET_DIMENSIONS' | translate }}
                      </th>
                      <td
                        *matCellDef="let shot; let i = index"
                        mat-cell
                        class="px-6 py-4 text-sm text-gray-900 !bg-white"
                      >
                        @if (shot.targetTypeId) {
                          <mat-form-field
                            uiValueTooltip
                            appearance="outline"
                            class="w-full"
                            [subscriptSizing]="'dynamic'"
                          >
                            <mat-select
                              clearable
                              matNativeControl
                              [formField]="getShotField(serieIdx, i).targetDimensionsId"
                            >
                              @for (dimension of targetDimensions(); track dimension.id) {
                                <mat-option class="truncate" [value]="dimension.id">
                                  <span class="truncate">{{ dimension.label }}</span>
                                </mat-option>
                              }
                            </mat-select>
                          </mat-form-field>
                        }
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="targetThicknessId">
                      <th
                        *matHeaderCellDef
                        mat-header-cell
                        class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100"
                      >
                        {{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.TARGET_THICKNESS' | translate }}
                      </th>
                      <td
                        *matCellDef="let shot; let i = index"
                        mat-cell
                        class="px-6 py-4 text-sm text-gray-900 !bg-white"
                      >
                        @if (shot.targetTypeId) {
                          <mat-form-field
                            uiValueTooltip
                            appearance="outline"
                            class="w-full"
                            [subscriptSizing]="'dynamic'"
                          >
                            <mat-select clearable [formField]="getShotField(serieIdx, i).targetThicknessId">
                              @for (thickness of targetThicknesses(); track thickness.id) {
                                <mat-option class="truncate" [value]="thickness.id">
                                  <span class="truncate">{{ thickness.name }}</span>
                                </mat-option>
                              }
                            </mat-select>
                          </mat-form-field>
                        }
                      </td>
                    </ng-container>

                    <!-- ── Campos numéricos con ui-input-select ───────────── -->

                    <ng-container matColumnDef="distance">
                      <th
                        *matHeaderCellDef
                        mat-header-cell
                        class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100"
                      >
                        {{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.DISTANCE' | translate }}
                      </th>
                      <td
                        *matCellDef="let shot; let i = index"
                        mat-cell
                        class="px-3 py-2 text-sm text-gray-900 !bg-white min-w-[160px]"
                      >
                        @if (shot.targetTypeId) {
                          <ui-input-select
                            placeholder="0"
                            label="{{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.DISTANCE' | translate }}"
                            [opciones]="unitOptions.distance"
                            [showLabel]="false"
                            [disabled]="isShotReadonly(shot.shotId)"
                            [value]="{ value: shot.distance?.toString() ?? '', unit: shot.distanceUnit }"
                            (valueChange)="onShotFieldChange(serieIdx, i, 'distance', $event)"
                          >
                            <input
                              inputSelectInput
                              libNoNegativeValues
                              libLocalDecimal
                              [formField]="getShotField(serieIdx, i).distance"
                            />
                          </ui-input-select>
                        }
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="targetInclination">
                      <th
                        *matHeaderCellDef
                        mat-header-cell
                        class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100"
                      >
                        {{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.INCLINATION' | translate }}
                      </th>
                      <td
                        *matCellDef="let shot; let i = index"
                        mat-cell
                        class="px-3 py-2 text-sm text-gray-900 !bg-white min-w-[160px]"
                      >
                        @if (shot.targetTypeId) {
                          <ui-input-select
                            placeholder="0"
                            label="{{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.INCLINATION' | translate }}"
                            [opciones]="unitOptions.targetInclination"
                            [showLabel]="false"
                            [disabled]="isShotReadonly(shot.shotId)"
                            [value]="{
                              value: shot.targetInclination?.toString() ?? '',
                              unit: shot.targetInclinationUnit,
                            }"
                            (valueChange)="onShotFieldChange(serieIdx, i, 'targetInclination', $event)"
                          >
                            <input
                              inputSelectInput
                              libNoNegativeValues
                              libLocalDecimal
                              [formField]="getShotField(serieIdx, i).targetInclination"
                            />
                          </ui-input-select>
                        }
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="orientation">
                      <th
                        *matHeaderCellDef
                        mat-header-cell
                        class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100"
                      >
                        {{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.ORIENTATION' | translate }}
                      </th>
                      <td
                        *matCellDef="let shot; let i = index"
                        mat-cell
                        class="px-3 py-2 text-sm text-gray-900 !bg-white min-w-[160px]"
                      >
                        <ui-input-select
                          placeholder="0"
                          label="{{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.ORIENTATION' | translate }}"
                          [opciones]="unitOptions.orientation"
                          [showLabel]="false"
                          [disabled]="isShotReadonly(shot.shotId)"
                          [value]="{
                            value: shot.orientation?.toString() ?? '',
                            unit: shot.orientationUnit || defaultOrientationUnit,
                          }"
                          (valueChange)="onShotFieldChange(serieIdx, i, 'orientation', $event)"
                        >
                          <input
                            inputSelectInput
                            libNoNegativeValues
                            libLocalDecimal
                            [formField]="getShotField(serieIdx, i).orientation"
                          />
                        </ui-input-select>
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="elevation">
                      <th
                        *matHeaderCellDef
                        mat-header-cell
                        class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100"
                      >
                        {{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.ELEVATION' | translate }}
                      </th>
                      <td
                        *matCellDef="let shot; let i = index"
                        mat-cell
                        class="px-3 py-2 text-sm text-gray-900 !bg-white min-w-[160px]"
                      >
                        <ui-input-select
                          placeholder="0"
                          label="{{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.ELEVATION' | translate }}"
                          [opciones]="unitOptions.elevation"
                          [showLabel]="false"
                          [disabled]="isShotReadonly(shot.shotId)"
                          [value]="{ value: shot.elevation?.toString() ?? '', unit: shot.elevationUnit }"
                          (valueChange)="onShotFieldChange(serieIdx, i, 'elevation', $event)"
                        >
                          <input
                            inputSelectInput
                            libNoNegativeValues
                            libLocalDecimal
                            [formField]="getShotField(serieIdx, i).elevation"
                          />
                        </ui-input-select>
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="angle">
                      <th
                        *matHeaderCellDef
                        mat-header-cell
                        class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100"
                      >
                        {{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.ANGLE' | translate }}
                      </th>
                      <td
                        *matCellDef="let shot; let i = index"
                        mat-cell
                        class="px-3 py-2 text-sm text-gray-900 !bg-white min-w-[160px]"
                      >
                        <ui-input-select
                          placeholder="0"
                          label="{{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.ANGLE' | translate }}"
                          [opciones]="unitOptions.angle"
                          [showLabel]="false"
                          [disabled]="isShotReadonly(shot.shotId)"
                          [value]="{ value: shot.angle?.toString() ?? '', unit: shot.angleUnit }"
                          (valueChange)="onShotFieldChange(serieIdx, i, 'angle', $event)"
                        >
                          <input
                            inputSelectInput
                            libNoNegativeValues
                            libLocalDecimal
                            [formField]="getShotField(serieIdx, i).angle"
                          />
                        </ui-input-select>
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="range">
                      <th
                        *matHeaderCellDef
                        mat-header-cell
                        class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100"
                      >
                        {{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.RANGE' | translate }}
                      </th>
                      <td
                        *matCellDef="let shot; let i = index"
                        mat-cell
                        class="px-3 py-2 text-sm text-gray-900 !bg-white min-w-[160px]"
                      >
                        <ui-input-select
                          placeholder="0"
                          label="{{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.RANGE' | translate }}"
                          [opciones]="unitOptions.range"
                          [showLabel]="false"
                          [disabled]="isShotReadonly(shot.shotId)"
                          [value]="{ value: shot.range?.toString() ?? '', unit: shot.rangeUnit }"
                          (valueChange)="onShotFieldChange(serieIdx, i, 'range', $event)"
                        >
                          <input
                            inputSelectInput
                            libNoNegativeValues
                            libLocalDecimal
                            [formField]="getShotField(serieIdx, i).range"
                          />
                        </ui-input-select>
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="functioningHeight">
                      <th
                        *matHeaderCellDef
                        mat-header-cell
                        class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100"
                      >
                        {{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.FUNCTIONING_HEIGHT' | translate }}
                      </th>
                      <td
                        *matCellDef="let shot; let i = index"
                        mat-cell
                        class="px-3 py-2 text-sm text-gray-900 !bg-white min-w-[160px]"
                      >
                        <ui-input-select
                          placeholder="0"
                          label="{{
                            'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.FUNCTIONING_HEIGHT' | translate
                          }}"
                          [opciones]="unitOptions.functioningHeight"
                          [showLabel]="false"
                          [disabled]="isShotReadonly(shot.shotId)"
                          [value]="{
                            value: shot.functioningHeight?.toString() ?? '',
                            unit: shot.functioningHeightUnit,
                          }"
                          (valueChange)="onShotFieldChange(serieIdx, i, 'functioningHeight', $event)"
                        >
                          <input
                            inputSelectInput
                            libNoNegativeValues
                            libLocalDecimal
                            [formField]="getShotField(serieIdx, i).functioningHeight"
                          />
                        </ui-input-select>
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="powderWeight">
                      <th
                        *matHeaderCellDef
                        mat-header-cell
                        class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100"
                      >
                        {{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.POWDER_WEIGHT' | translate }}
                      </th>
                      <td
                        *matCellDef="let shot; let i = index"
                        mat-cell
                        class="px-3 py-2 text-sm text-gray-900 !bg-white min-w-[160px]"
                      >
                        <ui-input-select
                          placeholder="0"
                          label="{{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.POWDER_WEIGHT' | translate }}"
                          [opciones]="unitOptions.powderWeight"
                          [showLabel]="false"
                          [disabled]="isShotReadonly(shot.shotId)"
                          [value]="{ value: shot.powderWeight?.toString() ?? '', unit: shot.powderWeightUnit }"
                          (valueChange)="onShotFieldChange(serieIdx, i, 'powderWeight', $event)"
                        >
                          <input
                            inputSelectInput
                            libNoNegativeValues
                            libLocalDecimal
                            [formField]="getShotField(serieIdx, i).powderWeight"
                          />
                        </ui-input-select>
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="projectileWeight">
                      <th
                        *matHeaderCellDef
                        mat-header-cell
                        class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100"
                      >
                        {{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.PROJECTILE_WEIGHT' | translate }}
                      </th>
                      <td
                        *matCellDef="let shot; let i = index"
                        mat-cell
                        class="px-3 py-2 text-sm text-gray-900 !bg-white min-w-[160px]"
                      >
                        <ui-input-select
                          placeholder="0"
                          label="{{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.PROJECTILE_WEIGHT' | translate }}"
                          [opciones]="unitOptions.projectileWeight"
                          [showLabel]="false"
                          [disabled]="isShotReadonly(shot.shotId)"
                          [value]="{ value: shot.projectileWeight?.toString() ?? '', unit: shot.projectileWeightUnit }"
                          (valueChange)="onShotFieldChange(serieIdx, i, 'projectileWeight', $event)"
                        >
                          <input
                            inputSelectInput
                            libNoNegativeValues
                            libLocalDecimal
                            [formField]="getShotField(serieIdx, i).projectileWeight"
                          />
                        </ui-input-select>
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="nominalSpeed">
                      <th
                        *matHeaderCellDef
                        mat-header-cell
                        class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100"
                      >
                        {{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.NOMINAL_SPEED' | translate }}
                      </th>
                      <td
                        *matCellDef="let shot; let i = index"
                        mat-cell
                        class="px-3 py-2 text-sm text-gray-900 !bg-white min-w-[160px]"
                      >
                        <ui-input-select
                          placeholder="0"
                          label="{{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.NOMINAL_SPEED' | translate }}"
                          [opciones]="unitOptions.nominalSpeed"
                          [showLabel]="false"
                          [disabled]="isShotReadonly(shot.shotId)"
                          [value]="{ value: shot.nominalSpeed?.toString() ?? '', unit: shot.nominalSpeedUnit }"
                          (valueChange)="onShotFieldChange(serieIdx, i, 'nominalSpeed', $event)"
                        >
                          <input
                            inputSelectInput
                            libNoNegativeValues
                            libLocalDecimal
                            [formField]="getShotField(serieIdx, i).nominalSpeed"
                          />
                        </ui-input-select>
                      </td>
                    </ng-container>

                    <ng-container matColumnDef="observations">
                      <th
                        *matHeaderCellDef
                        mat-header-cell
                        class="text-xs font-medium text-gray-600 px-6 py-3 !bg-gray-100"
                      >
                        {{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.OBSERVATIONS' | translate }}
                      </th>
                      <td *matCellDef="let shot" mat-cell class="px-6 py-4 text-sm text-gray-900 !bg-white">
                        <button mat-icon-button class="!text-gray-600 scale-90" [title]="shot.observations">
                          <ui-inta-icon name="info" size="xxl" />
                        </button>
                      </td>
                    </ng-container>

                    <tr *matHeaderRowDef="displayedColumns()[serieIdx]" mat-header-row class="!bg-slate-50"></tr>
                    <tr
                      *matRowDef="let row; columns: displayedColumns()[serieIdx]"
                      mat-row
                      class="hover:bg-slate-50/50 transition-colors"
                    ></tr>
                  </table>
                </div>
              </div>
            </mat-expansion-panel>
          } @empty {
            <div class="py-8 text-center text-gray-400">
              <mat-icon class="!text-5xl !w-12 !h-12 mx-auto mb-2">inbox</mat-icon>
              <p>{{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.EMPTY_STATE' | translate }}</p>
            </div>
          }
        </mat-accordion>
        <div class="mt-10 flex gap-4 justify-end">
          @if (!readonly() && !detectPlanningChanges()) {
            <button mat-flat-button [disabled]="hasToBeDisabled()" (click)="saveForm()">
              {{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.ACTIONS.SAVE' | translate }}
            </button>
            <button mat-stroked-button [disabled]="hasToBeDisabled()" (click)="resetForm()">
              {{ 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.ACTIONS.CANCEL' | translate }}
            </button>
          }
        </div>
      </div>
    }
  `,
  styleUrl: './shooting-conditions.scss',
})
export class ShootingConditionsComponent implements OnInit {
  /** Si true, el componente está en modo solo lectura (el usuario no puede editar) */
  readonly readonly = input<boolean>(false);
  readonly detectPlanningChanges = input<boolean>(false);
  readonly executedShotIds = input<ReadonlyArray<string>>([]);
  readonly formSnapshotChanged = output<PlanningFormSnapshotEvent>();

  readonly #dialog = inject(MatDialog);
  readonly #store = inject(PlanningGeneralDataStore);
  readonly #shootingConditionsService = inject(ShootingConditionsService);

  protected readonly store = this.#store;
  readonly shootingConditionsService = this.#shootingConditionsService;
  readonly shootingConditionsSource = this.#shootingConditionsService.conditionsResource;
  readonly updateConditionsSource = this.#shootingConditionsService.updateConditionsResource;
  readonly getTrialSchedulesResource = this.#shootingConditionsService.getTrialSchedulesResource;
  readonly isUpdating = computed(() => this.#store.isUpdatingConditions() || this.#store.isLoadingShootingConditions());

  readonly isLoadingView = computed(
    () =>
      this.#store.isLoadingShootingConditions() ||
      this.#shootingConditionsService.conditionsResource.isLoading() ||
      this.#shootingConditionsService.getTrialSchedulesResource.isLoading(),
  );

  readonly viewError = computed(
    () =>
      !!this.#shootingConditionsService.conditionsResource.error() ||
      !!this.#shootingConditionsService.getTrialSchedulesResource.error(),
  );

  readonly targetTypes = signal<MasterData[] | undefined>(undefined);
  readonly targetMaterials = signal<MasterData[] | undefined>(undefined);
  readonly targetDimensions = signal<TargetDimension[] | undefined>(undefined);
  readonly targetThicknesses = signal<TargetThickness[] | undefined>(undefined);
  readonly impactZones = signal<MasterData[] | undefined>(undefined);

  /** Opciones de unidad por campo — inmutables, vienen del enum del swagger. */
  readonly unitOptions = SHOT_CONDITIONS_UNIT_OPTIONS;
  readonly defaultOrientationUnit = MeasureUnitEnum.MILS;

  readonly displayedColumns = computed(() =>
    this.seriesSignal().map((serie) => {
      const baseColumns = [
        'globalNumber',
        'date',
        'impactZoneId',
        'orientation',
        'elevation',
        'angle',
        'range',
        'functioningHeight',
        'powderWeight',
        'projectileWeight',
        'nominalSpeed',
      ];

      if (serie.shots.some((shot) => !!shot.targetTypeId)) {
        return [
          ...baseColumns,
          'targetTypeId',
          'targetMaterialId',
          'targetDimensionsId',
          'targetThicknessId',
          'distance',
          'targetInclination',
          'observations',
        ];
      }

      return [...baseColumns, 'targetTypeId', 'observations'];
    }),
  );

  readonly hasToBeDisabled = computed(() => {
    const isUpdating = this.isUpdating();
    const isFormInvalid = this.seriesForm().invalid();
    const hasUnchangedData = JSON.stringify(this.seriesSignal()) === JSON.stringify(this.#initialSeriesData());

    return isUpdating || isFormInvalid || hasUnchangedData;
  });

  readonly #initialSeriesData = signal<Serie[]>([]);
  readonly #initialRawConditions = signal<unknown>([]);
  readonly #initialRawUnits = signal<unknown>({});
  readonly #hasCapturedEditBaseline = signal(false);
  #conditionsApplied = false;

  readonly seriesSignal = signal<Serie[]>([]);

  readonly #conditionSnapshot = computed(() => ({
    series: this.seriesSignal(),
    units: this.#conditionSnapshotUnits(this.seriesSignal()),
  }));

  constructor() {
    effect(() => {
      const series = this.store.series();
      const conditions = this.store.shootingConditions();
      if (this.detectPlanningChanges()) {
        if (!series || this.shootingConditionsSource.status() !== 'resolved') return;
      } else if (!series?.length) {
        return;
      }

      if (
        this.detectPlanningChanges() &&
        (this.#hasCapturedEditBaseline() || this.shootingConditionsSource.status() !== 'resolved')
      ) {
        return;
      }

      const hasConditions = !!conditions?.length;

      // Skip if series-only update after conditions were already applied
      if (this.#conditionsApplied && !hasConditions) return;

      const conditionsUnits = this.store.conditionsUnits();
      const merged = buildSeriesFromStore(series, conditionsUnits, conditions);
      this.seriesSignal.set(merged);
      this.#initialSeriesData.set(this.#deepClone(merged));
      this.#initialRawConditions.set(structuredClone(conditions ?? []));
      this.#initialRawUnits.set(structuredClone(conditionsUnits));
      if (this.detectPlanningChanges()) this.#hasCapturedEditBaseline.set(true);

      if (hasConditions) this.#conditionsApplied = true;
    });
    effect(() => {
      if (!this.detectPlanningChanges() || !this.#hasCapturedEditBaseline()) return;
      this.formSnapshotChanged.emit({
        section: 'shooting-conditions',
        baseline: {
          series: this.#initialSeriesData(),
          units: this.#conditionSnapshotUnits(this.#initialSeriesData()),
          rawSeries: this.#initialRawConditions(),
          rawUnits: this.#initialRawUnits(),
        },
        current: this.#conditionSnapshot(),
        valueReferences: {
          targetTypeId: this.targetTypes() ?? [],
          targetMaterialId: this.targetMaterials() ?? [],
          targetDimensionsId: (this.targetDimensions() ?? []).map((dimension) => ({
            id: dimension.id,
            name: dimension.label,
          })),
          targetThicknessId: this.targetThicknesses() ?? [],
          impactZoneId: this.impactZones() ?? [],
        },
        valid: this.seriesForm().valid(),
      });
    });
    effect(() => {
      const status = this.updateConditionsSource.status();
      if (status === 'resolved') {
        this.store.getShootingConditions();
      }
    });
    effect(() => {
      const targetTypes = this.store.targetTypes();
      this.targetTypes.set(targetTypes || []);
    });
    effect(() => {
      const targetMaterials = this.store.targetMaterials();
      this.targetMaterials.set(targetMaterials || []);
    });
    effect(() => {
      const targetDimensions = this.store.targetDimensions();
      this.targetDimensions.set(targetDimensions || []);
    });
    effect(() => {
      const targetThicknesses = this.store.targetThicknesses();
      this.targetThicknesses.set(targetThicknesses || []);
    });
    effect(() => {
      const impactZones = this.store.impactZones();
      this.impactZones.set(impactZones || []);
    });
  }

  ngOnInit(): void {
    this.store.loadSeries();
    this.store.getShootingConditions();
    this.store.getTargetTypes();
    this.store.getTargetMaterials();
    this.store.getTargetDimensions();
    this.store.getTargetThicknesses();
    this.store.getImpactZones();
    this.store.getSchedules();
  }

  seriesForm = form(this.seriesSignal, (formPath) => {
    applyEach(formPath, (seriePath) => {
      required(seriePath.seriesName);
      required(seriePath.seriesId);

      applyEach(seriePath.shots, (shotPath) => {
        required(shotPath.shotId);
        required(shotPath.impactZoneId);

        disabled(shotPath.date, ({ valueOf }) => this.#isShotReadonly(valueOf(shotPath.shotId)));
        disabled(shotPath.impactZoneId, ({ valueOf }) => this.#isShotReadonly(valueOf(shotPath.shotId)));
        disabled(shotPath.targetTypeId, ({ valueOf }) => this.#isShotReadonly(valueOf(shotPath.shotId)));
        disabled(shotPath.targetMaterialId, ({ valueOf }) => this.#isShotReadonly(valueOf(shotPath.shotId)));
        disabled(shotPath.targetDimensionsId, ({ valueOf }) => this.#isShotReadonly(valueOf(shotPath.shotId)));
        disabled(shotPath.targetThicknessId, ({ valueOf }) => this.#isShotReadonly(valueOf(shotPath.shotId)));
        disabled(shotPath.distance, ({ valueOf }) => this.#isShotReadonly(valueOf(shotPath.shotId)));
        disabled(shotPath.targetInclination, ({ valueOf }) => this.#isShotReadonly(valueOf(shotPath.shotId)));
        disabled(shotPath.orientation, ({ valueOf }) => this.#isShotReadonly(valueOf(shotPath.shotId)));
        disabled(shotPath.elevation, ({ valueOf }) => this.#isShotReadonly(valueOf(shotPath.shotId)));
        disabled(shotPath.angle, ({ valueOf }) => this.#isShotReadonly(valueOf(shotPath.shotId)));
        disabled(shotPath.range, ({ valueOf }) => this.#isShotReadonly(valueOf(shotPath.shotId)));
        disabled(shotPath.functioningHeight, ({ valueOf }) => this.#isShotReadonly(valueOf(shotPath.shotId)));
        disabled(shotPath.powderWeight, ({ valueOf }) => this.#isShotReadonly(valueOf(shotPath.shotId)));
        disabled(shotPath.projectileWeight, ({ valueOf }) => this.#isShotReadonly(valueOf(shotPath.shotId)));
        disabled(shotPath.nominalSpeed, ({ valueOf }) => this.#isShotReadonly(valueOf(shotPath.shotId)));

        apply(shotPath.orientation, boundedNumberSchema(0, MAX_ANGULAR_VALUE));
        max(shotPath.elevation, MAX_ANGULAR_VALUE);
        apply(shotPath.angle, boundedNumberSchema(0, MAX_ANGULAR_VALUE));
        max(shotPath.targetInclination, MAX_ANGULAR_VALUE);
        max(shotPath.distance, MAX_DISTANCE_VALUE);
        apply(shotPath.range, boundedNumberSchema(0, MAX_DISTANCE_VALUE));
        apply(shotPath.functioningHeight, boundedNumberSchema(0, MAX_DISTANCE_VALUE));
        max(shotPath.powderWeight, MAX_WEIGHT_VALUE);
        apply(shotPath.projectileWeight, boundedNumberSchema(0, MAX_WEIGHT_VALUE));
        apply(shotPath.nominalSpeed, boundedNumberSchema(0, MAX_DISTANCE_VALUE));
      });
    });
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  getSerieField(serieIdx: number): any {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (this.seriesForm as any)[serieIdx];
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  getShotField(serieIdx: number, shotIdx: number): any {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (this.seriesForm as any)[serieIdx].shots[shotIdx];
  }

  trackByShotId(index: number, shot: Shot): string {
    return shot.shotId;
  }

  /**
   * Manejador para los cambios de valor/unidad en `ui-input-select`.
   * Actualiza el shot correspondiente en el signal del formulario.
   */
  onShotFieldChange(
    serieIdx: number,
    shotIdx: number,
    field: keyof Shot,
    change: { value: string | number | null; unit: string } | null,
  ): void {
    if (this.#isShotReadonly(this.seriesSignal()[serieIdx]?.shots[shotIdx]?.shotId)) return;
    if (!change) return;
    this.seriesSignal.update((series) => {
      const updated = this.#deepClone(series);
      const shot = updated[serieIdx]?.shots[shotIdx];
      if (!shot) return series;

      // Valor numérico
      const rawValue = change.value;
      if (rawValue === null || (typeof rawValue === 'string' && rawValue.trim() === '')) return series;
      const numericValue = typeof rawValue === 'number' ? rawValue : Number(rawValue);
      if (!Number.isFinite(numericValue)) return series;
      (shot as Record<string, unknown>)[field as string] = numericValue;

      // Unidad asociada (campo *Unit)
      const unitField = `${field as string}Unit`;
      (shot as Record<string, unknown>)[unitField] = change.unit;

      return updated;
    });
  }

  onTargetTypeChange(serieIdx: number, shotIdx: number, targetTypeId: string | null): void {
    if (this.#isShotReadonly(this.seriesSignal()[serieIdx]?.shots[shotIdx]?.shotId)) return;
    this.seriesSignal.update((series) =>
      series.map((serie, currentSerieIdx) =>
        currentSerieIdx === serieIdx
          ? {
              ...serie,
              shots: serie.shots.map((shot, currentShotIdx) =>
                currentShotIdx === shotIdx
                  ? {
                      ...shot,
                      targetTypeId: targetTypeId ?? '',
                      targetMaterialId: '',
                      targetDimensionsId: '',
                      targetThicknessId: '',
                      distance: null,
                      targetInclination: null,
                    }
                  : shot,
              ),
            }
          : serie,
      ),
    );
  }

  getFormValues(): Serie[] {
    return this.seriesSignal();
  }

  openMassiveConfigurationDialog() {
    if (this.readonly() || this.detectPlanningChanges()) {
      return;
    }
    this.#dialog.open(MassiveConfigurationDialog, {
      maxWidth: 800,
      width: '100vw',
      height: '100vh',
      maxHeight: 750,
      data: {
        series: this.seriesSignal(),
        trialId: this.store.fireTrialId() ?? '',
      },
    });
  }

  saveForm() {
    if (this.readonly() || this.detectPlanningChanges()) {
      return;
    }
    const formData = this.getFormValues();
    const request = mapDataToRequest(formData);
    this.store.updateShootingConditions(request);
  }

  resetForm() {
    if (this.readonly()) {
      return;
    }
    this.seriesSignal.set(this.#deepClone(this.#initialSeriesData()));
  }

  #conditionSnapshotUnits(series: Serie[]) {
    const firstShot = series[0]?.shots[0];
    return firstShot
      ? {
          distanceUnit: firstShot.distanceUnit,
          orientationUnit: firstShot.orientationUnit,
          targetInclinationUnit: firstShot.targetInclinationUnit,
          elevationUnit: firstShot.elevationUnit,
          angleUnit: firstShot.angleUnit,
          rangeUnit: firstShot.rangeUnit,
          functioningHeightUnit: firstShot.functioningHeightUnit,
          nominalSpeedUnit: firstShot.nominalSpeedUnit,
          powderWeightUnit: firstShot.powderWeightUnit,
          projectileWeightUnit: firstShot.projectileWeightUnit,
        }
      : {};
  }

  #isShotReadonly(shotId: unknown): boolean {
    return (
      this.readonly() ||
      (this.detectPlanningChanges() && typeof shotId === 'string' && this.executedShotIds().includes(shotId))
    );
  }

  protected isShotReadonly(shotId: string): boolean {
    return this.#isShotReadonly(shotId);
  }

  #deepClone(series: Serie[]): Serie[] {
    return structuredClone(series);
  }
}
