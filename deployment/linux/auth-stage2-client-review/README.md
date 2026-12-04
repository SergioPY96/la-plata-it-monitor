# Sucesión local de fuentes del cliente

Revisión del 02/12/2026 autorizada para resolver los fallos de procedencia durante el desarrollo local de autenticación. **No concede despliegue de backend ni cliente.**

El registro anterior `pilot-final-preparation-20261128/CLIENT-SUCCESSION.json` permanece íntegro, con SHA-256 `1aab3e578581ffc11029a5132f8228ebc1b908baf9eccb92b2bc36e7ee5b063c`, y figura como predecesor de esta revisión. Se conservan además los predecesores históricos ya registrados.

Las divergencias correspondían a la organización local de comprobaciones horarias y correcciones posteriores de presentación, documentadas en `design/clock-history-layout-20261201/` y `design/clock-text-diagnosis-20261201/`. Esta etapa no modifica esos archivos de interfaz.

El nuevo registro fija los bytes actuales exactos de todas las fuentes anteriores, con el hash previo explícito para las cuatro divergencias. No acepta fuentes por nombre, fecha, patrón de hash o por tener simplemente una prueba aprobada. Los registros anteriores se verifican por sus hashes exactos.

El registro antiguo incluía como «predecesores» tres rutas mutables de frontend. Esas rutas no podían contener simultáneamente los bytes anteriores y los posteriores. Esta revisión conserva esas referencias en `legacyMutableReferences` y en el registro anterior intacto; los bytes actuales se verifican en `files`. Se conservaron copias anteriores exactas disponibles para CSS y Alertas. No se inventaron copias anteriores de HTML o presentación horaria: sus hashes históricos permanecen documentados en el predecesor y `BEFORE.json` de aquella etapa.

El verificador fija el SHA-256 de este nuevo registro, revisa alcance y prohibiciones de despliegue, y comprueba toda la cadena y fuentes. Las pruebas existentes de modificación de cualquier byte, registros alterados o falsas aprobaciones continúan ejecutándose sin cambios.

La revisión de fuentes de runtime no se actualizó: sus bytes ya coincidían. La nueva autenticación reside en `development/` y no se incorpora al paquete Linux ni al cliente instalado por esta revisión.
