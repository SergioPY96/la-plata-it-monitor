# Compatibilidad pendiente del actualizador

Análisis de fuentes y evidencia **ya guardada**; no se ejecutó un preflight contra producción en esta fase.

| Elemento | Evidencia anterior del servidor | Adaptador r5 histórico | Candidato Fase 1.1 |
|---|---|---|---|
| Etapa | 6.5.42-dev-reader, revisión 35 | Exige baseline 6.5.40 | 6.5.42-monitoring-phase1.1-20261125-r3 |
| Ledger | 19 migraciones | Exige exactamente 18 antes de migrar | Verifica exactamente 19 antes de proponer 020 |
| Hash esquema anterior | fbb18366a859eac691c4c7e0288cac7393773927ab0b633ef23d4935e9aa19ce | Exige 1e37e2866cdf2b58ab3689e0eafb24bd8c821fead38d7c2bcd93a39c95d537a7 | 001–019 conserva el hash auditado |
| Herramientas | Perfil 6.5.18 adoptado, hash 53cf061cd7e37e51dfdf618dbf79e7de54e5900aad26145187e8b63624f1fba0 | Conserva herramientas y helper 6532 fijado | No incorpora reemplazos privilegiados |
| Formato | Manifiestos de release + herramientas + deployment.json atestado | MANIFEST.json con files/support, baseline y helper fijados | manifest.json, formato monitoring-backend-update-v1, solo backend |
| Operación | Debe conservar guardián, TLS, nftables y autorización persistente | Aplica solo 018→019 y retiene 019 al volver al código anterior | `transitionPlan` no aplica nada y marca adaptación necesaria |

Fuentes revisadas: `production-6542-r5/policy.cjs`, `updater.cjs`, el helper fijado `production-6532/server.py` y la evidencia de despliegue de la auditoría de frecuencia. **No es seguro ejecutar r5 apuntándolo al nuevo ZIP ni cambiar sus constantes para que acepte un paquete diferente.**

Para el siguiente trabajo de preparación:

1. Obtener/reconciliar el manifiesto exacto del release instalado mediante auditoría de lectura autorizada y reutilizar sus herramientas, sin reemplazarlas por archivos locales históricos.
2. Producir un envelope compatible que incorpore los hashes del payload r3 y las herramientas conservadas, con autorización limitada a ese baseline y a 019→020. No convertir el nuevo registro de sucesión de fuentes en una atestación productiva.
3. Validar todos los checksums 001–019, el de 020, dependencias, permisos, inventario/agendas, respaldo restaurado y el estado del guardián **antes de detener** el monitor.
4. Reutilizar el flujo existente de parada, transacción, publicación, autorización y salud. La única extensión de esquema autorizable será 020; rechazar 018, 020 ya divergente, migraciones extra o checksums distintos.
5. Comprobar los privilegios sobre `monitoring_executions` y el rol de backup; no aumentar max_connections ni conceder privilegios globales.
6. Probar fallo antes/después de COMMIT, fallo de salud y rollback del código reteniendo 020, con publicación del nuevo hash de esquema y reatestación correctas.
7. Ensayar bajo el perfil completo del guardián y los límites I/O pertinentes. El laboratorio actual mide CPU/RAM/pids con systemd, pero su disco ext4 virtual no reproduce el LVM operativo y no ha certificado ese flujo privilegiado.

El paquete actual es una entrada verificable para ese trabajo. No contiene un `apply` que omita estas precondiciones; por ello **la instalación sigue técnicamente bloqueada**, aunque las pruebas funcionales de motor y SQL sean satisfactorias.
