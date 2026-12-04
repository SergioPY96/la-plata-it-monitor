# Etapa 6.5.15 — conectividad Ubuntu a sucursal 65

**Resultado: el servidor Ubuntu ya alcanza el servicio HTTP de 172.168.165.8.** El bloqueo anterior por timeout dejó de observarse en el puerto 80. Esto no valida todavía identidad/modelo, autenticación ISAPI, disco, cámaras o grabaciones.

Prueba directa por SSH como lpsupp, con la huella previamente aprobada. Origen10.0.111.140, destino único172.168.165.8. Fecha3noviembre2026,16:43:16 America/Asuncion (19:43:16UTC). No se usó root ni sudo.

## Resultados

| Comprobación | Resultado | Interpretación |
|---|---|---|
| ip route get | ens18, origen10.0.111.140, gateway10.0.111.1 | Mismo next-hop observado anteriormente; no se modificó la ruta |
| tracepath -n | Destino alcanzado,4saltos, último6,022ms; PMTU1400 | Camino funcional para esa prueba; no es una prueba de caudal |
| ICMP echo | Sin respuesta;1transmitido/0recibidos,100%pérdida,exit1 | Se configuró máximo4paquetes y deadline6s; no se afirma haber enviado4. No permite etiquetar el DVR como caído |
| TCP80 | Conexión establecida,7,00ms,1intento | HTTP accesible desde Ubuntu |
| TCP443 | Conexión rechazada ECONNREFUSED,5,91ms,1intento | No hubo conexión HTTPS en443; rechazo puede proceder del equipo o un intermediario. No prueba incompatibilidad HTTPS de todos los puertos |
| HTTP GET / |200,text/html,481bytes leídos,13ms | Respuesta sin autenticación. Cuerpo no almacenado ni ejecutado; sin seguir redirecciones |

Camino observado por tracepath:10.0.111.1 →10.10.100.5 →172.168.99.1 →172.168.165.8. La detección de PMTU1400 es observación, no una orden para modificar MTU/VPN. No se interrogó individualmente a esos intermediarios ni se exploraron otras sucursales.

La falta de echo ICMP no invalida TCP/HTTP satisfactorios. No se inventa una latencia de ping ni se declara una falla física. Los tiempos son muestras puntuales; no garantizan disponibilidad sostenida, carga o tiempo de diagnóstico ISAPI.

## Comparación con 6.5.14

Antes: TCP80/443 agotaban2s; no había respuesta ICMP. Ahora: TCP80abre yHTTP200; TCP443rechaza en lugar de agotar timeout; ICMP sigue sin respuesta. Se demuestra mejora de conectividad al servicio HTTP después del cambio informado por redes, pero no se auditó qué regla o componente produjo el cambio.

## Alcance y restricciones preservadas

El mensaje recibido quedó truncado tras «Realizar una solicitud HTTP GET sin autenticaci…». Se interpretó conservadoramente como GETsincredenciales a la raíz /, condicionado a TCP80exitoso. No se ejecutaron rutas ISAPI, autenticaciónBasic/Digest, descargas de video, cambios de configuración o reintentos.

Tracepath tuvo máximo8saltos y timeout6s; ping máximo4condeadline6s; cada TCP1intento/plazo2s; GET1solicitud/plazo3s y límite64KiB. No se siguieron redirects ni scripts de la página. Ninguna credencial DVR fue enviada. La contraseña SSH se utilizó únicamente en el prompt interactivo, nunca en scripts/archivos/parámetros del proyecto.

No se instaló ni inició backend, no se activó monitoreo, no se cambiaron firewall/rutas/VPN/MTU, Nginx, PostgreSQL, servicios, permisos, paquetes, configuraciónDVR o migraciones. No se consultaron otros dispositivos ni se alteró el monitor22. No hubo push.

## Qué sigue pendiente

- El acceso HTTP200no confirma fabricante/modelo/firmware ni permisos ISAPI. No sustituye la FaseB expresamente autorizada y limitada.
- No transmitir credenciales por HTTP hasta aprobar el canal cifrado de administración y su tramo final. El SSH aUbuntu no cifra automáticamente Ubuntu→DVR. No desactivar certificados TLS para resolver443.
- Validación del futuro UID/allowlist/nft y sandbox: esta prueba fue como lpsupp, no desde el servicio, que sigue sin instalar/activar.
- Continúan los controles de instalación6512/6513 y el dimensionamiento/sondeo multiprotocolo de6514. No convertir este éxito en autorización para consultar65sucursales.

## Archivos y verificaciones

Creados connectivity.cjs y evidence-2026-11-03.json junto con este informe; se añade enlace al READMEraíz. node --check correcto y ejecución nativa de las pruebas de conectividad realizada; no se agregan tests que repitan esa lógica ni se reejecuta la suite de aplicación por un cambio exclusivamente diagnóstico/documental. No hay modificaciones de backend/frontend o migraciones.

El JSON conserva mediciones y salida de tracepath sin cuerpoHTTP ni credenciales. Solo se retiraron artefactos ANSI/saltos de ajuste de línea de la terminal al guardar el JSON. El paquete aprobado6512 permanece inmutable.