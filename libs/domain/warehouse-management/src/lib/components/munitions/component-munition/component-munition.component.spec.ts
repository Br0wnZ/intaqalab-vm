import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Component, signal } from '@angular/core';
import { form } from '@angular/forms/signals';
import { MatSelectHarness } from '@angular/material/select/testing';
import { By } from '@angular/platform-browser';
import { provideTestingEnvironment } from '@intaqalab/config';
import { provideTranslateService } from '@ngx-translate/core';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';

import { DenominationsStore } from '../../../+state/denominations.store';
import { MunitionComponentStore } from '../../../+state/munition-component.store';
import { MunitionsDumpsStore } from '../../../+state/munition-dumps.store';
import type { DenominationModel } from '../../../models/denominations.model';
import type { MunitionComponentsModel } from '../../../models/munition-components.model';
import type { MunitionIdentificationForm } from '../../../models/munition-stock.model';
import { ComponentMunitionComponent } from './component-munition.component';

@Component({
  imports: [ComponentMunitionComponent],
  template: `
    <inta-component-munition [form]="componentForm" [hasQuantity]="hasQuantity" />
  `,
})
class TestWrapperComponent {
  formModel = signal<MunitionIdentificationForm>({
    munitionTypeId: '',
    denominationId: '',
    batch: '',
    quantity: null,
  });

  componentForm = form(this.formModel);
  hasQuantity = true;
}

function makeDenomination(overrides: Partial<DenominationModel> = {}): DenominationModel {
  return {
    id: 'denom-1',
    name: 'Vaso 1',
    category: 'MUNITION_COMPONENT',
    munitionType: { id: 'vaso', name: 'Vaso' },
    neq: 2,
    unNumber: 'UN0001',
    weight: 3,
    active: true,
    ...overrides,
  };
}

function makeDenominationsStore(items: DenominationModel[] = []) {
  return {
    items: signal<DenominationModel[]>(items),
    search: vi.fn(),
  };
}

function makeMunitionComponentStore(items: MunitionComponentsModel[] = []) {
  return {
    items: signal<MunitionComponentsModel[]>(items),
  };
}

function makeMunitionsDumpsStore() {
  return {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    items: signal<any[]>([]),
  };
}

async function setup(
  opts: {
    hasQuantity?: boolean;
    munitionComponentItems?: MunitionComponentsModel[];
    denominationsItems?: DenominationModel[];
  } = {},
) {
  const user = userEvent.setup();
  const denominationsStore = makeDenominationsStore(opts.denominationsItems ?? []);
  const munitionComponentStore = makeMunitionComponentStore(opts.munitionComponentItems ?? []);
  const munitionsDumpsStore = makeMunitionsDumpsStore();

  const view = await render(TestWrapperComponent, {
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideTestingEnvironment(),
      { provide: DenominationsStore, useValue: denominationsStore },
      { provide: MunitionComponentStore, useValue: munitionComponentStore },
      { provide: MunitionsDumpsStore, useValue: munitionsDumpsStore },
      provideTranslateService(),
    ],
  });

  const fixture = view.fixture;
  fixture.componentInstance.hasQuantity = opts.hasQuantity !== false;
  fixture.detectChanges();

  const componentDebug = fixture.debugElement.query(By.directive(ComponentMunitionComponent));
  const component = componentDebug.componentInstance as ComponentMunitionComponent;

  return {
    fixture,
    user,
    component,
    formModel: fixture.componentInstance.formModel,
    componentForm: fixture.componentInstance.componentForm,
    denominationsStore,
    munitionComponentStore,
  };
}

describe('ComponentMunitionComponent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Initialization', () => {
    it('should emit remove without changing the form when the remove button is clicked', async () => {
      const { component, user, formModel } = await setup();
      const remove = vi.fn();
      component.remove.subscribe(remove);
      const initialModel = structuredClone(formModel());

      await user.click(screen.getByRole('button', { name: 'COMMONS.DELETE' }));

      expect(remove).toHaveBeenCalledExactlyOnceWith(undefined);
      expect(formModel()).toEqual(initialModel);
    });

    it('should create the component', async () => {
      const { component } = await setup();
      expect(component).toBeTruthy();
    });

    it('should show the munitionType selector', async () => {
      await setup();
      expect(screen.getByText('WHAREHOUSE_MANAGMENT.MUNITION_CREATE.MUNITION_TYPE_LABEL')).toBeInTheDocument();
    });

    it('should show the denomination select', async () => {
      await setup();
      expect(screen.getByText('WHAREHOUSE_MANAGMENT.MUNITION_CREATE.DENOMINATION_LABEL')).toBeInTheDocument();
    });

    it('should show the batch input', async () => {
      await setup();
      expect(screen.getAllByPlaceholderText('WHAREHOUSE_MANAGMENT.MUNITION_CREATE.BATCH_LABEL').length).toBeGreaterThan(
        0,
      );
    });

    it('should show the quantity input when hasQuantity is true', async () => {
      await setup({ hasQuantity: true });
      expect(
        screen.getAllByPlaceholderText('WHAREHOUSE_MANAGMENT.MUNITION_CREATE.QUANTITY_LABEL').length,
      ).toBeGreaterThan(0);
    });

    it('should NOT show the quantity input when hasQuantity is false', async () => {
      await setup({ hasQuantity: false });
      expect(
        screen.queryByPlaceholderText('WHAREHOUSE_MANAGMENT.MUNITION_CREATE.QUANTITY_LABEL'),
      ).not.toBeInTheDocument();
    });
  });

  describe('munitionTypeChangeHandler', () => {
    it('should reset denominationId and trigger store search', async () => {
      const { component, componentForm, denominationsStore, fixture } = await setup();
      componentForm.denominationId().controlValue.set('Some Denom');
      componentForm.munitionTypeId().controlValue.set('vaso');
      fixture.detectChanges();

      component.munitionTypeChangeHandler();
      fixture.detectChanges();

      expect(componentForm.denominationId().value()).toBe('');
      expect(denominationsStore.search).toHaveBeenCalledWith({
        munitionTypeId: 'vaso',
        pageSize: 500,
        active: true,
      });
    });
  });

  describe('denomination select', () => {
    it('should show an empty-state error only after selecting a munition type without denominations', async () => {
      const { componentForm, fixture } = await setup();

      expect(screen.queryByRole('alert')).not.toBeInTheDocument();

      componentForm.munitionTypeId().controlValue.set('vaso');
      fixture.detectChanges();

      expect(screen.getByRole('alert')).toHaveTextContent(
        'WHAREHOUSE_MANAGMENT.MUNITION_CREATE.NO_DENOMINATIONS_ERROR',
      );
    });

    it('should clear the empty-state error when denominations become available', async () => {
      const { componentForm, denominationsStore, fixture } = await setup();
      componentForm.munitionTypeId().controlValue.set('vaso');
      fixture.detectChanges();

      expect(screen.getByRole('alert')).toBeInTheDocument();

      denominationsStore.items.set([makeDenomination()]);
      fixture.detectChanges();

      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('should filter options by name and store selected denomination id', async () => {
      const denominations = [
        makeDenomination({ name: 'Vaso 1' }),
        makeDenomination({
          id: 'denom-2',
          name: 'Proyectil 1',
        }),
      ];
      const { componentForm, fixture, user } = await setup({ denominationsItems: denominations });
      componentForm.munitionTypeId().controlValue.set('vaso');
      fixture.detectChanges();

      const loader = TestbedHarnessEnvironment.loader(fixture);
      const selects = await loader.getAllHarnesses(MatSelectHarness);
      const denominationSelect = selects[1];
      if (!denominationSelect) throw new Error('Missing denomination select');

      await denominationSelect.open();
      await user.type(screen.getByPlaceholderText('COMMONS.SEARCH'), 'Vas');
      fixture.detectChanges();

      expect(screen.getByText('Vaso 1')).toBeInTheDocument();
      expect(screen.queryByText('Proyectil 1')).not.toBeInTheDocument();

      await user.click(screen.getByText('Vaso 1'));

      expect(componentForm.denominationId().value()).toBe('denom-1');
    });
  });

  describe('munitionTypes', () => {
    it('should filter items by category MUNITION_COMPONENT', async () => {
      const componentItems: MunitionComponentsModel[] = [
        {
          id: 'COMP_A',
          label: 'Comp A',
          name: { es: 'Comp A', en: 'Comp A' },
          observations: '',
          category: 'MUNITION_COMPONENT',
          active: true,
        },
        {
          id: 'MUN_B',
          label: 'Mun B',
          name: { es: 'Mun B', en: 'Mun B' },
          observations: '',
          category: 'MUNITION',
          active: true,
        },
      ];
      const { component } = await setup({ munitionComponentItems: componentItems });

      expect(component.munitionTypes()).toHaveLength(1);
      expect(component.munitionTypes()[0].id).toBe('COMP_A');
    });
  });
});
