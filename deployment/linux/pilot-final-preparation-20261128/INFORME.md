# Preparación final del piloto 01 y 03

Trabajo local iniciado el 28/11/2026 y retomado el 30/11/2026. No se accedió al Ubuntu de producción, a sus bases ni a los DVR durante esta preparación. Windows r5 permanece sin cambios. No se activó el piloto.

## Nueve fallos de procedencia: causa y solución

No eran nueve errores funcionales distintos del monitor: dos cadenas de procedencia desactualizadas provocaban nueve fallos de pruebas. Se conservaron los registros y paquetes históricos; se añadió una sucesión verificable con aprobación de preparación, nunca de despliegue.

| Prueba antes fallida | Causa exacta | Resolución |
|---|---|---|
| `reviewed alert UI and explicit history-browser interaction...` | La cadena antigua del cliente apuntaba a tres archivos visuales anteriores a r5 y a dependencias históricas que seguían referidas a rutas vivas. | Nuevo registro del cliente vinculado a los 53 archivos del manifiesto aprobado de r5; preserva referencias históricas y sus hashes. |
| `new Dev reader client succession...` | La cadena del lector delegaba en la sucesión anterior del cliente. | Conserva esa delegación y verifica la sucesión nueva. |
| `every reviewed source, reader dependency, predecessor...` | El verificador rechazaba correctamente bytes nuevos no registrados. | Registra los bytes exactos aprobados, mantiene rechazo de alteraciones y aprobación falsa. |
| `6517: entrega nueva conserva gates...` | Fallo transitivo de la cadena del cliente, no un problema del gate Linux. | Cadena actualizada; gate original conservado. |
| `6518: entrega y herramientas aisladas...` | Misma dependencia transitiva obsoleta. | Sin sustituir herramientas ni políticas instaladas. |
| `provenance: reviewed 65-device fixture revision...` | La procedencia nativa transitaba por las referencias anteriores. | Predecesores originales conservados y sucesión actual comprobada. |
| `phase 1.1 package is reproducible...` | El cierre estricto del runtime no contemplaba los cambios CAS ni archivos nuevos de desarrollo. | Nuevo inventario exacto de 102 fuentes; el paquete final selecciona únicamente runtime r7 + CAS y excluye borradores ajenos. |
| `phase 1.1 source succession retains...` | Dos fuentes operativas modificadas y el módulo de versión nuevo no estaban registrados. | SHA exacto por archivo y nuevo registro encadenado al original. |
| `phase 1.1 runtime succession rejects...` | La prueba positiva no podía verificar el nuevo árbol antes de probar alteraciones. | Nuevo cierre exacto; mantiene controles negativos de bytes, archivos extra y falsa aprobación. |

`CLIENT-SUCCESSION.json`: SHA-256 `1aab3e578581ffc11029a5132f8228ebc1b908baf9eccb92b2bc36e7ee5b063c`.

`RUNTIME-SUCCESSION.json`: SHA-256 `253e61a21699717a0f0215a74d324b651b5f599ce9bfa1bbf90d100a66668693`.

Se cambió `backend/scripts/verify-phase11-succession.cjs` para verificar la sucesión nueva y sus predecesores fijados por hash. Las copias originales del verificador están en `baseline/`. No se editaron las nueve pruebas para hacerlas pasar ni se borraron manifiestos anteriores.

Los tres archivos visuales de la referencia obsoleta eran `frontend/index.html`, `frontend/incidents-app.js` y `frontend/visual-stage1.css`. Los archivos operativos CAS son `backend/src/monitoring/service.js`, `backend/src/routes/monitoring.js` y el nuevo `backend/src/monitoring/configuration-version.js`. No se cambió el contenido del cliente aprobado para registrar la nueva procedencia.

## Pruebas locales

| Grupo | Aprobadas | Fallidas | Omitidas |
|---|---:|---:|---:|
| Procedencia focalizada, incluidas pruebas negativas | 21 | 0 | 0 |
| Backend completo | 541 | 0 | 42 |
| Cliente Windows JavaScript | 251 | 0 | 4 |
| Contenido del paquete, dependencias y conservación de r5 | 4 | 0 | 0 |
| Concurrencia y observador, Ubuntu/PostgreSQL 16, repetición inicial | 50 | 0 | 0 |

Los grupos se solapan; no deben sumarse como casos únicos. `BACKEND-SKIPS.txt`, `DESKTOP-SKIPS.txt` y `SKIP-CONDITIONS.txt` identifican las integraciones condicionales omitidas y sus condiciones. No se cuentan como aprobadas. Las cuatro del cliente requieren el escenario optativo Edge/PostgreSQL; no se ejecutó una nueva sesión de Windows de producción. La compatibilidad r5 se valida mediante su contrato API real en PostgreSQL aislado, la suite del cliente y la conservación de sus 53 fuentes y ejecutable, no mediante un cambio del cliente instalado.

Las 50 nativas cubren ETag fuerte, 428/412, carrera de dos administradores, ABA, idempotencia tras respuesta perdida, error SQL con rollback, reinicio real del clúster temporal, ciclo 900→300→900, conflicto individual sin sobrescritura y denegación de escritura desde Dev. El observador se prueba con 24 horas de tiempo virtual, no con una ventana productiva real de 24 horas.

## Paquete reproducible

Versión `6.5.42-pilot-cas-20261128-r1`.

Archivo `artifacts/la-plata-linux-pilot-cas-20261128-r1-final.zip`.

SHA-256: **`5df5d86c2123e122c4631632aa2bb3799ec6ee7bc4af15f7c2223eb355a8b644`**.

MANIFEST.json: `398c9d648b2fe0833cfa88c4f6f883d64de718ed09f898029a7f873124b14939`.

Dos construcciones independientes en carpetas nuevas dieron idéntico ZIP y SHA-256; también se repitió la compresión con metadatos deterministas. `REPRODUCIBLE.json` registra ambos resultados y Node 22.17.1 como versión del constructor Windows. El runtime se prueba con Node 24.18.1 en Ubuntu. 898 archivos de release, 13 de soporte. `DEPENDENCIES.json` enumera las 90 dependencias fijadas: ningún binario nativo ni script de instalación. No se descargaron dependencias nuevas.

Se conservan las veinte migraciones originales y todos los archivos de dependencias r7, salvo sus metadatos de versión. Solo cambia código de configuración/CAS. Los módulos de interrupción de grabaciones no desplegados se excluyen expresamente. No hay frontend, ejecutables Windows, secretos, archivos DPAPI, certificados ni claves en el ZIP.

El actualizador `code-update.cjs` usa primitivas verificadas del flujo r7 y las herramientas 6.5.18 existentes. Exige el árbol exacto de origen, ledger completo 020, integridad del paquete, servicios saludables, respaldo cifrado, restauración íntegra y recibo nativo vigente. No llama a migraciones ni altera las atestaciones a mano. Prepara y aplica con exclusión mutua; rechaza cambios del origen entre preparación y aplicación. Una falla posterior a la pausa revierte el código, conserva 020 y vuelve a verificar; si falla también la recuperación, mantiene el monitor detenido.

## Laboratorio y recuperación de la sesión interrumpida

VM hija `updater019020-finalpilot`, Ubuntu 24.04.5, Node 24.18.1 y PostgreSQL 16.15, 2 vCPU y 3 GiB, disco hijo conservando los laboratorios anteriores. Red QEMU restringida y SSH únicamente `127.0.0.1:22442`; no hay acceso a las sucursales.

Al retomar el 30/11, la restauración del 28/11 no tenía comprobante final. Se archivó su preparación como `.interrupted-20261128`, sin darla por aprobada. Los certificados ficticios vencidos bloquearon correctamente el arranque. Se renovaron exclusivamente en el laboratorio, con su CA/clave ficticias; después se utilizó la autorización protegida existente. No se desactivó el guardián, HTTPS ni el control de vigencia.

El ensayo de recuperación nuevo utiliza un respaldo cifrado propio del laboratorio y dos restauraciones del mismo snapshot en otro clúster PostgreSQL 16, sin TCP. La base fuente ficticia contiene 65 sucursales, 63 DVR, 304 canales y 1.206.741 checks. No contiene secretos reales. El comparador sigue recorriendo todas las filas con cursor de 256 y bloques de 64 KiB; la única adaptación de esquema exige exactamente 20 migraciones, en lugar de 19.

**Ensayo protegido aprobado en el laboratorio.** Se generaron y verificaron los recibos de restauración, rechazo real del guardián y reversión automática. La unidad de ensayo terminó con código 0. No se aplicó nada en producción.

## Instalación y activación son decisiones distintas

`PROCEDIMIENTO.md` contiene comandos exactos, respaldo requerido, restauración y reversión. No se ejecutaron en producción.

La configuración de los DVR 01 y 03 no cambió en producción. Las variaciones 900→300→900 se hicieron solo sobre dispositivos ficticios de una base temporal. El plan entregado permanece desactivado. Su referencia de release debe renovarse tras una futura instalación autorizada, junto con línea base, colector/ejecutor, unidad de observación, responsable de conflictos y custodia de credenciales. El soporte inactivo entregado no equivale a un timer instalado ni a un piloto activado.

Windows r5 conserva SHA-256 `619776f532b009a4359c467cd35e4337cd430ceb19f084e2033785f3c8dcf3fc`. No se cambiaron ejecutable, acceso directo, perfil ni DPAPI. No hubo push, migraciones ni consultas a DVR.


## Cierre nativo verificado

Evidencia generada: 2026-11-30T12:56:04.130Z. Ubuntu 24.04, v24.18.1, PostgreSQL 16.15 (Ubuntu 16.15-0ubuntu0.24.04.1); systemd 255 (255.4-1ubuntu8.19).

Se restauraron **33 tablas**, todas sus filas y objetos verificados, dos veces desde el mismo respaldo cifrado. Checks: **1.206.741**, credenciales cifradas: 63, sucursales: 65, DVR: 63, canales: 304, migraciones: 20. También se restauró la tabla aditiva de trazabilidad.

SHA-256 del respaldo ficticio del laboratorio: `814c21bf002eab0bd25c70491cd43407e1d67245e89fb25650b51530061ddced`. Huella completa coincidente: `d98103a18f515ecb9de6fe11b602dfdce1239bfba86a055842742f32fa766946`. Tiempos por copia (restauración + comparación): {"snapshot_reference":1931.863,"snapshot_restored":1804.787} segundos. Comparador sin límite de filas ni muestreo, cursor de 256 y bloques de 64 KiB. Clúster temporal eliminado tras verificar su parada.

El release nuevo arrancó por systemd con HTTPS y scheduler saludables, conservó datos/configuración e intervalos y superó un reinicio. Sobre sus fuentes instaladas se repitieron **50 pruebas nativas**, todas aprobadas: CAS, idempotencia, conflictos, contrato r5, observador y recuperación. No hubo solicitudes a dispositivos.

La alteración controlada de app.js fue rechazada por el guardián con `deployment_integrity_mismatch`. El flujo recuperó automáticamente el árbol anterior y volvió a verificar HTTPS, unidades, políticas, integridad y datos. Esquema 020 conservado; herramientas y políticas sin cambios. Release final del laboratorio: `20261130T125535Z-52a79cad`; origen restaurado: `20261128T144943Z-ca500001`. El release fallido se conserva como evidencia.

**Decisión técnica:** el paquete queda preparado para decidir su instalación de código sobre 020. La instalación en producción requiere autorización, preflight fresco, respaldo/restore real previo y recibos vigentes conforme a PROCEDIMIENTO.md. **No equivale a autorizar ni activar el piloto.** El colector/ejecutor y la unidad productiva de observación deben completarse y verificarse con el plan/release y línea base nuevos antes de activar 01/03. Las 24 horas ensayadas del observador son virtuales, no una observación productiva ya iniciada.


El estado final previo al apagado qued? registrado en `LAB-FINAL-STATE.json`: HTTPS listo, guardi?n correcto, unidades propias activas/habilitadas y PostgreSQL de pruebas detenido. La VM se apag? limpiamente y QEMU termin? con c?digo 0. Se conservan discos, releases y respaldos ficticios para repetir el ensayo; no se forz? la eliminaci?n de material anterior.
