import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { initDatabase } from './db/pool.js';
import healthRouter from './routes/health.js';
import aiRouter from './routes/ai.js';
import jobsRouter from './routes/jobs.js';
import { AppError, normalizeError } from './utils/appError.js';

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
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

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

// 404 cho route không tồn tại
app.use((req, _res, next) => {
  next(
    new AppError({
      statusCode: 404,
      code: 'ROUTE_NOT_FOUND',
      category: 'user',
      title: 'Đường dẫn API không tồn tại',
      message: `Không tìm thấy endpoint ${req.method} ${req.originalUrl}.`,
      suggestion: 'Kiểm tra lại biến VITE_API_URL hoặc tải lại trang.',
    })
  );
});

// Global error handler — luôn trả cấu trúc chuẩn cho Frontend hiển thị rõ nguyên nhân & cách khắc phục
app.use((err, _req, res, _next) => {
  const appErr = normalizeError(err);
  const timestamp = new Date().toISOString();
  console.error(`[Error ${appErr.statusCode}] [${appErr.code}]`, appErr.message, appErr.details || '');
  res.status(appErr.statusCode).json({
    ok: false,
    code: appErr.code,
    category: appErr.category,
    title: appErr.title,
    error: appErr.message,
    suggestion: appErr.suggestion,
    details: appErr.details,
    status: appErr.statusCode,
    timestamp,
  });
});

process.on('unhandledRejection', (reason) => {
  console.error('[Process] Unhandled Rejection:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[Process] Uncaught Exception:', err);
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
