import { Router } from 'express';
import { HOSTELS } from '../config/hostels.js';

export function configRouter({ paymentMethod }) {
  const router = Router();
  router.get('/hostels', (_req, res) => res.json({ hostels: HOSTELS, paymentMethod }));
  return router;
}
