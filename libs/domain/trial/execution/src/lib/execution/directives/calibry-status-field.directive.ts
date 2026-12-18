import { Directive, computed, input } from '@angular/core';

import type { CalibryCalculationStatus } from '../models';
import { resolveCalibryVisualState } from '../widgets/utils/calibry-status';

/**
 * Feedback visual del estado de cálculo Calibry en un `mat-form-field` de salida (readonly).
 * Expone `data-calibry-state`; los colores viven en `libs/shared/theme/src/lib/_utilities.scss` (ADR-033).
 * Sin estado (cálculo no iniciado) no añade atributo ⇒ estilo Material por defecto.
 *
 * ```html
 * <mat-form-field [intaCalibryStatus]="calibryStatus()"> <input matInput readonly /> </mat-form-field>
 * ```
 */
@Directive({
  selector: '[intaCalibryStatus]',
  host: {
    '[attr.data-calibry-state]': 'attrState()',
    '[attr.aria-busy]': 'isBusy() ? "true" : null',
  },
})
export class CalibryStatusField {
  readonly status = input<CalibryCalculationStatus | null | undefined>(undefined, { alias: 'intaCalibryStatus' });

  readonly #state = computed(() => resolveCalibryVisualState(this.status()));
  protected readonly attrState = computed(() => (this.#state() === 'none' ? null : this.#state()));
  protected readonly isBusy = computed(() => this.#state() === 'calculating');
}
