# Guía de relevo: ejecución, widgets y estados

Guía de entrada para mantener `libs/domain/trial/execution`. Describe dónde mirar, qué skill activar y qué límites no romper. Si prompt solo nombra widget y cambio, agente debe completar investigación desde código, API, ADR y tests antes de implementar; pedir aclaración solo si contrato o comportamiento de producto queda realmente indeterminado.

**Actualizada:** 2026-12-18. **Fuente de permisos:** [ADR-032](adrs/032-trial-execution-lifecycle.md). Catálogo funcional de widgets: [WIDGET_SYSTEM.md](WIDGET_SYSTEM.md).

## Empezar cambio con poco contexto

1. Identificar widget por nombre/ID en `docs/WIDGET_SYSTEM.md`; localizarlo en `execution/widgets/` y `execution/utils/inject-widgets.ts`.
2. Consultar ADR-032 antes de tocar estado de prueba, permisos, navegación, disparo o read-only. Mantener separado estado global, runtime y progreso por disparo.
3. Seguir flujo real con CodeGraph desde componente/store/servicio y revisar tests vecinos. No reconstruir arquitectura desde nombres o snippets antiguos.
4. Consultar OpenAPI relevante en `apis/`; código implementa contrato, no lo inventa. Reutilizar modelo/helper/servicio compartido antes de crear otro.
5. Aplicar skill principal y skills complementarias de la tabla. Ejecutar tests focalizados, lint y checks que correspondan; actualizar ADR/docs si cambia contrato o regla arquitectónica.

## Qué skill usar

| Lo que se quiere cambiar                                                                                          | Skill principal                        | Añadir cuando aplique                                                                                                                            |
| ----------------------------------------------------------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Comportamiento del dominio de ejecución, selector de serie/disparo, locks, refresco, estado actual o flujo widget | `execution-domain-expert`              | `widget-service-integration` si hay API/datos; `angular-testing-expert` para cobertura                                                           |
| Crear o conectar widget a GET/PUT, mapper, selección, tabs, dirty state, mocks o persistencia                     | `widget-service-integration`           | `execution-domain-expert` siempre; `signal-trigger-pattern` para HTTP; `signalstore-expert` si cambia store; `mock-server-expert` si cambia mock |
| Modificar política global, fases, permisos, read-only, botones de W3 o transición                                 | `execution-domain-expert`              | Leer ADR-032 primero; `widget-service-integration` si toca componente/API; `angular-testing-expert` para matriz de estados                       |
| Crear/refactorizar SignalStore o estado compartido                                                                | `signalstore-expert`                   | `execution-domain-expert`; `signal-trigger-pattern` para recursos HTTP                                                                           |
| Layout, controles, accesibilidad, estados visuales o widget grid                                                  | `ui-design-engineer`                   | `view-state-pattern` si carga datos; `i18n-expert` para textos; `numeric-input-constraints` para números/unidades                                |
| Loading/error/success de una vista que carga remoto                                                               | `view-state-pattern`                   | `ui-design-engineer`; conservar estado de formulario y controles de navegación durante carga cuando corresponda                                  |
| Planning/Almacén por disparo, opciones o normalización compartida                                                 | `execution-domain-expert`              | `widget-service-integration`; `planning-specialist` si cambia el contrato/capa de Planning; respetar ADR-017/019                                 |
| Modelo/endpoint nuevo o cambio de contrato OpenAPI                                                                | `swagger-api-architect`                | `widget-service-integration`, `signal-trigger-pattern`, `mock-server-expert`, `angular-testing-expert`                                           |
| Traducciones ES/EN/DE o formato numérico por locale                                                               | `i18n-expert`                          | `numeric-input-constraints` para decimal, precisión o unidades                                                                                   |
| Input decimal, conversión, precisión, unidades o payload numérico                                                 | `numeric-input-constraints`            | `ui-design-engineer`; `angular-testing-expert`                                                                                                   |
| Estado visual de cálculo Calibry en salida readonly                                                               | `execution-domain-expert`              | Leer ADR-033; `ui-design-engineer`; `angular-testing-expert`                                                                                     |
| Gráfica de ejecución                                                                                              | `chartjs-expert`                       | `execution-domain-expert`; `ui-design-engineer`; `angular-testing-expert`                                                                        |
| Dialog de confirmación, edición o configuración masiva                                                            | `dialog-patterns`                      | `widget-service-integration` si persiste datos; `i18n-expert`; `angular-testing-expert`                                                          |
| Pruebas de widget, store, servicio, harness o regresión                                                           | `angular-testing-expert`               | Skill de dominio del área cambiada                                                                                                               |
| Añadir mock endpoint/fixture                                                                                      | `mock-server-expert`                   | `swagger-api-architect` si deriva de OpenAPI; `widget-service-integration`                                                                       |
| Crear biblioteca/componente/servicio mediante Nx                                                                  | `nx-generator-expert` antes de generar | `nx-workspace` para proyectos/targets; después skills del dominio                                                                                |

**Regla de composición:** una skill principal define flujo; skills complementarias cubren solo su dimensión. Para cambio de widget con API, ruta mínima es `execution-domain-expert` + `widget-service-integration`; añadir `signalstore-expert`, `i18n-expert`, `numeric-input-constraints`, `view-state-pattern` o pruebas según superficie tocada.

## Mapa del sistema

```text
Execution shell
  ├─ ExecutionPageFacade / ExecutionStore
  ├─ WidgetStateService ── registra instancias y coordina dirty/save
  └─ ExecutionGrid ── injectWidgetCatalog() resuelve tipo → componente
       └─ widget (normalmente BaseFormWidgetComponent)
            ├─ ExecutionStore (estado de dominio compartido)
            ├─ data-access/execution/<familia> (API de ejecución)
            └─ @intaqalab/data-access-planning (lecturas de Planning)
```

Rutas de referencia:

- Grid y shell: `libs/domain/trial/execution/src/lib/execution/components/execution/`
- Lista de opciones del panel: `execution/utils/inject-widgets.ts` (`injectWidgets`, `injectWidgetCatalog`)
- IDs / metadata: `execution/models/widget-id.enum.ts`, `execution/models/widget-registry.ts`
- Estado global: `libs/domain/trial/execution/src/lib/+state/execution.store.ts` y `+state/features/`
- Servicio base del grid: `execution/widgets/base-widget.component.ts`, `execution/services/widget-state.service.ts`
- API granular: `libs/domain/trial/execution/src/lib/data-access/execution/{shot,state,readiness,equipment,preferences,analytics,planning}/`
- Modelos API de ejecución: `execution/models/*.models.ts`
- Política: `+state/policies/trial-execution-policy.ts`, `execution/widgets/utils/shot-form-lock.ts`

`ExecutionService` está `@deprecated`; es fachada temporal. No inyectar ni añadir métodos nuevos. Servicios granulares son punto de extensión (ADR-025).

### Registro de widget nuevo

La vista ya no mantiene `@switch` manual por widget. `ExecutionGrid` resuelve componente con `injectWidgetCatalog()` y `NgComponentOutlet`. Para añadir entrada, revisar y actualizar de forma coherente:

1. `WidgetId` en `execution/models/widget-id.enum.ts`.
2. Metadata visible/default en `execution/models/widget-registry.ts`.
3. Catálogo tipo→componente y metadata funcional en `execution/utils/inject-widgets.ts`.
4. Estado/feature de `ExecutionStore` solo si widget posee estado compartido; agregar feature a `execution.store.ts`.
5. Traducciones ES/EN/DE y tests de catálogo, store, componente y flujo integrado que corresponda.
6. Configuración de perfiles/defaults solo si comportamiento actual requiere perfil; no duplicar `techProfile` ni añadir archivos por reflejo.

Verificar inputs que entrega `ExecutionGrid.resolveInputs()` (actualmente `widgetId`; preparación técnica además recibe perfil). Widgets con formulario extienden `BaseFormWidgetComponent`; no sobrescribir su registro de ciclo de vida sin causa probada.

## Estados: cuatro alcances distintos

No usar una palabra «estado» para modelar cuatro dominios distintos:

| Alcance             | Fuente                                | Ejemplos                                                    | Uso                                     |
| ------------------- | ------------------------------------- | ----------------------------------------------------------- | --------------------------------------- |
| Prueba global       | `TrialStatus`                         | `PLANNED`, `IN_PROGRESS`, `EXECUTED`, `ANALYZING`, `CLOSED` | Capacidades globales y ciclo de vida    |
| Ejecución runtime   | `/execution/state`, `ExecutionStatus` | `ACTIVE`, `PAUSED`, `IN_PROGRESS`                           | Runtime y operaciones de ejecución      |
| Progreso de disparo | `/execution/progress`                 | `PENDING`, `ACTIVE`, `FIRED`                                | Estado del disparo seleccionado         |
| Cálculo Calibry     | `calibryCalculation.status`           | `NO_DATA`, `PENDING`, `CALCULATING`, `UP_TO_DATE`, `ERROR`  | Frescura/error de resultados calculados |

ADR-032 define significados y matriz vigente. Usar `resolveTrialExecutionCapabilities`; no crear allow-lists locales, inferir permisos desde texto traducido ni equiparar `PAUSED` runtime con `TrialStatus`. `isReadOnly` bloquea todo widget incluso sin disparo seleccionado; combinar con helper de lock de disparo. Consulta/browse no equivale a editar.

W3 es especial: consulta de disparos disponible para `IN_PROGRESS`, `PLANNED`, `EXECUTED`, `CLOSED`, `UNDER_REVIEW`; confirmar selección solo `IN_PROGRESS` y `PLANNED`; disparar exige `canFireShot`, runtime activo y readiness completo. Matriz completa y pruebas normativas: ADR-032.

Estado de carga/error HTTP tampoco es estado de prueba. `Loading/Error/Success` controla la región con datos remotos. No esconder navegación, datos editables o borradores innecesariamente durante refresco parcial. Estado previo no disponible se representa según contrato del recurso, no como status de dominio.

## Contrato de widget editable

- `BaseFormWidgetComponent` registra/desregistra `FormWidget` con `WidgetStateService`.
- `formState()` expone `widgetId`, `dirty`, `touched`, `valid`, `hasChanges`; shell coordina guardado y no widget-local save button para el grid.
- Dirty se calcula por valor persistible con `createDirtyTracker` + `deepEqual`; excluye serie/disparo. `createDirtyFlag()` solo cubre intención explícita no inferible por valor. Sincronizar baseline tras GET/reset/save exitoso; no marcar clean al fallar (ADR-011).
- `FormTouchDirective` (`intaFormTouch`) refleja interacción humana; patch del GET no cuenta como touch.
- Selección de serie/disparo usa `buildDisparoOptions` dentro de `computed`; no usar fallback reactivo al primer disparo. Guardar contra respuestas stale con `createSelectionGuard` o patrón equivalente ya existente.
- Status mostrado para disparo deriva de `executionProgress` con la serie y disparo actuales; `ACTIVE` → `EN_CURSO`, `PENDING` → `PENDIENTE`, `FIRED` → `EJECUTADA`. Fallback local solo cuando no exista entrada de progreso.
- Refresco por `updatedAt` solo si widget lo requiere. Capturar trial/selección/request; refrescar slice remoto autorizado. No resetear formulario completo ante refresh parcial ni sobrescribir drafts/dirty baseline.
- Guardar espera Promise HTTP; mutaciones solo `HttpClient` + `firstValueFrom`. `WidgetStateService.saveAllDirtyForms()` dispara guardados concurrentes con `Promise.all`; cada write debe ser independiente. No fire-and-forget.
- Los widgets autónomos declaran `autonomousWidgetType` y usan registro de `BaseFormWidgetComponent`; no añadir polling duplicado.

## Fronteras de datos y estado visual

- GET de ejecución: `httpResource` + trigger privado, dentro de servicio granular. PUT/POST/PATCH/DELETE: `HttpClient` + `firstValueFrom` (ADR-020).
- URL ejecución: `executionTrialUrl` en `data-access/execution/shared/execution-endpoints.ts`; fetch imperativo de resource: `awaitResourceValue`.
- Lecturas `/planning/...`: prohibidas dentro de ejecución. Usar `@intaqalab/data-access-planning`, `PlanningTrialContextService`, `injectTrialShots()`, `formatShotLabel()` y selectores existentes (ADR-017).
- Datos de Planning o almacén por disparo: reutilizar handles `inject*` en `data-access/`; no copiar query, normalizador ni parsing en widget (ADR-019).
- Salidas Calibry readonly: `[intaCalibryStatus]` en `mat-form-field`; exponer computed status; estilos compartidos únicamente en theme. Sin status => estilo Material por defecto (ADR-033). Estado Calibry no concede ni revoca permisos de prueba.
- Loading/error/success remoto: `view-state-pattern`; usar mensajes i18n y UI accesible. Para un GET de shot, limitar skeleton/error a sección afectada y preservar navegación/drafts si contrato lo permite.
- Observaciones: `<textarea>` de ejecución debe incluir `!resize-none`.

## Secuencia de implementación y verificación

1. Encontrar caso equivalente del mismo dominio; comprobar si servicio/helper ya existe.
2. Si cambia comportamiento por estado, escribir primero casos de permiso usando ADR-032 y policy real.
3. Para endpoint, verificar operación/DTO en `apis/execution-api.json`; ubicar modelo, servicio, mapper, store y fixture en capas existentes.
4. Implementar permisos en template, handlers y save path con la misma política; controles de consulta pueden seguir habilitados cuando corresponda.
5. Cubrir al menos carga, éxito, error/reintento (si remoto), dirty/reset/save/fallo, cambio rápido de selección y estados/locks afectados.
6. Ejecutar targets Nx descubiertos con `npx nx show project execution --json`; normalmente `npx nx test execution --run <spec>` y `npx nx lint execution`.
7. Si afecta Planning, correr `npm run check:planning-urls`. Si toca skills/AGENTS, correr `npm run agents:check`, `npm run agents:status` y `git diff --check`.
8. Cambios a contrato semántico/política requieren ADR y actualización de guías/skills afectados. Si solo cambia una vista, no crear ADR por trámite.

## Índice de decisiones

| Tema                              | Referencia canónica                                                 |
| --------------------------------- | ------------------------------------------------------------------- |
| Dirty/touched/anti-race en widget | [ADR-011](adrs/011-widget-dirty-touched-value-based-tracking.md)    |
| Lecturas Planning                 | ADR-017 (ver AGENTS.md y capa `data-access-planning`)               |
| Planning/Almacén por disparo      | [ADR-019](adrs/019-execution-shot-scoped-read-helpers.md)           |
| GET vs mutaciones                 | [ADR-020](adrs/020-httpclient-for-mutations-in-execution-domain.md) |
| Escritura previa a ejecución      | [ADR-031](adrs/031-pre-execution-widget-data-entry.md)              |
| Fases, alcances y capacidades     | [ADR-032](adrs/032-trial-execution-lifecycle.md)                    |
| Feedback de cálculo Calibry       | [ADR-033](adrs/033-calibry-calculation-status-feedback.md)          |
| Arquitectura/catálogo detallado   | [Sistema de widgets](WIDGET_SYSTEM.md)                              |
