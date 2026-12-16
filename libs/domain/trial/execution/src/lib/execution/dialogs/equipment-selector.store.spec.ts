import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTestingEnvironment } from '@intaqalab/config';
import { AuthService, Role } from '@intaqalab/core';
import { PlanningMunitionsService } from '@intaqalab/data-access-planning';
import { QualificationTypeEnum } from '@intaqalab/models';
import { patchState } from '@ngrx/signals';
import { unprotected } from '@ngrx/signals/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { EquipmentSelectionService } from '../../data-access';
import { EquipmentPlanningService } from '../../services/equipment-planning.service';
import {
  EquipmentMagnitudeTagEnum,
  type EquipmentMeasurementGroup,
  type EquipmentSelectorDialogData,
  EquipmentTypeEnum,
} from '../models';
import { EquipmentSelectorStore } from './equipment-selector.store';

describe('EquipmentSelectorStore', () => {
  let store: InstanceType<typeof EquipmentSelectorStore>;

  const mockPlanningService = {
    load: vi.fn(),
    trialMeasuresResource: {
      status: signal<'resolved'>('resolved').asReadonly(),
      value: () => ({
        series: [
          {
            seriesId: 's1',
            measures: {
              ballisticsMeasures: [{ id: 'velocity-measure' }],
              munitionsMeasures: [{ id: 'weight-measure' }],
            },
          },
        ],
      }),
      isLoading: () => false,
      error: () => null,
    },
    catalogResource: {
      status: signal<'resolved'>('resolved').asReadonly(),
      value: () => ({ items: [] }),
      isLoading: () => false,
      error: () => null,
    },
    catalog: () => [
      {
        id: 'velocity-measure',
        magnitudeCode: 'BAL_INITIAL_VELOCITY',
        magnitudeLabel: 'Velocidad inicial',
        qualificationType: QualificationTypeEnum.QUANTITATIVE,
        measurements: [EquipmentMagnitudeTagEnum.VELOCIDAD_INICIAL],
      },
      {
        id: 'weight-measure',
        magnitudeCode: 'WEIGHT',
        magnitudeLabel: 'Pesos',
        qualificationType: QualificationTypeEnum.QUANTITATIVE,
        measurements: [EquipmentMagnitudeTagEnum.PESOS],
      },
    ],
    isLoading: () => false,
    error: () => null,
  };

  const mockPlanningMunitionsService = {
    load: vi.fn(),
    munitionsResource: {
      hasValue: () => true,
      value: () => ({
        series: [
          {
            seriesId: 's1',
            configurations: [
              {
                id: 'config-1',
                seriesId: 's1',
                denomination: { id: 'main-denomination', name: 'Munición planificada' },
                munitionTypeId: 'main-type',
                components: [
                  {
                    id: 'component-1',
                    munitionTypeId: 'component-type',
                    denomination: { id: 'component-denomination', name: 'Componente planificado' },
                  },
                ],
              },
            ],
          },
          {
            seriesId: 's2',
            configurations: [
              {
                id: 'config-2',
                seriesId: 's2',
                denomination: { id: 'other-denomination', name: 'Otra serie' },
                munitionTypeId: 'other-type',
                components: [],
              },
            ],
          },
        ],
      }),
    },
  };

  const mockExecutionService = {
    getEquipmentSelector: vi.fn(),
    loadEquipmentItemsByCategories: vi.fn().mockResolvedValue({
      [EquipmentTypeEnum.DOPPLER_RADAR]: [{ id: 'rd-1', label: 'Radar 1' }],
      [EquipmentTypeEnum.ANTENNA]: [{ id: 'ant-1', label: 'Antenna 1' }],
      [EquipmentTypeEnum.BALANCE]: [{ id: 'balance-01', label: 'Balanza 1' }],
    }),
    equipmentSelectorResource: {
      status: signal<'resolved'>('resolved').asReadonly(),
      value: vi.fn((): EquipmentMeasurementGroup[] => []),
      hasValue: () => true,
      isLoading: () => false,
      error: () => null,
    },
    updateEquipmentSelectorResource: {
      isLoading: () => false,
    },
  };

  const sampleData: EquipmentSelectorDialogData = {
    fireTrialId: 'trial-123',
    serieOptions: [
      { value: 's1', label: 'Serie 1' },
      { value: 's2', label: 'Serie 2' },
    ],
    disparoOptions: [
      { value: 'd1', label: 'Disparo 1' },
      { value: 'd2', label: 'Disparo 2' },
    ],
    serieDisparoMap: { s1: ['d1'], s2: ['d2'] },
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideTestingEnvironment(),
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: AuthService,
          useValue: {
            userRoles: signal([Role.INTAQALAB_ADMIN]),
          },
        },
        { provide: EquipmentPlanningService, useValue: mockPlanningService },
        { provide: PlanningMunitionsService, useValue: mockPlanningMunitionsService },
        { provide: EquipmentSelectionService, useValue: mockExecutionService },
        EquipmentSelectorStore,
      ],
    });

    store = TestBed.inject(EquipmentSelectorStore);
  });

  it('initializes with dialog data and triggers planning load', async () => {
    store.init(sampleData);
    TestBed.tick();

    expect(mockPlanningService.load).toHaveBeenCalledWith('trial-123');
    expect(mockPlanningMunitionsService.load).toHaveBeenCalledWith('trial-123');
    expect(mockExecutionService.getEquipmentSelector).toHaveBeenCalledWith('trial-123');
    expect(store.visibleTags().length).toBeGreaterThan(0);
    expect(store.enabledTagIds()).toEqual(
      new Set([EquipmentMagnitudeTagEnum.VELOCIDAD_INICIAL, EquipmentMagnitudeTagEnum.PESOS]),
    );
    expect(store.selectedTagId()).toBe(EquipmentMagnitudeTagEnum.VELOCIDAD_INICIAL);
    expect(store.activeTagRows()).toHaveLength(1);
  });

  it('filters active series to only those with measures planned for the selected tag', () => {
    store.init(sampleData);
    TestBed.tick();

    expect(store.activeSeriesOptions().map((s) => s.value)).toEqual(['s1']);
  });

  it('shows planned munition denominations for selected weight series', async () => {
    store.init(sampleData);
    TestBed.tick();
    store.selectTag(EquipmentMagnitudeTagEnum.PESOS);

    expect(store.getItemsByCategory(EquipmentTypeEnum.MUNITION)).toEqual([
      { id: 'main-denomination', label: 'Munición planificada' },
      { id: 'component-denomination', label: 'Componente planificado' },
    ]);
    expect(store.getItemsByCategory(EquipmentTypeEnum.MUNITION, ['s1'])).toEqual([
      { id: 'main-denomination', label: 'Munición planificada' },
      { id: 'component-denomination', label: 'Componente planificado' },
    ]);
    expect(store.getItemsByCategory(EquipmentTypeEnum.MUNITION, ['s2'])).toEqual([
      { id: 'other-denomination', label: 'Otra serie' },
    ]);
    expect(mockExecutionService.loadEquipmentItemsByCategories).toHaveBeenCalledWith([EquipmentTypeEnum.BALANCE]);

    const row = store.activeTagRows()[0];
    if (!row) throw new Error('Weight equipment row missing');
    store.setFieldValue(row.rowId, 'balanza', 'balance-01');
    store.setFieldValue(row.rowId, 'municion', 'main-denomination');
    store.handleSeriesSelection(row.rowId, ['s1']);

    expect(store.currentEquipments()).toContainEqual({
      id: EquipmentMagnitudeTagEnum.PESOS,
      selections: [
        {
          itemId: 'balance-01',
          categoryId: EquipmentTypeEnum.BALANCE,
          munitionDenominationId: 'main-denomination',
          channel: null,
          series: ['s1'],
          disparos: ['d1'],
        },
      ],
    });
  });

  it('limits each Pesos shot assignment to four distinct balances', () => {
    store.init(sampleData);
    TestBed.tick();
    store.selectTag(EquipmentMagnitudeTagEnum.PESOS);

    for (let index = 0; index < 5; index++) store.addRow();
    const rows = store.activeTagRows();
    if (rows.length !== 6) throw new Error('Expected six weight rows');

    rows.slice(0, 4).forEach((row, index) => {
      store.setRowSeries(row.rowId, ['s1']);
      store.setRowDisparos(row.rowId, ['d1']);
      store.setFieldValue(row.rowId, 'balanza', `balance-${index + 1}`);
    });

    const fifthRow = rows[4];
    const sixthRow = rows[5];
    if (!fifthRow || !sixthRow) throw new Error('Unassigned weight rows missing');
    store.setRowSeries(fifthRow.rowId, ['s1']);
    store.setRowDisparos(fifthRow.rowId, ['d1']);
    expect(store.isFieldOptionDisabled(fifthRow.rowId, 'balanza', 'balance-1')).toBe(true);
    expect(store.isFieldOptionDisabled(fifthRow.rowId, 'balanza', 'balance-5')).toBe(true);
    store.setFieldValue(fifthRow.rowId, 'balanza', 'balance-5');
    expect(store.activeTagRows()[4]?.fieldValues['balanza']).toBeUndefined();

    store.setFieldValue(sixthRow.rowId, 'balanza', 'balance-5');
    store.handleSeriesSelection(sixthRow.rowId, ['s1']);
    expect(store.activeTagRows()[5]?.disparos).toEqual([]);
  });

  it.each([
    [EquipmentMagnitudeTagEnum.SONIDO, 'sonometro'],
    [EquipmentMagnitudeTagEnum.PRESION_MANOMETROS, 'crusher'],
    [EquipmentMagnitudeTagEnum.PRESION_MANOMETROS, 'palpador'],
    [EquipmentMagnitudeTagEnum.PRESION_PIEZOELECTRICOS, 'registrador'],
    [EquipmentMagnitudeTagEnum.PESOS, 'balanza'],
  ] as const)('reserves %s equipment %s in either selection order', (selectedTagId, key) => {
    patchState(unprotected(store), { selectedTagId, serieDisparoMap: { s1: ['d1', 'd2'] } });
    store.addRow();
    const [first, second] = store.activeTagRows();
    if (!first || !second) throw new Error('Expected two rows');
    for (const row of [first, second]) {
      store.setRowSeries(row.rowId, ['s1']);
      store.setRowDisparos(row.rowId, ['d1']);
    }
    store.setFieldValue(first.rowId, key, '42');
    expect(store.isFieldOptionDisabled(second.rowId, key, '42')).toBe(true);
    store.setFieldValue(second.rowId, key, '42');
    expect(store.activeTagRows()[1]?.fieldValues[key]).toBeUndefined();
    store.setRowDisparos(second.rowId, ['d2']);
    store.setFieldValue(second.rowId, key, '42');
    store.setRowDisparos(second.rowId, ['d1', 'd2']);
    expect(store.activeTagRows()[1]?.disparos).toEqual(['d2']);
  });

  it('shares recorder and channel reservations across video tags even with identical row IDs', () => {
    const av = EquipmentMagnitudeTagEnum.VIDEO_AV;
    const conventional = EquipmentMagnitudeTagEnum.VIDEO_C;
    const row = {
      rowId: 'row-0',
      series: ['s1'],
      disparos: ['d1'],
      fieldValues: { grabador: '7', canal: '1', magnitud: 'm' },
    };
    const table = { pageIndex: 0, nextId: 1, rows: [row] };
    patchState(unprotected(store), {
      selectedTagId: conventional,
      isInitialized: true,
      serieDisparoMap: { s1: ['d1', 'd2'] },
      tagStates: {
        [av]: table,
        [conventional]: { ...table, rows: [{ ...row, fieldValues: { grabador: '8', canal: '1' } }] },
      },
    });
    expect(store.canSave()).toBe(false);
    expect(store.getItemsByCategory('canal')).toHaveLength(32);
    expect(store.isFieldOptionDisabled(row.rowId, 'grabador', '7')).toBe(true);
    expect(store.isFieldOptionDisabled(row.rowId, 'magnitud', 'm')).toBe(false);
    store.setFieldValue(row.rowId, 'canal', '2');
    expect(store.canSave()).toBe(true);
    expect(store.isFieldOptionDisabled(row.rowId, 'canal', '01')).toBe(true);
    store.setRowDisparos(row.rowId, ['d2']);
    store.setFieldValue(row.rowId, 'canal', '1');
    expect(store.isShotOptionDisabled(row.rowId, 'd1')).toBe(true);
    expect(store.isShotOptionDisabled(row.rowId, 'd2')).toBe(false);
  });

  it('allows separate shots for the same equipment despite untouched duplicate assignments in another tag', async () => {
    mockExecutionService.equipmentSelectorResource.value.mockReturnValueOnce(
      [EquipmentMagnitudeTagEnum.VIDEO_AV, EquipmentMagnitudeTagEnum.VIDEO_C].map((measurementGroup, index) => ({
        measurementGroup,
        selections: [
          {
            equipmentItemId: index + 1,
            categoryId: EquipmentTypeEnum.RECORDER,
            channel: 1,
            seriesIds: ['s1'],
            shotIds: ['d1'],
          },
        ],
      })),
    );
    store.init(sampleData);
    await vi.waitFor(() => {
      TestBed.tick();
      expect(store.isInitialized()).toBe(true);
    });
    expect(store.currentEquipments()).toHaveLength(2);
    patchState(unprotected(store), { selectedTagId: EquipmentMagnitudeTagEnum.TRAYECTOGRAFIA });
    store.addRow();
    const [first, second] = store.activeTagRows();
    if (!first || !second) throw new Error('Expected two rows');
    for (const row of [first, second]) {
      store.setFieldValue(row.rowId, 'radar_trayectografia', '42');
      store.setRowSeries(row.rowId, ['s1', 's2']);
    }
    store.setRowDisparos(first.rowId, ['d2']);
    store.setRowDisparos(second.rowId, ['d1']);
    expect(store.isShotOptionDisabled(second.rowId, 'd2')).toBe(true);
    expect(store.canSave()).toBe(true);
  });

  it('manages rows addition, update and removal', () => {
    store.init(sampleData);
    TestBed.tick();

    expect(store.activeTagRows()).toHaveLength(1);
    store.addRow();
    expect(store.activeTagRows()).toHaveLength(2);

    const firstRowId = store.activeTagRows()[0]?.rowId;
    expect(firstRowId).toBeDefined();
    if (!firstRowId) throw new Error('First row ID undefined');

    store.setFieldValue(firstRowId, 'radar_doppler', 'rd-1');
    expect(store.activeTagRows()[0]?.fieldValues['radar_doppler']).toBe('rd-1');

    store.removeRow(firstRowId);
    expect(store.activeTagRows()).toHaveLength(1);
    expect(store.activeTagRows()[0]?.rowId).not.toBe(firstRowId);
  });

  it.each([
    ['radar_doppler', 'rd-1', 'rd-2'],
    ['antena', 'ant-1', 'ant-2'],
  ])(
    'reserves %s for shared shots across pages and releases it after changing or deleting its row',
    (fieldKey, itemId, replacementId) => {
      store.init(sampleData);
      TestBed.tick();

      const firstRowId = store.activeTagRows()[0]?.rowId;
      if (!firstRowId) throw new Error('First row ID undefined');
      for (let i = 0; i < 5; i++) store.addRow();
      store.setPageIndex(1);
      const otherRowId = store.paginatedRows()[0]?.rowId;
      if (!otherRowId) throw new Error('Other row ID undefined');

      store.setRowSeries(firstRowId, ['s1']);
      store.setRowDisparos(firstRowId, ['d1']);
      store.setRowSeries(otherRowId, ['s1']);
      store.setRowDisparos(otherRowId, ['d1']);
      store.setFieldValue(firstRowId, fieldKey, itemId);
      expect(store.isFieldOptionDisabled(firstRowId, fieldKey, itemId)).toBe(false);
      expect(store.isFieldOptionDisabled(otherRowId, fieldKey, itemId)).toBe(true);
      expect(store.isFieldOptionDisabled(otherRowId, fieldKey, replacementId)).toBe(false);

      store.setFieldValue(firstRowId, fieldKey, replacementId);
      expect(store.isFieldOptionDisabled(otherRowId, fieldKey, itemId)).toBe(false);
      expect(store.isFieldOptionDisabled(otherRowId, fieldKey, replacementId)).toBe(true);

      store.removeRow(firstRowId);
      expect(store.isFieldOptionDisabled(otherRowId, fieldKey, replacementId)).toBe(false);
    },
  );

  it.each([
    ['radar_doppler', 'rd-1'],
    ['antena', 'ant-1'],
  ])('only reserves %s while rows share at least one shot', (fieldKey, itemId) => {
    store.init(sampleData);
    TestBed.tick();
    store.addRow();
    const [firstRow, otherRow] = store.activeTagRows();
    if (!firstRow || !otherRow) throw new Error('Equipment rows undefined');

    store.setFieldValue(firstRow.rowId, fieldKey, itemId);
    store.setRowSeries(firstRow.rowId, ['s1', 's2']);
    store.setRowSeries(otherRow.rowId, ['s1', 's2']);
    store.setRowDisparos(firstRow.rowId, ['d1']);
    store.setRowDisparos(otherRow.rowId, ['d2']);
    expect(store.isFieldOptionDisabled(otherRow.rowId, fieldKey, itemId)).toBe(false);

    store.setRowDisparos(otherRow.rowId, ['d1', 'd2']);
    expect(store.isFieldOptionDisabled(otherRow.rowId, fieldKey, itemId)).toBe(true);

    store.setRowDisparos(otherRow.rowId, []);
    expect(store.isFieldOptionDisabled(otherRow.rowId, fieldKey, itemId)).toBe(false);

    store.setRowDisparos(otherRow.rowId, ['d1']);
    expect(store.isFieldOptionDisabled(otherRow.rowId, fieldKey, itemId)).toBe(true);
    store.setRowDisparos(firstRow.rowId, ['d2']);
    expect(store.isFieldOptionDisabled(otherRow.rowId, fieldKey, itemId)).toBe(false);

    store.setRowDisparos(firstRow.rowId, []);
    expect(store.isFieldOptionDisabled(otherRow.rowId, fieldKey, itemId)).toBe(false);
  });

  it.each([
    ['radar_doppler', 'rd-1'],
    ['antena', 'ant-1'],
  ])('blocks shots occupied by a shared %s, including automatic series selection', (fieldKey, itemId) => {
    store.init({ ...sampleData, serieDisparoMap: { s1: ['d1', 'd2'] } });
    TestBed.tick();
    const firstRowId = store.activeTagRows()[0]?.rowId;
    if (!firstRowId) throw new Error('First row ID undefined');
    for (let i = 0; i < 5; i++) store.addRow();
    store.setPageIndex(1);
    const otherRowId = store.paginatedRows()[0]?.rowId;
    if (!otherRowId) throw new Error('Other row ID undefined');

    store.setRowSeries(firstRowId, ['s1']);
    store.setRowSeries(otherRowId, ['s1']);
    store.setRowDisparos(firstRowId, ['d1']);
    store.setRowDisparos(otherRowId, ['d2']);
    expect(store.isShotOptionDisabled(otherRowId, 'd1')).toBe(false);
    store.setFieldValue(firstRowId, fieldKey, itemId);
    store.setFieldValue(otherRowId, fieldKey, itemId);

    expect(store.isShotOptionDisabled(otherRowId, 'd1')).toBe(true);
    expect(store.isShotOptionDisabled(otherRowId, 'd2')).toBe(false);
    expect(store.isShotOptionDisabled(firstRowId, 'd2')).toBe(true);
    expect(store.isShotOptionDisabled(firstRowId, 'd1')).toBe(false);

    store.setRowDisparos(otherRowId, ['d1', 'd2']);
    expect(store.activeTagRows().find((row) => row.rowId === otherRowId)?.disparos).toEqual(['d2']);
    store.handleSeriesSelection(otherRowId, ['__ALL_SERIES__']);
    expect(store.activeTagRows().find((row) => row.rowId === otherRowId)?.disparos).toEqual(['d2']);

    store.setRowDisparos(firstRowId, []);
    expect(store.isShotOptionDisabled(otherRowId, 'd1')).toBe(false);
    store.setRowDisparos(firstRowId, ['d1']);
    expect(store.isShotOptionDisabled(otherRowId, 'd1')).toBe(true);
    store.setFieldValue(firstRowId, fieldKey, '');
    expect(store.isShotOptionDisabled(otherRowId, 'd1')).toBe(false);
    store.setFieldValue(firstRowId, fieldKey, itemId);
    store.removeRow(firstRowId);
    expect(store.isShotOptionDisabled(otherRowId, 'd1')).toBe(false);
  });

  it('handles series selection with select all option expanding to available planned series', () => {
    store.init(sampleData);
    TestBed.tick();

    const rowId = store.activeTagRows()[0]?.rowId;
    if (!rowId) throw new Error('Row ID undefined');

    store.handleSeriesSelection(rowId, ['__ALL_SERIES__']);
    const row = store.activeTagRows()[0];
    expect(row?.series).toEqual(['s1']);
    expect(row?.disparos).toEqual(['d1']);
  });

  it('computes isDirty and canSave based on completeness of row fields', async () => {
    store.init(sampleData);
    await vi.waitFor(() => {
      TestBed.tick();
      expect(store.isInitialized()).toBe(true);
    });

    expect(store.isDirty()).toBe(false);
    expect(store.canSave()).toBe(false);

    const rowId = store.activeTagRows()[0]?.rowId;
    if (!rowId) throw new Error('Row ID undefined');

    // Partially filled row (dirty but not saveable)
    store.setFieldValue(rowId, 'radar_doppler', 'rd-1');
    store.setRowSeries(rowId, ['s1']);
    expect(store.isDirty()).toBe(true);
    expect(store.canSave()).toBe(false);

    // Fully filled row (radar + antenna + series + shots)
    store.setFieldValue(rowId, 'antena', 'ant-1');
    store.setRowDisparos(rowId, ['d1']);
    expect(store.canSave()).toBe(true);
  });
});
