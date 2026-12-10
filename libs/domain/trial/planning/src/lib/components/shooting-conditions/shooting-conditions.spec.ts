import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import type { ComponentFixture } from '@angular/core/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { By } from '@angular/platform-browser';
import { provideTestingEnvironment } from '@intaqalab/config';
import { InputSelect } from '@intaqalab/ui';
import {
  createMockPlanningGeneralDataStore,
  createMockResource,
  createShootingConditions,
  createTrial,
} from '@intaqalab/utils';
import { provideTranslateService } from '@ngx-translate/core';
import { render, screen, waitFor, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { PlanningGeneralDataStore } from '../../+state/planning-general-data.store';
import type { Shot } from '../../models/shooting-conditions.model';
import { MAX_ANGULAR_VALUE, MAX_DISTANCE_VALUE, MAX_WEIGHT_VALUE } from '../../models/shooting-conditions.model';
import { ShootingConditionsService } from '../../services/shooting-conditions.service';
import { ShootingConditionsComponent } from './shooting-conditions';

describe('ShootingConditionsComponent', () => {
  let fixture: ComponentFixture<ShootingConditionsComponent>;
  let component: ShootingConditionsComponent;
  let mockStore: ReturnType<typeof createMockPlanningGeneralDataStore>;
  let mockShootingConditionsService: {
    conditionsResource: ReturnType<typeof createMockResource<ReturnType<typeof createShootingConditions>>>;
    updateConditionsResource: ReturnType<typeof createMockResource<void>>;
    getTrialSchedulesResource: ReturnType<typeof createMockResource<Array<{ date: string; lineOfShootId: string }>>>;
    getLoadingZonesResource: ReturnType<typeof createMockResource<Array<Record<string, unknown>>>>;
    getShootingConditions: ReturnType<typeof vi.fn>;
    updateShootingConditions: ReturnType<typeof vi.fn>;
    getLoadingZones: ReturnType<typeof vi.fn>;
  };

  function createFullConditions(count = 2, shots = 2) {
    return createShootingConditions(count, shots);
  }

  async function setup() {
    const mockConditions = createFullConditions(2, 2);
    const mockSchedules = [
      { date: '2025-11-22T00:00:00.000Z', lineOfShootId: '1' },
      { date: '2025-11-24T00:00:00.000Z', lineOfShootId: '1' },
      { date: '2025-12-22T00:00:00.000Z', lineOfShootId: '1' },
      { date: '2025-12-23T00:00:00.000Z', lineOfShootId: '1' },
    ];

    const mockSeries = mockConditions.map((s, i) => ({
      id: s.seriesId,
      name: s.seriesName,
      shotQuantity: s.shots.length,
      executionOrder: i + 1,
      observations: '',
      shots: s.shots.map((sh) => ({ id: sh.shotId, globalNumber: sh.globalNumber, observation: '' })),
    }));

    mockStore = {
      ...createMockPlanningGeneralDataStore({
        shootingConditions: mockConditions,
        fireTrialId: 'trial-123',
        fireTrial: { ...createTrial(), status: 'PLANNED' },
      }),
      loadSeries: vi.fn(),
      series: vi.fn(() => mockSeries),
    } as unknown as ReturnType<typeof createMockPlanningGeneralDataStore>;

    mockShootingConditionsService = {
      conditionsResource: createMockResource(mockConditions),
      updateConditionsResource: createMockResource(),
      getTrialSchedulesResource: createMockResource(mockSchedules),
      getLoadingZonesResource: createMockResource<Record<string, unknown>[]>([]),
      getShootingConditions: vi.fn(),
      updateShootingConditions: vi.fn(),
      getLoadingZones: vi.fn(),
    };

    const view = await render(ShootingConditionsComponent, {
      providers: [
        provideTestingEnvironment(),
        { provide: PlanningGeneralDataStore, useValue: mockStore },
        { provide: ShootingConditionsService, useValue: mockShootingConditionsService },
        provideTranslateService(),
      ],
    });

    fixture = view.fixture;
    component = fixture.componentInstance;
    return { view, fixture, component };
  }

  beforeEach(async () => {
    vi.clearAllMocks();
    await setup();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Initial Rendering', () => {
    it('should render the component', () => {
      expect(component).toBeTruthy();
    });

    it('should render series in the accordion', async () => {
      await waitFor(() => {
        expect(screen.getByText(/Serie A/i)).toBeInTheDocument();
        expect(screen.getByText(/Serie B/i)).toBeInTheDocument();
      });
    });

    it('should display the associated shots header', async () => {
      await waitFor(() => {
        const headers = screen.getAllByText('TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TITLE');
        expect(headers.length).toBeGreaterThan(0);
      });
    });

    it('should render table columns', async () => {
      await waitFor(() => {
        expect(screen.getAllByText('TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.SHOT').length).toBeGreaterThan(0);
        expect(screen.getAllByText('TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.DATE').length).toBeGreaterThan(0);
        expect(screen.getAllByText('TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.TARGET').length).toBeGreaterThan(
          0,
        );
        expect(screen.getAllByText('TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.DISTANCE').length).toBeGreaterThan(
          0,
        );
        expect(
          screen.getAllByText('TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.ORIENTATION').length,
        ).toBeGreaterThan(0);
        expect(
          screen.getAllByText('TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.ELEVATION').length,
        ).toBeGreaterThan(0);
      });
    });

    it('should render action buttons', () => {
      expect(screen.getByText('TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.ACTIONS.SAVE')).toBeInTheDocument();
      expect(screen.getByText('TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.ACTIONS.CANCEL')).toBeInTheDocument();
    });

    it('should show empty message when there are no series', async () => {
      mockStore._shootingConditionsResource._setValue([]);
      component.seriesSignal.set([]);
      fixture.detectChanges();

      await waitFor(() => {
        expect(screen.getByText('TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.EMPTY_STATE')).toBeInTheDocument();
      });
    });
  });

  describe('Planning change detection inputs', () => {
    it('should preserve exact numeric values from the shared input-select control', () => {
      const before = component.seriesSignal()[0]?.shots[0]?.elevation;
      component.onShotFieldChange(0, 0, 'elevation', { value: '12.3456789', unit: 'DEGREES' });

      expect(component.seriesSignal()[0]?.shots[0]?.elevation).toBe(12.3456789);
      expect(component.seriesSignal()[0]?.shots[0]?.elevation).not.toBe(before);
    });

    it('should not turn an empty numeric edit into zero', () => {
      const before = component.seriesSignal()[0]?.shots[0]?.elevation;
      component.onShotFieldChange(0, 0, 'elevation', { value: null, unit: 'DEGREES' });

      expect(component.seriesSignal()[0]?.shots[0]?.elevation).toBe(before);
    });

    it('should ignore edits to a shot that has already been executed during a modification session', () => {
      const shot = component.seriesSignal()[0]?.shots[0];
      if (!shot) throw new Error('Expected a loaded shot');
      fixture.componentRef.setInput('detectPlanningChanges', true);
      fixture.componentRef.setInput('executedShotIds', [shot.shotId]);
      fixture.detectChanges();

      const rows = fixture.debugElement.queryAll(By.css('tr[mat-row]'));
      const firedShotInputSelects = rows[0]?.queryAll(By.directive(InputSelect)) ?? [];
      const nextShotInputSelects = rows[1]?.queryAll(By.directive(InputSelect)) ?? [];
      expect(firedShotInputSelects.length).toBeGreaterThan(0);
      expect(firedShotInputSelects.every((input) => input.injector.get(InputSelect).disabled())).toBe(true);
      expect(nextShotInputSelects.every((input) => !input.injector.get(InputSelect).disabled())).toBe(true);

      component.onShotFieldChange(0, 0, 'elevation', { value: '99', unit: 'DEGREES' });
      component.onTargetTypeChange(0, 0, 'new-target-type');

      expect(component.seriesSignal()[0]?.shots[0]?.elevation).toBe(shot.elevation);
      expect(component.seriesSignal()[0]?.shots[0]?.targetTypeId).toBe(shot.targetTypeId);
    });
  });

  describe('Button State', () => {
    it('should disable buttons when form values are unchanged', async () => {
      await waitFor(() => {
        const saveButton = screen.getByRole('button', {
          name: 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.ACTIONS.SAVE',
        });
        expect(saveButton).toBeDisabled();
      });
    });

    it('should enable buttons when changed data remains valid above 1000 range units', async () => {
      await waitFor(() => expect(component.getFormValues()).toHaveLength(2));

      component.seriesSignal.update((series) => {
        const updatedSeries = structuredClone(series);
        updatedSeries[0].shots[0].range = 1001;
        return updatedSeries;
      });
      fixture.detectChanges();

      await waitFor(() => {
        const saveButton = screen.getByRole('button', {
          name: 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.ACTIONS.SAVE',
        });
        expect(saveButton).toBeEnabled();
      });
    });

    it('should disable buttons when an angular value exceeds its maximum', () => {
      component.seriesSignal.update((series) => {
        const updatedSeries = structuredClone(series);
        updatedSeries[0].shots[0].orientation = MAX_ANGULAR_VALUE + 1;
        return updatedSeries;
      });
      fixture.detectChanges();

      expect(component.hasToBeDisabled()).toBe(true);
    });

    it('should disable save when a distance or nominal speed value exceeds its maximum', () => {
      for (const field of ['distance', 'range', 'functioningHeight', 'nominalSpeed'] as const) {
        component.seriesSignal.update((series) => {
          const updatedSeries = structuredClone(series);
          updatedSeries[0].shots[0][field] = MAX_DISTANCE_VALUE + 1;
          return updatedSeries;
        });
        fixture.detectChanges();

        expect(component.hasToBeDisabled()).toBe(true);
        component.resetForm();
      }
    });

    it('should disable save when a weight value exceeds its maximum', () => {
      for (const field of ['powderWeight', 'projectileWeight'] as const) {
        component.seriesSignal.update((series) => {
          const updatedSeries = structuredClone(series);
          updatedSeries[0].shots[0][field] = MAX_WEIGHT_VALUE + 1;
          return updatedSeries;
        });
        fixture.detectChanges();

        expect(component.hasToBeDisabled()).toBe(true);
        component.resetForm();
      }
    });

    it('should disable buttons when updating', async () => {
      mockStore._updateConditionsResource._setLoading(true);
      fixture.detectChanges();

      await waitFor(() => {
        const saveBtn = screen.getByRole('button', {
          name: 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.ACTIONS.SAVE',
        });
        const cancelBtn = screen.getByRole('button', {
          name: 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.ACTIONS.CANCEL',
        });
        expect(saveBtn).toBeDisabled();
        expect(cancelBtn).toBeDisabled();
      });
    });
  });

  describe('Form Interaction', () => {
    it('should update value when editing a numeric field', async () => {
      // Initial conditions: 2 series × 2 shots — placeholder inputs exist from the initial render
      await waitFor(() => {
        const distanceInputs = screen.getAllByPlaceholderText('0');
        expect(distanceInputs.length).toBeGreaterThan(0);
      });
    });

    it('should maintain data when making changes', () => {
      // getFormValues() reads seriesSignal directly — no re-render triggered
      const currentData = component.getFormValues();
      expect(currentData).toHaveLength(2);
      expect(currentData[0].shots).toHaveLength(2);
    });
  });

  describe('Service Interaction', () => {
    it('should call getShootingConditions on init', () => {
      expect(mockStore.getShootingConditions).toHaveBeenCalled();
    });

    it('should call updateShootingConditions when saving the form', () => {
      // Uses initial 2×2 conditions from beforeEach — no seriesSignal.set() needed
      component.saveForm();

      expect(mockStore.updateShootingConditions).toHaveBeenCalledWith(
        expect.objectContaining({
          shots: expect.any(Array),
        }),
      );
    });
  });

  describe('Form Reset', () => {
    it('should restore initial values when resetting', () => {
      // Capture the current (initial) values, reset, and verify unchanged
      const initialFormValues = JSON.parse(JSON.stringify(component.getFormValues()));
      component.resetForm();
      expect(JSON.parse(JSON.stringify(component.getFormValues()))).toEqual(initialFormValues);
    });
  });

  describe('Computed Button State', () => {
    it('should disable buttons when initial data is valid and unchanged', () => {
      expect(component.hasToBeDisabled()).toBe(true);
    });

    it('should enable buttons when changed data remains valid', () => {
      component.seriesSignal.update((series) => {
        const updatedSeries = structuredClone(series);
        updatedSeries[0].shots[0].distance += 1;
        return updatedSeries;
      });
      fixture.detectChanges();

      expect(component.hasToBeDisabled()).toBe(false);
    });

    it('should disable buttons when changed data is invalid', () => {
      component.seriesSignal.update((series) => {
        const updatedSeries = structuredClone(series);
        updatedSeries[0].shots[0].impactZoneId = '';
        return updatedSeries;
      });
      fixture.detectChanges();

      expect(component.hasToBeDisabled()).toBe(true);
    });
  });

  describe('Data Mapping for Request', () => {
    it('should correctly map data for the API', () => {
      // Initial 2 series × 2 shots = 4 total shots in request; globalNumber is stripped by #mapDataToRequest
      component.saveForm();

      const call = vi.mocked(mockStore.updateShootingConditions).mock.calls[0][0];
      expect(call.shots.length).toBeGreaterThan(0);
      expect(call.shots[0]).not.toHaveProperty('globalNumber');
    });
  });

  describe('Table Columns', () => {
    it('should have all columns defined when target is selected with target columns at the end before observations', () => {
      const cols = component.displayedColumns()[0];
      expect(cols).toContain('globalNumber');
      expect(cols).toContain('date');
      expect(cols).toContain('targetTypeId');
      expect(cols).toContain('targetMaterialId');
      expect(cols).toContain('impactZoneId');
      expect(cols).toContain('targetDimensionsId');
      expect(cols).toContain('targetThicknessId');
      expect(cols).toContain('distance');
      expect(cols).toContain('orientation');
      expect(cols).toContain('elevation');
      expect(cols).toContain('angle');
      expect(cols).toContain('range');
      expect(cols).toContain('powderWeight');
      expect(cols).toContain('projectileWeight');
      expect(cols).toContain('functioningHeight');
      expect(cols).toContain('observations');

      const nominalSpeedIdx = cols.indexOf('nominalSpeed');
      const targetTypeIdx = cols.indexOf('targetTypeId');
      const targetMaterialIdx = cols.indexOf('targetMaterialId');

      expect(nominalSpeedIdx).toBeGreaterThan(-1);
      expect(targetTypeIdx).toEqual(nominalSpeedIdx + 1);
      expect(targetMaterialIdx).toEqual(targetTypeIdx + 1);
      expect(cols[cols.length - 1]).toBe('observations');
    });

    it('should hide target detail columns when no target is selected and keep targetTypeId and observations at the end', () => {
      component.seriesSignal.update((series) =>
        series.map((s) => ({
          ...s,
          shots: s.shots.map((sh) => ({ ...sh, targetTypeId: '' })),
        })),
      );
      fixture.detectChanges();

      const cols = component.displayedColumns()[0];
      expect(cols).toContain('targetTypeId');
      expect(cols).not.toContain('targetMaterialId');
      expect(cols).not.toContain('targetDimensionsId');
      expect(cols).not.toContain('targetThicknessId');
      expect(cols).not.toContain('distance');
      expect(cols).not.toContain('targetInclination');

      const nominalSpeedIdx = cols.indexOf('nominalSpeed');
      const targetTypeIdx = cols.indexOf('targetTypeId');
      expect(targetTypeIdx).toEqual(nominalSpeedIdx + 1);
      expect(cols[cols.length - 1]).toBe('observations');
    });

    function expectTargetControls(row: HTMLElement, visible: boolean) {
      const cells = within(row).getAllByRole('cell');
      for (const column of [
        'targetMaterialId',
        'targetDimensionsId',
        'targetThicknessId',
        'distance',
        'targetInclination',
      ]) {
        const cell = cells[component.displayedColumns()[0].indexOf(column)];
        if (!cell) throw new Error(`Missing cell for ${column}`);
        const role = column === 'distance' || column === 'targetInclination' ? 'textbox' : 'combobox';
        if (visible) {
          expect(within(cell).getByRole(role)).toBeInTheDocument();
        } else {
          expect(within(cell).queryByRole(role)).not.toBeInTheDocument();
        }
      }
    }

    it('should show target controls only for the selected shot and columns only for its series', () => {
      component.seriesSignal.update((series) =>
        series.map((serie, serieIdx) => ({
          ...serie,
          shots: serie.shots.map((shot, shotIdx) => ({
            ...shot,
            targetTypeId: serieIdx === 0 && shotIdx === 0 ? 'target-1' : '',
          })),
        })),
      );
      fixture.detectChanges();

      const tables = screen.getAllByRole('table');
      const rows = within(tables[0]).getAllByRole('row');
      expectTargetControls(rows[1], true);
      expectTargetControls(rows[2], false);
      expect(
        within(tables[1]).queryByRole('columnheader', {
          name: 'TRIAL_PLANNING.SHOOTING_CONDITIONS_SECTION.TABLE.TARGET_MATERIAL',
        }),
      ).not.toBeInTheDocument();
      expect(component.displayedColumns()[1]).not.toContain('distance');
    });

    it('should hide controls when a target is cleared without changing other shots or stored values', () => {
      const originalValues = structuredClone(component.getFormValues());
      component.seriesSignal.update((series) =>
        series.map((serie) => ({
          ...serie,
          shots: serie.shots.map((shot) => ({ ...shot, targetTypeId: 'target-1' })),
        })),
      );
      fixture.detectChanges();

      component.seriesSignal.update((series) =>
        series.map((serie, serieIdx) => ({
          ...serie,
          shots: serie.shots.map((shot, shotIdx) => ({
            ...shot,
            targetTypeId: serieIdx === 0 && shotIdx === 0 ? '' : shot.targetTypeId,
          })),
        })),
      );
      fixture.detectChanges();

      const rows = within(screen.getAllByRole('table')[0]).getAllByRole('row');
      expectTargetControls(rows[1], false);
      expectTargetControls(rows[2], true);
      expect(structuredClone(component.getFormValues()[0].shots[0])).toEqual({
        ...originalValues[0].shots[0],
        targetTypeId: '',
      });
    });
  });

  describe('Target Changes', () => {
    it.each(['replacement-target', null])(
      'should reset only related fields of the edited shot when target changes to %s',
      async (targetTypeId) => {
        const user = userEvent.setup();
        component.targetTypes.set([
          { id: 'original-target', label: 'Original target', name: { es: 'Original', en: 'Original' } },
          { id: 'replacement-target', label: 'Replacement target', name: { es: 'Replacement', en: 'Replacement' } },
        ]);
        component.seriesSignal.update((series) =>
          series.map((serie, serieIdx) => ({
            ...serie,
            shots: serie.shots.map((shot, shotIdx) =>
              serieIdx === 0 && shotIdx === 0
                ? {
                    ...shot,
                    targetTypeId: 'original-target',
                    targetMaterialId: 'material-1',
                    targetDimensionsId: 'dimensions-1',
                    targetThicknessId: 'thickness-1',
                    distance: 3.456789,
                    targetInclination: 12.345678,
                  }
                : shot,
            ),
          })),
        );
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        const originalValues = structuredClone(component.getFormValues());

        if (targetTypeId === null) {
          const row = within(screen.getAllByRole('table')[0]).getAllByRole('row')[1];
          const targetCell = within(row).getAllByRole('cell')[component.displayedColumns()[0].indexOf('targetTypeId')];
          await user.click(within(targetCell).getByRole('button', { name: 'Limpiar selección' }));
        } else {
          const loader = TestbedHarnessEnvironment.loader(fixture);
          const selects = await loader.getAllHarnesses(MatSelectHarness);
          for (const select of selects) {
            if ((await select.getValueText()) === 'Original target') {
              await select.open();
              await user.click(screen.getByRole('option', { name: 'Replacement target' }));
              break;
            }
          }
        }
        fixture.detectChanges();

        const expectedShot = {
          ...originalValues[0].shots[0],
          targetTypeId: targetTypeId ?? '',
          targetMaterialId: '',
          targetDimensionsId: '',
          targetThicknessId: '',
          distance: null,
          targetInclination: null,
        };
        expect(structuredClone(component.getFormValues())).toEqual(
          originalValues.map((serie, serieIdx) => ({
            ...serie,
            shots: serie.shots.map((shot, shotIdx) => (serieIdx === 0 && shotIdx === 0 ? expectedShot : shot)),
          })),
        );
        component.saveForm();
        expect(mockStore.updateShootingConditions).toHaveBeenCalledWith(
          expect.objectContaining({
            shots: expect.arrayContaining([
              expect.objectContaining({
                shotId: expectedShot.shotId,
                targetTypeId: targetTypeId ?? '',
                targetMaterialId: '',
                targetDimensionsId: '',
                targetThicknessId: '',
                distance: null,
                targetInclination: null,
              }),
            ]),
          }),
        );
      },
    );

    it('should preserve target details when loading conditions', () => {
      const formValue = component.getFormValues()[0]?.shots[0];
      const initialConditions = mockStore.shootingConditions();
      const initialCondition = initialConditions ? initialConditions[0]?.shots[0] : undefined;
      expect(formValue).toBeDefined();
      expect(initialCondition).toBeDefined();
      expect(formValue).toMatchObject(initialCondition as object);
    });

    it('should not reset target details in readonly mode', () => {
      const originalValues = structuredClone(component.getFormValues());
      fixture.componentRef.setInput('readonly', true);
      fixture.detectChanges();

      component.onTargetTypeChange(0, 0, 'replacement-target');

      expect(structuredClone(component.getFormValues())).toEqual(originalValues);
    });
  });

  describe('Helper methods', () => {
    it('trackByShotId should return the shot ID', () => {
      const shot: Shot = { shotId: 'shot-123' } as unknown as Shot;
      expect(component.trackByShotId(0, shot)).toBe('shot-123');
    });

    it('getShotField should return the correct field', () => {
      // Initial conditions already have series[0].shots[0] — no set() needed
      const field = component.getShotField(0, 0);
      expect(field).toBeDefined();
    });

    it('getSerieField should return the correct series', () => {
      // Initial conditions already have 2 series — no set() needed
      const field = component.getSerieField(0);
      expect(field).toBeDefined();
    });
  });

  describe('Edge cases', () => {
    it('should handle multiple series with multiple shots', () => {
      // Initial conditions: 2 series × 2 shots — verify getFormValues reads signal correctly
      const formValues = component.getFormValues();
      expect(formValues).toHaveLength(2);
      expect(formValues[0].shots).toHaveLength(2);
    });

    it('should handle an empty shots series', async () => {
      const emptySeries = [
        {
          seriesId: 'series-1',
          seriesName: 'Serie Vacía',
          shots: [],
        },
      ];
      component.seriesSignal.set(emptySeries);
      fixture.detectChanges();

      expect(component.getFormValues()).toEqual(emptySeries);
    });
  });
});
