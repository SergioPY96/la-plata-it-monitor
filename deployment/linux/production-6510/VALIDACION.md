# Validación local 6.5.10

Fecha: 2026-11-02. Preparación local, sin SSH/SCP ni cambios en Ubuntu.

## Resultados obtenidos

- `node backend/scripts/test-replacement.cjs`: **472 aprobadas**, 338 backend y 134 escritorio; cero fallos, cancelaciones u omisiones. PostgreSQL 18 temporal independiente, Node 22.17.1 en Windows y Edge real, con DVR simulados. La instancia temporal se cerró correctamente. No se utilizó PostgreSQL operativo ni DVR reales.
- Prueba nueva `backend/test/linux-production-package.test.js`: 5 casos contados por node:test, incluidos en la suite completa. Comprueba fuentes/SQL originales, ausencia de instalador/shims, rechazo de alteración, falsa aprobación, clave privada, `.ENV`, addon nativo y parámetros de aplicación no admitidos. El CLI no declara validación nativa en Windows.
- ZIP 655 original: SHA-256 `0131DD12B87710F125373EFFADE12858566874C3A7E4CFF5B1DD54053FEDEE64`; 883 archivos del manifiesto íntegros, esquema `8448646b8b53d0dd947d2ce446b8ec3ea8d14dd5afff02e1126221f6e26b6695`.
- ZIP 656 original: SHA-256 `34C67AF10C9D9F1653ADA484E74664EA89C95D46E9820DDE72C4FDA443F8AC56`, sin cambios. No se utiliza en producción.
- Lock actual: 91 entradas incluyendo raíz; cero entradas con hasInstallScript o restricciones os/cpu. Los paquetes resueltos proceden de registry.npmjs.org y tienen integridad SHA-512. Instalación de dependencias offline/ignore-scripts, sin recompilar ni copiar node_modules operativos. No es una auditoría de vulnerabilidades de todos los paquetes.
- El código, frontend, migraciones 001–010, `.env` y archivos protegidos de etapas anteriores se mantienen íntegros. No se añadieron migraciones ni dependencias al proyecto.

## Archivo final

El ZIP y su SHA externo se publican en `artifacts/la-plata-linux-6510.zip` y `.zip.sha256`; el hash del propio ZIP se registra fuera del paquete para evitar una referencia circular. Tras crear el ZIP se debe extraer en un directorio temporal nuevo y ejecutar `linux/production-6510/verify.cjs` contra ese contenido, además de cotejar el hash externo.

El manifiesto fija archivos, ID de release, esquema y `installationApproved=false`. Rechazar salidas incompletas o directorios draft; solo transferir el ZIP final y el SHA cotejado por canal independiente. No ejecutar `manage.cjs` de paquetes históricos.

## Límites de esta evidencia

No se ejecutaron Node24/Linux, PostgreSQL16, systemd, Nginx, filtros BPF/I/O ni restauración nativa en esta etapa. El servidor tiene aproximadamente 28 GB disponibles según el usuario; no alcanza al diseño preservado de 31 GiB más WAL/temporales/reserva. No se verificaron ni reservaron puertos, volumes, DNS o certificados en Ubuntu.

El estado de Soporte retirado proviene de la confirmación del usuario; no se ha vuelto a auditar y no autoriza a alterar su código, bases o respaldos. No hay traslado de datos o AES del monitor22, activación de monitoreo, instalación ni push. Los gates pendientes se detallan en README.md y los comandos por fase en INSTALLATION.md.