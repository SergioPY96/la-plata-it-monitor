# Procedimiento condicionado: Fase 1.1

Preparación del 25/11/2026. **No ejecutar en producción durante esta fase.** El ZIP es un candidato de backend; no instala ni sustituye las herramientas privilegiadas del perfil 6.5.18.

## Bloqueos previos a cualquier pausa

1. Todas las pruebas críticas y la restauración aislada deben estar aprobadas, con sus informes conservados fuera del servidor operativo.
2. Comparar nuevamente el despliegue, manifiesto, hash de herramientas, ledger SQL, unidades, temporizadores y autorización persistente reales. El informe utiliza la auditoría anterior, no una inspección nueva de producción.
3. Revisar el diferencial completo contra la versión instalada. Las fuentes locales ya contienen integración de intervalos globales que no figuraba en el scheduler capturado en producción; no autorizarla implícitamente por incluirla en este candidato.
4. Adaptar **el mecanismo existente** a exactamente 019→020 y ensayar su transacción, publicación del manifiesto, atestación del guardián y rollback con 020 conservada. El actualizador r5 histórico permite únicamente 018→019: no sirve para este paquete y no debe forzarse cambiando sus hashes o saltando validaciones.
5. La prueba del scheduler anterior sobre 020 no equivale a restaurar una imagen completa anterior bajo el guardián. Esa prueba integral de actualización/reversión sigue siendo un requisito.
6. Mantener Windows r4 intacto. Revisar su contrato de lectura con los campos adicionales sin transferir perfiles ni autorizaciones DPAPI.

No hay un comando `apply` autorizado en este paquete. `transitionPlan()` verifica manifiesto y los 19 checksums anteriores y devuelve expresamente `apply:false`.

## Integridad local, sin efectos en Ubuntu

Desde PowerShell en la raíz del proyecto:

```powershell
Get-FileHash -Algorithm SHA256 artifacts/la-plata-linux-phase11-20261125-r3.zip
node -e "const b=require('./backend/scripts/build-monitoring-phase11.cjs'); const m=b.verify('./artifacts/la-plata-linux-phase11-20261125-r3','6d69e12c1bf7a3b4c37e1c3902d8d943023793a10a2886a9a2f06c0c6c7c1910'); console.log(m.version,m.files.length,m.productionDeploymentApproved)"
```

Esperado: SHA del ZIP `692c6466af72daa37fdf17830c9e9b4918b4049cc0b5f8acac6aa707ef3fdb9f`, versión `6.5.42-monitoring-phase1.1-20261125-r3`, 897 archivos inventariados, aprobación productiva `false`.

## Secuencia prevista para una autorización posterior

1. Preflight de solo lectura y comparación exacta del baseline. Registrar inventario, agendas, habilitaciones, intervalos, revisiones de credenciales, incidencias, rachas y ledger, sin revelar secretos. Detener antes de cualquier cambio si difieren de lo ensayado.
2. Generar respaldo cifrado usando el procedimiento existente; comprobar integridad, custodia externa y restauración en destino aislado. El ensayo de esta fase usa datos ficticios: no demuestra por sí solo que un respaldo operativo concreto sea restaurable.
3. Conservar release, selector `current`, manifiesto, deployment.json, herramientas y atestaciones anteriores. No eliminar versiones ni respaldos.
4. Pausar únicamente el monitor de manera controlada mediante el mecanismo existente, conservar el estado de activación y drenar leases. No migrar con workers antiguos en ejecución. No detener PostgreSQL, Nginx o SSH.
5. El adaptador aprobado comprobará los hashes 001–019 y el hash exacto de 020; aplicará únicamente 020 con rol de migración, transacción, advisory lock, `lock_timeout=5s` y `statement_timeout=60s`. Cualquier fallo revierte la transacción; no modificar SQL para que arranque.
6. Confirmar privilegios mínimos sobre `monitoring_executions`: runtime SELECT/INSERT/UPDATE y backup SELECT, mediante los roles existentes y el mecanismo aprobado. No otorgar permisos administrativos ni acceso de escritura al lector Dev. Las columnas añadidas pertenecen a una tabla ya autorizada; comprobar sus permisos efectivos.
7. Publicar nueva release/manifiesto y renovar las atestaciones mediante las herramientas existentes. No editar deployment.json a mano ni desactivar el guardián. Mantener íntegros nftables, HTTPS, límites y autorización revocable.
8. Arrancar únicamente el monitor con su activación previa, dos cupos y admisión de 1/s; no habilitar dispositivos ni alterar agendas. No activar 60 segundos ni confirmaciones de 20 segundos.
9. Verificar HTTPS con CA, SAN y validación TLS; guardián y temporizadores; lecturas almacenadas desde r4; ausencia de nuevos 53300, trabajos duplicados o cambios de inventario/intervalos. Observar al menos 24 horas, incluyendo tareas de respaldo y vigilancia.

## Criterios de aceptación

- Cooldowns omitidos no cambian su deadline y nunca se presentan como lectura válida.
- Reanudación de lecturas reales tras expiración; última lectura válida conservada durante omisiones y errores.
- Cero duplicados por token y cero solapamientos del mismo DVR; máximo dos trabajos y una búsqueda de grabaciones.
- Conexiones del proceso ≤4 y presupuesto del rol compartido demostrado; ningún nuevo rechazo 53300 atribuible al despliegue.
- Sin crecimiento sostenido de pendientes/retrasos respecto de la base por tipo/modelo; p95 no más de 20% peor durante una ventana comparable. El valor del emulador no es un SLA productivo.
- Habilitaciones, intervalos, credenciales cifradas, incidencias, rachas e historial preservados; desconocido nunca equivale a normal.
- Guardián, TLS, permisos y respaldo restaurable aprobados antes de continuar.

## Reversión

Ante falla crítica: detener exclusivamente el nuevo despacho, drenar/cancelar por el cierre seguro existente y volver al código anterior mediante el mecanismo probado. **Conservar 020**, su ledger, columnas, trazas y todos los datos nuevos. Publicar el manifiesto de rollback con esquema aditivo retenido y reatestarlo con las herramientas existentes antes del arranque. No volver simplemente a un schemaHash de 019 ni saltar la protección para hacerlo coincidir.

Restablecer las habilitaciones originales y verificar HTTPS/guardián/agenda sin consultas manuales adicionales al DVR. Si falla la validación del rollback, dejar solo el monitor detenido y documentar el bloqueo. No restaurar un respaldo antiguo sobre la base viva como reversión rutinaria: perdería los datos posteriores. No ejecutar downmigration ni borrar incidencias.
