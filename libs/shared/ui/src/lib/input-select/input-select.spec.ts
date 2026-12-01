import { Component, signal } from '@angular/core';
import type { AppLocale } from '@intaqalab/utils';
import { LOCALE_SIGNAL, LocaleDecimalInputDirective } from '@intaqalab/utils';
import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { InputSelect } from './input-select';
import { InputSelectInput } from './input-select-input.directive';

@Component({
  imports: [InputSelect, InputSelectInput],
  template: `
    <ui-input-select label="Velocidad" [opciones]="opciones" [readOnly]="readOnly()" [(value)]="value">
      <input inputSelectInput />
    </ui-input-select>
  `,
})
class ProjectedInputHost {
  readonly opciones = [{ value: 'm/s', label: 'm/s' }];
  readonly value = signal<{ value: string; unit: string } | null>(null);
  readonly readOnly = signal(true);
}

@Component({
  imports: [InputSelect, InputSelectInput],
  template: `
    <ui-input-select
      label="Orientación"
      [opciones]="opciones"
      [value]="value()"
      [readOnly]="true"
      [unitDisabled]="false"
    >
      <input inputSelectInput />
    </ui-input-select>
  `,
})
class ReadonlyValueWithSelectableUnitHost {
  readonly opciones = [
    { value: 'DEGREES', label: '°' },
    { value: 'MILS', label: 'mil' },
  ];
  readonly value = signal<{ value: string; unit: string } | null>({ value: '15', unit: 'DEGREES' });
}

@Component({
  imports: [InputSelect, InputSelectInput, LocaleDecimalInputDirective],
  template: `
    <ui-input-select label="Velocidad" [opciones]="opciones" [(value)]="value">
      <input inputSelectInput libLocalDecimal [decimals]="2" />
    </ui-input-select>
  `,
})
class ProjectedInputWithDirectiveHost {
  readonly opciones = [{ value: 'm/s', label: 'm/s' }];
  readonly value = signal<{ value: number | string | null; unit: string } | null>({
    value: '123.45',
    unit: 'm/s',
  });
}

describe('InputSelect', () => {
  const defaultOpciones = [
    { value: 'kg', label: 'Kilogramos' },
    { value: 'g', label: 'Gramos' },
    { value: 'lb', label: 'Libras' },
  ];

  // componentInputs llama a setInput() internamente, necesario para signal inputs
  const defaultInputs = {
    label: 'Peso',
    opciones: defaultOpciones,
    placeholder: '0,00',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Initial rendering', () => {
    it('should update the default placeholder when the locale changes', async () => {
      const locale = signal<AppLocale>('es-ES');
      const { fixture } = await render(InputSelect, {
        componentInputs: { label: 'Peso', floatLabel: 'always' },
        providers: [{ provide: LOCALE_SIGNAL, useValue: locale }],
      });

      expect(screen.getByRole('textbox')).toHaveAttribute('placeholder', '0,00');
      locale.set('en-US');
      await fixture.whenStable();
      expect(screen.getByRole('textbox')).toHaveAttribute('placeholder', '0.00');
    });

    it('should update the projected default placeholder when the locale changes', async () => {
      const locale = signal<AppLocale>('es-ES');
      const { fixture } = await render(ProjectedInputHost, {
        providers: [{ provide: LOCALE_SIGNAL, useValue: locale }],
      });

      expect(screen.getByRole('textbox')).toHaveAttribute('placeholder', '0,00');
      locale.set('en-US');
      await fixture.whenStable();
      expect(screen.getByRole('textbox')).toHaveAttribute('placeholder', '0.00');
    });

    it('should create the component', async () => {
      const { fixture } = await render(InputSelect, {
        componentInputs: defaultInputs,
      });
      expect(fixture.componentInstance).toBeTruthy();
    });

    it('should render the label', async () => {
      await render(InputSelect, { componentInputs: defaultInputs });
      expect(screen.getByText('Peso')).toHaveClass('text-gray-500');
    });

    it('should keep an empty field label floating when configured to always float', async () => {
      await render(InputSelect, { componentInputs: { ...defaultInputs, floatLabel: 'always' } });

      expect(screen.getByText('Peso')).toHaveClass('top-0', 'text-[11px]');
      expect(screen.getByRole('textbox')).toHaveClass('min-w-0', 'w-0');
      expect(screen.getByRole('combobox')).toBeVisible();
    });

    it('should preserve a descriptive placeholder while truncating overflowing text', async () => {
      await render(InputSelect, {
        componentInputs: {
          ...defaultInputs,
          floatLabel: 'always',
          placeholder: 'Velocidad inicial teórica',
        },
      });

      expect(screen.getByRole('textbox')).toHaveAttribute('placeholder', 'Velocidad inicial teórica');
      expect(screen.getByRole('textbox')).toHaveClass('truncate', 'min-w-0');
    });

    it('should render input with placeholder', async () => {
      await render(InputSelect, { componentInputs: defaultInputs });
      const input = screen.getByRole('textbox');
      expect(input).toBeInTheDocument();
      expect(input).toHaveClass('placeholder:text-gray-500');
    });

    it('should preserve additional decimal places in internal input', async () => {
      await render(InputSelect, { componentInputs: defaultInputs });
      const input = screen.getByRole('textbox') as HTMLInputElement;
      input.value = '1,23';
      input.setSelectionRange(input.value.length, input.value.length);

      const event = new KeyboardEvent('keydown', { key: '4', bubbles: true, cancelable: true });
      input.dispatchEvent(event);

      expect(event.defaultPrevented).toBe(false);
    });

    it('should update its model with sanitized pasted input', async () => {
      const { fixture } = await render(InputSelect, { componentInputs: defaultInputs });
      const input = screen.getByRole('textbox') as HTMLInputElement;
      const clipboardData = { getData: () => '1,234abc' } as unknown as DataTransfer;
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: clipboardData });

      input.dispatchEvent(event);

      expect(input).toHaveValue('1,234');
      expect(fixture.componentInstance.value()).toEqual({ value: 1.234, unit: 'kg' });
    });

    it('should have correct aria-label on input', async () => {
      await render(InputSelect, { componentInputs: defaultInputs });
      expect(screen.getByRole('textbox')).toHaveAttribute('aria-label', 'Peso');
    });

    it('should render mat-select with role combobox', async () => {
      await render(InputSelect, { componentInputs: defaultInputs });
      const matSelect = screen.getByRole('combobox');
      expect(matSelect).toBeInTheDocument();
    });

    it('should have all option labels available in opciones signal', async () => {
      // Las mat-option se renderizan vía @for desde la señal; verificamos el input directamente
      const { fixture } = await render(InputSelect, { componentInputs: defaultInputs });
      const labels = fixture.componentInstance.opciones().map((o) => o.label);
      expect(labels).toContain('Kilogramos');
      expect(labels).toContain('Gramos');
      expect(labels).toContain('Libras');
    });
  });

  it('should disable the projected input when the component is read-only', async () => {
    await render(ProjectedInputHost);

    expect(screen.getByRole('textbox')).toHaveProperty('readOnly', true);
    expect(screen.getByRole('textbox')).toBeDisabled();
  });

  it('should disable the value and unit controls when disabled', async () => {
    const { fixture } = await render(InputSelect, {
      componentInputs: { ...defaultInputs, disabled: true },
    });

    expect(screen.getByRole('textbox')).toBeDisabled();
    expect(screen.getByRole('textbox')).toHaveClass('cursor-default');
    expect(fixture.componentInstance.containerClass()).toBe('bg-gray-100 border-slate-200');
    expect(screen.getByRole('combobox')).toHaveAttribute('aria-disabled', 'true');
  });

  it('should show a default cursor on the read-only numeric input', async () => {
    await render(InputSelect, {
      componentInputs: { ...defaultInputs, readOnly: true },
    });

    expect(screen.getByRole('textbox')).toHaveClass('cursor-default');
  });

  it('should allow changing units while the numeric input is read-only', async () => {
    await render(ReadonlyValueWithSelectableUnitHost);

    expect(screen.getByRole('textbox')).toBeDisabled();
    expect(screen.getByRole('combobox')).toBeEnabled();
  });

  it('should allow the projected input to shrink alongside the unit selector', async () => {
    await render(ProjectedInputHost);

    expect(screen.getByRole('textbox')).toHaveClass('min-w-0', 'w-0', 'truncate');
    expect(screen.getByRole('combobox')).toBeVisible();
  });

  it('should reflect external value updates in the projected input with locale formatting', async () => {
    const { fixture } = await render(ProjectedInputHost);
    fixture.componentInstance.readOnly.set(false);
    fixture.componentInstance.value.set({ value: '0.56789', unit: 'm/s' });
    await fixture.whenStable();

    expect(screen.getByRole('textbox')).toHaveValue('0,56789');
  });

  it('should format and preserve decimals on focus and blur in projected input with libLocalDecimal', async () => {
    const { fixture } = await render(ProjectedInputWithDirectiveHost);
    const input = screen.getByRole('textbox') as HTMLInputElement;

    expect(input).toHaveValue('123,45');

    input.focus();
    input.blur();

    expect(input).toHaveValue('123,45');
    expect(fixture.componentInstance.value()?.value).toBe('123.45');
  });

  describe('Two-way binding with model', () => {
    it.each<AppLocale>(['es-ES', 'en-US'])(
      'preserves projected numeric state after grouped blur, paste and clearing in %s',
      async (locale) => {
        const { fixture } = await render(ProjectedInputWithDirectiveHost, {
          providers: [{ provide: LOCALE_SIGNAL, useValue: signal<AppLocale>(locale) }],
        });
        fixture.componentInstance.value.set({ value: '1234567', unit: 'm/s' });
        await fixture.whenStable();
        const input = screen.getByRole('textbox');
        const user = userEvent.setup();
        for (let index = 0; index < 2; index++) {
          await user.click(input);
          await user.tab();
          expect(fixture.componentInstance.value()).toEqual({ value: '1234567', unit: 'm/s' });
          expect(input).toHaveValue(locale === 'es-ES' ? '1.234.567' : '1,234,567');
        }
        await user.clear(input);
        await user.paste(locale === 'es-ES' ? '1234,567890123' : '1234.567890123');
        await user.tab();
        expect(fixture.componentInstance.value()).toEqual({ value: '1234.567890123', unit: 'm/s' });
        await user.clear(input);
        await user.type(input, '0');
        await user.tab();
        expect(fixture.componentInstance.value()).toEqual({ value: '0', unit: 'm/s' });
        await user.clear(input);
        await user.tab();
        expect(fixture.componentInstance.value()).toEqual({ value: '', unit: 'm/s' });
      },
    );

    it.each(['es-ES', 'en-US'] as const)(
      'should emit ungrouped canonical strings while displaying %s decimals',
      async (locale) => {
        const { fixture } = await render(InputSelect, {
          componentInputs: { ...defaultInputs, value: { value: '', unit: 'kg' } },
          providers: [{ provide: LOCALE_SIGNAL, useValue: signal<AppLocale>(locale) }],
        });
        const user = userEvent.setup();
        await user.type(screen.getByRole('textbox'), locale === 'es-ES' ? '1234,56789' : '1234.56789');
        await user.tab();

        expect(fixture.componentInstance.value()).toEqual({ value: '1234.56789', unit: 'kg' });
        fixture.componentInstance.onUnitChange('g');
        expect(fixture.componentInstance.value()).toEqual({ value: '1234.56789', unit: 'g' });
        expect(screen.getByRole('textbox')).toHaveValue(locale === 'es-ES' ? '1234,56789' : '1,234.56789');

        await user.clear(screen.getByRole('textbox'));
        expect(fixture.componentInstance.value()).toEqual({ value: '', unit: 'g' });
      },
    );

    it.each([ProjectedInputHost, ProjectedInputWithDirectiveHost])(
      'should emit canonical strings from projected inputs in $name',
      async (host) => {
        const { fixture } = await render(host);
        const component = fixture.componentInstance;
        if (component instanceof ProjectedInputHost) component.readOnly.set(false);
        component.value.set({ value: '', unit: 'm/s' });
        await fixture.whenStable();
        const user = userEvent.setup();
        await user.type(screen.getByRole('textbox'), '3,456789');
        await user.tab();

        expect(component.value()).toEqual({ value: '3.456789', unit: 'm/s' });
        expect(screen.getByRole('textbox')).toHaveValue('3,456789');
      },
    );

    it('should reflect initial model value in input', async () => {
      const { fixture } = await render(InputSelect, {
        componentInputs: { ...defaultInputs, value: { value: '10', unit: 'kg' } },
      });
      const component = fixture.componentInstance;
      expect(component.inputValue()).toBe('10');
      expect(screen.getByRole('textbox') as HTMLInputElement).toHaveValue('10');
    });

    it('should format backend string decimals using locale decimal separator', async () => {
      await render(InputSelect, {
        componentInputs: { ...defaultInputs, value: { value: '123.45', unit: 'kg' } },
      });
      expect(screen.getByRole('textbox') as HTMLInputElement).toHaveValue('123,45');
    });

    it('should format backend numeric decimals using locale decimal separator', async () => {
      await render(InputSelect, {
        componentInputs: { ...defaultInputs, value: { value: 123.45, unit: 'kg' } },
      });
      expect(screen.getByRole('textbox') as HTMLInputElement).toHaveValue('123,45');
    });

    it('should not lose decimals when focusing and blurring input', async () => {
      await render(InputSelect, {
        componentInputs: { ...defaultInputs, value: { value: '123.45', unit: 'kg' } },
      });
      const input = screen.getByRole('textbox') as HTMLInputElement;
      expect(input).toHaveValue('123,45');

      input.focus();
      expect(input).toHaveValue('123,45');

      input.blur();
      expect(input).toHaveValue('123,45');
    });

    it('should handle negative numbers correctly', async () => {
      await render(InputSelect, {
        componentInputs: { ...defaultInputs, value: { value: -42.5, unit: 'kg' } },
      });
      expect(screen.getByRole('textbox') as HTMLInputElement).toHaveValue('-42,5');
    });

    it('should select correct initial unit', async () => {
      const { fixture } = await render(InputSelect, {
        componentInputs: { ...defaultInputs, value: { value: '10', unit: 'g' } },
      });
      expect(fixture.componentInstance.selectedUnit()).toBe('g');
    });

    it('should update model when input value changes', async () => {
      const { fixture } = await render(InputSelect, { componentInputs: defaultInputs });
      const component = fixture.componentInstance;

      await userEvent.type(screen.getByRole('textbox'), '25');

      expect(component.value()).toEqual({ value: 25, unit: 'kg' });
    });

    it('should update model when unit changes', async () => {
      const { fixture } = await render(InputSelect, { componentInputs: defaultInputs });
      const component = fixture.componentInstance;

      component.onUnitChange('g');

      expect(component.value()).toEqual({ value: null, unit: 'g' });
    });

    it('should update both value and unit in model', async () => {
      const { fixture } = await render(InputSelect, { componentInputs: defaultInputs });
      const component = fixture.componentInstance;

      await userEvent.type(screen.getByRole('textbox'), '100');
      component.onUnitChange('lb');

      expect(component.value()).toEqual({ value: 100, unit: 'lb' });
    });
  });

  describe('Input text changes', () => {
    it('should update inputValue linked signal when typing', async () => {
      const { fixture } = await render(InputSelect, { componentInputs: defaultInputs });

      await userEvent.type(screen.getByRole('textbox'), '42');

      expect(fixture.componentInstance.inputValue()).toBe('42');
    });

    it('should preserve unit when updating value via typing', async () => {
      const { fixture } = await render(InputSelect, {
        componentInputs: { ...defaultInputs, value: { value: '10', unit: 'kg' } },
      });
      const input = screen.getByRole('textbox');

      // Limpiar y escribir nuevo valor; la unidad no debe cambiar
      await userEvent.clear(input);
      await userEvent.type(input, '20');

      expect(fixture.componentInstance.selectedUnit()).toBe('kg');
    });
  });

  describe('Unit selection', () => {
    it('should update selectedUnit when onUnitChange is called', async () => {
      const { fixture } = await render(InputSelect, { componentInputs: defaultInputs });

      fixture.componentInstance.onUnitChange('g');

      expect(fixture.componentInstance.selectedUnit()).toBe('g');
    });

    it('should default to first option when no value provided', async () => {
      const { fixture } = await render(InputSelect, { componentInputs: defaultInputs });

      expect(fixture.componentInstance.selectedUnit()).toBe('kg');
    });

    it('should update selectedUnit and value together when unit changes', async () => {
      const { fixture } = await render(InputSelect, { componentInputs: defaultInputs });
      const component = fixture.componentInstance;

      // Simular el evento de selección tal como lo haría mat-select
      await userEvent.type(screen.getByRole('textbox'), '5');
      component.onUnitChange('g');

      expect(component.selectedUnit()).toBe('g');
      expect(component.value()).toEqual({ value: 5, unit: 'g' });
    });
  });

  describe('Visual customization', () => {
    it('should apply text color when provided', async () => {
      await render(InputSelect, {
        componentInputs: { ...defaultInputs, textColor: '#ff0000' },
      });
      expect(screen.getByRole('textbox')).toHaveStyle({ color: '#ff0000' });
    });

    it('should use custom placeholder when provided', async () => {
      await render(InputSelect, {
        componentInputs: { ...defaultInputs, placeholder: 'Ingrese valor' },
      });
      expect(screen.getByRole('textbox')).toBeInTheDocument();
    });
  });

  describe('Combined behavior', () => {
    it('should maintain value and unit together after multiple changes', async () => {
      const { fixture } = await render(InputSelect, { componentInputs: defaultInputs });
      const component = fixture.componentInstance;
      const input = screen.getByRole('textbox');

      await userEvent.type(input, '50');
      component.onUnitChange('g');
      // Limpiar antes de escribir el nuevo valor para evitar concatenación
      await userEvent.clear(input);
      await userEvent.type(input, '75');

      expect(component.value()).toEqual({ value: 75, unit: 'g' });
    });

    it('should handle null value gracefully', async () => {
      const { fixture } = await render(InputSelect, {
        componentInputs: { ...defaultInputs, value: null },
      });
      const component = fixture.componentInstance;

      expect(component.inputValue()).toBe('');
      expect(component.selectedUnit()).toBe('kg');
    });
  });
});
