import { Router } from 'express';
import { checkDbHealth } from '../db/pool.js';
import { env } from '../config/env.js';

const router = Router();

router.get('/', async (_req, res) => {
  const db = await checkDbHealth();
  res.json({
    ok: true,
    service: 'phuc-hoi-anh-backend',
    timestamp: new Date().toISOString(),
    database: db,
    ai: {
      configured: Boolean(env.geminiApiKey),
      imageModel: env.geminiImageModel,
      visionModel: env.geminiVisionModel,
    },
  });
});

export default router;
