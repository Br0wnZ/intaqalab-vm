import type { Role } from '@intaqalab/core';
import { Role as RoleEnum } from '@intaqalab/core';

import type {
  EquipmentItemSelection,
  EquipmentMagnitudeSelectionGroup,
  EquipmentMeasureMagnitude,
  EquipmentMeasurementGroupApi,
  TagConfig,
  TagRow,
  TagTableState,
} from '../models';
import { EquipmentMagnitudeTagEnum, EquipmentTypeEnum, isEquipmentTypeEnum } from '../models';
import { MAGNITUDE_OPTIONS } from '../utils/equipment-planning.utils';

// ── Public Types ───────────────────────────────────────────────────────────────

export const SELECT_ALL_SERIES_VALUE = '__ALL_SERIES__';
export const MAX_WEIGHT_BALANCES_PER_SHOT = 4;

export { MAGNITUDE_OPTIONS };

export type EquipmentItemSelectionEntry = EquipmentItemSelection;

// ── Role Groups ────────────────────────────────────────────────────────────────

export const ADMIN_ROLES: Role[] = [RoleEnum.INTAQALAB_ADMIN, RoleEnum.INTAQALAB_PLANNING_ANALYSIS_HEAD];

export const BALLISTICS_ROLES: Role[] = [
  RoleEnum.INTAQALAB_BALLISTICS_UNIT_HEAD,
  RoleEnum.INTAQALAB_BALLISTICS_UNIT_TECHNICIAN,
];

export const ARMAMENT_ROLES: Role[] = [
  RoleEnum.INTAQALAB_ARMAMENT_UNIT_HEAD,
  RoleEnum.INTAQALAB_ARMAMENT_UNIT_TECHNICIAN,
];

export const MUNITIONS_ROLES: Role[] = [
  RoleEnum.INTAQALAB_MUNITIONS_UNIT_HEAD,
  RoleEnum.INTAQALAB_MUNITIONS_UNIT_TECHNICIAN,
];

export const TOPOGRAPHY_ROLES: Role[] = [
  RoleEnum.INTAQALAB_FIRE_TRIALS_UNIT_HEAD,
  RoleEnum.INTAQALAB_TOPOGRAPHY_UNIT_TECHNICIAN,
];

// ── Canonical Tag Definitions ─────────────────────────────────────────────────

export const CHANNEL_OPTIONS = Array.from({ length: 32 }, (_, index) => ({
  id: String(index + 1),
  label: String(index + 1),
}));

export const TAG_CONFIGS: TagConfig[] = [
  {
    id: EquipmentMagnitudeTagEnum.VELOCIDAD_INICIAL,
    label: 'Velocidad Inicial',
    allowedRoles: [...ADMIN_ROLES, ...BALLISTICS_ROLES],
    fields: [
      {
        key: 'radar_doppler',
        label: 'Radar Doppler',
        sourceCategoryId: EquipmentTypeEnum.DOPPLER_RADAR,
        type: 'select',
      },
      { key: 'antena', label: 'Antena', sourceCategoryId: EquipmentTypeEnum.ANTENNA, type: 'select' },
    ],
  },
  {
    id: EquipmentMagnitudeTagEnum.PRESION_PIEZOELECTRICOS,
    label: 'Presión Sensores Piezoeléctricos',
    allowedRoles: [...ADMIN_ROLES, ...BALLISTICS_ROLES],
    fields: [
      {
        key: 'sensor_piezoelectrico',
        label: 'Sensor piezoeléctrico',
        sourceCategoryId: EquipmentTypeEnum.PIEZOELECTRIC_SENSOR,
        type: 'select',
      },
      { key: 'amplificador', label: 'Amplificador', sourceCategoryId: EquipmentTypeEnum.AMPLIFIER, type: 'select' },
      {
        key: 'registrador',
        label: 'Registrador',
        sourceCategoryId: EquipmentTypeEnum.DATA_ACQUISITION_SYSTEM,
        type: 'select',
      },
    ],
  },
  {
    id: EquipmentMagnitudeTagEnum.TRAYECTOGRAFIA,
    label: 'Trayectografía',
    allowedRoles: [...ADMIN_ROLES, ...BALLISTICS_ROLES],
    fields: [
      {
        key: 'radar_trayectografia',
        label: 'Radar Trayectografía',
        sourceCategoryId: EquipmentTypeEnum.TRAJECTOGRAPHY_RADAR,
        type: 'select',
      },
    ],
  },
  {
    id: EquipmentMagnitudeTagEnum.SONIDO,
    label: 'Sonido',
    allowedRoles: [...ADMIN_ROLES, ...BALLISTICS_ROLES],
    fields: [
      {
        key: 'sonometro',
        label: 'Sonómetro',
        sourceCategoryId: EquipmentTypeEnum.SOUND_LEVEL_METER,
        type: 'select',
      },
    ],
  },
  {
    id: EquipmentMagnitudeTagEnum.VIDEO_AV,
    label: 'Vídeo AV',
    allowedRoles: [...ADMIN_ROLES, ...BALLISTICS_ROLES],
    fields: [
      {
        key: 'camara_av',
        label: 'Cámara AV',
        sourceCategoryId: EquipmentTypeEnum.HIGH_SPEED_CAMERA,
        type: 'select',
      },
      { key: 'grabador', label: 'Grabador', sourceCategoryId: EquipmentTypeEnum.RECORDER, type: 'select' },
      { key: 'canal', label: 'Canal (01 al 32)', sourceCategoryId: 'canal', type: 'select' },
      { key: 'magnitud', label: 'Magnitud', sourceCategoryId: 'magnitud', type: 'select' },
    ],
  },
  {
    id: EquipmentMagnitudeTagEnum.VIDEO_C,
    label: 'Vídeo C',
    allowedRoles: [...ADMIN_ROLES, ...BALLISTICS_ROLES],
    fields: [
      {
        key: 'camara_c',
        label: 'Cámara C',
        sourceCategoryId: EquipmentTypeEnum.CONVENTIONAL_CAMERA,
        type: 'select',
      },
      {
        key: 'grabador',
        label: 'Grabador',
        sourceCategoryId: EquipmentTypeEnum.RECORDER,
        type: 'select',
      },
      { key: 'canal', label: 'Canal (01 al 32)', sourceCategoryId: 'canal', type: 'select' },
      { key: 'magnitud', label: 'Magnitud', sourceCategoryId: 'magnitud', type: 'select' },
    ],
  },
  {
    id: EquipmentMagnitudeTagEnum.LONGITUD,
    label: 'Longitud',
    allowedRoles: [...ADMIN_ROLES, ...ARMAMENT_ROLES],
    fields: [
      {
        key: 'regla_trazos',
        label: 'Regla de Trazos',
        sourceCategoryId: EquipmentTypeEnum.TRACE_RULER,
        type: 'select',
      },
      { key: 'magnitud', label: 'Magnitud', sourceCategoryId: 'magnitud', type: 'select' },
    ],
  },
  {
    id: EquipmentMagnitudeTagEnum.PRESION_MANOMETROS,
    label: 'Presión Manómetros',
    allowedRoles: [...ADMIN_ROLES, ...MUNITIONS_ROLES],
    fields: [
      { key: 'manometro', label: 'Manómetro', sourceCategoryId: EquipmentTypeEnum.PRESSURE_GAUGE, type: 'select' },
      {
        key: 'crusher',
        label: 'Crusher',
        sourceCategoryId: EquipmentTypeEnum.CRUSHER,
        type: 'select',
        optional: true,
      },
      {
        key: 'palpador',
        label: 'Palpador',
        sourceCategoryId: EquipmentTypeEnum.PROBE,
        type: 'select',
      },
    ],
  },
  {
    id: EquipmentMagnitudeTagEnum.PRESION_IPG,
    label: 'Presión IPG',
    allowedRoles: [...ADMIN_ROLES, ...MUNITIONS_ROLES],
    fields: [
      { key: 'sensor_ipg', label: 'Sensor IPG', sourceCategoryId: EquipmentTypeEnum.IPG_SENSOR, type: 'select' },
      { key: 'micromodulo', label: 'Micromódulo', sourceCategoryId: EquipmentTypeEnum.MICROMODULE, type: 'select' },
    ],
  },
  {
    id: EquipmentMagnitudeTagEnum.PESOS,
    label: 'Pesos',
    allowedRoles: [...ADMIN_ROLES, ...MUNITIONS_ROLES],
    fields: [
      { key: 'balanza', label: 'Balanza', sourceCategoryId: EquipmentTypeEnum.BALANCE, type: 'select' },
      { key: 'municion', label: 'Munición', sourceCategoryId: EquipmentTypeEnum.MUNITION, type: 'select' },
    ],
  },
  {
    id: EquipmentMagnitudeTagEnum.ACONDICIONAMIENTO,
    label: 'Acondicionamiento',
    allowedRoles: [...ADMIN_ROLES, ...MUNITIONS_ROLES],
    fields: [
      { key: 'camara', label: 'Cámara', sourceCategoryId: EquipmentTypeEnum.CLIMATIC_CHAMBER, type: 'select' },
      { key: 'municion', label: 'Munición', sourceCategoryId: EquipmentTypeEnum.MUNITION, type: 'select' },
    ],
  },
  {
    id: EquipmentMagnitudeTagEnum.TIEMPO,
    label: 'Tiempo',
    allowedRoles: [...ADMIN_ROLES, ...TOPOGRAPHY_ROLES],
    fields: [
      { key: 'cronometro', label: 'Cronómetro', sourceCategoryId: EquipmentTypeEnum.CHRONOMETER, type: 'select' },
    ],
  },
];

export const EMPTY_ROW = (): TagRow => ({ rowId: 'row-0', fieldValues: {}, series: [], disparos: [] });
export const INIT_STATE = (): TagTableState => ({ rows: [EMPTY_ROW()], nextId: 1, pageIndex: 0 });

// ── Mappers ───────────────────────────────────────────────────────────────────

/**
 * Mapea los datos provenientes del backend a la estructura local de EquipmentMagnitudeSelectionGroup.
 */
export function apiToDialogFormat(apiGroups: EquipmentMeasurementGroupApi[]): EquipmentMagnitudeSelectionGroup[] {
  return apiGroups.map((apiGroup) => ({
    id: apiGroup.measurementGroup,
    selections: apiGroup.selections.map((sel) => ({
      itemId: String(sel.equipmentItemId ?? sel.equipmentDenominationId ?? ''),
      categoryId: sel.categoryId,
      magnitude:
        (apiGroup.measurementGroup === EquipmentMagnitudeTagEnum.VIDEO_AV ||
        apiGroup.measurementGroup === EquipmentMagnitudeTagEnum.VIDEO_C
          ? sel.measureId
          : sel.magnitude) ?? null,
      ...(((apiGroup.measurementGroup === EquipmentMagnitudeTagEnum.PESOS &&
        sel.categoryId === EquipmentTypeEnum.BALANCE) ||
        (apiGroup.measurementGroup === EquipmentMagnitudeTagEnum.ACONDICIONAMIENTO &&
          sel.categoryId === EquipmentTypeEnum.CLIMATIC_CHAMBER)) &&
      sel.munitionDenominationId !== undefined
        ? { munitionDenominationId: sel.munitionDenominationId }
        : {}),
      channel: sel.channel ?? null,
      series: sel.seriesIds ?? [],
      disparos: sel.shotIds ?? sel.shootIds ?? [],
    })),
  }));
}

/**
 * Hidrata el estado de las tablas del diálogo a partir de la selección inicial.
 */
export function hydrateFromInitialEquipments(
  initialEquipments: EquipmentMagnitudeSelectionGroup[],
): Record<string, TagTableState> {
  const states: Record<string, TagTableState> = {};

  for (const group of initialEquipments) {
    const tag = TAG_CONFIGS.find((t) => t.id === group.id);
    if (!tag) continue;

    // Group complementary equipment by assignment, but preserve repeated equipment fields as separate rows.
    const rowMap = new Map<
      string,
      Array<{ fieldValues: Record<string, string>; series: string[]; disparos: string[] }>
    >();
    const rows: Array<{ fieldValues: Record<string, string>; series: string[]; disparos: string[] }> = [];

    for (const selection of group.selections) {
      // Find the field that matches this selection's categoryId
      const field = tag.fields.find(
        (f) => f.type === 'select' && f.sourceCategoryId && f.sourceCategoryId === selection.categoryId,
      );

      if (!field) continue;

      const series = [...(selection.series ?? [])];
      const disparos = [...(selection.disparos ?? [])];
      const rowKey = JSON.stringify([
        [...series].sort(),
        [...disparos].sort(),
        selection.munitionDenominationId ?? selection.magnitude ?? '',
        selection.channel ?? '',
      ]);
      const assignmentRows = rowMap.get(rowKey) ?? [];
      if (!rowMap.has(rowKey)) rowMap.set(rowKey, assignmentRows);

      let rowData = assignmentRows.find((row) => !row.fieldValues[field.key]);
      if (!rowData) {
        rowData = { fieldValues: {}, series, disparos };
        assignmentRows.push(rowData);
        rows.push(rowData);
      }
      rowData.fieldValues[field.key] = selection.itemId;
      const supportsMunitionDenomination =
        (group.id === EquipmentMagnitudeTagEnum.PESOS && field.key === 'balanza') ||
        (group.id === EquipmentMagnitudeTagEnum.ACONDICIONAMIENTO && field.key === 'camara');
      if (
        supportsMunitionDenomination &&
        selection.munitionDenominationId !== null &&
        selection.munitionDenominationId !== undefined
      ) {
        rowData.fieldValues['municion'] = String(selection.munitionDenominationId);
      } else if (selection.magnitude) {
        rowData.fieldValues['magnitud'] = selection.magnitude;
      }
      if (selection.channel !== null && selection.channel !== undefined) {
        rowData.fieldValues['canal'] = String(selection.channel);
      }
    }

    // Convert grouped assignment rows to the dialog table representation.
    const tagRows: TagRow[] = rows.map((data, index) => ({
      rowId: `row-${index}`,
      fieldValues: data.fieldValues,
      series: data.series,
      disparos: data.disparos,
    }));

    states[group.id] = {
      rows: tagRows.length ? tagRows : [EMPTY_ROW()],
      nextId: tagRows.length || 1,
      pageIndex: 0,
    };
  }

  return states;
}

/**
 * Mapea el estado actual de las tablas al formato esperado para guardar.
 */
export function dialogStatesToApiFormat(tagStates: Record<string, TagTableState>): EquipmentMagnitudeSelectionGroup[] {
  const equipments: EquipmentMagnitudeSelectionGroup[] = [];

  for (const [tagId, state] of Object.entries(tagStates)) {
    const tag = TAG_CONFIGS.find((t) => t.id === tagId);
    if (!tag) continue;

    const selections: EquipmentItemSelectionEntry[] = [];

    for (const row of state.rows) {
      for (const field of tag.fields) {
        if (field.type !== 'select' || !field.sourceCategoryId) continue;
        if (
          (tagId === EquipmentMagnitudeTagEnum.PESOS || tagId === EquipmentMagnitudeTagEnum.ACONDICIONAMIENTO) &&
          field.key === 'municion'
        ) {
          continue;
        }

        const itemId = row.fieldValues[field.key];
        if (!itemId) continue;

        const sourceCategoryId = field.sourceCategoryId;
        if (!isEquipmentTypeEnum(sourceCategoryId)) continue;

        selections.push({
          itemId,
          categoryId: sourceCategoryId,
          ...((tagId === EquipmentMagnitudeTagEnum.PESOS && field.key === 'balanza') ||
          (tagId === EquipmentMagnitudeTagEnum.ACONDICIONAMIENTO && field.key === 'camara')
            ? {
                ...(row.fieldValues['magnitud']
                  ? { magnitude: row.fieldValues['magnitud'] as EquipmentMeasureMagnitude }
                  : {}),
                ...(row.fieldValues['municion'] ? { munitionDenominationId: row.fieldValues['municion'] } : {}),
              }
            : { magnitude: (row.fieldValues['magnitud'] as EquipmentMeasureMagnitude | undefined) ?? null }),
          channel: row.fieldValues['canal'] ? Number(row.fieldValues['canal']) : null,
          series: row.series,
          disparos: row.disparos,
        });
      }
    }

    if (selections.length) {
      equipments.push({ id: tagId, selections });
    }
  }

  return equipments;
}

export {
  collectPlannedMeasureIds,
  resolveNeededEquipmentTags,
  resolvePlannedEquipmentTags,
  resolvePlannedLengthMagnitudes,
  resolvePlannedSeriesByTag,
} from '../utils/equipment-planning.utils';

export function hasIncompleteEquipmentRows(
  tagStates: Readonly<Record<string, TagTableState>>,
  activeTags: readonly TagConfig[],
): boolean {
  return activeTags.some((tag) =>
    (tagStates[tag.id]?.rows ?? []).some((row) => {
      const equipmentFields = tag.fields.filter(
        (field) => field.type === 'select' && !field.optional && isEquipmentTypeEnum(field.sourceCategoryId),
      );
      const touched = Object.values(row.fieldValues).some(Boolean) || row.series.length > 0 || row.disparos.length > 0;
      if (!touched) return false;

      if (!row.series.length || !row.disparos.length || equipmentFields.some((field) => !row.fieldValues[field.key])) {
        return true;
      }

      if (
        tag.id === EquipmentMagnitudeTagEnum.LONGITUD &&
        !MAGNITUDE_OPTIONS.some((option) => option.id === row.fieldValues['magnitud'])
      ) {
        return true;
      }

      if (tag.fields.some((field) => field.key === 'canal')) {
        const channel = Number(row.fieldValues['canal']);
        return !Number.isInteger(channel) || channel < 1 || channel > CHANNEL_OPTIONS.length;
      }

      return false;
    }),
  );
}

export function getWeightBalanceAssignmentPairs(
  row: Pick<TagRow, 'series' | 'disparos'>,
  serieDisparoMap: Readonly<Record<string, readonly string[]>>,
): Array<{ seriesId: string; shotId: string }> {
  return row.series.flatMap((seriesId) => {
    const plannedShots = serieDisparoMap[seriesId];
    return row.disparos
      .filter((shotId) => !plannedShots?.length || plannedShots.includes(shotId))
      .map((shotId) => ({ seriesId, shotId }));
  });
}

export function hasTooManyWeightBalances(
  tagStates: Readonly<Record<string, TagTableState>>,
  serieDisparoMap: Readonly<Record<string, readonly string[]>>,
): boolean {
  const balancesBySeriesShot = new Map<string, Set<string>>();
  const weightRows = tagStates[EquipmentMagnitudeTagEnum.PESOS]?.rows ?? [];

  for (const row of weightRows) {
    const balanceId = row.fieldValues['balanza'];
    if (!balanceId) continue;

    for (const { seriesId, shotId } of getWeightBalanceAssignmentPairs(row, serieDisparoMap)) {
      const key = JSON.stringify([seriesId, shotId]);
      const balances = balancesBySeriesShot.get(key) ?? new Set<string>();
      balances.add(balanceId);
      balancesBySeriesShot.set(key, balances);
    }
  }

  return [...balancesBySeriesShot.values()].some((balances) => balances.size > MAX_WEIGHT_BALANCES_PER_SHOT);
}
