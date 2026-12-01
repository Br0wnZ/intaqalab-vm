import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideTestingEnvironment } from '@intaqalab/config';

import { EventLogCategory } from '../utils-models/event-log-list.model';
import { EventLogService } from './event-log.service';

describe('EventLogService', () => {
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTestingEnvironment()],
    });

    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('should send sort as a single field-direction parameter', () => {
    const service = TestBed.inject(EventLogService);
    service.load({ page: 1, pageSize: 10, sort: 'occurredAt; desc' });

    service.paginatedResponse.value();
    TestBed.flushEffects();

    const request = httpTesting.expectOne((req) => req.url.includes('/event-log'));

    expect(request.request.params.getAll('sort')).toEqual(['occurredAt; desc']);
    request.flush({ items: [], totalElements: 0 });
  });

  it('should omit empty filters and preserve populated values', () => {
    const service = TestBed.inject(EventLogService);
    service.load({
      actor: '',
      field: '',
      category: [],
      action: [],
      value: '10.125',
      occurredAtFrom: '',
      occurredAtTo: undefined,
    });
    TestBed.tick();
    const request = httpTesting.expectOne((req) => req.url.endsWith('/event-log'));

    expect(request.request.params.keys()).toEqual(['value']);
    expect(request.request.params.get('value')).toBe('10.125');
    expect(request.request.params.has('bulk')).toBe(false);
    request.flush({ items: [], totalElements: 0 });
  });

  it('should serialize local datetime limits as UTC instants', () => {
    const service = TestBed.inject(EventLogService);
    service.load({ occurredAtFrom: '2026-11-18T13:54', occurredAtTo: '2026-11-18T15:20' });
    TestBed.tick();

    const request = httpTesting.expectOne((req) => req.url.endsWith('/event-log'));
    expect(request.request.params.get('occurredAtFrom')).toBe(new Date(2026, 10, 18, 13, 54).toISOString());
    expect(request.request.params.get('occurredAtTo')).toBe(new Date(2026, 10, 18, 15, 20).toISOString());
    request.flush({ items: [], totalElements: 0 });
  });

  it('should preserve instants supplied with an explicit UTC offset or UTC timezone', () => {
    const service = TestBed.inject(EventLogService);
    service.load({
      occurredAtFrom: '2026-11-18T13:54:12.345+02:00',
      occurredAtTo: '2026-11-18T15:20:30.123Z',
    });
    TestBed.tick();

    const request = httpTesting.expectOne((req) => req.url.endsWith('/event-log'));
    expect(request.request.params.get('occurredAtFrom')).toBe('2026-11-18T11:54:12.345Z');
    expect(request.request.params.get('occurredAtTo')).toBe('2026-11-18T15:20:30.123Z');
    request.flush({ items: [], totalElements: 0 });
  });

  it('should request xlsx export with current filters and without pagination', () => {
    const service = TestBed.inject(EventLogService);
    service.load({
      page: 2,
      pageSize: 10,
      actor: 'jperez',
      category: [EventLogCategory.EXECUTION],
      occurredAtFrom: '2026-11-18T13:54',
      occurredAtTo: '2026-11-18T15:20',
      sort: 'occurredAt;desc',
    });

    service.exportXlsx(['occurredAt', 'context.SHOT', 'attributes.instrument']);
    service.xlsxExport.value();
    TestBed.flushEffects();

    httpTesting.expectOne((req) => req.url.endsWith('/event-log')).flush({ items: [], totalElements: 0 });
    const request = httpTesting.expectOne((req) => req.url.endsWith('/event-log/xlsx'));

    expect(request.request.method).toBe('GET');
    expect(request.request.responseType).toBe('blob');
    expect(request.request.params.get('actor')).toBe('jperez');
    expect(request.request.params.getAll('category')).toEqual([EventLogCategory.EXECUTION]);
    expect(request.request.params.get('occurredAtFrom')).toBe(new Date(2026, 10, 18, 13, 54).toISOString());
    expect(request.request.params.get('occurredAtTo')).toBe(new Date(2026, 10, 18, 15, 20).toISOString());
    expect(request.request.params.getAll('columns')).toEqual(['occurredAt', 'context.SHOT', 'attributes.instrument']);
    expect(request.request.params.get('sort')).toBe('occurredAt;desc');
    expect(request.request.params.has('page')).toBe(false);
    expect(request.request.params.has('pageSize')).toBe(false);
    request.flush(new Blob(['xlsx']));
  });
});
