# CORS de desarrollo — corrección preparada y validada localmente

20/11/2026. **No desplegada en Ubuntu. El cliente instalado y sus autorizaciones permanecen intactos.**

## Cambios locales

1. `npm run desktop:dev` utiliza un lanzador que exige el puerto **1430** y rechaza ejecutarse si está ocupado; no cambia a 1431. Fija la configuración Dev y evita heredar overrides de otra compilación.
2. La configuración `desktop/src-tauri/tauri.dev.json` utiliza la identidad **`com.laplata.itmonitor.dev`** y el título «DEV (solo lectura)». No modifica `tauri.conf.json` de producción. El perfil local y el almacenamiento del navegador quedan bajo otra identidad; la URL del servidor deberá configurarse una vez, sin copiar configuraciones ni DPAPI del perfil instalado.
3. Los comandos nativos de autorización rechazan Dev **antes** de acceder a carpetas DPAPI, enrolar, renovar o revocar. La producción compilada conserva la ruta normal de autorización.
4. El cliente Dev no acepta autorización administrativa, omite tokens en GET y bloquea escrituras antes del envío. Se muestra un aviso de solo lectura.
5. El middleware CORS preparado aplica una restricción adicional a `http://127.0.0.1:1430`: **GET/OPTIONS solamente**, incluso si alguien intenta enviar una credencial administrativa. Los preflights de escritura se rechazan. Los orígenes y permisos de producción mantienen su comportamiento.
6. El origen nuevo **no se agrega automáticamente a producción**. `withDevelopmentOrigin()` prepara una lista conservando todos los orígenes existentes y agregando exclusivamente `http://127.0.0.1:1430`; su aplicación queda condicionada a la revisión del entorno protegido del servidor.
7. Los mensajes diferencian errores nativos TLS/DPAPI/contexto y respuestas HTTP de autorización. Un fallo fetch con status 0 se identifica honestamente como ambiguo entre CORS, TLS y red: el navegador no permite distinguir esos casos por sí solo. No se imprimen mensajes arbitrarios, credenciales ni tokens.

## Validación

| Prueba | Resultado |
|---|---|
| Cliente, suite completa | **200 aprobadas, 0 fallidas, 4 integraciones opcionales omitidas**. |
| Backend focalizado: CORS, sucursales e inventario | **20 aprobadas, 0 fallidas**. |
| CORS exacto | GET permitido solo para el origen configurado; localhost, 1431, 3000 y un dominio ajeno rechazados. |
| Escrituras desde Dev | POST/PATCH/PUT/DELETE rechazados, aun con administrador ficticio; ningún controlador de escritura ejecutado. |
| Permisos productivos | Sin autorización, POST productivo sigue rechazado; con administrador ficticio conserva su comportamiento previo. Todo en servidor simulado local. |
| Transporte Dev | Sin cookies, sin Bearer, sin solicitudes de escritura; autorización IPC no invocada desde el frontend. |
| Rust / compilación nativa | **3 pruebas aprobadas**: separación de contexto, origen seguro y DPAPI con bytes ficticios en memoria. Sin acceso a archivos DPAPI reales. |
| Puerto ocupado | El lanzador falla de forma explícita y no inicia otro origen. Comprobado con el 1430 actualmente ocupado. |
| Backend completo | **470 aprobadas, 5 fallidas, 38 omitidas**. Los cinco fallos son controles de procedencia/integridad de entregas históricas; no fueron deshabilitados ni se actualizaron sus hashes para forzar aprobación. |
| Ubuntu actual, solo GET HTTPS | Producción `http://tauri.localhost`: 200; Dev `http://127.0.0.1:1430`: 403; 1431: 403. Esto confirma que el cambio remoto todavía **no está aplicado**. |
| Cliente instalado | Ruta y SHA-256 sin cambios. No se actualizó su acceso directo. |

Registros: `backend-focused.log`, `backend-full.log`, `client-tests.log`, `native-unit-tests.log`, `occupied-port.log`, `UBUNTU-CURRENT-GET.json` y `PRODUCTION-UNCHANGED.json`.

Los cinco controles que bloquean la entrega son `alert-cards-provenance`, `dvr-inventory-provenance`, `linux-delivery-6517`, `linux-delivery-6518` y `native-test-provenance`. La misma categoría de fallos ya figuraba en la investigación de autorización de lectura anterior. No se interpreta esto como una aprobación del paquete actual ni se incorporan los cambios pendientes de esa otra tarea.

## Alcance de las consultas Dev

CORS no otorga un rol. Tras aplicar el cambio remoto, Dev podrá consultar lo que el servidor ya permita sin credenciales desde el equipo autorizado: salud, sucursales, inventario público y el Panel mediante la política de lectura existente. Alertas y detalles protegidos que requieran una sesión seguirán restringidos hasta disponer de una autorización de lector validada y desplegada por separado.

No se reutilizan los archivos DPAPI de producción para eludir esa restricción. La corrección de CORS no activa el desarrollo pendiente de lector ni habilita diagnósticos manuales.

## Bloqueos para aplicar y validar completamente

- SSH con autenticación no interactiva fue rechazado. Se preparó y abrió `Audit-Ubuntu.ps1` para que las contraseñas se ingresen directamente en SSH/sudo, sin guardarlas. Aún falta su JSON con los orígenes efectivos, versión, hashes y estado del guardián. No se ejecutó ningún cambio remoto.
- El puerto 1430 continúa ocupado por una ejecución anterior. Para probar el nuevo `npm run desktop:dev` en Tauri real hay que cerrar esa ejecución Dev, sin cerrar la aplicación instalada. No se ocupó otro puerto para simular que se cumplió el origen fijo.
- Faltan la validación nativa Ubuntu y la resolución legítima de los controles de integridad de entrega antes de desplegar.

Por estas razones no se declara completada la conexión real Dev → Ubuntu, ni aprobada la suite completa del backend, ni realizado un despliegue.

## Procedimiento seguro de aplicación previsto

1. Completar la auditoría de solo lectura y comprobar la política y el manager instalados. Si difieren de lo esperado, detener el proceso.
2. Resolver la procedencia de las nuevas fuentes con evidencia válida, sin omitir el guardián ni los checksums.
3. Respaldar mediante el mecanismo existente la configuración externa, los hashes y la release actual. Los respaldos con secretos deben permanecer protegidos en Ubuntu, nunca copiarse al proyecto ni imprimirse.
4. Aplicar exclusivamente el middleware CORS probado y la adición del origen exacto en `CORS_ALLOWED_ORIGINS`, preservando las demás líneas y valores. El payload `PATCH.json` requiere el hash real de la configuración antes de poder aplicarse; **no es un instalador ejecutable**.
5. Actualizar las atestaciones mediante el manager autorizado y utilizar su recuperación/reversión. No editar archivos protegidos fuera de ese mecanismo ni reiniciar un servicio para saltar sus controles.
6. Validar GET y OPTIONS desde Dev; comprobar el origen productivo y rechazar orígenes alternativos. Las pruebas de escritura con tokens administrativos se hacen solo en el entorno simulado, no contra producción.
7. Ejecutar Tauri Dev a 1430 con el perfil nuevo y comprobar lectura, errores y ausencia de accesos DPAPI o solicitudes de sesión. Verificar que datos, programador e intervalos no cambiaron.
8. Ante una comprobación crítica fallida, restaurar únicamente la configuración y release previas del monitor mediante el manager; no tocar bases, DVR ni clientes instalados.

## Reversión local

Los archivos anteriores están en `rollback/`. La producción instalada no necesita reversión porque no se modificó. Para descartar la corrección local, restaurar los archivos existentes revisados y retirar solo los nuevos perfiles/lanzadores/pruebas de esta tarea, conservando otros trabajos pendientes. No eliminar ni copiar autorizaciones DPAPI.

No se realizaron consultas ISAPI, cambios de intervalos, escrituras SQL ni modificaciones de credenciales, certificados o configuración de DVR.
