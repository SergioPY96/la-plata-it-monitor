import {createAdminAuthorizations} from './inventory/authorizations.js';
import {createAdminAuthorizationsRouter} from './routes/admin-authorizations.js';
import {createInventoryAdmin} from './inventory/admin.js';
import {createNotificationsRouter} from './routes/notifications.js';
import { createDashboardRouter } from './routes/dashboard.js';
import { createIncidentsRouter } from './routes/incidents.js';
import { createMonitoringService } from './monitoring/service.js';
import { createMonitoringRouter } from './routes/monitoring.js';
import { createDiscoveryRouter } from './routes/discovery.js';
import { createDiagnosticsRouter } from './routes/diagnostics.js';
import express from 'express';
import { healthRouter } from './routes/health.js';
import { createInventoryRouter } from './routes/inventory.js';
import { createBranchesRouter } from './routes/branches.js';
import { createDatabase } from './db/database.js';
import { getAllowedOrigins } from './config/cors.js';
import { branchesCors } from './middleware/branches-cors.js';

export function createApp({ database = createDatabase(), allowedOrigins = getAllowedOrigins(), inventoryService, inventoryAdmin, diagnosticService, discoveryService, monitoringService, incidentService, dashboardService, notificationService } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.locals.database = database;
  inventoryAdmin ||=createInventoryAdmin();
  const adminAuthorizations=createAdminAuthorizations(database,{issuerHash:inventoryAdmin.issuerHash});
  inventoryAdmin.setSessionVerifier?.(value=>adminAuthorizations.verifySession(value));
  app.use('/api',createAdminAuthorizationsRouter({service:adminAuthorizations,admin:inventoryAdmin,allowedOrigins}));
  app.locals.monitoring = monitoringService || createMonitoringService(database,{diagnosticService});
  app.use('/api',createMonitoringRouter({monitoringService:app.locals.monitoring,allowedOrigins,inventoryAdmin}));
  app.use('/api',createNotificationsRouter({database,allowedOrigins,inventoryAdmin,notificationService}));
  app.use('/api',createIncidentsRouter({database,allowedOrigins,inventoryAdmin,incidentService}));
  app.use('/api',createDashboardRouter({database,allowedOrigins,inventoryAdmin,dashboardService,runtime:()=>app.locals.monitoring.getRuntime()}));
  app.use('/api/health', branchesCors(allowedOrigins), healthRouter);
  app.use('/api/branches', createBranchesRouter({ database, allowedOrigins }));
  app.use('/api',createDiscoveryRouter({database,allowedOrigins,inventoryAdmin,discoveryService}));
  app.use('/api',createDiagnosticsRouter({database,allowedOrigins,inventoryAdmin,diagnosticService}));
  app.use('/api', createInventoryRouter({database,allowedOrigins,inventoryService,inventoryAdmin}));
  app.use((_req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));
  return app;
}
