# Administración de DVR: continuación y validación del 14/11/2026

> Registro histórico de los intentos revertidos. La continuación posterior al corte de luz terminó correctamente: consultar [INFORME-FINAL.md](INFORME-FINAL.md) para las versiones instaladas y el estado actual.

**Estado final: actualización detenida y revertida correctamente. La versión anterior continúa operativa. No se actualizó el acceso directo de Windows.**

## Comprobaciones y acciones realizadas

Se retomó por SSH la revisión del intento del 13/11, sin modificar DVR, intervalos ni autorizaciones de red. La consulta de inventario y su proyección se comprobaron con el rol de ejecución y datos guardados. La huella nftables del intento anterior ya no coincide con la actual: después de ese intento se autorizaron nuevos destinos desde la aplicación. La política actual fue validada contra la aprobación protegida y el estado autorizado del servidor; no se omitió ninguna comprobación ni se cambiaron reglas para permitir el arranque.

El inventario ya no es de 48 DVR: el operador incorporó equipos posteriormente. La lectura actual confirma **57 DVR registrados y activos en inventario, 57 habilitados y ocho sucursales pendientes: 46, 55, 57, 58, 59, 60, 62 y 63**. No se registró ningún equipo durante este trabajo. Se corrigió el verificador de despliegue para comparar identidades, sucursales, destinos, habilitaciones e intervalos contra una captura previa independiente de la API existente; no exige cifras históricas fijas ni acepta simplemente los nuevos totales sin contrastarlos.

Se ejecutaron 70 pruebas nativas sobre una copia del release con los tres archivos candidatos, Ubuntu/Node.js 24 y PostgreSQL 16 temporal. Se añadió el recorrido HTTP completo de la aplicación, autorización, filtros y transacciones de inventario. El ensayo utilizó `PrivateNetwork=yes`, límites de recursos, rutas operativas inaccesibles y credenciales ficticias. El clúster temporal se detuvo y eliminó. No accedió al PostgreSQL operativo ni a DVR.

Después de superar esas pruebas y la suite local se realizó **un nuevo intento controlado**, con respaldo cifrado, comprobaciones originales del manager, guardián y reversión automática. Se conservaron los artefactos del intento anterior. No hubo migraciones ni cambios del esquema 019.

## Fallo registrado y corrección local

El segundo intento llegó a la verificación posterior al arranque, pero falló la primera petición administrativa con `api_transport`, checkpoint `authorization`, a las **08:36:48 de Paraguay**. Los controles previos de integridad, salud HTTPS/PostgreSQL, protecciones e intervalos habían pasado. El procedimiento restauró automáticamente el código anterior y volvió a comprobar salud y configuración.

Se encontró un defecto reproducible en el verificador: usa el agente HTTPS global, que conserva conexiones abiertas. Durante las operaciones síncronas de parada y arranque no se procesan los eventos pendientes de cierre del socket anterior; la primera consulta posterior puede reutilizarlo y fallar con `ECONNRESET`.

Una prueba aislada reprodujo este comportamiento con un servidor HTTPS ficticio, un reinicio controlado en un proceso separado y una CA de prueba. La conexión persistente falla; una conexión nueva con **`agent:false`**, validación del certificado y TLS mínimo 1.2 responde correctamente en el primer intento. Una CA no confiable sigue siendo rechazada. La reproducción pasó en Windows y en Ubuntu/Node.js 24 dentro de una unidad temporal con red privada y sin acceso a bases operativas.

El registro del intento conserva `api_transport`, pero no el código de socket original. La reproducción confirma el defecto del verificador y concuerda con el punto de fallo; no permite atribuir retrospectivamente un código de transporte no registrado. No se diagnosticó una falla de certificados del backend ni se desactivó su validación.

La corrección está preparada **localmente**, en `retry-20261114/verification-fix/`. Abre una conexión HTTPS nueva por petición, limita tamaño y tiempo, conserva errores HTTP y registra códigos de transporte permitidos sin contenidos sensibles. No agrega reintentos que oculten errores ni cambia los controles del servidor.

**No se realizó un tercer despliegue.** Se respetó la condición de detener la publicación ante una validación fallida. El paquete corregido todavía no tiene una prueba de publicación final ni una validación Tauri contra la nueva API en producción.

## Estado operativo verificado

| Componente | Resultado |
| --- | --- |
| Release actual | `20261114T113648Z-d742f7c3`, revisión 22, etiqueta `6.5.42-dvr-inventory-rollback`; código anterior de caché ISAPI conservado |
| Backend systemd | Activo y habilitado |
| Programador | Activo, configuración previa conservada |
| HTTPS y PostgreSQL | Salud autenticada y TLS verificado |
| Guardián, red y temporizadores de respaldo | Activos y habilitados; protecciones sin cambios durante este intento |
| DVR | 57 registrados y activos en inventario; 57 habilitados |
| Intervalos generales | Tres DVR a 300 segundos y 54 a 900 segundos, sin cambios |
| Monitoreo horario y grabaciones | Configuraciones previas comparadas íntegramente y conservadas |
| Alertas | API protegida legible después de la reversión |
| Migraciones | Ninguna; esquema 019 conservado |
| Windows operativo | `LaPlataITMonitor-alerts-autoload-r2.exe`; acceso directo sin modificar |

Respaldo cifrado creado y verificado antes del intento:

`/var/backups/la-plata-it-monitor-pilot/20261114T113616675Z-8935ce15.dump.cms`

SHA-256: `ae1b5291fdb545722fdf5fd4d62d4a52462b3e8188134a993decbc7b75f995b6`.

La reversión fue de código y conservó PostgreSQL. Se verificó el checksum del respaldo; **no se ejecutó una nueva restauración de este respaldo durante esta continuación**. Se conservaron respaldos, releases y artefactos anteriores.

## Pruebas

| Verificación | Resultado |
| --- | --- |
| Backend completo final, Windows | **411 aprobadas, cero fallidas, 37 condicionadas omitidas** |
| Escritorio completo | **187 aprobadas, cero fallidas, cuatro integrales condicionadas omitidas** |
| Ubuntu + Node.js 24 + PostgreSQL 16 aislado | **70 aprobadas, cero fallidas y cero omitidas** |
| Regresión HTTPS de reinicio, Windows | Una aprobada |
| Regresión HTTPS de reinicio, Ubuntu/Node.js 24 aislado | Una aprobada, sin PostgreSQL ni red externa |
| Salud, permisos administrativos y Alertas posteriores a rollback | Correctos |
| Nuevo cliente Tauri contra nueva API operativa | **Pendiente; no publicado** |

Las cifras se solapan y no deben sumarse como casos únicos. La suite completa inicialmente detectó una prueba histórica que dependía de la hora real y rechazaba su recibo archivado por vencimiento. Se corrigió únicamente el reloj de esa prueba unitaria y se añadió la comprobación explícita de rechazo por caducidad. No se alteraron recibos históricos ni las reglas de vigencia del despliegue real. La suite final pasó.

Las tres carpetas de prueba Windows previamente retenidas siguen documentadas en `retry-20261114/TEMPORARIES.json`. No tienen procesos asociados ni `postmaster.pid`. No se intentó forzar su eliminación. Los ensayos Linux nuevos quedaron detenidos y sus directorios temporales se retiraron.

## Archivos y evidencias

- `backend/test/dvr-inventory.integration.test.js`: prueba de la API completa con PostgreSQL aislado.
- `backend/test/dvr-inventory-deployment.test.js`: comparación contra inventario capturado, conservación de IDs, destinos e intervalos y rechazo de discrepancias.
- `backend/test/dvr-deployment-https.test.js`: reproducción del socket obsoleto, conexión nueva y rechazo de CA no confiable.
- `backend/test/camera-promotion.test.js`: reloj determinista y caso de recibo vencido; sin cambios de controles productivos.
- `retry-20261114/`: soporte del intento, cargas verificadas, recibos nativos, resultado del servidor, logs y comprobación del acceso directo.
- `retry-20261114/verification-fix/`: verificador corregido y paquete propuesto `promotion-r3.json.gz`. `MANIFEST.json` registra su SHA-256 y su estado **preparado, no ejecutado**.

La implementación funcional original, sus tres archivos backend y el cliente Tauri candidato se conservan. El ejecutable candidato `artifacts/LaPlataITMonitor-dvr-administration-r1.exe` mantiene SHA-256 `6c467d9f90ad9de16dfc98555732c09cf69ee2ccf9aad4c89832e0f4afabb6d6`. La entrega excluye el panel de intervalos globales que estaba en desarrollo. No se cambió el ejecutable operativo.

Evidencia principal: `retry-20261114/SERVER-RESULT.json`, recibo nativo descargado, logs de suites y `SHORTCUT.json`. Los archivos publicados en Ubuntu se conservaron en `/var/lib/la-plata-it-monitor-pilot/dvr-administration-validation-r2`, con permisos protegidos. No se exportaron tokens, contraseñas ni claves operativas.

## Continuación pendiente

1. Revisar el paquete corregido y sus hashes. Está fijado al release de rollback actual y a los tres archivos candidatos; si cambia el baseline, detenerse y recapturarlo. Los recibos nativos siguen sujetos a vigencia de 24 horas y deben renovarse si vencen.
2. Preparar un directorio remoto nuevo para el siguiente intento, sin sobrescribir las evidencias de los dos anteriores. Verificar y proteger todos los archivos del verificador, incluido `https-request.cjs` y sus recibos nativos. El paquete no es autoejecutable ni está instalado.
3. Repetir respaldo y gates originales. Publicar únicamente código, comprobar la nueva API contra el inventario y configuraciones reales, y revertir ante cualquier discrepancia. No ejecutar migraciones.
4. Solo después del éxito del backend, ejecutar el cliente Tauri candidato, validar autorización DPAPI, las 65 sucursales, los totales reales, filtros, Alertas y apertura del registro sin efectuar altas ni diagnósticos. Actualizar entonces el acceso directo, preservando el binario anterior.

No se modificaron DVR, credenciales, `.env`, autorizaciones, reglas de firewall ni intervalos. No se realizó push.
