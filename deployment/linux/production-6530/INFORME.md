# Etapa 6.5.30 — Registro y detección simplificada de DVR

Validado el 06/11/2026, horario America/Asuncion. Implementado localmente y en la instancia existente de Ubuntu `10.0.111.140`, base exclusiva `laplata_monitor_pilot`.

## Resultado

La aplicación propone la IP al seleccionar una sucursal y permite solicitar, consultar y revocar destinos exactos desde Windows. El servidor aplica la autorización únicamente dentro de la política aprobada; el frontend no ejecuta comandos ni modifica directamente el firewall. Las credenciales se ingresan al detectar un equipo nuevo y se conservan cifradas en Ubuntu al confirmar. Para un DVR existente se ofrece «Abrir DVR registrado» y se reutilizan sus credenciales.

Se conservó el inventario: DVR 65 (id 1) y computadora 65 (id 4) con monitoreo habilitado; DVR 01 (id 5) manual, deshabilitado para monitoreo. Solo la sucursal 65 continúa habilitada. El motor global ya estaba activo antes de esta etapa y conserva ese estado; no se habilitaron otras sucursales ni se realizaron barridos.

## Cambios aplicados en Ubuntu

- Release `20261106T183835Z-56061186`, servicio `la-plata-it-monitor-pilot.service` activo y habilitado, recuperación `on-failure`, espera 30 segundos. Reinicio controlado validado; cero reinicios inesperados al finalizar.
- Migración aditiva `014_dvr_target_onboarding.sql`, SHA-256 `8910c547e7be893e26906bb737c49e0f563706a8a8c480d6db1f350cb68f33d8`. Se verificaron los checksums de las trece migraciones anteriores y no se modificaron. Se aplicó solo a la base del piloto.
- Tablas de permisos, solicitudes, auditoría y alta periódica; vistas sin hashes de sesiones. Solicitudes idempotentes mediante función SQL con autorización vigente y límite de frecuencia.
- Rol `lp_monitor_pilot_target_control` sin LOGIN, sin acceso a credenciales de DVR ni permiso para modificar dispositivos. Lo utiliza el guardián mediante SET ROLE desde la administración existente; no se crearon contraseñas nuevas ni reglas HBA.
- Conjunto `approved_dvr_targets` dentro de la tabla nftables propia. Se migraron únicamente los destinos ya aprobados `172.168.165.8:80` y `172.168.101.8:80`; se mantiene la computadora `172.168.165.6:5900`. No se abren subredes completas. Las reglas ajenas permanecieron iguales.
- El guardián valida integridad antes de procesar solicitudes y comprueba después la igualdad entre permisos y elementos nft. Estado efímero en `/run/la-plata-it-monitor-pilot/authorized-targets.json`, root:laplata-monitor 0640, con checksum y vigencia máxima 120 segundos. Se reconstruye desde PostgreSQL después del reinicio.
- Drop-in `30-target-control.conf`: añade únicamente el grupo suplementario `laplata-monitor` al guardián para publicar el estado protegido. No se ampliaron capacidades ni rutas escribibles; los secretos permanecen fuera de esas rutas.
- Límites existentes conservados: backend CPU 25%, RAM 512 MiB y 128 tareas; slice CPU 50%, RAM 768 MiB, sin swap; I/O acotado al monitor. PostgreSQL e I/O de otras aplicaciones no se cambiaron.
- Respaldo cifrado previo y posterior a la migración. Se verificó conservación de todos los respaldos previos. Esta etapa no realizó una nueva restauración del respaldo posterior; conserva la recuperación previamente validada.

## Política de autorización

Solo sesiones administrativas del cliente Windows, validadas por el backend, pueden solicitar cambios. El servidor limita la sucursal a 01–65 y su red aprobada `172.168.(100+n).0/24`; autoriza una IP y puerto exactos. IP externas a ese esquema requieren una excepción específica aprobada en el servidor. No acepta rutas de archivos, comandos, claves ni una opción del cliente que omita las comprobaciones.

La VPN se utiliza bajo la confirmación explícita del responsable de que el trayecto completo es seguro. El servidor verifica la ruta fijada: origen `10.0.111.140`, interfaz `ens18`, gateway `10.0.111.1`. Esa comprobación no demuestra por sí sola el cifrado dentro de los gateways; si Infraestructura cambia el trayecto o su protección, se debe revocar o revisar la aprobación. HTTP no se presenta como HTTPS.

HTTPS exige cadena e identidad válidas, TLS 1.2 o superior y una CA seleccionada de la lista aprobada por root. No hay desactivación de certificados ni alternativa HTTP automática. Un certificado propio del DVR no confiable requiere aprovisionar previamente su CA aprobada; el cliente no puede cargar arbitrariamente un archivo del servidor.

Límites: 256 destinos, 64 solicitudes pendientes, hasta 6 autorizaciones por minuto y administrador, máximo 4 solicitudes por ejecución del guardián; una solicitud pendiente expira a los 5 minutos si no se procesa. La interfaz consulta su avance durante 120 segundos; luego puede usarse «Consultar autorización». La revocación bloquea nuevas consultas por PostgreSQL antes de la siguiente sincronización del firewall y deshabilita los DVR asociados, conservando historial y credenciales cifradas.

## Alta periódica

La confirmación final ofrece incorporar el DVR a diagnósticos cada 15 minutos. Requiere consentimiento explícito, autenticación ISAPI comprobada, credenciales cifradas, permiso sincronizado y guardián válido. La intención se registra en la misma transacción del alta y se procesa mediante una cola durable con lease y reintentos acotados.

No activa el motor global. Si hace falta habilitar una sucursal, solo procede con la opción explícita y cuando no activa otros dispositivos existentes. En otro caso queda pendiente para revisión administrativa. La primera comprobación se programa con demora de 15 minutos; se conserva la concurrencia ISAPI de dos. No se agregan búsquedas automáticas de grabaciones. Las escrituras de clientes antiguos sin la opción nueva conservan su comportamiento manual.

## Pruebas y evidencia

| Validación | Resultado |
|---|---|
| Suite completa con PostgreSQL independiente y DVR simulados | 471 backend + 151 interfaz, cero fallos y cero omitidas |
| Pruebas específicas tras los ajustes nativos | 11 aprobadas |
| Ubuntu nativo: PostgreSQL temporal, nftables real y TLS ficticio | 15 aprobadas; red privada, sin listener 55430 en el host; limpieza completa |
| Tauri real → HTTPS Ubuntu, autorización DPAPI restaurada | 4 comprobaciones aprobadas en el ejecutable final |
| Tauri → diagnóstico manual real del DVR 65 | 5 comprobaciones aprobadas, incluyendo ejecución y persistencia |
| Reinicio del backend y respaldo cifrado después de migración | Aprobados; estado global e inventario conservados |
| Aislamiento SQL | Runtime sin escritura directa de permisos/solicitudes; controlador sin lectura de credenciales ni escritura de dispositivos |

Diagnóstico manual real `1021`, **06/11/2026 15:41:16 Paraguay**: autenticación correcta, HDD Normal, cuatro canales Con señal, duración aproximada 380 ms, resultado guardado. No se consultaron grabaciones en esta prueba. La señal de video no demuestra grabación. Es una observación fechada, no un estado en vivo permanente.

Evidencia en `evidence/`: logs de pruebas, `native-ui.json`, `native-real-ui.json`, `pilot65-manual.json`, capturas y `ubuntu/FINAL.json`. La primera suite detectó regresiones del formulario, corregidas antes del despliegue; la revisión HTTP detectó y corrigió el montaje de rutas. Los ensayos nativos iniciales detectaron diferencias de permisos y de nft por stdin; se corrigieron y el ensayo final pasó antes de aplicar cambios.

## Archivos principales

- Backend: `src/app.js`, `src/routes/target-authorizations.js`, `src/target-authorizations/service.js`, `src/inventory/discovery.js`, `src/inventory/onboarding.js`, `src/routes/discovery.js`, `src/diagnostics/service.js`, `src/windows-service/runtime.js` bajo `backend/`.
- Base: `database/migrations/014_dvr_target_onboarding.sql`.
- Cliente: `frontend/js/dvr-targets.js`, `frontend/js/discovery-app.js`, `frontend/js/inventory-app.js`, `frontend/index.html`, `frontend/css/styles.css`.
- Pruebas: `backend/test/target-control*.test.js`, `backend/test/fixtures/target-control.cjs`, `desktop/test/dvr-onboarding.test.js`.
- Empaquetado/procedencia: `backend/scripts/build-linux.cjs`, `backend/scripts/verify-client-provenance.cjs`, `SOURCE-CHANGES.json`.
- Despliegue: `tools/`, `server.py`, `native.py`, `final.py`, `test-native*.cjs` en esta carpeta. Se reutilizan las herramientas ya instaladas de las etapas anteriores.

## Artefactos

Paquete incremental para la instancia existente: `package-r2.zip`, 886 archivos inventariados más `MANIFEST.json`, sin .env, credenciales, certificados, frontend, Tauri ni pruebas. No es un instalador independiente para un servidor vacío.

SHA-256 ZIP: `c69f800c07bd2740fdf2656e741e8fa353e2ae2a5c1b654facd2d9a4347f1884`.

Cliente Windows: `artifacts/LaPlataITMonitor-6530.exe`.

SHA-256 EXE: `b5a7dea7fcea57d447791fe2f81969a7ee3c47c5f628b6b67ed8cf8d576803e7`.

El ZIP y los ejecutables anteriores se conservaron. No se realizó push.

## Uso desde Windows

1. Abrir el ejecutable 6530 y conectarse a `https://10.0.111.140:9443`. La autorización administrativa Windows se restaura por DPAPI; no se copia la clave en cada sesión. Su vencimiento y revocación siguen vigentes.
2. Dispositivos → seleccionar sucursal → Detectar equipo. Se propone la IP, editable para un segundo DVR o una excepción de inventario.
3. Revisar protocolo/puerto: HTTP/80 únicamente bajo la VPN aprobada, o HTTPS con certificado confiable. Pulsar «Autorizar destino» y confirmar; esperar «Autorizado y sincronizado».
4. Si ya está registrado, pulsar «Abrir DVR registrado»: no ingresar otra vez sus credenciales ni confirmar un duplicado.
5. Para un equipo nuevo, ingresar credenciales en la aplicación, pulsar «Detectar equipo», revisar los datos y confirmar el registro. Revisar las casillas de alta periódica y habilitación de sucursal antes de confirmar.
6. Ejecutar «Verificar ahora» o consultar el estado del monitoreo. Una ausencia de grabaciones requiere una búsqueda específica y no implica una falla física.

No es necesario editar listas de IP ni nftables para cada DVR dentro del ámbito aprobado. Las excepciones de red y nuevas CA siguen siendo decisiones del servidor.

## Verificación y reversión

Lecturas en Ubuntu:

```bash
systemctl is-active la-plata-it-monitor-pilot.service
systemctl is-enabled la-plata-it-monitor-pilot.service
systemctl show la-plata-it-monitor-pilot-guard.service -p Result -p ExecMainStatus
sudo -n nft -j -nn list table inet laplata_monitor_pilot
```

Para repetir las pruebas locales aisladas: `node backend/scripts/test-replacement.cjs`. El ensayo nativo es un procedimiento privilegiado con PostgreSQL y red temporales; no debe ejecutarse improvisadamente en otra máquina ni conectarse a la base operativa.

Reversión técnica preparada en `/opt/la-plata-it-monitor-pilot/validation-6530/rollback`. Si se autoriza revertir inmediatamente esta versión:

```bash
sudo python3 /home/lpsupp/production-6530-upload/server.py rollback
```

Detiene solo el monitor y sus temporizadores, restaura release/configuración/herramientas y tabla nft propia, vuelve a aprobar la operación y verifica salud. Conserva la migración aditiva, todos los historiales, dispositivos y respaldos; no elimina datos. Después de nuevas altas o cambios posteriores debe revisarse primero su compatibilidad y la autorización de destinos, pues la versión anterior no administra los permisos nuevos.

## Pendientes y límites

- Incorporación progresiva: únicamente dispositivos exactos autorizados y credenciales configuradas desde la aplicación; no se registraron ni habilitaron de oficio las otras sucursales.
- Autenticación ISAPI del piloto se realizó sobre la VPN confirmada por el responsable. Infraestructura conserva la responsabilidad sobre la continuidad del cifrado y sus rutas.
- HTTPS de DVR con CA propia requiere aprobación de esa CA; no se aceptan certificados inválidos.
- El certificado del backend vence el 02/02/2027; se mantiene el procedimiento previo de renovación antes del 03/01/2027. Solo la computadora de Soporte IT ya autorizada conserva acceso al puerto 9443.
- Esta etapa no valida cada firmware de las 65 sucursales ni demuestra grabación por detectar señal. Los diagnósticos no compatibles conservan sus estados explícitos de No disponible/Sin verificar.
