import { manualChangeDetection } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { MatCheckboxHarness } from '@angular/material/checkbox/testing';
import { MatDialogHarness } from '@angular/material/dialog/testing';
import { MatExpansionPanelHarness } from '@angular/material/expansion/testing';
import { MatPaginatorHarness } from '@angular/material/paginator/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { MatSortHeaderHarness } from '@angular/material/sort/testing';
import { provideTestingEnvironment } from '@intaqalab/config';
import { provideTranslateService } from '@ngx-translate/core';
import { screen, waitFor, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { EventLogService } from '../../services/event-log.service';
import type { EventLogEntry } from '../../utils-models/event-log-list.model';
import { EventLogListComponent } from './event-log-list.component';

const entry: EventLogEntry = {
  id: 'event-1',
  occurredAt: '2026-11-18T20:29:13.462Z',
  category: 'EXECUTION',
  action: 'UPDATE',
  operation: null,
  bulk: false,
  actor: { type: 'USER', id: 'demo-marta', username: 'marta.demo', displayName: 'Marta Demo' },
  clientIp: '10.20.0.12',
  correlationId: 'correlation-1',
  fireTrials: [],
  entity: { type: 'SHOT_MEASUREMENT', id: 'measurement-10', label: 'Cronometro 10' },
  context: [
    { type: 'SERIES', id: 'series-1', label: 'Funcionamiento DEMO' },
    { type: 'SHOT', id: 'shot-1', label: '1' },
  ],
  changes: [
    { field: 'value', oldValue: '10', newValue: '10.125', oldDisplay: null, newDisplay: null },
    {
      field: 'observation',
      oldValue: null,
      newValue: 'Medida revisada tras calibracion',
      oldDisplay: null,
      newDisplay: null,
    },
  ],
  attributes: { instrument: 'Cronometro', unit: 'ms', reason: 'Correccion de lectura' },
};

describe('EventLogListComponent', () => {
  let component: EventLogListComponent;
  let fixture: ComponentFixture<EventLogListComponent>;
  let httpTesting: HttpTestingController;

  async function loadEntries(items: EventLogEntry[], totalElements = items.length): Promise<void> {
    TestBed.inject(EventLogService).paginatedResponse.reload();
    TestBed.tick();
    httpTesting.expectOne((req) => req.url.endsWith('/event-log')).flush({ items, totalElements });
    TestBed.tick();
    await fixture.whenStable();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EventLogListComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTestingEnvironment(),
        provideTranslateService(),
      ],
    }).compileComponents();

    httpTesting = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(EventLogListComponent);
    component = fixture.componentInstance;
    TestBed.tick();
    httpTesting
      .match((req) => req.url.endsWith('/event-log'))
      .forEach((req) => req.flush({ items: [], totalElements: 0 }));
  });

  afterEach(() => {
    httpTesting.verify();
    vi.restoreAllMocks();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render event references, exact changes and expandable metadata', async () => {
    await loadEntries([entry]);

    const table = within(screen.getByRole('table'));
    expect(table.queryByText('Marta Demo')).not.toBeInTheDocument();
    expect(table.getByText('marta.demo')).toBeInTheDocument();
    expect(table.queryByText('demo-marta')).not.toBeInTheDocument();
    expect(table.queryByText('USER')).not.toBeInTheDocument();
    expect(table.getByText('Cronometro 10')).toBeInTheDocument();
    expect(table.getByText('Funcionamiento DEMO')).toBeInTheDocument();
    expect(table.getByText('10.125')).toBeInTheDocument();
    expect(table.getByText('Medida revisada tras calibracion')).toBeInTheDocument();
    expect(table.getByText('—')).toBeInTheDocument();
    expect(table.getByText('EVENT_LOG.CATEGORIES.EXECUTION')).toBeInTheDocument();
    expect(table.getByText('EVENT_LOG.ACTIONS.UPDATE')).toBeInTheDocument();

    const panel = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatExpansionPanelHarness);
    await panel.expand();

    expect(table.getByText('10.20.0.12')).toBeVisible();
    expect(table.getByText('correlation-1')).toBeVisible();
    expect(table.getByText('Correccion de lectura')).toBeVisible();
  });

  it('should prefer display values and preserve zero, false and structured raw values', async () => {
    await loadEntries([
      {
        ...entry,
        changes: [
          {
            field: 'label',
            oldValue: 'raw-old',
            newValue: 'raw-new',
            oldDisplay: 'Old label',
            newDisplay: 'New label',
          },
          { field: 'count', oldValue: 0, newValue: false, oldDisplay: null, newDisplay: null },
          { field: 'metadata', oldValue: { valid: true }, newValue: [1, 2], oldDisplay: null, newDisplay: null },
          {
            field: 'precision',
            oldValue: null,
            newValue: '10.1234567890123456789',
            oldDisplay: null,
            newDisplay: null,
          },
        ],
      },
    ]);

    const table = within(screen.getByRole('table'));
    expect(table.getByText('Old label')).toBeInTheDocument();
    expect(table.getByText('New label')).toBeInTheDocument();
    expect(table.queryByText('raw-old')).not.toBeInTheDocument();
    expect(table.queryByText('raw-new')).not.toBeInTheDocument();
    expect(table.getByText('0')).toBeInTheDocument();
    expect(table.getByText('false')).toBeInTheDocument();
    expect(table.getByText(/"valid": true/)).toBeInTheDocument();
    expect(table.getByText(/\[\s*1,\s*2\s*\]/)).toBeInTheDocument();
    expect(table.getByText('10.1234567890123456789')).toBeInTheDocument();
  });

  it('should render events without context or changes and show trial references and bulk operations', async () => {
    await loadEntries([
      {
        ...entry,
        bulk: true,
        operation: 'BULK_UPDATE',
        fireTrials: [{ id: 'trial-1', trialNumber: '2026-001' }],
        context: [],
        changes: [],
        attributes: {},
      },
    ]);

    const table = within(screen.getByRole('table'));
    expect(table.getByText('BULK_UPDATE')).toBeInTheDocument();
    expect(table.getByText('EVENT_LOG.FILTERS.BULK')).toBeInTheDocument();
    expect(table.getByText(/2026-001/)).toBeInTheDocument();
    expect(table.getByText('EVENT_LOG.LIST.NO_VALUE')).toBeInTheDocument();
  });

  it('should show an empty state when no events match', async () => {
    await fixture.whenStable();

    expect(screen.getByText('EVENT_LOG.LIST.EMPTY')).toBeInTheDocument();
  });

  it('should show loading and error states instead of an empty result', async () => {
    TestBed.inject(EventLogService).paginatedResponse.reload();
    TestBed.tick();

    expect(screen.getByRole('region', { name: 'EVENT_LOG.LIST.TITLE' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();

    httpTesting
      .expectOne((req) => req.url.endsWith('/event-log'))
      .flush('Unavailable', {
        status: 503,
        statusText: 'Service Unavailable',
      });
    await fixture.whenStable();

    expect(screen.getByRole('alert')).toHaveTextContent('EVENT_LOG.LIST.LOAD_FAILED_TITLE');
    expect(screen.queryByText('EVENT_LOG.LIST.EMPTY')).not.toBeInTheDocument();
  });

  it('should request server pages and reset to the first page when sorting', async () => {
    await loadEntries([entry], 21);
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const paginator = await loader.getHarness(MatPaginatorHarness);

    await manualChangeDetection(() => paginator.goToNextPage());
    TestBed.tick();
    const pageRequest = httpTesting.expectOne((req) => req.url.endsWith('/event-log'));
    expect(pageRequest.request.params.get('page')).toBe('2');
    expect(pageRequest.request.params.get('pageSize')).toBe('10');
    expect(screen.getByRole('table')).toHaveTextContent('Cronometro 10');
    pageRequest.flush({ items: [entry], totalElements: 21 });
    TestBed.tick();
    await fixture.whenStable();

    const headers = await loader.getAllHarnesses(MatSortHeaderHarness);
    const dateHeader = headers[0];
    if (!dateHeader) throw new Error('Date sort header not found');
    await manualChangeDetection(() => dateHeader.click());
    TestBed.tick();

    const sortRequest = httpTesting.expectOne((req) => req.url.endsWith('/event-log'));
    expect(sortRequest.request.params.get('page')).toBe('1');
    expect(sortRequest.request.params.get('sort')).toBe('occurredAt;asc');
    sortRequest.flush({ items: [entry], totalElements: 21 });
    TestBed.tick();
    await fixture.whenStable();

    const selects = await loader.getAllHarnesses(MatSelectHarness);
    const pageSizeSelect = selects.at(-1);
    if (!pageSizeSelect) throw new Error('Page size select not found');
    await pageSizeSelect.open();
    await manualChangeDetection(() => userEvent.setup().click(screen.getByRole('option', { name: '25' })));
    TestBed.tick();
    const sizeRequest = httpTesting.expectOne((req) => req.url.endsWith('/event-log'));
    expect(sizeRequest.request.params.get('pageSize')).toBe('25');
    expect(sizeRequest.request.params.get('sort')).toBe('occurredAt;asc');
    sizeRequest.flush({ items: [entry], totalElements: 21 });
    TestBed.tick();
    await fixture.whenStable();
  });

  it('should search from the first page, retain filters when paging and sorting, and clear them', async () => {
    await loadEntries([entry], 21);
    const user = userEvent.setup();
    const loader = TestbedHarnessEnvironment.loader(fixture);
    const paginator = await loader.getHarness(MatPaginatorHarness);
    await manualChangeDetection(() => paginator.goToNextPage());
    TestBed.tick();
    httpTesting.expectOne((req) => req.url.endsWith('/event-log')).flush({ items: [entry], totalElements: 21 });
    TestBed.tick();
    await fixture.whenStable();

    await user.type(screen.getByRole('searchbox', { name: 'EVENT_LOG.FILTERS.ACTOR.LABEL' }), 'marta.demo');
    const searchButton = screen.getByRole('button', { name: 'COMMONS.SEARCH' });
    await waitFor(() => expect(searchButton).toBeEnabled());
    await manualChangeDetection(() => user.click(searchButton));
    TestBed.tick();
    const searchRequest = httpTesting.expectOne((req) => req.url.endsWith('/event-log'));
    expect(searchRequest.request.params.get('page')).toBe('1');
    expect(searchRequest.request.params.get('actor')).toBe('marta.demo');
    expect(searchRequest.request.params.has('bulk')).toBe(false);
    expect(searchRequest.request.params.has('field')).toBe(false);
    searchRequest.flush({ items: [entry], totalElements: 21 });
    TestBed.tick();
    await fixture.whenStable();

    await manualChangeDetection(() => paginator.goToNextPage());
    TestBed.tick();
    const pageRequest = httpTesting.expectOne((req) => req.url.endsWith('/event-log'));
    expect(pageRequest.request.params.get('page')).toBe('2');
    expect(pageRequest.request.params.get('actor')).toBe('marta.demo');
    expect(pageRequest.request.params.has('bulk')).toBe(false);
    pageRequest.flush({ items: [entry], totalElements: 21 });
    TestBed.tick();
    await fixture.whenStable();

    const headers = await loader.getAllHarnesses(MatSortHeaderHarness);
    const dateHeader = headers[0];
    if (!dateHeader) throw new Error('Date sort header not found');
    await manualChangeDetection(() => dateHeader.click());
    TestBed.tick();
    const sortRequest = httpTesting.expectOne((req) => req.url.endsWith('/event-log'));
    expect(sortRequest.request.params.get('actor')).toBe('marta.demo');
    expect(sortRequest.request.params.get('sort')).toBe('occurredAt;asc');
    sortRequest.flush({ items: [entry], totalElements: 21 });
    TestBed.tick();
    await fixture.whenStable();

    await manualChangeDetection(() =>
      user.click(screen.getByRole('button', { name: 'WHAREHOUSE_MANAGMENT.STOCK_LIST.CLEAN_FILTERS_BUTTON' })),
    );
    TestBed.tick();
    const clearRequest = httpTesting.expectOne((req) => req.url.endsWith('/event-log'));
    expect(clearRequest.request.params.get('page')).toBe('1');
    expect(clearRequest.request.params.has('actor')).toBe(false);
    expect(clearRequest.request.params.has('bulk')).toBe(false);
    expect(clearRequest.request.params.get('sort')).toBe('occurredAt;asc');
    clearRequest.flush({ items: [], totalElements: 0 });
    TestBed.tick();
    await fixture.whenStable();
  });

  it('should export submitted filters and download xlsx with the Content-Disposition file name', async () => {
    const user = userEvent.setup();
    const blob = new Blob(['xlsx']);
    const createObjectURL = vi.fn(() => 'blob:event-log');
    window.URL.createObjectURL = createObjectURL;
    window.URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    await user.type(screen.getByRole('searchbox', { name: 'EVENT_LOG.FILTERS.ACTOR.LABEL' }), 'marta.demo');
    const searchButton = screen.getByRole('button', { name: 'COMMONS.SEARCH' });
    await waitFor(() => expect(searchButton).toBeEnabled());
    await manualChangeDetection(() => user.click(searchButton));
    TestBed.tick();
    httpTesting.expectOne((req) => req.url.endsWith('/event-log')).flush({ items: [entry], totalElements: 1 });
    TestBed.tick();
    await fixture.whenStable();

    await user.click(screen.getByRole('button', { name: 'EVENT_LOG.FILTERS.EXPORT_EXCEL_BUTTON' }));
    const dialog = within(screen.getByRole('dialog'));
    httpTesting.expectNone((req) => req.url.endsWith('/event-log/xlsx'));
    const checkboxes = await TestbedHarnessEnvironment.documentRootLoader(fixture).getAllHarnesses(MatCheckboxHarness);
    expect(checkboxes).toHaveLength(14);
    expect(await Promise.all(checkboxes.map((checkbox) => checkbox.isChecked()))).toEqual(Array(14).fill(true));

    await manualChangeDetection(() => user.click(dialog.getByRole('button', { name: 'COMMONS.ACCEPT' })));
    TestBed.tick();

    const exportRequest = httpTesting.expectOne((req) => req.url.endsWith('/event-log/xlsx'));
    expect(exportRequest.request.params.getAll('columns')).toEqual([
      'occurredAt',
      'category',
      'action',
      'operation',
      'bulk',
      'actor',
      'entityLabel',
      'entityType',
      'trialNumber',
      'context.SERIES',
      'context.SHOT',
      'changes',
      'clientIp',
      'correlationId',
      'attributes.instrument',
      'attributes.unit',
      'attributes.reason',
    ]);
    expect(exportRequest.request.params.get('actor')).toBe('marta.demo');
    expect(exportRequest.request.params.has('bulk')).toBe(false);
    expect(exportRequest.request.params.has('page')).toBe(false);
    expect(exportRequest.request.params.has('pageSize')).toBe(false);
    exportRequest.flush(blob, { headers: { 'Content-Disposition': 'attachment; filename="audit.xlsx"' } });
    await fixture.whenStable();

    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(click).toHaveBeenCalledTimes(1);
    expect(click.mock.contexts[0]).toHaveProperty('download', 'audit.xlsx');
  });

  it('should require a column and export only checked keys in display order without duplicates', async () => {
    const user = userEvent.setup();
    await loadEntries([entry, { ...entry, id: 'event-2' }]);
    window.URL.createObjectURL = vi.fn(() => 'blob:event-log');
    window.URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    await user.click(screen.getByRole('button', { name: 'EVENT_LOG.FILTERS.EXPORT_EXCEL_BUTTON' }));
    const dialog = within(screen.getByRole('dialog'));
    const checkboxes = await TestbedHarnessEnvironment.documentRootLoader(fixture).getAllHarnesses(MatCheckboxHarness);
    expect(checkboxes).toHaveLength(14);
    for (const checkbox of checkboxes) await checkbox.uncheck();

    expect(dialog.getByRole('button', { name: 'COMMONS.ACCEPT' })).toBeDisabled();
    expect(dialog.getByRole('alert')).toHaveTextContent('EVENT_LOG.EXPORT.SELECT_REQUIRED');
    httpTesting.expectNone((req) => req.url.endsWith('/event-log/xlsx'));

    const labelsToSelect = ['EVENT_LOG.EXPORT.ATTRIBUTES', 'EVENT_LOG.LIST.CONTEXT', 'EVENT_LOG.LIST_LABELS.USER'];
    for (const label of labelsToSelect) {
      const labels = await Promise.all(checkboxes.map((checkbox) => checkbox.getLabelText()));
      const checkbox = checkboxes[labels.indexOf(label)];
      if (!checkbox) throw new Error(`Checkbox not found: ${label}`);
      await checkbox.check();
    }

    await manualChangeDetection(() => user.click(dialog.getByRole('button', { name: 'COMMONS.ACCEPT' })));
    TestBed.tick();
    const request = httpTesting.expectOne((req) => req.url.endsWith('/event-log/xlsx'));
    expect(request.request.params.getAll('columns')).toEqual([
      'actor',
      'context.SERIES',
      'context.SHOT',
      'attributes.instrument',
      'attributes.unit',
      'attributes.reason',
    ]);
    request.flush(new Blob(['xlsx']));
    await fixture.whenStable();
  });

  it.each([
    ['EVENT_LOG.LIST.CONTEXT', 'context.', ['attributes.instrument', 'attributes.unit', 'attributes.reason']],
    ['EVENT_LOG.EXPORT.ATTRIBUTES', 'attributes.', ['context.SERIES', 'context.SHOT']],
  ] as const)('should exclude every grouped column when %s is unchecked', async (label, prefix, retainedColumns) => {
    const user = userEvent.setup();
    await loadEntries([entry]);
    window.URL.createObjectURL = vi.fn(() => 'blob:event-log');
    window.URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    await user.click(screen.getByRole('button', { name: 'EVENT_LOG.FILTERS.EXPORT_EXCEL_BUTTON' }));
    const checkboxes = await TestbedHarnessEnvironment.documentRootLoader(fixture).getAllHarnesses(MatCheckboxHarness);
    const labels = await Promise.all(checkboxes.map((checkbox) => checkbox.getLabelText()));
    expect(labels.filter((name) => name === label)).toHaveLength(1);
    const checkbox = checkboxes[labels.indexOf(label)];
    if (!checkbox) throw new Error(`Checkbox not found: ${label}`);
    await checkbox.uncheck();

    await manualChangeDetection(() =>
      user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'COMMONS.ACCEPT' })),
    );
    TestBed.tick();
    const request = httpTesting.expectOne((req) => req.url.endsWith('/event-log/xlsx'));
    const columns = request.request.params.getAll('columns') ?? [];
    expect(columns.some((column) => column.startsWith(prefix))).toBe(false);
    expect(columns).toEqual(expect.arrayContaining([...retainedColumns]));
    expect(columns).not.toContain('context');
    expect(columns).not.toContain('attributes');
    request.flush(new Blob(['xlsx']));
    await fixture.whenStable();
  });

  it.each(['cancel', 'escape'])('should not export when the dialog is dismissed with %s', async (dismissal) => {
    const user = userEvent.setup();
    await fixture.whenStable();
    await user.click(screen.getByRole('button', { name: 'EVENT_LOG.FILTERS.EXPORT_EXCEL_BUTTON' }));

    if (dismissal === 'cancel') {
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'COMMONS.CANCEL' }));
    } else {
      const dialog = await TestbedHarnessEnvironment.documentRootLoader(fixture).getHarness(MatDialogHarness);
      await dialog.close();
    }
    await fixture.whenStable();

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    httpTesting.expectNone((req) => req.url.endsWith('/event-log/xlsx'));
  });
});
