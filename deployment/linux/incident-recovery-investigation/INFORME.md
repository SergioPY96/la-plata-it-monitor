# Demora en resolver incidencias: investigación

11/11/2026. Horarios mostrados en America/Asuncion. **Investigación completada sin despliegue ni cambios al código de ejecución de la aplicación. No se cerraron incidencias manualmente, eliminaron datos ni modificaron DVR.**

## Causa confirmada

En los casos observados, la demora corresponde principalmente a la política existente: lectura de reloj cada 15 minutos y recuperación después de **dos lecturas verificables consecutivas**. Corregir la configuración del DVR no notifica por sí solo al monitor que debe adelantar la siguiente lectura.

Dependiendo del momento de la corrección, se requieren aproximadamente **15–30 minutos**, más el tiempo de despacho, consulta y refresco del panel. Después de la primera lectura correcta queda pendiente otro ciclo de unos 15 minutos. La hora exacta de la edición manual del DVR no está registrada en el monitor: no se afirma una duración exacta desde esa edición.

No se encontró un atasco de cierre en PostgreSQL ni una divergencia con Windows en la muestra. Sí existe una presentación mejorable: el resumen mantiene el título de la falla y las etiquetas Nueva/Persistente durante la recuperación 1/2, aunque la vista de reloj ya reconoce que la zona actual es correcta.

## Evidencia real

Primera consulta PostgreSQL: **16:57:35**. Había tres incidencias de zona horaria activas, sucursales 20, 21 y 22, todas con una lectura correcta y `normal_streak=1`. No había incidencias de reloj/zona activas cuyo contador ya fuese dos a las **16:59:50**.

| Sucursal | Última lectura con zona incorrecta | Primera correcta | Segunda correcta / resolución |
|---|---|---|---|
| 18 | 16:15:40, UTC-04:00 | 16:30:41, UTC-03:00 | **16:45:42**, resolución automática |
| 20 | 16:33:28, UTC-05:00 | 16:48:30, UTC-03:00 | **17:03:31**, resolución automática observada durante esta investigación |
| 21 | 16:35:07, UTC+08:00 | 16:50:08, UTC-03:00 | Próxima lectura prevista a 17:05:08 en la instantánea final |
| 22 | 16:38:16, UTC+08:00 | 16:53:17, UTC-03:00 | Próxima lectura prevista a 17:08:17 en la instantánea final |

Las horas previstas no garantizan resolución: la lectura debe ejecutarse y continuar siendo satisfactoria. El estado de 21 y 22 se documenta tal como estaba a las **17:03:50**, sin atribuirles resultados futuros.

La sucursal 18 conserva los eventos `recovery_pending` y `recovered`, vinculados a las comprobaciones respectivas. También se observaron recuperaciones automáticas de reloj en las sucursales 13, 16, 17 y 19. No se modificaron esos eventos.

### Frecuencia medida

Sobre **248 intervalos entre comprobaciones de reloj**, en las tres horas consultadas:

- Promedio: **901,05 segundos** (15 min 1,05 s).
- Mínimo: 898,89 s; máximo: 903,579 s.
- Ningún intervalo superior a 22,5 minutos.

La pequeña variación incluye el despacho y la diferencia de duración entre consultas. No hay evidencia de una cola prolongada en esta muestra. El reloj usa su agenda fija de 900 segundos; el intervalo del diagnóstico general del dispositivo no sustituye esa agenda.

## Reglas y persistencia

`backend/src/diagnostics/clock.js` separa las rachas de reloj y zona. La segunda lectura normal cambia el nivel confirmado. Una lectura no verificable, cambio de destino/política o separación mayor de **1.350 segundos (22,5 minutos)** reinicia la continuidad; una falla de autenticación, red o NTP no se convierte en recuperación.

`clock-store.js` bloquea el registro del dispositivo, evita reutilizar un check anterior o duplicado y, dentro de la misma transacción del check de reloj, actualiza la incidencia a `resolved`, fija `resolved_at`, agrega `incident_events.recovered` y conserva historial. La primera lectura correcta agrega `recovery_pending` y mantiene la incidencia activa.

`monitoring/service.js` comparte los bloqueos y límites de concurrencia entre tipos de trabajo. Programa el siguiente intento de reloj 15 minutos después de reclamarlo. Deshabilitar sucursal/dispositivo o pausar el motor impide nuevas pruebas automáticas y puede dejar una incidencia abierta sin evidencia posterior; eso no justifica cerrarla por antigüedad.

En la evidencia actual no hubo errores de consulta ni saltos de agenda que explicaran una demora adicional: los tres casos pendientes simplemente estaban en 1/2.

## Backend y panel Windows

El resumen consulta `/incidents/overview` y `/incidents?status=active&origin=automatic`; las incidencias resueltas quedan excluidas de activas y siguen disponibles con `status=resolved` y filtros de sucursal. El backend no conserva un segundo estado independiente que deba sincronizarse manualmente.

El resumen y la lista se refrescan normalmente cada **30 segundos**, con autorización vigente y ventana visible; ante errores hay espera progresiva de hasta 120 segundos. Al volver a una ventana visible se solicita información nuevamente. Cerrar o minimizar el cliente no detiene el monitoreo del servidor. El contador de notificaciones no leídas conserva avisos históricos y no equivale al número de incidencias activas.

Prueba real con el cliente Tauri 6.5.42 existente y HTTPS validado:

- A las **17:02:43**, la API recibida por Windows mostraba las sucursales 20, 21 y 22 activas; 18 estaba en historial.
- A las **17:03:31**, el programador normal resolvió la sucursal 20 al recibir su segunda lectura correcta.
- A las **17:03:49**, una nueva lectura desde Tauri ya excluía la incidencia 28 de activas y la mostraba como resuelta en historial.
- PostgreSQL confirmó el mismo resultado a las **17:03:50**, con racha normal dos.

Esto demuestra la propagación del cierre a Windows sin forzar comprobaciones ni cierres. Se comprobó mediante actualización solicitada desde la interfaz; no se presenta como una medición independiente de cada tick del refresco automático.

La sonda usó un perfil WebView temporal para no cerrar ni modificar la ventana que el usuario tenía abierta. El primer intento de adjuntar otro cliente al perfil compartido no permitió conectar el arnés; después se usó un perfil separado. Se corrigió asimismo el selector de una acción dentro de un desplegable. Estos problemas del arnés no fueron errores del backend. El perfil temporal fue eliminado y solo se cerró el cliente de prueba. No se exportaron claves; se reutilizó la autorización nativa existente. Las solicitudes de sesión/auditoría que ese cliente realiza normalmente no modificaron incidencias ni dispositivos.

## Mejora de presentación identificada

En `incidents/service.js`, `tracking_state` distingue Nueva, Persistente, Reconocida y Resuelta, pero no incorpora recuperación pendiente. `alerts-app.js` mantiene el título «Zona horaria incorrecta» hasta la resolución; el detalle de reloj sí puede mostrar «Recuperación pendiente (1/2)».

Recomendación para otra etapa: mostrar en la fila principal **«Recuperación pendiente (1/2)»**, fecha de la última lectura correcta y próxima comprobación prevista, conservando la incidencia activa hasta confirmar la segunda lectura. No cambiar el contador de incidencias ni ocultarlas antes de contar con evidencia.

## Botón «Verificar recuperación»: viable, no implementado

El botón actual **«Verificar ahora»** llama al diagnóstico ISAPI general; no solicita `runClock` ni guarda una comprobación `automatic_clock`. Por ello no adelanta las dos lecturas requeridas para incidencias de reloj/zona. Reutilizarlo sin distinguir tipos no resolvería el problema.

La alternativa más acotada es un comando administrativo para solicitar una comprobación inmediata del **tipo de problema y dispositivo seleccionado**, utilizando el planificador y los bloqueos existentes, en cuanto haya capacidad:

1. Validar autorización administrativa, incidencia activa, dispositivo vigente, destino autorizado, transporte y credenciales. No permitir IP/puerto del cliente.
2. Crear una solicitud auditable e idempotente; evitar duplicados y aplicar un límite de frecuencia. No habilitar automáticamente sucursales, dispositivos ni el motor si están pausados.
3. Para reloj/zona, adelantar un trabajo de reloj y reutilizar su camino de persistencia y evaluación; no efectuar un `UPDATE status='resolved'` directo.
4. Si ya existe una primera lectura normal reciente, una segunda lectura nueva, válida y del mismo destino puede completar 2/2 y resolver. Si no existe, mostrar 1/2 y mantener la incidencia. Nunca contar dos veces el mismo check ni un resultado cacheado.
5. Mantener «No verificable» y la incidencia abierta ante fallos. No cerrar una incidencia de zona solo porque el reloj visible sea correcto.
6. Para otros problemas, utilizar la evidencia de su regla específica. En HDD intermitente, una lectura `ok` no reemplaza la evidencia de recuperación requerida. No convertir el botón en un barrido o búsqueda masiva.

Su implementación deberá definir explícitamente cómo tratar una solicitud con monitoreo pausado y la separación necesaria entre lecturas nuevas. No se propone eludir la doble confirmación ni alterar ahora el intervalo permanente de 15 minutos.

## Pruebas y archivos de investigación

- Reejecución aislada de las pruebas existentes de reloj/backend con PostgreSQL temporal y DVR simulados: **28 aprobadas, 0 fallidas**.
- Pruebas de reloj y alertas de interfaz en ese entorno: **15 aprobadas, 0 fallidas**.
- Reproducción local con lecturas reales anonimizadas: **3 aprobadas**, incluyendo recuperación 1/2→2/2 y reinicio por error o separación excesiva.
- Cliente Windows real: HTTPS correcto, listas activas/históricas coherentes, **0 escrituras de dispositivos, 0 solicitudes directas a DVR y 0 errores JavaScript** en la sonda.

Evidencias locales: `snapshot.json`, `timeline.json`, `replay-samples.json`, `final-snapshot.json`, `windows-before.json`, `windows-recovery.json` y sus capturas. Registros: `isolated-tests.log`, `replay-tests.log`. Scripts: `replay.test.cjs`, `windows-readonly.cjs`.

Solo se crearon archivos locales de investigación. Las consultas administrativas SQL fueron de lectura; no se ejecutaron diagnósticos contra DVR desde esta investigación ni se cambió la agenda del programador. Sus comprobaciones normales continuaron de forma independiente. Sin migraciones ni despliegue.

**Conclusión:** en los casos contrastados el cierre automático funciona. La demora observada se explica por los dos ciclos de 15 minutos y por una fila principal que no anuncia claramente la recuperación parcial. Conviene mejorar esa presentación y, en otra etapa autorizada, añadir una verificación de recuperación específica y auditada.
