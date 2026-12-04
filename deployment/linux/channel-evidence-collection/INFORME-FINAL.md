# Evidencia ISAPI: resultado de captura controlada

Captura finalizada y desactivada; salud del backend validada.

Ventana: 2026-11-19T18:27:46.899Z → 2026-11-20T01:27:46.899Z (UTC). Exportación: 2026-11-20T01:28:03.723Z.

Cobertura 62/63 equipos; registros 87; descartados 0. Sin consultas adicionales a DVR ni cambios del parser.

| Modelo / firmware | Registros | Respuestas | Raíces | Pares contemporáneos | Numeración 0 candidata | Canales desconocidos candidatos |
| --- | ---: | --- | --- | ---: | ---: | ---: |
| DS-7104HGHI-M1/T / V4.83.600 | 4 | unrecognized_schema: 4 | ChanStatusList | 4 | 0 | 0 |
| DS-7108HGHI-M1 / V4.83.610 | 2 | unrecognized_schema: 2 | ChanStatusList | 2 | 0 | 6 |
| DS-7108HGHI-K1 / V4.30.204 | 3 | unrecognized: 3 | other | 3 | 0 | 0 |
| DS-7104HGHI-F1 / V3.4.88 | 9 | malformed: 9 |  | 9 | 0 | 0 |
| DS-7104HGHI-M1 / V4.75.011 | 2 | unrecognized: 2 | ChanStatusList | 2 | 0 | 0 |
| other / V4.83.613 | 2 | unrecognized_schema: 2 | ChanStatusList | 2 | 0 | 0 |
| DS-7104HGHI-F1 / V3.4.84 | 4 | malformed: 4 |  | 4 | 0 | 0 |
| DS-7104HGHI-F1 / V3.4.89 | 10 | malformed: 10 |  | 10 | 0 | 0 |
| DS-7104HGHI-K1 / V4.30.202 | 2 | unrecognized: 2 | other | 2 | 0 | 0 |
| DS-7116HGHI-K1 / V4.30.301 | 2 | unrecognized: 2 | other | 2 | 0 | 0 |
| DS-7104HGHI-M1 / V4.71.400 | 5 | unrecognized: 5 | ChanStatusList | 5 | 0 | 0 |
| DS-7104HGHI-M1/T / V4.83.614 | 2 | unrecognized_schema: 2 | ChanStatusList | 2 | 0 | 4 |
| DS-7104HGHI-F1 / V3.4.1 | 3 | malformed: 3 |  | 3 | 0 | 0 |
| DS-7104HGHI-F1 / V3.4.81 | 10 | malformed: 10 |  | 10 | 0 | 0 |
| DS-7104HGHI-M1 / V4.71.411 | 5 | unrecognized: 5 | ChanStatusList | 5 | 0 | 0 |
| DS-7104HGHI-M1 / V4.70.170 | 2 | unrecognized: 2 | other | 2 | 0 | 0 |
| DS-7108HGHI-M1 / V4.71.400 | 1 | unrecognized: 1 | ChanStatusList | 1 | 0 | 0 |
| DS-7108HGHI-M1 / V4.70.170 | 2 | unrecognized: 2 | other | 2 | 0 | 0 |
| DS-7104HGHI-F1 / V4.30.122 | 2 | unrecognized: 2 | other | 2 | 0 | 0 |
| DS-7104HGHI-F1 / V3.4.83 | 4 | malformed: 4 |  | 4 | 0 | 0 |
| other / V3.4.83 | 1 | malformed: 1 |  | 1 | 0 | 0 |
| DS-7108HGHI-F1/N / V4.30.120 | 1 | unrecognized: 1 | other | 1 | 0 | 0 |
| DS-7104HGHI-K1 / V4.30.204 | 2 | unrecognized: 2 | other | 2 | 0 | 0 |
| DS-7108HGHI-M1 / V4.75.000 | 1 | unrecognized: 1 | ChanStatusList | 1 | 0 | 0 |
| DS-7104HGHI-F1 / V4.30.120 | 3 | unrecognized: 3 | other | 3 | 0 | 0 |
| DS-7104HGHI-F1 / V3.4.891 | 1 | malformed: 1 |  | 1 | 0 | 0 |
| other / V4.30.122 | 1 | unrecognized: 1 | other | 1 | 0 | 0 |
| DS-7104HGHI-F1 / V4.30.101 | 1 | unrecognized: 1 | other | 1 | 0 | 0 |

Los candidatos son una hipótesis técnica, no señal confirmada ni permiso para reclasificar. La base de numeración y los bits deben contrastarse contra pérdidas/recuperaciones reales del mismo perfil. No se puede sumar como cámaras verificadas una resolución configurada, una respuesta incompleta ni una muestra sin correspondencia temporal.

Siguiente mejora: revisar el esquema y la numeración observados por perfil; solo después implementar una normalización restringida con regresiones sobre NO VIDEO y recuperaciones. Para perfiles incompatibles o sin evidencia se conserva No verificable. No se implementaron métodos nuevos.

## Envoltura y numeracion

- DS-7104HGHI-M1/T / V4.83.600: 4 muestras completas con numeracion desde 1; 0 desde 0; 16 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- DS-7108HGHI-M1 / V4.83.610: 2 muestras completas con numeracion desde 1; 0 desde 0; 4 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {"PAL":6}.
- DS-7108HGHI-K1 / V4.30.204: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- DS-7104HGHI-F1 / V3.4.88: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- DS-7104HGHI-M1 / V4.75.011: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- other / V4.83.613: 2 muestras completas con numeracion desde 1; 0 desde 0; 16 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- DS-7104HGHI-F1 / V3.4.84: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- DS-7104HGHI-F1 / V3.4.89: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- DS-7104HGHI-K1 / V4.30.202: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- DS-7116HGHI-K1 / V4.30.301: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- DS-7104HGHI-M1 / V4.71.400: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- DS-7104HGHI-M1/T / V4.83.614: 2 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {"Lite":4}.
- DS-7104HGHI-F1 / V3.4.1: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- DS-7104HGHI-F1 / V3.4.81: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- DS-7104HGHI-M1 / V4.71.411: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- DS-7104HGHI-M1 / V4.70.170: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- DS-7108HGHI-M1 / V4.71.400: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- DS-7108HGHI-M1 / V4.70.170: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- DS-7104HGHI-F1 / V4.30.122: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- DS-7104HGHI-F1 / V3.4.83: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- other / V3.4.83: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- DS-7108HGHI-F1/N / V4.30.120: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- DS-7104HGHI-K1 / V4.30.204: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- DS-7108HGHI-M1 / V4.75.000: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- DS-7104HGHI-F1 / V4.30.120: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- DS-7104HGHI-F1 / V3.4.891: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- other / V4.30.122: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.
- DS-7104HGHI-F1 / V4.30.101: 0 muestras completas con numeracion desde 1; 0 desde 0; 0 concordancias y 0 conflictos frente a estados conocidos contemporaneos; candidatos {}.

Revisar primero una normalizacion restringida de ChanStatusList/ChanStatus, cuya envoltura difiere del contrato operativo actual. El costo potencial es cero solicitudes adicionales. Los candidatos no son una reduccion confirmada de canales desconocidos. No implementar la normalizacion ni interpretar PAL/Lite como senal sin revisar evidencia y regresiones por firmware.
