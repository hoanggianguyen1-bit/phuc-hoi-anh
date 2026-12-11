import crypto from 'node:crypto';
import { Router } from 'express';
import { getDbStatus, query } from '../db/pool.js';

const router = Router();

// Lấy danh sách lịch sử xử lý ảnh (không trả ảnh base64 nặng ở list, chỉ trả processed_image cho thumbnail nếu yêu cầu)
router.get('/jobs', async (req, res, next) => {
  try {
    if (!getDbStatus().configured) {
      return res.json({ ok: true, jobs: [], dbConnected: false });
    }

    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const mode = req.query.mode;

    const params = [];
    let where = '';
    if (mode === 'restore' || mode === 'idphoto') {
      params.push(mode);
      where = `WHERE mode = $${params.length}`;
    }
    params.push(limit);

    const result = await query(
      `SELECT id, mode, original_filename, original_width, original_height,
              options, custom_prompt, final_prompt, model_used, status,
              error_message, processing_ms, created_at,
              (processed_image IS NOT NULL) AS has_result
       FROM photo_jobs
       ${where}
       ORDER BY created_at DESC
       LIMIT $${params.length}`,
      params
    );

    res.json({ ok: true, jobs: result.rows, dbConnected: true });
  } catch (err) {
    if (err.code === 'ECONNREFUSED' || err.message?.includes('connect')) {
      return res.json({ ok: true, jobs: [], dbConnected: false, warning: err.message });
    }
    next(err);
  }
});

// Lấy chi tiết 1 job kèm ảnh gốc & ảnh đã xử lý
router.get('/jobs/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await query(
      `SELECT id, mode, original_filename, original_width, original_height,
              options, custom_prompt, final_prompt, original_image, processed_image,
              model_used, status, error_message, processing_ms, created_at
       FROM photo_jobs
       WHERE id = $1`,
      [id]
    );
    if (!result.rows.length) {
      return res.status(404).json({ ok: false, error: 'Không tìm thấy lịch sử ảnh này.' });
    }
    res.json({ ok: true, job: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

// Xóa 1 job khỏi lịch sử
router.delete('/jobs/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const result = await query('DELETE FROM photo_jobs WHERE id = $1 RETURNING id', [id]);
    if (!result.rows.length) {
      return res.status(404).json({ ok: false, error: 'Không tìm thấy lịch sử ảnh để xóa.' });
    }
    res.json({ ok: true, deletedId: id });
  } catch (err) {
    next(err);
  }
});

// Quản lý Prompt Presets
router.get('/presets', async (req, res, next) => {
  try {
    if (!getDbStatus().configured) {
      return res.json({ ok: true, presets: [], dbConnected: false });
    }
    const mode = req.query.mode;
    const result =
      mode === 'restore' || mode === 'idphoto'
        ? await query('SELECT * FROM prompt_presets WHERE mode = $1 ORDER BY created_at DESC', [mode])
        : await query('SELECT * FROM prompt_presets ORDER BY created_at DESC');
    res.json({ ok: true, presets: result.rows, dbConnected: true });
  } catch (err) {
    if (err.code === 'ECONNREFUSED' || err.message?.includes('connect')) {
      return res.json({ ok: true, presets: [], dbConnected: false });
    }
    next(err);
  }
});

router.post('/presets', async (req, res, next) => {
  try {
    const { name, mode = 'restore', options = {}, customPrompt = '' } = req.body || {};
    if (!name || !String(name).trim()) {
      return res.status(400).json({ ok: false, error: 'Tên preset không được để trống.' });
    }
    const id = crypto.randomUUID();
    const result = await query(
      `INSERT INTO prompt_presets (id, name, mode, options, custom_prompt)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [id, String(name).trim().slice(0, 120), mode === 'idphoto' ? 'idphoto' : 'restore', JSON.stringify(options), customPrompt]
    );
    res.status(201).json({ ok: true, preset: result.rows[0] });
  } catch (err) {
    next(err);
  }
});

router.delete('/presets/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    await query('DELETE FROM prompt_presets WHERE id = $1', [id]);
    res.json({ ok: true, deletedId: id });
  } catch (err) {
    next(err);
  }
});

export default router;
