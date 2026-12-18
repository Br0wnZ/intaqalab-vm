# Changelog

Todos los cambios notables en `AGENTS.md` y en los skills de INTAQALAB están documentados en este fichero.
El formato sigue [Keep a Changelog](https://keepachangelog.com/) y [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-09-29

### Versión inicial consolidada

- Versión base 1.0.0 para `AGENTS.md` y los 24 skills locales del repositorio.
- Sincronización canónica entre `.agents/skills/` y `.claude/skills/`.

## [angular-architect - 1.0.1] - 2026-09-29

- Añadir soporte para mappers dedicados y tipado estricto

## [AGENTS.md - 1.0.1] - 2026-09-29

- Implementación de ADR-015: sistema de versionado SemVer

## [execution-domain-expert - 1.0.1] - 2026-09-30

- Se modifica por completo el widget 5 (se queda como estaba al principio pero se añade nuevas entradas y salidas y funcionalidades). Cambia el contrato con back y hay que ajustar la integración. Este cambio conlleva a cambios en el widget 8 en cuanto a integración con back por cambios de contrato.

## [execution-domain-expert - 1.0.2] - 2026-10-05

- Document selected-shot status derivation

## [ui-design-engineer - 1.0.1] - 2026-10-05

- Document selected-shot status badges

## [ui-design-engineer - 1.0.2] - 2026-10-06

- Require hidden resize handles on execution observation textareas

## [execution-domain-expert - 1.0.3] - 2026-10-06

- Require hidden resize handles on execution observation textareas

## [execution-domain-expert - 1.0.4] - 2026-10-09

- Document equipment selector architecture and widget consumption

## [widget-service-integration - 1.0.1] - 2026-10-09

- Add Calibry equipment consumption guide for execution widgets

## [execution-domain-expert - 1.0.5] - 2026-10-15

- Require buildDisparoOptions and prevent shot selector reset to first option

## [widget-service-integration - 1.0.2] - 2026-10-15

- Use buildDisparoOptions in execution widget templates

## [execution-domain-expert - 1.1.0] - 2026-10-19

- ADR-017 planning data-access layer: shared read layer, check:planning-urls pre-commit rule, docs/WIDGET_SYSTEM.md

## [widget-service-integration - 1.1.0] - 2026-10-19

- ADR-017 planning data-access layer: shared read layer, check:planning-urls pre-commit rule, docs/WIDGET_SYSTEM.md

## [planning-specialist - 1.1.0] - 2026-10-19

- ADR-017 planning data-access layer: shared read layer, check:planning-urls pre-commit rule, docs/WIDGET_SYSTEM.md

## [swagger-api-architect - 1.1.0] - 2026-10-19

- ADR-017 planning data-access layer: shared read layer, check:planning-urls pre-commit rule, docs/WIDGET_SYSTEM.md

## [AGENTS.md - 1.1.0] - 2026-10-19

- ADR-017 planning data-access layer: shared read layer, check:planning-urls pre-commit rule, docs/WIDGET_SYSTEM.md

## [angular-testing-expert - 1.0.1] - 2026-10-19

- Document @oxc-project/runtime Vitest helpers and issue 21

## [nx-generator-expert - 1.0.1] - 2026-10-19

- Add @oxc-project/runtime requirement for Vitest libraries

## [AGENTS.md - 1.1.1] - 2026-10-19

- Add @oxc-project/runtime to workspace Vite and Vitest standards

## [execution-domain-expert - 1.2.0] - 2026-10-20

- Add ADR-019 shot-scoped planning and warehouse read helpers pattern

## [widget-service-integration - 1.2.0] - 2026-10-20

- Add ADR-019 widget integration pattern for shot-scoped planning and warehouse helpers

## [planning-specialist - 1.1.1] - 2026-10-20

- Reference ADR-019 execution shot-scoped read helpers

## [AGENTS.md - 1.2.0] - 2026-10-20

- Add ADR-019 shot-scoped planning data pattern for execution widgets

## [numeric-input-constraints - 1.1.0] - 2026-10-24

- Define locale-aware decimal display, full measurement precision and numeric backend payload rules

## [i18n-expert - 1.0.1] - 2026-10-24

- Define locale-aware decimal display, full measurement precision and numeric backend payload rules

## [ui-design-engineer - 1.0.3] - 2026-10-24

- Define locale-aware decimal display, full measurement precision and numeric backend payload rules

## [swagger-api-architect - 1.1.1] - 2026-10-24

- Define locale-aware decimal display, full measurement precision and numeric backend payload rules

## [angular-testing-expert - 1.0.2] - 2026-10-24

- Define locale-aware decimal display, full measurement precision and numeric backend payload rules

## [chartjs-expert - 1.0.1] - 2026-10-24

- Define locale-aware decimal display, full measurement precision and numeric backend payload rules

## [angular-developer - 1.0.1] - 2026-10-24

- Define locale-aware decimal display, full measurement precision and numeric backend payload rules

## [AGENTS.md - 1.3.0] - 2026-11-03

- Enforce CQS: httpResource strictly for GET queries, HttpClient for mutations (ADR-020)

## [signal-trigger-pattern - 1.1.0] - 2026-11-03

- Enforce CQS: httpResource for GET queries, HttpClient for mutations (ADR-020)

## [widget-service-integration - 1.3.0] - 2026-11-03

- Align execution mutations to HttpClient Promises (ADR-020)

## [execution-domain-expert - 1.3.0] - 2026-11-03

- Align ExecutionService mutations with HttpClient per ADR-020

## [swagger-api-architect - 1.2.0] - 2026-11-03

- Enforce CQS: httpResource for GET, HttpClient for POST/PUT/DELETE per ADR-020

## [signalstore-expert - 1.1.0] - 2026-11-03

- Clarify CQS: httpResource for data fetching, HttpClient for mutations per ADR-020

## [angular-architect - 1.0.2] - 2026-11-03

- Document CQS rule: httpResource for GET only, HttpClient for mutations per ADR-020

## [planning-specialist - 1.1.2] - 2026-11-03

- Specify httpResource for GET queries and HttpClient for mutations per ADR-020

## [angular-developer - 1.0.2] - 2026-11-03

- Add query-only constraint for httpResource per ADR-020

## [AGENTS.md - 1.3.1] - 2026-11-04

- ADR-021: Stabilize prompt cache prefix and deduplicate routing

## [widget-service-integration - 1.3.2] - 2026-11-04

- ADR-022: Modularize skill into references (Progressive Disclosure)

## [swagger-api-architect - 1.2.2] - 2026-11-04

- ADR-022: Progressive disclosure and ADR-020 alignment in swagger-api-architect

## [AGENTS.md - 1.3.2] - 2026-11-04

- ADR-023: Add persistent filesystem task memory protocol

## [AGENTS.md - 1.3.3] - 2026-11-04

- ADR-024: Fast sensor feedback and sub-agent context sharding

## [execution-domain-expert - 1.4.0] - 2026-11-05

- Add ADR-025 execution service decomposition guidelines and canonical structure

## [widget-service-integration - 1.4.0] - 2026-11-05

- Update widget integration guides and references to use ADR-025 decomposed domain services

## [swagger-api-architect - 1.2.3] - 2026-11-05

- Add ADR-025 guidance for execution API endpoints decomposition

## [ui-design-engineer - 1.0.4] - 2026-11-05

- Add ADR-025 note on dedicated domain services for widget HTTP mutations

## [AGENTS.md - 1.4.0] - 2026-11-05

- Add ADR-025 Execution Service Decomposition architecture rule and routing

## [gitlab-ci-monitor - 1.0.1] - 2026-11-11

- Add GitLab pipeline status monitor

## [AGENTS.md - 1.4.1] - 2026-11-11

- Route GitLab CI monitoring skill

## [angular-architect - 1.0.3] - 2026-11-12

- Actualizar estándares y ejemplos a Angular 22.2.6, Nx 24.0.6 y Vite 8

## [angular-testing-expert - 1.0.3] - 2026-11-12

- Actualizar estándares y ejemplos a Angular 22.2.6, Nx 24.0.6 y Vite 8

## [create-feature - 1.0.1] - 2026-11-12

- Actualizar estándares y ejemplos a Angular 22.2.6, Nx 24.0.6 y Vite 8

## [dialog-patterns - 1.0.1] - 2026-11-12

- Actualizar estándares y ejemplos a Angular 22.2.6, Nx 24.0.6 y Vite 8

## [nx-generator-expert - 1.0.2] - 2026-11-12

- Actualizar estándares y ejemplos a Angular 22.2.6, Nx 24.0.6 y Vite 8

## [nx-run-tasks - 1.0.1] - 2026-11-12

- Actualizar estándares y ejemplos a Angular 22.2.6, Nx 24.0.6 y Vite 8

## [nx-workspace - 1.0.1] - 2026-11-12

- Actualizar estándares y ejemplos a Angular 22.2.6, Nx 24.0.6 y Vite 8

## [signal-trigger-pattern - 1.1.1] - 2026-11-12

- Actualizar estándares y ejemplos a Angular 22.2.6, Nx 24.0.6 y Vite 8

## [view-state-pattern - 1.0.1] - 2026-11-12

- Actualizar estándares y ejemplos a Angular 22.2.6, Nx 24.0.6 y Vite 8

## [AGENTS.md - 1.5.0] - 2026-11-12

- Migrar estándares del monorepo a Angular 22.2.6, Nx 24.0.6, Vite 8, Vitest 5 y ESLint 10 (ADR-026)

## [AGENTS.md - 1.6.0] - 2026-11-13

- Document Angular 22.2, NgRx 22, and ngx-translate 18 primitives in AGENTS.md

## [angular-architect - 1.1.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [angular-developer - 1.1.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [angular-testing-expert - 1.1.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [chartjs-expert - 1.1.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [chartjs-intake - 1.1.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [create-feature - 1.1.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [dialog-patterns - 1.1.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [execution-domain-expert - 1.5.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [gitlab-ci-monitor - 1.1.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [i18n-expert - 1.1.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [interface-design - 1.1.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [master-data-specialist - 1.1.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [mock-server-expert - 1.1.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [numeric-input-constraints - 1.2.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [nx-generator-expert - 1.1.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [nx-plugins - 1.1.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [nx-run-tasks - 1.1.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [nx-workspace - 1.1.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [planning-specialist - 1.2.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [signal-trigger-pattern - 1.2.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [signalstore-expert - 1.2.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [swagger-api-architect - 1.3.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [ui-design-engineer - 1.1.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [view-state-pattern - 1.1.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [widget-service-integration - 1.5.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [AGENTS.md - 1.7.0] - 2026-11-13

- Add Angular 22.2, Material 22.2, NgRx 22, ngx-translate 18, Vite 8 and Vitest 5 advanced patterns across all skills

## [angular-testing-expert - 1.1.1] - 2026-11-13

- Document jest-dom/vitest types fix (Issue #22) and testing-library/no-node-access rule

## [angular-testing-expert - 1.1.2] - 2026-11-16

- Align AnalogJS 2.9 setupTestBed() zoneless entrypoint in angular-testing-expert

## [AGENTS.md - 1.7.1] - 2026-11-16

- Document 100% pure zoneless Vitest 5 setup and ESLint testing rules at error

## [angular-developer - 1.1.1] - 2026-11-16

- Update testing-fundamentals.md to ATL + pure zoneless Vitest 5

## [angular-testing-expert - 1.1.3] - 2026-11-16

- Update testing skill and references to pure zoneless Vitest 5 (no zone.js/fakeAsync)

## [widget-service-integration - 1.5.1] - 2026-11-16

- Remove document.querySelector from 06-vitest-testing.md

## [ui-design-engineer - 1.1.1] - 2026-11-17

- Document ui-save-button buttonType='submit' with FormRoot

## [numeric-input-constraints - 1.2.1] - 2026-11-17

- Document shared @intaqalab/utils Signal Form domain schemas

## [numeric-input-constraints - 1.2.2] - 2026-11-17

- Align Signal Forms 22.2 numeric contract symbols

## [numeric-input-constraints - 1.2.3] - 2026-11-18

- Reflect IntaDecimalPipe no-rounding default, FormValueControl libLocalDecimal, strict number | null typing, and NoLeadingZerosDirective removal

## [ui-design-engineer - 1.1.2] - 2026-11-18

- Update numeric control rules (FormValueControl, type=number for integers, intaDecimal no-rounding default)

## [angular-architect - 1.1.1] - 2026-11-18

- Align Signal Forms custom control types (FormValueControl/FormCheckboxControl)

## [angular-developer - 1.1.2] - 2026-11-18

- Update Signal Forms numeric formatting and custom control contract references

## [AGENTS.md - 1.7.2] - 2026-11-18

- Align Signal Forms 22.2 custom control references with signals.d.ts

## [angular-testing-expert - 1.1.4] - 2026-11-18

- Sync skill checksum and version with current testing guidelines

## [planning-specialist - 1.2.1] - 2026-11-20

- Document ?revision query param (ADR-029)

## [mock-server-expert - 1.1.1] - 2026-11-20

- Document planning revision mocks (ADR-029)

## [execution-domain-expert - 1.5.1] - 2026-12-03

- Document updatedAt refresh and createDirtyFlag patterns

## [widget-service-integration - 1.5.2] - 2026-12-03

- Document updatedAt refresh, targeted merging and createDirtyFlag

## [angular-testing-expert - 1.1.5] - 2026-12-03

- Test updatedAt refresh and createDirtyFlag behavior

## [widget-service-integration - 1.5.3] - 2026-12-15

- Document UTC ISO date-time wire contract

## [AGENTS.md - 1.7.3] - 2026-12-15

- Document API date-time wire format

## [execution-domain-expert - 1.5.2] - 2026-12-15

- Document global execution trial read-only statuses

## [ui-design-engineer - 1.1.3] - 2026-12-15

- Document global execution trial read-only statuses

## [widget-service-integration - 1.5.4] - 2026-12-15

- Document global execution trial read-only statuses

## [execution-domain-expert - 1.5.3] - 2026-12-15

- Document canonical trial execution lifecycle and capability mapping

## [widget-service-integration - 1.5.5] - 2026-12-15

- Require canonical lifecycle and policy references in widget integrations

## [ui-design-engineer - 1.1.4] - 2026-12-15

- Document trial lifecycle status distinctions and capability-driven UI

## [AGENTS.md - 1.7.4] - 2026-12-15

- Require canonical trial execution lifecycle references

## [execution-domain-expert - 1.5.4] - 2026-12-15

- Clarify lifecycle phase naming and canonical status references

## [execution-domain-expert - 1.5.5] - 2026-12-15

- Document global capability-based read-only enforcement

## [ui-design-engineer - 1.1.5] - 2026-12-15

- Document global capability-based read-only enforcement

## [widget-service-integration - 1.5.6] - 2026-12-15

- Document global capability-based read-only enforcement

## [widget-service-integration - 1.5.7] - 2026-12-15

- Document W3 fire capability and execution status browsing

## [execution-domain-expert - 1.5.6] - 2026-12-15

- Document separate W3 firing capability

## [execution-domain-expert - 1.5.7] - 2026-12-15

- Clarify runtime PAUSED state scope

## [execution-domain-expert - 1.6.0] - 2026-12-16

- Add Calibry status feedback rule (ADR-033)

## [widget-service-integration - 1.6.0] - 2026-12-16

- Add Calibry status feedback checklist (ADR-033)

## [ui-design-engineer - 1.2.0] - 2026-12-16

- Add status feedback pattern for readonly outputs (ADR-033)

## [angular-testing-expert - 1.1.6] - 2026-12-16

- Add attribute directive test recipe

## [AGENTS.md - 1.8.0] - 2026-12-16

- Add Calibry status feedback rule (ADR-033)

## [AGENTS.md - 1.8.1] - 2026-12-18

- Route execution widget work through handover guide

## [execution-domain-expert - 1.6.1] - 2026-12-18

- Add execution widget maintenance routing and handover

## [widget-service-integration - 1.6.1] - 2026-12-18

- Route execution widget integration work through handover guide

## [view-state-pattern - 1.1.1] - 2026-12-18

- Clarify execution widget remote view-state boundaries

## [ui-design-engineer - 1.2.1] - 2026-12-18

- Clarify execution widget architecture and routing

## [execution-domain-expert - 1.6.2] - 2026-12-18

- Correct concurrent widget save guidance
