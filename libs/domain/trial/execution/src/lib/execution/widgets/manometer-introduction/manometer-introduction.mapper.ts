import { DistanceUnitEnum, MEASURE_UNIT_LABELS, PressureUnitEnum } from '@intaqalab/models';

import type {
  ShotManometerPressures,
  ShotManometerPressuresInput,
  ShotManometerPressuresRequest,
  ShotManometerPressuresResponse,
} from '../../models/shot-manometer-pressures.models';

export type InputFieldValue = { value: string; unit: DistanceUnitEnum } | null;

export { mapPlanningSeriesToOptions, mapShotsToDisparoOptions } from '../utils/selection-options';

/**
 * Convierte unidad de distancia API a etiqueta de UI ('UM' -> 'μm', 'MM' -> 'mm').
 */
export const mapDistanceUnitToUi = (unit?: DistanceUnitEnum | string | null): string => {
  if (!unit) return MEASURE_UNIT_LABELS[DistanceUnitEnum.UM];
  const u = String(unit).toUpperCase();
  if (u === DistanceUnitEnum.MM || u === MEASURE_UNIT_LABELS[DistanceUnitEnum.MM].toUpperCase()) {
    return MEASURE_UNIT_LABELS[DistanceUnitEnum.MM];
  }
  return MEASURE_UNIT_LABELS[DistanceUnitEnum.UM];
};

/**
 * Convierte etiqueta de UI a unidad de distancia API ('μm' -> 'UM', 'mm' -> 'MM').
 */
export const mapDistanceUnitToApi = (unit?: string | null): DistanceUnitEnum => {
  if (!unit) return DistanceUnitEnum.UM;
  const u = unit.trim().toLowerCase();
  if (u === DistanceUnitEnum.MM.toLowerCase() || u === MEASURE_UNIT_LABELS[DistanceUnitEnum.MM].toLowerCase()) {
    return DistanceUnitEnum.MM;
  }
  return DistanceUnitEnum.UM;
};

/**
 * Convierte un número y unidad a la estructura de InputFieldValue.
 */
export const numToField = (
  value: number | null | undefined,
  unit: DistanceUnitEnum = DistanceUnitEnum.UM,
): InputFieldValue => {
  if (value === null || value === undefined) return null;
  return { value: value.toString(), unit };
};

/**
 * Parsea el valor string de un InputFieldValue a número o null.
 */
export const parseNum = (field: InputFieldValue): number | null => {
  if (!field || field.value === null || field.value === undefined || field.value === '') return null;
  const n = typeof field.value === 'number' ? field.value : parseFloat(field.value.toString().replace(',', '.'));
  return isNaN(n) ? null : n;
};

/**
 * Extrae y normaliza ShotManometerPressures de la respuesta GET de la API.
 */
export const extractManometerPressuresData = (
  response: ShotManometerPressuresResponse | ShotManometerPressures[] | null | undefined,
): ShotManometerPressures[] => {
  if (!response) return [];
  if (Array.isArray(response)) return response;
  return response.manometerPressuresData ?? [];
};

/**
 * Mapea la respuesta remota a campos de estado del widget.
 */
export const mapRemoteToManometerState = (
  response: ShotManometerPressuresResponse | ShotManometerPressures[] | null | undefined,
  pressureGaugeId?: string | null,
): {
  manometro: string | null;
  curveId: string | null;
  crusher: string | null;
  micrometroPalpador: string | null;
  h1: number | null;
  h1Unit: DistanceUnitEnum;
  h2: number | null;
  h2Unit: DistanceUnitEnum;
  h3: number | null;
  h3Unit: DistanceUnitEnum;
  h4: number | null;
  h4Unit: DistanceUnitEnum;
  h5: number | null;
  h5Unit: DistanceUnitEnum;
  observaciones: string | null;
  averageHeight: number | null;
  averageHeightUnit: DistanceUnitEnum;
  presion: number | null;
  presionUnit: PressureUnitEnum;
} => {
  const data =
    extractManometerPressuresData(response).find((entry) => String(entry.pressureGaugeId) === pressureGaugeId) ??
    extractManometerPressuresData(response)[0];
  if (!data) {
    return {
      manometro: null,
      curveId: null,
      crusher: null,
      micrometroPalpador: null,
      h1: null,
      h1Unit: DistanceUnitEnum.UM,
      h2: null,
      h2Unit: DistanceUnitEnum.UM,
      h3: null,
      h3Unit: DistanceUnitEnum.UM,
      h4: null,
      h4Unit: DistanceUnitEnum.UM,
      h5: null,
      h5Unit: DistanceUnitEnum.UM,
      observaciones: null,
      averageHeight: null,
      averageHeightUnit: DistanceUnitEnum.MM,
      presion: null,
      presionUnit: PressureUnitEnum.BAR,
    };
  }

  return {
    manometro:
      data.pressureGaugeId === null || data.pressureGaugeId === undefined ? null : String(data.pressureGaugeId),
    curveId: data.curveId === null || data.curveId === undefined ? null : String(data.curveId),
    crusher: data.crusherId === null || data.crusherId === undefined ? null : String(data.crusherId),
    micrometroPalpador: data.probeId === null || data.probeId === undefined ? null : String(data.probeId),
    h1: data.h1 ?? null,
    h1Unit: data.h1Unit ?? DistanceUnitEnum.UM,
    h2: data.h2 ?? null,
    h2Unit: data.h2Unit ?? DistanceUnitEnum.UM,
    h3: data.h3 ?? null,
    h3Unit: data.h3Unit ?? DistanceUnitEnum.UM,
    h4: data.h4 ?? null,
    h4Unit: data.h4Unit ?? DistanceUnitEnum.UM,
    h5: data.h5 ?? null,
    h5Unit: data.h5Unit ?? DistanceUnitEnum.UM,
    observaciones: data.observations ?? null,
    averageHeight: data.averageHeight ?? null,
    averageHeightUnit: data.averageHeightUnit ?? DistanceUnitEnum.MM,
    presion: data.pressure ?? null,
    presionUnit: data.pressureUnit ?? PressureUnitEnum.BAR,
  };
};

/**
 * Construye el payload de ShotManometerPressuresRequest para el PUT a la API.
 */
export const buildShotManometerPressureData = (params: {
  manometro: string | null;
  curveId: string | null;
  crusher: string | null;
  micrometroPalpador: string | null;
  h1Field: InputFieldValue;
  h2Field: InputFieldValue;
  h3Field: InputFieldValue;
  h4Field: InputFieldValue;
  h5Field: InputFieldValue;
  observaciones: string | null;
}): ShotManometerPressuresInput => ({
  pressureGaugeId: parseEquipmentId(params.manometro),
  curveId: parseEquipmentId(params.curveId),
  crusherId: parseEquipmentId(params.crusher),
  probeId: parseEquipmentId(params.micrometroPalpador),
  h1: parseNum(params.h1Field),
  h1Unit: mapDistanceUnitToApi(params.h1Field?.unit),
  h2: parseNum(params.h2Field),
  h2Unit: mapDistanceUnitToApi(params.h2Field?.unit),
  h3: parseNum(params.h3Field),
  h3Unit: mapDistanceUnitToApi(params.h3Field?.unit),
  h4: parseNum(params.h4Field),
  h4Unit: mapDistanceUnitToApi(params.h4Field?.unit),
  h5: parseNum(params.h5Field),
  h5Unit: mapDistanceUnitToApi(params.h5Field?.unit),
  observations: params.observaciones ?? null,
});

export const buildShotManometerPressuresRequest = (entries: ShotManometerPressures[]): ShotManometerPressuresRequest =>
  entries.map(
    ({
      pressureGaugeId,
      curveId,
      crusherId,
      probeId,
      h1,
      h1Unit,
      h2,
      h2Unit,
      h3,
      h3Unit,
      h4,
      h4Unit,
      h5,
      h5Unit,
      observations,
    }) => ({
      pressureGaugeId: pressureGaugeId ?? null,
      curveId: curveId ?? null,
      crusherId: crusherId ?? null,
      probeId: probeId ?? null,
      h1: h1 ?? null,
      h1Unit: h1Unit ?? DistanceUnitEnum.UM,
      h2: h2 ?? null,
      h2Unit: h2Unit ?? DistanceUnitEnum.UM,
      h3: h3 ?? null,
      h3Unit: h3Unit ?? DistanceUnitEnum.UM,
      h4: h4 ?? null,
      h4Unit: h4Unit ?? DistanceUnitEnum.UM,
      h5: h5 ?? null,
      h5Unit: h5Unit ?? DistanceUnitEnum.UM,
      observations: observations ?? null,
    }),
  );

export function parseEquipmentId(value: string | null): number | null {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
}

export function buildManometerEquipmentValue(
  manometro: string | null,
  crusher: string | null,
  micrometroPalpador: string | null,
): string | null {
  return manometro ? JSON.stringify([manometro, crusher, micrometroPalpador]) : null;
}

export function splitManometerEquipmentValue(value: string | null): {
  manometro: string | null;
  crusher: string | null;
  micrometroPalpador: string | null;
} {
  const emptySelection = { manometro: null, crusher: null, micrometroPalpador: null };
  if (!value) return emptySelection;

  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed) || parsed.length !== 3) return emptySelection;
    const [manometro, crusher, micrometroPalpador] = parsed;
    if (typeof manometro !== 'string') return emptySelection;
    return {
      manometro,
      crusher: typeof crusher === 'string' ? crusher : null,
      micrometroPalpador: typeof micrometroPalpador === 'string' ? micrometroPalpador : null,
    };
  } catch {
    return emptySelection;
  }
}

const DISTANCE_TO_METERS: Record<DistanceUnitEnum, number> = {
  [DistanceUnitEnum.UM]: 1e-6,
  [DistanceUnitEnum.MM]: 1e-3,
  [DistanceUnitEnum.M]: 1,
  [DistanceUnitEnum.KM]: 1_000,
};

export const convertDistanceValue = (
  value: number | null,
  from: DistanceUnitEnum,
  to: DistanceUnitEnum,
): number | null => (value === null ? null : value * (DISTANCE_TO_METERS[from] / DISTANCE_TO_METERS[to]));

export const convertPressureValue = (
  value: number | null,
  from: PressureUnitEnum,
  to: PressureUnitEnum,
): number | null => {
  if (value === null || from === to) return value;
  if (from === PressureUnitEnum.BAR && to === PressureUnitEnum.MPA) return value / 10;
  if (from === PressureUnitEnum.MPA && to === PressureUnitEnum.BAR) return value * 10;

  const valueInBar =
    from === PressureUnitEnum.MPA ? value * 10 : from === PressureUnitEnum.KG_CM2 ? value * 0.980665 : value;
  if (to === PressureUnitEnum.BAR) return valueInBar;
  if (to === PressureUnitEnum.MPA) return valueInBar / 10;
  return valueInBar / 0.980665;
};
