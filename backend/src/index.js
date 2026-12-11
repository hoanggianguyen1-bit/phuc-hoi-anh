import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { initDatabase } from './db/pool.js';
import healthRouter from './routes/health.js';
import aiRouter from './routes/ai.js';
import jobsRouter from './routes/jobs.js';

const app = express();

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

app.use(
  cors({
    origin: env.corsOrigin === '*' ? true : env.corsOrigin,
    credentials: true,
  })
);

app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'));
app.use(express.json({ limit: '30mb' }));
app.use(express.urlencoded({ extended: true, limit: '30mb' }));

app.get('/', (_req, res) => {
  res.json({
    name: 'Studio Phục Hồi & Ảnh Thẻ AI — Backend API',
    status: 'running',
    endpoints: ['/api/health', '/api/ai/analyze-prompt', '/api/ai/process', '/api/jobs', '/api/presets'],
  });
});

app.use('/api/health', healthRouter);
app.use('/api/ai', aiRouter);
app.use('/api', jobsRouter);

// Global error handler
app.use((err, _req, res, _next) => {
  const status = err.statusCode || 500;
  console.error(`[Error ${status}]`, err.message);
  res.status(status).json({
    ok: false,
    error: err.message || 'Lỗi máy chủ nội bộ.',
  });
});

async function bootstrap() {
  const dbResult = await initDatabase();
  if (dbResult.connected) {
    console.log('[PostgreSQL] Kết nối & đồng bộ schema thành công.');
  } else {
    console.warn(`[PostgreSQL] Chưa kết nối được (${dbResult.error}). Server vẫn chạy, lịch sử DB tạm tắt.`);
  }

  app.listen(env.port, () => {
    console.log(`[Server] Backend đang chạy tại http://localhost:${env.port}`);
  });
}

bootstrap();
