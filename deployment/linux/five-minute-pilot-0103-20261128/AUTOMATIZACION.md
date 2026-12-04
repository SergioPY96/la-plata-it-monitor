# Especificación de observación automática — no instalada

> La [validación posterior](validation/INFORME.md) incorpora el núcleo `observer.cjs`, almacenamiento durable y pruebas Linux/PostgreSQL. La integración productiva y su ejecutor continúan bloqueados por falta de control condicional atómico; no hay observación real iniciada.

Esta entrega prepara la política, parámetros y consulta, **no un servicio completo aprobado para instalar**. No se ejecuta ningún cambio ni temporizador al abrir estos archivos. `decision.cjs` solo emite decisiones; no tiene cliente HTTP, acceso SQL, credenciales ni ejecutor de reversión.

## Reutilización e integración pendiente

Reutilizar el patrón de `../restore-cursor-20261126/observe.py`: rol existente `lp_monitor_pilot_backup`, archivo de servicio PostgreSQL protegido por root, `default_transaction_read_only=on`, validación de rol/base/no superusuario/sin permisos de escritura. No reutilizar las rutas ni el alcance de `cache-jsonb-pilot-review`.

`OBSERVACION.sql` está preparada con transacción de solo lectura/repeatable read, timeout 5 s, lock 1 s, sin paralelismo y parámetros psql `pilot_start` y `cutoff`. Retorna métricas por DVR y trabajo, identidad de sesión, conexiones y configuración estática sin direcciones ni secretos. **No se ejecutó ni validó su plan nativo aquí.**

El integrador debe añadir, mediante lecturas ya disponibles:

1. Pendientes elegibles y edad real de cola, excluyendo leases activos; duplicados y expiraciones no recuperadas. Distinguir retraso programado→inicio de duración inicio→fin.
2. Estado del guardián y HTTPS mediante el verificador existente, sin generar diagnósticos ISAPI; delta de CPU por tiempo monotónico, RAM, PID y cambios de arranque.
3. Separaciones del reloj y de grabaciones, sin exponerlas como cero si no hay muestra; clasificación por dispositivo de los timeouts ya conocidos.
4. Hash/igualdad del mapa estático completo frente a BEFORE, admitiendo solo 900→300 de los IDs 5/11. Calendarios, perfiles, grabaciones, otros equipos y concurrencia permanecen iguales.
5. `lastFinishedAt`, `latestCheckId`, `firstDueAt` y procedencia de cada lectura. El motor no vuelve a incrementar una infracción de latencia al recibir varias veces el mismo check. La espera al primer vencimiento conservado es calentamiento, no lectura satisfactoria.

Las conversiones a `scopeMatches`, `authorized`, `releaseMatches` y estados de salud requieren evidencia real del consumidor confiable. No se asignan `true` constantes para activar el motor. No suministrar secretos al motor ni escribirlos en la evidencia.

## Programación propuesta

- Un oneshot exclusivo, cada **60 s**, y disparo de cierre exactamente T0+24 h. Configuración por root tras autorización; no cambiar timers existentes. `Persistent=yes` para retomar después de una caída, sin ejecutar consultas históricas a DVR.
- T0 y fecha de cierre inmutables guardadas en un artefacto protegido. Reiniciar Ubuntu no extiende el piloto. Si el servidor vuelve después del fin, recopilar estado final disponible y solicitar restauración; no presentar el apagado como observación completa.
- Procesos de lectura y reversión separados: el observador nunca recibe token administrativo. El ejecutor futuro solo puede actuar sobre 5/11, valida alcance/release/autorización y conflicto, y utiliza la API existente con certificado verificado. Su coordinación atómica/exclusiva sigue pendiente de ensayar.
- Muestreo sin solapamientos (flock), una conexión de lectura, tiempo máximo por consulta 5 s y máximo de oneshot 45 s. Propuesta de límites para validar: CPUQuota=5%, MemoryMax=96M, TasksMax=16; restricciones filesystem y salida de red compatibles con PostgreSQL loopback y verificaciones HTTPS autorizadas. No copiar una unidad antigua sin revisar slice/cgroups y permisos actuales.
- Escrituras solo de evidencia protegida: directorio dedicado 0700, archivos 0600, sin symlinks ni paths de usuario. Resumen por muestra ≤8 KiB, máximo 1.441 muestras y 16 MiB de log; estado y cierre mediante reemplazo atómico. Los snapshots completos de configuración se guardan solo al inicio, cambios y cierre; no repetirlos cada minuto en el log.
- Alcanzar un límite o no poder persistir evidencia se registra como fallo de observación; no truncar silenciosamente para declarar aceptación. Retención propuesta: 7 días en el servidor y copia de informe/hashes a destino aprobado; sin limpieza automática de backups ni histórico del monitor.

## Decisiones y cierre

`PLAN.json` fija la propuesta de límites; `decision.cjs` emite `observe`, `observation_warmup`, `observation_incomplete`, `rollback_required`, `blocked_requires_operator` o `restore_at_window_end`. Son recomendaciones locales sin efectos operativos.

La aceptación final también debe revisar ventanas completas, controles externos, reloj, grabaciones, caché y reglas de incidencias; no se deduce únicamente de `observe`. El motor probado no implementa el análisis integral ni el ejecutor de restauración.

Ante autorización perdida o cambio externo de alcance/release, bloquear el ejecutor para no sobrescribir otros cambios. Ante indisponibilidad SQL/HTTPS, la reversión puede no ser técnicamente posible en ese instante: registrar `rollback_pending`, avisar al operador y reintentar de forma acotada cuando se recupere. Nunca escribir directamente en PostgreSQL para eludir autorización.

Al cierre propuesto: guardar última muestra + informe de comparación, solicitar retorno de 5/11 a 900, verificar ambos recibos y mapa de configuración, guardar resultado y detener únicamente el timer propio. Si la reversión falla, no marcar `completed/restored`; conservar fallo visible para el operador. Nunca ampliar automáticamente el lote.

## Ensayos pendientes antes de instalar

Validar integración en Linux/PostgreSQL 16 aislado: lectura con el rol existente; denegación de escrituras; consultas con inventario completo; timeouts de colector; reinicio antes/después de guardar estado; IDs/release alterados; revocación; fallo de API y restauración parcial; administrador concurrente; cierre exacto; límites de log; ausencia de llamadas ISAPI y de cambios en otras agendas. El cierre y la reversión deben producir recibos reales en laboratorio.

Ejecutable ahora, exclusivamente local:

```powershell
node --test deployment/linux/five-minute-pilot-0103-20261128/decision.test.cjs
```

No hay comando de activación en esta entrega. La observación real sigue **no instalada y no iniciada** hasta completar integración/ensayos y recibir autorización.
