# Auditoría visual y propuesta — La Plata IT Monitor

Fecha: 20/11/2026. Estado: **propuesta para revisión; sin implementación ni despliegue en la aplicación operativa**.

La mejora principal es organizar la información por tarea: atender problemas, consultar una sucursal y administrar equipos. Conviene conservar los componentes existentes y compartir un único detalle de DVR entre pantallas. Antes de cambiar colores o distribución, deben corregirse dos comportamientos de presentación reproducidos: pérdida de cámaras al renovar una sesión y borrado de datos del panel ante un fallo temporal de consulta.

## Alcance y evidencia

Se revisaron `frontend/index.html`, sus módulos y estilos, y la configuración de ventana Tauri. Se ejecutó el frontend real en Edge aislado con respuestas simuladas en memoria. No se inició el backend, no se conectó a Ubuntu, no se consultó PostgreSQL ni se contactó ningún DVR. El piloto de sucursal 01 no recibió solicitudes ni cambios.

Las cifras de las maquetas son **ficticias**. No representan el inventario, las incidencias ni el estado actual de producción. Las alturas medidas dependen de los datos de prueba; sirven para comparar organización, no para estimar tiempos de trabajo reales.

Entregables:

- [Maqueta navegable de seis pantallas](MAQUETA.html), sin acceso a red ni acciones operativas.
- [Capturas de la propuesta](propuesta/) y [capturas de la interfaz actual con datos simulados](actual/).
- [Inventario de componentes](INVENTARIO.json), [mediciones actuales](MEDICIONES-ACTUAL.json), [validación de la propuesta](VALIDACION.json).
- [Plan de implementación y criterios de aceptación](PLAN.md).

## Inventario actual

La navegación principal tiene **cuatro entradas**: Resumen, Sucursales, Dispositivos y Alertas. Historial y configuración existen, pero están distribuidos dentro de otras pantallas. El HTML estático contiene 13 tablas, 9 formularios y 9 desplegables `details`; se agregan tablas dinámicas de cámaras y categorías de alertas.

| Área solicitada | Organización y componentes actuales | Observación |
|---|---|---|
| Panel general / Resumen | Indicadores; incidencias resumidas; grabaciones y verificaciones; explorador de sucursales y equipos. Tres tablas estáticas, dos desplegables. | Combina panorama general y detalle. Ya distingue datos almacenados de diagnósticos nuevos. |
| Sucursales | Selector y detalle de cámaras por DVR, enlaces a detalle/alertas, listado general de sucursales. Una tabla estática más tablas dinámicas. | El bloque de cámaras aparece **antes** del listado general. Este último muestra las 65 sucursales sin paginación. |
| Alertas | Cuatro categorías con contadores, agrupación por sucursal, detalle de incidencia y cambios de estado; filtros/historial en desplegable. | Es una buena base que debe conservarse. Dos tablas estáticas más grupos dinámicos; un formulario administrativo. |
| Dispositivos | Resumen de administración DVR, listado paginado por sucursal, inventario, detección, registro/edición, reemplazo, autorización, monitoreo y diagnósticos. | Seis tablas estáticas, siete formularios y cinco desplegables; concentra tareas con distinta frecuencia y riesgo. |
| Historial de incidencias | Integrado en Alertas y accesible desde equipos/sucursales. Tabla con once columnas y detalle de transiciones. | Existe la función; falta una entrada más evidente y una lista menos densa. |
| Configuración y administración | Servidor en encabezado; autorización nativa/sesión, destinos, credenciales, intervalos y configuraciones dentro de Dispositivos y detalles. | No hay una pantalla única. Conviene centralizar opciones globales y mantener acciones del equipo dentro de su detalle. |
| Notificaciones | Campana, listado y filtros, lectura individual/global y acceso a incidencia. | Debe mantenerse independiente de la resolución de incidencias. |

Ventana nativa configurada: 960 × 720; mínimo 480 × 560; redimensionable. La propuesta debe funcionar en ese mínimo, sin exigir cambiar la ventana para operar.

## Problemas identificados y prioridad

| Prioridad | Hallazgo | Evidencia y alcance | Propuesta |
|---|---|---|---|
| Alta | Renovar la sesión corta puede vaciar las cámaras de una sucursal seleccionada. | Reproducido: 8 filas → 0, conservando selección 17. `branch-cameras.js`, `setContext`, considera el token parte de la identidad, limpia la lista y no la recarga allí. | Separar cambio de servidor/permisos de renovación de token; conservar selección y resultados permitidos; recargar con sesión renovada. |
| Alta | Un error temporal borra el contenido válido del panel. | Reproducido: 20 filas → 0. `dashboard-app.js`, bloque `catch`, llama a `clear()`. El encabezado permaneció «Conectado al servidor central». | Mantener última respuesta con fecha y estado desactualizado; indicar fallo por sección y diferenciarlo de salud general del servidor. |
| Alta | Alertas no lleva directamente al canal afectado. | `incident-cards.js` abre la incidencia; su detalle no ofrece la misma navegación directa al DVR/canal que otros componentes. | Acción «Ver canal 02» que abra el detalle compartido, resalte canal y permita volver con filtros intactos. |
| Media | Sucursales requiere mucho desplazamiento. | Escenario de prueba a 960 px: página de 5.229 px con 65 filas y bloque de cámaras. | Lista buscable de locales con altura limitada y detalle del local seleccionado. No inferir que una sucursal pendiente está disponible. |
| Media | Dispositivos mezcla consulta, alta y administración avanzada. | Seis tablas y siete formularios en una sección; captura de prueba de 2.654 px a 960 px. | Una lista principal y paneles contextuales de registro/edición. Acciones globales en Configuración. |
| Media | Densidad de tablas. | Historial: 11 columnas; administración DVR: 8. Las descripciones de evidencia repiten advertencias largas por fila. | Mostrar lo decisivo primero; agrupar campos relacionados y llevar evidencia completa al detalle. Mantener desplazamiento horizontal local cuando sea necesario. |
| Media | Paginación y detalle pueden reiniciarse al renovar token. | Lectura de `dashboard-app.js`: `setContext` reinicia desplazamiento, sucursal expandida y contenido. | Preservar el estado de navegación por consulta, sin conservar acceso si el servidor revoca permisos. |
| Media | Filtros del panel no ofrecen todos los estados que ya admite la API. | HTML ofrece normal/problemas/sin verificar/deshabilitado; `backend/src/dashboard/service.js` admite además `partial` y `no_connection`. | Exponer los estados disponibles sin alterar su cálculo. |
| Media | Mensaje de grabaciones vacío puede confundirse con inventario vacío. | Lectura de `alerts-app.js`: arreglo de verificaciones vacío se presenta como «Sin DVR registrados para consultar grabaciones». No se reprodujo en la captura. | «Sin resultados de grabaciones disponibles»; afirmar inventario vacío solo con evidencia de inventario. |
| Media | Algunas etiquetas mezclan configuración, observación y actualidad. | Sucursales generales muestran habilitada/deshabilitada; otros componentes muestran estados observados. Hay variantes «Sin video», «Sin señal», «Sin verificar» y «No disponible». | Separar monitoreo habilitado, diagnóstico observado y frescura; glosario común con explicación contextual. |
| A validar | Redibujado periódico puede afectar foco; una incidencia resuelta abierta desde una notificación puede desaparecer al refrescar con filtro activo. | Inferencias de `replaceChildren` y flujo `notifications.onIncident` → `incidents.open`; requieren pruebas específicas antes de corregir. | Actualizar filas sin desplazar foco; mantener detalle histórico aunque deje de pertenecer a la lista activa. |

No se encontró desbordamiento horizontal global en Resumen a 480, 960 y 1366 px en el escenario probado. El problema no es una rotura general del diseño adaptable: predominan longitud, densidad y consistencia entre componentes. No se hizo una auditoría exhaustiva de accesibilidad, zoom o lectores de pantalla.

## Organización visual propuesta

| Pantalla | Contenido principal | Contenido que se abre bajo demanda |
|---|---|---|
| **Panel general** | Cuatro indicadores de alcance global, accesos compactos a las cuatro categorías y prioridades agrupadas por sucursal. Parciales separados de incidencias activas. | Sucursal, DVR o incidencia; conservar acceso a todos los indicadores actuales sin obligarlos a competir en el primer bloque. |
| **Sucursales** | Búsqueda por número/nombre, lista de 65 locales y resumen del seleccionado. | Equipos, cámaras, incidencias e historial mediante pestañas; admitir varios DVR y otras clases de equipo. |
| **Alertas** | Conservar las cuatro tarjetas actuales, conteos de incidencias y locales; grupos por sucursal. | Problema, gravedad, estado, última detección, última comprobación y acceso al canal/equipo. |
| **Dispositivos** | Registrados, habilitados, pendientes; lista única con sucursal, tipo, comunicación, diagnóstico, intervalo y última comprobación. | Alta, detección, edición, credenciales, autorización de destino y reemplazo mediante los mecanismos actuales. |
| **Historial** | Entrada propia, filtros de sucursal/tipo/estado/fechas y tabla compacta. | Transiciones, notas y comprobaciones relacionadas; equipos reemplazados conservan identidad y registros. |
| **Configuración** | Servidor y confianza HTTPS, autorización del equipo y estado del programador. | Operaciones globales protegidas y confirmadas. Credenciales específicas permanecen en el equipo correspondiente. |

El panel y los detalles de lectura continúan sin formulario de inicio de sesión interactivo. La consulta de información restringida sigue condicionada a los permisos existentes. Mover controles no reemplaza la autorización validada por el backend, DPAPI ni las sesiones cortas.

### Detalle único de DVR

Desde Panel, Sucursales, Alertas, Dispositivos o notificaciones se abre el mismo detalle: **Resumen / Cámaras / Almacenamiento / Grabaciones / Fecha y hora / Historial**. La navegación conserva sucursal, ID de dispositivo, canal e incidencia. Abrir un detalle nunca ejecuta «Verificar ahora» automáticamente.

- **Cámaras:** canal y ubicación, señal, grabación y fecha de evidencia en columnas independientes; habilitación y resolución como metadatos secundarios. Desconocido no confirma pérdida ni canal libre.
- **Almacenamiento:** estado informado del HDD separado de eventos de lectura/escritura. `ok` no prueba recuperación de un evento; espacio libre cero no demuestra daño.
- **Grabaciones:** período consultado, última evidencia, cobertura completa/parcial y política conocida. Ausencia bajo movimiento no se presenta como falla confirmada. Se conservan todos los detalles técnicos existentes en un desplegable.
- **Reloj:** fecha/hora visible del DVR, referencia Paraguay y desfase legible; zona configurada como información separada. La interfaz no calcula nuevas reglas de incidencia.
- **Historial:** apertura, seguimiento, comprobaciones y recuperación, sin eliminar hechos anteriores.

### Estados, color y actualización

| Eje | Presentación |
|---|---|
| Observación | Normal, Falla observada, Comprobación parcial, Sin verificar, Sin comunicación; conservar significado y clasificación del servidor. |
| Monitoreo | Habilitado, pausado o deshabilitado, independiente del diagnóstico. |
| Acceso a datos | Consultando, datos disponibles, datos desactualizados, autorización pendiente/revocada o error de conexión. No convertir fallo de consulta en cero incidencias. |
| Incidencia | Abierta, En seguimiento y Resuelta, sin equiparar una observación aislada a una incidencia confirmada. |
| Canales | Con señal / Sin señal / No verificable, separados del estado de grabación. |

Azul para navegación, rojo para problemas confirmados, ámbar para cobertura parcial o advertencias y gris para ausencia de evidencia. El color siempre acompaña texto; no se usa como único identificador. Cero incidencias no equivale a Normal y datos antiguos no se presentan como estado en vivo.

Mantener la actualización visual existente de 30 segundos, consultando exclusivamente datos guardados. Conservar filtros, página, equipo/canal seleccionado, foco, desplazamiento, pestaña y formularios en edición. Distinguir «última consulta al servidor» de «última comprobación del dispositivo». Mostrar fechas completas en detalle y fecha corta/antigüedad en listas, usando `America/Asuncion`.

La última respuesta debe asociarse a servidor, permisos y filtros: si falla una consulta de filtros nuevos, explicar a qué consulta corresponden los datos anteriores. Ante revocación real se restringe la información según los controles existentes; conservar datos no significa ampliar permisos.

### Legibilidad y resoluciones

Propuesta: texto principal 14–16 px, etiquetas secundarias 12–13 px, espaciado consistente y filas cómodas, con menos información simultánea. A 1366 px se muestra navegación lateral completa; a 960 px se compacta; al mínimo de 480 px se usa navegación superior y desplazamiento horizontal limitado a tablas. Los nombres de sección deben seguir siendo accesibles por teclado y tecnologías de asistencia aunque el menú se compacte.

Antes de aprobar implementación, verificar contraste de texto normal de al menos 4,5:1 y objetivos de interacción de al menos 24 × 24 px o las condiciones de separación aplicables; son criterios de diseño, no una declaración de cumplimiento de la interfaz actual. Referencias: [W3C contraste](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) y [W3C tamaño de objetivos](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html).

## Bocetos y límites de la maqueta

[Panel](propuesta/panel-1366.png) · [Sucursales](propuesta/sucursales-1366.png) · [Alertas](propuesta/alertas-1366.png) · [Dispositivos](propuesta/dispositivos-1366.png) · [Historial](propuesta/historial-1366.png) · [Configuración](propuesta/configuracion-1366.png) · [Detalle de canal](propuesta/detalle-canal-1366.png).

La maqueta permite recorrer secciones, seleccionar categorías y sucursales, buscar equipos, mostrar pendientes, abrir un canal y simular desconexión/renovación. Los controles restantes ilustran disposición; no todos aplican filtros funcionales. No implementa paginación real, renovación de sesión, administración ni actualización automática. «Simular actualización» solo modifica texto local y conserva la selección. Diagnósticos, altas y cambios de configuración están deshabilitados.

No se propone inventar indicadores de backups, certificados o recursos: su disponibilidad en una API autorizada debe comprobarse antes de incluirlos como datos operativos. Los conteos globales tampoco deben calcularse desde una página parcial del inventario.

## Pruebas realizadas y pendientes

- Reconstrucción aislada del frontend actual con sus módulos reales; respuestas ficticias; cero intentos externos y sin errores JavaScript registrados.
- Dos reproducciones de pérdida de datos de presentación, descritas arriba. No se corrigió el código operativo.
- Maqueta: seis pantallas en Edge 158.0.4370.33; 18 combinaciones de pantalla/ancho sin desbordamiento horizontal global. Tablas pueden desplazarse dentro de su contenedor.
- Navegación alerta → DVR/canal, cierre con Escape, conservación de filtros en actualización simulada, retención de resultados al simular desconexión y listado de pendientes.
- Comparación SHA-256: **37 archivos fuente originales conservados sin cambios**. Nuevos archivos limitados a esta carpeta de auditoría.
- No se ejecutaron suites de backend ni integración PostgreSQL: no se modificó software operativo. No se abrió la aplicación Tauri de producción ni se validaron certificados/sesiones contra Ubuntu. La propuesta requiere después pruebas nativas Tauri/WebView2, escalado Windows 100/125/150 %, teclado, zoom, autorizaciones y actualización periódica real.

Recomendación: comenzar por conservación de datos y navegación al canal; seguir con Sucursales y la separación de administración. El plan evita una reescritura completa y permite revisar cada mejora antes de actualizar Windows. No se requiere modificar Ubuntu para aprobar esta propuesta; cualquier necesidad adicional de API se evaluará por separado.
