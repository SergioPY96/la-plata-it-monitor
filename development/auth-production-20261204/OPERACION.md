# Procedimiento protegido pendiente de integración

No ejecutar en el servidor operativo. No hay una CLI productiva aprobada en esta entrega. No invocar `npm run db:migrate` ni adaptar manualmente el ledger para aplicar la candidata 021.

## Preparación y alta inicial

1. Sellar el release, política de transición, SQL y ACL; comprobar exactamente el origen 020 y el perfil del monitor. Mantener mecanismo anterior y una vía administrativa válida de reversión. No asumir vigente la autorización que antes mostraba 05/12/2026.
2. Verificar backup CMS actual, restauración consistente y custodia de claves. Separar clave de cifrado de DVR, envoltura de refresh, TLS y destinatario de códigos. Ninguna se introduce en el repositorio o en argumentos.
3. El operador autorizado, desde consola local/SSH protegida y herramienta root/TTY atestada, ingresa la única cuenta `soporte.it` y contraseña dos veces por entrada oculta. Verificar base, rol, esquema/hash y recibo de autorización antes de llamar `createInitialProvisioner`. No ofrecer endpoint remoto de registro.
4. Crear cuenta deshabilitada y sobre CMS para certificado público aprobado. Cualquier cuenta preexistente, aunque esté deshabilitada, bloquea repetir el alta. No hacer UPSERT ni borrar una cuenta para volver a empezar.
5. Entregar el sobre al custodio externo, verificar descifrado, contenido y huellas. El custodio proporciona el desafío de acuse por el canal seguro establecido, nunca por chat o archivo de texto compartido. Registrar entrega real; no basta calcular el SHA del sobre.
6. Activar transaccionalmente con recibo y desafío; comprobar revisión, contraseña hasheada, ocho códigos y cuenta aún deshabilitada. Una respuesta perdida se reconcilia leyendo estado/auditoría; no repetir el alta a ciegas.
7. Probar login, lector sin login administrativo, rechazo de escrituras con lector y auto login desde la bóveda nueva. No modificar DPAPI legacy ni usar el perfil Dev. La contraseña no se persiste.
8. Probar recuperación controlada sin usar códigos reales en logs: recuperación revoca sesiones/grants nuevos y exige nuevo login. Preparar, entregar y activar otro lote antes de considerar terminada la puesta en marcha. Mantener legacy hasta aceptación y autorización separada.

## Reposición

1. Solicitar sesión administrativa válida y contraseña reciente; emitir prueba de un uso ligada a `['prepare', operation_id]` y `recovery_change`.
2. `POST /api/auth/recovery/prepare`: devolver únicamente el sobre cifrado y metadatos. Contraseña/códigos/desafío no aparecen en JSON sin cifrar. Los códigos antiguos siguen vigentes durante la entrega. La repetición idempotente requiere una prueba nueva y la misma concesión; nunca produce un segundo lote para la misma operación.
3. Custodio descifra y verifica el lote. Obtener otra prueba crítica ligada a `['activate', operation_id]`.
4. `POST /api/auth/recovery/activate`: metadatos, desafío y prueba. En una transacción retirar el lote anterior, insertar ocho hashes nuevos y limpiar el material de entrega. Repetición, recibo incorrecto, concesión/revisión cambiada, prueba usada o vencimiento abortan sin retirar los códigos vigentes.
5. Si se pierde la entrega, preparar un lote nuevo mediante la vía protegida. No reconstruir códigos a partir de hashes ni permitir usar los anteriores retirados. El histórico de hashes consumidos se conserva.

## Instalación y reversión propuestas

- El guardián debe aprobar el release exacto y la transición, conservar su parada ante fallas y vigilar los mismos recursos. No sustituirlo por `verifyAttestations: async()=>{}`: eso es exclusivamente un fixture.
- Aplicar SQL y ACL mediante el actualizador y bloqueos existentes; no aumentar max_connections ni cuotas sin medición. Cuenta runtime sin alta/activación, owner NOLOGIN no asumible, lector sin secretos, bootstrap sin tablas de monitoreo.
- La nueva composición no inicia otro programador; el futuro entrypoint debe iniciar/parar el mismo `app.locals.monitoring`, recuperar exclusivamente su habilitación persistida y conservar intervalos.
- Ante falla crítica, detener únicamente el candidato y revertir código/configuración por el manager, conservando la 021 y los datos. Antes debe haberse probado que el guardián reconoce el esquema retenido y que el controlador antiguo rechaza de forma segura actores nuevos pendientes.
- No restaurar una base antigua para revertir solo código. Una recuperación de desastre requiere restauración aislada completa, roles/ACL y claves correctas, además de reconciliar o revocar nuevas sesiones/códigos que se hubieran revocado después del snapshot. Sin esa conciliación podrían reaparecer credenciales revocadas.
- Revertir cliente a r5 conservado sin tocar perfiles o DPAPI. No cambiar Ubuntu para compensar un fallo de Windows.

## Repetir ensayos locales

`node development/auth-production-20261204/build.cjs` genera política y SQL **candidatos**, sin editar las veinte migraciones originales.

`node development/auth-production-20261204/test/run.cjs` crea/detiene exclusivamente un PostgreSQL 18 desechable de Windows, con TLS y claves ficticias privadas. Sin acceso al servidor.

El ensayo Ubuntu usa `test/linux-control.cjs` y `test/linux.sh`, limitado al huésped QEMU verificado `127.0.0.1:22442`; no admite un host operativo como argumento. Requiere huésped aislado iniciado, disco hijo y red restringida. No reutilizarlo contra producción.

Los backups del fixture se conservan cifrados fuera del repositorio; las claves privadas temporales se retiran al finalizar. No representan custodia externa de claves reales ni un backup productivo vigente.
