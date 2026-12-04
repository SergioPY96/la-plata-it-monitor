# Evaluación del piloto: ventana todavía pendiente

Comprobación de solo lectura del **20/11/2026, 10:21 de Paraguay** (`13:21 UTC`). Tanto Ubuntu como el reloj de esta sesión indican que aún no comenzó la ventana experimental de 15:30–17:00. No corresponde declarar finalizado o satisfactorio el piloto.

| Punto solicitado | Estado verificable ahora |
| --- | --- |
| Cuatro comprobaciones automáticas experimentales | **0**; el observador sigue esperando la ventana |
| Comparación moderna de canales 03–08 | Pendiente. Último check automático 648860, 10:15:44: método legacy `video_inputs`, seis canales `unverified` |
| Contraste de video | Se conserva la confirmación previa del usuario en iVMS para los seis canales; no sustituye las lecturas futuras |
| Incidencias, recuperaciones o contradicciones del piloto | No pueden evaluarse todavía: no hubo lecturas experimentales nuevas |
| Retirada de autorización | Aún no corresponde. Existe una autorización específica programada para DVR 01, con vencimiento absoluto 17:00:43; ahora no está dentro de su ventana efectiva |
| Sucursal 63 | Sin autorización experimental |
| Backend y HTTPS | Salud verificada: `ready=true`, TLS validado, programador activo |
| Guardián y trabajos de observación/reporte | Activos, estado del guardián satisfactorio |
| Intervalo DVR 01 | 900 segundos, conservado |
| Aumento real de solicitudes durante el piloto | Pendiente de medir al finalizar; esta revisión no hizo consultas a DVR |
| Reclasificación confiable o extensión a otros modelos | **No aprobada** antes de obtener y analizar los resultados |

El observador continuaba exportando su estado a las 10:20:19, con cero muestras y cero lecturas consecutivas. No existe aún un recibo final; eso es esperado antes de la ventana, no evidencia de un fallo.

El informe programado en Ubuntu quedará en:

```text
/var/lib/la-plata-it-monitor-pilot/channel-list-pilot-observer/data/INFORME-MUESTRAS.md
```

Al cerrar deben revisarse también `PILOT-FINAL.json` o `PILOT-STOPPED.json`, `PILOT-OBSERVATIONS.json`, los checks e incidentes guardados y los intentos ISAPI registrados antes/durante/después. Una declaración del propio observador de cero consultas adicionales no sustituye esa comparación de intentos del backend.

No se modificaron Ubuntu, PostgreSQL, intervalos, reglas, políticas ni DVR durante esta revisión. Solo se consultaron archivos, servicios, salud HTTPS y una transacción SQL `READ ONLY`. No se activó anticipadamente el parser ni se adelantó la reevaluación de compatibilidad.

**Conclusión:** la evaluación final solicitada sigue pendiente por tiempo. Debe realizarse después del cierre, sin convertir muestras anteriores o referencias iVMS previas en cuatro comprobaciones nuevas.
