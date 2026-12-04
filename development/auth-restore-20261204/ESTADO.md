# Estado del trabajo antes de publicar el código fuente

Trabajo de desarrollo sobre el candidato inmutable `6.5.42-auth.20261204.11`. No se modificó producción ni se generó una autorización de despliegue.

Implementado en laboratorio:

- Barrera externa de generación, marca protegida en el comentario del esquema `monitor_auth` y middleware que bloquea el acceso durante la recuperación.
- Revocación de sesiones, renovaciones, pruebas, códigos y autorizaciones heredadas restauradas; contraseña y códigos nuevos con entrega CMS y acuse de custodia.
- Reanudación tras fallos de SQL o publicación, conservación de filas históricas y comprobación completa del respaldo de prueba.
- Verificación de PKI de dos niveles, SAN IP, propósito y CRL; recibos externos firmados de custodia.
- CLI con manifiesto fijado, root, TTY y bloqueo compartido. El adaptador está deliberadamente limitado a una base y un servicio ficticios.
- Variante nativa separada que exige la opción de revocación en WinHTTP, conservando el candidato r11 original.

Resultados obtenidos: 23 pruebas nativas Ubuntu/PostgreSQL 16 (22 casos y su contenedor), 8 comprobaciones CLI/systemd, 6 pruebas Rust, una prueba del adaptador de aplicación, 541 pruebas backend y 299 del cliente. Las suites generales mantienen 42 y 4 integraciones optativas omitidas, respectivamente.

Pendientes antes de producción:

1. Integrar y ensayar el suplemento en el actualizador protegido y los hooks reales del backend/guardián. El adaptador de laboratorio no es un adaptador productivo; no debe copiarse como tal ni provocar una llamada recursiva al guardián desde su propio `ExecStartPre`.
2. Validar WinHTTP contra certificados realmente válidos, revocados y con CRL inaccesible. Las seis pruebas Rust verifican compilación y configuración de la API, sin sustituir ese ensayo HTTPS.
3. Completar el procedimiento operativo de PKI, custodia, configuración y responsables reales; no existen claves reales aprovisionadas por este trabajo.
4. Mantener la barrera antes de cualquier restauración. Una restauración manual de solo datos que omita la marca no puede detectarse únicamente comparando el comentario del esquema. El procedimiento protegido es obligatorio.

Las comprobaciones de este suplemento emplearon una base pequeña independiente y material ficticio. La restauración completa de 1.401.221 filas corresponde al ensayo r11 anterior, no se presenta como una repetición de este suplemento. Los ensayos físicos de otra PC y reinicio Windows siguen diferidos.

Este estado registra trabajo en curso; no reemplaza el informe final ni los procedimientos definitivos pendientes.
