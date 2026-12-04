# Lector Dev: revisión de revocación y procedimiento de renovación

01/12/2026, Paraguay. Revisión de solo lectura. No se cambió Ubuntu, el cliente, permisos, autorizaciones ni programación. No se utilizaron contraseñas, sudo, tokens administrativos o archivos DPAPI administrativos.

## Estado de la verificación

| Comprobación | Resultado y alcance |
|---|---|
| Vencimiento del lector provisionado | Confirmado por los recibos de Ubuntu y Windows: 30/11/2026 11:31:30.920 Paraguay, `2026-11-30T14:31:30.920Z`. |
| Revocación en el aprovisionamiento original | El código de creación establece `revoked=false`, revisión 1. Es evidencia histórica, no del estado actual. |
| Revocación adicional actual | **No determinada.** Falta lectura vigente del registro protegido. No se presume `revoked=false`. |
| Acceso SSH ya configurado, sin contraseña | Un intento de solo lectura, con `BatchMode=yes` y host verificado, fue rechazado con `Permission denied (publickey,password)`. No se recurrió a contraseñas anteriores ni a sudo. No llegó a ejecutarse el comando remoto. |
| Consulta con el lector vencido | La evidencia real anterior registra `AUTHORIZATION_REJECTED`; no se repitieron intentos en esta revisión. El servidor agrupa vencimiento, revocación y credencial no reconocida bajo HTTP 401, por lo que esa respuesta no permite identificar una revocación adicional. |

El acceso público HTTPS no ofrece los metadatos de la credencial. No corresponde añadir una ruta pública, ampliar permisos del usuario SSH o usar una autorización administrativa de la aplicación para eludir esa restricción.

Para concluir si hubo revocación adicional se necesita una salida saneada de un operador que **ya tenga acceso autorizado de lectura** a la configuración protegida, o un mecanismo de auditoría de metadatos específicamente aprobado. No se solicita que entregue contraseñas ni el archivo completo.

## Evidencia mínima que debe obtenerse antes de renovar

Sobre la ruta configurada en `LAPLATA_READER_CONFIG` y su `LAPLATA_READER_CONFIG_SHA256`:

- Existencia de la entrada correspondiente al identificador del recibo original.
- `revoked`, `revision` y `expiresAt` actuales.
- Coincidencia del SHA-256 real con el digest esperado por el servicio y con el recibo de aprovisionamiento, si todavía corresponde.
- Archivo y ruta canónicos, ausencia de enlaces simbólicos, propietario root y permisos restringidos compatibles con el usuario del monitor.
- Resultado del guardián y atestaciones vigentes, sin exportar su material secreto.

La salida debe limitarse a identificador, fechas, booleanos de comprobación y revisión. No incluir `signingKey`, grants, tokens, hashes de credenciales, backend.env ni el cuerpo completo de reader-dev.json. La comparación de identidad/hash de la credencial se efectúa dentro del entorno protegido; no exige recuperar DPAPI de Windows para mostrar su contenido.

Si la huella completa coincide con la configuración original y la de su entorno aprobado, esa coincidencia permite corroborar que no se cambió `revoked`, su revisión ni la entrada desde aquella configuración. Si difiere, no basta suponer que el cambio fue inocuo: deben revisarse los metadatos actuales y la autorización del cambio.

## Revisión del mecanismo existente

El lector usa una credencial principal independiente, sesiones de hasta cinco minutos, lista explícita de GET permitidos y validación obligatoria HTTPS. `/incidents/overview` está permitido y devuelve resultados almacenados; no existe un permiso horario adicional que deba concederse.

El archivo Linux externo está vinculado a su SHA-256, al entorno del servicio y a las atestaciones existentes. El backend carga ese entorno al arrancar; cada validación del lector comprueba el archivo contra el digest esperado por ese proceso.

**No es seguro editar el JSON en caliente:** sus bytes cambiarían y el proceso seguiría esperando la huella anterior. Editar también backend.env no cambia automáticamente `process.env` del proceso ya iniciado. Además debe conservarse la cadena de configuración aprobada del guardián.

El script histórico `design/dev-reader-finalization-20261123/promote.cjs` es un aprovisionador inicial, no un renovador:

- fija un release y un esquema anteriores; el sistema actual ya está en esquema 020;
- exige que no exista `reader-dev.json` y rechaza un entorno que ya contenga los parámetros del lector;
- incorpora una promoción de tres archivos backend, innecesaria para extender una vigencia;
- exige recibos nativos auténticos con vigencia limitada; no deben actualizarse fechas ni saltarse sus gates;
- el aprovisionador Windows inicial también rechaza sobrescribir una credencial existente.

Por tanto, **no hay en esta revisión un comando de renovación listo y probado que pueda ejecutarse reutilizando directamente ese instalador antiguo**. Debe concretarse una operación limitada de configuración sobre las primitivas protegidas actuales y probarla antes de producción. No hace falta reemplazar el sistema de seguridad ni modificar el permiso de solo lectura.

## Condición obligatoria: conservar el piloto 01/03

El piloto autorizado tiene ventana nominal del 01/12/2026 09:30:00.767 al 02/12/2026 09:30:00.767 Paraguay. El observador evalúa por minuto y su reversión puede requerir el primer tick posterior al cierre y tiempo adicional para las solicitudes o resolución de conflictos. Este horario no es evidencia de que el cierre ya haya ocurrido.

Una pausa del backend o una falla transitoria del guardián/HTTPS puede causar una observación incompleta o reversión anticipada del piloto. Cambiar el release también puede invalidar su `expectedRelease`.

**Recomendación: no renovar durante la ventana activa mediante el procedimiento actual.** Esperar al cierre real y verificar `completed_restored`, el estado de los dos equipos y la ausencia de conflictos antes de autorizar mantenimiento. No detener el observador ni alterar sus umbrales o sus comprobantes para permitir la renovación.

Si se exige renovación sin ninguna pausa durante el piloto, hace falta diseñar y validar otro mecanismo de recarga coordinada; no se ha demostrado disponible y no debe improvisarse en producción.

## Procedimiento propuesto, condicionado a autorización posterior

1. **Diagnóstico vigente:** obtener los metadatos saneados anteriores. Si la entrada está revocada, eliminada, reemplazada o su identidad no coincide, detener la renovación; no rehabilitarla por defecto.
2. **Alcance aprobado:** si solo venció, definir una nueva fecha finita y responsable. Mantener el mismo grant/hash y clave de firma cuando no exista motivo de rotación; no tocar roles ni permisos. No convertir la autorización en permanente por omisión.
3. **Protección del estado:** confirmar cierre real del piloto, salud, release/esquema actuales y respaldo. Guardar una copia recuperable y protegida de la configuración y sus atestaciones, fuera del repositorio y sin exportar secretos en texto plano. Registrar hashes previos y precondiciones para detectar cambios concurrentes.
4. **Preparación aislada:** probar la operación de renovación de configuración con datos ficticios y los mecanismos del manager actual. Validar firma/digest, permisos, credencial vencida, revocación, cambios concurrentes, reatestación, arranque y reversión. No reconstruir ni ejecutar el instalador histórico.
5. **Cambio mínimo autorizado:** coordinar únicamente los servicios del monitor mediante su procedimiento protegido; actualizar la vigencia de la entrada objetivo, mantener sin cambios las demás entradas y secretos, recalcular el digest, actualizar exclusivamente su referencia y generar las atestaciones legítimas requeridas. Si se cambia la revisión, documentar la invalidación de sesiones cortas anteriores.
6. **Arranque y lectura:** verificar guardián y HTTPS, luego permitir que Dev renueve automáticamente su sesión lectora. Confirmar `read_only=true`, `write_enabled=false`, Inventario, Diagnósticos, Alertas y fechas almacenadas. No ejecutar diagnósticos manuales ni pruebas de escritura en producción.
7. **Reversión:** ante una falla crítica, recuperar los bytes previos de la configuración, digest y atestaciones mediante el mecanismo protegido. Esa reversión puede dejar al lector de nuevo vencido; es el estado seguro preferible a relajar controles. No restaurar PostgreSQL ni alterar incidencias o intervalos.
8. **Seguimiento:** documentar fecha de renovación/vencimiento y proponer aviso previo. No instalar automatizaciones adicionales sin aprobación.

Cuando el problema sea únicamente vencimiento de la misma entrada, **Windows no necesita copiar, eliminar ni regenerar DPAPI**. El nativo solicita una sesión nueva con su credencial ya protegida. Si se confirma revocación por seguridad y hace falta otra credencial, eso requiere un aprovisionamiento independiente expresamente autorizado; no se usa la credencial administrativa como reemplazo.

## Riesgos y decisiones pendientes

| Riesgo | Protección propuesta |
|---|---|
| Rehabilitar una credencial revocada intencionadamente | Verificación vigente de `revoked`, identidad y revisión; detenerse ante discrepancias. |
| Guardián o lector rechazan un digest incongruente | Cambio coordinado y atestación legítima; nada de ediciones en caliente ni deshabilitar validadores. |
| Interferir en el piloto activo | Posponer mantenimiento hasta cierre y reversión realmente verificados. |
| Sobrescribir una modificación concurrente | Precondición sobre huella anterior y comprobación de alcance mínimo. |
| Exposición de secretos al inspeccionar o respaldar | Salida de metadatos permitidos; secretos permanecen en el entorno protegido. |
| Uso del instalador antiguo sobre esquema/release nuevos | No reutilizar su comando de promoción como renovador. Operación de configuración limitada y ensayo previo. |
| Nuevo vencimiento inesperado | Vigencia finita aprobada, responsable y aviso anticipado; sin elevar privilegios. |

Se reutilizan las pruebas del diagnóstico precedente: 23 aprobadas, 0 fallidas y 1 validación nativa Linux omitida. Cubren vencimiento, renovación de sesión, rechazo de escrituras y permisos del lector; **no constituyen un ensayo ya aprobado del nuevo procedimiento de renovación de configuración**. No se repitieron porque no se modificó código funcional.

## Resultado de esta etapa

- Vencimiento confirmado; revocación adicional **sin comprobar por falta de acceso de lectura vigente**.
- Procedimiento y riesgos documentados antes de ejecutar cambios.
- Sin uso de credenciales administrativas, cambios de Ubuntu, reinicios, SQL, archivos DPAPI, intervalos o reglas.
- Piloto 01/03 no modificado. No se afirma su estado actual usando una auditoría remota que no pudo realizarse.
- Próxima decisión: habilitar una revisión saneada por un operador autorizado y, solo después, preparar/ensayar una renovación mínima para una ventana que respete el piloto.
