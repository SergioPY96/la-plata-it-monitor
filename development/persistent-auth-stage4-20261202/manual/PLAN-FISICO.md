# Validación física pendiente: reinicio Windows y segunda PC

El 02/12/2026 se confirmó que no hay equipos disponibles. No reiniciar la PC de trabajo ni utilizar el backend productivo para suplirlos. Estos casos no están aprobados por simulación, cambio de proceso ni dos perfiles en la misma máquina.

## Requisitos compartidos

- Equipo Windows de laboratorio, con WebView2 y usuario local/dominio propio; segunda PC identificada y autorizada para el laboratorio.
- Backend aislado persistente con PostgreSQL de pruebas, cuenta y recuperación exclusivamente ficticias, HTTPS válido, admisión explícita y ninguna salida a DVR.
- Candidato y host nativo verificados por hash, perfiles separados de producción y ninguna copia de DPAPI. La distribución protegida definitiva continúa pendiente.
- El ejecutable de la etapa 3 admite únicamente HTTPS loopback. Para dos PCs hace falta un transporte aprobado hacia el laboratorio: por ejemplo, túneles SSH independientes al mismo backend, con igual puerto local estable, CA pública verificada y autorización de cada cliente. No abrir puertos generales ni alterar el servidor operativo para habilitarlo.
- Preparar un modo de ensayo duradero que conserve la base, el perfil ficticio y la clave de envoltura de laboratorio entre arranques. El orquestador automático actual detiene su base y limpia sus perfiles al finalizar: **no sirve, sin esa preparación adicional, como ensayo de reinicio físico**.
- No exportar contraseñas, tokens, archivos DPAPI ni claves privadas en la evidencia. La CA pública y artefactos sin secretos pueden trasladarse tras verificar sus hashes.

## Caso W1: Windows reiniciado

1. Comprobar que el nuevo cliente muestra Panel, Alertas, Inventario e historial como lector sin contraseña administrativa; verificar rechazo de escrituras y diagnóstico manual en servidor.
2. Ingresar con la cuenta ficticia. Verificar edición de un registro sintético y persistencia nativa protegida; comprobar que no hay tokens renovables ni contraseña en almacenamiento del renderer.
3. Registrar un identificador de caso nuevo y ejecutar `Checkpoint-Boot.ps1 -Mode Before -CaseId <GUID> -EvidenceDirectory <carpeta de evidencia>`.
4. Cerrar Tauri. Si el backend virtual corre en esa misma PC, apagar ordenadamente solo la VM de laboratorio y preservar su disco/base. Reiniciar Windows manualmente durante la ventana del equipo de pruebas, sin actuar sobre producción.
5. Ejecutar el mismo checkpoint con `-Mode After`. Debe observar otro inicio del sistema. Un checkpoint sin cambio de inicio devuelve código 2 y no aprueba el ensayo.
6. Restablecer exclusivamente el transporte y backend de laboratorio con la misma identidad/CA/clave de envoltura y estado persistido. Abrir el cliente: recuperar sesión sin contraseña, renovar acceso corto y verificar lectura y escritura sintética autorizada.
7. Repetir el arranque sin red: conservar información anterior marcada como desactualizada, impedir escrituras y no borrar el material renovable por una falla transitoria. Al recuperar HTTPS, validar autorización con el servidor.
8. Cerrar sesión: comprobar revocación y ausencia de auto login después de otro arranque. El checkpoint únicamente acredita el cambio de arranque, no la autenticación; registrar por separado las pruebas del cliente y del servidor.

## Caso W2: segunda computadora

1. Verificar máquina y perfil Windows distintos. Instalar únicamente el cliente de laboratorio y la CA pública revisada. No transferir carpetas de perfil, `admin-key.dpapi`, concesiones ni sesiones de la primera PC.
2. Autorizar el transporte lector mediante la política del servidor de laboratorio; comprobar acceso sin inicio de sesión administrativo y rechazo de escrituras.
3. Ingresar con la misma cuenta ficticia y contraseña mediante la interfaz. El servidor debe emitir una concesión y un `client_id` nuevos; Windows genera su propio DPAPI local.
4. Cerrar/reabrir en PC2. Verificar auto login, HTTPS y permisos. Revocar la concesión de PC1 en el laboratorio: PC1 pierde administración; PC2 sigue funcionando si su concesión no fue revocada.
5. Recuperar contraseña con un código ficticio de un solo uso: invalidar las concesiones nuevas previas de ambas PCs, rechazar el código consumido y permitir nuevo login. Verificar que el mecanismo legacy, independiente durante la transición, se revoca separadamente cuando corresponda.
6. Cambiar de usuario Windows en la PC2 sin copiar DPAPI: no recuperar la concesión del usuario anterior. No probar este caso extrayendo ni trasladando credenciales reales.

## Registro de resultados

Para cada caso registrar versión/hash, identidad anónima del equipo, perfil nuevo, fecha/hora Paraguay, respuesta de HTTPS, estado lector, login, cambio de arranque real, auto login, renovación, revocación, recuperación y rechazo de escrituras sin permisos. Registrar incidencias y limpieza sin secretos. No declarar listo para despliegue hasta contar con ambas evidencias y la validación protegida Linux correspondiente.
