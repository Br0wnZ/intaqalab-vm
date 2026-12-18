# ADR-032: Trial Execution Lifecycle and Status Semantics

**Estado:** Aceptado  
**Fecha:** 2026-12-15  
**Autores:** Equipo INTAQALAB

## Contexto

La ejecución usa estados de prueba, estados del recurso de ejecución y estados de disparo. Sus valores se parecen, pero tienen distinto alcance. Skills y documentos existentes mezclan esos conceptos, usan `FINISHED` como estado final y discrepan sobre permisos de edición. Hace falta una referencia única para describir fases, significados y política vigente sin inventar equivalencias.

## Decisión

`TrialStatus` (`libs/shared/models/src/lib/trials/trial-status.enum.ts`) es la fuente de verdad para el estado global de la prueba. Las fases siguientes son una agrupación funcional; no crean estados compuestos ni cambian los valores almacenados:

| Fase funcional          | `TrialStatus` | Significado                                                                                                 |
| ----------------------- | ------------- | ----------------------------------------------------------------------------------------------------------- |
| Planificación           | `PLANNED`     | Configuración previa al inicio de los disparos.                                                             |
| Ejecución               | `STARTED`     | Prueba iniciada. Estado global distinto; el alta de disparos depende de que exista serie y disparo activos. |
| Ejecución               | `IN_PROGRESS` | Ejecución de series y disparos.                                                                             |
| Ejecución               | `INTERRUPTED` | Ejecución interrumpida.                                                                                     |
| Ejecución completada    | `EXECUTED`    | Se han disparado todos los disparos. No significa que autorización o informe estén completados.             |
| Análisis y autorización | `ANALYZING`   | Jefes de unidad autorizan los datos introducidos.                                                           |
| Generación del informe  | `FINALIZING`  | Paso interno de generación del informe; no equivale a prueba finalizada.                                    |
| Finalizada              | `CLOSED`      | Informe generado y prueba finalizada/cerrada.                                                               |

`STARTED`, `IN_PROGRESS` e `INTERRUPTED` son estados globales de `TrialStatus` dentro de la fase funcional «En curso». `PAUSED` pertenece a `ExecutionStatus`, no a `TrialStatus`; puede agruparse visualmente en esa fase sin mezclar alcances. `PREPARED` y `UNDER_REVIEW` existen en el enum; no son equivalentes a `PLANNED` ni a `ANALYZING`. `CANCELLED` y `VOIDED` son estados de salida administrativa, fuera del recorrido satisfactorio.

No se declara aquí un grafo completo de transiciones legales: los comandos del backend y el contrato vigente determinan transiciones permitidas. La API frontend expone `start`, `pause`, `interrupt`, `resume`, `cancel`, `reactivate` y `finish`; tras una transición se recargan estado y progreso. No usar `FINISHED` como estado canónico de prueba: aparece solo en un union local de compatibilidad/runtime y no pertenece a `TrialStatus`.

Mantener separados estos alcances:

- **Estado global de prueba:** `TrialStatus`, obtenido de los datos de la prueba.
- **Estado de ejecución runtime:** `ExecutionStatus` en `execution-runtime.models.ts`, respuesta de `/execution/state`; incluye valores legacy como `ACTIVE` y `FINISHED`. No es alias de `TrialStatus`.
- **Progreso de disparo:** `PENDING`, `ACTIVE` o `FIRED` en `/execution/progress`; describe un disparo, no la prueba completa. `FIRED` se presenta como disparo ejecutado.

El runtime `PAUSED` no cambia por sí mismo las capacidades derivadas de `TrialStatus`; W3 además exige runtime `ACTIVE` o `IN_PROGRESS` para habilitar el disparo.

Las capacidades de edición no se deducen del nombre de la fase. `resolveTrialExecutionCapabilities` es autoridad para permisos y tiene este comportamiento actual:

| Estado global                            | Capacidades actuales                                                                                                                                                   |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PLANNED`                                | Permite editar configuración, navegar disparos y confirmar selección; no permite disparar.                                                                             |
| `PREPARED`                               | Permite editar configuración previa.                                                                                                                                   |
| `UNDER_REVIEW`                           | Solo lectura global; permite navegar disparos para consulta.                                                                                                           |
| `IN_PROGRESS`                            | Permite configuración, equipos participantes, registro/edición de disparos, navegación/confirmación y disparar.                                                        |
| `STARTED`                                | No permite editar configuración; permite registrar datos de disparos si hay disparo activo y editar disparos ejecutados, pero no navegar, confirmar ni disparar en W3. |
| `INTERRUPTED`, `CANCELLED`               | Solo edición/consulta de disparos ejecutados; configuración bloqueada.                                                                                                 |
| `EXECUTED`                               | Solo lectura global; permite navegar disparos para consulta. Todos están ejecutados, pero autorización e informe siguen pendientes.                                    |
| `ANALYZING`, `FINALIZING`                | Solo lectura global; W3 no habilita navegación de disparos.                                                                                                            |
| `CLOSED`                                 | Solo lectura global; permite navegar disparos para consulta.                                                                                                           |
| Sin estado, `VOIDED` o valor desconocido | Solo lectura por defecto.                                                                                                                                              |

Esta matriz describe implementación vigente; modificar permisos requiere cambiar la política y sus pruebas, no añadir bloqueos visuales locales. `isReadOnly` es bloqueo global para todos los widgets, aun sin disparo seleccionado, y prevalece sobre locks de disparo/histórico. `canBrowseShots` y `canConfirmShotSelection` son capacidades de navegación/acción distintas de edición; lectura permitida no implica poder modificar. Cualquier restricción más específica se combina con estas capacidades mediante los helpers existentes.

En W3, el selector de disparos permite consulta local en `IN_PROGRESS`, `PLANNED`, `EXECUTED`, `CLOSED` y `UNDER_REVIEW`; el botón de confirmar selección solo se habilita en `IN_PROGRESS` o `PLANNED`. Disparar requiere `canFireShot`, runtime de ejecución activo y readiness completo.

## Consecuencias

- `docs/EXECUTION_WIDGETS_HANDOVER.md`, `docs/WIDGET_SYSTEM.md`, `AGENTS.md` y skills de ejecución enlazan a este ADR en vez de duplicar diagramas incompatibles. La guía de relevo enruta además cada tipo de cambio a su skill principal y complementarias.
- Toda UI distingue estado global de prueba de estado/progreso de disparo.
- Etiquetas localizadas no sustituyen enum ni cambian significado; `CLOSED` es «Finalizada» en el ciclo funcional aunque UI también pueda decir «Cerrada».
- No se modifican endpoints, modelos ni permisos en esta decisión; cambios futuros de contrato/behavior requieren ADR y pruebas específicas.
