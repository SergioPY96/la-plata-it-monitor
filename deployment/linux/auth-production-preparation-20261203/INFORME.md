# Preparación del despliegue: autenticación persistente y cliente actualizado

Fecha: 03/12/2026, Paraguay. **Producción no modificada. Instalación no aprobada técnicamente todavía.**

Se revisaron fuentes, manifiestos y evidencias conservadas. No se contactó Ubuntu operativo. Se leyó el acceso directo Windows sin abrir perfiles o archivos DPAPI. El ensayo nuevo utiliza únicamente un clúster local desechable PostgreSQL 18 y credenciales ficticias generadas en memoria.

## Dictamen y orden recomendado

La autenticación funciona en desarrollo, pero **compilar el código actual no genera un cliente productivo con el método nuevo**. La compilación normal registra los comandos legacy; `auth-lab` exige debug/Dev, identidad aislada y HTTPS loopback. El servidor normal tampoco monta las rutas nuevas. Hace falta una integración productiva explícita y su paquete protegido.

Recomendación: conservar la infraestructura existente y desplegar por puertas independientes: **preparación y ensayo → instalación compatible con legacy → aprovisionamiento y custodia → habilitación restringida y pruebas del método nuevo → distribución Windows → aceptación → retiro posterior de legacy**. Esta entrega no autoriza ninguna de esas operaciones en producción.

## Revisión de cambios pendientes

| Grupo | Situación y preparación necesaria |
|---|---|
| Interfaz | Menú lateral y ancho completo; Panel/Sucursales/Directorio; Inventario/Diagnósticos/Administración; Configuración; pie de página; Alertas por evidencia, categoría e historial. Probados localmente. Parte del montaje/estilo requiere hoy `authenticationLab`; separar presentación productiva del indicador de simulación, sin activar ese modo en producción. |
| Sesión nueva | Login, auto login DPAPI, rotación/ACK, logout, recuperación y confirmación crítica probados en laboratorio. Preparar IPC/DPAPI productivos con la identidad instalada y una bóveda nueva independiente; conservar los archivos legacy y el lector Dev. |
| Backend | Núcleo y router candidatos bajo `development/`; composición `laboratoryApplication` con admisión loopback, datos/autoridades simulados y cambios de dotenv específicos del ensayo. No copiarla como servidor productivo ni trasladar sus atajos de laboratorio. |
| Lector | Permisos GET de datos guardados existentes. Falta la política real de admisión de clientes. CORS, una UUID o conocer la URL no son autenticación del equipo. |
| SQL | Existen veinte migraciones productivas. `monitor_auth` y adaptaciones de destinos son candidatos separados, no una migración productiva aprobada. Consolidar esquema, roles y ACL antes de numerar y sellar la transición. |
| Destinos DVR | Se agrega actor nuevo y se conserva el anterior. El candidato cambia nulabilidad/constraint y endurece una comparación de la función legacy, además de crear otra función. No es un cambio exclusivamente aditivo de tablas. El controlador protegido también debe reconocer ambos actores. |
| Herramientas/guardián | Actualizador probado de código sobre esquema 020; política antigua 019→020. Ninguno autoriza automáticamente una migración nueva. Preparar una transición exacta, manteniendo hashes, atestaciones, bloqueos, guardián y reversión. |
| Recuperación | No hay herramienta definitiva para crear cuenta inicial ni reponer códigos después de recuperar. Modelo y procedimiento entregados aquí, no instalador productivo. |

Comparación offline (`SOURCE-REVIEW.json`): de 53 archivos declarados por el cliente r5, 16 difieren; hay ocho archivos frontend nuevos. En 92 archivos de backend/SQL/paquete comparados con el CAS r4 conservado, código y migraciones coinciden; las dos diferencias son `package.json` y su lock, por metadatos de versión/scripts/descripción del empaquetado. Las dependencias declaradas y los 90 registros resueltos no raíz del lock coinciden. Esto no verifica que el servidor siga usando ese release hoy.

El acceso directo habitual sigue apuntando a `artifacts/LaPlataITMonitor-visual-20261127-r5.exe`, sin argumentos. SHA-256 leído: `619776f532b009a4359c467cd35e4337cd430ceb19f084e2033785f3c8dcf3fc`, coincidente con r5 conservado. No se modificó el ejecutable ni el enlace.

## Cuenta inicial y recuperación

Se propone una única cuenta inicial normalizada, por ejemplo **`soporte.it`**, sin módulo de administración de usuarios y sin credenciales predefinidas. El operador establece la contraseña mediante entrada protegida, nunca por chat, argumentos, variables de entorno, SQL literal, logs o archivos de texto. El backend conserva solo scrypt con sal; Windows conserva únicamente material renovable mediante DPAPI.

El procedimiento protegido tiene dos fases: crear la cuenta **deshabilitada**, con hashes de códigos aleatorios y sobre CMS para el destinatario aprobado; habilitarla únicamente después de verificar la entrega y aceptación de custodia. Cualquier cuenta existente impide repetir el alta inicial. Un bloqueo transaccional serializa altas concurrentes. No se crea un endpoint público de registro.

**Hallazgo crítico:** `recover()` actual consume todos los códigos del lote y revoca todas las concesiones/sesiones de la cuenta del método nuevo. No repone códigos. Un segundo restablecimiento quedaría sin códigos, aunque inicialmente se hubieran generado ocho. Antes de instalar debe existir y ensayarse la reposición protegida posterior, con contraseña reciente/prueba ligada a la operación, entrega cifrada y auditoría. Recuperar el método nuevo tampoco revoca automáticamente los grants legacy.

[Procedimiento completo de cuenta, custodia y rescate](APROVISIONAMIENTO.md).

## Validaciones disponibles y límites

| Evidencia | Resultado y alcance |
|---|---|
| Nuevo ensayo de aprovisionamiento | **11 pruebas aprobadas, 0 fallidas, 0 omitidas**: incluye un contenedor y diez casos. Windows Node 22.17.1/PostgreSQL 18.3, clúster independiente. |
| Casos nuevos | Identidad de base, contraseña inválida, rollback si falla el cifrado, alta concurrente única, cuenta inicialmente deshabilitada, ACK incorrecto, CMS/destinatario, roles restringidos, login, lector sin privilegios, recuperación y revocación. |
| Hallazgo probado | El lote completo queda gastado tras recuperar; reposición automática ausente. Se acredita un bloqueo, no una funcionalidad completada. |
| Recursos locales | scrypt 366,9 ms; máximo RSS del proceso de pruebas 185.393.152 bytes (~176,8 MiB). No son métricas de Ubuntu con cgroups o carga de monitoreo. |
| Limpieza | Clúster temporal detenido; claves privadas CMS ficticias retiradas; no se creó un servicio ni tarea permanente. Sobres cifrados/datos ficticios quedan fuera del repositorio en la carpeta temporal privada. |
| Regresión vigente, reutilizada | Última entrega local: **541 backend y 299 cliente aprobadas**, 0 fallidas, 42/4 integraciones optativas omitidas. No se presentan como nuevas ejecuciones de esta preparación. |
| Linux anterior, reutilizado | Etapa 4: Ubuntu 24.04.5/Node 24.18.1/PostgreSQL 16.15, 14 pruebas aprobadas del núcleo/SQL candidato. No cubre este modelo de bootstrap ni instalación/reversión con guardián activo. |
| Tauri/DPAPI anterior | Login, cierre/reapertura, recuperación y aislamiento probados. Reinicio físico Windows y segunda PC fueron pospuestos y continúan sin evidencia. |

La primera iteración del modelo falló al consultar `data_directory` con un rol mínimo; se sustituyó por una función de laboratorio de metadata fija, sin argumentos, con `search_path=pg_catalog` y EXECUTE restringido. No se concedió superusuario ni lectura general de settings al rol. También se normalizó `inet` mediante `host()` antes de comparar el loopback exacto. El ensayo final completo pasó; se conserva la evidencia del primer fallo.

## Bloqueos para autorizar instalación

| ID | Bloqueo | Condición para cerrarlo |
|---|---|---|
| B01 | No hay paquete productivo integrado backend/Windows | Rutas e IPC productivos, recursos firmados/verificados, identidad correcta, ausencia de simuladores/defaults y procedencia reproducible. |
| B02 | No existe migración productiva de auth | Transición propuesta 020→021 solo si preflight confirma 020; consolidar ACL y funciones; revisar locks y retrocompatibilidad. No editar 001–020. |
| B03 | Falta CLI protegida de bootstrap/reposición/rescate | Implementar contrato, verificar root/TTY/servidor/esquema/atestaciones, custodia y auditoría; repetir en Ubuntu/PostgreSQL 16. |
| B04 | Custodia externa no acreditada | Responsable/destino y certificado público aprobados; prueba de descifrado/entrega con evidencia. Documentos de la única PC no basta para sobrevivir a su pérdida. |
| B05 | Admisión real de lectores/clientes sin cerrar | Política de servidor verificable; lector mínimo, no reutilizar identidad Dev ni aceptar una UUID/CORS como permiso. |
| B06 | Roles definitivos y controlador mixto pendientes | Consolidar REVOKE sensibles al lector, privilegios explícitos, propietario NOLOGIN, actores legacy/nuevo e invalidación. No copiar GRANT amplios del fixture. |
| B07 | Actualizador/guardián no ensayados para nuevo esquema | Paquete exacto, hashes y atestaciones; instalación/reinicio/rechazo de alteración/rollback bajo guardián activo. No falsificar recibos. |
| B08 | Respaldo/restauración de auth no probados en perfil real | Incluir `monitor_auth` y claves necesarias; restaurar snapshot consistente y comparar todas las filas; ACL/roles; no revivir material revocado. |
| B09 | Rendimiento bajo límites reales sin medir | Ensayar login/recuperación y limitación de intentos junto al programador, sin aumentar cuotas arbitrariamente. |
| B10 | Estado productivo actual no revalidado | Preflight fresco de release, ledger, servicios, permisos, TLS, nftables, recursos, backup y todos los intervalos. |
| B11 | Reversión mixta no acreditada | Backend anterior funcionando con esquema nuevo, actor nuevo pendiente tratado de forma segura y autorización legacy válida. |
| B12 | Retiro de legacy sin aceptación final | Login y recuperación efectivos, lote repuesto/custodiado, reinicio Windows y otra PC antes de exclusividad; decisión separada y explícita de retiro. |

La autorización de equipo mostrada antes hasta 05/12/2026 no se verificó hoy. El botón «Autorizar este equipo · 30 días» puede reutilizar el grant existente sin extenderlo. Antes de depender de legacy como reversión, verificar su vigencia y preparar una renovación/entrega nueva por el mecanismo protegido, sin borrar o regenerar DPAPI a ciegas.

## Secuencia, aceptación y reversión

[Plan de instalación y reversión](DESPLIEGUE-Y-REVERSIÓN.md). La instalación solo podrá solicitarse con B01–B11 cerrados y un paquete exacto ensayado. B12 impide retirar legacy aunque una futura instalación dual fuera satisfactoria.

No hay un ZIP de autenticación productiva listo ni un SHA-256 de paquete instalable que pueda declararse aprobado. `DELIVERY.json` sella esta revisión y sus evidencias: **no es un manifiesto de instalación ni una atestación del guardián**.
