/* eslint-disable testing-library/no-node-access */
/* eslint-disable @typescript-eslint/no-non-null-assertion */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { provideTestingEnvironment } from '@intaqalab/config';
import { ClientsDataService, TrialsDataService } from '@intaqalab/data-access';
import { UiDialogService } from '@intaqalab/ui';
import { createMockResource } from '@intaqalab/utils/testing/core';
import { provideTranslateService } from '@ngx-translate/core';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { DenominationsStore } from '../../../+state/denominations.store';
import { MunitionComponentStore } from '../../../+state/munition-component.store';
import { MunitionsDumpsStore } from '../../../+state/munition-dumps.store';
import type { DenominationModel } from '../../../models/denominations.model';
import { WarehouseMunitionCategory } from '../../../models/utils.model';
import { MunitionsStockService } from '../../../services/munitions-stock.service';
import { MunitionsShellComponent } from './munitions-shell.component';

// // Mock factories
//

function makeMunitionComponentStore() {
  return {
    items: signal<any[]>([]),
    totalElements: signal(0),
    isLoading: signal(false),
    error: signal(null),
    isInitialized: signal(false),
    search: vi.fn(),
    reload: vi.fn(),
    reset: vi.fn(),
  };
}

function makeMunitionsDumpsStore() {
  return {
    items: signal<any[]>([]),
    totalElements: signal(0),
    isLoading: signal(false),
    error: signal(null),
    isInitialized: signal(false),
    search: vi.fn(),
    reload: vi.fn(),
    reset: vi.fn(),
  };
}

function makeDenominationsStore() {
  return {
    items: signal<DenominationModel[]>([]),
    totalElements: signal(0),
    isLoading: signal(false),
    error: signal(null),
    hasError: signal(false),
    isInitialized: signal(false),
    search: vi.fn(),
    reload: vi.fn(),
    reset: vi.fn(),
    createItem: vi.fn(),
    updateItem: vi.fn(),
    deleteItem: vi.fn(),
    toogleEnabledItem: vi.fn(),
  };
}

function mockClientsDataService() {
  return { clients: signal([]) };
}

function mockTrialsDataService() {
  return {
    source: createMockResource(undefined),
    search: vi.fn(),
  };
}

function mockMunitionsStockService() {
  return {
    saveMunitionResource: createMockResource(undefined),
    saveMunitionComponentsResource: createMockResource(undefined),
    munition: signal(null),
    munitionComponents: signal(null),
    clear: vi.fn(),
  };
}

// // Setup
//

async function setup() {
  const user = userEvent.setup();
  const trialsDataService = mockTrialsDataService();
  const denominationsStore = makeDenominationsStore();
  const view = await render(MunitionsShellComponent, {
    providers: [
      provideTestingEnvironment(),
      { provide: MunitionComponentStore, useValue: makeMunitionComponentStore() },
      { provide: MunitionsDumpsStore, useValue: makeMunitionsDumpsStore() },
      { provide: DenominationsStore, useValue: denominationsStore },
      { provide: MunitionsStockService, useValue: mockMunitionsStockService() },
      { provide: ClientsDataService, useValue: mockClientsDataService() },
      { provide: TrialsDataService, useValue: trialsDataService },
      { provide: UiDialogService, useValue: { confirm: vi.fn(), input: vi.fn() } },
      { provide: Router, useValue: { navigateByUrl: vi.fn() } },
      provideTranslateService(),
    ],
  });

  view.fixture.detectChanges();
  return { user, fixture: view.fixture, trialsDataService, denominationsStore };
}

// // Tests
//

describe('MunitionsShellComponent', () => {
  it.each([WarehouseMunitionCategory.MUNITION_COMPONENT, WarehouseMunitionCategory.MUNITION])(
    'should show missing denomination error without disabling select for %s',
    async (category) => {
      const { fixture, denominationsStore } = await setup();
      const row = { munitionTypeId: 'vaso', denominationId: '', batch: '', quantity: null };
      fixture.componentInstance.formModel.update((model) => ({
        ...model,
        category,
        multipleComponentsData: category === WarehouseMunitionCategory.MUNITION_COMPONENT ? [row] : [],
        associatedComponents: category === WarehouseMunitionCategory.MUNITION ? [row] : [],
      }));
      fixture.detectChanges();
      await fixture.whenStable();

      const rows =
        category === WarehouseMunitionCategory.MUNITION_COMPONENT
          ? fixture.componentInstance.form.multipleComponentsData
          : fixture.componentInstance.form.associatedComponents;
      const rowForm = rows[0];
      if (!rowForm) throw new Error('Missing component form');
      const selectElements = screen.getAllByRole('combobox');
      const denominationSelect =
        selectElements[category === WarehouseMunitionCategory.MUNITION_COMPONENT ? 2 : selectElements.length - 1];
      if (!denominationSelect) throw new Error('Missing denomination select');
      expect(denominationSelect).toBeEnabled();
      expect(rowForm.denominationId().invalid()).toBe(true);
      expect(screen.getByRole('alert')).toHaveTextContent(
        'WHAREHOUSE_MANAGMENT.MUNITION_CREATE.NO_DENOMINATIONS_ERROR',
      );

      denominationsStore.items.set([
        {
          id: 'denom-1',
          name: 'Vaso 1',
          category: 'MUNITION_COMPONENT',
          munitionType: { id: 'vaso', name: 'Vaso' },
          neq: 2,
          unNumber: 'UN0001',
          weight: 3,
          active: true,
        },
      ]);
      fixture.detectChanges();
      await fixture.whenStable();

      expect(denominationSelect).toBeEnabled();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();

      rowForm.munitionTypeId().controlValue.set('other-type');
      fixture.detectChanges();
      await fixture.whenStable();

      expect(denominationSelect).toBeEnabled();
      expect(screen.getByRole('alert')).toBeInTheDocument();
    },
  );

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should search trials by selected client with descending trial number sort', async () => {
    const { fixture, trialsDataService } = await setup();

    fixture.componentInstance.onClientChange('client-1');

    expect(trialsDataService.search).toHaveBeenCalledExactlyOnceWith({
      clientId: 'client-1',
      status: ['PLANNED', 'UNDER_REVIEW', 'IN_PROGRESS', 'INTERRUPTED', 'STARTED'],
      sort: ['trialNumber;desc'],
    });
  });

  it('should show the identification form when MUNITION category is selected', async () => {
    const { user } = await setup();
    const categorySelect = screen.getByRole('combobox');
    await user.click(categorySelect);
    await user.click(screen.getByText('WHAREHOUSE_MANAGMENT.DENOMINATIONS.MODAL.OPTION_MUNITION'));
    expect(screen.getByTestId('identificationForm')).toBeInTheDocument();
  });

  it('should add a component form section when "add component" is clicked', async () => {
    const { user } = await setup();
    const categorySelect = screen.getByRole('combobox');
    await user.click(categorySelect);
    await user.click(screen.getByText('WHAREHOUSE_MANAGMENT.DENOMINATIONS.MODAL.OPTION_MUNITION'));

    expect(screen.queryAllByTestId('munitionComponent')).toHaveLength(0);

    const addBtn = screen.getByText('WHAREHOUSE_MANAGMENT.MUNITION_CREATE.ADD_COMPONENT').closest('button')!;
    await user.click(addBtn);

    expect(screen.queryAllByTestId('munitionComponent')).toHaveLength(1);
  });

  it('should clear batch inputs after reset', async () => {
    const { user, fixture } = await setup();
    const categorySelect = screen.getByRole('combobox');
    await user.click(categorySelect);
    await user.click(screen.getByText('WHAREHOUSE_MANAGMENT.DENOMINATIONS.MODAL.OPTION_MUNITION'));

    const inputs = screen.getAllByPlaceholderText(/WHAREHOUSE_MANAGMENT.MUNITION_CREATE.BATCH_LABEL/i);
    for (const input of inputs) {
      await user.type(input, 'abc');
    }

    const resetBtn = screen.getByText('WHAREHOUSE_MANAGMENT.MUNITION_CREATE.RESET').closest('button')!;
    await user.click(resetBtn);

    expect(screen.queryByTestId('identificationForm')).not.toBeInTheDocument();
    expect(fixture.componentInstance.formModel().batch).toBe('');
    expect(fixture.componentInstance.formModel().category).toBeNull();
  });

  it.each(['MUNITION', 'MUNITION_COMPONENT'] as const)(
    'should remove the selected %s component and preserve the remaining form values',
    async (category) => {
      const { fixture, user } = await setup();
      const component = fixture.componentInstance;
      const isMunition = category === 'MUNITION';
      const field = category === 'MUNITION' ? 'associatedComponents' : 'multipleComponentsData';
      const otherField = category === 'MUNITION' ? 'multipleComponentsData' : 'associatedComponents';
      component.formModel.update((current) => ({
        ...current,
        category,
        [field]: ['first', 'middle', 'last'].map((batch) => ({
          munitionTypeId: '',
          denominationId: '',
          batch,
          quantity: null,
        })),
      }));
      fixture.detectChanges();
      const otherComponents = structuredClone(component.formModel()[otherField]);
      expect(screen.getAllByRole('button', { name: 'COMMONS.DELETE' })).toHaveLength(isMunition ? 3 : 2);
      const removeButton = screen.getAllByRole('button', { name: 'COMMONS.DELETE' })[isMunition ? 1 : 0];
      if (!removeButton) throw new Error('Missing middle component remove button');

      await user.click(removeButton);

      expect(component.formModel()[field].map((item) => item.batch)).toEqual(['first', 'last']);
      expect(structuredClone(component.formModel()[otherField])).toEqual(otherComponents);
      expect(
        component.form[field]()
          .value()
          .map((item) => item.batch),
      ).toEqual(['first', 'last']);
      expect(screen.getAllByRole('button', { name: 'COMMONS.DELETE' })).toHaveLength(isMunition ? 2 : 1);
      expect(screen.getByDisplayValue('first')).toBeInTheDocument();
      expect(screen.getByDisplayValue('last')).toBeInTheDocument();
      expect(screen.queryByDisplayValue('middle')).not.toBeInTheDocument();

      const lastRemoveButton = screen.getAllByRole('button', { name: 'COMMONS.DELETE' }).at(-1);
      if (!lastRemoveButton) throw new Error('Missing last component remove button');
      await user.click(lastRemoveButton);

      expect(component.formModel()[field].map((item) => item.batch)).toEqual(['first']);
      expect(
        component.form[field]()
          .value()
          .map((item) => item.batch),
      ).toEqual(['first']);

      if (isMunition) {
        await user.click(screen.getByRole('button', { name: 'COMMONS.DELETE' }));
      }

      const expectedBatches = isMunition ? [] : ['first'];
      expect(component.formModel()[field].map((item) => item.batch)).toEqual(expectedBatches);
      expect(
        component.form[field]()
          .value()
          .map((item) => item.batch),
      ).toEqual(expectedBatches);
      expect(Boolean(screen.queryByDisplayValue('first'))).toBe(!isMunition);

      expect(screen.queryByRole('button', { name: 'COMMONS.DELETE' })).not.toBeInTheDocument();
    },
  );
});
