# Fuentes y límites de compatibilidad

Consulta documental realizada el 27/11/2026. No se hicieron solicitudes a DVR.

1. [Hikvision — Configure Recording Schedule](https://enpinfo.hikvision.com/hkwsen/unzip/20230410194813_20373_doc/GUID-555A095D-1626-4BD1-B598-E23D0546A7D3.html). Fuente oficial: distingue programación continua, movimiento, alarmas y eventos; los tipos condicionados requieren la configuración del disparador correspondiente. No demuestra qué rutas implementa cada firmware instalado.
2. [Hikvision TPP — buscador de guías ISAPI/OTAP](https://tpp.hikvision.com/download/). Fuente oficial: las guías se seleccionan por modelo/serie y requieren el acuerdo de materiales. No se inició sesión, no se aceptó ningún acuerdo ni se descargó una guía específica por modelo. La confirmación documental individual sigue pendiente.
3. [Intelligent Security API (General Application) Developer Guide, de Hikvision; copia pública del PDF en un repositorio externo](https://raw.githubusercontent.com/loozhengyuan/hikvision-sdk/master/resources/isapi.pdf). Documento primario del fabricante alojado fuera de su web; referencia del protocolo, no certificación del firmware local. Se consultó el texto indexado: la apertura directa de la herramienta web no pudo procesar su content-type. Describe GET de profile, tracks y capabilities, así como búsqueda por ContentMgmt/search. Los endpoints candidatos deben contrastarse con la guía oficial por modelo y con respuestas autorizadas antes de implementarse. No se usó la implementación del repositorio ni interpretaciones de blogs.
4. [Ficha oficial DS-7100HGHI-K1, V4.30.200](https://www.hikvision.com/content/dam/hikvision/products/S000000001/S000000132/S000000133/S000000138/OFR000178/M000018278/Data_Sheet/Datasheet-of_DS-7100HGHI-K1_V4.30.200_20211029.pdf). Identifica una familia próxima al 08; no acredita endpoints de programación ni equivale a la versión V4.30.204 instalada.

Evidencia local primaria:

- `../recording-audit-20261127/EVIDENCIA.json`: 63 DVR/304 canales, captura 27/11 10:43:21–10:43:31 Paraguay; últimos estados y 24 h de búsquedas almacenadas.
- `../phase11-findings-20261127/EVIDENCIA.json`, `ANALISIS.json`: ventanas comparables, intentos ISAPI y tiempos del trabajo; 11 timeouts detallados en 08. Tramo posterior parcial de 13,767 h, no un cierre de 24 horas.
- `../phase11-observation-20261127/EVIDENCIA.json`: medias de ejecución por tipo para el modelo de cola. No es una medición nueva ni una aprobación de capacidad actual.
- `backend/src/adapters/recorders/hikvision/{recordings,transport,recording-time}.js`, `backend/src/diagnostics/{overview,recording-health,service}.js`, `backend/src/monitoring/recording-service.js`: código leído, no modificado.

No se presentan como observaciones actuales las mediciones históricas, ni se extrapola compatibilidad por parecido de nombre/modelo.
