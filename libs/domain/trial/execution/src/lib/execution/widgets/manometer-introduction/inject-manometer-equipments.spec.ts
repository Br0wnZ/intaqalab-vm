import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';

import { EquipmentSelectionService } from '../../../data-access';
import { EquipmentMeasurementGroupEnum, EquipmentTypeEnum } from '../../models';
import { injectManometerEquipments } from './inject-manometer-equipments';

describe('injectManometerEquipments', () => {
  it('returns selected equipment for current shot and matches catalog IDs by numeric suffix', async () => {
    const equipmentSelectionService = {
      equipmentSelectorResource: {
        hasValue: () => true,
        value: () => [
          {
            measurementGroup: EquipmentMeasurementGroupEnum.MANOMETER_PRESSURE,
            selections: [
              {
                equipmentItemId: 101,
                categoryId: EquipmentTypeEnum.PRESSURE_GAUGE,
              },
              {
                equipmentItemId: 102,
                categoryId: EquipmentTypeEnum.PRESSURE_GAUGE,
                seriesIds: ['series-a'],
                shotIds: ['shot-b'],
              },
              {
                equipmentItemId: 201,
                categoryId: EquipmentTypeEnum.CRUSHER,
                seriesIds: ['series-a'],
                shotIds: ['shot-a'],
              },
              {
                equipmentItemId: 301,
                categoryId: EquipmentTypeEnum.PROBE,
                seriesIds: [],
                shotIds: [],
              },
            ],
          },
        ],
      },
      loadEquipmentItemsByCategories: vi.fn(async () => ({
        [EquipmentTypeEnum.PRESSURE_GAUGE]: [{ id: 'gauge-101', label: 'Selected gauge' }],
        [EquipmentTypeEnum.CRUSHER]: [{ id: 'crusher-201', label: 'Selected crusher' }],
        [EquipmentTypeEnum.PROBE]: [],
      })),
    };

    TestBed.configureTestingModule({
      providers: [{ provide: EquipmentSelectionService, useValue: equipmentSelectionService }],
    });

    const options = TestBed.runInInjectionContext(() =>
      injectManometerEquipments(
        () => 'series-a',
        () => 'shot-a',
      ),
    );

    await vi.waitFor(() => {
      expect(options.optionsByCategory()[EquipmentTypeEnum.PRESSURE_GAUGE]).toEqual([
        { id: '101', label: 'Selected gauge' },
      ]);
      expect(options.optionsByCategory()[EquipmentTypeEnum.CRUSHER]).toEqual([
        { id: '201', label: 'Selected crusher' },
      ]);
      expect(options.optionsByCategory()[EquipmentTypeEnum.PROBE]).toEqual([{ id: '301', label: '301' }]);
    });

    TestBed.resetTestingModule();
  });

  it('falls back to selected categories when selector response uses a legacy measurement group', async () => {
    const equipmentSelectionService = {
      equipmentSelectorResource: {
        hasValue: () => true,
        value: () => [
          {
            measurementGroup: 'LEGACY_MANOMETER_TAG',
            selections: [
              {
                equipmentItemId: 401,
                categoryId: EquipmentTypeEnum.PRESSURE_GAUGE,
                seriesIds: ['series-a'],
                shotIds: ['shot-a'],
              },
            ],
          },
        ],
      },
      loadEquipmentItemsByCategories: vi.fn(async () => ({
        [EquipmentTypeEnum.PRESSURE_GAUGE]: [{ id: 'gauge-401', label: 'Assigned gauge' }],
      })),
    };

    TestBed.configureTestingModule({
      providers: [{ provide: EquipmentSelectionService, useValue: equipmentSelectionService }],
    });

    const options = TestBed.runInInjectionContext(() =>
      injectManometerEquipments(
        () => 'series-a',
        () => 'shot-a',
      ),
    );

    await vi.waitFor(() => {
      expect(options.optionsByCategory()[EquipmentTypeEnum.PRESSURE_GAUGE]).toEqual([
        { id: '401', label: 'Assigned gauge' },
      ]);
    });

    TestBed.resetTestingModule();
  });
});
