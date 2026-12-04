# Piloto en sombra — preparado, no autorizado ni ejecutado

## Antes de autorizar

1. Resolver los bloqueos integrales documentados en `INFORME.md` y generar un candidato protegido verificable con respaldo/reversión. Validar en Ubuntu/Node 24 y PostgreSQL 16 **aislado**, no en la base operativa.
2. Confirmar en lectura la identidad, destino, transporte protegido, credenciales autorizadas, canales/tracks y programación real de 08/09/65. No copiar credenciales ni registrarlas en el informe.
3. Obtener nueva autorización para lecturas de programación: las ocho consultas lógicas/16 intercambios de la investigación previa ya se consumieron. El diseño propone hasta nueve nuevas consultas/18 intercambios (profile, tracks y capabilities de un track conocido cuando haga falta), pero **no están autorizadas ni se ejecutan con esta entrega**. No probar variantes ni paginar fuera de ese presupuesto.
4. Certificar la normalización del calendario y la semántica del índice/fechas por firmware. El campo `verified` del contrato no puede ser una aceptación del frontend ni un atajo. Si faltan pruebas, dejar la clasificación en No verificable.
5. Probar el observador con los resultados de la invocación existente, sin una segunda llamada ISAPI. Agendas/desencadenantes adicionales requieren presupuesto y autorización propios. No duplicar el scheduler ni usar rutas que persistan checks/incidencias para generar la sombra.
6. Acordar responsable, canales permitidos, permiso independiente, revocación, ubicación de exportación protegida y duración. Aprobar recursos y comparar una ventana equivalente previa.

## Ejecución futura propuesta

- Empezar por 65, como control de segmentos, y 08 como control de timeout; mantener sus intervalos actuales de grabaciones. El 09 solo participa con datos guardados hasta autorizar por separado su automatismo y perfil horario.
- Pasar por el contrato interno del detector solo programación verificada y búsquedas frescas existentes. No reemplazar `unknown` por una suposición de continua/movimiento.
- Habilitar únicamente el observador RAM, con lista explícita, autorización backend y vencimiento máximo de **24 h por concesión**. Para observar las 48 h propuestas en el diseño hacen falta dos concesiones revisadas y dos exportaciones; esta implementación no extiende automáticamente la concesión ni conserva confirmaciones tras su expiración.
- Exportar antes del vencimiento, a un artefacto aprobado y protegido, solo los registros permitidos. Luego `revoke()`. Reinicio o vencimiento borra evidencia temporal: una ausencia de exportación es un período sin evidencia, no una ventana aprobada.
- No conectar las transiciones `would_open`/`would_resolve` a SQL, al evaluador operativo ni al frontend de incidencias. No insertar checks sintéticos. La autorización de un piloto en sombra no autoriza alertas reales.
- Mantener grabaciones, reloj y diagnóstico general con sus intervalos actuales. Las dobles confirmaciones usan ciclos normales; no añadir reintentos rápidos.

## Criterios para continuar

| Control | Aceptación propuesta |
|---|---|
| Solicitudes | Exactamente las del flujo autorizado; cero búsquedas adicionales por la sombra. |
| Incidencias/historial | Cero altas, cierres o modificaciones por el observador. |
| Evidencia | Calendario, hora, cobertura y procedencia certificados; resultados desconocidos siguen desconocidos. |
| Confirmación | Dos búsquedas independientes para fallo; dos pruebas posteriores y crecientes para recuperación. |
| Movimiento/eventos | Sin disparador demostrado no se infiere ausencia. Separar capacidad de búsqueda de capacidad de confirmar interrupción. |
| Fiabilidad | Cero falsos positivos/recuperaciones y duplicados; revisar contradicciones por canal. |
| Cola general/reloj | p95 ≤5 s, p99 ≤15 s y sin degradación >20% en ventana comparable; investigar cualquier máximo inexplicado >120 s. |
| Grabaciones | Cola p95 ≤30 s, máximo ≤120 s, sin crecimiento sostenido ni agotamiento de presupuestos. |
| Recursos nativos | CPU p95 de un minuto <70% de 2 vCPU, disponible >1 GiB, sin swap creciente ni rechazo de conexiones. Son criterios, no mediciones obtenidas aquí. |
| RAM/log | ≤256 registros y ≤1 MiB serializado; estados separados acotados al inventario aprobado. Exportación/custodia verificadas. |

## Detención y reversión

Ante pérdida de autorización, evidencia contradictoria, exceso de presupuesto, degradación o falla de aislamiento: revocar la sombra y eliminar únicamente su integración nueva mediante el procedimiento de código aprobado. Conservar el monitor original, sus datos, las incidencias y las frecuencias. No cambiar DVR para producir o corregir un resultado de prueba.

No hay comandos de activación contra Ubuntu en esta entrega. El único ensayo habilitado es:

```powershell
node deployment/linux/recording-interruption-dev-20261128/replay.mjs
```

El replay utiliza exclusivamente fixtures y reloj virtual, no inicia un backend ni un servicio, y termina por sí solo. No requiere secretos ni conexiones de red.
