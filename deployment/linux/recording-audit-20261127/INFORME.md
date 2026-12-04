# Auditoría de grabaciones — 27/11/2026

## Resultado

Captura de **27/11/26, 10:43:21 a 27/11/26, 10:43:31, Paraguay**, sobre los resultados guardados del backend. Se verificaron **63 DVR, 304 canales y 65 sucursales**. Las sucursales 46 y 55 no tienen DVR registrado en esta captura; no se presume disponibilidad de equipos faltantes.

| Indicador | Resultado |
|---|---:|
| DVR con comprobación automática de grabaciones habilitada | **2 de 63**: 08 y 65 |
| Canales cubiertos por esas tareas automáticas | **12**: 08/01–08 y 65/01–04 |
| DVR sin comprobación automática de grabaciones | **61** |
| Grabación confirmada en los últimos resultados utilizables | **5 canales** |
| Falla de grabación confirmada | **0 canales** |
| Sin segmentos por movimiento en la última proyección | **0 canales** |
| No verificables | **299 canales** |
| Con señal confirmada y estado puntual HDD normal, sin grabación confirmada | **206 canales** |

**299 No verificables no significa 299 cámaras que no graban.** La ausencia de evidencia del monitor no prueba una falla del DVR. Una grabación confirmada acredita segmentos en la ventana consultada; no certifica continuidad de video ni reproducción íntegra de todos los archivos.

## Frecuencia configurada y observada

Ambos DVR automáticos están configurados cada **3600 segundos (60 minutos)**, con ventana móvil de **24 horas**, política **por movimiento**, perfil horario dvr_local validado y umbral de referencia de 60 minutos. El umbral no convierte ausencia por movimiento en fallo. El inventario confirma que ambos tienen monitoreo general efectivo; no se interpretó el valor por defecto de 3600 s de otros equipos como una tarea habilitada.

Ventana observada: **26/11/26, 10:43:21 → 27/11/26, 10:43:21**, 24 horas completas; incluye solo comprobaciones con source=automatic y hora de inicio dentro de esos límites. Se leyó historial paginado hasta cubrir íntegramente la ventana; los manuales y registros anteriores no se cuentan como tareas automáticas.

| Sucursal | Ejecuciones | Intervalo real mín / mediana / p95 / máx (min) | Duración mediana / p95 / máx (s) | Categorías |
|---|---:|---|---|---|
| 08 | 24 | 60.008 / 60.012 / 60.028 / 60.030 | 6.211 / 16.298 / 17.520 | normal: 3; timeout: 19; invalid_response: 2 |
| 65 | 24 | 60.007 / 60.012 / 60.021 / 60.029 | 1.805 / 2.077 / 2.153 | normal: 24 |

El intervalo es la separación entre inicios reales. La duración es fin−inicio; no son la misma medición ni equivalen al retraso frente al vencimiento programado. La API consultada no expone todos los due_at/leases del despachador: no se atribuye el timeout a cola, conexión o plazo total sin esa evidencia adicional.

## Política de grabación por canal

| Política registrada en el monitor | Canales |
|---|---:|
| Movimiento | 16: sucursal 03/01–04, 08/01–08, 65/01–04 |
| Continua | 0 |
| Desconocida | 288 |
| Por eventos | No distinguible: no existe esa categoría en el modelo actual |

Estos números describen **la política conocida por el monitor**, no una lectura de la programación real de los 63 DVR. Los cuatro canales de 03 tienen política de movimiento pero tarea automática deshabilitada y evidencia manual antigua. No se puede afirmar que los 288 desconocidos graben por movimiento, de forma continua o por eventos. No se consultaron las programaciones de los DVR.

## Estado actual de los dos DVR automáticos

- **08**, check 1154068, lectura finalizada 27/11/26, 10:33:50: canal 01 con grabación confirmada; **02–08 no verificables por timeout**. Existen evidencias anteriores por canal, conservadas en el CSV; no se reutilizan como éxito del último intento. Los canales 02–05 sí tienen señal reciente y HDD puntual normal, sin que la última búsqueda haya podido verificar su grabación. No se deduce falla de cámara o disco a partir del timeout.
- **65**, check 1154161, finalizado 27/11/26, 10:34:46: **01–04 con grabaciones confirmadas**. Los checks pueden terminar warning por cobertura parcial de otras franjas; se conserva la evidencia positiva específica del canal sin prometer cobertura total de 24 horas.
- Los HDD de ambos muestran estado normal y espacio libre reportado 0; ese dato aislado **no se interpreta como disco averiado ni como grabación detenida**. Los eventos HDD siguen no verificables por compatibilidad, por lo que “normal puntual” no descarta una falla intermitente.

## Por qué quedan canales no verificables

| Causa de la proyección actual | Canales | Interpretación |
|---|---:|---|
| Sin búsqueda guardada | 268 | No hay evidencia de segmentos; no equivale a ausencia de grabación |
| Resultado antiguo | 20 | Manuales antiguos en 01, 03, 28 y 64; no acreditan estado actual |
| Timeout | 7 | 08/02–08: consulta incompleta o detenida; causa precisa no demostrada aquí |
| Perfil horario sin validar | 4 | 09/01–04: existe búsqueda manual reciente, pero no se pueden validar sus fechas |

En sucursal **09**, canal 01 tiene segmentos reportados en bruto, pero el perfil horario y la política no están validados. No se reclasifica como grabación confirmada. 02–04 además tienen pérdida de señal; eso tampoco sustituye la comprobación independiente de grabación.

Los **206 canales con señal y HDD puntual normal sin grabación confirmada** se distribuyen en: 8 resultado antiguo; 193 sin búsqueda guardada; 4 búsqueda no verificable por timeout; 1 perfil horario de grabaciones sin validar. No son 206 fallas confirmadas. Su ubicación exacta está en la última columna del listado por canal.

## Inventario por sucursal y DVR

“Sin confirmar” = señal confirmada + HDD puntual normal + grabación no confirmada. Los detalles de cada cámara, consulta, último segmento y evidencia histórica están en [POR-CANAL.csv](POR-CANAL.csv) y [POR-CANAL.md](POR-CANAL.md). Una fecha histórica se identifica como tal; no se usa para afirmar una comprobación reciente.

| Sucursal | DVR ID · modelo | Canales | Grabaciones automáticas | Política monitor | Confirmada | Falla confirmada | No verificable | Sin confirmar |
|---|---|---:|---|---|---:|---:|---:|---:|
| 01 | 5 · DS-7108HGHI-M1 | 8 | No | Desconocida | 0 | 0 | 8 | 2 |
| 02 | 10 · DS-7108HGHI-M1 | 8 | No | Desconocida | 0 | 0 | 8 | 2 |
| 03 | 11 · DS-7104HGHI-F1 | 4 | No | Movimiento | 0 | 0 | 4 | 3 |
| 04 | 12 · DS-7108HGHI-M1 | 8 | No | Desconocida | 0 | 0 | 8 | 7 |
| 05 | 13 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 06 | 27 · DS-7108HGHI-F1/N | 8 | No | Desconocida | 0 | 0 | 8 | 1 |
| 07 | 14 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 0 |
| 08 | 6 · DS-7108HGHI-K1 | 8 | Sí · 60 min | Movimiento | 1 | 0 | 7 | 4 |
| 09 | 15 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 1 |
| 10 | 16 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 11 | 17 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 12 | 18 · DVR-108G-M1 | 8 | No | Desconocida | 0 | 0 | 8 | 4 |
| 13 | 19 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 3 |
| 14 | 20 · DS-7108HGHI-M1 | 8 | No | Desconocida | 0 | 0 | 8 | 7 |
| 15 | 21 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 0 |
| 16 | 22 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 17 | 23 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 18 | 24 · DS-7108HGHI-M1 | 8 | No | Desconocida | 0 | 0 | 8 | 7 |
| 19 | 25 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 1 |
| 20 | 29 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 21 | 30 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 22 | 31 · DS-7108HGHI-K1 | 8 | No | Desconocida | 0 | 0 | 8 | 8 |
| 23 | 32 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 24 | 33 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 25 | 34 · DS-7108HGHI-F1 | 8 | No | Desconocida | 0 | 0 | 8 | 4 |
| 26 | 8 · DS-7116HGHI-K1 | 16 | No | Desconocida | 0 | 0 | 16 | 12 |
| 27 | 35 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 2 |
| 28 | 36 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 0 |
| 29 | 37 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 30 | 38 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 31 | 39 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 32 | 40 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 33 | 41 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 2 |
| 34 | 42 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 0 |
| 35 | 43 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 3 |
| 36 | 44 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 37 | 45 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 38 | 46 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 3 |
| 39 | 48 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 1 |
| 40 | 47 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 41 | 49 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 42 | 50 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 43 | 51 · DS-7104HGHI-M1 | 4 | No | Desconocida | 0 | 0 | 4 | 2 |
| 44 | 52 · DS-7104HGHI-K1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 45 | 53 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 47 | 54 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 48 | 55 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 49 | 56 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 50 | 57 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 51 | 58 · DS-7104HGHI-M1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 52 | 59 · DS-7104HGHI-K1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 53 | 60 · DS-7104HGHI-M1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 54 | 61 · DS-7204HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 56 | 62 · DS-7104HGHI-M1 | 4 | No | Desconocida | 0 | 0 | 4 | 0 |
| 57 | 68 · DS-7104HGHI-M1 | 4 | No | Desconocida | 0 | 0 | 4 | 3 |
| 58 | 63 · DS-7104HGHI-M1 | 4 | No | Desconocida | 0 | 0 | 4 | 3 |
| 59 | 64 · DS-7104HGHI-F1 | 4 | No | Desconocida | 0 | 0 | 4 | 1 |
| 60 | 65 · DS-7104HGHI-M1 | 4 | No | Desconocida | 0 | 0 | 4 | 4 |
| 61 | 7 · DS-7104HGHI-K1 | 4 | No | Desconocida | 0 | 0 | 4 | 1 |
| 62 | 66 · DS-7104HGHI-M1 | 4 | No | Desconocida | 0 | 0 | 4 | 0 |
| 63 | 67 · DS-7104HGHI-M1/T | 4 | No | Desconocida | 0 | 0 | 4 | 0 |
| 64 | 26 · DS-7104HGHI-M1/T | 4 | No | Desconocida | 0 | 0 | 4 | 3 |
| 65 | 1 · DS-7104HGHI-M1/T | 4 | Sí · 60 min | Movimiento | 4 | 0 | 0 | 0 |

## Limitaciones y mejoras técnicamente viables

1. **Cobertura:** 61 DVR no tienen tarea de grabaciones activa. Preparar incorporación gradual solo después de validar por equipo política, canales, perfil horario, capacidades y presupuesto del programador. No habilitar los 63 por defecto.
2. **Timeouts de 08:** 19 de 24 comprobaciones tienen categoría timeout y dos invalid_response. Separar instrumentación de espera, conexión/Digest, respuesta, paginación y presupuesto total antes de modificar plazos. Este informe no demuestra una falla del HDD ni una regresión del scheduler. La última ejecución duró unos 6,7 s, por lo que tampoco se presume que agotara siempre el plazo global de 45 s.
3. **Búsquedas costosas:** evaluar un sondeo de segmentos recientes acotado, dejando la cobertura histórica de 24 horas como tarea independiente y presupuestada. Mantener evidencia de cobertura, paginación y categoría de error; probar con simuladores antes de cambiar producción. No asumir ahorro ni compatibilidad universal sin ensayo.
4. **Movimiento/eventos:** sin actividad no hay segmentos esperados. Una futura política por eventos debe distinguir modo conocido de actividad real, y apoyarse en evidencia adicional compatible; no abrir incidencias solo por ausencia. Las notificaciones del DVR serían complementarias si el modelo las permite, no prueba de grabación íntegra por sí solas.
5. **Horarios y políticas:** validar una vez los perfiles de equipos como 09 y documentar la política real por canal. No corregir timestamps por suposición ni modificar el reloj del DVR desde el monitor.
6. **Alertas:** conservar doble confirmación para ausencia bajo política continua validada, recuperación por nuevas evidencias y desconocido ante errores. Mostrar separadamente señal, salud puntual HDD, eventos HDD y segmentos; una falla no demuestra automáticamente la causa de otra.

No se implementó ninguna de estas mejoras durante esta auditoría.

## Alcance y evidencia

Se utilizó el lector nativo Dev existente, independiente de la autorización administrativa, mediante HTTPS normal y solo GET de información guardada: inventario, diagnostic-overview y recording-checks. **72 lecturas explícitas**, secuenciales para los 63 detalles, sin rutas que ejecuten diagnósticos. Se cerró únicamente el lector temporal y su servidor estático local al terminar; el cliente r5 de producción permaneció intacto. No se copió ni exportó ninguna autorización.

Cada diagnostic-overview utiliza internamente una transacción REPEATABLE READ / READ ONLY. La captura completa contiene fotografías por DVR, **no una única transacción SQL global**; las marcas generated_at y el intervalo de captura hacen explícita esa limitación. El monitoreo normal siguió funcionando y puede cambiar los resultados después de la captura.

El acceso SSH automático fue rechazado; no se intentaron contraseñas repetidas ni se hicieron cambios para habilitarlo. No hizo falta SSH: la autorización de lector existente permitió recoger la evidencia requerida. La auditoría no leyó programaciones reales ni realizó nuevas solicitudes ISAPI.

Validaciones locales: 63 identificadores de DVR únicos, 304 pares DVR/canal únicos, suma completa de clasificaciones y cobertura paginada de las 24 horas en ambos automáticos. No se transformaron datos ausentes en Normal. Fuentes de interpretación: backend/src/diagnostics/overview.js, recording-health.js, monitoring/recording-service.js e incidents/evaluate.js. Los resultados de clasificación son los entregados por el backend real.

Archivos: [evidencia saneada](EVIDENCIA.json), [análisis](ANALISIS.json), [inventario DVR](POR-DVR.csv), [canales](POR-CANAL.csv). Sin contraseñas, tokens, XML crudo ni IP de equipos exportadas.

**Sin cambios en Ubuntu, PostgreSQL, Windows de producción, DVR, intervalos, incidencias ni históricos. Cero consultas adicionales a DVR.** Solo se generaron este informe y sus archivos locales de auditoría.
