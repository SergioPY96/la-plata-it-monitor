import { runHikvisionDiagnostic } from './recorders/hikvision/index.js';
// Registro pasivo: importar no inicia conexiones ni tareas.
export const deviceAdapters = new Map([['hikvision_isapi',{runCheck:runHikvisionDiagnostic}]]);
