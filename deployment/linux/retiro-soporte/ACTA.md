# Acta de preparación y autorización — retiro reversible Soporte IT

Estado inicial: **NO EJECUTADO / EJECUCION NO AUTORIZADA**. Completar mediante referencias a un expediente privado; no incluir contraseñas, tokens, claves ni contenido de .env. No rellenar automáticamente los campos con datos supuestos.

## Identificación y alcance

- Servidor / huella SSH confirmada por canal independiente: PENDIENTE.
- Responsable de negocio de ambos dominios y aprobación de indisponibilidad: PENDIENTE.
- Unidad confirmada y estado active/substate/unit-file-state original: PENDIENTE.
- Triggers/supervisores/jobs exclusivos y dependencias compartidas: PENDIENTE.
- Inventario privado de rutas, tipos de entries Nginx, destinos/enlaces, permisos y versiones: PENDIENTE.
- Base(s), roles, extensiones, adjuntos y propietarios confirmados por DBA: PENDIENTE.
- Confirmación del operador del monitor22 de que no comparte componentes retirados: PENDIENTE.

## Gates antes de autorizar

- [ ] Ambos dominios e integraciones confirmados sin uso o con indisponibilidad aprobada.
- [ ] Respaldo inicial cifrado completo, hashes y copia externa verificados.
- [ ] Secretos/configuración/TLS bajo custodia recuperable y autorizada, fuera del repositorio.
- [ ] Restauración funcional inicial comprobada en entorno aislado aprobado.
- [ ] Procedimiento de quiesce, respaldo final y restauración final acordado.
- [ ] Configuración de mantenimiento y reversión revisada; no expone adjuntos ni sirve el monitor por defecto.
- [ ] Renovación TLS y tareas compartidas preservadas.
- [ ] Espacio de respaldo y destino externo confirmados; sin dependencia de borrar datos.
- [ ] Ventana, responsables y criterios de abortar/revertir aprobados.
- [ ] Autorización explícita posterior para ejecutar la baja registrada.

## Registro de una futura ejecución autorizada

- Referencia de autorización y ventana: PENDIENTE.
- Inventario/hash previo y expediente de recuperación: PENDIENTE.
- Respaldo final cifrado / catálogo / custodia / restauración comprobada: PENDIENTE.
- Cambios exactos de unidad, triggers y entries Nginx: PENDIENTE.
- Resultado de configuración, servicio, puerto, dominios, PG y monitor22: PENDIENTE.
- Métricas antes/después, observación y aceptación: PENDIENTE.
- Fecha de revisión de conservación de datos, sin borrado automático: PENDIENTE.
- Reversión aplicada si corresponde, motivo y resultado: PENDIENTE.

La aprobación de esta acta no autoriza instalar o activar La Plata IT Monitor ni eliminar Soporte permanentemente. Son decisiones posteriores con sus propios requisitos.

## Revisión 6.5.9 — previa a la baja

Informe: [VALIDACION-659.md](VALIDACION-659.md). Auditoría actual preparada; ejecución y resultado remotos pendientes. La huella SSH se verificó en 6.5.3, pero no sustituye el inventario actual. No hay respaldo/restauración comprobados ni autorización de desactivación. Todos los gates operativos anteriores permanecen abiertos. Registrar aquí la referencia privada del JSON y la revisión de dependencias cuando estén disponibles, sin copiar secretos.
