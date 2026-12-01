import { computed, inject } from '@angular/core';
import { patchState, signalStore, withComputed, withHooks, withMethods, withState } from '@ngrx/signals';

import { EventLogService } from '../services/event-log.service';
import type {
  EventLogEntry,
  EventLogListQueryParams,
  EventLogXlsxColumn,
  EventLogXlsxFile,
} from '../utils-models/event-log-list.model';

const DEFAULT_XLSX_FILE_NAME = 'event-log.xlsx';

function getFileName(contentDisposition: string | null): string {
  const encodedFileName = contentDisposition?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
  if (encodedFileName) {
    try {
      return decodeURIComponent(encodedFileName);
    } catch {
      return DEFAULT_XLSX_FILE_NAME;
    }
  }

  return contentDisposition?.match(/filename="?([^";]+)"?/i)?.[1]?.trim() ?? DEFAULT_XLSX_FILE_NAME;
}

interface EventLogStoreState {
  isInitialized: boolean;
}

const initialState: EventLogStoreState = {
  isInitialized: false,
};

export const EventLogStore = signalStore(
  withState(initialState),

  withComputed((store, service = inject(EventLogService)) => {
    const response = computed(() =>
      service.paginatedResponse.status() === 'error' ? undefined : service.paginatedResponse.value(),
    );

    return {
      items: computed<EventLogEntry[]>(() => response()?.items ?? []),

      totalElements: computed(() => response()?.totalElements ?? 0),

      isLoading: computed(() => service.paginatedResponse.isLoading()),

      error: computed(() => service.paginatedResponse.error()),

      hasError: computed(() => service.paginatedResponse.error() !== null),

      isExportingXlsx: computed(() => service.xlsxExport.isLoading()),

      xlsxFile: computed<EventLogXlsxFile | null>(() => {
        if (!service.xlsxExport.hasValue()) return null;

        return {
          blob: service.xlsxExport.value(),
          fileName: getFileName(service.xlsxExport.headers()?.get('Content-Disposition') ?? null),
        };
      }),
    };
  }),

  withMethods((store, service = inject(EventLogService)) => ({
    search(query: EventLogListQueryParams): void {
      service.load(query);

      if (!store.isInitialized()) {
        patchState(store, { isInitialized: true });
      }
    },

    reload(): void {
      service.paginatedResponse.reload();
    },

    exportXlsx(columns: readonly EventLogXlsxColumn[]): void {
      service.exportXlsx(columns);
    },

    resetXlsxExport(): void {
      service.resetXlsxExport();
    },

    reset(): void {
      patchState(store, initialState);
    },
  })),

  withHooks({
    onDestroy(store) {
      store.reset();
    },
  }),
);

export type EventLogStoreType = InstanceType<typeof EventLogStore>;
