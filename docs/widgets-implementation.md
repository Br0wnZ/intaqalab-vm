> **Snapshot histórico de implementación, fechado 2026-12-02.** Las tablas de abajo describen el estado observado entonces; no son matriz vigente ni deben usarse para decidir comportamiento nuevo. Contrastar siempre código, API y tests. Para onboarding y reglas actuales, consultar [Guía de relevo de widgets](EXECUTION_WIDGETS_HANDOVER.md) y [catálogo de widgets](WIDGET_SYSTEM.md).

Criterio histórico: **implementado** = mismo patrón que Velocidades: borradores por serie/disparo/equipo y envío de todos los equipos cuando el contrato API lo permite.

| Componente                                                   | Implementado | API array PUT/GET                          |
| ------------------------------------------------------------ | ------------ | ------------------------------------------ |
| Introducción de datos de Topografía                          | Sí           | No                                         |
| Introducción de datos de municiones                          | Sí           | Sí (`components[]`, `weightData[]`)        |
| Introducción de datos – Presión con manómetros               | No           | Sí (`manometerPressuresData[]`)            |
| Introducción de datos – Presión IPG                          | No           | Sí (`ipgPressuresData[]`)                  |
| Introducción de datos – Velocidades                          | Sí           | Sí (`velocities[]`)                        |
| Introducción de datos – Presión con sensores piezoeléctricos | No           | Sí (`piezoPressures[]`, máx. 4 posiciones) |
| Introducción de datos de Trayectografía                      | Sí           | No                                         |
| Introducción de datos de Nivel acústico                      | Sí           | No                                         |
| Seguridad                                                    | No           | No                                         |
| Introducción de datos de vídeo                               | Sí           | No                                         |

Notas:

- **Manómetros y piezo** ya envían varios equipos del disparo actual, pero no conservan borradores al cambiar de disparo. Por eso figuran como **No** respecto al patrón completo.
- **IPG** solo carga y guarda el primer par `ipgSensorId`/`micromoduleId`; la API admite varios.
- **Topografía, Trayectografía, Acústico y Vídeo** usan endpoints unitarios: guardan borradores en memoria, pero el PUT envía solo el equipo visible. Vídeo admite un bloque AV y uno C.
- **Seguridad** no tiene endpoint de equipos; `security-countdown` es un objeto de cuenta atrás, sin array.
- **Municiones** permite varios componentes y varias balanzas por componente mediante `weightData[]`.

---

## Actualización — 2026-12-02 12:00

Tabla actualizada — 11 widgets:

| Componente     | Borrador por serie/disparo/equipo                    | Envío al guardar                     | API admite array en GET/PUT                                                  |
| -------------- | ---------------------------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------- |
| Velocidades    | Sí                                                   | Todos los equipos del disparo        | Sí — `velocities[]`                                                          |
| Vídeo          | Sí                                                   | Bloques AV/C presentes               | Parcial — `highSpeedVideoData` + `conventionalVideoData` (objetos, no array) |
| Topografía     | Sí                                                   | Solo equipo visible                  | No — `topographyData` unitario                                               |
| Nivel acústico | Sí                                                   | Solo equipo visible                  | No — `acousticLevelData` unitario                                            |
| Armamento      | Sí                                                   | Solo arma/tubo visible               | No — `weaponId` + `tubeId` unitarios                                         |
| Municiones     | Sí                                                   | Todos los `components[]` del disparo | Sí — `components[]` / `munitionData[]`                                       |
| Trayectografía | Sí                                                   | Solo radar visible                   | No — `trajectographyData` unitario                                           |
| Manómetros     | Sí — por tupla manómetro/crusher/palpador            | Lista completa del disparo           | Sí — `manometerPressuresData[]`                                              |
| IPG            | Sí — por pareja sensor/micromódulo                   | Array completo de pares              | Sí — `ipgPressuresData[]`                                                    |
| Piezo          | Sí — 4 posiciones + diferencial + tiempos            | Array completo de posiciones         | Sí — `piezoPressures[]` (máx. 4)                                             |
| Seguridad      | Sí — 5 bloques (prueba, blanco, boca, cierre, pique) | Solo memoria local, sin HTTP         | No — solo existe `security-countdown`; sin endpoint de datos                 |

**Cambio respecto a tabla anterior:** Seguridad pasa de _no implementado_ a _implementado (borrador local)_.

Verificación: suite `execution` **113 archivos / 1.244 tests** PASS; lint sin errores; build `intaqalab:development` PASS; Prettier y `git diff --check` PASS.
