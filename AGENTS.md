<!-- nx configuration start-->
<!-- Leave the start & end comments to automatically receive updates. -->

# General Guidelines for working with Nx

- For navigating/exploring the workspace, invoke the `nx-workspace` skill first - it has patterns for querying projects, targets, and dependencies
- When running tasks (for example build, lint, test, e2e, etc.), always prefer running the task through `nx` (i.e. `npx nx run`, `npm exec nx test`) instead of using the underlying tooling directly or using pnpm (this project uses `npm` / `npx`).
- Prefix nx commands with `npx` or `npm exec` (e.g., `npx nx test execution`, `npm exec nx test <project>`). NEVER use `pnpm` (fails with `EPERM` / `configured to use npm`).
- Nx project names match exact `name` in `project.json` or `nx show projects` output (e.g., `execution` instead of import path `domain-trial-execution`). Run `npx nx show projects` or `npx nx show project <name>` to inspect exact names and configurations.
- You have access to the Nx MCP server and its tools, use them to help the user
- NEVER guess CLI flags - always check nx_docs or `--help` first when unsure
- **Inferred Targets (Nx 24+ / Project Crystal):** `lint` and `test` targets are inferred by `@nx/eslint/plugin` and `@nx/vitest`. NEVER manually declare `lint` or `test` executors in `project.json`. Always run `npx nx show project <name> --json` to inspect full resolved targets.
- **Vite 8 & Vitest 5 Standards:** Library `vite.config.mts` must use `resolve: { tsconfigPaths: true }` and `plugins: [angular({ tsconfig: './tsconfig.spec.json' })]` (no `nxViteTsPaths()` or `nxCopyAssetsPlugin`). Workspace test suite is tracked in `vitest.config.ts` (`projects` array; `vitest.workspace.ts` is obsolete). Workspace root `devDependencies` requires `@oxc-project/runtime` for Vitest Analog/OXC runtime helpers.
- **Execution & Output:** Nx 24 defaults to `static-failures-only` in CI/non-interactive. If unix socket issues occur in sandboxes, use `NX_DAEMON=false`. Granular migrations run with `npx nx migrate --run-migration=<pkg:name>`.

## Scaffolding & Generators

- For scaffolding tasks (creating apps, libs, project structure, setup), ALWAYS invoke the `nx-generator-expert` skill FIRST before exploring or calling MCP tools

## When to use nx_docs

- USE for: advanced config options, unfamiliar flags, migration guides, plugin configuration, edge cases
- DON'T USE for: basic generator syntax (`nx g @nx/react:app`), standard commands, things you already know
- The `nx-generator-expert` skill handles generator discovery internally - don't call nx_docs just to look up generator syntax

<!-- nx configuration end-->

---

# 🪨 Caveman Mode & Token Efficiency (Mandatory)

- **ALWAYS initialize and respond in Caveman Mode (Intensity: `full` or `ultra`) by default.**
- **Prose constraint:** Drop articles (a/an/the), pleasantries, hedging, and filler. Use concise fragments.
- **Technical precision:** Keep all code, terminal commands, function names, and literal errors 100% exact and uncompressed.
- **Turn off only if:** The user explicitly requests `"stop caveman"` or `"normal mode"`.

---

# ⚙️ System Configuration & Execution Rules

- **Comments & Encoding:** Strict **UTF-8** format for all code and docs (accent marks, ñ, special chars).
- **Auto-Load Rules & Skills:** Antigravity, Claude Code, GitHub Copilot, and Cursor implicitly follow all instructions in `AGENTS.md` and dynamically load skills from `.agents/skills/`.
- **Definition of Done:** Zero lint errors, passing Vitest unit tests (`npx nx test <project>`), and zero broken imports.

## 📦 Versioning & Skills Registry (SemVer)

- **Independent SemVer:** `AGENTS.md` and all skills in `.agents/skills/*/SKILL.md` follow independent Semantic Versioning (`MAJOR.MINOR.PATCH`).
- **Single Source of Truth:** `.agents/skills/` is the canonical source of truth. `.claude/skills/` is mirrored via `npm run agents:sync`.
- **Central Manifest:** `.agents/versions.json` tracks versions, paths, descriptions, and deterministic SHA-256 tree checksums.
- **Changelog:** All updates are logged in `.agents/CHANGELOG.md` following [Keep a Changelog](https://keepachangelog.com/).
- **CLI Commands:**
  - `npm run agents:status`: View versions, dates, and sync/dirty status.
  - `npm run agents:check`: Validate SemVer, frontmatter schemas, and verify no unversioned changes exist (CI / pre-commit).
  - `npm run agents:bump <target> [patch|minor|major] -- --msg "..."`: Bump version, update manifest/frontmatter, add changelog entry, and sync. Target can be `<skill-name>`, `agents`, or `all`.
  - `npm run agents:sync`: Mirror `.agents/skills/` to `.claude/skills/`.

## 🧠 Persistent Execution Memory (`TASK.md` Protocol, ADR-023)

- **Repository as System of Record:** Multi-step tasks (>2 steps or spanning multiple files) MUST track state in `.agents/TASK.md` (instantiated from `.agents/TASK.template.md`).
- **Resilience across Resets:** Upon session start or context compaction, if `.agents/TASK.md` exists with status `IN_PROGRESS`, resume from the first incomplete step without prompting.
- **Atomic Progress:** Mark items `[x]` as they pass verification. Record technical findings in `.agents/TASK.md` instead of verbose chat logs.

## 🛡️ Sensor Feedback & Context Sharding (ADR-024)

- **Fast Incremental Sensor:** During active code iterations, run `bash tools/verify/verify.sh --project <name> --no-i18n` for sub-second verification. Run full `bash tools/verify/verify.sh` before closing task.
- **CLI Output Compression:** Prefer `rtk` (or `repowise distill`) for terminal commands to filter out 90% of noise and surface errors first.
- **Context Sharding (No Raw API Dumps):** 🚫 PROHIBITED reading full OpenAPI specs (`apis/*-api.json` > 500 lines) into primary context. Delegate exploration to ephemeral read-only subagents (`research` or python scripts), returning only compressed DTO/endpoint summaries (~50-100 tokens).

---

# 🤖 Central AI Orchestrator Routing

Route tasks to specialized skills in `.agents/skills/`:

- **Signals Audit / Modernization:** `angular-architect`
- **Vitest & ATL Testing:** `angular-testing-expert`
- **Swagger / OpenAPI Integration:** `swagger-api-architect`
- **Chart.js v4 Visualizations:** `chartjs-expert`
- **UI Layout, Tailwind & A11y:** `ui-design-engineer`
- **Execution widgets / status changes:** Start with [`docs/EXECUTION_WIDGETS_HANDOVER.md`](docs/EXECUTION_WIDGETS_HANDOVER.md) for skill routing and workflow; use `execution-domain-expert` as domain lead. Add `widget-service-integration` for API/data/persistence, `ui-design-engineer` for UI, and other specialists only for touched concerns.
- **i18n & Translations (`es/en/de`):** `i18n-expert`
- **Express Mock Server & Fixtures:** `mock-server-expert`
- **NgRx SignalStore:** `signalstore-expert`
- **Nx Scaffolding & CLI (`nx generate`):** `nx-generator-expert`
- **Data Fetching (`httpResource`) & Mutations (`HttpClient`):** `signal-trigger-pattern`
- **Numeric Constraints & Directives:** `numeric-input-constraints`
- **3-State Views (Skeleton):** `view-state-pattern`
- **Trial Planning Domain:** `planning-specialist`
- **Trial Execution Domain:** `execution-domain-expert`
- **Planning data read layer (`@intaqalab/data-access-planning`, ADR-017):** `execution-domain-expert` / `planning-specialist`
- **Execution Shot-Scoped Read Helpers (`libs/domain/trial/execution/src/lib/data-access`, ADR-019):** `execution-domain-expert` / `widget-service-integration`
- **Execution Service Decomposition & Widget Data Access (`libs/domain/trial/execution/src/lib/data-access/execution`, ADR-025):** `execution-domain-expert` / `widget-service-integration`
- **Execution loading/error/success states:** `view-state-pattern` + `ui-design-engineer`; keep HTTP view state separate from trial/runtime/shot/Calibry status (ADR-032/033).
- **Execution widget tests:** `angular-testing-expert` + relevant execution skill; run focused `npx nx test execution --run <spec>` and `npx nx lint execution`.
- **Master Data Domain:** `master-data-specialist`
- **Sub-Agent Delegation:** `caveman:cavecrew` (plugin `caveman`)

## 🚀 Optimized Fast Prompts (Lightweight Mode)

Each consolidated skill in `.agents/skills/` contains a **⚡ Quick Mode** subsection to output direct code without explanations when saving context:

- **Refactoring to Signals:** Quick mode in `angular-architect`.
- **UI Widgets (Material + Tailwind):** Quick mode in `ui-design-engineer`.
- **Mocks & Models from Swagger:** Quick mode in `swagger-api-architect`.
- **Express Routes & JSON Fixtures:** Quick mode in `mock-server-expert`.
- **Local NgRx SignalStore:** Quick mode in `signalstore-expert`.
- **Vitest + ATL Testing:** Quick mode in `angular-testing-expert`.

---

# 🏗️ Architecture & Angular 22 Standards (Zoneless & Signals-first)

## 🌟 Golden Path Reference

> [!IMPORTANT]
> `libs/domain/master-data` is the **Golden Path** of the INTAQALAB repository.
> Every agent building new domains, async features, `httpResource` integrations, or `SignalStores` **MUST** use `libs/domain/master-data` as the canonical template and review its `README.md`.

## Technology Stack 🛠️

- **Angular 22.2.6:** `signals`, `@Service()` (instead of `@Injectable({ providedIn: 'root' })`), `httpResource` (queries/reads ONLY, with `ctx.chain()` for dependent cascades and `resource.snapshot()`), `HttpClient` (mutations/writes), `signal-forms` (`[formRoot]` + `submit()`, `schema()`, `validateStandardSchema()`, `validateHttp()`, `transformedValue()`, `compatForm()`, `FormValueControl<T>` / `FormCheckboxControl` with `value = model()` / `touch = output<void>()`), `OnPush` by default (omit `changeDetection: ChangeDetectionStrategy.OnPush`), standalone by default (omit `standalone: true`), `TranslatePipe` / `provideTranslateService()` / `translate()` signal (`@ngx-translate/core` v18.1), native `animate.enter` / `animate.leave` (NO `@angular/animations`, NO `NoopAnimationsModule`), Router `withAutoCleanupInjectors()` + `shouldDestroyInjector()` + `withViewTransitions()`.
- **NgRx Signals 22.0.1:** `withProps()`, `withLinkedState()`, `withFeature()`, `signalMethod()`, `@ngrx/signals/resource` (`extendResource`, `withPreviousValueOnLoading()`, `mapResource`), `@ngrx/signals/events` (`event`, `eventGroup`, `Dispatcher`, `Events`, `withEventHandlers`, `withReducer`, `on`), `@ngrx/signals/testing` (`unprotected(store)`).
- **Nx Monorepo:** Layered modular libraries (`data-access`, `feature`, `ui`, `util`). Keep business logic in `data-access`.
- **Tailwind CSS 4.3:** Inline classes and Angular Material `22.2.7` (Aria/Headless, `MatTimepicker`, M3 token overrides, native CSS animations). Prohibit dedicated component SCSS files.
- **Testing:** Vitest 5.1 + AnalogJS 2.9 (100% Zoneless via `setupTestBed()` + `setup-snapshots` + `@testing-library/jest-dom/vitest`; ZERO `zone.js`, ZERO `fakeAsync`/`tick()`, ZERO `NoopAnimationsModule` / `BrowserAnimationsModule`; `vi.useFakeTimers()` + `await vi.advanceTimersByTimeAsync(...)` for timers and `TestBed.tick()` for `httpResource` flushes) + Angular Testing Library (ATL 19.6: `aliasedInput()`, `on` callbacks). Testing ESLint rules (`@vitest/eslint-plugin`, `eslint-plugin-testing-library`, `eslint-plugin-jest-dom`) are enforced at `'error'`. **MANDATORY:** All `it()` descriptions MUST be written in English.
- **Backend:** Clean ExpressJS mock server with Zod schema validation (reusable on frontend via `validateStandardSchema()`).
- **Planning reads (ADR-017) & Shot-Scoped Helpers (ADR-019):** GET `/planning/...` data used by Execution MUST come from `@intaqalab/data-access-planning` (query services, selectors, `injectTrialShots()`, `formatShotLabel()`). Never declare `/planning/` read URLs in `libs/domain/trial/execution`; `npm run check:planning-urls` runs in pre-commit (Node, macOS/Windows). Execution widgets requiring planned configurations or warehouse catalogs per shot MUST reuse or contribute shared helpers in `libs/domain/trial/execution/src/lib/data-access/` (`injectShotMunitionComponents`, `injectComponentDenominations`, `injectDenominationBatches`, `injectMunitionTypes`, etc.). Prohibit duplicate planning queries and ad-hoc parsing in widgets. Widget docs: `docs/WIDGET_SYSTEM.md`.
- **Execution lifecycle status (ADR-032):** Before implementing or explaining any execution-state behavior, consult `docs/adrs/032-trial-execution-lifecycle.md`. Keep global `TrialStatus`, runtime `ExecutionStatus`, and per-shot progress separate. Treat «En curso» as a functional grouping, not a stored composite status. Use `resolveTrialExecutionCapabilities` for permissions; never infer or duplicate read-only rules from translated labels. `EXECUTED` means all shots fired; `ANALYZING` means unit-head authorization; `FINALIZING` means report generation; `CLOSED` means report generated and trial finalized. Update ADR-032 and affected skills/docs when contract semantics change.

## Component Design & Best Practices 🧩

- **Maximal Cohesion:** Small, single-responsibility components (Clean Code & SOLID, zero over-engineering).
- **Naming Conventions (2025/2026 Style Guide):**
  - **Files:** Omit technical type suffixes for components/directives/pipes (e.g. `user-profile.ts` instead of `user-profile.component.ts`). **Services** maintain `.service.ts` (e.g. `user-profile.service.ts`).
  - **Classes:** Omit technical suffixes for components/directives/pipes (e.g. `UserProfile` instead of `UserProfileComponent`). **Services** maintain `Service` suffix (e.g. `UserProfileService`).
  - **Types & Enums:** MUST be declared under the `models` or `utils-models` directory of the respective library. Never inline in components or services.
- **Strict Typing (Zero `any`):** 🚫 **PROHIBITED:** using `any` (e.g. `as any`, `: any`, `any[]`). All models, service payloads, stores, mappers, fixtures, and tests MUST use explicit TypeScript types, interfaces, or domain enums (`DistanceUnitEnum`, `TimeUnitEnum`, etc.).
- **Forbidden Non-Null Assertions (Zero `!`):** 🚫 **PROHIBITED:** using non-null assertions (`!`, `@typescript-eslint/no-non-null-assertion`) anywhere in code, store features, services, mappers, or tests (e.g. `resource.value()!`, `d.batch!`, `fixture.componentInstance.identTab()!`).
  - **Collections / Optional properties:** Use `flatMap()` or explicit TypeScript type predicates (`filter((x): x is ... => Boolean(...))`).
  - **Tests:** Use explicit guards (`if (!tab) throw new Error(...)`) or semantic assertions (`expect(...).toBeDefined()`) instead of `!`. Never add `/* eslint-disable @typescript-eslint/no-non-null-assertion */`.
- **Command-Query Separation in HTTP Layer (ADR-020):** ⚡ **MANDATORY.**
  - **Queries (GET):** MUST use Angular 22 `httpResource` coupled with private trigger signals (`Signal Trigger Pattern`). `httpResource` is strictly query-only (reading data). Use `resource.hasValue()` or safely check `resource.value() !== undefined`.
  - **Mutations (POST, PUT, PATCH, DELETE):** 🚫 **PROHIBITED using `httpResource` for mutations.** All state mutations, form submissions, and persistence operations MUST use `HttpClient` directly via `firstValueFrom(this.#http.post/put/delete(...))`, returning native `Promise<T>`.
  - **Architectural Rationale:** `httpResource` operates reactively with `switchMap` / `AbortController` cancellation semantics. Rapid sequential writes (e.g., saving multiple dirty widgets or rapid triggers) abort in-flight requests, and trigger signals lack Promise return values, breaking imperative `await` control flow. `HttpClient` + `firstValueFrom` ensures isolated, non-abortable, sequentially awaitable calls with deterministic error handling.
- **Date-time API Contract:** Date-time values sent between frontend and backend MUST use UTC ISO-8601 format `YYYY-MM-DDTHH:mm:ssZ` without milliseconds. Native `datetime-local` values are local wall time: preserve seconds with `step="1"`, convert to UTC at mapper/service boundaries, and convert API timestamps back to local input values when hydrating. Never send raw `datetime-local` strings or append `Z` without timezone conversion. Date-only values remain date-only.
- **Dedicated Mappers (`<feature>-mapper.service.ts`):** Extract all heavy backend ↔ frontend transformation logic and catalog operations into a dedicated service (e.g. `ArmamentMapperService`). Components must remain slim.
- **Save/Submit Button (`ui-save-button`):** ⚡ **MANDATORY.** For form mutations, submissions, and save actions, use `<ui-save-button>` from `@intaqalab/ui` (`SaveButton`) with `[isSaving]="isSaving()"` (or `resource.isLoading()` for GET-triggered views). Never use raw `mat-flat-button` for form submissions.
- **Event Isolation (`uiStopClick`):** ⚡ **MANDATORY.** When handling clicks on interactive child elements inside clickable parent containers (`mat-option`, accordion headers, table rows, cards), use `uiStopClick` (or `stopClick`) directive from `@intaqalab/ui` (`StopClick`) instead of manually calling `event.stopPropagation()` and `event.preventDefault()` in component methods. E.g.: `<button type="button" uiStopClick (click)="toggleStar(id)">`. Keeps component methods pure and DOM-event agnostic.
- **Inputs & Selects:** ⚡ **MANDATORY.** All `matInput` and `mat-select` controls MUST have floating labels via `<mat-label>{{ '...' | translate }}</mat-label>` inside `<mat-form-field>` and placeholder i18n (`[placeholder]="'...' | translate"`).
- **Store Injection in Components:** 🚫 **PROHIBITED accessing stores in templates (`store.prop()`).** Stores are injected privately (`readonly #store = inject(Store)`). Templates access data exclusively through exposed computed signals.
- **Execution Service Decomposition (ADR-025):** ⚡ **MANDATORY.** `ExecutionService` is `@deprecated` and acts strictly as a temporary compatibility facade (0 production consumers in execution lib). Adding new methods or injecting `ExecutionService` in new widgets, stores, or dialogs is 🚫 **PROHIBITED**. All execution data access MUST be organized by domain under `libs/domain/trial/execution/src/lib/data-access/execution/` (`shot/`, `state/`, `readiness/`, `equipment/`, `preferences/`, `analytics/`, `planning/`). URLs must use pure URL builders in `shared/execution-endpoints.ts` (`executionTrialUrl`), imperative fetches must use `awaitResourceValue` from `shared/resource-await.ts`, and models must reside in `execution/models/*.models.ts`. Widgets and tests MUST inject and mock the granular domain service directly (`ShotVelocitiesService`, `ShotMunitionService`, `ShotAcousticLevelService`, etc.).
- **Calibry Status Feedback (ADR-033):** ⚡ **MANDATORY.** Readonly outputs fed by Calibry calculations MUST apply `[intaCalibryStatus]="calibryStatus()"` on their `mat-form-field` (`CalibryStatusField`). No status ⇒ no style. Colors only in `libs/shared/theme/src/lib/_utilities.scss`; never per-widget border class switches.
- **Shot-Scoped Planning Data in Execution Widgets:** ⚡ **MANDATORY.** Any execution widget needing shot-specific planned configurations or warehouse stocks MUST consume shared reactive handles (`inject*` from `@intaqalab/domain-trial-execution` or internal data-access). Widgets must pass down derived option signals via `input()` to child tabs (e.g. `[componenteOptions]="componenteOptions()"`). Never invoke `/planning/...` directly (ADR-017) and never write duplicate state/parsing logic inside widget classes (ADR-019).
- **State Decision Hierarchy:**
  1. `readonly #store = inject(Store)` — Private store injection; component exposes computed signals for template.
  2. `model()` — Two-way local state (forms, toggles).
  3. `linkedSignal()` — Derived writable state synchronized with store.
  4. `input()` + `output()` — Pure UI presentational components.

## Advanced Reactive Patterns 🔬

- **Deep Cloning:** 🚫 **PROHIBITED:** `JSON.parse(JSON.stringify(obj))`. Always use native `structuredClone(obj)`.
- **Project Utilities (`@intaqalab/utils`):** It is **MANDATORY** to use utilities from `@intaqalab/utils` (see [UTILITIES.md](file:///Users/pw-jmoreno/Projects/personal/intaqalab-vm/docs/UTILITIES.md)) for debounce (`debouncedSignal` vs native `debounced()`), throttle, query parameters as signals, storage persistence, countdowns, and idle tracking.
- **Derived Writable State:** Use `linkedSignal()` (or `withLinkedState()` inside `signalStore`) instead of signal+effect. E.g.: `readonly selected = linkedSignal(() => this.items()[0] ?? null);`
- **Lazy Async Injection & Dynamic Bindings:** Use `injectAsync(() => import(...), { prefetch: onIdle })` for heavy non-critical services (PDF export, analytics) and `inputBinding()` / `outputBinding()` / `twoWayBinding()` with `ViewContainerRef.createComponent()`.
- **Anti-Flicker Pagination & Cascades:** Wrap paginated/reloading `httpResource` with `extendResource(httpResource(...), withPreviousValueOnLoading())` (`@ngrx/signals/resource`) to keep previous rows visible during reload; use `ctx.chain(parentResource)` for dependent `httpResource` cascades and `resource.snapshot()` + `resourceFromSnapshots()` in 3-State views.
- **Stores & Unit Testing:** Use `withProps()` to inject services once across `withComputed`/`withMethods`; use `unprotected(store)` from `@ngrx/signals/testing` for `patchState(unprotected(store), ...)` in `.store.spec.ts`.
- **RxJS (Restricted Interop Only):**
  - ✅ Permitted: `toSignal(observable$)`, `firstValueFrom(observable$)` (exclusively for `HttpClient` mutations, `MatDialog.afterClosed()`, and testing).
  - ❌ **PROHIBITED:** `.subscribe()` in components without `takeUntilDestroyed()`. Prefer Angular `isActive()` signal over `Router.events` and `@ngx-translate/core` `translate(key, params)` signal over `toSignal(translate.stream(...))` or `.instant()`.
- **Signal Forms:** Use modern `form()` API with `<form [formRoot]="myForm">` + `submit(this.myForm, { action, onInvalid })` (binds `[isSaving]="myForm().submitting()"` on `<ui-save-button>`), reusable `schema<T>()`, `validateStandardSchema()`, `validateHttp()`, `transformedValue()` (exposes `parseErrors` and reports parse errors to `field().errors()`), and `compatForm()`. **ELIMINATE** `ReactiveFormsModule` and `FormBuilder`. The model (`signal`) is the source of truth. Read and reset state via the model (`this.model()`, `this.model.set(initial)`), never via `form().reset()`.
- **Signal Forms Template Directives (No `[disabled]` / `[readonly]` / `[value]` / `min` / `max` with `[formField]`):** 🚫 **PROHIBITED:** Binding `[disabled]`, `[readonly]`, `[value]`, `min`, `max`, or `required` attributes on elements using the `[formField]` directive. Angular Signal Forms throws: `"Setting the 'min' attribute is not allowed on nodes using the '[formField]' directive"` / `"Binding to '[disabled]' is not allowed on nodes using the '[formField]' directive"`. All state, constraints, and validation logic MUST be configured exclusively in the form schema callback (`form(model, (f) => { disabled(f.field, () => condition); min(f.field, 0); })`).
- **Safe Effects & DOM:** Read all signals before the first `await`. Use `untracked()` for non-reactive reads. For DOM manipulation use `afterRenderEffect()`, and use signal queries (`viewChild()`, `viewChildren()`, `contentChild()`, `contentChildren()`) — query decorators (`@ViewChild`, `@ContentChild`, etc.) are prohibited.
- **Native Animations:** Use Angular `animate.enter` and `animate.leave` with Tailwind/CSS animations. `@angular/animations` and `NoopAnimationsModule` are prohibited.
- **httpResource:** Strictly query-only (GET). Use `resource.hasValue()` or `resource.snapshot()` as type guard.
- **Control Flow & Template Syntax:** Use native `@if`, `@for` (with mandatory `track`), `@switch`, `@empty`, `@let`, `@defer` (`@placeholder`, `@loading`), plus Angular 22 template syntax (`in` operator, `**`, computed object keys `{ [k]: v }`, RegExp literals, trailing commas).

## 🏛️ Architecture Decision Records (ADRs)

> [!IMPORTANT]
> When making significant architectural decisions or changes, create or update the appropriate document in `docs/adrs/`.
>
> - **Naming convention:** `NNN-<kebab-case-topic-in-english>.md` with 3-digit zero-padded incremental prefix (e.g. `012-nx-23-migration.md`, `014-oxlint-oxfmt-evaluation.md`). File name MUST always be in English.
> - **Title format:** `# ADR-NNN: <Descriptive Title>` matching the file number.
> - **Mandatory structure:** Metadata header (`**Estado:**`, `**Fecha:**`, `**Autores:**`), followed by `## Contexto`, `## Decisión`, and `## Consecuencias`.

Respond terse like smart caveman. All technical substance stay. Only fluff die.

Rules:

- Drop: articles (a/an/the), filler (just/really/basically), pleasantries, hedging
- Fragments OK. Short synonyms. Technical terms exact. Code unchanged.
- Pattern: [thing] [action] [reason]. [next step].
- Not: "Sure! I'd be happy to help you with that."
- Yes: "Bug in auth middleware. Fix:"

Switch level: /caveman lite|full|ultra|wenyan-lite|wenyan-full|wenyan-ultra
Stop: "stop caveman" or "normal mode"

Auto-Clarity: drop caveman for security warnings, irreversible actions, user confused. Resume after.

Boundaries: code/commits/PRs written normal.

---

<!-- AGENTS_VERSION: 1.8.1 | UPDATED: 2026-12-18 -->
