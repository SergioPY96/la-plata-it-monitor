# Administración — organización visual local, 24/11/2026

## Resultado

Se reorganizó **Dispositivos → Administración** en dos secciones sin eliminar controles ni alterar operaciones del backend.

**Administración general:** autorización y administración del inventario, Detectar equipo, Registrar dispositivo y configuración global de intervalos.

**Administración del DVR seleccionado:** selector, Editar dispositivo, Reemplazar DVR, monitoreo individual, credenciales, grabaciones automáticas e inventario de canales/asociaciones. Si se selecciona otro tipo de equipo, el encabezado se adapta y se conservan las funciones compatibles.

Las funciones secundarias siguen en apartados desplegables. Se compactaron márgenes, tamaños y mensajes. El formulario de dispositivo es el mismo de antes: registro lo muestra en el bloque general y edición en el bloque específico; mantiene sus eventos, validaciones y confirmaciones.

## Permisos y conservación de funcionalidades

- El selector conserva una única instancia, movida al bloque específico únicamente cuando se abre Administración. Mantiene valor y eventos al volver a Diagnósticos o Inventario.
- Dev bloquea ambos grupos administrativos mediante fieldsets separados. El selector queda fuera del bloqueo para poder consultar otro equipo.
- Los controles específicos permanecen bloqueados sin autorización administrativa. En el modo productivo de las pruebas, la autorización del inventario sigue accesible y los componentes conservan sus controles individuales de permisos.
- No se retiró ningún botón, formulario, input o select identificado de la Administración anterior. La regresión compara los controles originales y verifica que no se dupliquen IDs.
- No se modificaron handlers de confirmación, autenticación, transporte ni reglas del servidor. La autorización de lectura existente no adquiere privilegios nuevos.
- El aviso general identifica DESARROLLO · SOLO LECTURA. Las credenciales administrativas de producción no se recuperan ni reutilizan.

La validación del comportamiento productivo se hizo mediante fixtures locales y la suite existente; no se habilitaron escrituras ni se inició una sesión administrativa real para probar producción.

## Consultas y continuidad

Cambiar de pestaña o ampliar un apartado no añade peticiones. Se mantienen las lecturas existentes al seleccionar un equipo y la actualización del inventario ya implementada. No se ejecutaron diagnósticos manuales ni consultas nuevas a DVR.

El selector, los apartados abiertos, el foco y el desplazamiento se conservaron en Tauri real durante más de 30 segundos. Se mantuvo el equipo de sucursal 01 seleccionado al pasar por Inventario, Diagnósticos y Administración. No se agregó un temporizador.

Los formularios sin consultar no representan una configuración leída del servidor: los mensajes y estados de consulta existentes permanecen visibles dentro de sus apartados. No se reemplazaron los valores de PostgreSQL ni se aplicaron los valores iniciales de los formularios.

## Pruebas

| Validación | Resultado |
|---|---|
| Suite completa del cliente | **232 aprobadas, 0 fallos, 4 integraciones opcionales omitidas** |
| Estructura | Dos secciones; todos los controles anteriores identificados conservados; sin IDs duplicados |
| Dev / eventos sintéticos | Siete formularios y ocho botones administrativos rechazados sin otra petición |
| Modo productivo aislado | Componentes presentes, autorización accesible y controles individuales conservados |
| Tauri real | Todos los botones de ambos fieldsets bloqueados; selector operativo; cuatro comandos administrativos nativos rechazados |
| Transporte Dev | Intento de escritura desde la API del cliente rechazado antes de enviarlo |
| Responsive | 1366, 960 y 480 px, sin desbordamiento horizontal del documento |
| Continuidad | Selección, apartado abierto, foco y desplazamiento conservados durante el refresco existente de 30 segundos |

Las cuatro omisiones son las integraciones opcionales preexistentes; no se contabilizan como aprobadas. No se modificó PostgreSQL operativo ni se ejecutaron pruebas de escritura contra Ubuntu. El intercambio de sesión lectora existente se conserva; no habilita administración.

Evidencias: `client-full.log`, `NATIVE-REVIEW.json`, capturas y manifiesto `SHA256.json`.

## Archivos modificados

- `frontend/index.html`: dos secciones, grupos de controles y ubicaciones únicas para selector/editor.
- `frontend/js/device-views.js`: ubicación del selector y bloqueo visual de los grupos según el perfil/permiso; no solicita datos al cambiar pestañas.
- `frontend/js/inventory-app.js`: ubicación del formulario existente al registrar o editar, sin cambiar la operación ni su autorización.
- `frontend/css/visual-stage1.css`: estilos limitados a Administración y ocultación del selector común en Inventario, conservando su diseño compacto anterior.
- `desktop/test/administration-visual.test.js`: cuatro pruebas nuevas de estructura, permisos, continuidad y bloqueo de acciones.

Se conservaron las fuentes anteriores en `rollback/`. Los scripts de esta carpeta son instrumentación local de revisión, no instaladores ni herramientas para Ubuntu. No se modificaron verificadores de procedencia ni se generó un paquete productivo.

## Capturas y revisión personal

- [Administración, 1366 px](captures/administration-1366.png).
- [Administración, 960 px](captures/administration-960.png).
- [Administración, 480 px](captures/administration-480.png).
- [Credenciales desplegadas y bloqueadas](captures/credentials-disabled.png).

Se deja Tauri Dev abierto en Administración con el DVR real de sucursal 01 seleccionado. Para abrirlo posteriormente:

```powershell
Set-Location C:\Proyectos\la-plata-it-monitor
npm run desktop:dev
```

Para revertir únicamente esta propuesta, cerrar Dev y recuperar los cuatro archivos frontend de `rollback/frontend/`. No modificar el ejecutable instalado ni los archivos DPAPI.

El ejecutable productivo mantiene SHA-256 `BAC751AF380E9E7DBE7F9F38976C51F6C0EB4AB16633A7857DC899A5F1FFFD03`. No se modificó el acceso directo de producción. No hubo operaciones SSH ni cambios en Ubuntu, PostgreSQL, DVR, intervalos, incidencias, diagnósticos o reglas de monitoreo. No se realizó push ni despliegue.
