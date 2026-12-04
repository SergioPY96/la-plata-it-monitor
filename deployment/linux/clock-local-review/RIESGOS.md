# Reloj local DVR: investigación y riesgos previos al despliegue

14/11/2026. La revisión de Ubuntu se limitó a lecturas PostgreSQL y al estado NTP; no se consultaron DVR adicionales ni se modificó configuración.

La implementación anterior confirma fecha distinta o más de una hora de diferencia, y abre incidencias independientes por offset de zona. La captura actual contiene 63 DVR y 126 comprobaciones guardadas: 62 relojes son verificables, uno presenta timeout y existen 12 incidencias de zona. El servidor informa `NTP=yes` y `NTPSynchronized=yes`.

El candidato compara los componentes locales del reloj con la referencia del servidor expresada en Paraguay. La zona configurada se conserva como información, sin constituir una falla. Una fecha distinta o diferencia absoluta mayor a 900 segundos puede confirmar una incidencia crítica, siempre tras dos lecturas. El intervalo continúa en 300 segundos.

| Riesgo | Tratamiento y validación |
| --- | --- |
| Zona UTC+08/−04/−05 con reloj local correcto | Se comparan los componentes locales; el offset no crea un desfase ficticio. Se probaron variantes reales guardadas y sintéticas. |
| Respuesta UTC explícita, local o contradictoria | UTC se convierte para la referencia; local conserva su reloj. Una declaración contradictoria o desconocida se rechaza como No verificable. |
| Fecha o año incorrectos | Se conserva la fecha/hora local original, sin introducir reglas históricas de horario de verano de Paraguay en un año erróneo. |
| Latencia, precisión de segundos y medianoche | Se usa el punto medio de la petición. Una lectura dentro de la incertidumbre del umbral o del cambio de día queda No verificable; no confirma falla ni recuperación. |
| Retraso menor a 15 minutos que cruza medianoche | Si dos lecturas concluyentes muestran otro día, habrá alerta de fecha aunque el desfase sea menor a 15 minutos, conforme al criterio solicitado. No se confundirá con la ambigüedad de segundos causada por latencia. |
| Umbral de 15 minutos | Estrictamente mayor a 900 segundos. La incertidumbre puede retrasar una conclusión cerca del límite; la interfaz lo explica. |
| Ubuntu sin referencia NTP válida o con cambio brusco del reloj | No verificable. Se mantienen los controles previos y no se usa una zona de Windows como fuente de tiempo. |
| Apagado, desconexión o respuesta inválida | No se infiere una falla horaria. La lectura fallida corta la secuencia; después se exigen dos lecturas reales para confirmar falla o recuperación. |
| Incidencias antiguas exclusivamente de zona | No se crean nuevas. Las existentes pasan al historial después de dos lecturas verificables, mediante `status_changed` y nota de cambio de criterio, sin afirmar que se corrigió el DVR. Un equipo sin comunicación conserva la evidencia anterior hasta poder verificarlo. |
| Historial y grabaciones | No se reescriben checks históricos ni se alteran los perfiles de búsqueda de grabaciones. La advertencia expresa una posible afectación, no daño confirmado de videos. |
| Despliegue y reversión | Solo dos módulos backend, sin DDL ni cambios de intervalos. Mantener manager, guardián, respaldos y reversión; verificar cliente Tauri antes de reemplazar el acceso directo. |

Pruebas locales: 21 casos unitarios de política/reloj, 13 de integración PostgreSQL y nueve de presentación. Las suites completas iniciales pasaron con 417 pruebas backend y 188 de escritorio. Se registró la revisión de procedencia preservando las aprobaciones anteriores y sus snapshots; no se desactivaron los controles de integridad.

La reevaluación aislada de las 126 lecturas guardadas no generó fallas de reloj ni de zona: 62 equipos verificables y uno No verificable. Esto valida esos datos, no garantiza la disponibilidad futura ni la interpretación de firmwares que no proporcionen información suficiente.

Antes de publicar deben pasar las pruebas nativas Ubuntu/Node.js 24/PostgreSQL 16, la comprobación de empaquetado/HTTPS/autorización Tauri, el respaldo y los controles del manager. La publicación no debe forzarse si falla cualquiera de estos requisitos.
