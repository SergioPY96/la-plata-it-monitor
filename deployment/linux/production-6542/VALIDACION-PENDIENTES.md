# Validación del adaptador nativo 6.5.42

Fecha: 11/11/2026.

## Decisión

**No se completó un adaptador root listo para producción y no es seguro ejecutar 6.5.42 todavía.** No se publicó un nuevo paquete de instalación. Se conserva `la-plata-linux-6542-r3.zip` como artefacto de pruebas del contrato, no como bundle instalable.

## Motivos verificables

1. El servidor usa tooling root-only generado para el perfil 6.5.18. El actualizador instalado rechaza cualquier cambio de `schemaHash` y exige que el servicio esté detenido/deshabilitado. No hay una implementación local completa de ese tooling con la cual probar una actualización que preserve su atestación.
2. El entorno de trabajo actual es Windows. No hay una distribución WSL disponible ni Docker; por eso no se puede ejecutar la unidad systemd, cgroups v2, el guardián 6.5.18 o la rotación de atestaciones en Linux aislado.
3. El backup cifrado real del piloto no está en el proyecto ni en los artefactos locales. No se copiaron el backup ni sus claves. La prueba previa usa un dump PostgreSQL de datos ficticios; no demuestra la restauración del backup cifrado real.
4. Una prueba bajo el guardián requiere la copia exacta de sus scripts, unidad, política, ownership y archivos de atestación. Emularlos desde Windows o actualizar directamente el servidor activo no proporciona esa evidencia.

## Trabajo local comprobado

- El coordinador `updater.cjs` valida el único salto 018→019, checksums, hashes de control, backup/restauración verificados y rollback de código sin borrar la migración.
- PostgreSQL temporal: `pg_dump` real, restauración a otra base temporal, igualdad de datos ficticios, aplicación de 019 y rollback simulado: 4/4 pruebas.
- Pruebas de contrato: 7/7 aprobadas.
- Suites previas: backend 333 aprobadas, escritorio 156 aprobadas. No se ejecutaron operaciones sobre Ubuntu ni consultas a DVR.

Estas pruebas validan el contrato y la migración, no la adaptación privilegiada al host.

## Requisitos para cerrar los bloqueos

Se necesita una VM Linux descartable o clon de ensayo con Ubuntu 24.04, Node 24, PostgreSQL 16, systemd 255, cgroups v2 y el perfil exacto 6.5.18 sin datos reales. Allí se debe instalar el adaptador candidate, crear una copia root-owned de las políticas no secretas, inyectar fixtures de atestación, ejecutar upgrade/rollback y verificar que el servicio de prueba pase el guardián.

Para la restauración real se requiere que el responsable de la clave ejecute el restore del backup cifrado en un clúster PostgreSQL temporal independiente o proporcione un entorno aislado que pueda acceder al gestor externo de claves. No transferir claves al repositorio ni al chat. Comparar huellas agregadas de filas de inventario, historial, credenciales cifradas y estado de monitoreo, sin mostrar registros ni secretos.

Solo después se puede empaquetar el adaptador root, validar sus hashes con el responsable del host y declarar segura la futura ventana de actualización. El servidor de producción debe permanecer en 6.5.18 hasta entonces.
