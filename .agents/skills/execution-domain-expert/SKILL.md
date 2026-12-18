---
name: execution-domain-expert
version: 1.6.2
last-updated: 2026-12-18
description: Expert in the INTAQALAB execution domain, widgets, shot selectors, stores, API integration, and lifecycle.
---

# 🎯 Execution Domain Expert

## Skill Routing for Execution Work

Use this skill as domain entry point for questions or changes involving trial execution, widgets, selectors, lifecycle, shot locks, readiness, or execution state. Start with [`docs/EXECUTION_WIDGETS_HANDOVER.md`](../../../docs/EXECUTION_WIDGETS_HANDOVER.md) for current architecture and task routing.

- Widget GET/PUT, mapper, tabs, dirty tracking, persistence, mocks → pair with `widget-service-integration`.
- Store composition → add `signalstore-expert`; GET/mutation service contract → add `signal-trigger-pattern`.
- Template/layout/a11y → add `ui-design-engineer`; remote loading/error/success → also add `view-state-pattern`.
- Status or editability → read ADR-032 before changing code; use `angular-testing-expert` for capability/lock matrices.
- Planning/warehouse per shot → follow ADR-017/019 and shared helpers; add `planning-specialist` only when Planning contract/read layer changes.
- Numeric, translation, chart, dialog, mock, or OpenAPI work → add `numeric-input-constraints`, `i18n-expert`, `chartjs-expert`, `dialog-patterns`, `mock-server-expert`, or `swagger-api-architect` only when that surface is touched.

Do not make user specify implementation details already discoverable from neighboring widgets, OpenAPI, ADRs, and tests. Ask only for unresolved product behavior or API-contract ambiguity.

> **Mandatory Golden Path:** ALWAYS read `libs/domain/master-data/README.md` before writing code.
> Every implementation must follow the approved patterns documented there.

---

## 📐 Domain Architecture

## 📏 Measurement Unit & Strict Typing Rules (Mandatory)

- All measurement units in the Execution domain must use `MeasureUnitEnum` from `@intaqalab/models`.
- Hardcoded unit strings (`'g'`, `'kg'`, `'MPa'`, `'bar'`, etc.) are prohibited in components, stores, and services.
- For unit labels and selectors, use `MEASURE_UNIT_LABELS` and specific subtypes (`WeightUnitEnum`, `PressureUnitEnum`, `DistanceUnitEnum`, `TimeUnitEnum`, etc.) from the shared models package.
- **Strict Typing (Zero `any`):** 🚫 **PROHIBITED:** using `any` (e.g. `as any`, `: any`, `any[]`). All payload types, response types, store slices, mappers, and unit transformations MUST use explicit TypeScript types and enums from `@intaqalab/models` or local models.
- **Forbidden Non-Null Assertions (Zero `!`):** 🚫 **PROHIBITED:** using non-null assertions (`!`, `@typescript-eslint/no-non-null-assertion`). In data mapping or store features, use `flatMap()` or explicit type guards. Never use `resource.value()!`.
- **CQS, Mutations & Service Decomposition (ADR-020, ADR-025):** ⚡ **MANDATORY.** All mutations in domain data-access services (e.g. `ShotArmamentService`, `ShotVelocitiesService`, `ShotMunitionService`, `ShotJltDataService`, etc.) MUST use `HttpClient` with `firstValueFrom(this.#http.put(...))` returning native `Promise<T>`. Prohibited using `httpResource` for mutations. `saveAllDirtyForms()` starts dirty-widget saves concurrently; each needs an independent Promise so one write cannot cancel another. `ExecutionService` is `@deprecated` (0 production consumers in execution lib); injecting it or adding new methods to it is 🚫 **PROHIBITED**.

### Root Directory Structure

```
libs/domain/trial/execution/src/lib/
├── +state/
│   ├── execution.store.ts        ← Central store
│   └── features/                 ← Feature stores per widget/domain
├── data-access/
│   ├── execution/                ← Decomposed execution data-access services (ADR-025)
│   │   ├── shared/               ← execution-endpoints.ts, resource-await.ts
│   │   ├── shot/                 ← Shot-family services (shot-velocities, shot-munition, etc.)
│   │   ├── state/                ← execution-state, execution-transition, security-countdown
│   │   ├── readiness/            ← execution-readiness, jlt-preparation
│   │   ├── equipment/            ← equipment-selection, armament-catalog
│   │   ├── preferences/          ← widget-preferences
│   │   ├── analytics/            ← propellant-charge, velocity-uniformity
│   │   └── planning/             ← planning-munition-options, planning-fuse, warehouse-catalog
│   ├── munitions/                ← Shot-scoped planning munition helpers (ADR-019)
│   ├── warehouse/                ← Warehouse catalog handles (ADR-019)
│   └── index.ts                  ← Exports all data-access services & helpers
├── execution/
│   ├── models/                   ← Local domain types (execution-runtime, shot-velocities, etc.)
│   ├── services/
│   │   └── widget-state.service.ts
│   └── widgets/                  ← Execution grid widgets
├── services/
│   └── execution.service.ts      ← DEPRECATED compatibility facade only
└── execution.routes.ts
```

### API Base URL Pattern

```
/centers/{centerId}/fire-trials/{fireTrialId}/execution/...
```

`centerId` and `fireTrialId` are required UUID path parameters for all execution endpoints.
Use `injectExecutionEndpoint()` from `@intaqalab/config` to construct the base URL.

---

## 🗂️ API Endpoints Summary (`apis/execution-api.json`)

### Tag: Execution State

| operationId               | Method | Path                          | Body | Successful Response             |
| ------------------------- | ------ | ----------------------------- | ---- | ------------------------------- |
| getExecutionState         | GET    | /execution/state              | —    | ExecutionStateResponse (200)    |
| getExecutionProgress      | GET    | /execution/progress           | —    | ExecutionProgressResponse (200) |
| getSecurityCountdownState | GET    | /execution/security-countdown | —    | SecurityCountdownResponse (200) |

### Tag: Execution Transitions

| operationId             | Method | Path                          | Body                        | Successful Response             |
| ----------------------- | ------ | ----------------------------- | --------------------------- | ------------------------------- |
| startExecution          | POST   | /execution/start              | —                           | 204                             |
| pauseExecution          | POST   | /execution/pause              | —                           | 204                             |
| interruptExecution      | POST   | /execution/interrupt          | TransitionWithReasonRequest | 204                             |
| resumeExecution         | POST   | /execution/resume             | —                           | 204                             |
| cancelExecution         | POST   | /execution/cancel             | TransitionWithReasonRequest | 204                             |
| finishExecution         | POST   | /execution/finish             | —                           | ExecutionFinishResponse (200)   |
| updateSecurityCountdown | PUT    | /execution/security-countdown | SecurityCountdownRequest    | SecurityCountdownResponse (200) |

### Tag: Execution Readiness

| operationId               | Method | Path                                                      | Description                                                                                   |
| ------------------------- | ------ | --------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| getProfilesReadiness      | GET    | /execution/readiness                                      | Role-filtered readiness. Returns ProfilesReadinessResponse                                    |
| setSeriesProfileReadiness | PUT    | /execution/readiness/profiles/{profile}/series/{seriesId} | Individual series profile readiness update (called once per series; no batch/legacy endpoint) |

Profiles enum: `VELOCITIES`, `PRESSURES`, `VIDEO`, `TRAJECTOGRAPHY`, `MUNITIONS`, `ARMAMENT`.

---

## 🔄 Trial Lifecycle Phases & Statuses

```
Planificación: PLANNED
En curso:      STARTED | IN_PROGRESS | INTERRUPTED
Ejecutada:     EXECUTED
Analizando:    ANALYZING
Informe:       FINALIZING
Finalizada:    CLOSED
```

See [ADR-032](../../../docs/adrs/032-trial-execution-lifecycle.md) for canonical meanings, enum-scope distinctions, and current capability matrix. «En curso» is a functional phase grouping, not a stored composite status. Runtime `PAUSED` belongs to `ExecutionStatus`, not global `TrialStatus`. `EXECUTED` means every shot has fired; `ANALYZING` is unit-head authorization; `FINALIZING` is report generation; `CLOSED` means report generated and trial finalized. Never use `FINISHED` as canonical trial status.

Do not conflate global `TrialStatus`, runtime `ExecutionStatus` from `/execution/state`, and per-shot `PENDING` / `ACTIVE` / `FIRED` progress. Do not infer editing permissions from phase labels; `resolveTrialExecutionCapabilities` is authoritative.

**KEY RULE:** Transition endpoints return 204 without body (except `finishExecution` which returns `ExecutionFinishResponse`). Following any transition, the store MUST reload `getExecutionState` and `getExecutionProgress`.

---

## 📌 Widget Lifecycle & Save Architecture

All Execution Grid widgets extend `BaseFormWidgetComponent`:

- **Automatic Registration:** `BaseFormWidgetComponent` registers with `WidgetStateService` on init and unregisters on destroy.
- **Initial Fetch:** On initialization, the widget auto-selects active series/shots and executes the GET request to populate initial data.
- **Dirty Tracking:** Never rely on sticky `form().dirty()`. Use `createDirtyTracker` + `deepEqual` from `@intaqalab/utils` to compare editable fields with saved snapshot. Add `createDirtyFlag()` when save intent is independent of value comparison (for example, backend-loaded initial values that must be explicitly persisted once). Combine with `isDirty = computed(() => tracker.isDirty() || dirtyFlag.isDirty())`; call `markClean()` only after successful save/reset, and `markDirty()` when explicit persistence becomes required. Do not use the flag as a replacement for value tracking.
- **Form Touch Directive (`FormTouchDirective`):** Use `intaFormTouch` on host containers to capture real user `focusout` events rather than programmatic patches.
- **Selection Race Condition Guard (`createSelectionGuard`):** Discard stale responses when rapidly switching series/shots during in-flight GET requests.
- **Save Execution (`saveForm`):** Parent header triggers `WidgetStateService.saveAllDirtyForms()`, running `saveForm()` across all dirty widgets concurrently (`Promise.all`). Each widget awaits the HTTP mutation, syncs its baseline snapshot on success, and rethrows on error.
- **Trial and shot editability:** Derive global capabilities from `resolveTrialExecutionCapabilities`; apply `executionCapabilities().isReadOnly` as an unconditional lock for every widget, even when no shot is selected. Combine it with `injectShotFormLock` for selected-shot/historical rules. Do not duplicate global status allow-lists in widgets; keep controls, mutation handlers, and save guards aligned with the capability policy. Keep `canFireShot` separate from `canRegisterNewShots`; W3 firing requires `canFireShot` plus runtime/readiness guards. Full mapping: [ADR-032](../../../docs/adrs/032-trial-execution-lifecycle.md).
- **Autonomous Widgets (`autonomousWidgets` / `updatedAt` Opt-Out):**
  - `withGeneralData` in `ExecutionStore` tracks a `Set<WidgetId>` (`autonomousWidgets`, initialized with `DEFAULT_AUTONOMOUS_WIDGETS = [WidgetId.SEGUIMIENTO]`) and exposes `registerAutonomousWidget(widgetId)`, `unregisterAutonomousWidget(widgetId)`, and `isWidgetAutonomous(widgetId)`.
  - Widgets that must NOT auto-refresh or reset their local state when `GET /execution/state` returns a new `updatedAt` declare `protected override readonly autonomousWidgetType = WidgetId.<ID>;` in their `BaseFormWidgetComponent` subclass (e.g., `SeguimientoWidget` with `WidgetId.SEGUIMIENTO`).
  - `BaseFormWidgetComponent` automatically registers/unregisters `autonomousWidgetType` in `ExecutionStore` during its lifecycle, and `withGeneralData` / widget effects check `store.isWidgetAutonomous(widgetId)` before triggering `updatedAt`-driven refreshes.
  - **Reactive refresh on `GET /state.updatedAt`:** `ExecutionStore.executionState()` emits only when `updatedAt` changes. Non-autonomous widgets that need refreshed shot data should observe this signal in an `effect()`, seed the first `{ fireTrialId, updatedAt }` as baseline, and refresh only on later changes for the same trial. Resolve current selected series/shot when refresh starts; protect async responses with selection/trial/request guards.
  - Distinguish active-shot changes from same-shot refresh: active-shot changes use normal full shot hydration. Same-shot recalculation refreshes must merge only fields owned by that refresh. For JLT MAO, update `remote.calibryResult` and `remote.calibryCalculation` metadata from `ShotJltMaoService.fetchShotJltMao()` while preserving `jltMaoData`, editable signals, dirty snapshot, and status/error signals. Never call broad `resetForm()` or `applyShotJltMaoResponse()` for this targeted refresh; that would erase unrelated edits or leave Calibry status stale.
  - Widgets that intentionally manage their own polling/state remain autonomous via `autonomousWidgetType`; do not add duplicate polling or bypass this opt-out.

## 📝 Observation Textareas (Mandatory)

- Every multiline observations field in an Execution widget MUST use `!resize-none` on its `<textarea>` so the browser resize handle stays hidden, whether the field uses `mat-form-field` or a custom wrapper.
- Preserve other classes when adding `!resize-none`. Apply this across every widget and tab; plain `resize-none` does not satisfy the rule.

## 🔢 Shot Selector Numbering

- Every execution widget with a shot selector MUST build its options with `buildDisparoOptions` from `libs/domain/trial/execution/src/lib/execution/widgets/utils/selection-options.ts` inside a `computed`.
- Pass the current `selectorFormModel().serie` as `selectedSerie`, plus the store's `executionProgress()`, `planningSeries()`, and that widget's stored `disparoOptions` as `storedOptions`.
- The utility scopes progress and planning shots to `selectedSerie`, prefers progress shot IDs while resolving labels from planning `globalNumber` by matching shot ID, falls back to that selected series' planning shots, then to stored options. Do not duplicate this branching or use a whole-trial flat list to build per-series selector options.
- `index + 1` is only a fallback for legacy or incomplete shot data with no `globalNumber`.
- Do not default a missing active shot to `disparoOptions()[0]` in an effect. Since options react to selected series, that fallback can keep resetting selection to the first shot. Initialize from real `activeSerieId` and `activeShotId` only; add any product default explicitly in a separate initialization path.

## 🏷️ Selected Shot Status

- Any execution widget that displays shot status MUST derive it from `executionProgress` using the currently selected series ID and shot ID. Recompute status whenever either selection changes; never display a feature-local `estadoDisparo` as if it belonged to every shot.
- If selected series and shot match `activeSerieId` and `activeShotId`, display `EN_CURSO`. Otherwise map progress status `ACTIVE` → `EN_CURSO`, `PENDING` → `PENDIENTE`, and `FIRED` → `EJECUTADA`.
- Use feature-local `estadoDisparo` only as a fallback when selected shot has no matching progress entry.

## ⚙️ Equipment Assignment & Widget Consumption (Functional 4.3)

- **Two-Layer Architecture:**
  - **Ephemeral Dialog State (`EquipmentSelectorStore`):** Local store inside `EquipmentSelectorDialog`. Resolves planned measures (`EquipmentPlanningService`) and displays only tags matching both:
    1. Authorized by user's technical unit role (`resolveVisibleEquipmentTags`).
    2. Planned in the trial (`enabledTagIds`).
    - **Zero Disabled Chips Rule:** Unplanned or unauthorized tags MUST NOT be rendered in the UI (do not render disabled chips).
  - **Global Trial State (`ExecutionStore.withEquipmentSelector`):** Stores persisted assignments (`equipments` and `selections`).
- **Header Button Guard:**
  - If user roles have 0 visible tags (`canSelectEquipment() === false`), the "Selector equipos" button in `ExecutionHeader` is disabled (`[disabled]="!canSelectEquipment()"`), and `openEquipmentSelector()` guards execution.
- **Persistence & Synchronization Flow:**
  - On dialog save, `ExecutionPageFacadeService` calls `store.updateEquipmentSelections(equipments)`.
  - `updateEquipmentSelections` executes `PUT /equipment-selection` and immediately patches local state.
  - An `effect` in `withEquipmentSelector` watches for `updateEquipmentSelectorResource.status() === 'resolved'` and automatically re-fetches `GET /equipment-selection`, updating `equipmentSelectorRemote()`.
- **Widget Consumption:**
  - Widgets inject `ExecutionStore` privately (`readonly #store = inject(ExecutionStore)`).
  - Available signals:
    - `store.equipmentSelector().equipments`: Grouped by tag (`EquipmentMagnitudeSelectionGroup[]`).
    - `store.equipmentSelector().selections`: Flattened array (`EquipmentItemSelection[]` with `itemId`, `categoryId`, `series`, `disparos`, `magnitude`, `channel`).
    - `store.equipmentSelectorRemote()`: Raw HTTP resource.
  - Filter by active series/shot:
    ```typescript
    readonly activeEquipments = computed(() => {
      const serieId = this.#store.activeSerieId();
      const shotId = this.#store.activeShotId();
      return this.#store.equipmentSelector().selections.filter(
        (sel) => sel.series.includes(serieId) && sel.disparos.includes(shotId)
      );
    });
    ```

---

## 🎨 Calibry Calculation Status Feedback (ADR-033) — Mandatory

- Readonly outputs fed by Calibry (`Presión`, `Altura media`, etc.) MUST apply `[intaCalibryStatus]="calibryStatus()"` on their `mat-form-field` (`execution/directives/calibry-status-field.directive.ts`). Widget exposes only `calibryStatus = computed(() => store.<feature>().calibryCalculation?.status)`.
- No status (calculation not started) ⇒ no `data-calibry-state` ⇒ default Material style. Never invent a status.
- Colors live only in `libs/shared/theme/src/lib/_utilities.scss`; never per-widget class switches for borders.
- Calibry status is orthogonal to ADR-032 (`TrialStatus`, `ExecutionStatus`, shot progress).
- Partial refresh (GET `/state`, only when `updatedAt` changes) must not reset `calibryCalculation` to `undefined`.

## 🧪 Testing Guidelines (Vitest + ATL)

1. Prohibit `querySelector('.mat-*')`; use Component Harnesses.
2. Use accessible queries (`screen.getByRole`) and `userEvent` from `@testing-library/angular`.
3. Use `unprotected(store)` from `@ngrx/signals/testing` (`patchState(unprotected(store), ...)`) in store specs; zero `NoopAnimationsModule`.
4. Verify `httpMock.verify()` in `afterEach()` in all service tests.
5. All test descriptions (`it()`) MUST be written in English.

## ⚡ Angular 22.2 & NgRx 22 Execution Patterns

- **Reactive Cascades (`ctx.chain()`):** Prefer `(ctx) => { const components = ctx.chain(parentResource); ... }` in `data-access/munitions/` and `data-access/warehouse/` so loading/error states propagate cleanly without manual null guards.
- **Store Composition:** Prefer `withProps()` to share injected services across `withComputed` and `withMethods` in `ExecutionStore` features, and `withLinkedState()` for writable derived shot/tab state.
- **Anti-Flicker Shot Switching:** Wrap reloading shot `httpResource`s with `extendResource(..., withPreviousValueOnLoading())` (`@ngrx/signals/resource`) where appropriate, and use `<form [formRoot]="...">` + `submit()` / `schema()` in execution dialogs.

## 🔗 Planning Data Access (ADR-017) — Mandatory

- Planned data (series/shots, conditions, measures, munitions, armament, propelling-charge-parameters) is **read-only here** and MUST come from `@intaqalab/data-access-planning`. NEVER declare `/planning/...` GET URLs in `libs/domain/trial/execution` (`npm run check:planning-urls`, enforced in pre-commit).
- Query services: `PlanningSeriesService`, `PlanningConditionsService`, `PlanningMeasuresService`, `PlanningMunitionsService`, `PlanningArmamentService`, `PropellantChargeParametersService` (`httpResource`, `providedIn: 'root'`). `PlanningTrialContextService` is set once by the `Execution` shell; widgets never pass trial params for planning reads.
- Pure helpers: `getSeriesById`, `getShotById`, `getMeasureByMagnitudeCode`, `getMunitionConfigsByShotId`, `getArmamentByShotId`, `flattenSeriesShots`. Shot option labels: `formatShotLabel(globalNumber, index, 'plain' | 'padded')` — do not hand-build `` `Disparo ${...}` ``. Series/shots handle: `injectTrialShots()`.
- Domain data-access services under `libs/domain/trial/execution/src/lib/data-access/execution/` keep only execution endpoints (GET via `httpResource`, mutations/writes via `HttpClient` + `firstValueFrom` per ADR-020); planning types come from `@intaqalab/data-access-planning` (no duplicated models). `ExecutionService` is `@deprecated` and facade-only (0 production consumers).
- Widget system doc: `docs/WIDGET_SYSTEM.md`.

## 🎯 Shot-Scoped Planning & Warehouse Read Helpers (ADR-019) — Mandatory Pattern

Whenever an Execution Grid widget (`libs/domain/trial/execution/src/lib/execution/widgets/`) needs to read planning data scoped to a shot or cross it with warehouse stock/catalogues (such as `munition-introduction`, `trayectografia-introduction`, `piezo-pressure-introduction`, etc.), **NEVER** duplicate planning queries, ad-hoc HTTP calls, or local parsing.

### 1. Ubicación y exportaciones canónicas

Todo el código compartido de lectura vive bajo:

```
libs/domain/trial/execution/src/lib/data-access/
├── shared/
│   └── unknown-readers.ts           ← Type-guards defensivos (readString, readNumber, readNestedId, readRecord, readArray). Zero `any`, zero `!`.
├── munitions/
│   ├── planning-munition.normalizer.ts ← Normaliza respuestas polimórficas de planificación (seriesId vs id, munitionType objeto vs string, isFuse).
│   ├── shot-munition.selectors.ts      ← Selectores puros (selectShotMunitionComponents, selectPlannedMunitionForShot).
│   └── inject-shot-munition-components.ts ← Handle reactivo para obtener componentes planificados del disparo activo.
├── warehouse/
│   ├── warehouse-endpoints.ts         ← Constructores de URLs tipadas para Almacén (/munition-types, /denominations, /stock).
│   ├── warehouse.normalizers.ts       ← Normaliza catálogos y stock físico; conserva opciones planificadas fuera de stock (`inStock: false`).
│   ├── inject-munition-types.ts       ← Handle reactivo para catálogo de tipos de munición.
│   ├── inject-component-denominations.ts ← Handle reactivo para denominaciones filtradas por componente.
│   └── inject-denomination-batches.ts    ← Handle reactivo para lotes disponibles de una denominación.
└── index.ts                           ← Re-exporta todo lo anterior.
```

Exportado desde la raíz de la librería en `libs/domain/trial/execution/src/index.ts`.

### 2. Reglas de uso para Widgets

- **Reutilización obligatoria:** Antes de escribir una consulta o parser nuevo, comprueba si ya existe en `data-access`.
- **Integración con Tabs/Componentes:** El widget contenedor inyecta el handle reactivo (ej. `injectShotMunitionComponents`) y pasa las opciones hacia las tabs hijas vía `input()` (ej. `[componenteOptions]="componenteOptions()"`).
- **Extensión para nuevos dominios:** Si otro widget necesita datos planificados (ej. armamento o condiciones meteorológicas por disparo), sigue la misma arquitectura modular:
  1. Utiliza `TrialsDataService` de `@intaqalab/data-access-planning` (cumpliendo ADR-017).
  2. Implementa el normalizador defensivo con `unknown-readers.ts` y tests unitarios exhaustivos.
  3. Crea la función reactiva `inject*` usando `httpResource` y signals.
  4. Exporta en `data-access/index.ts`.

---

## 🏛️ Descomposición de Servicios de Ejecución (ADR-025) — Mandatory

Bajo el ADR-025, `ExecutionService` ha sido descompuesto y queda como fachada `@deprecated` sin consumidores en producción.

### 1. Estructura Canónica de Servicios (`libs/domain/trial/execution/src/lib/data-access/execution/`)

| Familia            | Ubicación      | Responsabilidad y Servicios Principales                                                                                                                                                                                                                                                                                                                                                               |
| ------------------ | -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Disparo (Shot)** | `shot/`        | `ShotVelocitiesService`, `ShotPressuresService`, `ShotManometerPressuresService`, `ShotIpgPressuresService`, `ShotMunitionService`, `ShotArmamentService`, `ShotTopographyService`, `ShotMaoTopographyService`, `ShotTrajectographyService`, `ShotAcousticLevelService`, `ShotVideoService`, `ShotJltMaoService`, `ShotJltDataService`, `ShotCameraOrientationService`, `ShotRadarOrientationService` |
| **Estado (State)** | `state/`       | `ExecutionStateService` (state, progress, measurements), `ExecutionTransitionService`, `SecurityCountdownService`, `commands/ExecutionPlanningService`                                                                                                                                                                                                                                                |
| **Readiness**      | `readiness/`   | `ExecutionReadinessService` (perfiles técnicos), `JltPreparationService`                                                                                                                                                                                                                                                                                                                              |
| **Equipos**        | `equipment/`   | `EquipmentSelectionService`, `ArmamentCatalogService`                                                                                                                                                                                                                                                                                                                                                 |
| **Preferencias**   | `preferences/` | `WidgetPreferencesService` (rol y usuario)                                                                                                                                                                                                                                                                                                                                                            |
| **Analítica**      | `analytics/`   | `PropellantChargeService`, `VelocityUniformityService`                                                                                                                                                                                                                                                                                                                                                |
| **Planificación**  | `planning/`    | `PlanningMunitionOptionsService`, `PlanningFuseService`, `WarehouseCatalogService`                                                                                                                                                                                                                                                                                                                    |
| **Shared**         | `shared/`      | `execution-endpoints.ts` (constructores puros de URL), `resource-await.ts` (`awaitResourceValue`)                                                                                                                                                                                                                                                                                                     |

### 2. Reglas Mandatorias para Nuevos Widgets y Servicios

1. **PROHIBIDO Inyectar `ExecutionService`:**
   Todo nuevo widget, diálogo o feature store DEBE inyectar directamente el servicio de dominio específico:
   ```typescript
   // ✅ CORRECTO
   readonly #velocityService = inject(ShotVelocitiesService);
   readonly #equipmentService = inject(EquipmentSelectionService);

   // ❌ PROHIBIDO
   readonly #executionService = inject(ExecutionService);
   ```
2. **PROHIBIDO Añadir Métodos a `ExecutionService`:**
   Toda nueva funcionalidad de acceso a datos de ejecución debe crearse en su propio servicio bajo `data-access/execution/<familia>/`.
3. **Constructores Puros de URL:**
   Usar `executionTrialUrl` de `data-access/execution/shared/execution-endpoints.ts` en lugar de templates de string manuales `${executionUrl}/...`.
4. **Fetch Imperativo con `awaitResourceValue`:**
   Para resolver carreras y sincronizar datos de disparo en `onDisparoSelected`, usar `awaitResourceValue(this.#fetchResource, this.#injector)`.
5. **CQS Estricto (ADR-020):**
   - Lecturas (GET): `httpResource` reactivo + trigger signal privado.
   - Mutaciones (PUT/POST): `HttpClient` + `firstValueFrom` retornando `Promise<T>`.
6. **Modelos en `execution/models/`:**
   Los DTOs y tipos de datos se declaran en `libs/domain/trial/execution/src/lib/execution/models/*.models.ts` y se exportan por `models/index.ts`.
7. **Exportación Canónica:**
   Todo servicio debe ser exportado en `libs/domain/trial/execution/src/lib/data-access/index.ts` y en `libs/domain/trial/execution/src/index.ts`.
8. **Pruebas (Vitest + ATL):**
   En los tests unitarios (`.spec.ts`), proveer y mockear el servicio específico (`Shot*Service`, `EquipmentSelectionService`), NUNCA `ExecutionService`.
