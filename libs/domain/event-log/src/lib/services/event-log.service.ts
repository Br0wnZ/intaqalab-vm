import { httpResource } from '@angular/common/http';
import { Service, inject, signal } from '@angular/core';
import { injectEventLogEndpoint } from '@intaqalab/config';
import { extendResource, withPreviousValueOnLoading } from '@ngrx/signals/resource';

import type {
  EventLogEntryListResponse,
  EventLogListQueryParams,
  EventLogXlsxColumn,
  EventLogXlsxQueryParams,
} from '../utils-models/event-log-list.model';
import { EventLogMapperService } from './event-log-mapper.service';

@Service()
export class EventLogService {
  readonly #mapper = inject(EventLogMapperService);
  readonly #endpoint = `${injectEventLogEndpoint()}/event-log`;
  readonly #query = signal<EventLogListQueryParams | null>(null);
  readonly #xlsxExportQuery = signal<EventLogXlsxQueryParams | null>(null);

  readonly paginatedResponse = extendResource(
    httpResource<EventLogEntryListResponse>(() => {
      const query = this.#query();

      if (!query) return undefined;

      return {
        url: this.#endpoint,
        params: this.#mapper.toHttpParams(query),
        method: 'GET',
      };
    }),
    withPreviousValueOnLoading(),
  );

  readonly xlsxExport = httpResource.blob(() => {
    const query = this.#xlsxExportQuery();

    if (!query) return undefined;

    return {
      url: `${this.#endpoint}/xlsx`,
      params: this.#mapper.toHttpParams(query).delete('page').delete('pageSize').appendAll({ columns: query.columns }),
      method: 'GET',
    };
  });

  load(query: EventLogListQueryParams): void {
    this.#query.set(query);
  }

  exportXlsx(columns: readonly EventLogXlsxColumn[]): void {
    this.#xlsxExportQuery.set({ ...this.#query(), columns: [...columns] });
  }

  resetXlsxExport(): void {
    this.#xlsxExportQuery.set(null);
  }
}
