import dotenv from 'dotenv';

dotenv.config();

const parseOrigins = (raw) => {
  if (!raw || raw.trim() === '*') return '*';
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
};

export const env = {
  port: Number(process.env.PORT) || 4000,
  nodeEnv: process.env.NODE_ENV || 'development',
  corsOrigin: parseOrigins(process.env.CORS_ORIGIN || 'http://localhost:5173'),
  databaseUrl: process.env.DATABASE_URL || '',
  pgSsl:
    process.env.PGSSL === 'true' ||
    (process.env.DATABASE_URL || '').includes('sslmode=require') ||
    (process.env.DATABASE_URL || '').includes('neon.tech') ||
    (process.env.DATABASE_URL || '').includes('render.com'),
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiImageModel: process.env.GEMINI_IMAGE_MODEL || 'gemini-3.1-flash-image',
  geminiVisionModel: process.env.GEMINI_VISION_MODEL || 'gemini-3-flash-preview',
};
