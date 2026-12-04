const fs=require('fs'),path=require('path'),crypto=require('crypto'),zlib=require('zlib');
const dir=__dirname,hash=b=>crypto.createHash('sha256').update(b).digest('hex');
let old=fs.readFileSync(path.join(dir,'INFORME.md'),'utf8');
old=old.slice(old.indexOf('## Los cinco fallos'),old.indexOf('## Pruebas actuales'));
const applied=JSON.parse(fs.readFileSync(path.join(dir,'UBUNTU-APPLIED.json')));
const body=`# CORS Tauri Dev — finalización y despliegue verificado

20/11/2026. **Resuelto y aplicado en Ubuntu. Tauri Dev conecta mediante HTTPS y consulta las 65 sucursales sin autorización administrativa.**

## Causa confirmada

El backend autorizaba solamente los orígenes instalados \`http://tauri.localhost\` y \`https://tauri.localhost\`. El origen exacto Dev \`http://127.0.0.1:1430\` recibía 403. La auditoría se obtuvo directamente por SSH, con huella conocida y autenticación interactiva; no se guardaron contraseñas. Evidencia: [UBUNTU-AUDIT.json](UBUNTU-AUDIT.json).

${old}
## Cambios aplicados en Ubuntu

Se reutilizaron los componentes verificados del actualizador 6.5.42-r5 y las herramientas instaladas del perfil 6.5.18. No se reemplazaron el manager, guardián, unidades, reglas nftables ni políticas. La autorización persistente se renovó mediante \`authorization.cjs grant\`, con referencia \`EXACT_DEV_CORS_20261120\`, después de detener controladamente el servicio y su guardián.

Solo se cambió \`backend/src/middleware/branches-cors.js\` y se añadió un origen a \`CORS_ALLOWED_ORIGINS\` en la configuración externa protegida, preservando todos sus otros valores. Las operaciones Dev se restringen a GET y preflight de GET antes de alcanzar las rutas. CORS no sustituye la autorización de cada endpoint. No se copiaron otros cambios pendientes del repositorio, incluido el lector experimental.

Nueva release: **${applied.applied.deployment.id}**, etapa **${applied.applied.deployment.stage}**, revisión ${applied.applied.deployment.revision}. La anterior **20261120T130400Z-0e56934a** y sus manifiestos permanecen disponibles. El esquema y el tooling conservan sus hashes. **Cero migraciones.**

Antes de la pausa se generó un respaldo cifrado nuevo y se verificó su SHA-256 contra sus metadatos. La configuración previa permanece solamente en Ubuntu, en \`/var/lib/la-plata-it-monitor-pilot/dev-cors-validation-20261120/backend.env.before\`, root:root 0600; no se transfirió a Windows. La comprobación del actualizador confirmó configuraciones de monitoreo, permisos de protección y reglas ajenas sin cambios. Evidencia segura: [UBUNTU-APPLIED.json](UBUNTU-APPLIED.json).

## Validaciones

| Conjunto | Resultado |
|---|---|
| Backend completo | 481 aprobadas; 0 fallidas; 38 integraciones opcionales omitidas. |
| Cliente completo | 200 aprobadas; 0 fallidas; 4 integraciones opcionales omitidas. |
| Procedencia focalizada | 7 aprobadas, incluidas alteraciones deliberadas. |
| Ubuntu nativo, Node 24 / PostgreSQL 16 | **40 aprobadas; 0 fallidas; 0 omitidas.** |
| Promoción: alcance, configuración, recibo y rollback simulado | 3 aprobadas. |
| Regresión focalizada CORS/Dev | 5 aprobadas. |
| Tauri Dev real | Perfil independiente, cuatro comandos administrativos rechazados, escrituras bloqueadas y GET sin Authorization. |
| HTTPS real Windows → Ubuntu | GET de health, branches, devices, inventory/access y dashboard: 200, sin excepciones TLS. |
| Desconexión simulada dentro del cliente | Conserva 65 filas, indica datos desactualizados y recupera conexión sin borrar el directorio. |

Las cuatro pruebas opcionales del cliente son las integraciones Edge/PostgreSQL de cámaras, inventario en release, inventario en desarrollo y reemplazo integral. Se revisaron y no se contabilizan como aprobadas; este cambio no modifica esas funciones. Las 40 pruebas nativas adicionales incluyeron PostgreSQL aislado, diagnósticos/ISAPI simulados, incidencias, caché y el nuevo CORS. El ensayo tuvo red privada, CPU 25%, RAM 384 MiB, procesos 96 e I/O limitado; los directorios operativos y sockets PostgreSQL se ocultaron. El clúster temporal fue detenido y eliminado. No se consultaron DVR durante las pruebas.

El ensayo de CORS comprobó que un token administrativo ficticio válido no permite escribir desde Dev, que las rutas de producción conservan su autorización y que otros orígenes se rechazan. No se enviaron escrituras reales a producción para comprobarlo.

## Orígenes comprobados desde Windows

| Origen | Solicitud | HTTP |
|---|---|---|
| http://tauri.localhost | GET | 200 |
| https://tauri.localhost | GET | 200 |
| http://127.0.0.1:1430 | GET | 200 |
| http://127.0.0.1:1431 | GET | 403 |
| http://localhost:1430 | GET | 403 |
| https://unauthorized.example | GET | 403 |
| http://127.0.0.1:1430 | OPTIONS para GET | 204 |
| http://127.0.0.1:1430 | OPTIONS para POST | 403 |

Se usó la validación HTTPS normal de Windows/Tauri: no se desactivó la verificación del certificado ni se instaló otra CA. Evidencia: [UBUNTU-ORIGINS-AFTER.json](UBUNTU-ORIGINS-AFTER.json), [NATIVE-DEV.json](NATIVE-DEV.json), [captura Tauri](captures/dev-real-backend.png).

## Aislamiento y estado final

Dev usa \`com.laplata.itmonitor.dev\`; producción conserva \`com.laplata.itmonitor\`. Los comandos admin_restore/enroll/revoke/status devuelven \`DEVELOPMENT_READ_ONLY\` antes de acceder a archivos administrativos o DPAPI. La carpeta administrativa Dev no existe. La URL pública se conserva en el almacenamiento de Dev, sin copiar datos del perfil productivo. El frontend no envía tokens en GET y rechaza escrituras antes de realizar solicitudes. No se ampliaron permisos administrativos.

El acceso directo y ejecutable productivos permanecen intactos; SHA-256 del ejecutable: \`bac751af380e9e7dbe7f9f38976c51f6c0eb4ab16633a7857dc899a5f1fffd03\`. Se verificó que los orígenes productivos siguen admitidos; no se recompiló ni reemplazó ese cliente.

El servicio Ubuntu está **active/running y enabled**; guard.timer y backup.timer **active/waiting y enabled**; guardián **ok=true**, programador **active** y HTTPS verificado. Se conservaron los intervalos existentes. La ventana de prueba se cerró y el puerto 1430 quedó libre. Evidencia: [UBUNTU-FINAL.json](UBUNTU-FINAL.json), [FINAL-LOCAL-STATE.json](FINAL-LOCAL-STATE.json).

## Uso y comprobación

Desde PowerShell en \`C:\\Proyectos\\la-plata-it-monitor\`:

\`\`\`powershell
npm run desktop:dev
\`\`\`

Servidor configurado en el perfil Dev: \`https://10.0.111.140:9443\`. Se abre en modo de lectura; no requiere recuperar ni copiar una clave administrativa. Para repetir la comprobación HTTPS de orígenes:

\`\`\`powershell
powershell.exe -NoProfile -File design/dev-cors-finalization-20261120/Verify-Origins.ps1
\`\`\`

## Reversión preparada

El ciclo de despliegue incorpora rollback automático si falla la recuperación o verificación; el ensayo local probó ese camino con un fallo HTTPS simulado. No fue necesario revertir el servidor y no se afirma haber realizado una reversión real durante este cambio.

Existe además \`rollback-dev-cors.cjs\`, con comprobaciones de release actual exacta, manifiestos, configuración anterior, bloqueo de despliegue, seguridad y esquema. Está preparado root:root 0600 en el directorio protegido del ensayo. Solo para una reversión administrativa posterior autorizada:

\`\`\`bash
sudo node /var/lib/la-plata-it-monitor-pilot/dev-cors-validation-20261120/rollback-dev-cors.cjs ROLLBACK_EXACT_DEV_CORS_20261120
\`\`\`

Restaura configuración y código anterior mediante las primitivas existentes, vuelve a atestar e iniciar el servicio y comprueba HTTPS/programador/configuración. Rechaza una base distinta si hubo otra actualización. No elimina releases, respaldos ni datos. Si la recuperación falla, deja detenido exclusivamente el monitor.

No se modificaron DVR, intervalos, incidencias, diagnósticos, bases, credenciales ni el cliente productivo. No se realizó push.
`;
fs.writeFileSync(path.join(dir,'INFORME.md'),body);
const pack={source:fs.readFileSync(path.join(dir,'promote-dev-cors.cjs'),'utf8'),original:fs.readFileSync(path.join(dir,'../../deployment/linux/channel-list-pilot/promote.cjs'),'utf8'),patch:JSON.parse(fs.readFileSync(path.join(dir,'../dev-cors-20261120/PATCH.json')))};
fs.writeFileSync(path.join(dir,'PROMOTION.json.gz'),zlib.gzipSync(JSON.stringify(pack)));
const files=['INFORME.md','backend-full.log','client-full.log','integrity-focused.log','INTEGRITY-CAUSE.json','UBUNTU-AUDIT.json','UBUNTU-APPLIED.json','UBUNTU-FINAL.json','UBUNTU-ORIGINS-AFTER.json','NATIVE-DEV.json','FINAL-LOCAL-STATE.json','promote-dev-cors.cjs','rollback-dev-cors.cjs','promotion.test.cjs','native-tests.py','NATIVE-PAYLOAD.json.gz','PROMOTION.json.gz','Verify-Origins.ps1','native-dev.cjs','captures/dev-real-backend.png'];
fs.writeFileSync(path.join(dir,'SHA256.json'),JSON.stringify(Object.fromEntries(files.map(f=>[f,hash(fs.readFileSync(path.join(dir,f)))])),null,2)+'\n');
console.log('Final report and artifact checksums updated.');
