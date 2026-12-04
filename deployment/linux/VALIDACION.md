# Validación de Etapa 6.5.5

Resultado: 447 pruebas únicas aprobadas: 313 backend y 134 escritorio, sin fallos, cancelaciones ni omisiones. Después de los ajustes de aislamiento de logs y permisos del backup se repitieron también las ocho pruebas específicas de preparación Linux, todas aprobadas.

Entorno de ejecución real: Windows, Node 22.17.1, clúster PostgreSQL 18 temporal en loopback, OpenSSL de Git para Windows y Edge. La suite crea su propio clúster, contraseña/base aleatorias y copia local sin .env. El clúster quedó detenido. No se usó PostgreSQL operativo, el servidor candidato ni DVR reales.

## Evidencia funcional

- Release limpio offline y manifiesto; código de negocio y migraciones idénticos al origen; rechazo de archivos extra, manipulación, traversal y salida existente.
- Plan sin cambios, bloqueos de escritura fuera de Linux/root y confirmación; roles de backup/restore y rechazo de destinos operativos o TLS remoto débil.
- HTTPS con CA/SAN y token, rechazo de CA/SAN/token incorrectos; 60 consultas de salud a concurrencia cuatro, sin consultas a DVR. Esto es una prueba acotada, no una certificación de capacidad.
- Aplicación real de política SQL a roles/esquema únicos dentro del clúster temporal: runtime sin DDL/DELETE/ledger de migraciones; backup solo lectura.
- DVR ficticio de 16 canales con transporte ISAPI en memoria; incidencia tras dos fallas confirmadas y resolución tras dos éxitos. Ninguna búsqueda de grabaciones automática.
- pg_dump custom → CMS AES-256 → descifrado → pg_restore en otra base nueva del mismo clúster aislado. Cotejo de conteos de checks, incidencias/eventos, notificaciones, canales y migraciones.
- Credenciales restauradas idénticas como ciphertext; descifrado con AES ficticia correspondiente y rechazo de AES distinta. Se utiliza el destino normalizado real del adaptador, preservando su autenticación GCM/AAD.
- Suite existente con Express/PostgreSQL/dispositivos simulados y navegador Edge, incluyendo reemplazos, historial, monitoreo persistente y notificaciones.

## Límites y gates pendientes

No se ejecutó instalación en Ubuntu ni comandos contra 10.0.111.140. Falta validar en laboratorio Ubuntu 24.04: Node24/PG16, unidad systemd real, ACL efectivas, journal namespace, Nginx/TLS, herramientas PG16/OpenSSL del host, recuperación y corte de sesión/reinicio. Las pruebas de OpenSSL/backup en Windows validan el flujo compartido, no sustituyen esa validación nativa. Los scripts Linux con --apply NO fueron ejecutados.

No hay migraciones nuevas de aplicación ni cambios al backend/frontend. Los SQL de deployment/linux/postgresql son propuestas de provisión exclusiva para ejecución futura autorizada. El empaquetador Windows solo se refactorizó para compartir el armado del release; su suite existente pasó.

El paquete y scripts quedan preparados para revisión y ensayo. No están aprobados para ejecución directa en el servidor compartido. DNS, certificados, secretos de producción, roles/base nueva, capacidad, backup externo, custodia AES y corte del programador anterior requieren autorización y responsables definidos.

Actualización de auditoría: ver [Etapa 6.5.6](VALIDACION-656.md). El ensayo nativo continúa pendiente; el artefacto ZIP 655 original permanece intacto.
