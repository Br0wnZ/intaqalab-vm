# Widget System Documentation

> **Guía de entrada para mantenimiento:** [Guía de relevo: ejecución, widgets y estados](EXECUTION_WIDGETS_HANDOVER.md). Empieza ahí para elegir skills, seguir flujo actual y consultar límites de lifecycle. Este documento conserva catálogo y detalles de widgets; ADR-032 es fuente canónica de estados y permisos.

## 🎯 Overview

Sistema centralizado de gestión de widgets para el grid de ejecución. Incluye:

- **Enum centralizado** de IDs de widgets (`WidgetId`)
- **Registro de configuración** con metadatos de cada widget
- **Persistencia en backend** de preferencias de usuario/rol
- **Sincronización automática** entre estado local y servidor

---

## 🕒 Widgets disponibles según fase de la prueba

Esta clasificación funcional indica en qué momento de la prueba se informan o editan datos con cada widget. Debe considerarse al diseñar, modificar o analizar widgets de ejecución, además de consultar su implementación y las reglas de permisos/guardado existentes.

**No confundir fase funcional del widget con estado global de la prueba.** El ciclo canónico y permisos por estado están en [ADR-032: Trial Execution Lifecycle and Status Semantics](adrs/032-trial-execution-lifecycle.md). «En curso» es una agrupación funcional: globalmente incluye `STARTED`, `IN_PROGRESS` e `INTERRUPTED`; runtime `PAUSED` puede mostrarse en esa fase, pero no es `TrialStatus`. `EXECUTED` significa que todos los disparos se realizaron, `ANALYZING` es autorización de datos por jefes de unidad, `FINALIZING` genera el informe y `CLOSED` significa informe generado/prueba finalizada. El progreso `PENDING` / `ACTIVE` / `FIRED` aplica a cada disparo, no a toda la prueba.

La edición global debe derivarse de `resolveTrialExecutionCapabilities().isReadOnly` y aplicarse sobre todos los widgets, sin depender de que haya disparo seleccionado. Combinar ese bloqueo con `injectShotFormLock`; nunca duplicar allow-lists de estados en widgets. W3 permite navegar disparos para consulta en `IN_PROGRESS`, `PLANNED`, `EXECUTED`, `CLOSED` y `UNDER_REVIEW`, pero confirma selección solo en `IN_PROGRESS`/`PLANNED`; disparar exige `canFireShot`, runtime y readiness.

> **Numeración W01–W32:** referencia funcional para desarrolladores y Harness AI. No es el valor de `WidgetId`, ni define orden de carga, prioridad o secuencia de ejecución. `WidgetId` y, para Preparación técnica, `techProfile` siguen siendo las referencias del código.

### Antes de iniciar la prueba — ejecución planificada, no en curso

|  Nº | Widget                                                              | `WidgetId` / perfil técnico              |
| --: | ------------------------------------------------------------------- | ---------------------------------------- |
|  01 | Preparación ejecución – Armamento                                   | `execution-prep-tech` / `armamento`      |
|  01 | Preparación ejecución – Municiones                                  | `execution-prep-tech` / `municiones`     |
|  01 | Preparación ejecución – Velocidades                                 | `execution-prep-tech` / `velocidades`    |
|  01 | Preparación ejecución – Presiones                                   | `execution-prep-tech` / `presiones`      |
|  01 | Preparación ejecución – Vídeo                                       | `execution-prep-tech` / `video`          |
|  01 | Preparación ejecución – Trayectografía                              | `execution-prep-tech` / `trayectografia` |
|  02 | Preparación ejecución – JLT                                         | `execution-prep-jlt`                     |
|  06 | Orientación cámaras de vídeo                                        | `video-camera-orientation`               |
|  07 | Orientación radar de Trayectografía                                 | `radar-trayectography-orientation`       |
|  15 | Introducción de datos JLT MAO                                       | `jlt-mao`                                |
|  16 | Introducción de datos Topografía MAO                                | `mao-topography`                         |
|  18 | Cálculo de datos a la bola (blanco tipo bola, pruebas de espoletas) | `datos-blanco-bola`                      |
|  20 | Introducción de datos de municiones                                 | `munition-introduction`                  |
|  22 | Introducción de datos de armamento                                  | `armament-introduction`                  |
|  23 | Criterios STANAG (boletín meteorológico)                            | `stanag-criterios`                       |
|  26 | Datos del blanco                                                    | `target-data`                            |

### Durante la ejecución — prueba en curso

|  Nº | Widget                                                       | `WidgetId`                    |
| --: | ------------------------------------------------------------ | ----------------------------- |
|  03 | Introducción de datos JLT                                    | `jlt-shot-data`               |
|  04 | Introducción de datos – Velocidades                          | `velocity-introduction`       |
|  05 | Introducción de datos – Presión con sensores piezoeléctricos | `piezo-pressure-introduction` |
|  08 | Seguimiento                                                  | `seguimiento`                 |
|  09 | Información tarado                                           | `informacion-tarado`          |
|  10 | Gráfica tarado – Velocidad                                   | `tarado-velocidad-chart`      |
|  12 | Gráfica tarado – Presiones                                   | `tarado-presion-chart`        |
|  13 | Información sobrepresión                                     | `overpressure-info`           |
|  14 | Gráfica sobrepresión                                         | `overpressure-chart`          |
|  17 | Vigilancia                                                   | `vigilancia`                  |
|  21 | Introducción de datos – Presión con manómetros               | `manometer-introduction`      |
|  27 | Introducción de datos de Topografía                          | `topography-introduction`     |
|  28 | Introducción de datos de Trayectografía                      | `trayectografia-introduction` |
|  29 | Introducción de datos de vídeo                               | `video-data-introduction`     |
|  30 | Introducción de datos de Nivel acústico                      | `acoustic-level-introduction` |
|  31 | Seguridad                                                    | `seguridad`                   |
|  32 | Introducción de datos – Presión IPG                          | `medidas-presion-ipg`         |

### Después de la ejecución

|  Nº | Widget                                                    | `WidgetId`               |
| --: | --------------------------------------------------------- | ------------------------ |
|  09 | Información tarado (también durante la ejecución)         | `informacion-tarado`     |
|  10 | Gráfica tarado – Velocidad (también durante la ejecución) | `tarado-velocidad-chart` |
|  11 | Gráfica Uniformidad                                       | `uniformidad-chart`      |
|  12 | Gráfica tarado – Presiones (también durante la ejecución) | `tarado-presion-chart`   |
|  13 | Información sobrepresión (también durante la ejecución)   | `overpressure-info`      |
|  14 | Gráfica sobrepresión (también durante la ejecución)       | `overpressure-chart`     |
|  17 | Vigilancia (también durante la ejecución)                 | `vigilancia`             |
|  19 | Cálculo coordenadas de paso                               | `pass-coords`            |
|  24 | Radar Trayectografía METCMQ                               | `radar-metcmq`           |
|  25 | Criterio de Grubbs                                        | `grubbs-criterion`       |

### Matices funcionales para cambios

- **W01 Preparación técnica:** las seis variantes comparten `WidgetId.EXECUTION_PREP_TECH`; se distinguen mediante `techProfile` (`armamento`, `municiones`, `velocidades`, `presiones`, `video`, `trayectografia`).
- **W20 Municiones:** antes de la prueba se informa identificación de la munición. Pesadas y acondicionamiento corresponden a la ejecución en curso; no habilitar esos datos durante preparación. Ver ADR-031.
- **W06 y W07:** en fase previa permiten consultar orientaciones calculadas y seleccionar equipo/serie/disparo; no convertir resultados calculados en entradas manuales. Ver ADR-031.
- **W26 Datos del blanco:** disponible antes de iniciar para consultar condiciones planificadas; no inferir ni crear escritura/API que no exista. Ver ADR-031.
- La fase funcional no sustituye permisos, bloqueo por estado del disparo, validaciones ni política real de persistencia. Antes de cambiar capacidad de edición o guardado, comprobar implementación y ADR aplicables; permitir mostrar un widget en una fase no implica por sí solo autorizar escrituras.

## 📦 Estructura

### Widget 15: JLT MAO

- Los inputs numéricos proyectados consumen el valor canónico emitido por `libLocalDecimal`; no se vuelve a interpretar el texto formateado al perder foco. Así se conservan los valores del formulario en PUT, también con separadores de miles.

- GET y PUT de `execution/jlt-mao/series/{seriesId}/shots/{shotId}` son la fuente de valores, unidades y permisos. La antigua proyección frontend de Planning queda comentada como referencia; no se ejecuta.
- `shootingAngleReadOnly`, `lineOfFireOrientationReadOnly` y `fuseGraduationReadOnly` presentan valores informativos y excluyen el campo y su unidad de PUT/POST.
- Con OLT planificada también se deshabilitan y omiten `picketId`, `angularDifference` y `angularDifferenceUnit`. La diferencia informativa procede de `calibryResult.calculatedAngularDifference`.
- `picketId` es entero y sustituye a `stakeId`. El catálogo PICKET se consulta mediante `PlanningPicketsService` de `@intaqalab/data-access-planning`; omitirlo permite usar B-4 por defecto.
- La configuración masiva consulta todos los disparos destino y omite cualquier campo bloqueado en al menos uno. El POST es una mutación `HttpClient` independiente; el mock valida todo antes de modificar ningún disparo.
- `calibryCalculation` y `calibryResult` son metadatos de respuesta. Los resultados conservan precisión completa. W15 usa el código API `MILS`, separado del valor visual histórico `°°` del enum compartido.

### Modelos

```
models/
├── widget-id.enum.ts              # Enum WidgetId (única fuente de verdad)
├── widget-registry.ts              # Configuración de cada widget
├── execution-grid.models.ts        # Tipos del grid (usar WidgetId)
└── index.ts                        # Exports centralizados
```

### Servicios & Stores

Las preferencias se gestionan desde `ExecutionStore` (`withGeneralData`) mediante `WidgetPreferencesService` en `data-access/execution/preferences/`. `ExecutionService` queda deprecated; no usar en cambios nuevos (ADR-025). Las rutas oficiales son:

- `/execution/preferences/roles/{roleName}`
- `/execution/preferences/users/{username}`

---

## 🚀 Quick Start

### Resolver componentes del grid

`ExecutionGrid` resuelve `WidgetId` con `injectWidgetCatalog()` y renderiza mediante `NgComponentOutlet`. No añadir casos a un `@switch` manual. Para añadir un widget, ver [guía de relevo](EXECUTION_WIDGETS_HANDOVER.md#registro-de-widget-nuevo).

### Preferencias del grid

El shell y `ExecutionPageFacade` coordinan la carga y persistencia de preferencias con `ExecutionStore` y `WidgetPreferencesService`. No copiar APIs de versiones previas (`WidgetPreferencesStore`, `loadPreferences()`, `getAllWidgets()`); comprobar interfaz actual antes de modificar preferencias.

El shell/facade serializa y persiste preferencias; evita añadir una segunda ruta de guardado.

---

## 📋 Widget Registry

Todos los widgets están registrados en `WIDGET_REGISTRY`:

```typescript
export const WIDGET_REGISTRY: Record<WidgetId, WidgetConfig> = {
  [WidgetId.EXECUTION_PREP_JLT]: {
    id: WidgetId.EXECUTION_PREP_JLT,
    titleKey: 'TRIAL_EXECUTION.WIDGETS.EXEC_PREP_JLT.TITLE',
    descriptionKey: 'TRIAL_EXECUTION.WIDGETS.EXEC_PREP_JLT.DESCRIPTION',
    defaultWidth: 1,
    hasForm: true,
  },
  // ... más widgets
};
```

**Acceder a configuración de un widget**:

```typescript
import { getWidgetConfig } from '@intaqalab/domain-trial-execution';

const config = getWidgetConfig(WidgetId.EXECUTION_PREP_JLT);
console.log(config.titleKey); // "TRIAL_EXECUTION.WIDGETS.EXEC_PREP_JLT.TITLE"
```

---

## 💾 API Endpoints

### General (usuario actual)

```http
GET    /{centerId}/fire-trials/{fireTrialId}/execution/preferences
PUT    /{centerId}/fire-trials/{fireTrialId}/execution/preferences
```

### Por Rol

```http
GET    /{centerId}/fire-trials/{fireTrialId}/execution/preferences/roles/{roleName}
PUT    /{centerId}/fire-trials/{fireTrialId}/execution/preferences/roles/{roleName}
```

### Por Usuario

```http
GET    /{centerId}/fire-trials/{fireTrialId}/execution/preferences/users/{username}
PUT    /{centerId}/fire-trials/{fireTrialId}/execution/preferences/users/{username}
```

### Payload de petición

```json
{
  "widgets": [
    {
      "widgetId": "jlt-mao",
      "position": { "row": 1, "col": 1 },
      "width": 1,
      "height": 1
    },
    {
      "widgetId": "execution-prep-tech",
      "position": { "row": 1, "col": 2 },
      "width": 2,
      "height": 1,
      "techProfile": "velocidades"
    }
  ]
}
```

### Respuesta del servidor

```json
{
  "success": true,
  "message": "Preferencias guardadas correctamente",
  "preferences": {
    "centerId": "center-001",
    "fireTrialId": "trial-001",
    "widgets": [...],
    "createdAt": "2026-06-11T10:00:00Z",
    "updatedAt": "2026-06-11T10:00:00Z"
  }
}
```

---

## 🔧 Añadir un nuevo widget

### 1. Añadir ID al enum

**File**: `models/widget-id.enum.ts`

```typescript
export enum WidgetId {
  // ...
  MY_NEW_WIDGET = 'my-new-widget',
}
```

### 2. Registrar en el registry

**File**: `models/widget-registry.ts`

```typescript
[WidgetId.MY_NEW_WIDGET]: {
  id: WidgetId.MY_NEW_WIDGET,
  titleKey: 'TRIAL_EXECUTION.WIDGETS.MY_NEW_WIDGET.TITLE',
  descriptionKey: 'TRIAL_EXECUTION.WIDGETS.MY_NEW_WIDGET.DESCRIPTION',
  defaultWidth: 2,
  hasForm: true, // si tiene formulario con cambios
},
```

### 3. Añadir componente al catálogo dinámico

Actualizar `execution/utils/inject-widgets.ts` con `widgetId`, clase del componente y metadatos de catálogo. `ExecutionGrid` usa `injectWidgetCatalog()` y `NgComponentOutlet`; revisar `resolveInputs()` para inputs dinámicos. No añadir `@case` manual.

### 4. Añadir traducciones

**Files**: `es.json`, `en.json`, `de.json`

```json
"WIDGETS": {
  "MY_NEW_WIDGET": {
    "TITLE": "Mi Nuevo Widget",
    "DESCRIPTION": "Descripción del widget"
  }
}
```

---

## ✅ Type Safety

### Type Guard

```typescript
import { isValidWidgetId } from '@intaqalab/domain-trial-execution';

if (isValidWidgetId(someValue)) {
  // someValue es un WidgetId válido
}
```

### Acceder a valores del enum

```typescript
import { ALL_WIDGET_IDS } from '@intaqalab/domain-trial-execution';

// Iterar sobre todos los widgets
ALL_WIDGET_IDS.forEach((id) => {
  const config = getWidgetConfig(id);
  console.log(config.titleKey);
});
```

---

## 🔄 Flujo de sincronización

```
┌─────────────────────────────────────────┐
│  Usuario interactúa con grid            │
│  (añade/remueve/reordena widgets)       │
└──────────────┬──────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────┐
│  WidgetStateService actualiza en memoria│
│  (PlacedWidget[] signal)                │
└──────────────┬──────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────┐
│  Usuario hace clic "Guardar"            │
└──────────────┬──────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────┐
│  preferencesStore.savePreferences()     │
│  - Convierte PlacedWidget[] a           │
│    SavedWidgetConfig[]                  │
└──────────────┬──────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────┐
│  WidgetPreferencesService.               │
│  upsertWidgetPreferences()              │
│  - HTTP PUT al backend                  │
└──────────────┬──────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────┐
│  Backend persiste en DB                 │
│  y retorna WidgetPreferences            │
└──────────────┬──────────────────────────┘
               │
               ▼
┌─────────────────────────────────────────┐
│  preferencesStore actualiza              │
│  su estado signal                       │
└─────────────────────────────────────────┘
```

---

## 🐛 Debugging

### Verificar widgets registrados

```typescript
import { ALL_WIDGET_IDS, WIDGET_REGISTRY } from '@intaqalab/domain-trial-execution';

console.log('Total widgets:', ALL_WIDGET_IDS.length);
console.log('Registry:', WIDGET_REGISTRY);
```

### Verificar estado de preferencias

```typescript
import { ExecutionStore } from '@intaqalab/domain-trial-execution';

const store = inject(ExecutionStore);
console.log('Preferences user:', store.preferencesByUser());
console.log('Preferences role:', store.preferencesByRole());
```

### Validar IDs

```typescript
import { isValidWidgetId } from '@intaqalab/domain-trial-execution';

const testId = 'shot';
if (isValidWidgetId(testId)) {
  console.log('✓ ID válido:', testId);
} else {
  console.log('✗ ID inválido:', testId);
}
```

---

## 📚 References

- [WidgetId Enum](../libs/domain/trial/execution/src/lib/execution/models/widget-id.enum.ts)
- [Widget Registry](../libs/domain/trial/execution/src/lib/execution/models/widget-registry.ts)
- [Execution Grid Models](../libs/domain/trial/execution/src/lib/execution/models/execution-grid.models.ts)
- [Execution Store](../libs/domain/trial/execution/src/lib/+state/execution.store.ts)
- [Granular execution data-access](../libs/domain/trial/execution/src/lib/data-access/execution/)
- [ExecutionService deprecated facade](../libs/domain/trial/execution/src/lib/services/execution.service.ts)

## Transiciones de estado

Las transiciones usan `ExecutionTransitionService` en `data-access/execution/state/`, coordinado por store/facade del shell. Después de una transición exitosa se recargan estado global y progreso de disparos. No añadir HTTP de transición al diálogo ni asumir que cerrar un diálogo recarga datos; verificar flujo vigente y ADR-032 antes de cambiarlo.

---

## 🎨 Feedback de estado Calibry (ADR-033)

Las salidas readonly calculadas por Calibry aplican `[intaCalibryStatus]` en su `mat-form-field`. Sin estado no hay estilo.

| Estado API    | Borde           | Extra                       |
| ------------- | --------------- | --------------------------- |
| sin estado    | por defecto     | —                           |
| `NO_DATA`     | gris            | —                           |
| `PENDING`     | warning         | valor atenuado              |
| `CALCULATING` | primary + pulso | valor atenuado, `aria-busy` |
| `UP_TO_DATE`  | success         | —                           |
| `ERROR`       | error           | mensaje en badge            |

## 🛑 Widgets Autónomos (Exclusión de refresco por `updatedAt`)

Por defecto, el polling de `GET /execution/state` en `withGeneralData` (`general-data.feature.ts`) compara `state.updatedAt` y, cuando detecta un cambio, refresca los recursos globales de seguimiento/progreso y actualiza `activeSerieId` y `activeShotId`.

Cuando un widget debe ser **autónomo** (gestionar su propia carga inicial sin re-ejecutar peticiones ni alterar su estado local ante cambios de `updatedAt`):

1. **Estado y métodos en `ExecutionStore` (`withGeneralData`)**:
   - `autonomousWidgets: Set<WidgetId>` (inicializado con `DEFAULT_AUTONOMOUS_WIDGETS = [WidgetId.SEGUIMIENTO]`).
   - `registerAutonomousWidget(widgetId: WidgetId): void`
   - `unregisterAutonomousWidget(widgetId: WidgetId): void`
   - `isWidgetAutonomous(widgetId: WidgetId): boolean`
2. **Declaración en el componente (`BaseFormWidgetComponent`)**:
   - Establecer `protected override readonly autonomousWidgetType = WidgetId.SEGUIMIENTO;` en el widget.
   - `BaseFormWidgetComponent` registra el widget en `ngOnInit()` y lo desregistra en `ngOnDestroy()`.
3. **Guard en efectos de sincronización**:
   - Antes de lanzar refrescos dependientes de `updatedAt`, comprobar `!untracked(() => store.isWidgetAutonomous(WidgetId.<ID>))`.

---

## ⚙️ Asignación de Equipos y Consumo en Widgets (Selector de Equipos)

### 🎯 Visión General (Funcional 4.3)

El módulo de **Asignación de Equipos** permite vincular los equipos de medida de Calibry requeridos por la planificación a las series y disparos del ensayo. Los equipos asignados alimentan directamente los desplegables y campos de selección de los widgets durante la ejecución.

### 📐 Arquitectura de Dos Capas

1. **Capa Diálogo (`EquipmentSelectorDialog` + `EquipmentSelectorStore`):**
   - Store local de ciclo de vida efímero que gestiona la edición tabular por familias (tags).
   - **Velocidad inicial:** cada radar Doppler y cada antena sólo pueden asignarse una vez por disparo. Los equipos seleccionados siguen visibles, pero deshabilitados en otras filas que compartan al menos un disparo, incluso entre páginas. Pueden reutilizarse en disparos distintos; las filas sin disparos no bloquean equipos. Los disparos ocupados por el mismo radar o antena en otra fila también permanecen visibles, pero deshabilitados; la selección automática por series excluye esos disparos. Cambiar equipos o disparos, o eliminar la fila, actualiza la disponibilidad.
   - Inyecta `EquipmentPlanningService` para resolver medidas planificadas (`GET /measures`) y catálogo.
   - **Regla de visibilidad dinámica:** Sólo se muestran las etiquetas (tags) que cumplen simultáneamente dos criterios:
     - Autorizadas según el rol de la unidad técnica del usuario (`resolveVisibleEquipmentTags`).
     - Planificadas activamente para el ensayo (`enabledTagIds`).
     - **Las etiquetas no planificadas o no autorizadas no se muestran en pantalla** (cero chips deshabilitados).
   - Emite `{ action: 'save', equipments: EquipmentMagnitudeSelectionGroup[] }` al confirmar.

2. **Capa Global (`ExecutionStore` + `withEquipmentSelector`):**
   - Mantiene el estado persistido de asignaciones de equipos a nivel de ensayo.
   - Orquesta la mutación vía `PUT /equipment-selection` y sincroniza reactivamente vía `GET /equipment-selection`.

### 🔄 Flujo de Persistencia y Sincronización (PUT / GET)

```mermaid
sequenceDiagram
    participant User as Usuario / UI
    participant Dialog as EquipmentSelectorDialog
    participant Facade as ExecutionPageFacadeService
    participant Store as ExecutionStore (withEquipmentSelector)
    participant API as granular execution data-access services
    participant Widgets as Execution Widgets

    User->>Dialog: Confirma asignación ("Guardar")
    Dialog-->>Facade: close({ action: 'save', equipments })
    Facade->>Store: updateEquipmentSelections(equipments)
    Store->>API: updateEquipmentSelector(trialId, apiPayload) [PUT]
    Store->>Store: patchState(equipments, selections locales inmediatas)
    API-->>Store: updateEquipmentSelectorResource status === 'resolved'
    Note over Store: effect detecta PUT exitoso y lanza GET
    Store->>API: getEquipmentSelector(trialId) [GET]
    API-->>Store: equipmentSelectorRemote.value() actualizado
    Store->>Store: patchState(equipments, selections sincronizadas)
    Store-->>Widgets: Signals reactivos actualizan campos y selects automáticamente
```

### 🧩 Consumo en Widgets (`libs/domain/trial/execution/src/lib/execution/widgets`)

Los widgets inyectan `ExecutionStore` para acceder de forma reactiva a las asignaciones de equipos:

```typescript
import { Component, computed, inject } from '@angular/core';

import { ExecutionStore } from '../../../+state/execution.store';
import { EquipmentTypeEnum } from '../../models/equipment.models';

@Component({
  selector: 'inta-my-execution-widget',
  template: `
    @for (equipo of activeShotEquipments(); track equipo.itemId) {
      <span>{{ equipo.itemId }}</span>
    }
  `,
})
export class MyExecutionWidget {
  readonly #store = inject(ExecutionStore);

  // 1. Asignaciones aplanadas completas
  readonly allSelections = computed(() => this.#store.equipmentSelector().selections);

  // 2. Asignaciones agrupadas por tag
  readonly groupedEquipments = computed(() => this.#store.equipmentSelector().equipments);

  // 3. Filtrar equipos asignados para la serie y disparo actualmente activos
  readonly activeShotEquipments = computed(() => {
    const activeSerieId = this.#store.activeSerieId();
    const activeShotId = this.#store.activeShotId();
    if (!activeSerieId || !activeShotId) return [];

    return this.allSelections().filter(
      (sel) => sel.series.includes(activeSerieId) && sel.disparos.includes(activeShotId),
    );
  });

  // 4. Filtrar por categoría de instrumento (ej. Cámaras climáticas, Sensores, etc.)
  readonly climaticChambers = computed(() =>
    this.allSelections().filter((sel) => sel.categoryId === EquipmentTypeEnum.CLIMATIC_CHAMBER),
  );
}
```

### 📚 Señales expuestas por `ExecutionStore` (`withEquipmentSelector`)

| Señal                            | Tipo                                     | Descripción                                                                                              |
| :------------------------------- | :--------------------------------------- | :------------------------------------------------------------------------------------------------------- |
| `equipmentSelector().equipments` | `EquipmentMagnitudeSelectionGroup[]`     | Asignaciones agrupadas por familia de magnitud (`id: EquipmentMagnitudeTagEnum`).                        |
| `equipmentSelector().selections` | `EquipmentItemSelection[]`               | Lista aplanada de asignaciones con `itemId`, `categoryId`, `series`, `disparos`, `magnitude`, `channel`. |
| `equipmentSelectorRemote()`      | `EquipmentSelectionApiList \| undefined` | Datos crudos del backend provenientes de `equipmentSelectorResource` (`httpResource`).                   |
| `isLoadingEquipmentSelector()`   | `boolean`                                | Indica si el GET de asignaciones de equipos está en progreso.                                            |
| `isUpdatingEquipmentSelector()`  | `boolean`                                | Indica si el PUT de asignaciones de equipos está en progreso.                                            |

## 🔗 Datos de Planning en widgets

Los datos planificados (series/disparos, conditions, measures, munitions, armament, tarado) se leen de `@intaqalab/data-access-planning`, nunca con HTTP propio:

- Servicios query (`PlanningSeriesService`, `PlanningConditionsService`, `PlanningMeasuresService`, `PlanningMunitionsService`, `PlanningArmamentService`, `PropellantChargeParametersService`) con `httpResource`; el contexto lo fija el shell `Execution` vía `PlanningTrialContextService`.
- Selector serie/disparo: `injectTrialShots()`; etiquetas de disparo: `formatShotLabel(globalNumber, index, 'plain' | 'padded')`.
- Selectores puros: `getSeriesById`, `getShotById`, `getMeasureByMagnitudeCode`, `getMunitionConfigsByShotId`, `getArmamentByShotId`.
- Regla: `npm run check:planning-urls`.
- Revisión (ADR-029): todos estos GET envían `?revision=execution` (token `PLANNING_REVISION`, default `execution`); no añadir queries de planning sin `planningRevisionParams`.

### 🎯 Helpers reactivos de Munición y Almacén por Disparo (ADR-019)

Para consumir la configuración planificada de municiones por disparo y cruzarla con los catálogos/stock del almacén (`libs/domain/trial/execution/src/lib/data-access`), se proporcionan los siguientes helpers:

```typescript
import {
  injectComponentDenominations,
  injectDenominationBatches,
  injectMunitionTypes,
  injectShotMunitionComponents,
} from '@intaqalab/domain-trial-execution';

// 1. Obtener componentes planificados para el disparo activo
const shotComponentsHandle = injectShotMunitionComponents({
  fireTrialId: computed(() => store.fireTrialId()),
  seriesId: computed(() => activeSerieId()),
  shotId: computed(() => activeShotId()),
});
const componenteOptions = shotComponentsHandle.options; // Signal<ShotMunitionComponentOption[]>

// 2. Denominaciones de almacén para el componente seleccionado
const denominationsHandle = injectComponentDenominations({
  munitionTypeId: computed(() => selectedComponentId()),
  planned: computed(() => selectedComponent()?.planned ?? null),
});
const denominacionOptions = denominationsHandle.options; // Signal<DenominationOption[]>

// 3. Lotes disponibles en almacén para la denominación seleccionada
const batchesHandle = injectDenominationBatches({
  denominationId: computed(() => selectedDenominationId()),
  plannedBatch: computed(() => selectedComponent()?.planned.batch ?? null),
});
const loteOptions = batchesHandle.options; // Signal<BatchOption[]>
```
