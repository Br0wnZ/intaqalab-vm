# ADR-031: Opt-in Pre-Execution Widget Data Entry

**Estado:** Aceptado  
**Fecha:** 2026-12-01  
**Autores:** Equipo INTAQALAB

## Contexto

El bloqueo de formularios de disparo solo habilitaba el disparo activo una vez iniciada la ejecución. Algunos datos se preparan con la prueba planificada, sin disparo activo. Una directiva visual por sí sola no protege el guardado global ni las configuraciones masivas.

## Decisión

Reutilizar `injectShotFormLock` con la opción explícita `allowBeforeExecution: true`. Antes del inicio permite editar una selección de serie/disparo no FIRED si `executionCapabilities().canEditSetup` lo permite. Después del inicio conserva las reglas existentes de disparo activo y edición histórica explícita. Los consumidores sin esta opción no cambian.

La directiva existente `intaReadonlyContent` consume la señal `readOnly()` y los métodos de guardado consultan la misma política. No se crea una segunda política basada exclusivamente en DOM.

- **W1 Preparación técnica (Armamento, Municiones, Velocidades, Presiones, Video y Trayectografía):** ya admite readiness y observaciones por serie.
- **W2 Preparación JLT:** ya admite preparación y observaciones; preparar no registra ni dispara automáticamente.
- **W6 Orientación de cámaras y W7 Orientación radar:** consulta de valores calculados y selección de equipo/serie/disparo; no convertir salidas calculadas en entradas manuales.
- **W18 Datos a la bola y W22 Armamento:** habilitar `allowBeforeExecution`.
- **W20 Municiones:** habilitar preparación solo para identificación. Pesadas y acondicionamiento conservan el bloqueo de ejecución.
- **W23 Criterios STANAG:** ya admite actualización previa.
- **W26 Datos del blanco:** mantener consulta de condiciones planificadas, disponible antes del inicio; no inventar un endpoint de escritura.
- **JLT MAO y Topografía MAO:** mantener `allowUnfiredShots`: admite todos los disparos no FIRED con permiso de configuración, sin edición histórica FIRED.

En W20 el guardado no depende de la pestaña visible. En preparación, el mapper usa `identificationOnly` para conservar los valores remotos de pesadas/acondicionamiento del PUT, incluidos precisión y timestamps completos. Las pestañas bloqueadas no participan en dirty/valid ni se marcan guardadas. La configuración masiva de acondicionamiento está bloqueada tanto en interfaz como en el método.

## Consecuencias

- Política reutilizable y opt-in, aplicada a lectura de estado, interfaz y persistencia.
- Las restricciones generales de prueba y de valores planificados continúan vigentes.
- No se amplían los permisos de los widgets de medición durante preparación.
- Los contratos de las vistas calculadas no se alteran: permitir uso previo no implica permitir sobrescribir resultados del backend.
- Se prueban preparación sin ejecución activa, transición a ejecución, selección FIRED, edición histórica existente y preservación de datos de munición.
