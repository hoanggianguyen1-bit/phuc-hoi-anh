import crypto from 'node:crypto';
import { Router } from 'express';
import { analyzePromptWithGemini, processImageWithGemini } from '../services/gemini.js';
import { buildStudioPrompt } from '../services/promptBuilder.js';
import { getDbStatus, query } from '../db/pool.js';
import { AppError } from '../utils/appError.js';

const router = Router();

router.post('/analyze-prompt', async (req, res, next) => {
  try {
    const { imageDataUrl, mode = 'restore', options = {}, customPrompt = '', imgMeta = {} } = req.body || {};
    const apiKeyOverride = req.headers['x-gemini-api-key'];
    const visionModelOverride = req.headers['x-gemini-vision-model'];

    const analysis = await analyzePromptWithGemini({
      imageDataUrl,
      mode,
      options,
      customPrompt,
      imgMeta,
      apiKeyOverride,
      visionModelOverride,
    });

    res.json({ ok: true, analysis });
  } catch (err) {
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
    const { imageDataUrl: processedImage, modelUsed } = await processImageWithGemini({
      imageDataUrl,
      promptText: finalPrompt,
      apiKeyOverride,
      imageModelOverride,
    });

    const processingMs = Date.now() - startedAt;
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
    });
  } catch (err) {
    const processingMs = Date.now() - startedAt;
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
