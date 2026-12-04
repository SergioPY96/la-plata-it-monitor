# Renovacion HTTPS por IP y reversion

La CA publica instalada es exclusiva del usuario Windows actual. SHA-256 DER: `bd27f86b218605a23a48d9a78f7c0af537b63ff32570989d0ed5f1c38a550ebd`; thumbprint del almacen: `D3485FB1F505E638BD722EDE9943B5D447924F5B`. La clave de CA permanece exclusivamente en Ubuntu, root0600. Nunca distribuir PFX/P12 ni claves privadas.

El certificado de servidor tiene SAN de tipo IP para `10.0.111.140` y `127.0.0.1`, sin nombres DNS. Vigencia: 04/11/2026 19:39:26 UTC a 02/02/2027 19:39:26 UTC. Planificar renovacion antes del **03/01/2027** (30 dias). La CA vence 04/11/2027; su rotacion exige distribucion previa y autorizada de la nueva CA publica. No se desactiva el control de caducidad.

## Comprobaciones periodicas (Ubuntu)

```bash
sudo openssl x509 -in /etc/la-plata-it-monitor-pilot/private/server-cert.pem -noout -dates -ext subjectAltName
sudo openssl x509 -in /etc/la-plata-it-monitor-pilot/private/server-cert.pem -noout -checkend 2592000
sudo /usr/bin/node /opt/la-plata-it-monitor-pilot/tools/production-6518/health.cjs
sudo /usr/bin/node /opt/la-plata-it-monitor-pilot/tools/production-6518/authorization.cjs status
systemctl is-active la-plata-it-monitor-pilot.service la-plata-it-monitor-pilot-guard.timer la-plata-it-monitor-pilot-backup.timer
```

`-checkend 2592000` devuelve codigo distinto de cero si debe renovarse dentro de 30 dias. Ese umbral es un procedimiento de mantenimiento; esta etapa no instala otro temporizador de renovacion ni afirma renovacion automatica de certificados.

## Renovar sin cambiar la CA (ventana autorizada)

Operador root: crear un directorio NUEVO root0700 bajo `/opt/la-plata-it-monitor-pilot/` y guardar ahi el material anterior y nuevo. Mantener permisos de claves0600 durante la preparacion. Generar RSA3072, CSR CN=10.0.111.140 y extensiones criticas CA:FALSE, digitalSignature/keyEncipherment, EKU serverAuth y SAN IP:10.0.111.140,IP:127.0.0.1. Firmar por 90 dias con `/etc/la-plata-it-monitor-pilot/admin/pilot-ca.key` y su certificado publico `private/backend-ca.pem`, usando un serial nuevo; nunca imprimir claves.

Verificar el candidato antes del reemplazo (rutas del directorio nuevo en CERT y KEY):

```bash
openssl verify -purpose sslserver -verify_ip 10.0.111.140 -CAfile /etc/la-plata-it-monitor-pilot/private/backend-ca.pem "$CERT"
openssl x509 -in "$CERT" -noout -checkend 2592000
openssl x509 -in "$CERT" -noout -ext subjectAltName
openssl x509 -in "$CERT" -pubkey -noout > cert-public.pem
openssl pkey -in "$KEY" -pubout > key-public.pem
cmp cert-public.pem key-public.pem
```

No seguir si falla identidad, cadena, vigencia o coincidencia de claves. Respaldar certificados/clave actuales en el directorio root0700. Detener exclusivamente backend, guard.timer y backup.timer/service; conservar PostgreSQL, Nginx, SSH y nftables:

```bash
systemctl stop la-plata-it-monitor-pilot.service la-plata-it-monitor-pilot-guard.timer la-plata-it-monitor-pilot-backup.timer la-plata-it-monitor-pilot-backup.service
install -o root -g laplata-monitor -m 0640 "$CERT" /etc/la-plata-it-monitor-pilot/private/server-cert.pem
install -o root -g laplata-monitor -m 0640 "$KEY" /etc/la-plata-it-monitor-pilot/private/server-key.pem
/usr/bin/node /opt/la-plata-it-monitor-pilot/tools/production-6518/authorization.cjs grant --confirm=AUTHORIZE_PERSISTENT_BACKEND --reference=RENOVACION_TLS_IP_APROBADA
systemctl start la-plata-it-monitor-pilot.service la-plata-it-monitor-pilot-backup.timer
/usr/bin/node /opt/la-plata-it-monitor-pilot/tools/production-6518/health.cjs
```

Los cambios de certificado son criticos y necesitan nueva revision de autorizacion persistente; no editar el digest a mano. La guardia verifica el certificado nuevo y sus permisos al arrancar. En Windows ejecutar `Invoke-RestMethod https://10.0.111.140:9443/api/health` y abrir Tauri. No hace falta reinstalar la CA si sigue siendo la misma y permanece valida.

Si falla el candidato, dejar el piloto detenido o restaurar la pareja anterior valida, volver a aprobar esa configuracion y comprobar salud antes de arrancar. No restaurar certificados vencidos ni quitar validaciones para mantener disponibilidad.

## Reversion completa de 6.5.25

Los originales, incluidos certificado y clave anterior, estan protegidos en `validation-6525/rollback/`; `ROLLBACK.json` tiene las rutas, modos, propietarios y SHA previos. No contiene copias de bases. La reversion prevista es solo del monitor:

1. Revisar el inventario y el ejecutor `server.py` aprobado, SHA-256 `b1877c266e5da44b532e6bcffcae0a40022b890000fa7db81ee9e7356957d12c`, conservado en `/home/lpsupp/production-6525-upload/`. Antes de privilegiarlo, comparar sus bytes con el expediente y usar una copia root-owned. No ejecutar archivos de home sin verificar SHA/propietario.
2. El modo `rollback --confirm=RESTORE_6524_ONLY_MONITOR` detiene solo backend/guard.timer/backup.timer/service, restaura archivos inventariados, elimina solo la herramienta nueva registrada como inexistente y sustituye atomicamente **solo** `inet laplata_monitor_pilot` por su tabla anterior. No hace flush global, daemon-reload de servicios ajenos, SQL ni cambios de rutas.
3. Revalida red y arranca el perfil anterior solo si sigue siendo valido; conserva inicio habilitado y timer diario. La URL vuelve a ser loopback127.0.0.1:9443 y exige el acceso anterior por tunel. No afirmar que sigue disponible por la IP corporativa despues de revertir.
4. La URL previa del cliente era vacia, registrada en `evidence/previous-client-url.json`. Restaurarla con **Borrar direccion** si se revierte todo. No usar localStorage para conceder permisos.
5. Si se retira la confianza, comprobar primero `windows-trust.json`: AlreadyPresent=false. Retirar exclusivamente `Cert:\CurrentUser\Root\D3485FB1F505E638BD722EDE9943B5D447924F5B`, despues de confirmar que ninguna otra aplicacion autorizada depende de ella. Windows puede pedir confirmacion. No quitar otras CA ni automatizar la aceptacion del dialogo.

La reversion se reviso y dejo preparada; no se ejecuto sobre la instancia sana. Conservar todos los respaldos, historial y certificados anteriores. No aplicar scripts genericos de actualizacion de perfiles anteriores sin revisar su compatibilidad con el nuevo bind por IP.

## Instalacion de confianza en otros equipos

Solo despues de autorizar su IP exacta en el servidor y verificar el transporte. Distribuir unicamente `public/monitor-ca.cer` y su SHA por canal aprobado; `Trust-MonitorCA.ps1` valida huella y CA y usa CurrentUser Root. El archivo debe firmarse si lo exige la politica corporativa. No eludir ExecutionPolicy ni instalar en LocalMachine automaticamente. La confirmacion de confianza es del sistema operativo y no es un inicio de sesion de La Plata IT Monitor.

Fuentes oficiales: [Import-Certificate](https://learn.microsoft.com/en-us/powershell/module/pki/import-certificate?view=windowsserver2025-ps), [WebView2 y confianza de CA](https://learn.microsoft.com/en-us/deployedge/webview2-security-tools), [WebView de Tauri](https://v2.tauri.app/reference/webview-versions/).
