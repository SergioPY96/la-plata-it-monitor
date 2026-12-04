# Intervalo global de DVR — candidato validado, sin activación real

13/11/2026, Paraguay. Implementación local sobre La Plata IT Monitor; no se publicaron cambios en el backend operativo ni se modificaron intervalos reales. No se modificaron DVR ni se crearon migraciones. El acceso directo Windows conserva el cliente operativo anterior.

## Función implementada

En **Dispositivos**, panel de intervalo global con opciones de **5, 10 o 15 minutos**, consulta previa del número de DVR y de cuántos cambiarían, capacidad proyectada para 65 locales, confirmación administrativa explícita, progreso y reversión.

El alcance son DVR activos, habilitados, de sucursales habilitadas y con un método admitido. No habilita dispositivos, sucursales ni el motor central. Excluye computadoras, routers y otros tipos de inventario. La auditoría previa contó 48 DVR elegibles; el panel consulta el número actualizado al servidor antes de confirmar. Una firma del alcance impide aplicar una previsualización obsoleta.

La operación conserva los intervalos anteriores en `monitoring_audit`, sin modificar su esquema. Se procesan **hasta 5 DVR por lote**, con **60 segundos de observación entre lotes**. Los vencimientos se distribuyen dentro del intervalo; no se hace un barrido ni se ejecutan diagnósticos desde el botón. Se mantienen los dos cupos automáticos globales y el máximo de una búsqueda de grabaciones simultánea.

Ubuntu procesa los lotes a través del programador existente. El progreso persiste entre reinicios, no depende de que Windows siga abierto. Si la cola supera dos trabajos vencidos o su mayor atraso supera 30 segundos, la operación pausa los lotes siguientes y vuelve a observar. Después de 30 minutos sin completar se detiene la modificación adicional. Las comprobaciones ya existentes continúan con sus protecciones; no se aumentó concurrencia ni se fuerza un equipo ocupado.

Se registran excepciones por ediciones individuales concurrentes, dispositivos retirados/deshabilitados u ocupados. No se anuncia que todos cambiaron si hubo excepciones. La reversión de la última operación restaura los intervalos guardados, redistribuye los vencimientos y preserva ediciones individuales posteriores. Si un equipo está ocupado, la reversión se rechaza para reintentar, sin interrumpir su comprobación. Los eventos de auditoría anteriores no se eliminan.

**Reloj:** permanece cada 300 segundos. **Grabaciones:** no se modifica habilitación, intervalo de 3600 segundos, período ni políticas existentes. **Otros equipos:** no se modifican sus intervalos; sí se incluye su carga TCP/ICMP habilitada en la proyección. El estado persistente global y las autorizaciones ISAPI no cambian.

## Capacidad y prueba de carga

La estimación usa p95 de las últimas 24 horas, 200 ms adicionales y un factor 1,5; reserva margen de al menos 50% de los dos cupos. Proyecta **65 DVR**, reloj de cinco minutos y grabaciones de una hora en los 65, aun cuando actualmente solo 08 y 65 tienen grabaciones automáticas. Añade trabajos TCP/ICMP de los equipos no DVR habilitados, con presupuesto conservador de 3,3 segundos por sonda.

Con las latencias de la auditoría anterior, cinco minutos representa aproximadamente 47% de los cupos previstos antes de ajustar la carga adicional de otros equipos. No es una medición del CPU ni una garantía ante fallos generales de la red.

Modelo determinista de cuatro horas, consultas escalonadas, dos cupos, separación de arranques de un segundo y bloqueo por dispositivo:

| Intervalo general | Trabajos DVR/reloj/grabaciones | Terminados | Pendientes al cierre | Demora p95 | Demora máxima |
| --- | ---: | ---: | ---: | ---: | ---: |
| 5 minutos | 6500 | 6500 | 0 | 3 s | 18 s |
| 10 minutos | 4940 | 4940 | 0 | 3 s | 16 s |
| 15 minutos | 4420 | 4420 | 0 | 3 s | 16 s |

El escenario de cinco minutos tuvo un pico transitorio de tres trabajos en cola; no creció ni persistió. Con aproximadamente 5% de trabajos lentos: pico de diez, demora p95 16 s, máximo 44 s y cierre sin pendientes. Con aproximadamente 10%: pico de doce, p95 20 s y cierre sin pendientes. Con todos los equipos agotando plazos: se acumulan miles de trabajos. **No se considera segura una activación indiscriminada bajo fallos persistentes.** El modelo no consulta equipos ni sustituye una medición operativa de las fases del piloto.

Por esta razón, `can_apply` no depende solo de la estimación. Exige también evidencia nativa aprobada y protegida para el servidor y el código exacto. El cliente no puede aprobarla enviando una IP, un booleano o un parámetro editable.

## Evidencia nativa y límites de aprobación

Se ejecutó un ensayo en Ubuntu con Node.js 24 y PostgreSQL 16, dentro de red privada y clúster temporal, sin credenciales reales. Se reutilizó el arnés existente: CPU 25%, memoria 384 MiB por unidad, límite de procesos, I/O y duración; configuraciones operativas y PostgreSQL existente inaccesibles para las unidades de prueba. Se verificó el hash de la versión instalada antes de copiar el código candidato al entorno aislado.

Las pruebas incluyen 65 sucursales simuladas, múltiples instancias del programador, interrupciones, persistencia, auditoría de lotes y reversión. No se modificó el release operativo, no se reinició el monitor ni se hicieron solicitudes a DVR reales. El clúster temporal se detuvo y eliminó. `NATIVE.json` y `NATIVE.tap` vinculan resultados a los hashes probados. El horizonte de cuatro horas del modelo es **tiempo simulado**, no cuatro horas de carga real sostenida en producción.

El recibo funcional `NATIVE.json` **no equivale por sí solo a una autorización operativa para cambiar los 48 DVR**. El lector de capacidad requiere un archivo explícito del servidor (`GLOBAL_INTERVAL_CAPACITY_FILE`), propiedad root y legible por la cuenta de servicio sin concederle escritura, rutas sin enlaces ni escritura de terceros, host y código coincidentes, métricas completas, ausencia de pendientes al cierre y vigencia para iniciar la operación. No se instaló ese recibo ni se alteró el entorno del servicio. La caducidad del recibo solo afecta futuras modificaciones globales; no detiene el backend ni el monitoreo ya autorizado.

## Pruebas locales

- Backend completo: 395 aprobadas, cero fallidas; 34 pruebas condicionadas a entornos específicos omitidas en la ejecución general.
- Cliente completo: 183 aprobadas, cero fallidas; dos integrales ejecutadas mediante el entorno aislado.
- PostgreSQL aislado: operación global y prueba existente de 65 sucursales aprobadas; nueve pruebas en total en esa selección.
- Edge real con PostgreSQL aislado: vista de cámaras y previsualización global, conteo, bloqueo sin evidencia nativa, cero consultas a DVR; tres pruebas aprobadas junto con las pruebas de interfaz global.
- API: autorización administrativa obligatoria, origen no autorizado rechazado, previsualización sin escritura y confirmación exacta antes de mutar; aprobada.
- Compilación Tauri y NSIS: correcta. Ejecutable candidato separado; no reemplazó el acceso directo operativo.
- Repetición nativa final: **49 aprobadas, cero fallidas, cero canceladas y cero omitidas**, con los hashes actuales del módulo global y del programador. El clúster temporal se eliminó y el servicio operativo permaneció activo.

El estado definitivo de la última repetición nativa consta en `NATIVE.json`; no se declara aprobación operativa a partir de una revisión anterior del código. Las cadenas de procedencia locales se actualizaron con snapshots y hashes exactos, manteniendo los controles y registros anteriores.

Una repetición intermedia falló en la prueba de pausa persistente y canceló casos dependientes; se conserva íntegra en `NATIVE-FAILED.json` y `NATIVE-FAILED.tap`. El arnés mezclaba pulsos automáticos de un segundo con avances manuales de `tick()` y una barrera que aceptaba cualquier dispositivo. Se aisló ese ensayo de los pulsos de fondo, se dejaron futuros los demás dispositivos y se añadió una aserción del ID exacto que entra en la barrera. Se conservaron las aserciones de cancelación, ausencia de consultas posteriores y ausencia de falsas incidencias. La repetición local de persistencia pasó sus trece pruebas. No se cambió la lógica productiva de pausa para hacer pasar el ensayo.

## Archivos principales

- `backend/src/monitoring/global-interval.js`: alcance, capacidad, autorización, lotes persistentes y reversión.
- `backend/src/monitoring/service.js`: integración de lotes en el programador existente.
- `backend/src/routes/monitoring.js`: GET de estado, POST de previsualización, aplicación y reversión, bajo autorización y CORS existentes.
- `frontend/js/global-interval-app.js`, `frontend/js/inventory-app.js`, `frontend/index.html`: panel y confirmaciones.
- Pruebas `global-interval*` de backend y cliente; prueba integral Edge ampliada.
- Este directorio: evidencia, carga simulada, snapshots, procedencia y preparación del ensayo nativo.

## Estado final y siguiente paso seguro

**No se desplegó la función ni se habilitaron cinco minutos globales.** El backend Ubuntu sigue en su versión operativa y sus intervalos originales. No hay una operación global autorizada ni un recibo de capacidad habilitado en producción.

La lectura final del servidor confirma 45 DVR a 900 segundos, tres DVR a 300 segundos y una computadora TCP a 900 segundos. `PRODUCTION-STATE.json` conserva esa evidencia. El panel nuevo está en el candidato local; la aplicación operativa sigue usando su versión anterior hasta un despliegue coordinado de backend y cliente.

Antes de aplicar a todo el alcance, corresponde confirmar un piloto medido con un grupo pequeño, observar al menos varios ciclos completos, backlog, seguridad y recursos y conservar el mapa de reversión. Propuesta concreta para aprobación: cinco DVR actualmente a quince minutos, sucursales 01–05, pasarían temporalmente a cinco minutos; 07, 17 y 35 ya configurados a cinco minutos permanecerían iguales. El resto conservaría sus intervalos. Esta propuesta **no se ejecutó**.

La aprobación solicitada por el requisito 8 debe especificar alcance y cambio. El despliegue posterior de código deberá pasar por el mecanismo protegido existente, con respaldo y reversión, incluyendo el nuevo módulo en el manifiesto. No se entrega este candidato como instalador de producción ya autorizado ni se omiten atestaciones para publicarlo.
