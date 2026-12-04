# Reproducir sin utilizar producción

Los scripts de esta carpeta son de desarrollo. El único destino de `lab-ssh.cjs` es el emulador local `127.0.0.1:22442`, con clave y known_hosts propios. No aceptan el servidor productivo como argumento.

## Comprobaciones Windows

Desde `C:\Proyectos\la-plata-it-monitor`:

```powershell
npm test
npm run desktop:test
node --test backend/test/phase11-provenance.test.js backend/test/phase11-package.test.js
powershell.exe -NoProfile -File deployment/linux/monitoring-phase1.1-20261125/Verify-CandidateZip.ps1
```

Las pruebas SQL optativas requieren el lanzador aislado, no variables de conexión operativas:

```powershell
node backend/scripts/test-monitoring-phase1.cjs monitoring-phase1.integration.test.js
```

En este equipo usa PostgreSQL 18 para ese ensayo Windows, no acredita PostgreSQL 16. Crea otro clúster en puerto aleatorio/loopback, contraseña ficticia y directorio temporal propio; detiene su clúster al terminar y conserva los fallos. El entorno de los tests elimina PGHOSTADDR, PGSERVICE, PGSERVICEFILE, PGPASSFILE, PGOPTIONS y DATABASE_URL heredados. No importa `.env` operativo para seleccionar su destino.

## Ubuntu local

El laboratorio conservado está en `%LOCALAPPDATA%\LaPlataMonitorLabs\phase11`, sin servicio ni inicio automático de Windows. Contiene QEMU portable extraído, imagen Ubuntu verificada, overlay propio, código público y caché npm pública con integridad del lock. No ejecutar el instalador QEMU ni instalarlo en el servidor. Los hashes y fuentes están documentados en INFORME.md.

Si está detenido, `node deployment/linux/monitoring-phase1.1-20261125/local-linux.cjs` inicia solamente ese emulador, verificando sus entradas; rechaza otra instancia activa. La copia existente ya tiene Node 24.18.1 y PostgreSQL 16.15. La identidad SSH se conserva en su known_hosts dedicado. Si cambia, verificar la consola local antes de aceptar otra clave.

No ejecutar bootstrap ni apt para repetir las pruebas de una imagen ya preparada. La descarga/bootstrap original se conserva para auditoría y requiere el proxy público limitado descrito en INFORME.md. Una imagen o entrada cuyo checksum ya no coincida debe rechazarse, no aprobarse actualizando hashes a ciegas.

Los comandos siguientes presuponen las fuentes r3 verificadas y ningún otro ensayo activo:

```powershell
node deployment/linux/monitoring-phase1.1-20261125/lab-ssh.cjs deployment/linux/monitoring-phase1.1-20261125/version-local.sh
node deployment/linux/monitoring-phase1.1-20261125/lab-ssh.cjs deployment/linux/monitoring-phase1.1-20261125/run-native.sh
node deployment/linux/monitoring-phase1.1-20261125/lab-ssh.cjs deployment/linux/monitoring-phase1.1-20261125/run-supplemental.sh
node deployment/linux/monitoring-phase1.1-20261125/lab-ssh.cjs deployment/linux/monitoring-phase1.1-20261125/run-load.sh
node deployment/linux/monitoring-phase1.1-20261125/lab-ssh.cjs deployment/linux/monitoring-phase1.1-20261125/run-migration-expanded.sh
powershell.exe -NoProfile -File deployment/linux/monitoring-phase1.1-20261125/collect-local.ps1
```

`run-load.sh` exige los informes críticos r3 y SQL aprobados, trabaja solo y mantiene 63 DVR/304 canales ficticios, límites 25% de un CPU, 512 MiB y 128 tareas. Dura aproximadamente ocho minutos más preparación/cierre. No reducir su duración ni cambiar los intervalos para obtener más muestras. La CPU emulada no equivale al rendimiento del servidor definitivo.

`run-r3-critical.sh` fue una transición de la evidencia r2 a r3: archiva ese ensayo anterior una sola vez y rechaza sobrescribirlo. Para una ejecución repetida utilizar el mismo comando Node listado en su cuerpo con otro nombre de log; no borrar la evidencia anterior. El empaquetador nativo también exige una ruta de salida nueva; si ya existe, verificarla o usar un nombre nuevo, sin sobrescribir paquetes.

## Cierre

Recolectar antes los informes, comprobar las unidades transitorias y clústeres temporales, y apagar el invitado de manera ordenada. Los directorios de fallos se conservan detenidos. No forzar eliminación de carpetas bloqueadas ni detener procesos ajenos a este laboratorio.

Nada de lo anterior autoriza el despliegue. El procedimiento condicionado y sus bloqueos están en DESPLIEGUE-Y-REVERSION.md y COMPATIBILIDAD-ACTUALIZADOR.md.
