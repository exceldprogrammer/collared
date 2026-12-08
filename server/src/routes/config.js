import { Router } from 'express';
import { HOSTELS } from '../config/hostels.js';

export function configRouter() {
  const router = Router();
  router.get('/hostels', (_req, res) => res.json({ hostels: HOSTELS }));
  return router;
}
