# Organización de fecha/hora e incidencias — implementación local

Fecha: 01/12/2026, Paraguay. Referencia revisada: [auditoría](../clock-history-audit-20261201/INFORME.md). **Sin despliegue ni cambios en producción.**

## Resultado

- **Historial y seguimiento de incidencias:** retirada la tabla independiente de comprobaciones horarias. Permanecen los filtros originales por sucursal, problema, estado y origen, su paginación, detalle, eventos y fechas de apertura/recuperación. No se borran ni modifican registros.
- **Alertas:** bloque de comprobaciones horarias que requieren atención, con filtros propios por sucursal y estado. Distingue falla horaria confirmada, confirmación/recuperación pendiente y no verificable. Los relojes normales y las diferencias de zona meramente informativas no aparecen como problemas.
- **Diagnósticos → Fecha y hora:** conserva el detalle individual existente y agrega el desplegable cerrado inicialmente **«Últimos resultados de todos los DVR»**, con la tabla completa trasladada: normales, incorrectos y no verificables. La selección del DVR y las advertencias de grabación siguen usando el conjunto completo de observaciones.
- Las cantidades de comprobaciones horarias son independientes de los contadores de incidencias. No se crean notificaciones ni incidencias al renderizar o filtrar; la generación y recuperación permanecen a cargo del backend existente.

## Dependencias reutilizadas

`GET /incidents/overview` ya proporciona `clock_verifications` con todos los estados. `alerts-app.js` ya actualiza ese conjunto cada 30 segundos; no se agregaron rutas ni llamadas. `clock-presentation.js` conserva la caché completa que consumen `storedClock`, el resumen de Diagnósticos y las advertencias de grabación.

El historial sigue consultando `/incidents` y `/incidents/:id/events`. Sus filtros no afectan las comprobaciones horarias y los nuevos filtros horarios no afectan el historial. No se modificaron `incidents-app.js`, `alerts-app.js`, `diagnostics-app.js` ni los componentes de autorización.

## Tratamiento de evidencia

| Evidencia existente | Vista de atención | Historial/almacenamiento |
|---|---|---|
| Lectura normal, sin falla confirmada | No se enumera | Sigue disponible en Diagnósticos y en sus registros originales |
| Primera observación anómala | Confirmación pendiente | No se fabrica una incidencia |
| Falla horaria confirmada por el backend | Falla horaria confirmada | Incidencia existente sin cambios |
| Primera lectura normal después de falla | Recuperación pendiente (1/2) | No se cierra ni oculta por asumir recuperación |
| Segunda lectura normal y confirmación normal recibida | Sale de la vista de atención | Recuperación e incidencia resuelta siguen consultables |
| Consulta del DVR no verificable | No verificable | No implica normalidad ni recuperación |
| Falla de actualización entre cliente y backend | Conserva distribución anterior, marcada desactualizada | No convierte los relojes antes normales en nuevos fallos del DVR |
| Sin datos consultados | Sin consulta confirmada | No muestra un cero que prometa ausencia de problemas |

No se calcula una nueva confirmación ni se modifica una racha en el frontend: se interpretan `state`, `observed_level` y `confirmed_level` recibidos. Una clasificación visual «falla horaria confirmada» corresponde al estado del reloj; no se utiliza para inventar un ID ni sumar una incidencia a los contadores oficiales. Un fallo previamente confirmado con última lectura no verificable conserva su incidencia en los componentes existentes y aparece como cobertura no verificable en este bloque.

La tabla trasladada reutiliza la representación existente. Las filas de atención derivan de ella, con identificadores de vista independientes. Se reemplazan en cada actualización, evitando acumular duplicados. Los filtros se conservan al refrescar. No hay consultas nuevas al cambiar filtros o desplegar resultados.

## Archivos funcionales modificados

1. [frontend/index.html](../../frontend/index.html): reubicación de la tabla completa y nuevo bloque de atención con sus filtros independientes.
2. [frontend/js/clock-presentation.js](../../frontend/js/clock-presentation.js): clasificación y representación derivada, conservación del conjunto completo, filtros y tratamiento de datos desactualizados sin inventar nuevas fallas.
3. [frontend/css/clock.css](../../frontend/css/clock.css): distribución compacta y adaptable de los filtros; diferenciación visual de estados no verificables.
4. [desktop/test/clock-history-layout.test.js](../../desktop/test/clock-history-layout.test.js): ocho pruebas nuevas de distribución, clasificación, filtros, repetición, desconexión, recuperación, ausencia de datos y consultas de lectura.

La evidencia adicional de esta carpeta incluye hashes previos/posteriores y salidas de pruebas. El proyecto local no dispone de metadatos Git en esta ruta; no se realizó commit ni push ni se sobrescribieron cambios de otros módulos.

## Validación

- **42 pruebas originales:** 42 aprobadas, 0 fallidas, 0 omitidas (`BASELINE-42.txt`).
- **Selección final, originales + 8 nuevas:** 50 aprobadas, 0 fallidas, 0 omitidas (`TARGETED-FINAL.txt`).
- **Suite completa del cliente:** 263 casos, **259 aprobados, 0 fallidos, 4 omitidos** (`CLIENT-FULL-FINAL.txt`). Estas cantidades se superponen con la selección anterior; no deben sumarse.

Las cuatro omisiones corresponden a las integraciones opcionales de `branch-cameras-e2e.test.js`, `dvr-inventory-e2e.test.js`, `dvr-inventory-delivery-e2e.test.js` y `replacement-e2e.test.js`. Requieren habilitar `TEST_REPLACEMENT_E2E=1` y sus dependencias de navegador/API/PostgreSQL aislado. No se alteraron sus condiciones ni se usó producción para ejecutarlas.

Las pruebas nuevas incluyen un conjunto sintético de 63 DVR normales, conjunto mixto de estados y una incidencia resuelta con sus eventos de apertura y recuperación. Verifican que las lecturas normales no se agreguen al listado de incidencias, que permanezcan en Diagnósticos y que los filtros del historial soliciten los registros correspondientes. Los dobles de API rechazan rutas inesperadas y comprueban solo GET; no ejecutan ISAPI ni escrituras.

Comandos reproducibles desde la raíz:

```powershell
node --test desktop/test/clock.test.js desktop/test/alerts.test.js desktop/test/incidents.test.js backend/test/clock.test.js backend/test/alerts.test.js desktop/test/clock-history-layout.test.js
node --test desktop/test/*.test.js
```

## Riesgos y revisión anterior al despliegue

- Pendiente revisión visual del candidato en Tauri real con la autorización de lectura disponible. Esta entrega no presenta las pruebas DOM como validación nativa ni como una auditoría SQL nueva.
- La vista completa mantiene el límite existente de 200 DVR y la disponibilidad de datos del resumen de Alertas; no se amplía la cobertura mediante nuevas consultas. Si falla la actualización, los resultados conservados se identifican como desactualizados.
- Los filtros de atención son deliberadamente independientes del historial y están etiquetados como comprobaciones horarias. No se modifican los filtros de las cuatro categorías de incidencias.
- Antes de una actualización de Windows deben compilarse los recursos aprobados y regenerarse sus manifiestos mediante el procedimiento existente. Los hashes nuevos son propios de este candidato, no una autorización de despliegue.
- La reversión de la futura interfaz consiste en conservar/restaurar el cliente anterior. No requiere revertir PostgreSQL, intervalos ni datos.

No hubo conexión SSH, cambios de Ubuntu o PostgreSQL, consultas a DVR, cambios de intervalos, ni modificación del ejecutable/acceso directo de Windows. El piloto 01/03 permanece ajeno a esta implementación local; no se comprobó su estado actual por una consulta nueva ni se reactivó.

Para revisar el candidato local, usar `npm run desktop:dev` desde la raíz. No se compiló ni instaló un cliente de producción. **Esperar aprobación antes del despliegue.**
