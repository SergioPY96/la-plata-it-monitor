# Plan6.5.20 — cambios autorizados antes de ejecutarlos

Servidor exclusivo10.0.111.140. Sin backend/ISAPI/monitoreo, cambios Nginx/SSH/rutas o permisos de aplicaciones existentes.

1. Cotejar ZIP6518-r3 SHA b3c15ddf4774ca1a6ada8474f26906069b198259dc0bbada12ef3800e086a8f8, informe6519 SHA adde15f9343693891d28d5ad3e62c46a8bdb24b42b86900d3c3d3e8c211710bb y917archivos. Registrar inventarioSQL/servicios/configuración antes de mutaciones.
2. Crear solo laplata_monitor_pilot y roles lp_monitor_pilot_owner/migrator/admin/runtime/backup mediante01-create aprobado. Generar claves de login en el servidor. Añadir bloqueHBA únicamente para esos roles nuevos: permitir127.0.0.1 a su DB con SCRAM y rechazar otros destinos; guardar copia anterior y validar/reload sin restart. No alterar ACL/roles de otras aplicaciones.
3. Ejecutar migradorNode original con login migrator y SET ROLE owner, sin cambiar diez migraciones; comprobar ledger/hash y aplicar políticas02/03/05 originales al piloto. Probar login real, privilegios y rechazo a otras bases sin consultar datos de ellas.
4. Generar CA/certificadoHTTPS local9443/SAN127.0.0.1+monitor-pilot-backend.internal, AES32bytes y token administrativo fuera del repositorio. Conservar transportblocked y destinos[]. Copias/configuración root-protegidas; nunca imprimir valores.
5. PruebaI/O en unidad transitoria:4MiB con acceso directo, límite1MiB/s lectura/escritura, CPU10%, RAM64MiB, duración<=40s. Solo archivo propio. Comparar límitesPG antes/después. SiLVM252:0 no limita, una segunda prueba acotada8:0; no ejecutar cargas ni cambiar límites de PostgreSQL.
6. Renderizar tabla nft piloto UID999 bloqueada a loopback; ejecutar solo nft --check, nunca aplicar mientras falten sondas/aprobación. Hash de tabla operativa queda no autorizado.
7. Adoptar copia6519 y adaptación de cuenta registrada; instalar solo siete unidades propias/drop-in/lognamespace, validarlas y daemon-reload; backend y timer disabled/inactive, estáticas inactive. No start ni enable. Configuraciónsinaprobación de firewall debe impedir arranque accidental.
8. Crear backup cifrado exclusivo del piloto y verificar su catálogo sin restaurar sobre DB existentes. Preparar restauración aislada posterior; no declarar una restauración completa si solo se valida catálogo. Registrar resultados y rollback conservador.

Cada fase registra intención antes de cambiarla. Si una comprobación falla, se detiene sin alterar migraciones ni retirar protecciones. Secretos y backups solo en directorios del piloto en Ubuntu; reportes/exportes contienen únicamente metadatos.
