# Compatibilidad con el despliegue real de Ubuntu

Fecha: 11/11/2026. Fuente remota: salida de deployment.json proporcionada por el operador mediante SSH y sudo. No se verificó aún el contenido completo del manifiesto/árbol instalado.

## Decisión

**No ejecutar la-plata-linux-6542-compatible-r4c.zip en este servidor.** El paquete está construido contra la referencia original 6.5.18-r3; la instalación actual es un despliegue adoptado y endurecido, actualizado a 6.5.40. El nombre production-6518 de sus herramientas no implica que conserve la revisión original de esas herramientas.

| Campo | Instalado | Esperado por r4c |
| --- | --- | --- |
| stage | 6.5.40 | Referencia 6.5.18 |
| schemaHash | 1e37e2866cdf2b58ab3689e0eafb24bd8c821fead38d7c2bcd93a39c95d537a7 | 8448646b8b53d0dd947d2ce446b8ec3ea8d14dd5afff02e1126221f6e26b6695 |
| toolingHash | 53cf061cd7e37e51dfdf618dbf79e7de54e5900aad26145187e8b63624f1fba0 | 27ff7e1409c319cd2926c56619de8f91b85930b038d238de91c00f579a3bf139 |

Release actual: 20261110T185314Z-7e729b7c. Release previous: 20261110T184637Z-2fb4418c. adoptedStage=6.5.20; bootHardeningStage=6.5.32; revision=11.

La salida SSH inicial confirmó servicio activo y habilitado, Node 24.18.1. No se ejecutó stop, migración, cambio de selector, modificación de atestaciones ni consulta a DVR durante esta revisión.

## Mecanismo existente encontrado

deployment/linux/production-6540/server.py y su informe corresponden al mismo release e identifican el mismo sourcePackageSha256: 6cc174324d469b24810eb3c68b56a7413065e81144f2a2e75c5d8d620ba5da2c.

Ese procedimiento reutiliza funciones de production-6532-upload/server.py del servidor, valida integridad instalada, toma respaldo, ejecuta un ensayo PostgreSQL 16 aislado, aplica una migración aditiva, conserva las entradas linux del manifiesto vigente y vuelve a emitir autorización persistente mediante authorization.cjs. También define un rollback conservando la migración. No utiliza la operación update sin cambios del manager original 6.5.18.

Por ello, la transición futura correcta es **despliegue 6.5.40 / ledger 018 → código 6.5.42 / ledger 019**, manteniendo el tooling real 53cf... y los controles de arranque 6.5.32. No editar deployment.json para hacerlo coincidir con r4c ni copiar las herramientas originales sobre las actuales.

## Pendientes antes de instalar

1. Verificar por lectura el manifiesto actual y los hashes de sus herramientas contra los archivos instalados; comprobar el ledger completo y el estado de permisos/default privileges para la tabla nueva.
2. Preparar una revisión nueva del procedimiento 6.5.40, restringida al estado y hashes observados y a 019 con SHA 28e230e34ebf112a86b86356a09a41e751af037a41b23b135cef4de83805736e. No reutilizar el ZIP r4c para esa revisión.
3. Verificar respaldo cifrado y recuperación antes de la pausa. Los datos proporcionados ahora no acreditan esa comprobación.
4. Ensayar las operaciones nativas con datos/simuladores aislados, sin dispositivos físicos; luego realizar la pausa autorizada y el cambio de release únicamente si pasan las comprobaciones.

La autorización del usuario para actualizar continúa vigente; esta incompatibilidad técnica impide aplicar el paquete anterior. No se declara instalada la funcionalidad 6.5.42.
