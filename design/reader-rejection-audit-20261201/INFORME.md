# Diagnóstico del rechazo de la autorización independiente de Dev

01/12/2026, Paraguay. Solo investigación local, revisión de evidencias de aprovisionamiento y pruebas con credenciales ficticias. No se implementó una renovación ni se cambió el cliente, el servidor, sus permisos o sus secretos.

## Causa identificada

**La autorización principal de lectura emitida el 23/11 tenía una vigencia de siete días y venció el 30/11/2026 a las 11:31:30.920 de Paraguay** (`2026-11-30T14:31:30.920Z`). El rechazo registrado el 01/12 es posterior a ese vencimiento.

No se trata de un permiso especial de fecha/hora ausente. Esa autorización habilita todas las consultas protegidas del lector: inventario, diagnósticos almacenados, alertas e historial. Su vencimiento afecta también esas vistas, aunque las consultas públicas y la indicación de conexión HTTPS sigan funcionando.

### Evidencia correlacionada

- [Recibo de Ubuntu](../dev-reader-finalization-20261123/APPLIED.json): fecha de vencimiento de la autorización provisionada y digest de su configuración externa.
- [Recibo Windows](../dev-reader-finalization-20261123/WINDOWS-READER.json): mismo identificador y mismo vencimiento, servidor `https://10.0.111.140:9443`, solo lectura, sin uso de archivos administrativos.
- [Informe del aprovisionamiento](../dev-reader-finalization-20261123/INFORME.md): declara expresamente esa vigencia y el procedimiento protegido necesario para renovación o revocación.
- `promote.cjs`, línea de creación del grant: `expiresAt = new Date(Date.now()+7*86400000).toISOString()`; no existe renovación automática de esta vigencia de siete días.
- Metadatos actuales de `credential.dpapi` del perfil Dev: creado y escrito el 23/11 a las 14:33:43.494 UTC, compatible con su recibo Windows de las 14:33:43.512 UTC. No se leyó, descifró, copió ni reemplazó ese archivo en esta investigación.
- [Diagnóstico real de Tauri Dev](../clock-text-diagnosis-20261201/DEV-DIAGNOSIS.json), 01/12 a las 12:10:21 Paraguay: identidad Dev correcta, credencial local disponible, modo de solo lectura y rechazo **`AUTHORIZATION_REJECTED`** al solicitar datos protegidos. Ese diagnóstico ocurrió 24 h 38 min 50.549 s después del vencimiento documentado.

El vencimiento asignado queda demostrado por los recibos coincidentes y reproduce el rechazo observado. **No se inspeccionó nuevamente la configuración viva de Ubuntu en esta etapa exclusivamente local.** Por tanto, no se certifica que nadie haya revocado, reemplazado o editado además la entrada desde su aprovisionamiento. El error público agrupa deliberadamente esos casos; esa verificación final de metadatos del servidor debe preceder cualquier renovación.

## Cadena de autenticación y punto del fallo

1. La aplicación usa identidad `com.laplata.itmonitor.dev` y origen exacto `http://127.0.0.1:1430`. Sus comandos administrativos están bloqueados.
2. El componente nativo obtiene su propia credencial, protegida mediante DPAPI CurrentUser y ACL de usuario/SYSTEM. La vincula al origen HTTPS aprobado. No utiliza DPAPI administrativo de producción.
3. Con el grant lector, solicita una sesión en `POST /api/reader/sessions`. Este POST emite una autorización de lectura; no modifica inventario ni ejecuta diagnósticos.
4. El servidor valida hash del grant, registro existente, `revoked=false`, revisión y `expiresAt > now`. Al vencer la autorización principal, la emisión/renovación responde **HTTP 401**, categoría `reader_expired`.
5. El nativo Rust convierte HTTP 401 en `AUTHORIZATION_REJECTED`. La interfaz lo presenta como autorización vencida o revocada.
6. Si la emisión es satisfactoria, recién entonces puede consultar `GET /api/incidents/overview` con la sesión corta y recibir `clock_verifications`.

Las sesiones duran como máximo cinco minutos y nunca más que la autorización principal. El cliente las reutiliza hasta cuatro minutos y puede renovar una vez ante HTTP 401. **Renovar una sesión corta no amplía la vigencia del grant**. Una autorización principal vencida no se arregla reiniciando Dev, repitiendo consultas, borrando caché o borrando DPAPI.

`reader_status.available=true` solamente demuestra que la configuración local puede obtenerse e interpretarse en ese perfil; no demuestra aceptación por Ubuntu ni vigencia del registro remoto. El payload local almacena servidor y credencial; el servidor es la autoridad sobre su caducidad y revocación.

## Permisos, transporte y configuración

| Control | Resultado del análisis |
|---|---|
| HTTPS | La evidencia real llegó a un rechazo HTTP de autorización; no es un error de validación TLS. No se desactivó TLS. |
| Identidad/origen Dev | Coinciden con los permitidos por el comando nativo. Un contexto inválido se rechaza localmente, antes de esta respuesta. |
| Vinculación al servidor | Un servidor distinto produce `SERVER_BINDING_MISMATCH`, no el error observado. |
| Rol lector de relojes | `/incidents/overview` está permitido tanto en `readerRoute` del backend como en la lista nativa y `readerPath` del frontend. No falta una capacidad exclusiva de reloj. |
| Escrituras/elevación | Permanecen denegadas para la sesión lectora; su renovación no crea sesiones administrativas. |
| CORS | Un origen prohibido recibe 403. El flujo WinHTTP nativo no depende de una ampliación CORS para resolver el 401 registrado. |
| Archivo Linux inválido/digest/permisos | La ruta de error prevista es 503 (`reader_unavailable`/`reader_disabled`), no el 401 observado. No se afirman permisos actuales comprobados por una auditoría SSH nueva. |
| Limitación de intentos | Devuelve 429 después del límite; no es el error observado. No se hicieron intentos remotos adicionales. |
| Configuración atestada | Archivo externo con ruta canónica, dueño root, permisos restringidos y SHA-256 vinculado al entorno que valida el guardián. Su renovación debe conservar esa cadena de controles. |

Fuentes revisadas: `desktop-preview/src-tauri/src/reader.rs`, `frontend/js/reader-native.js`, `frontend/js/inventory-api.js`, `backend/src/security/reader-access.js` y los scripts/recibos del aprovisionamiento del 23/11.

## Pruebas aisladas

Ejecutado:

```powershell
node --test design/reader-rejection-audit-20261201/reproduce.test.cjs backend/test/reader-access.test.js backend/test/reader-config.test.js desktop/test/dev-reader.test.js desktop/test/dev-reader-ui.test.js desktop/test/dev-readonly.test.js
```

Resultado: **24 casos; 23 aprobados, 0 fallidos, 1 omitido**. La omisión es la validación nativa de dueño/permisos Linux del archivo externo, no ejecutable como tal en este Windows; no se modificó su condición.

Cuatro reproducciones nuevas usan exclusivamente credenciales ficticias y el middleware local:

- Antes de la fecha exacta de vencimiento permite emitir sesión; en el límite responde 401.
- Al vencer el grant rechaza tanto una sesión previamente válida como una nueva emisión, incluso simulando un proceso recién iniciado.
- Antes de vencer permite consultar `/incidents/overview` y conserva el rechazo de diagnóstico manual, escrituras y renovación administrativa.
- El mismo error público se produce ante vencimiento, revocación o credencial desconocida: no es posible distinguirlos solo por el texto mostrado en Windows.

No se usaron secretos reales en las pruebas. No hubo consultas a DVR, SQL productivo ni escrituras de prueba sobre Ubuntu. La evidencia real de Tauri se reutilizó de la etapa anterior; no se presenta como una nueva consulta realizada en esta etapa.

## Solución segura propuesta — no ejecutada

1. En una intervención posterior autorizada, comprobar en Ubuntu únicamente los metadatos del registro lector: identificador esperado, vencimiento, revisión y revocación, más integridad/permisos del archivo y digest atestado. No imprimir grants ni claves de firma.
2. **Si sigue siendo la misma credencial y el único problema es su vencimiento**, renovar su fecha hasta un plazo expresamente aprobado. Puede conservarse el grant protegido ya instalado en Dev: no hace falta copiar, descifrar manualmente ni reemplazar DPAPI. Mantener la posibilidad de revocación y las sesiones de cinco minutos. Una revisión nueva del registro puede invalidar las sesiones anteriores según el procedimiento aprobado.
3. Actualizar el SHA-256 de configuración y las atestaciones mediante el mecanismo protegido existente. Si requiere pausa/reinicio del monitor, coordinarlo expresamente con la ventana del piloto 01/03; no hacerlo durante esta investigación ni al margen del guardián.
4. Si la credencial fue revocada, reemplazada o existe sospecha de exposición, **no rehabilitarla automáticamente**: emitir un nuevo lector independiente y aprovisionarlo por el canal cifrado existente, con protección DPAPI y sustitución controlada de su archivo. El script antiguo se niega a sobrescribir un archivo existente: no debe forzarse ni reutilizarse su modo inicial como supuesto renovador.
5. Validar HTTPS y `read_only=true`, `write_enabled=false`, Inventario, Diagnósticos y Alertas en Tauri real, renovación de sesión y rechazo local/servidor de operaciones administrativas. Reutilizar pruebas aisladas para denegaciones; no enviar escrituras de prueba a producción.
6. Preparar aviso previo al vencimiento y un procedimiento de renovación documentado. No eliminar la caducidad, no hacer grants perpetuos ni elevar permisos como solución rápida. La autorización de operación permanente del backend es un mecanismo distinto y no renueva este lector de siete días.

No hace falta modificar el parser de fecha/hora, el esquema PostgreSQL, los intervalos ni los permisos funcionales de lectura para resolver el vencimiento documentado. Un eventual cambio de código para mostrar anticipadamente la caducidad sería una mejora separada, no una condición para recuperar el acceso.

## Estado final

Solo se añadieron esta investigación, su evidencia resumida y las reproducciones locales. Ningún cambio funcional o de configuración fue aplicado. No se renovó el lector ni se modificaron DPAPI, producción Windows, Ubuntu, PostgreSQL, DVR, piloto, intervalos o incidencias. El lector permanece sujeto a su autorización vigente y al rechazo observado hasta que se autorice y ejecute la corrección protegida.
