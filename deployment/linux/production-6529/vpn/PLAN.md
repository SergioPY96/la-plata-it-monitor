# VPN aprobada y piloto DVR65

Estado actualizado 05/11/2026: el responsable confirmó la protección VPN de punta a punta y autorizó su uso. Se desplegó el permiso protegido exclusivo del DVR65 y se validaron Digest, HDD, cuatro canales con señal y grabaciones manuales. El DVR quedó configurado para ISAPI cada 15 minutos. Consultar ../INFORME.md para resultados, límites y la evidencia del primer ciclo automático cuando se complete.

El archivo AUDITORIA.json documenta el estado anterior sin credenciales, no el estado actual. La VPN externa no fue auditada dentro de sus gateways: la base de aprobación es la declaración explícita del responsable. El monitor valida integridad y la ruta observable; Infraestructura conserva la responsabilidad de su protección y ausencia de desvíos internos sin cifrar.

Configuración y uso en OPERACION.md; scripts revisados de despliegue en server.py, finish.py y route-permission.py, con sus respectivos controles previos. No ejecutarlos de nuevo sobre el mismo directorio de validación: son operaciones de aplicación única con instantáneas de reversión.