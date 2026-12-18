# ADR-033: Calibry Calculation Status Feedback on Readonly Outputs

**Estado:** Aceptado  
**Fecha:** 2026-12-16  
**Autores:** Equipo INTAQALAB

## Contexto

Varios widgets de ejecución muestran salidas readonly calculadas por Calibry (p. ej. `Presión` y `Altura media` en `manometer-introduction`). El endpoint de recálculo y el GET de `/state` devuelven un `CalibryCalculationStatus` (`NO_DATA | PENDING | CALCULATING | UP_TO_DATE | ERROR`). El estado se refresca vía GET `/state` y solo cambia cuando cambia `updatedAt`. Antes del primer cálculo no hay estado. Cada widget mapeaba el estado a clases por su cuenta y los inputs no daban feedback.

## Decisión

- Directiva `[intaCalibryStatus]` (`execution/directives/calibry-status-field.directive.ts`) se aplica a `mat-form-field`, porque Material pinta el borde outline ahí. Expone `data-calibry-state` y `aria-busy` (solo `calculating`).
- `CalibryVisualState` y `CALIBRY_VISUAL_STATE_BY_STATUS` (`Record` exhaustivo) viven en `execution/models/calibry-calculation.models.ts`; `resolveCalibryVisualState()` es util puro.
- Estilos solo en `libs/shared/theme/src/lib/_utilities.scss`, sobreescribiendo tokens M3 `--mat-form-field-outlined-*`. Sin SCSS de componente.
- Sin estado (cálculo no iniciado) ⇒ sin atributo ⇒ estilo por defecto.

| Estado API    | Visual        | Borde            | Extra                                                              |
| ------------- | ------------- | ---------------- | ------------------------------------------------------------------ |
| sin estado    | `none`        | por defecto      | —                                                                  |
| `NO_DATA`     | `no-data`     | gris             | —                                                                  |
| `PENDING`     | `pending`     | `--inta-warning` | valor atenuado (obsoleto)                                          |
| `CALCULATING` | `calculating` | `--inta-button`  | pulso + valor atenuado; sin animación con `prefers-reduced-motion` |
| `UP_TO_DATE`  | `up-to-date`  | `--inta-success` | —                                                                  |
| `ERROR`       | `error`       | `--inta-error`   | mensaje en el badge `role="status"` existente                      |

El color no es el único canal: el badge de texto se mantiene. Este estado es ortogonal a `TrialStatus`, `ExecutionStatus` y al progreso de disparo (ADR-032).

Alternativas descartadas: clases Tailwind por widget (duplicación); componente wrapper (API más rígida).

## Consecuencias

- Añadir un widget con outputs Calibry = exponer `calibryStatus` computed y aplicar la directiva.
- Estado nuevo en la API ⇒ error de compilación en el mapa hasta definir su visual.
- Dependencia de nombres de tokens Material 22.x; revisar en migraciones de Material.
- Refrescos parciales no deben dejar `calibryCalculation` en `undefined` (parpadearía el borde).
- Pendiente: migrar `jlt-mao` (usa `ui-input-select` con `variant="computed"`) y `seguimiento`.
