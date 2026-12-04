# Uso del Dev habitual con autenticación persistente

Desde `C:\Proyectos\la-plata-it-monitor`:

```powershell
npm run desktop:dev
```

Abre la aplicación habitual y sus módulos, con identidad `com.laplata.itmonitor.authdev`. Muestra **DESARROLLO · AUTENTICACIÓN AISLADA · DATOS SIMULADOS** permanentemente. El backend es HTTPS loopback, la base es privada y los DVR son simuladores. No conecta al Ubuntu operativo ni ejecuta workers automáticos.

## Credenciales públicas del simulador

- Usuario: `soporte.lab`
- Contraseña inicial ficticia: `Solo laboratorio local 2026!`
- Código inicial ficticio de recuperación, de un uso: `lprecovery_LLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLLL`

No son credenciales de producción y **no deben utilizarse allí**. Si cambiás la contraseña, se conserva la nueva en el laboratorio; la clave inicial deja de funcionar. El código consumido no se reutiliza. No ingresar contraseñas de DVR, claves administrativas ni códigos reales.

El Panel, Sucursales, Directorio, Inventario, diagnósticos guardados, Alertas e historial se consultan como lector sin login administrativo. Para editar, registrar o ejecutar un diagnóstico manual simulado, iniciar sesión arriba. La autorización la comprueba el servidor; habilitar botones o modificar el DOM no otorga permisos.

Al cerrar la ventana normalmente, terminan el backend y PostgreSQL locales. Los datos y la concesión DPAPI ficticia se conservan fuera del repositorio; al volver a ejecutar el comando se recupera la sesión. Cerrar sesión revoca la concesión; recuperar contraseña invalida las sesiones nuevas anteriores y exige ingresar otra vez. Una indisponibilidad no concede permisos de escritura.

Los destinos preaprobados del ejemplo son `192.0.2.1`, `.3` y `.8`, HTTPS/443. Para detectar otro DVR ficticio, usar una dirección TEST-NET `192.0.2.1–254`, autorizarla desde Administración confirmando la contraseña y detectar con usuario/clave ficticios. El aplicador de políticas usa red en memoria: no ejecuta nftables, rutas, TLS contra DVR ni conexiones remotas. El diagnóstico manual responde con XML simulado y se conserva en esta base local.

La activación global del monitoreo automático está bloqueada en el laboratorio. Las configuraciones individuales son datos de ensayo; no despachan trabajos a dispositivos.

## Mantener el lector Dev anterior

Cerrar primero el Dev de autenticación y ejecutar:

```powershell
npm --prefix desktop run dev:reader
```

Conserva `com.laplata.itmonitor.dev`, su almacenamiento independiente y los controles existentes de solo lectura. No se renuevan ni trasladan sus credenciales al modo nuevo. Los dos modos reservan el mismo origen CORS `http://127.0.0.1:1430` y no se abren simultáneamente. El cliente instalado sigue siendo independiente.

## Crear otro escenario de laboratorio

Con el Dev cerrado:

```powershell
npm --prefix desktop run dev -- --fresh
```

Crea otra base y perfil ficticios y conserva los anteriores; no elimina datos ni DPAPI. Para la operación habitual no usar `--fresh`: ejecutar `npm run desktop:dev` para recuperar el escenario y sesión actuales.

Las rutas del escenario están en `%LOCALAPPDATA%\LaPlataMonitorLabs\auth-dev\fixture.json`. Ese puntero contiene rutas, puertos e identificadores públicos, no contraseñas. Las claves del fixture se protegen con DPAPI CurrentUser y ACL de usuario/SYSTEM en una carpeta temporal privada; la concesión renovable usa la bóveda de laboratorio independiente. No copiar esos archivos entre equipos.

## Requisitos y límites

Esta estación utiliza Node, Rust/Cargo, PostgreSQL 18 y OpenSSL locales, más el adaptador DPAPI de laboratorio de las etapas anteriores. No es un instalador para otras PCs ni una actualización de producción. El primer arranque compila Tauri y prepara la base; puede tardar más que los siguientes.

Si el puerto 1430 está ocupado, cerrar la otra ejecución Dev; no se cambia de origen automáticamente. No se admiten argumentos para cambiar host, configuración, features o release. El modo nativo de autenticación solo funciona en debug, con su identidad y origen exactos. La conexión se restringe además a su servidor HTTPS loopback; escribir la IP del Ubuntu en el frontend no habilita acceso a él.

Para recargar cambios visuales usar recarga de la ventana; los cambios Rust los observa Tauri. Reiniciar el comando cuando cambie el backend del fixture. Las pruebas físicas y el ensayo del perfil protegido Linux quedan para la etapa final.
