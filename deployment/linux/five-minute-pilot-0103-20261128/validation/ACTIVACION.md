# Activación futura de 01 y 03 — procedimiento condicionado

> Seguimiento: [If-Match quedó corregido en desarrollo y laboratorio](../../pilot-0103-concurrency-20261128/INFORME.md). La secuencia condicional vigente propuesta está en [PROTOCOL.md](../../pilot-0103-concurrency-20261128/PROTOCOL.md); no usar llamadas incondicionales del borrador anterior para el piloto. Producción no fue actualizada.

**No ejecutar la activación con la versión actual de la API.** Falta una precondición atómica de configuración para garantizar la reversión frente a modificaciones concurrentes. Esta entrega no concede autorización ni contiene un comando que instale/active el piloto.

## Condiciones previas pendientes

1. Implementar y ensayar un mecanismo compatible de revisión condicional en la API, conservando HTTPS/autorización/guardián. Rechazar cambios con revisión antigua sin escribir; probar administrador concurrente e idempotencia real. No copiar a producción las tablas/triggers de prueba ni usar escritura SQL directa como atajo.
2. Integrar el colector de solo lectura y ejecutor restringido con ese mecanismo; validar unidad/lock, cgroups, revocación, errores, reinicio, evidencia y cierre en Linux aislado. El núcleo probado no sustituye esa integración y no se instala solo.
3. Autorizar expresamente **DVR 5/sucursal 01 y DVR 11/sucursal 03**, 900→300 durante 24 h, observación y retorno individual a 900. Definir responsable/canal de aviso cuando la restauración no sea posible.
4. Revalidar en ese momento permiso administrativo, salud HTTPS/guardián/runtime, identidades, release, esquema, disponibilidad de respaldo cifrado y claves. Capturar BEFORE con todas las configuraciones estáticas y revisión para el control condicional.
5. Actualizar la referencia si cambió la ventana/release; congelar los resultados y hashes. `PLAN-VALIDATED.json` conserva la lectura del 28/11 10:24 Paraguay; no mantener una referencia antigua indefinidamente.

## Secuencia después de resolver el bloqueo y recibir autorización

1. Instalar únicamente las herramientas propias de observación/reversión aprobadas, conservando el backend y los timers existentes. El observador debe tener solo rol de lectura; el ejecutor obtiene la autorización únicamente en su proceso protegido.
2. Guardar configuración y revisiones de 5/11, vencimientos existentes y mapa de los otros 61 DVR. Confirmar que no hay otra operación de intervalos en curso.
3. Mediante la API administrativa con control condicional aprobado, configurar exclusivamente `5` y `11` con `interval_seconds=300`, `check_method=isapi`, `enabled=true` y confirmación `CONFIGURE_MONITORING`. No usar la operación global ni actualizar branches/runtime/grabaciones.
4. Si solo una operación termina, restaurarla de manera condicional antes de declarar el piloto iniciado. Un fallo/conflicto impide continuar con el otro equipo sin revisión.
5. Releer y verificar que ambas configuraciones y ninguna otra cambiaron. Crear recibo protegido con **T0** exacto, cierre inmutable **T0+24 h**, revisiones/propiedad y permiso limitado. Activar el timer exclusivo de observación a 60 s. No anunciar observación automática si no existe primera muestra verificable.
6. Respetar los próximos vencimientos conservados; no lanzar diagnósticos ni adelantar trabajos para llenar la muestra. El calentamiento no es evidencia normal ni incumplimiento antes del primer vencimiento esperado.
7. Comparar por equipo con la base congelada, separar caché fría/caliente, conexión de consulta y retraso de scheduler. Supervisar también 04/05 como controles y relojes/grabaciones sin modificar sus frecuencias.
8. Ante degradación, registrar intención y restaurar únicamente el equipo autorizado con revisión/propiedad coincidentes. Si cambió un administrador, bloquear esa operación sin sobrescribirlo. Si SQL/HTTPS impide restaurar, registrar pendiente y avisar; nunca declarar restauración ficticia.
9. Al cierre: última muestra e informe, retorno propuesto a 900 de ambos, GET/recibos de verificación, comparación de configuración y cierre del timer propio. No extender la ventana por reinicio ni ampliar dispositivos automáticamente.

## Umbrales propuestos, actualizados

- p95 de check por DVR: **01 ≤584,6875 ms; 03 ≤568,4375 ms**, y ambos ≤2.000 ms; mínimo 20 checks. Tres evaluaciones malas con **resultados nuevos** para solicitar reversión.
- Timeouts: registrar todos; reversión por ≥2 y tasa >2% en al menos 20 checks, persistente en tres lecturas nuevas. Cierre diario ≤0,5% por DVR y revisión individual de cada error. No ocultar un error mientras se espera muestra.
- Retraso: p95 ≤5 s, máximo ≤30 s. Tres muestras malas o >10 pendientes persistentes solicitan retorno; >60 s es crítico.
- PostgreSQL: presupuesto propuesto ≤8 conexiones de la base, incluida observación. Tres muestras por encima solicitan retorno; estados no visibles son desconocidos. No cambiar pools ni max_connections.
- Cero duplicados, leases vencidos no recuperados, fallas de guardián/HTTPS y pérdida de autorización. Gap de reloj >450 s y lectura general envejecida >450 s son críticos. No modificar reglas de incidencias.
- RAM <384 MiB; CPU <0,15 de un núcleo durante tres muestras, sin OOM/presión. Estos valores son límites de evaluación, no métricas nativas de carga obtenidas por el ensayo virtual.

No cambiar estos umbrales durante la ventana para conseguir aceptación. El cierre requiere revisión de las 24 h completas y de cualquier hueco; `completed_restored` significa retorno comprobado, **no aprobación de rendimiento**.

## Reproducir únicamente las pruebas locales

Desde la raíz del proyecto:

```powershell
node --test deployment/linux/five-minute-pilot-0103-20261128/decision.test.cjs deployment/linux/five-minute-pilot-0103-20261128/observer.test.cjs
```

Las pruebas nativas requieren el laboratorio QEMU restringido y sus rutas protegidas. `RUN-NATIVE.sh` inicializa únicamente un clúster nuevo de laboratorio; `RETRY-FINAL.sh` reinicia y recrea su base desechable. **No ejecutarlos en Ubuntu de producción:** se niegan fuera de `monitor-phase11-lab` y el test exige `PILOT_NATIVE_LAB=1`, base `pilot_0103_lab` y puerto 56439. Los logs finales son `NATIVE-FINAL.log` y `NATIVE-ENV.log`.
