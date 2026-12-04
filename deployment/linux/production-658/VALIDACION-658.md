# Validación local 6.5.8

Resultado: **462 pruebas únicas aprobadas**, 328 backend y 134 escritorio, sin fallos, cancelaciones ni omisiones. Tras el endurecimiento de pertenencia a slice/entorno de unidades, se repitieron también las cuatro pruebas específicas de propuesta, todas aprobadas.

Entorno real: puesto Windows, Node22.17.1, PostgreSQL18 temporal independiente y Edge. No se ejecutó laboratorio6.5.6 ni se utilizó la VM Windows. No hubo conexión SSH ni consultas al servidor 10.0.111.140. No se afirma haber ejecutado las unidades, cgroups/eBPF, Node24 o PG16 en producción.

## Comprobado

- Verificador readonly: cgroups ausentes, ilimitados, con presupuestos superiores o ubicados fuera de la slice se rechazan. Aun pasando, nunca declara una instalación aprobada y no atribuye límites a PostgreSQL/Nginx compartidos.
- Gate de commissioning vacío: rechaza global activo, dispositivos/credenciales/destinos/sucursales habilitadas, leases, identidad SQL incorrecta y tipos inválidos. El modo de importación exige pausa; el modo operativo exige referencia root y no activa el global automáticamente.
- Plantillas con usuario dedicado, CPU/RAM/PIDs/swap, pertenencia a slice, red inicial loopback, TLS validado y Nginx sin escrituras durante commissioning; no se ejecutan ni instalan por esas pruebas.
- SQL real: en otro DB nuevo del clúster de pruebas, propietario y roles únicos, políticas/migraciones copiadas, límites de conexión y defaults de sesión aplicados. Se comprobó backup solo lectura y smoke runtime sin DDL/DELETE ni lectura del ledger, con globalfalse e inventario vacío. La prueba rechaza un clúster cuya data_directory no sea del runner temporal; la base se eliminó solo después de cerrar sus clientes y verificar nombre propio.
- Suite anterior conservada: APIs/Tauri, reemplazos, historial, monitoreo/incidencias/notificaciones, HTTPS y backup/restauración con DVR ficticios. No se añadieron diagnósticos ni tareas productivas.

## No comprobado y decisión

Faltan prueba nativa de Node24/PG16/systemd255, enforcement real de cgroups/BPF/I/O, volúmenes y cuotas, margen actual del host, restauración externa y comportamiento del nuevo sitio Nginx bajo carga. La propuesta reserva31GiB sin WAL/temporales/SO; el último inventario solo mostraba27,6GiB libres compartidos, sin actualizar ni asignar. Los defaults de sesión no son cuotas del clúster; pg_dump16 restablece sus propios timeouts. El proceso PostgreSQL y los workers Nginx compartidos están fuera del presupuesto de Node.

**No se aprueba instalación compartida.** Recomendación actual: instancia Ubuntu independiente para monitor/PostgreSQL, sin reducir las protecciones de la propuesta. Si se reconsidera el servidor actual, se requiere evidencia y autorización de todos los gates del README, no solo un resultado verde del verificador.

No hay cambios en backend/src, frontend, migraciones existentes, .env, credenciales ni archivos de las aplicaciones operativas. No se creó un ZIP instalable6.5.8 ni se modificaron los ZIP655/656. Nuevos archivos: esta carpeta de propuestas, tests linux-production-plan.test.js e integration.test.js; actualizado runner de integridad y enlaces README. No hay dependencias nuevas, instalaciones, migraciones de servidor ni push.
