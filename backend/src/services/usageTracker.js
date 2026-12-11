import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { getDbStatus, query } from '../db/pool.js';

// Chi phí ước tính tham khảo theo USD (chỉ để theo dõi ngân sách ước lượng)
const IMAGE_COST_PER_GEN_USD = 0.039;
const INPUT_TOKEN_PRICE_PER_M = 0.15;
const OUTPUT_TOKEN_PRICE_PER_M = 0.6;

export function getEffectiveApiKey(overrideKey) {
  const custom = overrideKey && String(overrideKey).trim();
  if (custom) {
    return { key: custom, source: 'client' };
  }
  if (env.geminiApiKey) {
    return { key: env.geminiApiKey, source: 'server' };
  }
  return { key: '', source: 'none' };
}

export function getKeyIdentity(rawKey, source = 'client') {
  if (!rawKey) {
    return { fingerprint: 'unconfigured', label: 'Chưa có key', source: 'none' };
  }
  const fingerprint = crypto.createHash('sha256').update(rawKey).digest('hex');
  const trimmed = rawKey.trim();
  const masked =
    trimmed.length > 12
      ? `${trimmed.slice(0, 6)}...${trimmed.slice(-4)}`
      : `${trimmed.slice(0, 3)}***`;
  return {
    fingerprint,
    label: source === 'server' ? `${masked} (Server)` : masked,
    source,
  };
}

export function parseRetryAfterMs(errorMessage = '') {
  const text = String(errorMessage);
  // VD: "Please retry in 7m39.005s" hoặc "Please retry in 42.5s"
  const fullMatch = text.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?([\d.]+)s/i);
  if (!fullMatch) return null;
  const hours = Number(fullMatch[1] || 0);
  const mins = Number(fullMatch[2] || 0);
  const secs = Number(fullMatch[3] || 0);
  const totalMs = Math.round(((hours * 60 + mins) * 60 + secs) * 1000);
  return totalMs > 0 ? totalMs : null;
}

export function estimateCostUsd({ type = 'image', promptTokens = 0, outputTokens = 0 }) {
  const tokenCost =
    (Number(promptTokens) / 1_000_000) * INPUT_TOKEN_PRICE_PER_M +
    (Number(outputTokens) / 1_000_000) * OUTPUT_TOKEN_PRICE_PER_M;
  return type === 'image' ? IMAGE_COST_PER_GEN_USD + tokenCost : tokenCost;
}

function emptyUsage(identity) {
  return {
    keyFingerprint: identity.fingerprint,
    keyLabel: identity.label,
    source: identity.source,
    totalRequests: 0,
    imageRequests: 0,
    visionRequests: 0,
    todayRequests: 0,
    todayImageRequests: 0,
    promptTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    estimatedCostUsd: 0,
    quotaStatus: identity.source === 'none' ? 'missing' : 'unknown',
    lastError: null,
    retryAfter: null,
    dailyLimitHint: 50,
    lastUsedAt: null,
    updatedAt: null,
    persisted: false,
  };
}

function mapRow(row, identity) {
  if (!row) return emptyUsage(identity);
  const todayStr = new Date().toISOString().slice(0, 10);
  const rowDateStr =
    row.today_date instanceof Date
      ? row.today_date.toISOString().slice(0, 10)
      : String(row.today_date || '').slice(0, 10);
  const isToday = rowDateStr === todayStr;

  let quotaStatus = row.quota_status || 'unknown';
  let retryAfter = row.retry_after ? new Date(row.retry_after).toISOString() : null;

  // Nếu thời gian chờ retry đã qua thì trả về trạng thái ready_to_retry
  if (quotaStatus === 'rate_limited' && retryAfter && new Date(retryAfter).getTime() <= Date.now()) {
    quotaStatus = 'ok';
    retryAfter = null;
  }

  return {
    keyFingerprint: row.key_fingerprint,
    keyLabel: identity.label || row.key_label,
    source: identity.source,
    totalRequests: Number(row.total_requests) || 0,
    imageRequests: Number(row.image_requests) || 0,
    visionRequests: Number(row.vision_requests) || 0,
    todayRequests: isToday ? Number(row.today_requests) || 0 : 0,
    todayImageRequests: isToday ? Number(row.today_image_requests) || 0 : 0,
    promptTokens: Number(row.prompt_tokens) || 0,
    outputTokens: Number(row.output_tokens) || 0,
    totalTokens: Number(row.total_tokens) || 0,
    estimatedCostUsd: Number(row.estimated_cost_usd) || 0,
    quotaStatus,
    lastError: row.last_error || null,
    retryAfter,
    dailyLimitHint: Number(row.daily_limit_hint) || 50,
    lastUsedAt: row.last_used_at ? new Date(row.last_used_at).toISOString() : null,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : null,
    persisted: true,
  };
}

export async function getKeyUsage({ apiKeyOverride }) {
  const { key, source } = getEffectiveApiKey(apiKeyOverride);
  const identity = getKeyIdentity(key, source);
  if (!key || !getDbStatus().configured) {
    return emptyUsage(identity);
  }

  try {
    const res = await query('SELECT * FROM api_key_usage WHERE key_fingerprint = $1', [
      identity.fingerprint,
    ]);
    return mapRow(res.rows[0], identity);
  } catch (err) {
    console.warn('[Usage] Không đọc được api_key_usage:', err.message);
    return emptyUsage(identity);
  }
}

export async function recordKeySuccess({
  apiKeyOverride,
  type = 'image', // 'image' | 'vision'
  usageMetadata = null,
}) {
  const { key, source } = getEffectiveApiKey(apiKeyOverride);
  const identity = getKeyIdentity(key, source);
  if (!key || !getDbStatus().configured) {
    return emptyUsage(identity);
  }

  const promptTokens = Number(usageMetadata?.promptTokenCount) || 0;
  const outputTokens = Number(usageMetadata?.candidatesTokenCount) || 0;
  const totalTokens = Number(usageMetadata?.totalTokenCount) || promptTokens + outputTokens;
  const costDelta = estimateCostUsd({ type, promptTokens, outputTokens });
  const isImage = type === 'image' ? 1 : 0;
  const isVision = type === 'vision' ? 1 : 0;

  try {
    const res = await query(
      `INSERT INTO api_key_usage (
        key_fingerprint, key_label, total_requests, image_requests, vision_requests,
        today_date, today_requests, today_image_requests,
        prompt_tokens, output_tokens, total_tokens, estimated_cost_usd,
        quota_status, last_error, retry_after, last_used_at, updated_at
      )
      VALUES ($1, $2, 1, $3, $4, CURRENT_DATE, 1, $3, $5, $6, $7, $8, 'ok', NULL, NULL, NOW(), NOW())
      ON CONFLICT (key_fingerprint) DO UPDATE SET
        key_label = EXCLUDED.key_label,
        total_requests = api_key_usage.total_requests + 1,
        image_requests = api_key_usage.image_requests + $3,
        vision_requests = api_key_usage.vision_requests + $4,
        today_requests = CASE
          WHEN api_key_usage.today_date = CURRENT_DATE THEN api_key_usage.today_requests + 1
          ELSE 1
        END,
        today_image_requests = CASE
          WHEN api_key_usage.today_date = CURRENT_DATE THEN api_key_usage.today_image_requests + $3
          ELSE $3
        END,
        today_date = CURRENT_DATE,
        prompt_tokens = api_key_usage.prompt_tokens + $5,
        output_tokens = api_key_usage.output_tokens + $6,
        total_tokens = api_key_usage.total_tokens + $7,
        estimated_cost_usd = api_key_usage.estimated_cost_usd + $8,
        quota_status = 'ok',
        last_error = NULL,
        retry_after = NULL,
        last_used_at = NOW(),
        updated_at = NOW()
      RETURNING *`,
      [
        identity.fingerprint,
        identity.label,
        isImage,
        isVision,
        promptTokens,
        outputTokens,
        totalTokens,
        costDelta,
      ]
    );
    return mapRow(res.rows[0], identity);
  } catch (err) {
    console.warn('[Usage] Không ghi được usage thành công:', err.message);
    return emptyUsage(identity);
  }
}

export async function recordKeyStatus({
  apiKeyOverride,
  quotaStatus,
  lastError = null,
  retryAfterMs = null,
}) {
  const { key, source } = getEffectiveApiKey(apiKeyOverride);
  const identity = getKeyIdentity(key, source);
  if (!key || !getDbStatus().configured) {
    return {
      ...emptyUsage(identity),
      quotaStatus,
      lastError,
      retryAfter: retryAfterMs ? new Date(Date.now() + retryAfterMs).toISOString() : null,
    };
  }

  const retryAfterDate = retryAfterMs ? new Date(Date.now() + retryAfterMs) : null;

  try {
    const res = await query(
      `INSERT INTO api_key_usage (
        key_fingerprint, key_label, quota_status, last_error, retry_after, updated_at
      )
      VALUES ($1, $2, $3, $4, $5, NOW())
      ON CONFLICT (key_fingerprint) DO UPDATE SET
        key_label = EXCLUDED.key_label,
        quota_status = EXCLUDED.quota_status,
        last_error = EXCLUDED.last_error,
        retry_after = EXCLUDED.retry_after,
        updated_at = NOW()
      RETURNING *`,
      [identity.fingerprint, identity.label, quotaStatus, lastError, retryAfterDate]
    );
    return mapRow(res.rows[0], identity);
  } catch (err) {
    console.warn('[Usage] Không cập nhật được trạng thái key:', err.message);
    return {
      ...emptyUsage(identity),
      quotaStatus,
      lastError,
      retryAfter: retryAfterDate ? retryAfterDate.toISOString() : null,
    };
  }
}

export async function updateKeyDailyLimit({ apiKeyOverride, dailyLimitHint }) {
  const { key, source } = getEffectiveApiKey(apiKeyOverride);
  const identity = getKeyIdentity(key, source);
  const safeLimit = Math.max(1, Math.min(100000, Math.round(Number(dailyLimitHint) || 50)));

  if (!key || !getDbStatus().configured) {
    return { ...emptyUsage(identity), dailyLimitHint: safeLimit };
  }

  const res = await query(
    `INSERT INTO api_key_usage (key_fingerprint, key_label, daily_limit_hint, updated_at)
     VALUES ($1, $2, $3, NOW())
     ON CONFLICT (key_fingerprint) DO UPDATE SET
       key_label = EXCLUDED.key_label,
       daily_limit_hint = EXCLUDED.daily_limit_hint,
       updated_at = NOW()
     RETURNING *`,
    [identity.fingerprint, identity.label, safeLimit]
  );
  return mapRow(res.rows[0], identity);
}
