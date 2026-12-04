# Despliegue completado: 6.5.42 y esquema 019

Fecha: 11/11/2026. Este informe sustituye los estados preliminares que indicaban validaciones pendientes. La actualización fue aplicada directamente en Ubuntu mediante SSH, después de completar restauración y ensayo aislado. No se modificaron DVR ni se realizaron consultas manuales a equipos reales.

## Resultado en Ubuntu

- Servidor: 10.0.111.140. Despliegue activo: `20261111T165451Z-940fc9e3`, etapa `6.5.42`.
- Migración aplicada: `019_dvr_hdd_event_evidence.sql`; 19 migraciones registradas y tabla `dvr_hdd_event_evidence` presente.
- SHA-256 de 019: `28e230e34ebf112a86b86356a09a41e751af037a41b23b135cef4de83805736e`.
- Se conservaron los 24 dispositivos y su habilitación existente. El programador quedó activo conforme a la configuración previa; no se habilitaron dispositivos adicionales.
- Backend, política de red, temporizador del guardián y temporizador de respaldos: activos y habilitados.
- HTTPS: certificado validado; salud `ready=true`, `scheduler_status=active`. Servicio: `Result=success`, `NRestarts=0`.
- Guardián completo del servidor satisfactorio antes y después de desplegar. Última ejecución explícita: `Result=success`, `ExecMainStatus=0`.
- Hash de herramientas conservado: `53cf061cd7e37e51dfdf618dbf79e7de54e5900aad26145187e8b63624f1fba0`. No se reemplazaron el sistema de protección, nftables ni sus políticas para conseguir el arranque.

## Validaciones previas y recuperación

1. Restauración real de un respaldo cifrado en PostgreSQL 16 independiente, con red privada y TCP deshabilitado. Se restauraron 31 tablas, 18 migraciones, inventario, credenciales cifradas e historial. Las huellas de la configuración y del subconjunto inmutable comprobado coincidieron. No se extrajeron claves ni se escribió un dump descifrado. El clúster temporal fue eliminado.
2. Pruebas nativas de aplicación con Node.js 24 y PostgreSQL 16: **92 aprobadas, 0 fallidas, 0 omitidas**, con dispositivos simulados y sin tráfico a DVR reales.
3. Ensayo privilegiado del actualizador r5 en espacios privados de montaje y red: funciones reales de migración, publicación y reversión, con copias de las herramientas instaladas y PostgreSQL temporal. Se probaron actualización 018→019, reversión explícita conservando 019 e inyección de alteración de integridad seguida de recuperación automática.
4. En ese ensayo se ejecutaron los componentes originales de integridad de release y verificación de autorización del guardián: cinco verificaciones satisfactorias y un rechazo esperado por alteración. Los controles específicos del host se comprobaron separadamente en el servidor real; no se afirma que el ensayo reproduzca todo el hardware del servidor.
5. Se creó un respaldo adicional satisfactorio inmediatamente antes de la actualización real. La pausa se limitó al monitor durante el cambio; no se reiniciaron servicios de otras aplicaciones.

## Windows

Se compiló el cliente Tauri en modo release y se ejecutó una prueba real con WebView2 nativo contra `https://10.0.111.140:9443`, sin excepciones TLS, señal de desarrollo ni pantalla de inicio de sesión.

- Autorización administrativa restaurada automáticamente mediante el mecanismo existente.
- Inventario: 24 dispositivos. Panel y diagnóstico técnico guardado consultados correctamente.
- Nueva sección de evidencia de eventos HDD accesible; el equipo seleccionado informó `unverified`. Esto no demuestra una falla física ni la recepción real del evento del DVR 08.
- Cero errores JavaScript, cero escrituras de dispositivos y cero solicitudes directas del cliente a DVR durante la prueba.
- Acceso directo del escritorio actualizado a `artifacts/LaPlataITMonitor-6542-r5.exe`, sin argumentos de depuración. Cliente abierto normalmente al terminar. Se conservó el ejecutable anterior y una copia del acceso directo.
- Se corrigieron únicamente sincronización y selectores del ensayo Windows: actualización explícita del inventario, ruta `diagnostic-overview` y lectura del indicador visible del panel. No fueron regresiones de la aplicación.

## Integridad y evidencias

Paquete aplicado: `artifacts/la-plata-linux-6542-r5-final.zip`.

SHA-256: `64e0f43cced70172f3c023c0ee4b20150f016d6e804bdf1ca66246e8ddd9bd41`.

Cliente portable: `artifacts/LaPlataITMonitor-6542-r5.exe`.

SHA-256: `5ea411f3fceede7ead24067f0b9b0db2880661e0732fcdccb20dfdaf1b3a266b`.

Evidencias locales: `evidence/deployed-ubuntu/` y `evidence/windows-live.json`; captura `evidence/windows-6542-dashboard.png`. ZIP de evidencias Ubuntu: `evidence/deployed-ubuntu.zip`, SHA-256 `a1054196f09bd81f3283d746d56f3d33c6eb452b73d8273bcc7b1b5e91795ef5`. No contiene claves ni dumps.

Scripts locales del ensayo: `native-rehearsal.py`, `rehearsal-driver.cjs`, `test-windows-live.cjs`. Registro de compilación: `windows-build.log`. Los paquetes anteriores permanecen intactos.

## Reversión preparada

Si aparece una regresión atribuible al cambio, ejecutar desde SSH con autorización administrativa:

```sh
sudo /usr/bin/node /var/lib/la-plata-it-monitor-pilot/staging/6542-r5-943bbc69217342a89044c61370a9efcf/updater.cjs rollback --confirm=ROLLBACK_6542_KEEP_019
```

El mecanismo verifica la línea base y las protecciones, pausa exclusivamente el monitor, recupera el código anterior y conserva la migración aditiva 019 y los datos. Después deben comprobarse HTTPS, guardián, programador y temporizadores. No borrar la tabla ni editar `schema_migrations`. Si la protección rechaza la recuperación, mantener el monitor detenido e investigar; no omitir controles.

Para revertir únicamente el cliente, restaurar `evidence/shortcut-before.lnk` sobre el acceso directo del escritorio; no requiere modificar PostgreSQL.

## Alcance pendiente

La instalación y la integración Windows quedaron verificadas. La confirmación del error intermitente de lectura/escritura del DVR 08 dependerá de evidencia ISAPI compatible recogida por los ciclos normales. No se declara observado un error real en este despliegue, ni se modifica el DVR para provocarlo. Un HDD `ok` por sí solo no sustituye la evidencia requerida para resolver una incidencia de eventos.
