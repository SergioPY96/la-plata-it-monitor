# Auditoría real de las primeras 24 horas

Estado al 13/11/2026: **pendiente por ventana temporal incompleta**. No hay ejecución futura programada; estos archivos son preparación local y no ejecutan tareas en segundo plano.

- Despliegue: 13/11/2026 15:19:04,665 Paraguay (`2026-11-13T18:19:04.665Z`).
- Ventana posterior exacta: hasta 14/11/2026 15:19:04,665 Paraguay.
- Ventana anterior comparable: las 24 horas inmediatamente previas al despliegue.
- La evaluación parcial anterior está en `../isapi-cache-followup-20261113/INFORME.md`; no debe presentarse como auditoría diaria.

## Recopilación después del vencimiento

Reutilizar `../isapi-cache-followup-20261113/collect.py` para estado del servicio/guardián, integridad, errores, cola, intervalos y métricas generales. Su campo `complete_24h` debe ser `true`; el corte está limitado a las primeras 24 horas aunque la consulta se realice más tarde. La cola e inventario son fotografías del momento de ejecución, no una reconstrucción retroactiva de la cola.

Complementar con `AUDITORIA.sql`, mediante psql en la base `laplata_monitor_pilot`, pasando `deployed` desde el recibo protegido `APPLIED.json` del servidor. No contiene secretos ni necesita migraciones. Ejecuta únicamente una transacción de lectura; antes de las 24 horas sale con código 3 y no consulta las métricas. No se instaló ni ejecutó este archivo en Ubuntu durante esta preparación.

## Criterios del informe final

1. Verificar release e integridad; identificar cualquier reemplazo, reinicio, cambio administrativo o intervalo modificado durante la ventana.
2. Presentar por DVR consultas/trabajo, media, p95, errores y tamaños de muestra. Comparar cada DVR consigo mismo; no promediar p95 individuales para obtener un p95 global.
3. Separar caché de identidad fría/caliente y exponer además preferencia de ruta y omisión de eventos. Esas cachés pueden vencer en momentos diferentes. Un DVR moderno que no utiliza ruta alternativa no debe clasificarse como frío solo por ese motivo.
4. Obtener renovaciones reales mediante timestamps y peticiones efectivamente realizadas. Una consulta nueva no prueba por sí sola vencimiento: también puede responder a cambios de identidad, credenciales, destino, fallos o un diagnóstico manual. Correlacionar con auditoría y comprobaciones previas; no confundir reprobar normalmente una ruta moderna compatible con renovar una ruta incompatible de seis horas.
5. Cuantificar errores por categoría y dispositivo. Un diagnóstico interrumpido temprano no debe contarse como ahorro producido por la caché.
6. Para aperturas y recuperaciones, revisar las comprobaciones fuente y sus predecesoras, autorización vigente, rachas y evidencia fresca. Preservar las reglas especiales de eventos HDD; no cerrar por `No verificable` ni por estado puntual normal del disco.
7. Consultar las sucursales 01–05 sin modificar su programación. En la última fotografía seguían a 900 segundos; no existe evidencia de un piloto de cinco minutos activado.
8. Evaluar la recomendación según backlog observado, cadencia, errores, recursos, guardián y resultados de caché. No interpretar dos fotografías de cola vacía como ausencia de picos durante 24 horas ni las simulaciones previas como tráfico real.
9. Emitir recomendación de piloto 01–05 antes de cualquier cambio. No activar intervalos ni dispositivos con esta auditoría.

Si faltan observaciones o no hubo recuperaciones reales, declararlo expresamente. No consultar DVR manualmente ni provocar fallas para completar casos. El siguiente paso sigue condicionado a completar el tiempo de observación; estos archivos no sustituyen el informe final.
