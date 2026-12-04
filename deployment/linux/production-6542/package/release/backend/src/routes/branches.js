import { Router } from 'express';
import { branchesCors } from '../middleware/branches-cors.js';

export function createBranchesRouter({ database, allowedOrigins }) {
  const router = Router();
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  router.use(branchesCors(allowedOrigins));
  router.get('/', async (_req, res) => {
    try {
      const { rows } = await database.query(`
        SELECT number, name, host(default_dvr_ip) AS default_dvr_ip, enabled
        FROM branches ORDER BY number
      `);
      res.json({ branches: rows.map(({ number, name, default_dvr_ip, enabled }) => ({
        number, name, default_dvr_ip, enabled
      })) });
    } catch {
      res.status(503).json({ error: 'No se pudieron consultar las sucursales. Intente nuevamente.' });
    }
  });
  return router;
}
