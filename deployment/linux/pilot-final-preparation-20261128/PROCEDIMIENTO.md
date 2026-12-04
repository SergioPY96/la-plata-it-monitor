# Preparación del piloto 01/03: actualización de código sobre 020

Este documento prepara una decisión; no autoriza instalación ni activación. No ejecutar el arnés del laboratorio en producción.

## Paquete y alcance

`artifacts/la-plata-linux-pilot-cas-20261128-r1-final.zip`

- Versión: `6.5.42-pilot-cas-20261128-r1`.
- SHA-256 ZIP: `5df5d86c2123e122c4631632aa2bb3799ec6ee7bc4af15f7c2223eb355a8b644`.
- SHA-256 MANIFEST.json: `398c9d648b2fe0833cfa88c4f6f883d64de718ed09f898029a7f873124b14939`.
- 898 archivos del release y 13 de soporte. Dependencias productivas verificadas del paquete r7; 90 paquetes, sin binarios nativos ni scripts de instalación.
- Cambios operativos: servicio de configuración, ruta administrativa y módulo de versión. Tres archivos de metadatos reciben la versión nueva. No se entregan los tres módulos experimentales de interrupción de grabación.
- SQL 001–020 se conserva byte a byte; no se ejecutan migraciones ni se sustituyen las herramientas 6.5.18 instaladas.
- `pilot-disabled/` contiene solamente soporte inactivo. No instala observador, timer, credenciales ni cambia intervalos.

## Condiciones previas a una instalación posteriormente autorizada

1. Identificar operador, ventana y autorización. Volver a comprobar origen, paquete, esquema, manifiesto instalado y todos los checksums del ledger. El preflight exige el árbol exacto del release r7, esquema 020, herramientas originales y servicios saludables. Cualquier diferencia exige investigación, sin forzar.
2. Guardar inventario e intervalos mediante lecturas autorizadas; comprobar que dispositivos 5/11 siguen siendo sucursales 01/03 y tienen 900 segundos. Confirmar que relojes, grabaciones y demás DVR conservan sus valores.
3. Conservar el release anterior, sus manifiestos, deployment.json y las herramientas existentes. El actualizador no los elimina.
4. Crear respaldo CMS nuevo mediante la unidad existente. Verificar SHA-256 y permisos; disponer de la clave de restauración bajo custodia autorizada. No copiar claves al paquete, frontend o informe.
5. Restaurar ese mismo respaldo dos veces en un clúster independiente con TCP deshabilitado y comparar todas las filas, tablas, restricciones, índices y secuencias. No comparar una copia fija contra producción que sigue cambiando. No aceptar solo un conteo ni un muestreo.
6. Disponer de evidencia nativa del paquete exacto y comprobante de restauración, ambos de menos de 24 horas. Si vencieron, repetir; no cambiar sus fechas. La evidencia del laboratorio con datos ficticios no reemplaza la restauración del respaldo previo real.

## Comandos previstos, pendientes de autorización

Transferir exclusivamente el ZIP público; no contiene secretos:

```powershell
Get-FileHash C:\Proyectos\la-plata-it-monitor\artifacts\la-plata-linux-pilot-cas-20261128-r1-final.zip -Algorithm SHA256
scp C:\Proyectos\la-plata-it-monitor\artifacts\la-plata-linux-pilot-cas-20261128-r1-final.zip lpsupp@10.0.111.140:~/
```

En Ubuntu, comprobar que el hash coincide antes de extraer. La ruta de staging debe ser nueva y toda su ascendencia root, sin enlaces ni escritura de grupo/otros. Para este ZIP previamente verificado:

```bash
sha256sum ~/la-plata-linux-pilot-cas-20261128-r1-final.zip
sudo install -d -m 700 /var/lib/la-plata-it-monitor-pilot/staging/pilot-cas-r1
sudo python3 -m zipfile -e "$HOME/la-plata-linux-pilot-cas-20261128-r1-final.zip" /var/lib/la-plata-it-monitor-pilot/staging/pilot-cas-r1
sudo chmod -R go-w /var/lib/la-plata-it-monitor-pilot/staging/pilot-cas-r1
sudo node /var/lib/la-plata-it-monitor-pilot/staging/pilot-cas-r1/code-update.cjs preflight --manifest-sha256=398c9d648b2fe0833cfa88c4f6f883d64de718ed09f898029a7f873124b14939
sudo node /var/lib/la-plata-it-monitor-pilot/staging/pilot-cas-r1/code-update.cjs prepare --manifest-sha256=398c9d648b2fe0833cfa88c4f6f883d64de718ed09f898029a7f873124b14939
sudo python3 /var/lib/la-plata-it-monitor-pilot/staging/pilot-cas-r1/restore-proof.py --run
```

`prepare` no detiene el backend y no sobreescribe una preparación previa. Si falla, conservar su evidencia y revisar antes de volver a preparar. Nunca borrar a ciegas el directorio ni el lock de despliegue.

Solo después de comprobar la restauración y colocar el recibo nativo verificado, root:root 0600, en `/var/lib/la-plata-it-monitor-pilot/pilot-cas-update-20261128/NATIVE-VERIFIED.json`:

```bash
sudo node /var/lib/la-plata-it-monitor-pilot/staging/pilot-cas-r1/code-update.cjs apply --manifest-sha256=398c9d648b2fe0833cfa88c4f6f883d64de718ed09f898029a7f873124b14939 --confirm=CODE_ONLY_KEEP_020
```

No generar un recibo editando booleanos: debe proceder del ensayo acreditado del paquete exacto. La pausa, publicación, autorización y arranque utilizan las primitivas protegidas del flujo existente. El guardián sigue verificando la integridad y políticas; no se reemplaza su código. La verificación exige HTTPS, estado del scheduler, unidades habilitadas/activas, configuraciones iguales, integridad y hash del respaldo.

## Reversión

El fallo de una comprobación posterior al inicio de la actualización provoca reversión automática al código conservado, nueva autorización mediante la herramienta existente y nueva verificación. Si también falla, se detiene exclusivamente el monitor. No se eliminan tablas ni datos.

La reversión manual, para una actualización de este mismo paquete cuya identidad siga coincidiendo:

```bash
sudo node /var/lib/la-plata-it-monitor-pilot/staging/pilot-cas-r1/code-update.cjs rollback --manifest-sha256=398c9d648b2fe0833cfa88c4f6f883d64de718ed09f898029a7f873124b14939 --confirm=CODE_ONLY_KEEP_020
```

Conservar también el release fallido y todos los recibos para análisis. No modificar el backend para compensar una falla del cliente ni modificar Windows r5.

## Activación del piloto: decisión separada

La instalación de esta API no activa el piloto. Antes de una autorización específica deben actualizarse la referencia del release y la línea base del plan, integrar el colector/ejecutor aprobados con el núcleo probado, proteger y persistir el estado, establecer responsable de conflictos y validar la unidad de observación de 24 horas. El plan entregado sigue `prepared_not_activated` y `activationAuthorized:false`; su referencia al release anterior no debe tratarse como autorización del nuevo.

La activación y reversión usarán exclusivamente el endpoint condicional, ETag fuerte e Idempotency-Key persistida antes de enviar. Una respuesta 412 detiene la reversión de ese DVR, registra/notifica el conflicto y nunca adopta una versión nueva para sobrescribir a otro administrador. No hay fallback a la ruta r5 sin precondición. Los otros DVR, relojes y grabaciones permanecen sin cambios.
