import crypto from 'node:crypto';
import { Router } from 'express';
import {
  analyzePromptWithGemini,
  processImageWithGemini,
  checkGeminiApiKey,
} from '../services/gemini.js';
import { buildStudioPrompt } from '../services/promptBuilder.js';
import { getDbStatus, query } from '../db/pool.js';
import { AppError } from '../utils/appError.js';
import {
  getKeyUsage,
  recordKeySuccess,
  recordKeyStatus,
  updateKeyDailyLimit,
  parseRetryAfterMs,
} from '../services/usageTracker.js';

const router = Router();

function classifyQuotaStatusFromError(err) {
  const code = err?.code || '';
  const detail = `${err?.message || ''} ${err?.details || ''}`.toLowerCase();
  if (code === 'GEMINI_KEY_INVALID') {
    return { quotaStatus: 'invalid', retryAfterMs: null };
  }
  if (code === 'GEMINI_QUOTA_EXCEEDED' || err?.statusCode === 429) {
    const isFreeZero = detail.includes('free_tier') && detail.includes('limit: 0');
    return {
      quotaStatus: isFreeZero ? 'free_tier_blocked' : 'rate_limited',
      retryAfterMs: isFreeZero ? null : parseRetryAfterMs(err?.details || err?.message),
    };
  }
  return null;
}

// Xem thống kê usage & trạng thái quota của API Key hiện tại
router.get('/usage', async (req, res, next) => {
  try {
    const apiKeyOverride = req.headers['x-gemini-api-key'];
    const usage = await getKeyUsage({ apiKeyOverride });
    res.json({ ok: true, usage });
  } catch (err) {
    next(err);
  }
});

// Cập nhật mốc cảnh báo số ảnh/ngày cho API Key hiện tại
router.patch('/usage-limit', async (req, res, next) => {
  try {
    const apiKeyOverride = req.headers['x-gemini-api-key'];
    const { dailyLimitHint } = req.body || {};
    const usage = await updateKeyDailyLimit({ apiKeyOverride, dailyLimitHint });
    res.json({ ok: true, usage });
  } catch (err) {
    next(err);
  }
});

// Kiểm tra trực tiếp API Key với Google Gemini (hợp lệ? Free Tier limit: 0 hay Paid Tier?)
router.post('/check-key', async (req, res, next) => {
  try {
    const apiKeyOverride = req.headers['x-gemini-api-key'] || req.body?.apiKey;
    const imageModelOverride = req.headers['x-gemini-image-model'] || req.body?.imageModel;

    const check = await checkGeminiApiKey({
      apiKeyOverride,
      imageModelOverride,
      probeImage: true,
    });

    const retryAfterMs = check.rawError ? parseRetryAfterMs(check.rawError) : null;
    const usage = await recordKeyStatus({
      apiKeyOverride,
      quotaStatus: check.quotaStatus,
      lastError: check.quotaStatus === 'ok' ? null : check.message,
      retryAfterMs: check.quotaStatus === 'rate_limited' ? retryAfterMs : null,
    });

    res.json({
      ok: true,
      check: {
        ...check,
        retryAfter: retryAfterMs ? new Date(Date.now() + retryAfterMs).toISOString() : null,
      },
      usage,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/analyze-prompt', async (req, res, next) => {
  const apiKeyOverride = req.headers['x-gemini-api-key'];
  const visionModelOverride = req.headers['x-gemini-vision-model'];

  try {
    const { imageDataUrl, mode = 'restore', options = {}, customPrompt = '', imgMeta = {} } = req.body || {};

    const analysis = await analyzePromptWithGemini({
      imageDataUrl,
      mode,
      options,
      customPrompt,
      imgMeta,
      apiKeyOverride,
      visionModelOverride,
    });

    let usage = null;
    if (analysis.source !== 'local-heuristic') {
      usage = await recordKeySuccess({
        apiKeyOverride,
        type: 'vision',
        usageMetadata: analysis.usageMetadata,
      });
    } else {
      usage = await getKeyUsage({ apiKeyOverride });
    }

    const { usageMetadata: _ignored, ...cleanAnalysis } = analysis;
    res.json({ ok: true, analysis: cleanAnalysis, usage });
  } catch (err) {
    const statusInfo = classifyQuotaStatusFromError(err);
    if (statusInfo) {
      await recordKeyStatus({
        apiKeyOverride,
        quotaStatus: statusInfo.quotaStatus,
        lastError: err.message,
        retryAfterMs: statusInfo.retryAfterMs,
      });
    }
    next(err);
  }
});

router.post('/process', async (req, res, next) => {
  const startedAt = Date.now();
  const jobId = crypto.randomUUID();
  const {
    imageDataUrl,
    originalImageDataUrl,
    mode = 'restore',
    options = {},
    customPrompt = '',
    overridePrompt = '',
    imgMeta = {},
    saveToHistory = true,
  } = req.body || {};

  if (!imageDataUrl) {
    return next(
      new AppError({
        statusCode: 400,
        code: 'MISSING_IMAGE',
        category: 'user',
        title: 'Chưa có ảnh đầu vào',
        message: 'Bạn chưa chọn ảnh nào để xử lý AI.',
        suggestion: 'Hãy chọn ảnh, kéo thả hoặc nhấn Ctrl+V ở mục "1. Ảnh đầu vào" rồi thử lại.',
      })
    );
  }

  const finalPrompt = buildStudioPrompt({ mode, options, customPrompt, overridePrompt });
  const apiKeyOverride = req.headers['x-gemini-api-key'];
  const imageModelOverride = req.headers['x-gemini-image-model'];

  try {
    const {
      imageDataUrl: processedImage,
      modelUsed,
      usageMetadata,
    } = await processImageWithGemini({
      imageDataUrl,
      promptText: finalPrompt,
      apiKeyOverride,
      imageModelOverride,
    });

    const processingMs = Date.now() - startedAt;
    const usage = await recordKeySuccess({
      apiKeyOverride,
      type: 'image',
      usageMetadata,
    });

    let savedJob = null;

    if (saveToHistory && getDbStatus().configured) {
      try {
        const result = await query(
          `INSERT INTO photo_jobs (
            id, mode, original_filename, original_width, original_height,
            options, custom_prompt, final_prompt,
            original_image, processed_image, model_used, status, processing_ms
          )
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'completed',$12)
          RETURNING id, mode, original_filename, original_width, original_height, options, custom_prompt, final_prompt, model_used, status, processing_ms, created_at`,
          [
            jobId,
            mode === 'idphoto' ? 'idphoto' : 'restore',
            imgMeta.name || 'untitled.png',
            Number(imgMeta.width) || 0,
            Number(imgMeta.height) || 0,
            JSON.stringify(options),
            customPrompt || '',
            finalPrompt,
            originalImageDataUrl || imageDataUrl,
            processedImage,
            modelUsed,
            processingMs,
          ]
        );
        savedJob = result.rows[0];
      } catch (dbErr) {
        console.warn('[DB] Không lưu được lịch sử vào PostgreSQL:', dbErr.message);
      }
    }

    res.json({
      ok: true,
      jobId: savedJob?.id || jobId,
      processedImage,
      finalPrompt,
      modelUsed,
      processingMs,
      savedToDb: Boolean(savedJob),
      job: savedJob,
      usage,
    });
  } catch (err) {
    const processingMs = Date.now() - startedAt;
    const statusInfo = classifyQuotaStatusFromError(err);
    if (statusInfo) {
      await recordKeyStatus({
        apiKeyOverride,
        quotaStatus: statusInfo.quotaStatus,
        lastError: err.message,
        retryAfterMs: statusInfo.retryAfterMs,
      });
    }

    if (saveToHistory && getDbStatus().configured) {
      try {
        await query(
          `INSERT INTO photo_jobs (
            id, mode, original_filename, original_width, original_height,
            options, custom_prompt, final_prompt,
            status, error_message, processing_ms
          )
          VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'failed',$9,$10)`,
          [
            jobId,
            mode === 'idphoto' ? 'idphoto' : 'restore',
            imgMeta.name || 'untitled.png',
            Number(imgMeta.width) || 0,
            Number(imgMeta.height) || 0,
            JSON.stringify(options),
            customPrompt || '',
            finalPrompt,
            err.message,
            processingMs,
          ]
        );
      } catch {
        // Ignore secondary DB log error
      }
    }
    next(err);
  }
});

export default router;
