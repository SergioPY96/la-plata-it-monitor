# Código fuente y ramas

Este repositorio contiene el código fuente, las pruebas y la documentación de La Plata IT Monitor. La rama `preparacion-autenticacion` conserva el trabajo de preparación del nuevo sistema administrativo. Su presencia aquí no autoriza un despliegue ni acredita que todos los componentes de desarrollo estén listos para producción.

Los ejecutables instalados, las dependencias descargadas, los respaldos, los paquetes de distribución, los archivos `.env`, las claves privadas y las autorizaciones DPAPI permanecen fuera del control de versiones. Los dos PEM de `backend/test/fixtures/service-test-*` son material ficticio público de pruebas, nunca apto para producción.

Para instalar dependencias se utiliza `npm ci`. Las comprobaciones generales son `npm test` y `npm run desktop:test`; el entorno de desarrollo Windows se inicia con `npm run desktop:dev`. Las pruebas nativas y las integraciones optativas requieren sus laboratorios y artefactos declarados. No deben dirigirse a las bases o dispositivos operativos.

La configuración local debe prepararse desde `.env.example`, usando los procedimientos de seguridad correspondientes. Clonar el repositorio no transfiere permisos administrativos, certificados privados ni autorizaciones de otra computadora.

El candidato de autenticación y sus pendientes están documentados en `development/auth-release-20261204/INFORME.md`. Los avances posteriores de recuperación histórica están en `development/auth-restore-20261204/`; su adaptador actual es exclusivo de laboratorio y no debe instalarse en Ubuntu productivo.
