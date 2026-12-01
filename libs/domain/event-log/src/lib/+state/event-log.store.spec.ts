import { TestBed } from '@angular/core/testing';
import { createMockResource } from '@intaqalab/utils/testing/core';

import { EventLogService } from '../services/event-log.service';
import {
  EventLogAction,
  EventLogCategory,
  type EventLogEntry,
  type EventLogEntryListResponse,
  type EventLogListQueryParams,
} from '../utils-models/event-log-list.model';
import { EventLogStore } from './event-log.store';

const eventLogEntry: EventLogEntry = {
  id: 'entry-1',
  occurredAt: '2026-11-17T10:42:00Z',
  category: EventLogCategory.EXECUTION,
  action: EventLogAction.UPDATE,
  operation: null,
  bulk: false,
  actor: {
    type: 'USER',
    id: 'user-1',
    username: 'jperez',
    displayName: 'J. Pérez',
  },
  clientIp: '10.1.2.3',
  correlationId: 'correlation-1',
  fireTrials: [{ id: 'trial-1', trialNumber: '0001/25' }],
  entity: { type: 'SHOT_MEASUREMENT', id: 'entity-1', label: 'Tiempo de vuelo' },
  context: [{ type: 'SERIES', id: 'series-1', label: 'Funcionamiento' }],
  changes: [{ field: 'value', oldValue: '23.1', newValue: '23.4', oldDisplay: null, newDisplay: null }],
  attributes: {},
};

function createMockEventLogService() {
  return {
    paginatedResponse: createMockResource<EventLogEntryListResponse>({
      page: 1,
      pageSize: 25,
      totalElements: 1,
      items: [eventLogEntry],
    }),
    load: vi.fn(),
  };
}

describe('EventLogStore', () => {
  let mockService: ReturnType<typeof createMockEventLogService>;
  let store: InstanceType<typeof EventLogStore>;

  beforeEach(() => {
    mockService = createMockEventLogService();

    TestBed.configureTestingModule({
      providers: [EventLogStore, { provide: EventLogService, useValue: mockService }],
    });

    store = TestBed.inject(EventLogStore);
  });

  it('should expose entries and total count from paginated response', () => {
    expect(store.items()).toEqual([eventLogEntry]);
    expect(store.totalElements()).toBe(1);
  });

  it('should load query parameters and mark store initialized', () => {
    const query: EventLogListQueryParams = { page: 1, pageSize: 25, category: [EventLogCategory.EXECUTION] };

    store.search(query);

    expect(mockService.load).toHaveBeenCalledWith(query);
    expect(store.isInitialized()).toBe(true);
  });

  it('should reset initialized state', () => {
    store.search({ page: 1, pageSize: 25 });

    store.reset();

    expect(store.isInitialized()).toBe(false);
  });
});
