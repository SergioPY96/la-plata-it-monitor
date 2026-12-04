# Preparación del piloto de cinco minutos — sucursales 01 y 03

> Actualización: la [validación posterior](validation/INFORME.md) verificó autorización/respaldo, congeló una base nueva y ejecutó 39 pruebas nativas. Confirmó un bloqueo de reversión atómica en la API actual. Consultar `validation/PLAN-VALIDATED.json` para los valores nuevos; este documento conserva la referencia de preparación original.

**28/11/2026, Paraguay. Estado: preparado para revisión; NO activado.** Basado en `../five-minute-phase11-audit-20261128/`. En esta preparación no se accedió al servidor, ejecutó un diagnóstico, generó un respaldo ni modificó una configuración. Los datos actuales citados son la lectura directa anterior del 28/11 a las 08:56–08:57.

## Alcance exacto propuesto

| Sucursal | ID DVR verificado en auditoría | General anterior | General piloto | Referencia p95 | Timeouts / checks |
|---|---:|---:|---:|---:|---:|
| 01 | **5** | 900 s | **300 s** | 468,5 ms | 0 / 96 |
| 03 | **11** | 900 s | **300 s** | 484,6 ms | 0 / 95 |

Una ejecución general obtiene comunicación autenticada, señal de cámaras y HDD. No se crean tres trabajos separados ni un sondeo por cámara. El intervalo horario sigue en 300 s; grabaciones de 08/65 en 3.600 s; los demás DVR, equipos, políticas e incidencias permanecen como estaban. No habilitar grabaciones nuevas ni el detector experimental de interrupciones.

Carga nominal del piloto: **1.038 → 1.054 trabajos/h**, aumento de 16/h (1,54%). Dos cupos, bloqueo por DVR, carril de grabaciones y admisión de un inicio/s se conservan. No desplegar backend o Windows para cambiar estos dos intervalos.

El archivo `PLAN.json` expresa el alcance, valores y criterios. `activationAuthorized=false` es deliberado. No hay ejecutor de cambios ni instalación automática en esta entrega.

## Autorización: requisitos revisados y comprobaciones pendientes

La API existente permite configurar un dispositivo con `PATCH /api/monitoring/devices/:id`, autorización administrativa válida, HTTPS y confirmación `CONFIGURE_MONITORING`. Un lector Dev no puede hacerlo. Validar **authenticated=true Y write_enabled=true** en `/api/inventory/access`; `write_enabled` aislado solo informa que la edición está configurada, no prueba autenticación.

Antes de activar, mediante el cliente administrativo aprobado, sin copiar tokens a archivos/chat:

1. Releer identidad y sucursal de **5/01 y 11/03**, lifecycle activo, dispositivo/sucursal habilitados, método ISAPI e intervalo 900. Ante cualquier discrepancia, detener y revisar; no remapear IDs por suposición.
2. Comprobar autorización vigente para ambas operaciones y para restaurarlas a 900 durante toda la ventana. No ampliar la vigencia de una sesión ni reutilizar permisos del lector Dev.
3. Verificar runtime activo, HTTPS con validación normal, guardián sano, esquema 020 y release/hashes iguales a la referencia o a una revisión expresamente validada. El release leído fue `20261126T210558Z-ba71ac20`, revisión 36.
4. Capturar todas las configuraciones estáticas de los 63 DVR y demás agendas: habilitación, método, intervalos, políticas de grabación y perfil horario. Guardar IDs de auditoría/revisiones. Los vencimientos, timestamps y resultados cambian naturalmente; no exigir igualdad de esos campos dinámicos como si fueran configuración.
5. Confirmar que no existe otro piloto/modificación global en curso, ni otro supervisor antiguo que pueda revertir estos valores. **No reutilizar `cache-jsonb-pilot-review/pilot.cjs` ni `watch.py`: apuntan a cinco DVR y al release antiguo.**

El mecanismo global exige `GLOBAL_INTERVAL_CAPACITY_FILE`, que estaba ausente. **No usar el cambio global para este piloto ni fabricar un recibo.** La ruta individual tiene su autorización propia y no exige ese comprobante en el código actual; no constituye una certificación de capacidad global. Antes de instalar un supervisor nuevo, validar su integración nativa de forma aislada y el procedimiento de reversión. Esta entrega no declara esa integración aprobada.

## Respaldo y recuperación

Existe evidencia histórica verificable de respaldo y restauración del despliegue Fase 1.1:

- Archivo de referencia: `/var/backups/la-plata-it-monitor-pilot/20261126T195345628Z-44213ffa.dump.cms`.
- Tamaño registrado: 66.517.144 bytes.
- SHA-256: `24e8a777d1b99d2208b0150b64f33b588ecd14b3dcc9f2c7433c7a5e1fc4c34e`.
- `restore-cursor-20261126/PRODUCTION.json` documenta dos restauraciones aisladas del mismo respaldo cifrado y comparación de todas las filas/tablas.

**Esto es referencia histórica, no una nueva comprobación del archivo actual.** Antes de activar: verificar existencia/integridad y custodia de claves, estado de backup.timer, último respaldo satisfactorio y cobertura hasta T0. Si corresponde obtener una copia nueva, usar el servicio cifrado existente y esperar su finalización real; registrar tamaño/hash/fecha sin exportar claves. No confundir el inicio asíncrono del servicio con copia terminada.

Guardar además `BEFORE.json` protegido con configuraciones estáticas y valores 900 de los dos DVR, release/hashes y referencias de auditoría. Conservar un respaldo del procedimiento de operación y las versiones existentes; no se reemplaza código en este piloto.

**La reversión normal es de intervalos, no restaurar PostgreSQL.** Restaurar una base por un problema de frecuencia podría borrar comprobaciones e incidencias nuevas. Una recuperación de desastre sería una operación distinta y requeriría autorización específica.

## Línea base y comparación

La referencia adjunta abarca **27/11 08:56:02,893 → 28/11 08:56:02,893 Paraguay**. Antes de la activación debe actualizarse, si quedó antigua, a una ventana completa `[T0−24 h,T0)` del mismo release y configuración.

Capturar en una transacción READ ONLY/REPEATABLE READ los checks terminados hasta el corte, IDs, timestamps, latencia, categoría, consulta real y caché fría/caliente; no exportar XML, IP, credenciales ni URLs. Conservar el resultado de esa captura y su hash. Comparar después contra esa referencia congelada; no volver a calcularla sobre una producción que sigue cambiando.

Comparar **por DVR**, tipo de tarea, franja local y caché fría/caliente. No mezclar 01 y 03 para compensar una degradación individual. Usar 04/05 a 15 minutos como controles pasivos, y comprobar 07/17/35 a cinco minutos sin modificarlos. Mantener por separado la advertencia existente de grabaciones 08, que no es una falla nueva del piloto.

## Observación automática de 24 horas propuesta

La especificación está en [AUTOMATIZACION.md](AUTOMATIZACION.md). El motor de decisión puro está implementado y probado en `decision.cjs`. La plantilla de métricas `OBSERVACION.sql` usa exclusivamente lectura y límites SQL. **No hay timer instalado, proceso observando ni fecha de activación fijada.**

- **T0:** instante del recibo que confirme ambos DVR a 300 y ninguna otra configuración estática cambiada.
- **Fin:** T0 +24 h exactas, UTC en artefactos y presentación en Paraguay. No calcularlo usando la hora local del equipo Windows.
- Muestreo cada 60 s, sin llamadas a DVR ni diagnósticos. Agregados de ejecución y cola sobre 15 min; latencias por DVR sobre hasta 2 h, mínimo 20 lecturas nuevas para aceptar un percentil.
- La API individual conserva `next_due_at` al cambiar el intervalo. El primer check puede esperar el vencimiento previamente guardado, hasta cerca de 15 minutos. Ese plazo se registra y se distingue del incumplimiento posterior de la cadencia de 300 s. No adelantarlo ni lanzar un diagnóstico para llenar la muestra.
- No aprobar por tener pocas lecturas: durante el calentamiento, mostrar «Muestra insuficiente». El recuento esperado se calcula desde el primer vencimiento conservado, no se exigen 288 checks si la primera ejecución del piloto ocurrió después de T0.
- Conservar errores/timeouts en los percentiles. Los checks omitidos o sin consulta real no cuentan como éxito del DVR. Una pérdida de observación deja un hueco explícito.
- Ante degradación, solicitar al ejecutor restringido la restauración exclusiva de 5 y 11. Al completar 24 h, **propuesta conservadora: exportar/cerrar evidencia y volver a 900 por defecto**, sin ampliación ni continuidad a 300 autónomas. Mantener 300 posteriormente necesitaría revisión/autorización.

## Criterios medibles propuestos

Son condiciones del piloto, no cambios de reglas de incidencias. Revalidar la referencia antes de fijar definitivamente los umbrales.

| Métrica | Aceptación / observación | Reversión propuesta |
|---|---|---|
| Latencia p95 por DVR | ≤2.000 ms Y ≤1,25× su línea base; mínimo 20 checks | Tres evaluaciones malas con **check nuevo**, sin contar tres veces el mismo p95 |
| Referencia actual 01 / 03 | Límites derivados: **585,625 / 605,75 ms** | Si la nueva base difiere, revisar y fijar otra versión del plan antes de activar; no relajar durante el piloto |
| Timeouts | Registrar todos; cierre de 24 h ≤0,5% por DVR, sin degradación sostenida | ≥2 timeouts y tasa >2% en ventana ≥20 checks, en tres evaluaciones con lecturas nuevas; no esconder un timeout aislado |
| Retraso de scheduler | p95 ≤5 s; máximo ≤30 s | Tres muestras frescas que excedan; **>60 s** requiere detención inmediata del piloto |
| Cola | ≤10 pendientes elegibles y sin crecimiento sostenido | Más de 10 en tres muestras de un minuto |
| Cadencia reloj | p95 de separación ≤330 s, máximo ≤360 s; no modificar 300 s | Gap >450 s atribuible al programador o degradación sostenida: revisión y reversión |
| General piloto | Separación habitual ≤330 s después del primer vencimiento | Última lectura con antigüedad >450 s: decisión crítica; distinguir fallo del observador de ausencia real de check |
| PostgreSQL | Total de conexiones de la base ≤8, incluida la del observador; sin rechazos | >8 durante tres muestras; rechazos SQL/indisponibilidad requieren parada segura y operador si no puede revertirse |
| Estados PostgreSQL | Cero idle in transaction si existe visibilidad suficiente | Valor oculto es desconocido, no cero; no ampliar permisos para ocultar ese problema |
| Recursos | RAM <384 MiB; CPU <0,15 de un núcleo, es decir 60% de la cuota efectiva de 0,25 | Tres muestras fuera de límite; OOM/guardián/HTTPS son críticos |
| Integridad | Cero duplicados; sin leases vencidos no recuperados; sin cambios ajenos | Fallo crítico inmediato; no cerrar incidencias para mejorar métricas |
| Observación | Muestras ≤90 s entre sí, sin campos críticos desconocidos | Hueco visible, reinicio de contadores de degradación; tres lecturas incompletas solicitan retorno seguro |

El umbral de ocho conexiones **no modifica** `max_connections`, roles o pools; es un presupuesto propuesto para esta base. La auditoría observó tres conexiones puntuales y 3–4 en la ventana anterior. No equivale a comprobar consumo histórico máximo de todos los servicios del clúster.

El cierre requiere las 24 horas completas, comprobación de huecos, intervalos de los no participantes intactos, dos lecturas donde las reglas lo exijan e historial preservado. No declarar éxito solo porque nunca se disparó una reversión. Una afectación de relojes/grabaciones observada en la revisión integral obliga a rechazar el lote aunque las métricas del general sean buenas.

## Reversión individual propuesta

Para cada dispositivo, releer identidad, autorización, configuración y cambios administrativos desde T0. Si fue reemplazado, deshabilitado o modificado por otra persona: **bloquear esa reversión y pedir revisión**, sin reactivar ni sobrescribir.

Operaciones futuras exactas, a través del cliente administrativo existente y HTTPS validado:

```http
PATCH /api/monitoring/devices/5
Content-Type: application/json

{"confirm":"CONFIGURE_MONITORING","enabled":true,"interval_seconds":900,"check_method":"isapi"}
```

Repetir únicamente para `/api/monitoring/devices/11`, con el mismo cuerpo. Durante la activación, las dos mismas rutas usarían 300, después de autorización expresa. **Estos ejemplos no se ejecutaron.** No cambiar branches, runtime global, grabaciones o relojes.

La API actual no recibe `expected_revision` y el GET previo al PATCH no constituye compare-and-swap atómico. **Antes de autorizar una reversión automática hay que validar la coordinación exclusiva de los cambios administrativos o un mecanismo compatible de exclusión/conflictos.** No afirmar garantía contra un administrador concurrente por comparar dos GET. Si no puede garantizarse, dejar la reversión como acción del operador y no autorizar aún un piloto con restauración automática garantizada.

Después de restaurar: GET de ambos devuelve 900; comparar el mapa estático completo con BEFORE, guardar auditorías y recibos, comprobar drenaje, salud y continuidad. El próximo vencimiento conservado puede producir un primer check antes de 15 min: no forzarlo ni duplicarlo. No detener el backend ni restaurar una base.

## Comprobaciones para autorizar activación

- [ ] Permiso explícito para 01/03 a 300 durante 24 h, supervisión y retorno a 900; ningún otro equipo.
- [ ] Autorización administrativa vigente y revocable, solo en el mecanismo seguro existente.
- [ ] Identidad/estado/intervalos/hashes releídos; no hay piloto antiguo ni operación global en curso.
- [ ] Línea base congelada actualizada y BEFORE verificado; controles 04/05 definidos.
- [ ] Respaldo cifrado íntegro, restauración de referencia y custodia verificables; sin copiar claves.
- [ ] Observador de lectura y ejecutor limitado integrados/ensayados en aislamiento, con coordinación de cambios concurrentes y recuperación ante fallos de observación.
- [ ] SQL probado nativamente con PostgreSQL 16/rol de lectura y cgroups revisados; esta preparación no lo ejecutó.
- [ ] Criterios y cierre/retorno aceptados, persistencia tras reinicio y huecos visibles comprobados.
- [ ] Operador y canal de aviso definidos para fallo de autenticación/reversión.

**Pruebas realizadas ahora:** 18/18 del motor de decisión, sin red ni SQL: alcance exacto, repetición de p95, muestras nuevas, timeouts, desconocidos, conexiones, fallas críticas, huecos, calentamiento, lectura antigua, expiración de ventana y no mutación de entradas. Ver `PRUEBAS.log`. No es un ensayo nativo del supervisor ni autorización de activación.
