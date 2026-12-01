import type { PaginatedApiResponse } from '@intaqalab/models';

export const EventLogCategory = {
  ADMINISTRATIVE_CONTROL: 'ADMINISTRATIVE_CONTROL',
  PLANNING: 'PLANNING',
  WAREHOUSE: 'WAREHOUSE',
  CATALOGS: 'CATALOGS',
  EXECUTION: 'EXECUTION',
} as const;
export type EventLogCategory = (typeof EventLogCategory)[keyof typeof EventLogCategory];

export const EventLogAction = {
  CREATE: 'CREATE',
  UPDATE: 'UPDATE',
  DELETE: 'DELETE',
  ENABLE: 'ENABLE',
  DISABLE: 'DISABLE',
  LINK: 'LINK',
  UNLINK: 'UNLINK',
  EXECUTE: 'EXECUTE',
} as const;
export type EventLogAction = (typeof EventLogAction)[keyof typeof EventLogAction];

export type EventLogFiltersForm = {
  fireTrialId: string;
  trialNumber: string;
  category: EventLogCategory[];
  occurredAtFrom: string;
  occurredAtTo: string;
  action: EventLogAction[];
  actor: string;
  field: string;
  value: string;
};

export type EventLogTrialOption = {
  id: string;
  trialNumber: string;
};

export type EventLogSearch = {
  fireTrialId?: string;
  category?: EventLogCategory[];
  occurredAtFrom?: string;
  occurredAtTo?: string;
  action?: EventLogAction[];
  actor?: string;
  field?: string;
  value?: string;
  page?: number;
  pageSize?: number;
  sort?: string;
};

type EventLogContextQuery =
  { contextType?: never; contextLabel?: string } | { contextType: string; contextLabel: string };

export type EventLogListQueryParams = EventLogSearch & EventLogContextQuery;

export type EventLogActor = {
  type: string;
  id: string;
  username: string;
  displayName: string;
};

export type EventLogReference = {
  id: string;
  type: string;
  label: string;
};

export type EventLogFireTrialReference = {
  id: string;
  trialNumber: string;
};

export type EventLogChange = {
  field: string;
  oldValue: unknown;
  newValue: unknown;
  oldDisplay: string | null;
  newDisplay: string | null;
};

export type EventLogEntry = {
  id: string;
  occurredAt: string;
  category: EventLogCategory;
  action: EventLogAction;
  operation: string | null;
  bulk: boolean;
  actor: EventLogActor;
  clientIp: string;
  correlationId: string;
  fireTrials: EventLogFireTrialReference[];
  entity: EventLogReference;
  context: EventLogReference[];
  changes: EventLogChange[];
  attributes: Record<string, unknown>;
};

export type EventLogEntryListResponse = PaginatedApiResponse<EventLogEntry>;

export type EventLogXlsxFile = {
  blob: Blob;
  fileName: string;
};

export type EventLogXlsxColumn =
  | 'occurredAt'
  | 'category'
  | 'action'
  | 'operation'
  | 'bulk'
  | 'actor'
  | 'clientIp'
  | 'correlationId'
  | 'trialNumber'
  | 'entityType'
  | 'entityLabel'
  | 'changes'
  | `context.${string}`
  | `attributes.${string}`;

export type EventLogXlsxColumnOption =
  | { key: EventLogXlsxColumn; label: string }
  | { key: 'context' | 'attributes'; label: string; columns: EventLogXlsxColumn[] };

export type EventLogXlsxQueryParams = EventLogListQueryParams & {
  columns: readonly EventLogXlsxColumn[];
};

export type EventLogExportColumnsDialogData = {
  columns: readonly EventLogXlsxColumnOption[];
};

export type EventLogExportColumnsDialogResult =
  { action: 'confirm'; columns: EventLogXlsxColumn[] } | { action: 'cancel' };
