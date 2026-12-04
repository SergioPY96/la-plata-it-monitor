import fs from 'node:fs';import {fileURLToPath} from 'node:url';
const dir=fileURLToPath(new URL('.',import.meta.url)),r=JSON.parse(fs.readFileSync(dir+'/RESULTADOS.json','utf8'));
const csv=(head,rows)=>'\uFEFF'+[head,...rows].map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(';')).join('\r\n')+'\r\n';
const pad=n=>String(n).padStart(2,'0'),list=xs=>xs.length?xs.map(pad).join(', '):'—',pct=x=>x.toFixed(2)+'%';
fs.writeFileSync(dir+'/MODELOS.csv',csv(['modelo','firmware','sucursales','canales','intentos_busqueda_guardados','segmentos_reportados_guardados','lectura_programacion_confirmada'],r.models.map(m=>[m.model,m.firmware||'No verificado',list(m.branches),m.channels,list(m.storedSearchAttempts),list(m.storedPositiveSegments),'Pendiente: sin evidencia de tracks/capabilities'])));
const models='| Modelo | Firmware | Sucursales | Canales | Intentos de búsqueda guardados | Segmentos reportados | Programación real por API |\n|---|---|---|---:|---|---|---|\n'+r.models.map(m=>`| ${m.model} | ${m.firmware||'No verificado'} | ${list(m.branches)} | ${m.channels} | ${list(m.storedSearchAttempts)} | ${list(m.storedPositiveSegments)} | Pendiente |`).join('\n');
fs.writeFileSync(dir+'/MODELOS.md','# Compatibilidad por modelo y firmware\n\n63 DVR, 304 canales y 29 combinaciones modelo/firmware, según la captura del 27/11 a las 10:43 Paraguay. Un intento guardado no equivale a una respuesta válida. Segmentos reportados pueden ser antiguos o tener horario sin validar; no acreditan lectura de programación. Ninguna familia está certificada aquí para leer su horario por ISAPI. No se hereda firmware de otro DVR parecido, incluido 65.\n\n'+models+'\n');
const names=['Actual: 2 grabaciones/h','Lote simulado de 4','Lote simulado de 10','63 DVR, sanos','65 DVR, sanos','63, un tercio de búsquedas lentas','63, búsquedas al plazo de 45 s','63, 45 s y arranque sincronizado','2, estrés de todos los trabajos','63, estrés de todos los trabajos'];
const sim='| Escenario de 24 h | Carril grabaciones | Reloj cola p95 / máximo (s) | Grabaciones cola p95 / máximo (s) | Pendientes al corte |\n|---|---:|---|---|---:|\n'+r.simulations.map((s,i)=>`| ${names[i]} | ${pct(s.recordingLaneUtilizationPct)} | ${s.kinds.clock.delayP95} / ${s.kinds.clock.delayMax} | ${s.kinds.recordings.delayP95} / ${s.kinds.recordings.delayMax} | ${s.pending} |`).join('\n');
const report=`# Investigación de ampliación de cobertura de grabaciones

## Conclusión

**No corresponde activar de una vez la verificación de los 63 DVR.** Hay margen teórico para una ampliación horaria gradual, pero 08 tiene timeouts no resueltos, 09 carece de perfil horario validado y no existen respuestas guardadas de programación que certifiquen esa lectura en ninguno de los modelos. Recomiendo el piloto limitado definido en [PILOTO.md](PILOTO.md), pendiente de autorización.

Trabajo exclusivamente local: análisis de registros, código y documentación, **17 comprobaciones aisladas aprobadas y 10 escenarios simulados de 24 horas**. No se inició sesión en Ubuntu, no se hizo SQL ni ninguna petición adicional a los DVR, no se desplegó código y no se modificó Windows, intervalos o incidencias. Solo se escribieron los archivos de esta investigación.

## Evidencia usada y vigencia

La captura de cobertura es del **27/11/2026 10:43:21–10:43:31, Paraguay**: 63 DVR, 304 canales, 2 tareas horarias de grabaciones (08/65), 5 canales con segmentos confirmados y 299 no verificables. No son mediciones nuevas al momento de redactar.

La auditoría de cobertura contiene 24 ejecuciones por DVR en las 24 h anteriores al corte: 08 tiene 19 timeouts, dos invalid_response y tres resultados de categoría normal; 65 tiene 24 resultados de categoría normal. Las 11 solicitudes con detalle de transporte proceden de otro informe anterior: tramo posterior parcial 26/11 18:06:59 → 27/11 07:52:58,941. **No se mezcla ese conjunto de 11 con las 19 del período posterior ni se les atribuye automáticamente la misma fase de fallo.** Se conserva la limitación temporal de la observación general, todavía sin un cierre posterior de 24 horas demostrado por esta investigación.

## 1. Sucursal 08: dónde vence y qué falta demostrar

En los 11 timeouts detallados, la solicitud fallida fue la búsqueda de segmentos de los últimos 15 minutos, **posición 0**, en distintos canales. Se recibió el desafío Digest HTTP401 y se emitió la segunda petición. El límite de **4000 ms por intercambio HTTP** venció a los **4021–4108 ms**, sin respuesta final registrada.

| Etapa | Evidencia almacenada | Diagnóstico |
|---|---|---|
| Cola | Retrasos 0,561–1,736 s; check comenzó 19–136 ms después del inicio del trabajo | No consumió el plazo HTTP de cuatro segundos |
| Reloj | 14/14 lecturas correctas en cada DVR/tramo comparable | El acceso inicial funciona; no prueba que la búsqueda posterior responda |
| Digest | Desafío recibido, dos solicitudes emitidas; sin respuesta autenticada final | Un 401 del desafío conservado no es credencial rechazada |
| Página | Todos los 11 fallos detallados en position=0 | No se observó bloqueo de paginación en esos casos |
| Plazo total | Padres de 4,1–17,5 s, por debajo de 45 s | No fue agotamiento del plazo general |
| Exclusión por DVR | Cero solapamientos guardados con otros trabajos del monitor | Sin evidencia de competencia interna sobre el mismo DVR; iVMS u otros clientes no son visibles en estos registros |

La causa demostrada es **vencimiento del intercambio que esperaba la respuesta autenticada**. Falta distinguir segunda conexión TCP, tránsito de red y procesamiento/respuesta del DVR. No hay timestamps de connect/primeras cabeceras que permitan hacerlo; tampoco prueba de HDD dañado. El transporte usa agent:false y Connection:close, por lo que cada fase abre su propia conexión; esto es un dato de código, no prueba de que la conexión sea la culpable.

Ventanas anteriores comparables de 13,767 h, mismos canales, perfil de consulta y límites:

| DVR | Timeouts antes / después | POST de búsqueda antes / después | Media POST satisfactorios antes / después |
|---|---:|---:|---:|
| 08 | 1 / 11 | 107 / 51 | 721 / 2023 ms |
| 65 | 0 / 0 | 56 / 56 | 423 / 431 ms |

El número menor de solicitudes del 08 se debe al corte temprano, no a una mejora. Hubo timeouts antes de Fase 1.1 y el algoritmo de búsqueda conserva su hash verificado en la investigación anterior: no se demuestra una regresión nueva. Esas comparaciones no aíslan efectos de carga externa o diferencias de contenido grabado entre fechas.

No se aumentaron plazos ni reintentos. Próxima evidencia recomendada: tiempos de socket/conexión/desafío/cabeceras de las comprobaciones existentes, sin consultas nuevas, y contraste con Infraestructura. Las cuatro regresiones de transporte anteriores ya demostraron el mismo mecanismo con Digest simulado; se reutiliza su evidencia, no se declara que el simulador reproduzca el firmware real.

## 2. Sucursal 09: causa del No verificable

DS-7104HGHI-F1, V4.30.101. Las búsquedas manuales guardadas son checks **1153906** (15 min) y **1153916** (24 h), con timestamp_basis=protocol. La proyección actual tiene política unknown, grabaciones automáticas deshabilitadas y time_profile_validated=false. El guardia del backend clasifica primero **time_profile_unverified** en los cuatro canales; no basta con encontrar un segmento bruto para superar esa validación.

La consulta de hora del check 1153916 informó **10:29:13−03:00 = 13:29:13Z**, a un segundo de la referencia del servidor. No hay evidencia de un reloj con tres horas de error. El canal 01 devolvió como último final normalizado **10:29:12Z**, 10801 s anterior al extremo de la ventana. La búsqueda de los últimos 15 min no halló segmentos; la de 24 h encontró ese segmento. En 02–04 no hubo coincidencias guardadas y hay pérdidas de señal, pero no se convierte eso en fallo de grabación.

Una reconstrucción sintética del sobre de respuesta, con las fechas normalizadas guardadas, reproduce dos interpretaciones: protocol deja el final a 10:29:12Z; dvr_local lo sitúa a 13:29:12Z. El desplazamiento es exactamente **10800 s** y el segundo resultado queda a un segundo del reloj. **Esto es una hipótesis, no validación del perfil real**: no tenemos XML original ni referencia visual independiente del segmento de 09. También podría tratarse de una grabación realmente antigua.

Para validar posteriormente: comparar un segmento de hora conocida en iVMS con sus fechas ISAPI y el reloj del propio DVR. Registrar la referencia y confirmar por equipo el perfil de búsqueda/respuesta, sin corregir el reloj ni reescribir registros anteriores. No copiar la aprobación de 08/65 a un modelo/firmware distinto ni sumar tres horas por suposición. El modo motion que aparece en las búsquedas manuales es además un valor de política del monitor; no prueba programación real del DVR.

## 3. Qué modelos permiten consultar la programación

**Ningún modelo/firmware de este inventario está confirmado para esa operación con la evidencia disponible.** Hay 29 combinaciones registradas; búsquedas de segmentos previas no equivalen a lectura de programación. La matriz completa está en [MODELOS.md](MODELOS.md) y [MODELOS.csv](MODELOS.csv).

La guía general del fabricante describe como candidatas las lecturas GET de **/ISAPI/ContentMgmt/record/profile**, **/ISAPI/ContentMgmt/record/tracks** y **/ISAPI/ContentMgmt/record/tracks/{id}/capabilities**. Tracks permite obtener el conjunto sin sondeo por canal; una lectura específica solo sería alternativa si la documentación y la respuesta del modelo la justifican. El ID de un track de programación no se debe deducir ciegamente como canal×100+1. [Guía ISAPI de Hikvision, copia pública del documento primario](https://raw.githubusercontent.com/loozhengyuan/hikvision-sdk/master/resources/isapi.pdf).

Es una ruta de investigación, no una afirmación de soporte universal. El [portal oficial TPP](https://tpp.hikvision.com/download/) selecciona las guías por modelo/serie y requiere acuerdo de materiales; no se descargó una guía específica ni se aceptó ese acuerdo. Las fichas de hardware no certifican la ruta para V3/V4 ni para variantes OEM. El firmware de 65 no consta en la captura y no se sustituyó por el de 64.

El transporte protegido actual solo admite su lista fija de GET y los POST de búsqueda/logSearch: **no autoriza todavía esas lecturas nuevas de programación**. Una futura extensión necesita allowlist estrecha, manteniendo TLS/VPN aprobada, permisos mínimos, límites de bytes y rechazo de redirecciones. No habilitar un proxy general ni PUT/DELETE/comandos de grabación. Los detalles y el presupuesto máximo de tres lecturas por equipo se definen en el piloto; no se ejecutaron.

## 4. Comparar programación y segmentos sin falsas alertas

La [documentación oficial de programación](https://enpinfo.hikvision.com/hkwsen/unzip/20230410194813_20373_doc/GUID-555A095D-1626-4BD1-B598-E23D0546A7D3.html) distingue continua, movimiento, alarma y eventos. Propuesta del monitor, todavía sin implementar:

1. Normalizar **canal/track real, habilitación, franjas semanales, excepciones/feriados, modo, pre/postgrabación y referencia horaria**. Registrar fuente, modelo, firmware, fecha y huella. Un campo ausente o una referencia externa sin resolver produce política desconocida; no completar con grabación continua por defecto.
2. Convertir las franjas a intervalos de referencia válidos para el reloj real del equipo; dividir medianoche y aplicar excepciones antes de comparar. Una programación mixta no cabe correctamente en el actual mode global continuo/movimiento/desconocido: requiere un diseño de política por franja antes de activar alertas. El estudio no modifica el esquema.
3. Comparar únicamente los períodos donde se espera grabación, con margen validado para cierre de segmentos y pre/postgrabación. Fuera de horario o con grabación deshabilitada, mostrar No programado; eso no significa canal libre ni cámara desconectada.
4. **Continua:** verificar cobertura de la unión de segmentos en la franja, no solo el segmento más reciente. Un hueco requiere cobertura de búsqueda suficiente y dos observaciones automáticas independientes antes de una incidencia. Alinear el umbral con la política aprobada; no reducirlo aquí.
5. **Movimiento/eventos:** ausencia sin evidencia de actividad no prueba falla. Si más adelante el firmware permite correlacionar un disparador y su canal/enlace de grabación, comprobar la ventana esperada con tolerancia; sin identidad/fechas confiables, mantener No verificable. No inferir movimiento a partir de señal de cámara.
6. Mantener separados señal, HDD puntual, eventos HDD, existencia de segmentos, actualidad y continuidad. Un HDD normal no demuestra grabación; un segmento guardado no certifica que el archivo se reproduzca íntegro. No descargar video en este piloto.
7. Cachear solo **capacidades y programación** con caducidad y huella; no cachear segmentos como nuevas comprobaciones. Ante cambio, invalidar la interpretación y evitar confirmaciones con políticas distintas. Una caché vencida o un error no prueba recuperación ni cierra una incidencia.

Los 17 casos aislados ejercitan clasificación actual y un modelo conceptual de cobertura: ausencia por movimiento/unknown, incompletitud, timeout, reloj inválido, segmento reciente/futuro, hipótesis horaria de 09, franjas mixtas, medianoche, canal deshabilitado, hueco interno y doble confirmación. Ese modelo no es un parser de TrackSchedule validado ni código operativo del monitor.

## 5. Carga y ampliación gradual

El inventario de referencia conserva 60 DVR generales a 15 min y 3 a 5 min; relojes a 5 min, más un TCP de 15 min. Eso representa aproximadamente **1036 trabajos/h sin grabaciones**: 276 generales + 756 horarios + 4 TCP. Pasar de dos a 63 grabaciones horarias eleva la demanda nominal de 1038 a **1099 trabajos/h**. El techo lógico de despacho de un trabajo/s no es el único límite: dos cupos compartidos, un carril de grabaciones y la exclusión por dispositivo pueden retrasar el reloj.

Para 304 canales, el algoritmo actual requiere, si todos llegan a procesarse, **367–1279 consultas lógicas/h** en grabaciones (63 horas del DVR + 1–4 búsquedas/canal); los errores pueden cortar antes. Con un desafío Digest por consulta serían **734–2558 solicitudes HTTP/h**, no 734–2558 diagnósticos. No se contabiliza un desafío como credencial rechazada. Al prever 65 DVR y 312 canales: 377–1313 consultas y 754–2626 solicitudes HTTP/h. Son límites calculados, no tráfico medido.

Usando supuestos de cuerpo de 2–16 KiB, el rango orientativo para 63 DVR es **0,72–19,98 MiB/h**, excluyendo cabeceras, TCP y TLS; el límite de respuesta de 256 KiB puede producir más tráfico. Con metadatos de 4–32 KiB/check se estiman **5,91–47,25 MiB/día**, sin índices/WAL/backups. No son cuotas ni tamaños SQL medidos. El costo real y la retención deben medirse antes de expandir. No se certifican CPU/RAM nuevas con tiempos de red ni con un simulador Windows.

### Simulaciones aisladas

Modelo determinista de 24 h, paso de 1 s: un despacho/s, dos workers, un carril de grabaciones, exclusión por DVR, próximo vencimiento al reclamar y fases escalonadas. Usa medias históricas de ejecución de general/reloj; duración saludable hipotética de grabaciones 0,25 + 2 s por cuatro canales, lentas 17,5 s y estrés 45 s. El estrés compartido fuerza general a 12 s y reloj a 5,2 s, cercanos a máximos históricos, durante todo el día: **no es una predicción** de que todos los equipos se comporten así.

${sim}

Los ceros de p95 corresponden a la resolución de un segundo y a fases ideales; no prometen cola cero en Ubuntu. En el arranque sincronizado, el máximo de grabaciones llega a **2917 s (48 min 37 s)** aunque p95 sea bajo, por ser una cola inicial poco frecuente: por eso hay que revisar máximos y primeros ciclos, no solo percentiles globales. El estrés compartido con 63 tareas deja **55 pendientes al corte** y retrasa relojes hasta **383 s**; incumple el piloto. El modelo no reproduce prioridades/SQL/cgroups/CPU completos del sistema real y no habilita producción.

Recomendación: medir antes de ampliar, escalonar, conservar límites actuales, mantener la búsqueda reciente separada de una auditoría histórica pesada y extender por lotes pequeños. No aumentar concurrencia ni timeouts para ocultar la demora de 08.

## 6. Piloto y autorización pendiente

[PILOTO.md](PILOTO.md) concreta cuatro etapas: métricas sobre 08/65 sin consultas extras; descubrimiento de programación limitado a 08/09/65; clasificación en sombra 24–48 h; y solo con aprobación de resultados, 09 a una hora con máximo tres DVR automáticos. No hay activación propuesta de los 63 ni de consultas por minuto.

Criterios: ≥95% de resultados interpretables en la ventana completa, ningún falso normal/falla/cierre, cero escrituras o credenciales expuestas; cola horario/general p95≤5 s y p99≤15 s sin degradación >20%; grabaciones p95≤30 s/máximo≤120 s; CPU/memoria/conexiones medidas dentro de los presupuestos propuestos y sin acumulación. Revertir retirando únicamente la función experimental y devolviendo 09 a su estado anterior, preservando releases, incidencias e historial; nunca modificando un DVR.

**Bloqueos pendientes:** no hay guía específica/lectura de horario probada por modelo; 09 sin referencia independiente; 08 sin tiempos de conexión/respuesta que expliquen el vencimiento; capacidad nativa bajo cobertura ampliada aún no medida. Los ensayos locales no resuelven esos hechos externos.

## Reproducibilidad y entregables

- Ejecutar localmente: node deployment/linux/recording-coverage-study-20261127/study.mjs y luego write-report.mjs. No contienen clientes de red, consultas SQL ni cambios de configuración.
- [RESULTADOS.json](RESULTADOS.json), [PRUEBAS.json](PRUEBAS.json): entradas derivadas, 17 casos y diez simulaciones.
- [MODELOS.md](MODELOS.md), [MODELOS.csv](MODELOS.csv): todas las combinaciones del inventario, sin compatibilidad inventada.
- [SOURCES.md](SOURCES.md): fuentes oficiales y documento primario del fabricante, con procedencia y limitaciones.
- HASHES.json registra evidencia de entrada, código analizado y artefacto Windows; VERIFICACION.json documenta controles locales finales. No se añadieron dependencias ni migraciones.

**No se efectuó ningún cambio operativo ni ninguna consulta nueva a DVR.** La siguiente fase requiere revisar este informe y autorizar expresamente sus lecturas y cualquier entrega experimental.
`;
fs.writeFileSync(dir+'/INFORME.md',report);console.log('Report, model matrix and pilot proposal prepared.');
