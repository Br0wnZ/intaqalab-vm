import { HttpParams } from '@angular/common/http';
import { Service } from '@angular/core';

import type {
  EventLogEntry,
  EventLogListQueryParams,
  EventLogXlsxColumn,
  EventLogXlsxColumnOption,
} from '../utils-models/event-log-list.model';

@Service()
export class EventLogMapperService {
  toXlsxColumnOptions(entries: readonly EventLogEntry[]): EventLogXlsxColumnOption[] {
    const contextTypes = new Set(entries.flatMap((entry) => entry.context.map((reference) => reference.type)));
    const attributeKeys = new Set(entries.flatMap((entry) => Object.keys(entry.attributes)));

    return [
      { key: 'occurredAt', label: 'EVENT_LOG.LIST_LABELS.DATE' },
      { key: 'category', label: 'EVENT_LOG.FILTERS.CATEGORY.LABEL' },
      { key: 'action', label: 'EVENT_LOG.LIST_LABELS.ACTION' },
      { key: 'operation', label: 'EVENT_LOG.EXPORT.OPERATION' },
      { key: 'bulk', label: 'EVENT_LOG.FILTERS.BULK' },
      { key: 'actor', label: 'EVENT_LOG.LIST_LABELS.USER' },
      { key: 'entityLabel', label: 'EVENT_LOG.LIST.ENTITY' },
      { key: 'entityType', label: 'EVENT_LOG.EXPORT.ENTITY_TYPE' },
      { key: 'trialNumber', label: 'TRIALS_LIST.FILTERS.TRIAL_NUMBER' },
      {
        key: 'context',
        label: 'EVENT_LOG.LIST.CONTEXT',
        columns: Array.from(contextTypes, (name): EventLogXlsxColumn => `context.${name}`),
      },
      { key: 'changes', label: 'EVENT_LOG.LIST.CHANGES' },
      { key: 'clientIp', label: 'EVENT_LOG.LIST.CLIENT_IP' },
      { key: 'correlationId', label: 'EVENT_LOG.LIST.CORRELATION_ID' },
      {
        key: 'attributes',
        label: 'EVENT_LOG.EXPORT.ATTRIBUTES',
        columns: Array.from(attributeKeys, (name): EventLogXlsxColumn => `attributes.${name}`),
      },
    ];
  }

  toHttpParams(query: EventLogListQueryParams): HttpParams {
    const scalarParams: ReadonlyArray<readonly [string, string | number | undefined]> = [
      ['fireTrialId', query.fireTrialId],
      ['occurredAtFrom', this.#toIsoDateTime(query.occurredAtFrom)],
      ['occurredAtTo', this.#toIsoDateTime(query.occurredAtTo)],
      ['actor', query.actor],
      ['field', query.field],
      ['value', query.value],
      ['page', query.page],
      ['pageSize', query.pageSize],
      ['sort', query.sort],
    ];
    const arrayParams: ReadonlyArray<readonly [string, readonly string[] | undefined]> = [
      ['category', query.category],
      ['action', query.action],
    ];

    let params = new HttpParams();

    for (const [key, value] of scalarParams) {
      if (value !== undefined && value !== '') params = params.append(key, String(value));
    }

    for (const [key, values] of arrayParams) {
      for (const value of values ?? []) params = params.append(key, value);
    }

    return params;
  }

  #toIsoDateTime(value: string | undefined): string | undefined {
    return value ? new Date(value).toISOString() : undefined;
  }
}
