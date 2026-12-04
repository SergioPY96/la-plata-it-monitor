# Piloto DVR65 por VPN — operación desde Windows

Cliente: C:\Proyectos\la-plata-it-monitor\artifacts\LaPlataITMonitor-6529-vpn.exe.
Backend: https://10.0.111.140:9443. El cliente exige certificados válidos y recupera su autorización administrativa DPAPI; no necesita copiar la clave administrativa ni iniciar una sesión de usuario de la aplicación.

1. Abrir Dispositivos, filtrar sucursal 65 y seleccionar el DVR 172.168.165.8, ID 1.
2. Abrir Configurar credenciales del DVR. Escribir allí usuario y contraseña del DVR, sin enviarlos por chat. Guardar credenciales en el servidor. Los campos se limpian; PostgreSQL conserva AES-GCM con clave externa. El mensaje de guardado no significa que ya se comprobó la autenticación.
3. Pulsar Estado técnico guardado: debe reconocer VPN aprobada y las credenciales configuradas. Esta acción no consulta el DVR.
4. Ejecutar una primera Verificar ahora y revisar identidad, HDD, canales y fecha. Una respuesta incompatible queda sin verificar y no representa una falla física. La señal no prueba grabación.
5. Ejecutar Verificar grabaciones para 15 minutos; después ampliar a 24 horas/7 días solo si es necesario. La ausencia de segmentos por movimiento no es falla. Revisar las fechas, el reloj y las búsquedas parciales.
6. Solo tras comprobar autenticación y resultados compatibles, cambiar el método de monitoreo del DVR a ISAPI, intervalo 15 minutos, conservando los demás equipos. El planificador registra resultados independientemente de Windows y confirma fallas/recuperaciones antes de generar incidencias.

El permiso VPN es exclusivamente del servidor y está limitado al ID/IP/puerto aprobados. La VPN externa está confirmada por el responsable; Ubuntu verifica integridad y ruta esperada, pero no observa el cifrado interno de gateways externos. Infraestructura debe mantener la protección y evitar una ruta alternativa sin cifrar; un cambio de ruta observable o revocación local bloquea nuevas consultas. Digest está permitido; Basic sobre HTTP continúa rechazado.

No activar búsquedas automáticas de grabaciones o eventos persistentes con este cambio. Su presupuesto, lease y criterio de fallas necesitan una implementación independiente. La recopilación de eventos y uptime no está habilitada por este permiso. No se habilitan otras sucursales automáticamente.

Para revocar: un administrador del servidor retira el permiso ISAPI de la política y entorno privados, conserva la trazabilidad, renueva la aprobación de integridad y reinicia únicamente el monitor. No borrar historiales, cambiar solo una de las políticas pareadas ni saltar el guardián. Si aparece una falla crítica, detener el piloto antes de corregir.