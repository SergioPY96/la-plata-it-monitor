# Administración de DVR: despliegue completado

14/11/2026, horario de Paraguay. **Backend Ubuntu actualizado, cliente Windows actualizado y validación Tauri real satisfactoria.**

## Versiones y estado final

| Componente | Versión / resultado |
| --- | --- |
| Backend | `6.5.42-dvr-inventory`, revisión **25**, release `20261114T121854Z-1b50cf1a` |
| Baseline conservado para reversión | `20261114T115338Z-deb29455` |
| Cliente Windows | Versión interna `0.1.0`, entrega **`LaPlataITMonitor-dvr-administration-r2.exe`** |
| Acceso central | `https://10.0.111.140:9443` |
| Backend systemd | Activo, habilitado, `NRestarts=0` después del arranque controlado |
| Guardián | Última ejecución comprobada satisfactoria; temporizador activo y habilitado |
| Programador | Activo; configuración existente conservada |
| PostgreSQL | Esquema **019**, sin migraciones ni cambios de permisos |
| DVR | **57 registrados, 57 habilitados y 57 efectivos** |
| Sucursales pendientes | **46, 55, 57, 58, 59, 60, 62 y 63** |
| Intervalos generales | Tres DVR cada **5 minutos**, 54 cada **15 minutos**, sin modificaciones |
| Fecha/hora y grabaciones | Configuración previa comparada y conservada íntegramente |

El servicio volvió a arrancar a las **09:19:15**. La verificación posterior de las **09:23:44** confirmó salud, autorización, Alertas, inventario, intervalos y protecciones. El guardián completó otra ejecución a las **09:22:45**. Esta validación comprueba el arranque y la operación posterior; no constituye una observación de 24 horas.

## Correcciones y publicación

Se retomó el trabajo después del corte comprobando SSH, el baseline efectivo, nftables, el servicio y la reversión del intento anterior. No fue necesario reparar ni reconfigurar el servidor.

El verificador de despliegue usa **una conexión HTTPS nueva por petición (`agent:false`)**, manteniendo certificados verificados, TLS mínimo 1.2, tiempos límite y tamaño máximo de respuesta. Esto evita reutilizar un socket cerrado durante el reinicio. La prueba de reproducción y corrección volvió a pasar en Ubuntu/Node.js 24 con red privada y sin acceso a PostgreSQL operativo ni a DVR.

También se corrigió el empaquetado del cliente: el `frontendDist` absoluto de Windows podía interpretarse como una URL externa. La entrega r2 usa una **ruta relativa**, incorpora el frontend al ejecutable y abre `http://tauri.localhost/` como origen interno de Tauri. La comunicación con Ubuntu sigue siendo HTTPS. No se habilitó HTTP remoto ni se modificó la política de producción.

Antes de tocar nuevamente el backend se abrió el cliente r2 real: cargó la aplicación incorporada, conectó por HTTPS, recuperó la autorización mediante DPAPI y mostró el aviso correcto de actualización pendiente del backend. El intento definitivo exigió ese recibo nativo y el SHA-256 exacto del ejecutable, además de los controles existentes.

La publicación modificó exclusivamente estos archivos del release Ubuntu:

- `backend/src/app.js`.
- `backend/src/routes/inventory.js`.
- `backend/src/inventory/dvr-overview.js` — nuevo servicio de lectura.

No se reemplazaron el manager 6.5.18, el guardián, las atestaciones, las unidades ni las políticas. Se reutilizaron sus primitivas verificadas, el bloqueo de despliegue, el respaldo cifrado, la publicación de releases y la reversión. Se compararon identidades, destinos, estados e intervalos contra el inventario previo independiente, sin depender de los antiguos totales de 48 DVR.

El nuevo endpoint `GET /api/inventory/dvr-overview` y sus filtros se validaron con autorización administrativa. Solo lee datos guardados y declara `read_only=true`, `network_requests=0`.

## HTTPS

La prueba posterior obtuvo HTTP **200**, cadena e identidad verificadas y **TLS 1.3**. El certificado incluye SAN de tipo IP para `10.0.111.140` y `127.0.0.1`, y vence el **02/02/2027**. Se reutilizaron el certificado y la confianza Windows existentes; no se exportaron claves privadas ni se desactivaron comprobaciones TLS.

## Validación Windows

La prueba completa abrió el **ejecutable Tauri de producción r2**, con el backend real Ubuntu y la autorización Windows existente. Confirmó:

1. Política nativa de producción y frontend incorporado; ausencia del panel de intervalos globales que seguía en desarrollo.
2. Conexión HTTPS y autorización recuperada sin login interactivo ni copiar la clave; campo de token vacío.
3. Resumen **57 registrados / 57 habilitados / ocho pendientes**.
4. Recorrido paginado de las **65 sucursales**, 57 IDs distintos y todos sus intervalos conservados.
5. Última comprobación obtenida de la API y mostrada en horario de Paraguay. Ejemplo comprobado: `2026-11-14T12:05:53.254Z` → **14/11/2026 09:05:53**.
6. Filtro de pendientes y apertura del formulario existente para sucursal 46 con la IP propuesta, sin registrar ni detectar el dispositivo.
7. Cuatro tarjetas de Alertas legibles y regreso a Dispositivos.
8. **Cero errores JavaScript, cero escrituras inesperadas y cero consultas directas a DVR** durante la validación de la vista.

Se respaldó el acceso directo anterior, se comprobó el hash de ambos ejecutables y se actualizó **La Plata IT Monitor.lnk** para apuntar al cliente r2. Se abrió desde ese acceso directo y se verificaron el proceso, la ruta y el hash. La verificación del contenido se realizó por CDP en Tauri real con ese mismo ejecutable; UI Automation no expuso el contenido interno del WebView y no se utilizó como prueba de conexión.

El ejecutable y el acceso directo anteriores se conservan. No se eliminaron ni cerraron otras ventanas del usuario. No se realizó otra instalación NSIS: se actualizó el cliente portable que ya utilizaba el acceso directo; el instalador r2 queda disponible.

## Pruebas y artefactos

| Comprobación | Resultado |
| --- | --- |
| Backend completo, repetido tras retomar | **411 aprobadas**, cero fallidas, 37 condicionadas omitidas |
| Escritorio completo, repetido tras retomar | **187 aprobadas**, cero fallidas, cuatro integrales condicionadas omitidas |
| Ubuntu / Node.js 24 / PostgreSQL 16 aislado | **70 aprobadas**, cero fallidas y cero omitidas; recibo del 14/11 vigente y hashes coincidentes |
| Comprobaciones críticas locales tras retomar | **Siete aprobadas**, sin omisiones |
| Regresión HTTPS nativa aislada, repetida tras retomar | **Una aprobada**, sin PostgreSQL operativo ni DVR |
| Compilación Tauri y NSIS r2 | Correcta |
| Comprobación nativa previa y Tauri integral contra Ubuntu actualizado | Ambas satisfactorias |
| Salud posterior, guardián, programador, Alertas y configuración | Correctos |

Las suites se solapan y no deben sumarse como casos únicos. No se ejecutaron nuevamente las 70 pruebas PostgreSQL completas después del corte: se verificó su recibo reciente contra los archivos exactos y se repitieron los controles críticos, incluida la regresión HTTPS nativa.

El primer ensayo de automatización del cliente corregido confundió el texto de autorización de un panel cerrado con un texto ausente. Se corrigió la lectura del test a `textContent` y se comprobaron expresamente navegación y autorización. No se alteraron controles ni estados de la aplicación para hacer pasar la prueba. El defecto de empaquetado anterior sí fue corregido en la configuración y recompilado; el binario r1 permanece como artefacto histórico y no debe distribuirse.

Artefactos actuales:

- Ejecutable: `artifacts/LaPlataITMonitor-dvr-administration-r2.exe`, SHA-256 **`190aa2394aa00627ed39dfdfd28461ea1fcbfac75490e5a108f9a3c52486ec76`**.
- Instalador: `artifacts/LaPlataITMonitor-dvr-administration-r2-setup.exe`, SHA-256 **`8ec66b87ad4962fb41264492c7c7febd2b5968977e3563e123648da0d6eb416f`**.
- Paquete de publicación: `retry-r4-20261114/promotion-r4.json.gz`, SHA-256 **`27c5ba38e9a5ac1c2e03b6489c76fd37f2300ff0b07581c672e19ddf77d708ff`**.
- Configuración de compilación corregida: `retry-r4-20261114/tauri.r2.json`; generador futuro corregido en `prepare-client.cjs`.

## Respaldo y reversión

Se creó y verificó antes de detener el servicio:

`/var/backups/la-plata-it-monitor-pilot/20261114T121846907Z-7f37ee2c.dump.cms`

SHA-256: **`427ead126094c64640bdd904fe1cf24a1dee069be5ac53fd8bef35e25cb72cd2`**.

El release anterior, los respaldos anteriores y las configuraciones se conservan. No se necesitó restaurar PostgreSQL ni ejecutar DDL: el despliegue es de código. La reversión automática del procedimiento permanece activa. Para una reversión posterior autorizada de este release, usando exactamente su baseline:

```bash
sudo /usr/bin/node -e "require('/var/lib/la-plata-it-monitor-pilot/dvr-administration-validation-r4/promote.cjs').rollback('ROLLBACK_DVR_INVENTORY_ADMINISTRATION').then(r=>console.log(JSON.stringify(r))).catch(()=>{console.error('Reversion no completada; revisar estado del piloto');process.exitCode=1;})"
```

El procedimiento verifica las fuentes y protecciones, conserva el esquema 019, publica el código anterior y comprueba salud. Si cambió el baseline no debe forzarse. El acceso directo Windows anterior está respaldado en `retry-r4-20261114/La Plata IT Monitor.previous.lnk`; el binario anterior `LaPlataITMonitor-alerts-autoload-r2.exe` también permanece disponible.

## Evidencias y restricciones

Recibos y capturas: `retry-r4-20261114/APPLIED.json`, `FINAL.json`, `POST-GUARD.json`, `WINDOWS-LIVE.json`, `NATIVE-SMOKE.json`, `SHORTCUT.json`, `WINDOWS-SHORTCUT-LIVE.json`, capturas PNG, logs de pruebas y manifiestos SHA-256. En Ubuntu se conservan los archivos protegidos de `/var/lib/la-plata-it-monitor-pilot/dvr-administration-validation-r4`.

Las carpetas temporales Windows retenidas están inventariadas en `TEMPORARIES.json`: no se forzó su eliminación y no se encontraron procesos de prueba asociados ni PID de PostgreSQL. Los ensayos Linux nuevos quedaron detenidos y sus directorios temporales se retiraron.

No se ejecutaron migraciones, no se modificaron intervalos, credenciales, `.env`, configuraciones de DVR, autorizaciones ISAPI ni reglas de red. No se dieron de alta equipos ni se iniciaron diagnósticos adicionales al consultar la vista. El monitoreo existente continuó con su configuración anterior después de la pausa controlada. No se hizo push.
