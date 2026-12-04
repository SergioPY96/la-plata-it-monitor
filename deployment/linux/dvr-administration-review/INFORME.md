# Administración de DVR — implementación y validación local

> Estado final del 14/11/2026: **despliegue completado en Ubuntu y Windows**, documentado en [INFORME-FINAL.md](INFORME-FINAL.md). Las cifras y observaciones siguientes corresponden a la validación local original.

13/11/2026. **Candidato implementado y probado; no desplegado en Ubuntu ni instalado sobre el cliente operativo.**

## Funcionalidad

Dispositivos incorpora una sección **DVR por sucursal** con:

- Resumen de DVR registrados, habilitados y sucursales sin DVR vigente. Se distingue el número de equipos del número de sucursales y se informa cuántos reemplazados se conservan como historial.
- Las 65 posiciones de sucursal, con páginas de diez y filtros por sucursal, registro pendiente y errores de autenticación, conexión o diagnóstico. Las sucursales sin fila registrada se muestran pendientes; no se insertan automáticamente.
- Todos los DVR de una sucursal, incluidos varios equipos y sus reemplazados históricos. Un reemplazado no cuenta como DVR vigente y no bloquea la opción de agregar un nuevo equipo.
- Intervalo real configurado por DVR, habilitación del dispositivo/sucursal y estado del programador central. Un equipo sin programación no recibe un intervalo ficticio.
- Comunicación observada, resultado, fecha y antigüedad de la última comprobación, en horario de Paraguay. Los datos antiguos o de otro destino no aparecen como conexión actual.
- Autenticación rechazada separada de falta de comunicación y de diagnóstico parcial. Fuera de línea exige la regla automática existente con doble confirmación e incidencia correspondiente; no se atribuye la causa a corte de luz o Internet.
- `Agregar DVR` abre el procedimiento existente de autorización/detección/registro con la sucursal seleccionada. Abrirlo no ejecuta detección, no envía credenciales, no registra ni habilita equipos.
- Actualización manual y cada 30 segundos mientras Dispositivos esté visible. Solo consulta datos guardados. Ante una falla conserva la información anterior como desactualizada, sin reemplazarla por cero, y reintenta con esperas de 10/30/60/300 segundos.

Los formularios, inventario de otros equipos, canales, diagnósticos manuales, reemplazos y controles administrativos existentes se conservaron. Las IP propuestas continúan siendo editables en el flujo existente; ninguna IP se considera disponible por el patrón de numeración.

## Backend y seguridad

Se agregó **`GET /api/inventory/dvr-overview`**, protegido mediante la autorización administrativa existente y CORS de orígenes exactos. No modifica los permisos de las rutas anteriores.

Parámetros: `branch_number` (01–65 como número), `presence=registered|pending`, `issue=authentication|connection|diagnostic`, `limit` (1–65) y `offset`. Los valores y nombres de parámetros se validan. La respuesta incluye paginación, resumen global, estado del programador, sucursales y DVR; declara `read_only=true` y `network_requests=0`.

La consulta utiliza una transacción **REPEATABLE READ READ ONLY**, genera las 65 posiciones sin insertarlas y obtiene mediante un recorrido indexado el último diagnóstico padre de cada DVR. Los checks de reloj, grabaciones y endpoints secundarios no sustituyen el diagnóstico general.

Se reutiliza `observedDevice()` del panel para coincidencia de configuración, antigüedad y doble confirmación de comunicación. Los errores del último intento también se muestran cuando falló antes de guardar un nuevo diagnóstico, sin conservar falsamente una conexión anterior como actual.

La API no invoca adaptadores, no inicia el programador ni escribe inventario, intervalos, incidencias o credenciales. No devuelve contraseñas, claves, cuerpos ISAPI, firmas de destinos o detalles internos de excepciones. Conserva `Cache-Control: no-store` y HTTPS administrativo mediante los controles existentes.

**No se crearon migraciones, tablas, permisos PostgreSQL ni dependencias nuevas.** No se modificaron la lógica ISAPI, las cachés, el planificador, las frecuencias ni los DVR.

## Pruebas realizadas

| Prueba | Resultado |
| --- | --- |
| Backend completo final | **408 aprobadas**, cero fallidas, 36 condicionadas omitidas |
| Escritorio completo | **187 aprobadas**, cero fallidas, tres integrales condicionadas omitidas |
| PostgreSQL independiente: inventario nuevo y pruebas anteriores | **16 aprobadas**, sin fallos ni omisiones |
| Edge real + API + PostgreSQL independiente | **Una aprobada**, sin omisiones |
| Compilación Tauri y NSIS x64 | Correcta |

La ejecución general omite casos que exigen un entorno específico; la integración nueva se ejecutó aparte mediante el arnés existente, con puerto loopback aleatorio, base temporal y credenciales ficticias. No se utilizó `laplata_monitor_pilot`, la base operativa ni DVR reales. Las cantidades de suites se solapan y no deben sumarse como casos únicos.

La fixture cubre 65 sucursales, varios DVR en una sucursal, un equipo deshabilitado, otro reemplazado, autenticación fallida, desconexión confirmada y una observación antigua. También se completó el inventario simulado de las 65 sucursales, alcanzando 67 registros por equipos adicionales e historial, sin crear programación para los nuevos registros.

Se verificó que:

1. Los filtros, resumen y páginas no duplican dispositivos ni confunden equipos con sucursales.
2. Un registro duplicado es rechazado por las restricciones existentes y revierte sin registros parciales.
3. Actualizar varias veces conserva dispositivos, intervalos, habilitaciones, checks, incidencias y solicitudes de autorización.
4. La interfaz recupera datos con errores temporales, diferencia falta de autorización y backend antiguo, y no muestra falsos ceros.
5. Nombres con contenido HTML se representan como texto.
6. Edge muestra autenticación y fuera de línea de forma independiente, conserva el historial y abre el formulario de la sucursal 46 con su IP propuesta, sin ejecutar un POST ni un diagnóstico.
7. El diseño se mantiene dentro del viewport a 390 píxeles. Se usó una zona horaria de navegador diferente para comprobar el formato Paraguay.

La primera ejecución de la suite general detectó cuatro rechazos de procedencia por los archivos modificados. Se resolvieron registrando esta revisión local con hashes exactos del código actual, snapshots verificados contra sus predecesores y dependencias de aprobaciones anteriores. No se reescribieron las aprobaciones históricas. Se agregó una prueba que rechaza cambios en código, snapshot, registro y evidencia previa. La suite final pasó con esos controles activos.

Entorno de prueba: Windows, Node.js 22.17.1, PostgreSQL **18.3** temporal y Microsoft Edge real; compilación Rust/Tauri x64. **No se ejecutó todavía un ensayo nativo de esta nueva revisión sobre Ubuntu/Node.js 24/PostgreSQL 16.** Ese gate y la comparación con el release efectivo corresponden a la actualización protegida posterior; la compilación y estas pruebas no constituyen autorización de despliegue.

## Qué requiere actualizarse

| Componente | Necesidad |
| --- | --- |
| Ubuntu / backend | Publicar el nuevo servicio de lectura y su ruta, e inyectar el estado existente del programador. Son tres archivos de backend de esta función. |
| Windows / Tauri | Actualizar frontend y recompilar/distribuir el cliente después de validar el backend. No requiere cambios en Rust, DPAPI o certificados. |
| PostgreSQL | **Sin migraciones ni cambios de datos/configuración.** Se lee el esquema existente. |
| DVR, rutas y firewall | **Sin cambios.** Abrir o actualizar Dispositivos no contacta los equipos. |

Archivos funcionales modificados o creados:

- `backend/src/inventory/dvr-overview.js` — nuevo servicio de lectura y clasificación.
- `backend/src/routes/inventory.js` — ruta administrativa validada.
- `backend/src/app.js` — estado del programador para la vista.
- `frontend/js/dvr-inventory.js` — presentación, filtros, paginación, actualización y errores.
- `frontend/js/inventory-app.js` — integración con autorización y navegación existentes.
- `frontend/js/discovery-app.js` — apertura del registro por sucursal; conserva confirmaciones y validaciones.
- `frontend/index.html` y `frontend/css/styles.css` — sección visual y adaptación de tamaño.

Pruebas nuevas: `backend/test/dvr-inventory.test.js`, `dvr-inventory.integration.test.js`, `dvr-inventory-provenance.test.js`, fixture compartida `backend/test/helpers/dvr-inventory-fixture.js`, y `desktop/test/dvr-inventory.test.js` / `dvr-inventory-e2e.test.js`. Se actualizó la comprobación de procedencia de `alert-cards-provenance.test.js` para apuntar a la revisión nueva, manteniendo pruebas de los predecesores.

Soporte local de integridad: `backend/scripts/verify-dvr-administration-revision.cjs`, extensión acotada del verificador de procedencia existente, `register-source.cjs`, `SOURCE-CHANGES.json`, snapshots y manifiestos. Estos archivos no son sustitutos del guardián o de las atestaciones del servidor.

## Candidato de Windows

Se conservaron el acceso directo y el ejecutable operativo `LaPlataITMonitor-alerts-autoload-r2.exe`, SHA-256:

```text
782812617022d571b01e6c336d15f057b8478275497f2929389dae8b66f3ce46
```

Se copiaron compilaciones separadas a:

```text
artifacts/LaPlataITMonitor-dvr-administration-candidate.exe
SHA-256 58c2afc3126a8f946233f6e616d25f6cae2d26ec72e1d2eb7c3ca992c81e3b01

artifacts/LaPlataITMonitor-dvr-administration-candidate-setup.exe
SHA-256 72da837f3ed1ff89e27488212552ab45c7c9e847030aeef15f8776617badad84
```

Son **candidatos de pruebas**, no se instalaron. Conservan el estado local previo del proyecto, incluido el panel global que estaba en preparación; esta entrega no publica su backend ni autoriza cambiar intervalos. No se debe usar un despliegue indiscriminado de todo el árbol local para incorporar cambios pendientes ajenos al alcance de esta vista.

Si el cliente candidato se usa con el backend anterior, la vista nueva informa que el servidor necesita actualización, sin inventar datos. El resto del inventario conserva su circuito anterior. La prueba funcional de esta revisión se realizó en Edge con backend aislado; no se declara una conexión nueva del candidato nativo contra producción.

## Verificación y actualización posterior

Desde PowerShell, en `C:\Proyectos\la-plata-it-monitor`:

```powershell
npm test
npm run desktop:test
node --test backend/test/dvr-inventory.test.js
node --test desktop/test/dvr-inventory.test.js
```

Para repetir PostgreSQL/Edge usando únicamente el arnés temporal existente:

```powershell
$env:TEST_REPLACEMENT_BACKEND_TESTS='dvr-inventory.integration.test.js,inventory.integration.test.js'
$env:TEST_REPLACEMENT_DESKTOP_TESTS='dvr-inventory-e2e.test.js'
node backend/scripts/test-replacement.cjs
```

El arnés exige una base con nombre de pruebas generado, fija loopback y elimina entradas ISAPI del entorno hijo. No debe sustituirse por variables de conexión de producción.

Orden recomendado para publicar posteriormente:

1. Validar en Linux aislado el payload exacto y comparar sus dependencias con el release Ubuntu, conservando el mecanismo de integridad y respaldo existente.
2. Publicar solamente el cambio de backend de esta vista, sin mezclar el candidato pendiente de intervalos globales ni otras correcciones locales.
3. Verificar HTTPS y `GET /api/inventory/dvr-overview` con autorización vigente, confirmando `read_only=true`, cero solicitudes de dispositivo y programación intacta.
4. Actualizar el cliente Windows y comprobar la nueva sección; el cliente anterior puede seguir operando durante la actualización del backend.
5. Conservar reversión del release y del cliente anterior. No hay DDL que revertir ni datos nuevos que borrar por abrir la vista.

## Estado final

La implementación queda lista para revisión y actualización coordinada de **backend Ubuntu y cliente Windows**. No se conectó por SSH ni se modificó Ubuntu durante este trabajo. No se dieron de alta DVR reales, no se cambiaron intervalos y no se aplicaron migraciones. No se realizó push.

Los dos PostgreSQL temporales se detuvieron correctamente. La revisión automática de aprobación bloqueó la eliminación recursiva de sus directorios locales con el motivo `blocked by policy`. No se intentó eludir ese bloqueo; se conservaron `laplata-replacement-514-xZcSSP` y `laplata-replacement-514-6kPxA8` bajo el directorio temporal del usuario, sin servicios PostgreSQL activos de estas pruebas. Las capturas y los registros útiles se copiaron a esta carpeta.

`MANIFEST.json` contiene hashes de fuentes y compilaciones. Los registros de pruebas y capturas de Edge están en esta carpeta; muestran únicamente datos simulados. El SHA-256 de esos entregables queda en `EVIDENCE-SHA256.json`.
