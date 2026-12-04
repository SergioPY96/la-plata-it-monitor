# Diagnósticos — rediseño visual local, 24/11/2026

## Resultado

Se implementó la nueva presentación de **Dispositivos → Diagnósticos** en DESARROLLO · SOLO LECTURA. La vista presenta primero equipo/sucursal/modelo, estado general observado y fecha de la última comprobación; después los cuatro indicadores y las acciones. No se desplegó en producción.

El estado general conserva la clasificación de la API: Normal, Falla observada, Comprobación parcial o Sin verificar. La clasificación técnica `no_connection` se presenta como Falla observada en el encabezado y **Sin comunicación** en el indicador específico. No se modificó la clasificación del servidor ni ninguna regla de incidencias.

## Organización

- Cuatro indicadores: Comunicación, Cámaras, HDD y Fecha/hora, con sus fechas de observación independientes.
- Acciones debajo: Ver estado guardado, Verificar ahora y Ver historial. En Dev la ejecución manual permanece bloqueada por los controles existentes, con una explicación visible.
- Desplegables: Identificación e inventario; Comunicación y cámaras; HDD y almacenamiento; Fecha y hora; Grabaciones por canal; Historial de diagnósticos. Se conserva además Incidencias relacionadas.
- Historial anterior se encuentra exclusivamente dentro del historial y aparece solo cuando hay otra página. Una consulta fallida no avanza el desplazamiento confirmado; se puede reintentar sin saltar resultados.
- Consultar una comprobación histórica no reemplaza el resumen de la última observación guardada.
- Se preservaron las fichas de computadoras y otros equipos: su inventario sigue disponible sin mostrar datos técnicos de un DVR anterior.

## Fuentes y consultas

Se reutiliza `/devices/:id/diagnostic-overview`, exclusivamente de lectura y con `network_requests:0`. Al seleccionar explícitamente un DVR se carga su estado guardado una sola vez; cambiar de pestaña no repite esa carga. Ver estado guardado permite actualizarlo a petición del usuario.

La actualización existente del inventario continúa cada 30 segundos. Cuando su snapshot incluye al DVR seleccionado y revela un ID de comprobación nuevo, se actualiza una vez el estado guardado. Un ID igual y una consulta ya en curso no generan otra petición. No se agregó un temporizador ni se ejecutan comprobaciones ISAPI al navegar. Si el DVR no está en la página del inventario consultada, el botón permite refrescar su estado guardado explícitamente.

Fecha/hora reutiliza los datos de `clock_verifications` que ya reciben Alertas y su actualización existente. Una notificación local actualiza la presentación sin solicitar otro endpoint. Se conserva la separación entre reloj visible y zona configurada: una zona distinta no convierte por sí sola el reloj en Incorrecta. Una lectura pendiente de doble confirmación se identifica como tal, sin crear ni resolver incidencias desde la interfaz.

Señal y grabación siguen independientes. La tabla técnica conserva los indicadores informados por el DVR, explicando que no sustituyen los segmentos comprobados en Grabaciones por canal. Un canal habilitado no se interpreta como señal ni una ausencia de segmentos como falla.

## Evidencia y estados desconocidos

El resumen requiere fecha de observación, resultado completo, configuración coincidente y vigencia informada por el servidor. La comunicación autenticada requiere además la evidencia de autenticación; el HDD Normal requiere estado explícito y componente confirmado. Datos ausentes, incompatibles o no vigentes no se convierten en Normal.

Una consulta que falla temporalmente conserva el resultado y lo marca desactualizado. Un rechazo 401/403 retira el resultado protegido visible. Cambiar de equipo invalida las respuestas tardías del anterior. No se muestran conteos de cámaras ficticios cuando el servidor no informó canales.

Las fechas se presentan mediante los formateadores existentes de Paraguay. El reloj del DVR y la referencia se muestran como fechas legibles; la diferencia se expresa en horas/minutos mediante el componente existente.

## Pruebas

| Validación | Resultado |
|---|---|
| Suite completa del cliente | **225 aprobadas, 0 fallos, 4 integraciones opcionales omitidas** |
| Nuevas regresiones | Siete pruebas de resumen, falta de evidencia, estados parciales/fallas, estructura, deduplicación/errores/autorización, paginación e inventario no DVR |
| Tauri real / lector independiente | Autorización lectora, datos guardados, selección y resultados conservados; cuatro comandos administrativos rechazados |
| Diseño | 1366, 960 y 480 px, sin desbordamiento horizontal del documento |
| Escrituras/diagnósticos | No se ejecutaron operaciones de escritura de inventario ni diagnósticos manuales; los datos consultados indican `network_requests:0` |

Las cuatro integraciones opcionales omitidas son las preexistentes Edge/PostgreSQL; no se contabilizan como aprobadas. No se ejecutaron pruebas sobre PostgreSQL operativo ni se cambió el backend. Las pruebas unitarias de desconexión utilizan errores simulados; no se provocó una caída real de Ubuntu para probar la retención de datos.

El inventario real consultado contenía 63 DVR. Se validaron casos reales guardados de las sucursales:

| Sucursal | Caso guardado | Resultado de presentación |
|---|---|---|
| 05 | Normal | Comunicación autenticada; cuatro canales con señal; HDD normal |
| 06 | Falla observada | Pérdida de señal identificada y canales no verificables separados |
| 01 | Comprobación parcial | Dos canales con señal y seis no verificables, sin reclasificarlos |
| 13 | Sin comunicación | Encabezado de falla observada; comunicación ausente; HDD y reloj no verificables |

Son snapshots fechados, no afirmaciones de estado en vivo. La validación contrasta IDs de comprobación, comunicación, conteos por canal, selección y reloj con las lecturas almacenadas. Los detalles y resultados por caso están en `NATIVE-REVIEW.json`. Las lecturas comparativas adicionales pertenecen al ensayo y no son consultas nuevas a los DVR.

## Archivos

- `frontend/index.html`: estructura y conservación de controles/IDs existentes.
- `frontend/css/visual-stage1.css`: densidad, indicadores y adaptación responsive, limitados a Diagnósticos.
- `frontend/js/diagnostic-presentation.js`: proyección visual de evidencias existentes, sin reglas de monitoreo.
- `frontend/js/diagnostics-app.js`: resumen, estado guardado, retención ante errores e historial.
- `frontend/js/clock-presentation.js`: acceso a la última observación ya cargada y evento local; formato de reloj reutilizado.
- `frontend/js/inventory-app.js`: consulta guardada al seleccionar y conservación del mismo equipo ante un error temporal.
- `frontend/js/dvr-inventory.js`: entrega del snapshot existente al componente visual, sin otra consulta al inventario.
- `frontend/js/device-views.js`: conservación de la ficha de equipos no DVR.
- `desktop/test/diagnostic-presentation.test.js`: regresiones nuevas.
- `desktop/test/dvr-overview.test.js`: aserción de canales en su nueva ubicación, conservando el rechazo de datos inseguros y el contrato de lectura.

Los archivos anteriores se conservaron en `rollback/`. Los helpers y el harness dentro de esta carpeta son instrumentación local de revisión, no herramientas de instalación en Ubuntu. No se modificaron los verificadores de procedencia ni se aprobó un paquete productivo nuevo.

## Capturas

- [Diagnósticos, 1366 px](captures/diagnostics-1366.png).
- [Diagnósticos, 960 px](captures/diagnostics-960.png).
- [Diagnósticos, 480 px](captures/diagnostics-480.png).
- [Normal](captures/diagnostics-normal.png), [pérdida de señal](captures/diagnostics-issues.png), [sin comunicación](captures/diagnostics-no_connection.png).
- [Detalles técnicos desplegados](captures/technical-details.png).
- [Historial](captures/history.png).

## Revisión personal y reversión local

Se conserva el origen fijo `http://127.0.0.1:1430`, la identidad `com.laplata.itmonitor.dev` y la autorización de lectura existente. No se copiaron credenciales administrativas ni se modificaron archivos DPAPI.

```powershell
Set-Location C:\Proyectos\la-plata-it-monitor
npm run desktop:dev
```

Para revertir esta propuesta, cerrar Dev y recuperar únicamente las fuentes correspondientes de `rollback/frontend/`; retirar el nuevo módulo de presentación solo después de recuperar los imports anteriores. No modificar el binario instalado ni las credenciales locales.

El ejecutable productivo conserva SHA-256 `BAC751AF380E9E7DBE7F9F38976C51F6C0EB4AB16633A7857DC899A5F1FFFD03`. No se modificó su acceso directo. No hubo operaciones SSH, cambios en Ubuntu/PostgreSQL, intervalos, reglas de incidencias, diagnósticos backend o configuraciones de DVR, ni se realizó push.
