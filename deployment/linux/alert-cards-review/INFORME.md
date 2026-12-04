# Alertas por categoría — entrega Windows

Implementado y validado el 12/11/2026. **No fue necesario modificar ni reiniciar Ubuntu, su backend o PostgreSQL.** La API administrativa existente proporciona los datos requeridos.

## Interfaz entregada

Cuatro tarjetas en la sección Alertas:

1. Fecha y horario: incidencias de reloj y zona horaria.
2. Cámaras sin señal: pérdida de video confirmada por canal.
3. HDD y grabaciones: incidencias confirmadas de almacenamiento o grabación.
4. DVR fuera de línea: incidencias automáticas de comunicación de DVR/NVR.

Cada tarjeta muestra incidencias activas y cantidad de sucursales distintas afectadas. Al seleccionarla se despliegan todas las incidencias cargadas de la categoría, agrupadas por sucursal y ordenadas, con equipo/IP, canal, falla/descripción disponible, gravedad, estado y fecha de última comprobación que detectó la falla. La vista se desplaza al listado seleccionado. Los títulos de sucursal y descripciones idénticos no se repiten innecesariamente.

Cada falla permite abrir su detalle, seguimiento e historial existentes. Las incidencias resueltas dejan de contarse y desaparecen de las tarjetas al actualizar. Se conservan en “Historial por sucursal y filtros de incidencias”; el filtro Resuelta y la sucursal permiten consultarlas. Los accesos específicos desde el panel a una sucursal/dispositivo abren ese historial automáticamente.

El panel principal mantiene su presentación compacta; el cambio se concentra en Alertas. Se mantienen colores, logotipo, autorización administrativa, historial y controles existentes.

## Datos y actualización

- Se consultan únicamente incidencias **automáticas confirmadas**, abiertas o en seguimiento. Las incidencias manuales y equipos reemplazados conservan su historial, pero no se presentan como una nueva falla automática en las tarjetas.
- No se crean alertas a partir de checks “No verificable”, estados desconocidos, espacio libre cero o ausencia de grabaciones por movimiento. Tampoco se cierran incidencias previamente confirmadas solo por recibir un resultado no verificable.
- Las tarjetas muestran información global; los filtros del historial se aplican al historial, sin alterar esos contadores globales.
- Refresco periódico existente: 30 segundos mientras la sección está visible/autorizada, más el tiempo de lectura. Se conserva actualización manual, cancelación y rechazo de respuestas tardías al cambiar servidor/autorización.
- API reutilizada: `GET /api/incidents?status=active&origin=automatic&limit=100&offset=...`. Las páginas se leen secuencialmente hasta completar el resultado; no se limita el listado a la primera página de 50 o 100.
- Se eliminan duplicados por ID. Se detectan páginas repetidas, respuestas vacías prematuras y conteos incompletos. Por seguridad hay un máximo de 100 páginas de 100 registros y un presupuesto de 20 segundos comprobado entre solicitudes; cada solicitud conserva su timeout existente. Si no se completa, no se publica un resultado parcial como completo: se mantienen los últimos datos con advertencia de desactualización. La solicitud en curso puede consumir su timeout antes de detectar el límite global.
- Los contadores comienzan en “—” hasta consultar; un error no se convierte en cero incidencias. Cero significa ausencia de incidencias confirmadas activas de esa categoría, **no que todos los equipos estén sanos o verificados**.
- Las fechas se presentan mediante el formateador existente de Paraguay. La columna se denomina “Última comprobación con falla” porque usa `last_detected_at`; no se presenta una observación histórica como diagnóstico en vivo.

Abrir, filtrar o actualizar las tarjetas solo consulta PostgreSQL mediante la API. No ejecuta diagnósticos ISAPI, búsquedas de grabaciones ni cambios de DVR.

## Archivos

Interfaz:

- `frontend/index.html`: estructura de tarjetas, listado por categoría e historial plegable.
- `frontend/css/dashboard.css`: estilos específicos y adaptación a cuatro, dos o una columna según ancho.
- `frontend/js/incident-cards.js`: categorías, contadores, paginación completa, agrupación, presentación segura y controles de actualización.
- `frontend/js/incidents-app.js`: integración con la autorización, refresco, detalle, filtros e historial existentes. Las resoluciones administrativas autorizadas también actualizan las tarjetas.

Pruebas y revisión local:

- `desktop/test/incident-cards.test.js`: categorías, sucursales, duplicados, exclusión de resueltas/desconocidas, paginación con 205 incidencias, XSS, estados vacíos/antiguos y recuperación por refresco.
- `desktop/test/incidents.test.js`: mantiene la comprobación del filtro de historial considerando que ahora también se consulta el resumen global de tarjetas.
- `desktop/test/replacement-e2e.test.js`: recorrido Edge adaptado para abrir explícitamente el nuevo historial plegable.
- `backend/scripts/verify-alert-cards-revision.cjs`, `backend/scripts/verify-client-provenance.cjs`, `backend/test/alert-cards-provenance.test.js` y `SOURCE-CHANGES.json`: revisión acotada de empaquetado con hashes exactos del HTML y recorrido Edge. Conserva el origen y hashes previos; rechaza bytes, autorizaciones y registros alterados. Son herramientas locales, no cambios del backend en ejecución.

La prueba integral identificó que los accesos a un historial específico debían abrir el desplegable, lo que se corrigió. No se eliminaron comprobaciones de seguridad ni pruebas para permitir la entrega. Los paquetes y registros de revisión anteriores se conservan.

## Pruebas ejecutadas

| Validación | Resultado |
|---|---|
| Suite completa backend/regresiones y empaquetado | 380 aprobadas, 0 fallidas, 33 omitidas por requisitos de integración |
| Suite completa escritorio final | 170 aprobadas, 0 fallidas, 1 omitida |
| Comprobaciones específicas de empaquetado/procedencia | 14 aprobadas, 0 fallidas |
| PostgreSQL independiente: panel e incidencias | 18 aprobadas, sin fallos ni omisiones |
| Interfaz e integración completa en Edge con PostgreSQL aislado y DVR simulados | 27 aprobadas, sin fallos ni omisiones |
| Compilación Tauri release / NSIS | Satisfactoria |
| Tauri real Windows → HTTPS → Ubuntu, ejecutable final | Satisfactoria |

El runner creó un clúster PostgreSQL temporal Windows, una base con nombre aleatorio, puerto loopback independiente y credenciales ficticias. No utilizó `.env`, PostgreSQL operativo ni DVR reales. El ensayo final terminó y limpió su entorno. El primer ensayo fallido se detuvo sin afectar producción; su registro permitió corregir la navegación del historial. No se presenta el ensayo local como una instalación nueva en Ubuntu.

Prueba real por `https://10.0.111.140:9443`, con validación normal de certificados, política nativa de producción y autorización existente. Se comprobaron cuatro tarjetas, contadores contra las respuestas de la API, todas las filas/grupos correspondientes, ausencia de duplicados, apertura del detalle, historial resuelto de la sucursal 07 y vista de 390 px sin desbordamiento global.

Lectura final a las **14:53:40 de Paraguay**, cifras dinámicas:

| Categoría | Incidencias activas | Sucursales |
|---|---:|---:|
| Fecha y horario | 11 | 11 |
| Cámaras sin señal | 17 | 10 |
| HDD y grabaciones | 0 | 0 |
| DVR fuera de línea | 0 | 0 |

La validación registró cero errores JavaScript, cero escrituras de inventario/dispositivos y cero solicitudes directas a DVR desde Windows. La autorización nativa estándar del cliente se conserva. Las tres consultas de tarjetas observadas en esa prueba corresponden a cargas/refrescos del escenario; la paginación de tres páginas para 205 filas se comprobó separadamente con respuestas simuladas.

Evidencias: `WINDOWS-VALIDATION.json`, `windows-alert-cards.png`, `windows-camera-alerts.png`, `windows-alert-cards-mobile.png` y registros `*-tests.log` / `windows-build.log`.

## Actualización y reversión

Ejecutable entregado y validado:

`C:\Proyectos\la-plata-it-monitor\artifacts\LaPlataITMonitor-alert-cards.exe`

SHA-256: `6d85287444684dfb82b24ec3d4bffd6c16a876cae0638c1914906bd00388b4f0`.

El acceso directo del escritorio apunta a ese cliente, después de verificar el hash del manifiesto. Se respaldó el acceso anterior como `shortcut-before.lnk` y se conservó `LaPlataITMonitor-dvr-offline.exe`. No se cerraron a la fuerza las ventanas de usuario. Para usar la nueva vista, cerrar normalmente la ventana anterior y abrir desde el acceso directo actualizado.

Reversión del cliente en PowerShell:

```powershell
Copy-Item -LiteralPath 'C:\Proyectos\la-plata-it-monitor\deployment\linux\alert-cards-review\shortcut-before.lnk' -Destination (Join-Path ([Environment]::GetFolderPath('Desktop')) 'La Plata IT Monitor.lnk')
```

Cerrar el cliente nuevo y abrir el acceso restaurado. No es necesario revertir Ubuntu ni restaurar bases porque no se modificaron.

Repetición de verificaciones locales:

```powershell
Set-Location C:\Proyectos\la-plata-it-monitor
npm test
npm run desktop:test
$env:TEST_REPLACEMENT_BACKEND_TESTS='dashboard.integration.test.js,incidents.integration.test.js'
$env:TEST_REPLACEMENT_DESKTOP_TESTS='incident-cards.test.js,incidents.test.js,replacement-e2e.test.js'
node backend/scripts/test-replacement.cjs
```

No hay migraciones nuevas, cambios de API o dependencias nuevas. No se crearon paquetes Linux ni se modificaron Ubuntu, el monitoreo, las credenciales, certificados, datos históricos o configuraciones de DVR. No se hizo push.
