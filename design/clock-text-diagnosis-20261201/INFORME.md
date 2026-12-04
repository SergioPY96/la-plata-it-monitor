# Caracteres y disponibilidad de datos horarios — corrección local

01/12/2026, Paraguay. Implementación y pruebas exclusivamente en desarrollo; sin despliegue.

## Causas comprobadas

### Caracteres especiales

El bloque nuevo `clock-attention` de `frontend/index.html` tenía signos `?` literales en lugar de acentos, separadores y flechas: por ejemplo `atenci?n`, `Diagn?sticos ? Fecha y hora` y `Comprobaci?n ? Paraguay`.

La escritura anterior pasó un texto Unicode por una tubería PowerShell → entrada estándar de Node. En esta consola esa tubería sustituyó caracteres fuera de su codificación de salida por `?`. El documento seguía siendo UTF-8 válido, pero el texto ya estaba dañado antes de guardarlo; añadir otra etiqueta charset no podía reconstruirlo.

Se corrigieron los textos mediante parches directos Unicode, conservando `<meta charset="UTF-8">`. Una prueba verifica decodificación UTF-8 estricta, las etiquetas nuevas y todos los nodos estáticos visibles del HTML para detectar palabras con `?` intermedios, caracteres de reemplazo y patrones de codificación dañada. No se reemplazaron indiscriminadamente los operadores `?` del JavaScript ni signos de interrogación legítimos.

El indicador aislado `?` que antes significaba contador de alertas sin actualizar se cambió por `—`; el motivo sigue visible junto al estado. Sus pruebas se actualizaron para exigir el nuevo símbolo sin perder las aserciones que impiden falsos ceros.

### «Sin comprobaciones horarias disponibles» en Dev

**No es un fallo de conexión demostrado ni una ausencia de datos demostrada. Es un rechazo de la autorización independiente del lector, presentado mediante un mensaje genérico incorrecto.**

Comprobación real en Tauri Dev, 01/12/2026 12:10:21, Paraguay:

- Origen `http://127.0.0.1:1430`; política nativa de desarrollo activa.
- Identidad `com.laplata.itmonitor.dev`, modo de solo lectura.
- La interfaz muestra conexión HTTPS con Ubuntu.
- `reader_status`: autorización local disponible; no se exportó su contenido.
- La consulta almacenada `/incidents/overview`, mediante `reader_get`, fue rechazada con **`AUTHORIZATION_REJECTED`**. El transporte nativo asigna ese código a HTTP 401.
- El cliente informa: **«La autorización de lectura venció o fue revocada en el servidor»**.
- No se recibió la lista `clock_verifications`. Las cero filas de la interfaz eran falta de información autorizada, no una respuesta que acreditase cero comprobaciones.

Esto distingue disponer de un archivo local del lector de tener una autorización aceptada por el servidor. El código público 401 no permite distinguir vencimiento, revocación u otra invalidez del permiso; no se inventa cuál de ellos ocurrió. No se consultó PostgreSQL ni se renovaron autorizaciones en Ubuntu.

Evidencia sin secretos: `DEV-DIAGNOSIS.json`. No contiene tokens, cabeceras, claves ni cuerpos completos de respuestas.

## Corrección de mensajes y conservación de datos

| Situación | Presentación |
|---|---|
| Todavía no se consultó | Comprobaciones aún no consultadas; no se confirma estado |
| Consulta inicial en curso | Consultando comprobaciones guardadas |
| Sin autorización o HTTP 401/403 | Información horaria restringida y explicación disponible |
| Error de red o TLS | No se pudieron consultar; conserva el mensaje específico seguro |
| Respuesta correcta con `clock_verifications: []` | El servidor respondió sin comprobaciones; no confirma normalidad |
| Campo ausente o de tipo incorrecto | No se pudo interpretar la información horaria; no se convierte silenciosamente en una lista vacía |
| Consulta correcta con resultados | Presentación normal del conjunto completo y de los casos que requieren atención |

Se conservaron los últimos resultados ante errores, identificándolos como desactualizados. La pérdida de conexión entre Windows y Ubuntu no genera nuevos problemas en DVR que antes tenían reloj normal. No se modificaron las reglas de detección, confirmación ni recuperación; tampoco el contenido de incidencias o sus contadores oficiales.

## Archivos modificados

- `frontend/index.html`: texto Unicode del bloque de seguimiento horario.
- `frontend/js/clock-presentation.js`: estado de carga separado de las observaciones; mensajes específicos y conservación de evidencia anterior.
- `frontend/js/alerts-app.js`: propagación de autorización, carga y errores; distinción de campo horario ausente frente a arreglo vacío; símbolo de contador no disponible.
- `desktop/test/clock-loading-messages.test.js`: cinco pruebas nuevas de codificación y escenarios de carga/errores; una de ellas cubre por separado rechazo del lector, TLS y red.
- `desktop/test/clock-history-layout.test.js`: texto esperado para el estado inicial, manteniendo la comprobación de que no se prometen cero fallas.
- `desktop/test/alerts.test.js` y `desktop/test/compact-dashboard.test.js`: símbolo `—` de contador no disponible; conservan las verificaciones de datos anteriores y estado desactualizado.

No se modificaron Rust, credenciales, DPAPI, backend ni configuración del servidor.

## Resultados

- Selección de pruebas de relojes, incidencias y alertas: **55 aprobadas, 0 fallidas, 0 omitidas** (`TARGETED.txt`). Incluye las 42 originales, las ocho de distribución visual y las cinco nuevas.
- Suite completa del cliente: **268 casos; 264 aprobados, 0 fallidos, 4 omitidos** (`CLIENT-FULL.txt`). Las cuatro omisiones son las integraciones opcionales de navegador/API/PostgreSQL aislado que requieren `TEST_REPLACEMENT_E2E=1`; no se alteraron sus condiciones.
- Validación real posterior en Tauri Dev, 12:13:24 Paraguay: texto con acentos correcto, **«Información horaria restringida»** en Alertas y Diagnósticos, conexión al servidor y lector rechazado. El historial sigue sin contener la tabla completa de relojes. Véase `DEV-VERIFY.json` y `DEV-AUTORIZACION-RESTRINGIDA.png`.
- La versión Windows r5 de producción continuó ejecutándose en el mismo proceso 22456 durante estas comprobaciones. No se reemplazaron ejecutables ni accesos directos.

Para inspeccionar se reinició únicamente el cliente Dev y se usó depuración temporal restringida a loopback. Después se cerró la instancia instrumentada y se inició Dev con el lanzador normal, sin el puerto de depuración adicional. El reinicio no afecta el monitoreo alojado en Ubuntu.

## Pendiente para recuperar los datos reales en Dev

Es necesario revisar y renovar o reprovisionar **la autorización independiente de lectura** mediante su procedimiento seguro, verificando en el servidor la causa del rechazo. Esto no se realizó porque la etapa actual es exclusivamente local. No reutilizar la autorización administrativa ni copiar DPAPI de producción; no desactivar TLS ni ampliar permisos para resolverlo.

Hasta que el servidor acepte ese lector, las pantallas protegidas deben seguir restringidas. La corrección local hace explícito ese bloqueo y permite recuperar la vista automáticamente cuando llegue una respuesta válida, sin modificar datos ni ejecutar diagnósticos de DVR.

No hubo SSH, migraciones, cambios de intervalos, incidencias, DVR, PostgreSQL ni despliegue. El piloto 01/03 no fue consultado ni modificado por esta intervención.
