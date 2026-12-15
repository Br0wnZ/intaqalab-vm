import { computed, inject, signal } from '@angular/core';

import { EquipmentSelectionService } from '../../../data-access';
import { EquipmentMeasurementGroupEnum, type EquipmentSelectionItem, EquipmentTypeEnum } from '../../models';

type SelectionFilter = () => string | null | undefined;

const equipmentCategories = [EquipmentTypeEnum.PRESSURE_GAUGE, EquipmentTypeEnum.CRUSHER, EquipmentTypeEnum.PROBE];

function matchesEquipmentId(selectedId: string, catalogId: string): boolean {
  if (selectedId === catalogId) return true;
  const selectedSuffix = selectedId.match(/(\d+)$/)?.[1];
  const catalogSuffix = catalogId.match(/(\d+)$/)?.[1];
  return Boolean(selectedSuffix && catalogSuffix && Number(selectedSuffix) === Number(catalogSuffix));
}

export function injectManometerEquipments(seriesFilter?: SelectionFilter, shotFilter?: SelectionFilter) {
  const executionService = inject(EquipmentSelectionService);
  const itemsByCategory = signal<Record<string, Array<{ id: string; label: string }>>>({});

  void executionService
    .loadEquipmentItemsByCategories([
      EquipmentTypeEnum.PRESSURE_GAUGE,
      EquipmentTypeEnum.CRUSHER,
      EquipmentTypeEnum.PROBE,
    ])
    .then((result) => itemsByCategory.set(result ?? {}))
    .catch(() => itemsByCategory.set({}));

  const selections = computed<readonly EquipmentSelectionItem[]>(() => {
    const resource = executionService.equipmentSelectorResource;
    if (!resource.hasValue()) return [];

    const targetSeries = seriesFilter?.();
    const targetShot = shotFilter?.();
    if ((seriesFilter && !targetSeries) || (shotFilter && !targetShot)) return [];

    const groups = resource.value() ?? [];
    const manometerGroups = groups.filter(
      (group) =>
        group.measurementGroup === EquipmentMeasurementGroupEnum.MANOMETER_PRESSURE ||
        group.measurementGroup === 'PRESION_MANOMETROS',
    );
    let assignedSelections = manometerGroups
      .flatMap((group) => group.selections ?? [])
      .filter((selection) => equipmentCategories.includes(selection.categoryId));

    // Older selector responses may group these categories under a legacy tag.
    if (assignedSelections.length === 0) {
      assignedSelections = groups.flatMap((group) =>
        (group.selections ?? []).filter((selection) => equipmentCategories.includes(selection.categoryId)),
      );
    }

    return assignedSelections.filter(
      (selection) =>
        (!targetSeries || !selection.seriesIds?.length || selection.seriesIds.includes(targetSeries)) &&
        (!targetShot || !selection.shotIds?.length || selection.shotIds.includes(targetShot)),
    );
  });

  const optionsByCategory = computed(() => {
    const catalog = itemsByCategory();
    const assignedSelections = selections();

    return Object.fromEntries(
      equipmentCategories.map((category) => [
        category,
        assignedSelections
          .filter((selection) => selection.categoryId === category)
          .flatMap((selection) => {
            const selectedId = selection.equipmentItemId ?? selection.equipmentDenominationId;
            if (selectedId === undefined || selectedId === null) return [];
            const id = String(selectedId);
            const item = (catalog[category] ?? []).find((candidate) => matchesEquipmentId(id, candidate.id));
            return [{ id, label: item?.label ?? id }];
          }),
      ]),
    ) as Partial<Record<EquipmentTypeEnum, Array<{ id: string; label: string }>>>;
  });

  return {
    itemsByCategory: computed(() => itemsByCategory()),
    selections,
    optionsByCategory,
  };
}
