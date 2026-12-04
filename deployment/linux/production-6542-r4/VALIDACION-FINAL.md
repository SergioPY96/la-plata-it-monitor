# Validación final de 6.5.42-r4c

## Decisión técnica

**NO APROBADO para despliegue en producción.** Esta revisión confirmó integridad y aceptación estática del formato. No hay evidencia de actualización, arranque y rollback reales bajo las condiciones Linux exigidas, ni de restauración del respaldo cifrado actual.

No se accedió al servidor operativo, no se detuvo su monitoreo y no se contactaron DVR. El ZIP r4c y los artefactos anteriores se conservaron intactos.

## Comprobaciones de esta revisión

| Validación | Resultado |
| --- | --- |
| SHA-256 del ZIP | Coincide: 2a665a01591842f28f2728528191db784d743d77b852f4d641c579f9fa8cc0d7 |
| Extracción nueva del ZIP | Verificador incluido ejecutado satisfactoriamente |
| Hashes de archivos/manifiestos | Aceptados por las bibliotecas de referencia 6.5.18 |
| Manager 6.5.18, operación plan | Acepta bundle de código; no inicia ni migra |
| Migración empaquetada | Exclusivamente 019; SHA exacto comprobado |
| Ubuntu aislado disponible | No se encontró una distribución WSL registrada ni runtimes Docker/Podman/Multipass, Hyper-V, VirtualBox, VMware o QEMU utilizables en este equipo |
| PostgreSQL 16 local | No disponible; solo PostgreSQL 18 |
| Node local | 22.17.1; no reproduce Node 24 del servidor |
| Ensayo privilegiado completo | No ejecutado |
| Rollback real ante fallo | No ejecutado |
| Restauración de respaldo cifrado real | No ejecutada; no hay un respaldo identificado/disponible en los artefactos locales ni destino Linux aislado asignado |

La evidencia estructurada está en VALIDACION-FINAL.json. Las pruebas previas Windows/PostgreSQL 18 siguen siendo evidencia local; no se contabilizan como pruebas nativas nuevas.

## Bloqueos concretos

1. Falta una VM Ubuntu 24.04 descartable con acceso administrativo autorizado y PostgreSQL 16. Instalar un hipervisor/WSL o reiniciar este equipo de trabajo no es un ensayo aislado ya disponible. No se identificó otro destino SSH de laboratorio.
2. Falta una copia verificada de las herramientas, unidades, políticas y atestaciones **actualmente instaladas**. El manager del ZIP de referencia 6.5.18-r3 no demuestra que las herramientas del servidor con cambios posteriores sean idénticas. No se deben sustituir políticas actuales por las antiguas para que el ensayo pase.
3. Falta identificar el respaldo cifrado real por fecha, tamaño y SHA-256, y habilitar su lectura y descifrado dentro del laboratorio. Existe documentación de custodia anterior en Documentos; no se abrieron sobres ni claves. El recibo de custodia no equivale a restaurar el respaldo actual.
4. El paquete dividido requiere un control operativo de ledger 001–018 antes de invocar el migrador. El manager intacto no impone por sí solo esa transición SQL: solo se probó su operación plan. Debe verificarse este flujo bajo el guardián real, incluyendo permisos runtime sobre la tabla nueva, antes de aceptarlo.

## Ensayo requerido al disponer del laboratorio

1. Crear VM descartable con Ubuntu 24.04, systemd 255, cgroups v2, Node 24 aprobado, PostgreSQL 16 y nftables. Dimensionarla según el servidor y conservar snapshot inicial.
2. Bloquear salida a todas las redes reales de sucursales y a la IP del PostgreSQL operativo. Los destinos ISAPI del laboratorio deben ser simuladores dentro de la red aislada. La política nftables del ensayo debe conservar su estructura y reglas de rechazo; documentar cualquier sustitución de destinos de prueba.
3. Importar herramientas y políticas verificadas del perfil actual. Aprovisionar secretos, CA y credenciales ficticios para el backend de ensayo. No arrancar una copia restaurada con autorización persistente y destinos reales accesibles.
4. Restaurar primero el respaldo real en un clúster de recuperación sin salida de red y sin backend conectado. Descifrar mediante el custodio autorizado, usando memoria/pipe o temporales protegidos según el procedimiento del formato real; no pasar claves por argumentos ni guardarlas en informes. Comparar inventario, ciphertext, canales, checks, incidencias/eventos, notificaciones, autorizaciones y configuración mediante huellas/controles agregados, sin publicar filas.
5. Separar la restauración de integridad de la copia destinada a ejecución. En esta última aplicar únicamente las sustituciones de laboratorio documentadas, bloquear monitoreo real y usar simuladores. Las huellas originales deben conservarse para demostrar la restauración antes de dichas sustituciones.
6. Preparar ledger 001–018, comprobar CHECK-018.sql y todos los hashes instalados. Ejecutar el migrador 6.5.18 y el manager update sin omitir gates, con el servicio de laboratorio parado/deshabilitado. Comprobar 019 exacta, permisos del runtime, integridad y salud HTTPS/PostgreSQL del backend 6.5.42.
7. Inyectar un fallo de arranque únicamente en el laboratorio. Ejecutar el rollback real del manager, verificar selector previous, atestaciones y arranque del release anterior conservando 019. Retirar la inyección y probar nuevamente la actualización. Medir parada/recuperación y verificar scheduler con dispositivos simulados.
8. Confirmar por huellas que ninguna operación pierde datos o cambia autorizaciones/activación fuera de las sustituciones registradas. Verificar funcionamiento del guardián, timers, límites y bloqueos por permisos/certificado/atestación inválidos.
9. Destruir la copia ejecutable, temporales descifrados y claves de ensayo mediante el procedimiento del laboratorio. Conservar respaldos originales y evidencia anonimizada. Solo una ejecución satisfactoria permite emitir aprobación técnica posterior.

## Información necesaria para continuar

- Destino SSH o consola de una VM Ubuntu aislada y acceso administrativo autorizado.
- Ubicación del respaldo cifrado real y responsable que habilitará su descifrado seguro en esa VM, sin enviar claves por chat.
- Exportación verificada del perfil actual y sus hashes, sin secretos, o acceso de solo lectura para obtenerla.

Hasta disponer de estos elementos, no existe un comando de actualización autorizado técnicamente para el servidor de producción.
