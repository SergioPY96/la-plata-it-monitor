# Adaptadores de dispositivos

El registro es pasivo: importar un adaptador no inicia conexiones. En etapa 5 se registra hikvision_isapi para diagnósticos manuales DVR/NVR, con transporte GET limitado, Digest y XML/JSON normalizados. La etapa 5.4 agrega POST exclusivamente para consultas de metadatos en ContentMgmt/search, con acción manual e historial separados; no permite descargas ni cambios en el DVR.

El servicio de diagnóstico autoriza primero el destino registrado, obtiene temporalmente la credencial descifrada y suministra un contexto con plazo total y transporte restringido al adaptador. El adaptador devuelve resultados normalizados, intentos fechados y capacidades comprobadas. No recibe destinos desde el cliente y no guarda respuestas crudas ni secretos.

Las carpetas de otros tipos siguen reservadas para adaptadores futuros. No hay tareas periódicas, descubrimiento ni efectos de red al importar módulos. Ver la documentación de etapa 5 en el README raíz para seguridad, interpretación y pruebas.
