import type { TimeUnitEnum, WeightUnitEnum } from '@intaqalab/models';

import type {
  MunitionIntroAcondicionamientoState,
  MunitionIntroIdentificationState,
  MunitionIntroWeightState,
} from '../../../+state/execution-state.models';
import type { ShotMunitionComponentOption } from '../../../data-access/models';
import type {
  ShotMunitionComponentRequest,
  ShotMunitionComponentResponse,
  ShotMunitionRequest,
  ShotMunitionResponse,
} from '../../models';

export type InputFieldValue = { value: string; unit: string } | null;

/**
 * Converts a number + unit to InputSelect structure.
 */
export function numToField(value: number | null | undefined, unit = 'g'): InputFieldValue {
  if (value === null || value === undefined) return null;
  return { value: value.toString(), unit };
}

/**
 * Parses the string value of an InputSelect to number or null.
 */
export function parseNum(field: InputFieldValue): number | null {
  if (!field || field.value === null || field.value === undefined || field.value === '') return null;
  const n = typeof field.value === 'number' ? field.value : parseFloat(field.value.toString().replace(',', '.'));
  return isNaN(n) ? null : n;
}

export { buildDisparoOptions, mapPlanningSeriesToOptions, mapShotsToDisparoOptions } from '../utils/selection-options';

// ─── ID resolution helpers ────────────────────────────────────────────────────

/**
 * Resolves a numeric Calibry balanceId (or an existing string key) to the
 * frontend option key used in balanzaOptions (e.g. 'bal-01').
 */
export function resolveBalanceKey(balanceId: number | string | null | undefined): string | null {
  if (balanceId === null || balanceId === undefined) return null;
  const str = String(balanceId);
  if (str === '21031' || str === 'bal-01') return 'bal-01';
  if (str === '21032' || str === 'bal-02') return 'bal-02';
  return str;
}

export function toDateTimeLocalInput(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const pad = (part: number): string => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export function toUtcIsoDateTime(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/** Resolves a local component-type ID to Planning item ID required as Widget 20 `componentId`. */
export function resolveMunitionRequestComponentId(
  componentId: string,
  options: readonly Pick<ShotMunitionComponentOption, 'value' | 'componentId'>[],
): string {
  const optionByPlanningId = options.find((option) => option.componentId === componentId);
  if (optionByPlanningId?.componentId) return optionByPlanningId.componentId;
  return options.find((option) => option.value === componentId)?.componentId ?? componentId;
}

/** Maps execution response IDs back to local type IDs used by the widget state. */
export function mapShotMunitionResponseToLocalComponentIds(
  response: ShotMunitionResponse,
  options: readonly Pick<ShotMunitionComponentOption, 'value' | 'componentId'>[],
): ShotMunitionResponse {
  return {
    ...response,
    munitionData: response.munitionData.map((component) => ({
      ...component,
      componentId:
        options.find((option) => option.componentId === component.componentId)?.value ?? component.componentId,
    })),
  };
}

/**
 * Resolves a frontend balance key to the Calibry numeric balanceId for the PUT.
 */
function resolveBalanceId(balanceKey: string | null | undefined): number | null {
  if (!balanceKey) return null;
  if (balanceKey === 'bal-01') return 21031;
  if (balanceKey === 'bal-02') return 21032;
  return Number(balanceKey) || null;
}

function resolveCamaraValue(climaticChamberId: number | string | null | undefined): string | null {
  if (climaticChamberId === null || climaticChamberId === undefined) return null;
  return String(climaticChamberId);
}

export function resolveCamaraId(camaraKey: string | null | undefined): number | null {
  if (!camaraKey) return null;
  if (camaraKey === 'camara-01') return 21045;
  if (camaraKey === 'camara-02') return 21046;
  return Number(camaraKey) || null;
}

// ─── mapRemoteToMunitionState ──────────────────────────────────────────────────

/**
 * Maps a ShotMunitionResponse (GET) to the three-tab state.
 *
 * For the Pesos tab, `weightData` is now an array (one entry per balance).
 * Returns `weightDataByBalance` — a map from balance key → MunitionIntroWeightState —
 * and `weight` as the first entry (or empty if none).
 */
export function mapRemoteToMunitionState(
  response: ShotMunitionResponse | null | undefined,
  fallbackComponentId?: string | null,
): {
  identificacion: Partial<MunitionIntroIdentificationState>;
  weight: Partial<MunitionIntroWeightState>;
  weightDataByBalance: Record<string, MunitionIntroWeightState>;
  acondicionamiento: Partial<MunitionIntroAcondicionamientoState>;
} {
  const components = response?.munitionData ?? [];
  if (components.length === 0) {
    return {
      identificacion: fallbackComponentId ? { componente: fallbackComponentId } : {},
      weight: fallbackComponentId ? { componente: fallbackComponentId, balance: null } : {},
      weightDataByBalance: {},
      acondicionamiento: fallbackComponentId ? { componente: fallbackComponentId } : {},
    };
  }

  const targetComponent =
    (fallbackComponentId ? components.find((c) => c.componentId === fallbackComponentId) : null) ??
    (fallbackComponentId ? null : components[0]);

  if (!targetComponent) {
    return {
      identificacion: {
        componente: fallbackComponentId ?? null,
        denominacion: null,
        lote: null,
        numeroCliente: null,
        modoFuncionamiento: null,
        graduacionEspoleta: null,
        loadingZone: null,
        cantidad: null,
        observaciones: null,
      },
      weight: {
        componente: fallbackComponentId ?? null,
        balance: null,
        weight: null,
        weightAdded: null,
        weightRemoved: null,
        weighingDateTime: null,
        weighingRange: null,
        observations: null,
      },
      weightDataByBalance: {},
      acondicionamiento: {
        camara: null,
        componente: fallbackComponentId ?? null,
        fechaHoraEntrada: null,
        fechaHoraSalida: null,
        temperatura: null,
        temperaturaUnit: null,
        temperaturaReadOnly: null,
        temperaturaCorregida: null,
        observaciones: null,
      },
    };
  }

  const ident = targetComponent.identificationData;
  const cond = targetComponent.conditioningData;

  // Build weightDataByBalance from the array of weight entries
  const weightEntries = targetComponent.weightData ?? [];
  const weightDataByBalance: Record<string, MunitionIntroWeightState> = {};
  for (const entry of weightEntries) {
    const balanceKey = resolveBalanceKey(entry.balanceId);
    if (!balanceKey) continue;
    weightDataByBalance[balanceKey] = {
      componente: targetComponent.componentId,
      balance: balanceKey,
      weight: entry.weight ?? null,
      weightAdded: entry.weightAdded ?? null,
      weightRemoved: entry.weightRemoved ?? null,
      weighingDateTime: entry.weighingDateTime ?? null,
      weighingRange: entry.weighingRange ?? null,
      observations: entry.observations ?? null,
    };
  }

  // Active weight = first balance entry (or empty with null balance)
  const firstKey = Object.keys(weightDataByBalance)[0] ?? null;
  const activeWeight: Partial<MunitionIntroWeightState> = firstKey
    ? weightDataByBalance[firstKey]
    : { componente: targetComponent.componentId, balance: null };

  return {
    identificacion: {
      componente: targetComponent.componentId,
      denominacion: ident?.denominationId ?? null,
      lote: ident?.batch ?? null,
      numeroCliente: ident?.clientNumber ?? null,
      modoFuncionamiento: ident?.fuseWorkingModeId ?? null,
      graduacionEspoleta: ident?.fuseGraduation ?? null,
      loadingZone: ident?.loadingZone ?? null,
      cantidad: null,
      observaciones: ident?.observations ?? null,
    },
    weight: activeWeight,
    weightDataByBalance,
    acondicionamiento: {
      camara: resolveCamaraValue(cond?.climaticChamberId),
      componente: targetComponent.componentId,
      fechaHoraEntrada: toDateTimeLocalInput(cond?.chamberEntryDateTime),
      fechaHoraSalida: toDateTimeLocalInput(cond?.chamberExitDateTime),
      temperatura: cond?.temperature ?? null,
      temperaturaUnit: cond?.temperatureUnit ?? null,
      temperaturaReadOnly: cond?.temperatureReadOnly ?? null,
      temperaturaCorregida: cond?.programmedTemperature ?? null,
      observaciones: cond?.observations ?? null,
    },
  };
}

// ─── mapMunitionStateToRequest ─────────────────────────────────────────────────

/**
 * Converts the current tab state into a ShotMunitionRequest (PUT body).
 *
 * `weightDataByBalance` contains all in-memory weight entries (one per balance)
 * and is serialized into a `weightData` array for the PUT request.
 */
export function mapMunitionStateToRequest(params: {
  componentId: string;
  identificacion: Partial<MunitionIntroIdentificationState>;
  weightDataByBalance: Record<string, MunitionIntroWeightState>;
  acondicionamiento: Partial<MunitionIntroAcondicionamientoState>;
  existingComponents?: (ShotMunitionComponentRequest | ShotMunitionComponentResponse)[];
  /** Preserve remote weighing and conditioning data when only identification may be edited. */
  identificationOnly?: boolean;
}): ShotMunitionRequest {
  const { componentId, identificacion, weightDataByBalance, acondicionamiento, existingComponents = [] } = params;

  // Build the weightData array from all in-memory balance entries
  const weightData = Object.values(weightDataByBalance).map((entry) => ({
    balanceId: resolveBalanceId(entry.balance),
    weight: entry.weight ?? null,
    weightUnit: 'G' as WeightUnitEnum,
    weightAdded: entry.weightAdded ?? null,
    weightAddedUnit: 'G' as WeightUnitEnum,
    weightRemoved: entry.weightRemoved ?? null,
    weightRemovedUnit: 'G' as WeightUnitEnum,
    weighingDateTime: toUtcIsoDateTime(entry.weighingDateTime),
    observations: entry.observations ?? null,
  }));

  const existingCurrentComponent = existingComponents.find((component) => component.componentId === componentId);
  const currentComponent: ShotMunitionComponentRequest = {
    componentId,
    identificationData: {
      ...existingCurrentComponent?.identificationData,
      denominationId: identificacion.denominacion ?? null,
      batch: identificacion.lote ?? null,
      clientNumber: identificacion.numeroCliente ?? null,
      fuseWorkingModeId: identificacion.modoFuncionamiento ?? null,
      fuseGraduation: identificacion.graduacionEspoleta ?? null,
      fuseGraduationUnit: 'S' as TimeUnitEnum,
      loadingZone: identificacion.loadingZone ?? null,
      observations: identificacion.observaciones ?? null,
    },
    weightData: weightData.length > 0 ? weightData : null,
    conditioningData: {
      climaticChamberId: resolveCamaraId(acondicionamiento.camara),
      ...(acondicionamiento.temperaturaReadOnly === false
        ? {
            temperature: acondicionamiento.temperatura ?? null,
            temperatureUnit: acondicionamiento.temperaturaUnit ?? null,
          }
        : {}),
      chamberEntryDateTime: toUtcIsoDateTime(acondicionamiento.fechaHoraEntrada),
      chamberExitDateTime: toUtcIsoDateTime(acondicionamiento.fechaHoraSalida),
      observations: acondicionamiento.observaciones ?? null,
    },
  };

  const preservedComponents: ShotMunitionComponentRequest[] = existingComponents.map((c) => ({
    componentId: c.componentId,
    identificationData: c.identificationData ? { ...c.identificationData } : null,
    weightData:
      c.weightData?.map((w) => ({
        balanceId: w.balanceId,
        weight: w.weight,
        weightUnit: w.weightUnit,
        weightAdded: w.weightAdded,
        weightAddedUnit: w.weightAddedUnit,
        weightRemoved: w.weightRemoved,
        weightRemovedUnit: w.weightRemovedUnit,
        weighingDateTime: toUtcIsoDateTime(w.weighingDateTime),
        observations: w.observations,
      })) ?? null,
    conditioningData: c.conditioningData
      ? {
          climaticChamberId: c.conditioningData.climaticChamberId,
          ...('temperatureReadOnly' in c.conditioningData && c.conditioningData.temperatureReadOnly === false
            ? {
                temperature: c.conditioningData.temperature ?? null,
                temperatureUnit: c.conditioningData.temperatureUnit ?? null,
              }
            : {}),
          chamberEntryDateTime: toUtcIsoDateTime(c.conditioningData.chamberEntryDateTime),
          chamberExitDateTime: toUtcIsoDateTime(c.conditioningData.chamberExitDateTime),
          observations: c.conditioningData.observations,
        }
      : null,
  }));

  if (params.identificationOnly) {
    const existing = preservedComponents.find((component) => component.componentId === componentId);
    currentComponent.weightData = existing?.weightData ?? null;
    currentComponent.conditioningData = existing?.conditioningData ?? null;
  }

  return {
    components: [currentComponent, ...preservedComponents.filter((component) => component.componentId !== componentId)],
  };
}
