# Guardián PostgreSQL: causa y ensayo protegido 019→020

**26/11/2026 — trabajo exclusivo en laboratorio.**

La actualización y su recuperación quedaron validadas en Ubuntu aislado con el guardián real. No fue necesario cambiar el backend, el actualizador, los plazos PostgreSQL ni las cuotas de seguridad. Se corrigió el entorno de ensayo: aceleración WHPX, grupo suplementario omitido y un origen CORS histórico incompatible.

Este informe actualiza el diagnóstico incompleto de `../monitoring-updater-20261126/INFORME.md`. Ese informe y sus evidencias se conservan intactos. **No autoriza una instalación en producción.**

## 1. Causas comprobadas

| Causa | Evidencia | Corrección exclusiva del laboratorio |
|---|---|---|
| Emulación TCG demasiado lenta bajo CPU 5 % | Error exacto `Error: timeout expired`, sin código PostgreSQL, sin `ReadyForQuery` y sin consulta ejecutada. Tiempo total observado, incluida limpieza: 6.399 ms; deadline configurado: 2.000 ms. | Usar WHPX, disponible y operativo en este Windows. No se instalaron características Windows ni se permitió fallback automático a TCG. |
| Al perfil reproducido le faltaba el grupo suplementario | En ejecución nativa PostgreSQL sí conecta. Después, `chown` de `authorized-targets.json` a grupo 988 falla con `EPERM`; el guardián tenía grupo 0 y capacidades `0x1004`, sin CAP_CHOWN. | Restaurar `SupplementaryGroups=laplata-monitor` en `30-target-control.conf`, tal como establece `production-6530/server.py`. No agregar CAP_CHOWN. Reautorizar el cambio mediante la herramienta persistente existente. |
| La plantilla histórica de CORS impedía arrancar el backend | Traza de arranque en `parseAllowedOrigins`: `tauri://localhost` no es un origen admitido por el validador actual. Este fallo era posterior e independiente del guardián. | En el archivo ficticio del laboratorio usar únicamente `https://tauri.localhost`; no habilitar `*` ni modificar CORS en producción. |

La aceleración permitió separar los errores: el rechazo genérico del guardián no significaba siempre que PostgreSQL hubiera fallado. La traza nativa mostró conexiones y consultas satisfactorias antes del `EPERM` de publicación. Las trazas temporales observaron las operaciones originales, sin cambiar sus resultados, y se retiraron antes del ensayo integral.

Fuentes: `pg-stages-tcg.json`, `pg-stages-native.json`, `native-before-correction.log`, `FIXTURE-CORRECTION.json` y `evidence/guardian-validation-results/guard-process-security.txt`.

## 2. Tiempos y orden de arranque

| Entorno | Conexión | Consulta `SELECT 1` | Resultado |
|---|---:|---:|---|
| TCG, cuota CPU 5 % | No completó el deadline de 2 s | No ejecutada | `timeout expired`; 6.399 ms totales con cierre y throttling |
| WHPX, cuota CPU 5 % | **204,638 ms** | **95,647 ms** | Autenticación SASL y `ReadyForQuery` confirmados |
| WHPX, referencia sin cuota en el proceso de diagnóstico | **12,185 ms** | **1,218 ms** | Conexión y consulta satisfactorias |

Los tiempos son mediciones monotónicas. El total tras un timeout no equivale a su deadline: con TCG y cuota reducida también se retrasa la ejecución del callback y la limpieza. No se concluye que la red o el PostgreSQL productivo tengan esa latencia.

El arranque registrado después del reinicio, convertido a horario de Paraguay, fue:

1. PostgreSQL comienza a las **10:42:22** y queda activo a las **10:42:24**.
2. El guardián comienza a las **10:42:31** y aprueba a las **10:42:48**.
3. El backend inicia después, a las **10:42:48–49**.

Las dependencias `Requires`/`After` de PostgreSQL, red y guardián se conservaron. Ver `boot-order-current.txt` y `guard-policy.txt`. Las evidencias originales guardan timestamps UTC explícitos.

## 3. Recursos efectivos y controles conservados

Ubuntu **24.04**, kernel **6.8.0-151-generic**, Node **24.18.1**, PostgreSQL **16.15**, systemd **255**, dos CPU virtuales y 3 GiB RAM. Se utilizó el backend anterior completo y las 52 herramientas obtenidas del manifiesto instalado, con datos exclusivamente ficticios.

| Recurso | Slice conjunta | Backend | Guardián |
|---|---:|---:|---:|
| CPU efectiva | 50 % | 25 % | 5 % |
| MemoryHigh / MemoryMax | 512 / 768 MiB | 256 / 512 MiB | 48 / 96 MiB |
| Swap máximo | 0 | 0 | 0 |
| Procesos/hilos máximos | 192 | 128 | 16 |

El límite I/O está en la slice padre y se hereda: **20 MB/s lectura, 10 MB/s escritura, 500 IOPS lectura y 250 IOPS escritura**, dispositivo virtual `253:0`. Un `io.max` vacío en la unidad hija no elimina esos límites del padre. Los directorios no tienen cuotas de disco; no se afirma lo contrario.

Se mantuvieron `NoNewPrivileges`, las capacidades originales `CAP_DAC_READ_SEARCH` y `CAP_NET_ADMIN`, el grupo suplementario documentado, nftables, TLS verificado, autorización persistente revocable y permisos mínimos del servicio. El guardián conserva su plazo global de **180 s** y los deadlines originales de conexión/consulta. El hash de herramientas permaneció:

```text
53cf061cd7e37e51dfdf618dbf79e7de54e5900aad26145187e8b63624f1fba0
```

Fuentes: `guard-effective.txt`, `guard-policy.txt`, `guard-process-security.txt` y los `limits` de cada comprobación JSON.

## 4. Ensayos completados

| Ensayo | Resultado comprobado |
|---|---|
| Instalación mediante operaciones reales del adaptador | 019→020; migración en **358 ms**; nuevo backend listo, HTTPS válido y programador activo. |
| Fallo controlado | Se alteró exclusivamente un archivo del release nuevo ficticio. El guardián devolvió `deployment_integrity_mismatch`, exit 1, y bloqueó el monitor. |
| Recuperación automática | El mismo flujo recuperó el backend anterior con 020 retenida; guardián, HTTPS y programador nuevamente satisfactorios. |
| Restauración protegida | Respaldo CMS creado por el servicio existente y restaurado en otro clúster PG16 con red privada y sin TCP; ledger, configuración, credenciales cifradas e historial comprobados. |
| CLI completa | En un segundo caso de prueba: `prepare`, restauración independiente, validación del recibo nativo y `apply` finalizaron correctamente. No se omitieron los controles del CLI. |
| Reinicio del servicio nuevo | PID distinto, HTTPS y programador activos, datos e intervalos conservados. |
| Arranque completo de Ubuntu | Recuperación automática desde apagado completo, con PostgreSQL antes del guardián y el backend. |
| Reinicio Ubuntu en el laboratorio | Nueva identidad de arranque y recuperación automática, usando el relanzamiento acotado de QEMU descrito abajo. |
| Reversión explícita del CLI | `rollback --confirm=ROLLBACK_MONITOR_KEEP_020` aprobó; el backend anterior volvió a funcionar con esquema 020. |
| Reinicio del backend anterior sobre 020 | Aprobado, incluyendo lectura del inventario y comprobación de integridad. |

Las evidencias de la primera ejecución están en `evidence/updater-native-results/`. Las del CLI están en `evidence/monitoring-update-019-020/`. La primera preparación se conserva en `monitoring-update-019-020.completed-first-native/`.

Entre los dos casos se restableció **solo la base ficticia del laboratorio** desde su respaldo cifrado 019, preservando la primera prueba. Ese reset es preparación de otro ensayo: **no forma parte del rollback del actualizador**, que conservó 020 en ambas recuperaciones. El script de reset no se incluye en el paquete de instalación y no debe utilizarse en producción.

## 5. Datos, intervalos y lectura del inventario

Se conservaron **65 sucursales, 63 DVR, 304 canales, 6.300 checks, 63 credenciales ficticias cifradas y 68 incidencias ficticias** —5 activas y 63 resueltas—. Las lecturas HTTPS de inventario devolvieron los 63 DVR y las 65 sucursales, sin crear checks adicionales.

Además de los fingerprints del primer ensayo, se volvió a restaurar el respaldo previo al CLI y se verificaron las filas archivadas de sus **32 tablas** contra el sistema actualizado. Se permitió únicamente la incorporación de filas operativas nuevas, las columnas aditivas de 020 y el avance documentado de `monitoring_control.next_dispatch_at`.

La primera comprobación posterior detectó que ese cursor había avanzado. Se revisó la escritura en `backend/src/monitoring/service.js`: es el permiso operativo de despacho, **no un intervalo ni un registro histórico**. La comparación corregida conserva todos los demás campos del control, incluyendo habilitación, revisión y fechas administrativas, y se deriva del respaldo restaurado; no se cambió arbitrariamente el baseline para hacer pasar la prueba. El fallo inicial del comparador se conserva como evidencia.

Los intervalos individuales, grabaciones, habilitaciones y destinos se compararon mediante el verificador existente. No se modificaron los intervalos operativos. El programador se mantuvo activo con agendas ficticias futuras: **no se realizaron consultas ISAPI ni sondeos a DVR reales**. Esta fase no es una nueva medición de carga de 63 DVR; reutiliza las pruebas anteriores del r3 inalterado.

## 6. Limitación de QEMU/WHPX y reinicio

WHPX es una alternativa nativa disponible en este equipo y resolvió la limitación temporal de TCG. Sin embargo, el **reset caliente directo** de esta versión de QEMU/WHPX produjo `Unexpected VP exit code 4` después de que Linux completara su apagado. Desactivar el irqchip en kernel no eliminó ese fallo del hipervisor.

Para el ensayo se utilizó `-no-reboot` y **un único relanzamiento autorizado** del proceso QEMU. Linux solicita reinicio, termina limpiamente y la VM vuelve a arrancar desde el mismo disco. Se comprobaron un boot ID distinto, el autoarranque, HTTPS, guardián y conservación de datos. No hay fallback a TCG ni un bucle ilimitado de recuperación.

**No se certifica el reset caliente físico de WHPX ni se propone instalar este mecanismo en Ubuntu productivo.** Es una adaptación de infraestructura del laboratorio. Sí quedaron probados los reinicios del servicio, el arranque completo y la recuperación del backend después del ciclo de reinicio/apagado. El disco virtio tampoco reproduce la topología LVM real; se verifican los controles efectivos de cgroups, no el rendimiento del almacenamiento productivo.

## 7. Pruebas y artefacto

- **Windows: 53 aprobadas, 0 fallidas y 0 omitidas**: 48 del actualizador y 5 de la corrección del entorno.
- **Ubuntu/Node 24: 53 aprobadas, 0 fallidas y 0 omitidas**.
- Se reutiliza la suite anterior del mismo backend r3: **497 aprobadas y 42 omitidas**, sin declararlas una nueva ejecución de esta fase ni considerar aprobadas sus omisiones.
- `validate-evidence.cjs` comprobó recibos, hashes, restauraciones, inventario, límites, PID/boot ID y resultados del CLI.

No cambió el paquete ni hizo falta generar otro ZIP:

```text
la-plata-linux-phase11-019-020-20261126-r1.zip
SHA-256: 6c59716162913c86a5f872061d394dd76525b66306659ae50259a33bb53a088e
MANIFEST.json: 46466dc1db1b00bd89d47134a70218aa989e4f0f8e22907cec6c29884ca2d310
```

Se creó evidencia nativa válida para ese artefacto. El ejecutable Windows r4 conserva SHA-256 `22cfcbb4835f0dbd235bfd2eaf4f582984c7b0eb95e317f0644a3e19ea65e8d3`. No se copiaron claves privadas, contraseñas ni archivos DPAPI al proyecto.

## 8. Decisión y pasos pendientes

**El recorrido protegido del actualizador queda validado en laboratorio, con la limitación de reinicio del hipervisor indicada. Puede pasar a la decisión de instalación.**

Para producción siguen siendo obligatorios: autorización de instalación y pausa, preflight contra el baseline realmente instalado, respaldo productivo nuevo, restauración independiente de ese respaldo y comprobación de las evidencias vigentes. El recibo de un respaldo ficticio no reemplaza el de producción. Los recibos tienen vigencia y vínculo de hashes; no reutilizarlos después de vencer o cambiar el paquete/baseline.

El procedimiento preparado continúa en `../monitoring-updater-20261126/INSTALACION-Y-REVERSION.md`; se ha superado el bloqueo de laboratorio que describía ese documento, sin autorizar su ejecución en el servidor. Si cambia el baseline productivo, detenerse y revisar, sin editar hashes sobre el servidor para forzar la actualización.

**Producción, PostgreSQL operativo, Windows r4, DVR e intervalos actuales permanecieron intactos. No se contactó el servidor productivo durante esta fase, no se desplegó, no se activaron sondeos de 60 s ni confirmaciones rápidas y no se realizó push.**

Solo se crearon archivos en esta carpeta y en las instancias locales de laboratorio. El backend anterior y los paquetes/reportes previos se conservaron. El estado de cierre del laboratorio consta en `CLEANUP.json`.
