// Ejecutar solo en una terminal privada del administrador. No modifica archivos.
import { randomBytes, createHash } from 'node:crypto';
const token=randomBytes(32).toString('base64url');
console.log('Clave administrativa (conservar fuera del proyecto): '+token);
console.log('INVENTORY_ADMIN_TOKEN_SHA256='+createHash('sha256').update(token).digest('hex'));
console.log('Configurar solo el hash en el entorno del proceso servidor; nunca la clave en .env o el ejecutable.');
