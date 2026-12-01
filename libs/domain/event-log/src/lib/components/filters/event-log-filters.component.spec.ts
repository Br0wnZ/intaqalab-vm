import { manualChangeDetection } from '@angular/cdk/testing';
import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import type { ComponentFixture } from '@angular/core/testing';
import { MatAutocompleteHarness } from '@angular/material/autocomplete/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { provideTestingEnvironment } from '@intaqalab/config';
import { provideTranslateService } from '@ngx-translate/core';
import { screen, waitFor } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { EventLogAction, EventLogCategory } from '../../utils-models/event-log-list.model';
import { EventLogFiltersComponent } from './event-log-filters.component';

describe('EventLogFiltersComponent', () => {
  let component: EventLogFiltersComponent;
  let fixture: ComponentFixture<EventLogFiltersComponent>;
  let httpTesting: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EventLogFiltersComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTestingEnvironment(),
        provideTranslateService(),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(EventLogFiltersComponent);
    component = fixture.componentInstance;
    httpTesting = TestBed.inject(HttpTestingController);
    await fixture.whenStable();
  });

  afterEach(() => {
    httpTesting.verify();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should debounce trial-number lookup and submit the selected ID instead of the visible number', async () => {
    vi.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const emit = vi.spyOn(component.filtersData, 'emit');
    const autocomplete = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatAutocompleteHarness);
    httpTesting.expectNone((request) => request.url.endsWith('/fire-trials'));

    await manualChangeDetection(() => autocomplete.enterText('0001/26'));
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(299);
    TestBed.tick();
    httpTesting.expectNone((request) => request.url.endsWith('/fire-trials'));
    expect(screen.queryByRole('option', { name: 'EVENT_LOG.FILTERS.TRIAL.NO_RESULTS' })).not.toBeInTheDocument();
    await vi.advanceTimersByTimeAsync(1);
    TestBed.tick();

    const request = httpTesting.expectOne((req) => req.url.endsWith('/fire-trials'));
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('trialNumber')).toBe('0001/26');
    expect(screen.getByText('EVENT_LOG.FILTERS.TRIAL.LOADING')).toBeInTheDocument();
    request.flush({ items: [{ id: 'trial-uuid', trialNumber: '0001/26' }], totalElements: 1 });
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(1);
    TestBed.tick();

    await user.click(screen.getByRole('option', { name: '0001/26' }));
    TestBed.tick();
    expect(component.formModel().fireTrialId).toBe('trial-uuid');
    expect(screen.getByRole('combobox', { name: 'TRIALS_LIST.FILTERS.TRIAL_NUMBER' })).toHaveValue('0001/26');
    await user.click(screen.getByRole('button', { name: 'COMMONS.SEARCH' }));

    expect(emit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ fireTrialId: 'trial-uuid' }));
    expect(emit.mock.calls[0]?.[0]).not.toHaveProperty('trialNumber');

    await user.click(screen.getByRole('button', { name: 'WHAREHOUSE_MANAGMENT.STOCK_LIST.CLEAN_FILTERS_BUTTON' }));
    await manualChangeDetection(() => autocomplete.enterText('0001/26'));
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(300);
    TestBed.tick();
    const repeated = httpTesting.expectOne((req) => req.url.endsWith('/fire-trials'));
    expect(repeated.request.params.get('trialNumber')).toBe('0001/26');
    repeated.flush({ items: [], totalElements: 0 });
    await vi.advanceTimersByTimeAsync(1);
    TestBed.tick();
  });

  it('should clear the previous trial ID when editing and require a new selection', async () => {
    vi.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const autocomplete = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatAutocompleteHarness);
    component.formModel.update((model) => ({ ...model, fireTrialId: 'previous-id', trialNumber: '0001/26' }));
    TestBed.tick();

    await manualChangeDetection(() => autocomplete.clear());
    await manualChangeDetection(() => autocomplete.enterText('0002/26'));
    TestBed.tick();
    expect(component.formModel().fireTrialId).toBe('');
    expect(screen.getByRole('button', { name: 'COMMONS.SEARCH' })).toBeDisabled();
    await vi.advanceTimersByTimeAsync(300);
    TestBed.tick();
    const request = httpTesting.expectOne((req) => req.url.endsWith('/fire-trials'));
    expect(request.request.params.get('trialNumber')).toBe('0002/26');
    request.flush({ items: [], totalElements: 0 });
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(1);
    TestBed.tick();

    expect(screen.getByRole('option', { name: 'EVENT_LOG.FILTERS.TRIAL.NO_RESULTS' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    expect(screen.getByRole('button', { name: 'COMMONS.SEARCH' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'WHAREHOUSE_MANAGMENT.STOCK_LIST.CLEAN_FILTERS_BUTTON' }));
    TestBed.tick();
    expect(component.formModel().fireTrialId).toBe('');
    expect(screen.getByRole('combobox', { name: 'TRIALS_LIST.FILTERS.TRIAL_NUMBER' })).toHaveValue('');
  });

  it('should show lookup errors and cancel a pending lookup when filters are cleared', async () => {
    vi.useFakeTimers();
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const autocomplete = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatAutocompleteHarness);
    await manualChangeDetection(() => autocomplete.enterText('0001'));
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(300);
    TestBed.tick();
    httpTesting
      .expectOne((req) => req.url.endsWith('/fire-trials'))
      .flush('Unavailable', {
        status: 503,
        statusText: 'Service Unavailable',
      });
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(1);
    TestBed.tick();
    expect(screen.getByRole('alert')).toHaveTextContent('EVENT_LOG.FILTERS.TRIAL.LOAD_FAILED_TITLE');

    await manualChangeDetection(() => autocomplete.clear());
    await manualChangeDetection(() => autocomplete.enterText('0002'));
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(300);
    TestBed.tick();
    const pending = httpTesting.expectOne((req) => req.url.endsWith('/fire-trials'));
    await user.click(screen.getByRole('button', { name: 'WHAREHOUSE_MANAGMENT.STOCK_LIST.CLEAN_FILTERS_BUTTON' }));
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(1);
    TestBed.tick();

    expect(pending.cancelled).toBe(true);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(component.formModel()).toMatchObject({ fireTrialId: '', trialNumber: '' });
    await vi.advanceTimersByTimeAsync(300);
    TestBed.tick();
    httpTesting.expectNone((req) => req.url.endsWith('/fire-trials'));
  });

  it('should store selected categories in the form model', async () => {
    const user = userEvent.setup();
    const select = await TestbedHarnessEnvironment.loader(fixture).getHarness(MatSelectHarness);

    await select.open();
    fixture.detectChanges();

    expect(screen.getAllByRole('option')).toHaveLength(Object.values(EventLogCategory).length);

    await user.click(screen.getByRole('option', { name: `EVENT_LOG.CATEGORIES.${EventLogCategory.PLANNING}` }));

    expect(component.formModel().category).toEqual([EventLogCategory.PLANNING]);
  });

  it('should store selected actions in the form model', async () => {
    const user = userEvent.setup();

    await user.click(screen.getByRole('combobox', { name: 'EVENT_LOG.FILTERS.ACTION.LABEL' }));
    fixture.detectChanges();

    expect(screen.getAllByRole('option')).toHaveLength(Object.values(EventLogAction).length);

    await user.click(screen.getByRole('option', { name: `EVENT_LOG.ACTIONS.${EventLogAction.DELETE}` }));

    expect(component.formModel().action).toEqual([EventLogAction.DELETE]);
  });

  it('should store occurred-at range from datetime-local inputs', async () => {
    const user = userEvent.setup();
    const from = screen.getByLabelText('EVENT_LOG.FILTERS.OCCURRED_AT_FROM.LABEL');
    const to = screen.getByLabelText('EVENT_LOG.FILTERS.OCCURRED_AT_TO.LABEL');

    expect(from).toHaveAttribute('type', 'datetime-local');
    expect(to).toHaveAttribute('type', 'datetime-local');

    await user.type(from, '2026-11-01T08:30');
    await user.type(to, '2026-11-27T18:45');

    expect(component.formModel()).toMatchObject({
      occurredAtFrom: '2026-11-01T08:30',
      occurredAtTo: '2026-11-27T18:45',
    });
    expect(from).toHaveAttribute('max', '2026-11-27T18:45');
    expect(to).toHaveAttribute('min', '2026-11-01T08:30');
    expect(to).toHaveAttribute('max', '9999-12-31T23:59');
  });

  it.each([
    ['occurredAtFrom', 'EVENT_LOG.FILTERS.OCCURRED_AT_FROM.LABEL'],
    ['occurredAtTo', 'EVENT_LOG.FILTERS.OCCURRED_AT_TO.LABEL'],
  ] as const)('should enable searching when only %s is edited', async (field, label) => {
    const user = userEvent.setup();
    const emit = vi.spyOn(component.filtersData, 'emit');
    const searchButton = screen.getByRole('button', { name: 'COMMONS.SEARCH' });

    expect(searchButton).toBeDisabled();

    await user.type(screen.getByLabelText(label), '2026-11-18T13:54');

    expect(searchButton).toBeEnabled();
    await user.click(searchButton);

    expect(emit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ [field]: '2026-11-18T13:54' }));
  });

  it('should limit occurred-at years to four digits', () => {
    expect(screen.getByLabelText('EVENT_LOG.FILTERS.OCCURRED_AT_FROM.LABEL')).toHaveAttribute(
      'max',
      '9999-12-31T23:59',
    );
    expect(screen.getByLabelText('EVENT_LOG.FILTERS.OCCURRED_AT_TO.LABEL')).toHaveAttribute('max', '9999-12-31T23:59');
  });

  it('should store actor, field and value text searches in the form model', async () => {
    const user = userEvent.setup();

    await user.type(screen.getByRole('searchbox', { name: 'EVENT_LOG.FILTERS.ACTOR.LABEL' }), 'jperez');
    await user.type(screen.getByRole('searchbox', { name: 'EVENT_LOG.FILTERS.FIELD.LABEL' }), 'value');
    await user.type(screen.getByRole('searchbox', { name: 'EVENT_LOG.FILTERS.VALUE.LABEL' }), '23.4');

    await waitFor(() =>
      expect(component.formModel()).toMatchObject({ actor: 'jperez', field: 'value', value: '23.4' }),
    );
  });

  it('should not offer a bulk filter', () => {
    expect(screen.queryByRole('checkbox', { name: 'EVENT_LOG.FILTERS.BULK' })).not.toBeInTheDocument();
  });

  it('should emit submitted criteria and empty criteria when clearing filters', async () => {
    const user = userEvent.setup();
    const emit = vi.spyOn(component.filtersData, 'emit');

    await user.type(screen.getByRole('searchbox', { name: 'EVENT_LOG.FILTERS.ACTOR.LABEL' }), 'marta.demo');
    await waitFor(() => expect(component.formModel().actor).toBe('marta.demo'));
    await user.click(screen.getByRole('button', { name: 'COMMONS.SEARCH' }));

    expect(emit).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ actor: 'marta.demo' }));
    expect(emit.mock.calls[0]?.[0]).not.toHaveProperty('bulk');

    await user.click(screen.getByRole('button', { name: 'WHAREHOUSE_MANAGMENT.STOCK_LIST.CLEAN_FILTERS_BUTTON' }));

    expect(emit).toHaveBeenLastCalledWith({});
    expect(emit).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('searchbox', { name: 'EVENT_LOG.FILTERS.ACTOR.LABEL' })).toHaveValue('');
  });
});
