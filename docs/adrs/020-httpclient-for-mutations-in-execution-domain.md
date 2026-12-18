# ADR-020: Use HttpClient for Mutations in Trial Execution Domain

**Estado:** Aceptado
**Fecha:** 2026-11-03
**Autores:** INTAQALAB Architecture Team

## Contexto

En el dominio de ejecución de ensayos de tiro (`libs/domain/trial/execution`), el botón global "Guardar" de la cabecera (`Execution`) orquesta el guardado masivo de widgets dirty mediante `WidgetStateService.saveAllDirtyForms()`. Implementación actual lanza `saveForm()` concurrentemente con `Promise.all`; cada widget espera su propia mutación.

Históricamente, se intentó unificar todas las operaciones de red bajo la API reactiva `httpResource` de Angular. Sin embargo, en escenarios de mutación (POST, PUT, DELETE) y especialmente en guardados masivos o secuenciales (múltiples widgets sucios o bucles por serie/disparo como en `setProfileReadiness`), este enfoque presentaba graves problemas arquitectónicos:

1. **Semántica `switchMap` y cancelaciones `AbortController`:** `httpResource` es un primitivo reactivo declarativo diseñado para consultas de lectura (GET). Cuando la señal de parámetros que alimenta el recurso cambia mientras una petición está en vuelo, `httpResource` aborta automáticamente la petición anterior mediante `AbortController`. En consecuencia, al guardar varios widgets o series seguidas, **solo se guardaba la última llamada**.
2. **Colapso síncrono de señales:** Cuando dos operaciones disparan `params.set(...)` sobre el mismo recurso en el mismo ciclo síncrono o microtask, el contenedor de señales descarta el primer valor (glitch-free semantics), impidiendo que la primera petición llegue a emitirse.
3. **Sobreingeniería y fragilidad en Zoneless:** Para transformar `httpResource` en un flujo imperativo con promesas se requerían helpers artificiales (`#awaitResourceValue`, `toObservable`, `filter`, `take(1)`), propensos a carreras y transiciones perdidas entre iteraciones secuenciales.
4. **Métodos sin promesa (`void`):** Algunas implementaciones históricas solo actualizaban señales de recursos y no retornaban `Promise`, por lo que el shell podía dar por terminado el guardado antes de confirmar escritura.

## Decisión

Se adopta una separación clara de responsabilidades en `libs/domain/trial/execution` según el tipo de operación HTTP:

1. **Consultas de lectura (GET):** Mantienen el uso de `httpResource` con el patrón _Signal Trigger Pattern_ (`resource = httpResource(() => ...)`), beneficiándose de la reactividad pura, cacheado declarativo y ciclo de vida de componentes.
2. **Mutaciones y comandos de escritura (POST, PUT, PATCH, DELETE):** Se implementan en servicio de dominio de `data-access` mediante `HttpClient` privado, encapsulado con `firstValueFrom(this.#http.put<T>(url, body))` o `this.#http.post<T>(url, body)`. La ubicación granular vigente se define en ADR-025; no añadir operaciones nuevas a `ExecutionService`.
   - Se crean métodos imperativos asíncronos (`updateShotArmament`, `updateShotVelocity`, `updateJltShotData`, etc.) que retornan directamente un `Promise<T>` nativo.
   - Los métodos de mutación en servicios granulares retornan `Promise<T>` nativa; `saveForm()` invoca y espera cada mutación con `await`.
   - `saveAllDirtyForms()` espera al `Promise.all` de widgets dirty. Cada write es independiente y no abortable; no requiere serialización artificial entre widgets.
3. **Encapsulación arquitectónica:** Los componentes y widgets nunca consumen `HttpClient` directamente; toda interacción HTTP permanece estrictamente aislada dentro de `data-access`.

## Consecuencias

### Positivas

- **Resolución definitiva de cancelaciones:** Cada petición de guardado es una transacción HTTP aislada e independiente; ninguna mutación es abortada por llamadas posteriores.
- **Guardado garantizado:** Cada formulario dirty espera su propia escritura y el shell espera el `Promise.all` completo antes de informar guardado finalizado.
- **Eliminación de sobreingeniería:** Se erradican las señales sintéticas de parámetros de actualización (`#update*Params`), los triggers artificiales y los hacks basados en `toObservable(isLoading)`.
- **Compatibilidad total con Vitest:** Los tests continúan verificándose de forma determinista a través de `HttpTestingController` (`httpMock.expectOne()`), sin retrasos ni carreras de microtasks.

### Negativas / Consideraciones

- Los componentes que requieran exponer un estado de carga local durante la mutación deben gestionar una señal `isSaving` local o recibir el flag del shell (`ExecutionHeader.isSaving`).
- La referencia original a mutaciones dentro de `ExecutionService` quedó reemplazada por ADR-025. Esta ADR fija CQS; ADR-025 fija ubicación y familia de servicio.
