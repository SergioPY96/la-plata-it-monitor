# Protocolo condicional de intervalos — preparado, no desplegado

Todos los ejemplos requieren HTTPS validado y autorización administrativa existente. No se incluyen tokens ni un destino de producción en el adaptador. El perfil Dev conserva solo lectura.

## Lectura de configuración

```http
GET /api/monitoring/devices/5/configuration
```

Respuesta 200: `{ "configuration": { "protocol": "atomic-if-match-v1", …, "interval_seconds": 900, "version": "\"monitor-config-v1-…\"" } }` y encabezado **ETag** con esa versión completa, incluidas comillas.

Usar esta versión, no el ETag débil del estado/telemetría antiguo. Validar ID 5/01 o 11/03, habilitaciones, lifecycle, método e intervalo inicial 900. Conservar el testigo completo en el estado protegido del piloto.

## Aplicación

Persistir antes del envío un UUID de aplicación y otro distinto de retorno por cada DVR, más su versión esperada. No generar otra clave al reintentar después de una caída.

```http
PATCH /api/monitoring/devices/5/configuration
If-Match: "monitor-config-v1-<versión leída>"
Idempotency-Key: <UUID persistido de aplicación>
Content-Type: application/json

{"confirm":"CONFIGURE_MONITORING","enabled":true,"interval_seconds":300,"check_method":"isapi"}
```

En 200, guardar la versión resultante como testigo de propiedad del retorno. No cambiar manualmente `next_due_at`; el vencimiento previamente programado se conserva. Repetir la secuencia para 11, nunca para otro ID. Si el segundo cambio falla, gestionar el retorno condicional del primero y registrar el estado parcial.

## Reversión

Misma ruta y protección, con **interval_seconds=900**, `If-Match` del resultado propio a 300 y el UUID de retorno ya persistido. El adaptador `restore` restringe la dirección a 300→900 y los IDs a 5/11.

- **412:** guardar conflicto, notificar operador y no actualizar el testigo para volver a intentar con la versión del otro administrador. El otro DVR puede recuperarse si conserva su propiedad.
- **503/timeout:** no afirmar éxito ni refrescar versiones; reintentar de forma acotada con la **misma** clave y testigo. La auditoría persistida permite reconocer un COMMIT cuya respuesta se perdió.
- **200 + Idempotency-Replayed=true:** la solicitud propia ya fue aplicada y la configuración sigue siendo su resultado. No se vuelve a escribir. Si un tercero cambió después, la repetición devuelve 412.
- **409:** clave reutilizada para otra solicitud; detener y revisar, no generar claves nuevas para forzarla.

Verificar al final ambas versiones de retorno y el mapa de los otros equipos. El estado `completed_restored` no significa aceptación de rendimiento ni autoriza ampliar el piloto.

El cambio/retorno requieren exactamente la misma autenticación y controles que cualquier administración; If-Match es una precondición, no una credencial. Un GET puede ser permitido sin que su consumidor tenga permiso para escribir.

## Compatibilidad y límites

Windows r5 puede continuar usando su PATCH anterior sin nuevos encabezados. Sus cambios son actores concurrentes válidos y **deben invalidar el testigo del piloto**. No transformar las operaciones del piloto en llamadas antiguas sin versión para evitar un 412.

El código nuevo no instala un servicio ni abre conexiones al construir el adaptador. La integración futura debe suministrar una función `request` que valide certificado, autorización y destino y devuelva status, headers normalizados y JSON. El constructor no guarda ni recupera credenciales por sí mismo.

Persistir el estado antes del envío y después de cada recibo. En reinicio: conservar T0/Tfin y los UUID, no extender las 24 h y no tratar un resultado desconocido como restauración. Supervisar los conflictos/errores por journal y estado protegido, con responsable definido. No crear incidencias de DVR para representar un conflicto administrativo.
