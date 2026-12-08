import { env } from '../config/env.js';
import { createPool } from './pool.js';

export const pool = createPool(env.DATABASE_URL);
export { withTransaction } from './pool.js';
