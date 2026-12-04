# Transporte seguro para el primer diagnóstico del DVR65

Estado comprobado en 6.5.23: 172.168.165.8, TCP80 disponible y TCP443 rechazado. Ruta ens18 vía 10.0.111.1. No existe evidencia aprobada de canal cifrado de extremo a extremo ni credenciales de lectura provisionadas. El backend permanece en transport=blocked, sin destinos ISAPI autorizados.

## Opción preferida: HTTPS nativo validado

1. El propietario del DVR debe confirmar modelo/firmware real y soporte de HTTPS fiable. El puerto cerrado no permite concluir si esa función está disponible. No se modificó el equipo durante esta etapa.
2. Una intervención posterior autorizada puede preparar HTTPS, CA/certificado con SAN de IP correcto y protocolos seguros compatibles. Verificar cadena y nombre; no aceptar certificados arbitrarios ni desactivar la validación global.
3. Validar desde Ubuntu el único destino 172.168.165.8:443, primero sin credenciales. Provisionar la CA aprobada fuera de PostgreSQL y configurar ca_file conforme al perfil; no ampliar redes ni utilizar DNS para eludir la IP autorizada.
4. Registrar aprobación, referencia y vencimiento en ambas políticas root-owned; revisar la tabla exclusiva, su hash y las sondas negativas. Crear/confirmar el permiso del dispositivo mediante la gestión administrativa existente. No permitir que el frontend apruebe destinos.
5. Solo después, un administrador introduce credenciales de lectura autorizadas por el formulario HTTPS seguro; el servidor las cifra con la AES. Ejecutar una única verificación manual y leer su fecha, conexión, HDD/canales y errores. Mantener sucursal, DVR y programador deshabilitados.

## Alternativa si no hay HTTPS nativo fiable

Preparar con redes un túnel autenticado, por ejemplo WireGuard/IPsec, entre Ubuntu y un extremo controlado próximo al DVR. Definir identidades, claves y renovación, rutas exclusivas y un destino/puerto permitido. El tramo desde el extremo del túnel hasta el DVR también necesita protección o una aprobación explícita del riesgo y controles de aislamiento.

El modo protected_http existente exige una interfaz cifrada fijada wg/tun/vti/ipsec, channelApprovalReference y channelEvidenceSha256. No se puede declarar ens18 como interfaz cifrada para pasar la validación. La existencia de una VPN en el perímetro no acredita automáticamente que todo el recorrido y último tramo estén protegidos.

No se instaló un túnel, relay o agente ni se cambiaron rutas/firewall general. Su implementación requiere un plan de redes autorizado y evidencia; no basta con Digest: HTTP Digest no cifra las credenciales intercambiadas ni el contenido de la sesión como lo hace TLS.

## Evidencias necesarias antes de desbloquear

- Propietario, modelo/firmware y usuario de lectura autorizado.
- Prueba del canal cifrado/autenticado, extremos y último tramo; CA/SAN correctos cuando se use TLS.
- Aprobación administrativa vigente y evidencia conservada; alcance exacto DVR65/puerto.
- Reglas nftables por UID probadas: destino aprobado permitido y destinos ajenos/IPv6/DNS no autorizados rechazados.
- Credenciales cifradas en servidor, autorización del dispositivo y custodia entregada.
- Prueba manual única sin descargar video y sin habilitar monitoreo. Conservar resultados fechados e historial.

Si alguna condición falta, mantener blocked y usar simulaciones. No inferir salud, señal o grabación a partir de conectividad TCP.
