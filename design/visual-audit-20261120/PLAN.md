# Plan propuesto de implementación

Estado: pendiente de revisión. **Este documento no autoriza despliegues ni cambios de producción.**

| Etapa | Cambio | Impacto / riesgo | Condición para continuar |
|---|---|---|---|
| 0. Contratos | Fijar ejemplos de respuestas actuales y matriz de permisos/estados; capturas de referencia y pruebas de navegación. | Alto valor de protección; bajo riesgo. | Reproducir los comportamientos actuales sin contactar DVR. |
| 1. Continuidad y claridad | Conservar datos ante errores, distinguir autorización/conexión, renovación sin vaciar selección, textos consistentes y acceso alerta→canal. | Alto impacto; bajo a medio riesgo por el ciclo de sesión. | Pruebas 401/403, desconexión/recuperación, cambio de servidor, permisos revocados, renovación y filtros. Nunca mantener acceso no autorizado. |
| 2. Navegación compartida | Seis entradas, historial propio y detalle único de DVR. | Alto impacto; riesgo medio por coordinación entre módulos. | Volver conserva filtros/página/foco; todos los accesos abren el mismo ID/canal; navegación no dispara diagnósticos. |
| 3. Sucursales e inventario | Lista buscable de 65 locales, detalle contextual, inventario compacto y pendientes. | Alto impacto para operación diaria; riesgo medio. | 0, 1 y varios DVR por local; múltiples tipos; equipo reemplazado; paginación y totales globales correctos. |
| 4. Administración | Reubicar formularios y opciones avanzadas sin cambiar contratos, permisos o confirmaciones. | Impacto medio; riesgo mayor por escrituras existentes. | Pruebas de cada acción y cancelación; secretos fuera de almacenamiento plano; ninguna activación implícita. |
| 5. Aceptación Windows | Tauri real, WebView2, DPI, tamaños mínimos, teclado, sesiones, refresh real y empaquetado. | Obligatoria antes del despliegue. | Regresiones aprobadas y versión anterior recuperable; actualización controlada solo del cliente si la API actual resulta suficiente. |

## Matriz de conservación funcional

| Función actual | Ubicación propuesta | Lo que debe preservarse |
|---|---|---|
| Panel, conteos y observaciones | Panel general | Alcance global vs filtrado, categorías y frescura; cero incidencias no demuestra salud. |
| Consulta de sucursales y cámaras | Sucursales y detalle DVR | Estados parciales, metadatos y separación señal/grabación. |
| Incidencias y seguimiento | Alertas / Historial | IDs, notas, confirmaciones, recuperaciones, estados y trazabilidad. |
| Campana e historial de avisos | Encabezado y vista de notificaciones | Conteos no leídos, lectura individual/global, filtros y auditoría. Leer no resuelve. |
| Registro y detección | Dispositivos → Incorporar | IP propuesta corregible, autorización de destino, transporte aprobado y vista previa. |
| Edición, desactivación y reemplazo | Detalle → Administración | Servidor valida escrituras, dispositivo nuevo independiente, historial anterior intacto. |
| Credenciales y DPAPI | Administración contextual / Configuración | Credenciales DVR solo servidor; autorización Windows protegida y revocable. |
| Programador, intervalos y configuración global | Configuración / detalle según alcance | Autorización, confirmación, previsualización de afectados y reversión existentes. Ningún cambio en esta auditoría. |
| Diagnósticos manuales e historial | Detalle DVR | Botones explícitos, progreso, resultados fechados y manejo de compatibilidad. |
| Grabaciones manuales/automáticas | Detalle → Grabaciones / Administración | Períodos, política por movimiento/continua, límites, cobertura y perfiles horarios existentes. |
| HDD, eventos, reloj y metadatos | Pestañas de detalle | Sin nuevas reglas ni equivalencias falsas entre salud, configuración y evidencia. |

## Criterios de aceptación

1. Abrir/actualizar/navegar solo consulta información guardada; no añade consultas ISAPI ni trabajos de diagnóstico.
2. Comparar solicitudes por pantalla antes/después con servidor simulado: métodos, destinos, permisos y frecuencia. Evitar que varias vistas visibles multipliquen el polling de un mismo recurso.
3. Refresco de 30 s, renovación de sesión, desconexión y recuperación conservan contexto, formularios y datos permitidos. No confundir carga/error con lista vacía.
4. Revocación y cambio de servidor limpian/restringen información conforme a los controles actuales. Backend conserva su validación administrativa.
5. No cambiar clasificadores, doble confirmación, recuperación, intervalos, registros históricos ni flags del piloto 01.
6. Mismos estados de ejemplo en Sucursales, Dispositivos y detalle; comunicación, HDD, señal, grabación y monitoreo siguen siendo dimensiones distintas.
7. Probar 65 sucursales, equipos sin verificar, sin comunicación, parciales y con fallas; varios DVR y otros tipos por sucursal; historial de reemplazados; paginación y filtros persistentes.
8. Probar mínimo 480×560, ventana 960×720 y 1366×768, escalado Windows 100/125/150 %, teclado, foco al abrir/cerrar detalle y contraste. Tablas con encabezados y nombres de controles accesibles.
9. Mantener artefacto anterior del cliente y posibilidad de reversión. Si surge dependencia de una API nueva, detener ese alcance y revisarlo antes de actualizar Ubuntu.

## Reproducir esta auditoría

Desde PowerShell, en el proyecto local y con las dependencias de escritorio ya instaladas:

```powershell
Set-Location 'C:\Proyectos\la-plata-it-monitor'
node design/visual-audit-20261120/capture-current.cjs
node design/visual-audit-20261120/validate-mock.cjs
Start-Process 'C:\Proyectos\la-plata-it-monitor\design\visual-audit-20261120\MAQUETA.html'
```

Los scripts abren Edge headless con un servidor efímero de archivos en loopback y cierran ambos al terminar. Interceptan solicitudes para impedir conexiones externas de las páginas. No ejecutan backend ni comandos remotos. La maqueta también se puede abrir como archivo local; los PNG permiten revisarla si el navegador restringe recursos locales.

La comparación de fuentes usa `FUENTES-SHA256.json`, creado antes de los bocetos. Si en el futuro cambian las fuentes legítimamente, esta comprobación fallará: no sobrescribir esa referencia para afirmar que las fuentes originales no cambiaron.
