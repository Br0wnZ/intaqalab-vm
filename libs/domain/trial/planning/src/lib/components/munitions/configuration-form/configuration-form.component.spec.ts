import { TestbedHarnessEnvironment } from '@angular/cdk/testing/testbed';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { inputBinding, outputBinding, signal } from '@angular/core';
import type { ComponentFixture } from '@angular/core/testing';
import { MatSelectHarness } from '@angular/material/select/testing';
import { By } from '@angular/platform-browser';
import { provideTestingEnvironment } from '@intaqalab/config';
import { provideTranslateService } from '@ngx-translate/core';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MunitionsStore } from '../../../+state/munitions.store';
import { PlanningGeneralDataStore } from '../../../+state/planning-general-data.store';
import type { Configuration } from '../../../utils-models/munitions.model';
import { createEmptyComponentDetail, createEmptyConfiguration } from '../../../utils-models/munitions.model';
import { ConfigurationFormComponent } from './configuration-form.component';

const mockMunitionTypes = signal([
  { id: 'type-1', label: 'Tipo 1', name: { es: 'Tipo 1', en: 'Tipo 1' }, active: true },
]);

const mockDenominationsRaw = signal([
  {
    id: '1',
    name: 'Denominación 1',
    munitionType: { id: 'type-1', name: 'Tipo 1' },
    active: true,
    category: 'MUNITION' as const,
  },
  {
    id: '2',
    name: 'Denominación 2',
    munitionType: { id: 'type-1', name: 'Tipo 1' },
    active: true,
    category: 'MUNITION' as const,
  },
  {
    id: '3',
    name: 'Denominación 3',
    munitionType: { id: 'type-1', name: 'Tipo 1' },
    active: true,
    category: 'MUNITION' as const,
  },
]);

const mockComponentTypes = signal([
  {
    id: '1',
    label: 'Espoleta',
    name: { es: 'Espoleta', en: 'Fuze' },
    active: true,
    category: 'MUNITION_COMPONENT' as const,
  },
  {
    id: '2',
    label: 'Detonador',
    name: { es: 'Detonador', en: 'Detonator' },
    active: true,
    category: 'MUNITION_COMPONENT' as const,
  },
  {
    id: '3',
    label: 'Proyectil',
    name: { es: 'Proyectil', en: 'Projectile' },
    active: true,
    category: 'MUNITION_COMPONENT' as const,
  },
]);

const mockMunitionsStore = {
  denominationsRaw: mockDenominationsRaw,
  componentTypes: mockComponentTypes,
  munitionTypes: mockMunitionTypes,
  fuseWorkingModes: signal([]),
  isLoading: signal(false),
  seriesMunitions: signal(undefined),
  loadMunitions: vi.fn(),
  loadAllCatalogs: vi.fn(),
  updateMunitions: vi.fn(),
  isInitialized: signal(false),
};

const defaultProviders = [
  provideHttpClient(),
  provideHttpClientTesting(),
  provideTestingEnvironment(),
  PlanningGeneralDataStore,
  { provide: MunitionsStore, useValue: mockMunitionsStore },
];

describe('ConfigurationFormComponent', () => {
  let fixture: ComponentFixture<ConfigurationFormComponent>;

  const defaultConfig: Configuration = createEmptyConfiguration();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Initial rendering', () => {
    it('should render all main fields', async () => {
      await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        componentInputs: { config: defaultConfig, configIndex: 0 },
      });

      expect(screen.getByText('TRIAL_PLANNING.MUNITIONS.CONFIGURATION_FORM.DENOMINATION_LABEL')).toBeInTheDocument();
      expect(screen.getByText('TRIAL_PLANNING.MUNITIONS.CONFIGURATION_FORM.LOT_LABEL')).toBeInTheDocument();
      expect(
        screen.getByText('TRIAL_PLANNING.MUNITIONS.CONFIGURATION_FORM.ASSOCIATED_SHOTS_LABEL'),
      ).toBeInTheDocument();
      expect(screen.getByText('TRIAL_PLANNING.MUNITIONS.CONFIGURATION_FORM.MAX_FAILURES_LABEL')).toBeInTheDocument();
      expect(screen.getByText('TRIAL_PLANNING.MUNITIONS.CONFIGURATION_FORM.CLIENT_NUMBER_LABEL')).toBeInTheDocument();
      expect(screen.getByText('TRIAL_PLANNING.MUNITIONS.CONFIGURATION_FORM.OBSERVATIONS_LABEL')).toBeInTheDocument();
    });

    it('should render the conditioning checkbox', async () => {
      await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        componentInputs: { config: defaultConfig, configIndex: 0 },
      });

      const checkbox = within(screen.getByTestId('conditioning-checkbox')).getByRole('checkbox');
      expect(checkbox).toBeInTheDocument();
      expect(checkbox).not.toBeChecked();
    });

    it('should render the component selector', async () => {
      await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        componentInputs: { config: defaultConfig, configIndex: 0 },
      });

      expect(
        screen.getByText('TRIAL_PLANNING.MUNITIONS.CONFIGURATION_FORM.COMPONENT_SELECTOR_LABEL'),
      ).toBeInTheDocument();
    });
  });

  describe('Basic field interaction', () => {
    it('should emit changes when denomination is modified', async () => {
      const user = userEvent.setup();
      const configChangeSpy = vi.fn();

      const { fixture } = await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        bindings: [
          inputBinding('config', () => defaultConfig),
          inputBinding('configIndex', () => 0),
          outputBinding('configChange', configChangeSpy),
        ],
      });

      // Select a munition type first to enable the denomination field
      const munitionTypeSelect = screen.getByTestId('munition-type-select');
      await user.click(munitionTypeSelect);
      await fixture.whenStable();
      const typeOptions = screen.getAllByRole('option');
      const tipo1Option = typeOptions.find((opt) => opt.textContent?.includes('Tipo 1'));
      expect(tipo1Option).toBeDefined();
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      await user.click(tipo1Option!);
      await fixture.whenStable();

      const denominationSelect = fixture.debugElement.query(By.css('#denomination-0')).nativeElement as HTMLElement;
      expect(denominationSelect).toBeInTheDocument();

      await user.click(denominationSelect);

      await fixture.whenStable();

      const options = screen.getAllByRole('option');
      expect(options.length).toBeGreaterThan(0);

      const denominationOption = options.find((opt) => opt.textContent?.includes('Denominación 1'));
      expect(denominationOption).toBeDefined();
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      await user.click(denominationOption!);

      await waitFor(() => {
        expect(configChangeSpy).toHaveBeenCalled();
      });
    });

    it('should filter denominations with contains match', async () => {
      const user = userEvent.setup();

      const { fixture } = await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        componentInputs: { config: defaultConfig, configIndex: 0 },
      });

      // Select a munition type first to enable the denomination field
      const munitionTypeSelect = screen.getByTestId('munition-type-select');
      await user.click(munitionTypeSelect);
      await fixture.whenStable();
      const typeOptions = screen.getAllByRole('option');
      const tipo1Option = typeOptions.find((opt) => opt.textContent?.includes('Tipo 1'));
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      await user.click(tipo1Option!);
      await fixture.whenStable();

      const denominationSelect = fixture.debugElement.query(By.css('#denomination-0')).nativeElement as HTMLElement;
      await user.click(denominationSelect);

      const searchInput = await screen.findByTestId('denomination-search-input');
      await user.type(searchInput, 'nacion 2');

      const filteredOption = screen.getByRole('option', { name: 'Denominación 2' });
      expect(filteredOption).toBeInTheDocument();
    });

    it('should emit the current lot while typing without losing focus', async () => {
      const user = userEvent.setup();
      const configChangeSpy = vi.fn();

      await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        bindings: [
          inputBinding('config', () => defaultConfig),
          inputBinding('configIndex', () => 0),
          outputBinding('configChange', configChangeSpy),
        ],
      });

      const lotInput = screen.getByRole('textbox', {
        name: 'TRIAL_PLANNING.MUNITIONS.CONFIGURATION_FORM.LOT_LABEL',
      });
      await user.clear(lotInput);
      await user.type(lotInput, 'LOTE-001');

      expect(lotInput).toHaveFocus();
      expect(configChangeSpy).toHaveBeenLastCalledWith(expect.objectContaining({ batch: 'LOTE-001' }));

      await user.clear(lotInput);

      expect(lotInput).toHaveFocus();
      expect(configChangeSpy).toHaveBeenLastCalledWith(expect.objectContaining({ batch: '' }));
    });

    it('should emit the current max failures while typing without losing focus', async () => {
      const user = userEvent.setup();
      const configChangeSpy = vi.fn();

      await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        bindings: [
          inputBinding('config', () => defaultConfig),
          inputBinding('configIndex', () => 0),
          outputBinding('configChange', configChangeSpy),
        ],
      });

      const maxFailuresInput = screen.getByRole('spinbutton', {
        name: 'TRIAL_PLANNING.MUNITIONS.CONFIGURATION_FORM.MAX_FAILURES_LABEL',
      });
      await user.clear(maxFailuresInput);
      await user.type(maxFailuresInput, '5');

      expect(maxFailuresInput).toHaveFocus();
      expect(configChangeSpy).toHaveBeenLastCalledWith(expect.objectContaining({ maxAllowedErrors: 5 }));
    });

    it('should update the parent model while typing without losing focus', async () => {
      const user = userEvent.setup();
      const configuration = signal<Configuration>({ ...defaultConfig, batch: '' });

      await render(
        `<inta-configuration-form [(config)]="configuration" [configIndex]="0" />
         <output aria-label="Current lot">{{ configuration().batch }}</output>`,
        {
          imports: [ConfigurationFormComponent],
          providers: [...defaultProviders, provideTranslateService()],
          componentProperties: { configuration },
        },
      );

      const lotInput = screen.getByRole('textbox', {
        name: 'TRIAL_PLANNING.MUNITIONS.CONFIGURATION_FORM.LOT_LABEL',
      });
      await user.type(lotInput, '12244');

      expect(lotInput).toHaveFocus();
      expect(configuration().batch).toBe('12244');
      expect(screen.getByRole('status', { name: 'Current lot' })).toHaveTextContent('12244');

      await user.clear(lotInput);

      expect(lotInput).toHaveFocus();
      expect(configuration().batch).toBe('');
      expect(screen.getByRole('status', { name: 'Current lot' })).toHaveTextContent(/^$/);
    });

    it('should emit the current observations while typing without losing focus', async () => {
      const user = userEvent.setup();
      const configChangeSpy = vi.fn();

      await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        bindings: [
          inputBinding('config', () => defaultConfig),
          inputBinding('configIndex', () => 0),
          outputBinding('configChange', configChangeSpy),
        ],
      });

      const observationsInput = screen.getByRole('textbox', {
        name: 'TRIAL_PLANNING.MUNITIONS.CONFIGURATION_FORM.OBSERVATIONS_LABEL',
      });
      await user.type(observationsInput, 'Updated observations');

      expect(observationsInput).toHaveFocus();
      expect(configChangeSpy).toHaveBeenLastCalledWith(
        expect.objectContaining({ observations: 'Updated observations' }),
      );
    });
  });

  describe('Conditioning', () => {
    it('should display conditioning fields when activated', async () => {
      const user = userEvent.setup();

      await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        componentInputs: { config: defaultConfig, configIndex: 0 },
      });

      const checkbox = within(screen.getByTestId('conditioning-checkbox')).getByRole('checkbox');
      await user.click(checkbox);

      await waitFor(() => {
        const tempInput = screen.queryByLabelText(/TRIAL_PLANNING.MUNITIONS.CONDITIONING_FIELDS.temperature_label/i);
        expect(tempInput).toBeInTheDocument();
      });
    });

    it('should hide conditioning fields when deactivated', async () => {
      const user = userEvent.setup();

      await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        componentInputs: {
          config: { ...defaultConfig, reconditioning: { temperature: 25, tolerance: 2, timeMin: 4, timeMax: 8 } },
          configIndex: 0,
        },
      });

      const tempInput = screen.getByRole('spinbutton', {
        name: /TRIAL_PLANNING.MUNITIONS.CONDITIONING_FIELDS.temperature_label/i,
      });
      expect(tempInput).toBeInTheDocument();

      const checkbox = within(screen.getByTestId('conditioning-checkbox')).getByRole('checkbox');
      await user.click(checkbox);

      await waitFor(() => {
        expect(
          screen.queryByLabelText(/TRIAL_PLANNING.MUNITIONS.CONDITIONING_FIELDS.temperature_label/i),
        ).not.toBeInTheDocument();
      });
    });

    it('should emit changes when conditioning is activated', async () => {
      const user = userEvent.setup();
      const configChangeSpy = vi.fn();

      await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        bindings: [
          inputBinding('config', () => defaultConfig),
          inputBinding('configIndex', () => 0),
          outputBinding('configChange', configChangeSpy),
        ],
      });

      const checkbox = within(screen.getByTestId('conditioning-checkbox')).getByRole('checkbox');
      await user.click(checkbox);

      await waitFor(() => {
        expect(configChangeSpy).toHaveBeenCalled();
        const emittedData = configChangeSpy.mock.calls[0][0];
        expect(emittedData.reconditioning).toBeDefined();
      });
    });
  });

  describe('Component selector', () => {
    it('should allow selecting components', async () => {
      const user = userEvent.setup();
      const configChangeSpy = vi.fn();

      const { fixture } = await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        bindings: [
          inputBinding('config', () => defaultConfig),
          inputBinding('configIndex', () => 0),
          outputBinding('configChange', configChangeSpy),
        ],
      });

      const select = fixture.debugElement.query(By.css('#selectedComponents-0')).nativeElement as HTMLElement;
      expect(select).toBeInTheDocument();

      await user.click(select);

      await fixture.whenStable();

      const options = screen.getAllByRole('option');
      const espoletaOption = options.find((opt) => opt.textContent?.includes('Espoleta'));
      expect(espoletaOption).toBeDefined();
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      await user.click(espoletaOption!);

      await waitFor(() => {
        expect(configChangeSpy).toHaveBeenCalled();
      });
    });

    it('should filter component options as the user types', async () => {
      const user = userEvent.setup();
      const { fixture } = await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        componentInputs: { config: defaultConfig, configIndex: 0 },
      });
      const loader = TestbedHarnessEnvironment.loader(fixture);
      const selects = await loader.getAllHarnesses(MatSelectHarness);
      const componentSelect = selects[3];

      if (!componentSelect) throw new Error('Component selector harness was not found');
      await componentSelect.open();
      await user.type(screen.getByTestId('component-search-input'), 'deton');

      expect(screen.getByRole('option', { name: 'Detonador' })).toBeInTheDocument();
      expect(screen.queryByRole('option', { name: 'Espoleta' })).not.toBeInTheDocument();
      expect(screen.queryByRole('option', { name: 'Proyectil' })).not.toBeInTheDocument();
    });

    it('should display chips of selected components', async () => {
      const configWithComponents: Configuration = {
        ...defaultConfig,
        selectedComponents: ['espoleta', 'detonador'],
        components: [createEmptyComponentDetail('espoleta'), createEmptyComponentDetail('detonador')],
      };

      await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        componentInputs: { config: configWithComponents, configIndex: 0 },
      });

      await waitFor(() => {
        expect(screen.getAllByText(/espoleta/i).length).toBeGreaterThan(0);
        expect(screen.getAllByText(/detonador/i).length).toBeGreaterThan(0);
      });
    });

    it('should allow removing components with the X button', async () => {
      const configChangeSpy = vi.fn();

      const configWithComponents: Configuration = {
        ...defaultConfig,
        selectedComponents: ['espoleta'],
        components: [createEmptyComponentDetail('espoleta')],
      };

      const view = await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        bindings: [
          inputBinding('config', () => configWithComponents),
          inputBinding('configIndex', () => 0),
          outputBinding('configChange', configChangeSpy),
        ],
      });

      const component = view.fixture.componentInstance;

      component.removeComponent('espoleta');

      view.fixture.detectChanges();

      await waitFor(() => {
        expect(configChangeSpy).toHaveBeenCalled();
        const emittedData = configChangeSpy.mock.calls[0][0];
        expect(emittedData.selectedComponents).not.toContain('espoleta');
      });
    });

    it('should display tabs for selected components', async () => {
      const configWithComponents: Configuration = {
        ...defaultConfig,
        selectedComponents: ['espoleta', 'detonador'],
      };

      await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        componentInputs: { config: configWithComponents, configIndex: 0 },
      });

      await waitFor(() => {
        const tabs = screen.getAllByRole('tab');
        expect(tabs.length).toBeGreaterThanOrEqual(2);
      });
    });
  });

  describe('Validations', () => {
    it('should show the required munition type error after blur and clear it after selection', async () => {
      const user = userEvent.setup();
      const view = await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        componentInputs: { config: defaultConfig, configIndex: 0 },
      });
      const loader = TestbedHarnessEnvironment.loader(view.fixture);
      const [munitionType] = await loader.getAllHarnesses(MatSelectHarness);
      if (!munitionType) throw new Error('Munition type select not found');
      const errorKey = 'TRIAL_PLANNING.MUNITIONS.CONFIGURATION_FORM.VALIDATION.MUNITION_TYPE_REQUIRED';

      expect(screen.queryByText(errorKey)).not.toBeInTheDocument();
      await munitionType.focus();
      await munitionType.blur();

      expect(await screen.findByText(errorKey)).toBeVisible();
      expect(screen.getByTestId('munition-type-select')).toHaveAttribute('aria-invalid', 'true');

      await munitionType.open();
      await user.click(screen.getByRole('option', { name: 'Tipo 1' }));

      expect(screen.queryByText(errorKey)).not.toBeInTheDocument();
      expect(screen.getByTestId('denomination-select')).not.toHaveAttribute('aria-disabled', 'true');
    });

    it('should show the required denomination error after blur and clear it after selection', async () => {
      const user = userEvent.setup();
      const view = await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        componentInputs: {
          config: { ...defaultConfig, munitionTypeId: 'type-1' },
          configIndex: 0,
        },
      });
      const loader = TestbedHarnessEnvironment.loader(view.fixture);
      const [, denomination] = await loader.getAllHarnesses(MatSelectHarness);
      if (!denomination) throw new Error('Denomination select not found');
      const errorKey = 'TRIAL_PLANNING.MUNITIONS.VALIDATION.DENOMINATION_REQUIRED';

      expect(screen.queryByText(errorKey)).not.toBeInTheDocument();
      await denomination.focus();
      await denomination.blur();

      expect(await screen.findByText(errorKey)).toBeVisible();
      expect(screen.getByTestId('denomination-select')).toHaveAttribute('aria-invalid', 'true');

      await denomination.open();
      await user.click(screen.getByRole('option', { name: 'Denominación 1' }));

      expect(screen.queryByText(errorKey)).not.toBeInTheDocument();
    });

    it('should show the required shots error after deselecting all shots and clear it after selection', async () => {
      const user = userEvent.setup();
      const view = await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        componentInputs: {
          config: { ...defaultConfig, assignedShotIds: ['shot-1'] },
          configIndex: 0,
          shots: [{ id: 'shot-1', globalNumber: 1, observation: '' }],
        },
      });
      const loader = TestbedHarnessEnvironment.loader(view.fixture);
      const [, , shotsSelect] = await loader.getAllHarnesses(MatSelectHarness);
      if (!shotsSelect) throw new Error('Associated shots select not found');
      const errorKey = 'TRIAL_PLANNING.MUNITIONS.VALIDATION.ASSIGNED_SHOTS_REQUIRED';

      await shotsSelect.open();
      await user.click(
        screen.getByRole('checkbox', {
          name: 'TRIAL_PLANNING.MUNITIONS.CONFIGURATION_FORM.SELECT_ALL_SHOTS',
        }),
      );
      await shotsSelect.close();
      await shotsSelect.blur();

      expect(view.fixture.componentInstance.config().assignedShotIds).toEqual([]);
      expect(view.fixture.componentInstance.configForm.assignedShotIds().touched()).toBe(true);
      expect(view.fixture.componentInstance.configForm.assignedShotIds().invalid()).toBe(true);
      expect(await screen.findByText(errorKey)).toBeVisible();
      expect(screen.getByTestId('assigned-shots-select')).toHaveAttribute('aria-invalid', 'true');

      await shotsSelect.open();
      await user.click(screen.getByRole('option', { name: '1', exact: true }));
      await shotsSelect.close();

      expect(screen.queryByText(errorKey)).not.toBeInTheDocument();
      expect(view.fixture.componentInstance.config().assignedShotIds).toEqual(['shot-1']);
    });

    it('should not require munition type or denomination when components are valid', async () => {
      const view = await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        componentInputs: {
          config: { ...defaultConfig, selectedComponents: ['polvora'], batch: 'LOT-001', assignedShotIds: ['shot-1'] },
          configIndex: 0,
        },
      });
      const loader = TestbedHarnessEnvironment.loader(view.fixture);
      const [munitionType] = await loader.getAllHarnesses(MatSelectHarness);
      if (!munitionType) throw new Error('Munition type select not found');
      await munitionType.focus();
      await munitionType.blur();

      expect(
        screen.queryByText('TRIAL_PLANNING.MUNITIONS.CONFIGURATION_FORM.VALIDATION.MUNITION_TYPE_REQUIRED'),
      ).not.toBeInTheDocument();
      expect(view.fixture.componentInstance.configForm.denomination().valid()).toBe(true);
    });

    it('should require denomination', async () => {
      const view = await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        componentInputs: { config: defaultConfig, configIndex: 0 },
      });

      fixture = view.fixture;
      const component = fixture.componentInstance;

      fixture.detectChanges();

      await waitFor(() => {
        expect(component.configForm().valid()).toBe(false);
      });
    });

    it('should require lot', async () => {
      const view = await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        componentInputs: { config: { ...defaultConfig, denomination: 'option1' }, configIndex: 0 },
      });

      fixture = view.fixture;
      const component = fixture.componentInstance;

      fixture.detectChanges();

      await waitFor(() => {
        expect(component.configForm().valid()).toBe(false);
      });
    });

    it('should be valid when required fields are completed', async () => {
      const validConfig: Configuration = {
        ...defaultConfig,
        denomination: '1',
        batch: 'LOT-001',
        assignedShotIds: ['shot-1'],
      };

      const view = await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        componentInputs: { config: validConfig, configIndex: 0 },
      });

      fixture = view.fixture;
      const component = fixture.componentInstance;

      fixture.detectChanges();

      await waitFor(() => {
        expect(component.configForm().valid()).toBe(true);
      });
    });

    it('should validate that maxAllowedErrors is greater than or equal to 0', async () => {
      const user = userEvent.setup();

      const view = await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        componentInputs: { config: { ...defaultConfig, denomination: 'option1', batch: 'LOT-001' }, configIndex: 0 },
      });

      fixture = view.fixture;
      const component = fixture.componentInstance;

      const maxFailuresInput = screen.getByTestId('max-errors-input');
      await user.clear(maxFailuresInput);
      await user.type(maxFailuresInput, '-5');
      fireEvent.blur(maxFailuresInput);

      await waitFor(() => {
        expect(component.configForm().valid()).toBe(false);
      });
    });
  });

  describe('Shot assignment constraint', () => {
    it('should disable option in dropdown if shot is in excludeShotIds', async () => {
      const user = userEvent.setup();
      const shots = [
        { id: 'shot-1', globalNumber: 1, observation: '' },
        { id: 'shot-2', globalNumber: 2, observation: '' },
      ];

      const { fixture } = await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        componentInputs: {
          config: defaultConfig,
          configIndex: 0,
          shots,
          excludeShotIds: ['shot-2'],
        },
      });

      const select = screen.getByTestId('assigned-shots-select');
      await user.click(select);
      await fixture.whenStable();

      const options = screen.getAllByRole('option');
      const shot1Option = options.find((opt) => opt.textContent?.trim() === '1');
      const shot2Option = options.find((opt) => opt.textContent?.trim() === '2');

      expect(shot1Option).not.toHaveAttribute('aria-disabled', 'true');
      expect(shot2Option).toHaveAttribute('aria-disabled', 'true');
    });

    it('should only select eligible shots when Select All is clicked', async () => {
      const user = userEvent.setup();
      const configChangeSpy = vi.fn();
      const shots = [
        { id: 'shot-1', globalNumber: 1, observation: '' },
        { id: 'shot-2', globalNumber: 2, observation: '' },
      ];

      const { fixture } = await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        bindings: [
          inputBinding('config', () => defaultConfig),
          inputBinding('configIndex', () => 0),
          inputBinding('shots', () => shots),
          inputBinding('excludeShotIds', () => ['shot-2']),
          outputBinding('configChange', configChangeSpy),
        ],
      });

      const select = screen.getByTestId('assigned-shots-select');
      await user.click(select);
      await fixture.whenStable();

      const selectAllCheckbox = screen.getByTestId('select-all-shots-checkbox');
      const checkboxInput = within(selectAllCheckbox).getByRole('checkbox');
      // Click once to unselect (since it auto-selects eligible shots on init)
      await user.click(checkboxInput);
      // Click again to select all eligible shots
      await user.click(checkboxInput);

      await waitFor(() => {
        expect(configChangeSpy).toHaveBeenCalled();
        const lastEmitted = configChangeSpy.mock.calls[configChangeSpy.mock.calls.length - 1][0];
        expect(lastEmitted.assignedShotIds).toEqual(['shot-1']);
      });
    });

    it('should deselect all shots when Select All is unchecked', async () => {
      const user = userEvent.setup();
      const configChangeSpy = vi.fn();
      const shots = [
        { id: 'shot-1', globalNumber: 1, observation: '' },
        { id: 'shot-2', globalNumber: 2, observation: '' },
      ];

      const { fixture } = await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        bindings: [
          inputBinding('config', () => defaultConfig),
          inputBinding('configIndex', () => 0),
          inputBinding('shots', () => shots),
          inputBinding('excludeShotIds', () => ['shot-2']),
          outputBinding('configChange', configChangeSpy),
        ],
      });

      const select = screen.getByTestId('assigned-shots-select');
      await user.click(select);
      await fixture.whenStable();

      const selectAllCheckbox = screen.getByTestId('select-all-shots-checkbox');
      const checkboxInput = within(selectAllCheckbox).getByRole('checkbox');
      // Click once to unselect (since it auto-selects eligible shots on init)
      await user.click(checkboxInput);

      await waitFor(() => {
        expect(configChangeSpy).toHaveBeenCalled();
        const lastEmitted = configChangeSpy.mock.calls[configChangeSpy.mock.calls.length - 1][0];
        expect(lastEmitted.assignedShotIds).toEqual([]);
      });
    });
  });

  describe('clientNumber handling', () => {
    it('should render clientNumber input with initial value', async () => {
      const configWithClientNumber: Configuration = {
        ...defaultConfig,
        clientNumber: '10,20',
      };

      await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        componentInputs: { config: configWithClientNumber, configIndex: 0 },
      });

      const clientInput = screen.getByTestId('client-number-input') as HTMLInputElement;
      expect(clientInput).toBeInTheDocument();
      expect(clientInput.value).toBe('10,20');
    });

    it('should sanitize clientNumber input to digits and commas only', async () => {
      const user = userEvent.setup();
      const configChangeSpy = vi.fn();

      await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        bindings: [
          inputBinding('config', () => defaultConfig),
          inputBinding('configIndex', () => 0),
          outputBinding('configChange', configChangeSpy),
        ],
      });

      const clientInput = screen.getByRole('textbox', {
        name: 'TRIAL_PLANNING.MUNITIONS.CONFIGURATION_FORM.CLIENT_NUMBER_LABEL',
      });
      await user.type(clientInput, ',,12,,abc,34,');

      expect(clientInput).toHaveValue('12,34,');
      expect(clientInput).toHaveFocus();
      expect(configChangeSpy).toHaveBeenLastCalledWith(expect.objectContaining({ clientNumber: '12,34,' }));
    });

    it('should validate trailing comma in clientNumber', async () => {
      const { fixture } = await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        componentInputs: {
          config: { ...defaultConfig, assignedShotIds: ['shot-1', 'shot-2'] },
          configIndex: 0,
        },
      });

      const component = fixture.componentInstance;
      component.formModel.update((c) => ({ ...c, clientNumber: '1,2,' }));

      expect(component.configForm.clientNumber().errors()).toEqual([
        expect.objectContaining({ kind: 'trailing-comma', message: 'No puede terminar con coma' }),
      ]);
    });

    it('should validate clientNumber counts against assignedShotIds count', async () => {
      const { fixture } = await render(ConfigurationFormComponent, {
        providers: [...defaultProviders, provideTranslateService()],
        componentInputs: {
          config: { ...defaultConfig, assignedShotIds: ['shot-1', 'shot-2'] },
          configIndex: 0,
        },
      });

      const component = fixture.componentInstance;
      component.formModel.update((c) => ({ ...c, clientNumber: '1,2' }));
      expect(component.configForm.clientNumber().errors()).toHaveLength(0);

      component.formModel.update((c) => ({ ...c, clientNumber: '1,2,3' }));
      expect(component.configForm.clientNumber().errors()).toEqual([
        expect.objectContaining({
          kind: 'max-numbers',
          message: 'No puede haber más números (3) que disparos asociados (2)',
        }),
      ]);
    });
  });
});
