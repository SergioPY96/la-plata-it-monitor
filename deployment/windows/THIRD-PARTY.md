# Dependencia externa propuesta para el servicio Windows

WinSW 2.12.0 (Windows Service Wrapper), proyecto oficial **winsw/winsw**, licencia MIT.

- Publicación fijada: https://github.com/winsw/winsw/releases/tag/v2.12.0
- Procedencia y licencia: https://github.com/winsw/winsw/blob/v2.12.0/LICENSE.txt
- Configuración: https://github.com/winsw/winsw/blob/v2.12.0/doc/xmlConfigFile.md
- Registros: https://github.com/winsw/winsw/blob/v2.12.0/doc/loggingAndErrorReporting.md
- Instalación: https://github.com/winsw/winsw/blob/v2.12.0/doc/installation.md
- Cuenta limitada: https://learn.microsoft.com/windows/win32/services/localservice-account
- SID de servicio: https://learn.microsoft.com/windows/win32/api/winsvc/ns-winsvc-service_sid_info

Se necesita un wrapper porque node.exe no implementa por sí solo el protocolo del Service Control Manager. Se propone WinSW para administrar el ciclo de vida sin añadir dependencias npm ni credenciales Windows al proyecto. Se usará LocalService y un SID por servicio, permisos de lectura/ejecución para código y lectura para secretos; escritura solo en logs. PostgreSQL conserva su autenticación de aplicación independiente y TLS verificable.

**Esta entrega no contiene, descarga, ejecuta ni instala WinSW.** Antes del despliegue, obtener WinSW-x64.exe exclusivamente de la publicación oficial fijada, revisar el artefacto con el procedimiento de software de La Plata, conservar licencia MIT, registrar su SHA-256 en un manifiesto aprobado y suministrar ese hash al script. Calcular un hash del mismo archivo sin comparar con una referencia aprobada no prueba procedencia. No se afirma que el upstream publique una firma o checksum para este artefacto. Revisar su soporte/vulnerabilidades antes del despliegue; no se seleccionan versiones preliminares ni se actualiza automáticamente.

Los scripts verifican el hash aprobado y la identidad del servicio antes de realizar operaciones. La validación automatizada no ejecuta el wrapper ni crea entradas SCM. Queda pendiente validar SCM/LocalService/CTRL+C y recuperación en una VM Windows de preproducción autorizada.