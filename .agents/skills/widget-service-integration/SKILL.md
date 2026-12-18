---
name: widget-service-integration
version: 1.6.1
last-updated: 2026-12-18
description: Integrates INTAQALAB execution widgets with APIs and stores, including series and shot selectors and load/save flows.
argument-hint: "Número de widget y nombre (ej: '20 — Munition Introduction'). Opcionalmente, ruta del JSON de Swagger."
tools: [read, edit, search, execute, todo, agent]
---

# Widget Service Integration — Intaqalab Standard

## Cuándo activarla y con qué combinarla

Actívala al crear/modificar widget de ejecución que lee o guarda API, mapea DTOs, cambia selección/tab, conserva borradores, agrega mocks o corrige persistencia. Antes de implementar, lee [`docs/EXECUTION_WIDGETS_HANDOVER.md`](../../../docs/EXECUTION_WIDGETS_HANDOVER.md) y skill `execution-domain-expert`.

- Si cambia SignalStore: combinar con `signalstore-expert`.
- Si cambia HTTP/query trigger: combinar con `signal-trigger-pattern`.
- Si cambia UI/load/error/i18n/números: combinar con `ui-design-engineer`, `view-state-pattern`, `i18n-expert` o `numeric-input-constraints` según alcance.
- Si cambia contrato OpenAPI/mock/tests: añadir `swagger-api-architect`, `mock-server-expert` o `angular-testing-expert` según alcance.
- Si cambia lifecycle/read-only: ADR-032 manda; nunca derivar policy desde labels ni resolverla solo en template.

Prompt mínimo válido: `Widget 20: agrega campo de acondicionamiento`. Investigar contrato, hermanos, store, mapper, mocks y tests antes de pedir más detalle.

Patrón canónico para conectar un widget del execution grid a sus endpoints GET y PUT de la API.
Referencia de producción: **Widget 20 — `MunitionIntroduction`**.

> [!IMPORTANT]
>
> - **Lee la skill `execution-domain-expert`** antes de empezar para dominar la arquitectura del grid y ADR-025.
> - **Lee `signal-trigger-pattern`** para el patrón `httpResource` + trigger privado en lecturas.
> - **Separación CQS (ADR-020):** `httpResource` solo para queries (GET); `HttpClient` directo para mutaciones (PUT/POST).
> - **Descomposición de Servicios (ADR-025):** `ExecutionService` está `@deprecated` (fachada temporal con 0 consumidores en producción). **PROHIBIDO** inyectarlo o añadirle métodos. Todo acceso a datos de disparo pertenece a servicios dedicados en `libs/domain/trial/execution/src/lib/data-access/execution/shot/` (`ShotVelocitiesService`, `ShotMunitionService`, etc.), exportados en `data-access/index.ts`.
> - **URLs y Await Puros:** Construir URLs con `executionTrialUrl` (`data-access/execution/shared/execution-endpoints.ts`) y fetch imperativo con `awaitResourceValue` (`data-access/execution/shared/resource-await.ts`).
> - **PROHIBIDO EL USO DE `any` y `!`:** Todo debe estar tipado estrictamente con enums (`DistanceUnitEnum`, `TimeUnitEnum`). Prohibido `as any` o non-null assertions (`!`).
> - **Ciclo de vida:** Antes de decidir comportamiento por estado, consultar [ADR-032](../../../docs/adrs/032-trial-execution-lifecycle.md). Separar `TrialStatus`, estado runtime `/execution/state` y progreso por disparo; no inferir permisos desde etiquetas.

---

## 🗺️ Rutas Clave

| Artefacto                     | Ruta                                                                   |
| ----------------------------- | ---------------------------------------------------------------------- |
| Swagger API                   | `apis/execution-api.json`                                              |
| Domain Data-Access Services   | `libs/domain/trial/execution/src/lib/data-access/execution/`           |
| Shot Services                 | `libs/domain/trial/execution/src/lib/data-access/execution/shot/`      |
| Data-Access Index             | `libs/domain/trial/execution/src/lib/data-access/index.ts`             |
| ExecutionService (DEPRECATED) | `libs/domain/trial/execution/src/lib/services/execution.service.ts`    |
| ExecutionStore                | `libs/domain/trial/execution/src/lib/+state/execution.store.ts`        |
| State models                  | `libs/domain/trial/execution/src/lib/+state/execution-state.models.ts` |
| Modelos de dominio            | `libs/domain/trial/execution/src/lib/execution/models/`                |
| Widget dir                    | `libs/domain/trial/execution/src/lib/execution/widgets/<widget-name>/` |
| Mock server store             | `mocks/src/fixtures/execution/execution-store.ts`                      |
| Mock fixture JSON             | `mocks/src/fixtures/execution/<fixture-name>.json`                     |
| Mock routes                   | `mocks/src/routes/execution/`                                          |
| i18n ES                       | `apps/intaqalab/public/i18n/es.json`                                   |

---

## 🕒 Date-Time Wire Contract (Frontend ↔ Backend)

- Date-time fields sent in API mutations MUST use UTC ISO-8601 `YYYY-MM-DDTHH:mm:ssZ`, without milliseconds.
- `datetime-local` inputs hold local wall time, not UTC. Use `step="1"` to preserve seconds, convert local values with `new Date(value).toISOString().replace(/\.\d{3}Z$/, 'Z')` at the mapper boundary, and hydrate inputs by converting the API instant to local date/time fields.
- Never send raw `datetime-local` values, truncate seconds before a PUT, or append `Z` without converting the timezone. Keep date-only fields date-only.
- Apply same contract to regular and bulk mutations. For Munition Introduction, reuse `toDateTimeLocalInput()` and `toUtcIsoDateTime()` from `munition-introduction.mapper.ts` for Pesos and Acondicionamiento tabs and `MassiveConfigDialog`.

---

## 📋 Checklist de Implementación Progresiva

Sigue cada paso consultando su guía de referencia correspondiente:

- [ ] **Paso 0 — Verificar datos de planificación/almacén por disparo (ADR-019)**: Si el widget requiere munición o componentes planificados, consulta [references/07-domain-integration.md](references/07-domain-integration.md).
- [ ] **Paso 1 — Leer Swagger e identificar endpoints**: Localiza `GET` y `PUT` de serie/disparo en `apis/execution-api.json`. Guía: [references/01-service-and-models.md](references/01-service-and-models.md).
- [ ] **Paso 2 — Modelos TypeScript de Request/Response**: Define DTOs en `execution/models/<widget-resource>.models.ts` y expórtalos en `execution/models/index.ts`. Guía: [references/01-service-and-models.md](references/01-service-and-models.md).
- [ ] **Paso 3 — Servicio de Dominio en `data-access/execution/` (ADR-025)**: Crear o extender `shot/shot-<resource>.service.ts` con `@Service()`, URLs puras (`executionTrialUrl`), `httpResource` + `ctx.chain()` para GET dependientes, `awaitResourceValue` para fetch imperativo, y `HttpClient` + `firstValueFrom` para PUT (ADR-020). Re-exportar en `data-access/index.ts`. PROHIBIDO añadir métodos a `ExecutionService`. Guía: [references/01-service-and-models.md](references/01-service-and-models.md).
- [ ] **Paso 4 — Feature Store NgRx**: Define estados en `execution-state.models.ts` y crea `features/with-<widget>.ts` (usando `withProps()` / `withLinkedState()` cuando proceda). Guía: [references/02-feature-store.md](references/02-feature-store.md).
- [ ] **Paso 5 — Mapper bidireccional**: Crea `<widget>.mapper.ts` resolviendo IDs Calibry (número ↔ string UI). Guía: [references/03-bidirectional-mapper.md](references/03-bidirectional-mapper.md).
- [ ] **Paso 6 — Widget Padre**: Extiende `BaseFormWidgetComponent`, usa `TranslatePipe` (nunca `TranslateModule` ni `ChangeDetectionStrategy.OnPush`), inyecta el servicio de dominio específico (`Shot<Resource>Service`), implementa `saveForm()`, selection guard y dirty tracking compuesto. Si necesita refresco por `GET /state.updatedAt`, observa `store.executionState()` en effect, omite primera emisión, protege respuesta por trial/selección y fusiona solo campos remotos autorizados; no resetees formulario completo en refrescos parciales. Guía: [references/04-parent-widget-and-tabs.md](references/04-parent-widget-and-tabs.md).
- **Permisos por estado (obligatorio):** Usa `resolveTrialExecutionCapabilities` como política global y `injectShotFormLock` para restricciones del disparo. `executionCapabilities().isReadOnly` bloquea todos los controles de edición, handlers mutadores y guardado, independientemente de serie/disparo seleccionado; prevalece sobre locks de disparo/históricos. No dupliques allow-lists globales en widgets. Ver matriz canónica en [ADR-032](../../../docs/adrs/032-trial-execution-lifecycle.md).
- **Widget W3 — consulta y acciones:** Permite selector de serie/disparo para consulta en `IN_PROGRESS`, `PLANNED`, `EXECUTED`, `CLOSED` y `UNDER_REVIEW`. El botón de confirmar selección solo se habilita en `IN_PROGRESS` y `PLANNED`. Disparar requiere `canFireShot`, runtime activo y readiness completo; en cualquier otro estado queda deshabilitado.
- [ ] **Paso 7 — Tabs Hijas**: Implementa contrato `{ isDirty, isValid, getFormUpdates(), applyData(), save(), reset() }` con `createDirtyTracker`; añade `createDirtyFlag()` solo para intención explícita de persistencia que no puede inferirse comparando valores. Limpia bandera solo tras guardar correctamente o reset explícito. Guía: [references/04-parent-widget-and-tabs.md](references/04-parent-widget-and-tabs.md).
- [ ] **Paso 8 — Mocks Express Coherentes**: Actualiza fixtures JSON y rutas en mock server aceptando estados `['PENDING', 'ACTIVE', 'FIRED']`. Guía: [references/05-mock-server-fixtures.md](references/05-mock-server-fixtures.md).
- [ ] **Paso 9 — Tests Vitest + ATL**: Verifica el widget padre con testing harness usando `provideTranslateService()`, cero `NoopAnimationsModule`/`provideNoopAnimations()`, y mockeando `Shot<Resource>Service` (NUNCA `ExecutionService`). Prueba estados globales read-only con y sin disparo seleccionado, además de los locks de disparo/histórico. En W3, prueba selectors browse-only para los estados documentados, botones de selección/fuego y `canRegisterNewShots`. Guía: [references/06-vitest-testing.md](references/06-vitest-testing.md).

---

## 🎨 Feedback de estado Calibry en outputs readonly (ADR-033)

- Si el widget muestra salidas readonly calculadas por Calibry: expón `calibryStatus` (`computed`) desde el store y aplica `[intaCalibryStatus]` al `mat-form-field` de cada salida.
- Sin estado ⇒ sin estilo. Refrescos parciales conservan `calibryCalculation`; no lo pongas a `undefined`.
- No añadas switches de clases de borde por widget; los colores están en `_utilities.scss`.

## 🚫 Anti-patrones Críticos

| ❌ NUNCA                                                          | ✅ SIEMPRE                                                                             |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `inject(ExecutionService)` o añadir métodos a `ExecutionService`  | Inyectar servicio específico (`Shot<Family>Service`) desde `data-access`               |
| Construir URLs con strings manuales (`${executionUrl}/...`)       | Usar `executionTrialUrl` de `data-access/execution/shared/execution-endpoints`         |
| `TestBed.inject(ExecutionService)` en specs de widgets o features | Mockear e inyectar el servicio específico (`Shot<Family>Service`)                      |
| `override ngOnInit()` en el widget padre                          | `BaseFormWidgetComponent.ngOnInit()` ya registra la instancia                          |
| `effect(() => signal.set(...))` sin `untracked()`                 | `effect(() => { untracked(() => signal.set(...)) })`                                   |
| `applyData()` sin `#dirtyTracker.syncSnapshot()`                  | Sincronizar snapshot al final de `applyData()` (evita dirty espurio)                   |
| `save()` en tab sin `#dirtyTracker.syncSnapshot()`                | Sincronizar snapshot al final de `save()`                                              |
| Usar solo `createDirtyFlag()` para detectar cambios de valores    | `createDirtyTracker()` para cambios; `createDirtyFlag()` solo para intención explícita |
| `resetForm()` tras cada cambio de `updatedAt`                     | Re-fetch con selection guard y merge del slice remoto que debe actualizarse            |
| Fixture JSON con IDs de balanza/cámara desconocidos               | Usar `21031`/`21032`/`21045`/`21046` según el mapeo bidireccional                      |
| Mock PUT que rechaza status `PENDING`                             | Aceptar `['PENDING', 'ACTIVE', 'FIRED']`                                               |
| `isDirty` basado en los selectores de serie/disparo               | `isDirty` = OR de los `isDirty()` de las tabs de datos                                 |
| `this.#service.fetch<Resource>()` directo en constructor          | Usar `effect()` con `#lastLoadedActiveSelection` para idempotencia                     |
| Opciones del store con IDs numéricos                              | Opciones con strings descriptivos (`'bal-01'`); mapper hace la conversión              |
| Tabs con `@if`/`@switch`                                          | Tabs con `[class.hidden]` para preservar el estado interno                             |

---

## 🔄 Flujo E2E Sintético

```
[Usuario selecciona disparo] → onDisparoSelected() → Shot<Resource>Service.fetch<Resource>()
   ↓
#applyRemoteShotData(response) → mapper.mapRemoteToState() → tabs.applyData() + syncSnapshot()
   ↓
[Usuario edita campos en tabs] → isDirty() === true → WidgetStateService detecta widget dirty
   ↓
[Usuario pulsa Guardar] → saveAllDirtyForms() → <Widget>.saveForm()
   ↓
mapper.mapStateToRequest() → Shot<Resource>Service.update<Resource>() (PUT) → tabs.save() + syncSnapshot()
```

### Refresco por `GET /state.updatedAt`

- `ExecutionStore.executionState()` compara por `updatedAt`; obsérvalo desde widget solo si ese widget requiere reacción adicional al refresh del estado.
- Guarda la primera versión como baseline. Cambios posteriores del mismo trial refrescan el shot actualmente seleccionado; selección cambiada sigue por flujo normal de carga completa.
- Usa el servicio GET existente, descarta respuesta si trial/serie/disparo cambiaron y evita respuestas antiguas cuando hay otra carga activa.
- Refresco parcial: fusiona solo los datos derivados de ese proceso. Ejemplo JLT MAO: reemplaza `calibryResult` y `calibryCalculation` (estado/error visibles), conserva `jltMaoData`, señales editables, snapshot y dirty state. No llames `resetForm()` ni `applyShotJltMaoResponse()` para esta ruta.
