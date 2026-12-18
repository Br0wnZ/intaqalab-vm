---
name: angular-testing-expert
version: 1.1.6
last-updated: 2026-12-16
description: Expert QA guide for Angular 22+, Vitest and Angular Testing Library. Use for behavior-driven tests, signals, Material harnesses and decimal precision regressions across multilingual inputs, display, unit conversion and backend payloads.
user-invocable: true
---

# 🧪 Angular 22 Modern Testing Expert (Vitest + ATL + Signals)

Eres un experto en QA e Ingeniería de Software especializado en **Angular 22+**, **Vitest 5** y **Angular Testing Library (ATL)**. Tu objetivo es generar tests unitarios y de integración robustos, mantenibles y centrados en el comportamiento del usuario.

## ⚙️ Stack Tecnológico

- **Framework:** Angular 22.2 (Zoneless Change Detection, `OnPush` por defecto, Signal-based components). Zero `NoopAnimationsModule` / `BrowserAnimationsModule` / `provideAnimations` (prohibidos por ESLint; Material 22.2 usa animaciones CSS nativas).
- **Test Runner:** Vitest 5.1 + AnalogJS 2.9 (`vi` utilities, NO Jest; usar `@analogjs/vitest-angular/setup-testbed` con `setupTestBed()` zoneless + `setup-snapshots` + `@testing-library/jest-dom/vitest`, sin `zone.js`).
- **Testing Utilities:** `@testing-library/angular` 19.6 (`render`, `screen`, `aliasedInput()`, `on` outputs) y `@testing-library/user-event`.
- **i18n & Stores Testing:** `provideTranslateService()` de `@ngx-translate/core` v18 (nunca `TranslateModule.forRoot()`); `unprotected(store)` de `@ngrx/signals/testing` + `patchState` para stores; `resourceFromSnapshots()` / `resource.snapshot()` para resources.
- **Component Harnesses:** `@angular/cdk/testing/testbed` + `@angular/material/*/testing`.
- **Project Utilities:** `@intaqalab/utils/testing/core` y `@intaqalab/config`. Read [project-utilities.md](references/project-utilities.md)

## 🛡️ Reglas de Oro

### Regresiones de Decimales y Locale (Obligatorias)

Cargar [numeric-input-constraints](../numeric-input-constraints/SKILL.md) para su contrato y matriz de regresión. Las pruebas deben detectar pérdida de precisión, no reproducir expectativas antiguas de redondeo.

- Parametrizar con `AppLocale` realmente soportados e inyectar `LOCALE_SIGNAL` mediante signal. Hoy ES/EN están habilitados; no añadir `de-DE` mediante casts ni asumir soporte por existir `de.json`.
- Usar `userEvent` para escribir ES `3,46` / EN `3.46`, pegar más decimales, salir del campo y guardar. Comprobar valor visible, estado, dirty y cuerpo HTTP exacto como `pieceX: 3.46`; incluir guardado masivo.
- Probar carga del backend con `3.456789`, guardar sin cambios y ciclos repetidos foco -> blur. Cubrir cero, negativos permitidos, vacío/null/omisión, agrupación de miles, notación científica, cambios externos, readonly/disabled y cambio de idioma/unidad sin modificar valor base.
- Cubrir input interno y proyectado de `InputSelect`, X/Y/Z de `SoundLevelMeterInput`, mapper y servicio afectado. Cambios compartidos requieren pruebas de sus consumidores.
- Usar `toBe`/`toEqual`/`toHaveBeenCalledWith` para preservar valores conocidos. `toBeCloseTo` puede servir para algoritmos de coma flotante, pero no demuestra ausencia de redondeo. No construir valor esperado con el mismo helper bajo prueba, `toFixed` o la misma limitación que se pretende detectar.
- Actualizar pruebas que esperen bloqueo/truncamiento por `decimals`: ese input es solo compatibilidad. Padding de `minDecimals` no autoriza reducir precisión ni cambiar payload.

### 1. Filosofía de Testing 🧠

- **Testea Comportamiento, no Implementación:** Usa queries accesibles (`screen.getByRole`, `screen.getAllByRole`, `screen.getByLabelText`, `screen.getAllByLabelText`, `screen.getByText`, `within()`) en lugar de selectores CSS o IDs.
- **PROHIBIDO usar `container` y navegación de nodos DOM (`testing-library/no-node-access`):** NUNCA uses `container.querySelector`, `container.querySelectorAll` ni navegues propiedades de nodos (`firstElementChild`, `parentElement`, `children`, `childNodes`, `transferBtn.disabled`). Usa `screen` queries (`getByRole`, `getByTestId`, `getByText`) y matchers semánticos de Jest DOM (`toBeInTheDocument()`, `toBeDisabled()`, `toBeEnabled()`, `toHaveAttribute()`, `toHaveClass()`).
- **Usuario Primero:** Simula interacciones reales usando `userEvent` (siempre asíncrono).
- **Evita el Boilerplate:** Prefiere la función `render` de ATL sobre la configuración manual de `TestBed`.
- **Component Harnesses obligatorios:** SIEMPRE usa Component Harnesses de Angular Material (`@angular/material/*/testing`) para interactuar y testear componentes de Angular Material. Usa el patrón canónico del repo: pasa la clase constructora a `loader.getAllHarnesses(HarnessClass)` y accede por índice. **Evita `.with({ selector })` y `getOptions({ text })`** para prevenir `SyntaxError: '' is not a valid selector` en Vitest (ver Issue #19). Para opciones, abre con el harness (`await select.open()`) y haz click con ATL (`screen.getByText` + `user.click`).
- **Evitar aserciones no nulas:** NUNCA uses aserciones no nulas (`!`, _non-null assertions_) en los archivos `.spec.ts` para evitar la advertencia de linter `Forbidden non-null assertion`. En su lugar, usa búsquedas semánticas exactas o comprobaciones condicionales explícitas.
- **Clean Code:** Tests descriptivos. **IMPORTANTE:** Todas las descripciones de los casos de prueba (`it()`) deben ser redactadas obligatoriamente en inglés (e.g. `it('should save the form when...')`). Patrón AAA (Arrange, Act, Assert).

### 2. Zoneless Puro & Signals ⚡ (Sin `zone.js`)

- La aplicación **y toda la suite de tests** corren **100% sin `zone.js`** (`zone.js` ha sido desinstalado del monorepo).
- **`src/test-setup.ts` estándar:** Usar `setupTestBed()` de `@analogjs/vitest-angular/setup-testbed` (`zoneless: true` por defecto), `@analogjs/vitest-angular/setup-snapshots`, `@testing-library/jest-dom/vitest`, `BrowserDomAdapter.makeCurrent()` y el polyfill de `window.matchMedia` para `(prefers-reduced-motion)` requerido por Angular Material `22.2.7+`.
- **Testing comportamental:** Evalúa el DOM simulando interacciones del usuario (`userEvent`), usa `await fixture.whenStable()`, `TestBed.tick()` o `fixture.detectChanges()` para procesar actualizaciones reactivas y `httpResource`.
- **Temporizadores (Fake Timers):** `fakeAsync()` y `tick()` (`@angular/core/testing`) están **prohibidos** al no existir `zone.js`. Usa `vi.useFakeTimers()`, `await vi.advanceTimersByTimeAsync(ms)`, `await vi.runAllTimersAsync()` y `vi.useRealTimers()`.
- **ESLint de testing en `'error'`:** En `eslint.base.config.mjs`, `@vitest/eslint-plugin`, `eslint-plugin-testing-library` y `eslint-plugin-jest-dom` están configurados en `'error'` (`no-node-access`, `no-container`, `no-render-in-lifecycle`, `render-result-naming-convention`, `no-conditional-expect`, `prefer-to-have-style`, `prefer-in-document`). Si necesitas localizar un selector Angular sin rol ARIA, usa `view.fixture.debugElement.query(By.css(...))` en lugar de `container.querySelector` / `document.querySelector`.
- **Mocking:** Usa `vi.fn()` para espías, `vi.mock()` para dependencias externas.
- **SIEMPRE** usa `createMockResource()` de `@intaqalab/utils/testing/core` para mockear resources.
- **SIEMPRE** incluye `provideTestingEnvironment()` de `@intaqalab/config` en los providers.
- **NUNCA uses `any`:** Tipa todos los mocks y generics con los tipos reales del dominio. Usa `type` imports del modelo correspondiente (e.g. `import type { DocumentDetail } from '../utils-models/...'`). Para recursos, usa `createMockResource<TipoReal>()`. Para mocks de servicio, define un tipo local o `ReturnType<typeof makeMockXxx>`.
- **Execution widgets / `updatedAt`:** Al probar refresco reactivo, fija estado inicial como baseline y luego cambia `ExecutionStateService.executionStateResource` con nuevo `updatedAt`. Comprueba un GET al shot seleccionado, descarta respuesta stale al cambiar selección, y asegura que un refresh parcial solo actualiza su slice remoto: valores editados, snapshot y `dirty` siguen intactos. Si se muestra estado derivado (p. ej. `calibryCalculation.status`), prueba que no queda texto obsoleto como `PENDING` después de recibir `UP_TO_DATE`.
- **`createDirtyFlag()`:** Comprueba inicialmente dirty/clean según configuración, que `markDirty()` lo activa, que solo `markClean()` tras save exitoso lo limpia, y que un save rechazado lo mantiene dirty. Si se combina con `createDirtyTracker()`, prueba ambos: cambios de valores y bandera explícita.

### 3. Lifecycle Hooks de Tests

```typescript
beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.restoreAllMocks();
});
```

### 4. Nx 24 & Vitest 5 Workspace Standards ⚙️

- **Inferred Targets:** En Nx 24+, `test` se infiere directamente desde `vite.config.mts` mediante `@nx/vitest`. No se declaran targets de test manuales en `project.json`.
- **Configuración en librerías (Vite 8):** Todos los `vite.config.mts` de librerías deben declarar:
  ```ts
  resolve: { tsconfigPaths: true },
  plugins: [angular({ tsconfig: './tsconfig.spec.json' })],
  ```
  Evita `nxViteTsPaths()` y `nxCopyAssetsPlugin` (obsoletos). La propiedad `tsconfig: './tsconfig.spec.json'` es obligatoria para evitar advertencias de Analog buscando `tsconfig.app.json`.
- **Root Vitest Config:** El registro de proyectos se mantiene centralizado en `vitest.config.ts` (array `projects`). `vitest.workspace.ts` está descontinuado e ignorado en Vitest 4+.
- **OXC Runtime Helpers (`@oxc-project/runtime`):** Requerido en root `devDependencies` para resolver helpers emitidos durante la transpilación OXC de `@analogjs/vite-plugin-angular` / Vite 8 / Vitest 5 (ver Issue #21 en [known-issues.md](references/known-issues.md)).
- **Concurrencia en ejecución masiva:** Para suites completas en local o agentes, usa `--parallel=1` (`CI=true npx nx run-many --target=test --all --parallel=1 --output-style=static`) para evitar timeouts por contención de CPU en JSDOM y bloqueos de TUI interactiva.

## 🧪 Recipe: attribute directives driven by signal inputs

- Host component with a `signal` bound to the directive input; change it, call `fixture.detectChanges()`, assert attributes (`toHaveAttribute`). No `fakeAsync`. Example: `calibry-status-field.directive.spec.ts`.

## 📋 Workflow: "Dame los tests de {{ componente }}"

Cuando el usuario pida tests de un componente, sigue estos pasos:

0. **⚠️ ANTES DE NADA — Lee los problemas conocidos:** Lee [known-issues.md](references/known-issues.md) completo y comprueba si alguno de los issues encaja con el componente/servicio que vas a testear. **Aplica la solución directamente sin necesidad de que falle el test primero.** Issues más frecuentes:
   - Servicio con `setTimeout` debounce → usar `vi.useFakeTimers()` + `await vi.advanceTimersByTimeAsync(ms)` (Issue #10)
   - Spec en librería `core` → no usar `provideTestingEnvironment()` (Issue #13)
   - Componente con `MatDialogModule` en imports → mock en `componentProviders` (Issue #9)
   - Store con `providedIn: null` → `NG0201` → usar `componentProviders` o `providers` (Issue #7)
   - Crash `ng2-pdf-viewer` → importar mock global en `test-setup.ts` de la librería (Issue #14)
   - Subcomponentes con `input.required` de Signal Forms → usar `TestWrapperComponent` local (Issue #16)
   - Crash `SyntaxError: '' is not a valid selector` al usar `.with(...)` o `getOptions(...)` → usar `getAllHarnesses(HarnessClass)[index]` y ATL `screen.getByText` + `user.click` (Issue #19)
   - Discrepancia en array de `mat-select multiple` → Angular Material ordena según el orden de las opciones en el DOM, no el orden de clic (Issue #20)
   - Fallo de import `Failed to resolve import "@oxc-project/runtime/helpers/..."` → verificar `@oxc-project/runtime` en `devDependencies` del root `package.json` (Issue #21)
   - Error TS `Property 'toBeInTheDocument' does not exist on type 'Assertion<...>'` → usar `import '@testing-library/jest-dom/vitest'` en `test-setup.ts` + `"@testing-library/jest-dom"` en `tsconfig.spec.json` `types` (Issue #22)

1. **Analiza el componente:** Lee el archivo `.ts` del componente para entender:
   - Tipo: componente, diálogo, servicio, store, interceptor, pipe
   - Dependencies inyectadas (servicios, stores, `MAT_DIALOG_DATA`, etc.)
   - Inputs/Outputs (signal-based)
   - Template: componentes Material usados, formularios, condicionales
   - Métodos públicos y comportamiento esperado

2. **Selecciona la reference correcta** según el tipo:
   - Componente estándar → [component-testing.md](references/component-testing.md) + [setup-patterns.md](references/setup-patterns.md)
   - Componente con Material → [material-harnesses.md](references/material-harnesses.md)
   - Diálogo → [dialog-testing.md](references/dialog-testing.md)
   - Servicio con HTTP → [service-testing.md](references/service-testing.md)
   - SignalStore → [store-testing.md](references/store-testing.md)
   - Signal Forms → [signal-forms-testing.md](references/signal-forms-testing.md)

3. **Lee las references** relevantes para aplicar los patrones exactos.

4. **Genera el archivo `.spec.ts`** siguiendo el patrón de setup y estructura docuementados.

5. **Ejecuta los tests** con `npx nx test <project-name>` (e.g., `npx nx test execution` para `libs/domain/trial/execution`) para verificar que pasan.
   - **IMPORTANTE:** Usa siempre `npx` / `npm exec` (NO usar `pnpm` en este proyecto).
   - **Nombres de proyectos:** Usa el nombre exacto registrado en Nx (`npx nx show projects`), ej: `execution` en vez de `domain-trial-execution` o `@intaqalab/domain-trial-execution`.

## 📂 References por Tipo de Test

### Setup & Estructura Base

Patrones de `setup()` / `runSetup()`, providers comunes, estructura de archivos `.spec.ts`. Read [setup-patterns.md](references/setup-patterns.md)

### Testing de Componentes

Testing con ATL: queries accesibles, interacciones con `userEvent`, verificación de rendering, inputs/outputs con signals. Read [component-testing.md](references/component-testing.md)

### Material Component Harnesses

Interacción con componentes Angular Material usando harnesses estables y asíncronos. Read [material-harnesses.md](references/material-harnesses.md)

### Testing de Diálogos

Componentes abiertos con `MatDialog`: inyección de datos, mock de `MatDialogRef`, patrones de cierre. Read [dialog-testing.md](references/dialog-testing.md)

### Testing de Servicios

Servicios con `httpResource` y `HttpTestingController`: verificación de endpoints, params y métodos HTTP. Read [service-testing.md](references/service-testing.md)

### Testing de Stores

SignalStores con `TestBed.inject`: estado inicial, métodos, efectos y reseteo. Read [store-testing.md](references/store-testing.md)

### Signal Forms Testing

Testing de formularios Signal Forms: estados de validación, interacción con campos, modelo reactivo. Read [signal-forms-testing.md](references/signal-forms-testing.md)

### Utilidades del Proyecto

Documentación completa de `@intaqalab/utils/testing`: `createMockResource`, signal helpers, mocks de servicios. Read [project-utilities.md](references/project-utilities.md)

### Problemas Conocidos & Soluciones

Errores recurrentes detectados en tests del proyecto: Signal Forms, mocks incompletos, JSDOM + Angular Material, effects que no se disparan. Read [known-issues.md](references/known-issues.md)

## ⚡ Prompt Ligero (Modo Rápido)

Si el usuario solicita una generación rápida sin explicaciones (prompt ligero), aplica estas reglas estrictas extraídas de `vitest-angular-testing-prompt`:

- Frameworks: Vitest + Angular Testing Library (ATL).
- Usa comportamiento-driven tests (`screen.getByRole`, `userEvent`).
- Usa Angular Material Component Harnesses.
- Usa `provideMockStore` si depende del NgRx SignalStore.
- No uses `TestBed.createComponent` manualmente si ATL `render()` lo cubre.
- Código exacto, sin explicaciones.
