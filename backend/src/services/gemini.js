import { env } from '../config/env.js';
import { buildStudioPrompt } from './promptBuilder.js';
import { AppError, classifyGeminiHttpError } from '../utils/appError.js';

const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif', 'image/bmp']);

export function parseDataUrl(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
    throw new AppError({
      statusCode: 400,
      code: 'INVALID_IMAGE_FORMAT',
      category: 'user',
      title: 'Định dạng ảnh không hợp lệ',
      message: 'Dữ liệu ảnh gửi lên không đúng chuẩn Data URL (base64).',
      suggestion: 'Vui lòng chọn lại file ảnh JPG, PNG hoặc WEBP từ máy của bạn.',
    });
  }

  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new AppError({
      statusCode: 400,
      code: 'CORRUPTED_IMAGE_DATA',
      category: 'user',
      title: 'Dữ liệu ảnh bị hỏng',
      message: 'Không thể giải mã nội dung ảnh base64.',
      suggestion: 'Hãy tải lại ảnh gốc hoặc chụp màn hình rồi dán Ctrl+V.',
    });
  }

  const mimeType = match[1].toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    throw new AppError({
      statusCode: 400,
      code: 'UNSUPPORTED_IMAGE_TYPE',
      category: 'user',
      title: 'Định dạng file chưa hỗ trợ',
      message: `Hệ thống chưa hỗ trợ định dạng "${mimeType}".`,
      suggestion: 'Vui lòng chuyển ảnh sang định dạng JPG, PNG hoặc WEBP trước khi tải lên.',
    });
  }

  return { mimeType: mimeType === 'image/jpg' ? 'image/jpeg' : mimeType, base64Data: match[2] };
}

function resolveApiKey(overrideKey) {
  const key = (overrideKey && String(overrideKey).trim()) || env.geminiApiKey;
  return key || '';
}

async function fetchGeminiJson(endpoint, payload, timeoutMs, model) {
  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
      throw new AppError({
        statusCode: 504,
        code: 'GEMINI_TIMEOUT',
        category: 'system',
        title: 'AI xử lý quá thời gian cho phép',
        message: `Mô hình ${model} không phản hồi sau ${Math.round(timeoutMs / 1000)} giây.`,
        suggestion: 'Nhấn "Thử lại" — đôi khi máy chủ Google AI đang quá tải tạm thời.',
        details: err.message,
      });
    }
    throw new AppError({
      statusCode: 502,
      code: 'GEMINI_NETWORK_ERROR',
      category: 'system',
      title: 'Không kết nối được tới máy chủ Google AI',
      message: 'Backend không thể gửi yêu cầu tới generativelanguage.googleapis.com.',
      suggestion: 'Thử lại sau vài giây.',
      details: err.message,
    });
  }

  let data = {};
  try {
    data = await response.json();
  } catch {
    throw new AppError({
      statusCode: 502,
      code: 'GEMINI_BAD_RESPONSE',
      category: 'system',
      title: 'Phản hồi từ AI không hợp lệ',
      message: `Máy chủ Gemini trả về dữ liệu không đúng định dạng JSON (HTTP ${response.status}).`,
      suggestion: 'Vui lòng thử lại sau vài giây.',
    });
  }

  if (!response.ok) {
    throw classifyGeminiHttpError(response.status, data.error?.message || '', model);
  }

  return data;
}

export async function analyzePromptWithGemini({
  imageDataUrl,
  mode,
  options,
  customPrompt,
  imgMeta,
  apiKeyOverride,
  visionModelOverride,
}) {
  const fallbackPrompt = buildStudioPrompt({ mode, options, customPrompt });
  const apiKey = resolveApiKey(apiKeyOverride);
  const model = (visionModelOverride && visionModelOverride.trim()) || env.geminiVisionModel;

  if (!apiKey) {
    const dimText =
      imgMeta?.width && imgMeta?.height
        ? `Ảnh đầu vào ${imgMeta.width}×${imgMeta.height}px`
        : 'Chưa có ảnh đầu vào';
    return {
      source: 'local-heuristic',
      modelUsed: 'rule-based',
      score: imgMeta?.width ? 92 : 88,
      summary: `${dimText} — Đã dựng sẵn lệnh chuẩn Studio (chưa gắn GEMINI_API_KEY nên dùng bộ phân tích cục bộ; thêm API Key để Gemini Vision soi trực tiếp chi tiết ảnh).`,
      recommendations: [
        mode === 'idphoto'
          ? `Canh khuôn mặt vào giữa khung lưới ICAO tỷ lệ ${options?.idSize || '3x4'} cm trước khi xử lý.`
          : 'Bật cả "Xóa xước" và "Làm nét khuôn mặt" nếu ảnh gốc bị mờ hoặc rách.',
      ],
      promptEn: fallbackPrompt,
    };
  }

  const parts = [
    {
      text: `You are a professional photo restoration and ICAO ID photography studio director.
Analyze the user's configuration and optional input photo, then return ONLY valid JSON with this exact schema:
{
  "score": <integer 60..100>,
  "summary": "<short Vietnamese diagnostic summary describing lighting, damage/sharpness, framing, and what will be enhanced>",
  "recommendations": ["<short Vietnamese tip 1>", "<short Vietnamese tip 2>"],
  "promptEn": "<concise, high-precision English image editing prompt tailored to the photo and settings>"
}

Mode: ${mode}
Settings JSON: ${JSON.stringify(options || {})}
User Vietnamese note: ${customPrompt || '(none)'}
Base draft prompt: ${fallbackPrompt}
Keep exact facial identity strictly preserved. Do not wrap JSON in markdown fences.`,
    },
  ];

  if (imageDataUrl && imageDataUrl.startsWith('data:image/')) {
    const { mimeType, base64Data } = parseDataUrl(imageDataUrl);
    parts.push({ inlineData: { mimeType, data: base64Data } });
  }

  const endpoint = `${GEMINI_BASE_URL}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const data = await fetchGeminiJson(
    endpoint,
    {
      contents: [{ parts }],
      generationConfig: {
        temperature: 0.3,
        responseMimeType: 'application/json',
      },
    },
    35000,
    model
  );

  const rawText = data.candidates?.[0]?.content?.parts
    ?.map((p) => p.text || '')
    .join('')
    .trim();

  if (!rawText) {
    return {
      source: 'gemini-fallback',
      modelUsed: model,
      score: 94,
      summary: 'Đã tối ưu prompt chuẩn Studio dựa trên cấu hình hiện tại.',
      recommendations: [],
      promptEn: fallbackPrompt,
      usageMetadata: data.usageMetadata || null,
    };
  }

  try {
    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned);
    return {
      source: 'gemini-vision',
      modelUsed: model,
      score: Math.max(60, Math.min(100, Number(parsed.score) || 95)),
      summary: parsed.summary || 'Đã phân tích ảnh và tối ưu lệnh xử lý chuẩn Studio.',
      recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations.slice(0, 3) : [],
      promptEn: (parsed.promptEn && String(parsed.promptEn).trim()) || fallbackPrompt,
      usageMetadata: data.usageMetadata || null,
    };
  } catch {
    return {
      source: 'gemini-text',
      modelUsed: model,
      score: 94,
      summary: 'Đã tối ưu lệnh AI từ Gemini Vision.',
      recommendations: [],
      promptEn: rawText || fallbackPrompt,
      usageMetadata: data.usageMetadata || null,
    };
  }
}

export async function processImageWithGemini({
  imageDataUrl,
  promptText,
  apiKeyOverride,
  imageModelOverride,
}) {
  const apiKey = resolveApiKey(apiKeyOverride);
  if (!apiKey) {
    throw new AppError({
      statusCode: 400,
      code: 'GEMINI_KEY_MISSING',
      category: 'user',
      title: 'Chưa cấu hình Gemini API Key',
      message: 'Chưa tìm thấy GEMINI_API_KEY trên máy chủ hoặc trong phiên làm việc của bạn.',
      suggestion: 'Mở nút ⚙️ Cấu hình ở góc trên để nhập API Key, hoặc thêm GEMINI_API_KEY vào Render.',
    });
  }

  const model = (imageModelOverride && imageModelOverride.trim()) || env.geminiImageModel;
  const { mimeType, base64Data } = parseDataUrl(imageDataUrl);
  const endpoint = `${GEMINI_BASE_URL}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const data = await fetchGeminiJson(
    endpoint,
    {
      contents: [
        {
          parts: [
            { text: promptText },
            { inlineData: { mimeType, data: base64Data } },
          ],
        },
      ],
      generationConfig: {
        responseModalities: ['TEXT', 'IMAGE'],
      },
    },
    95000,
    model
  );

  const candidate = data.candidates?.[0];
  const blockReason = data.promptFeedback?.blockReason || candidate?.finishReason;

  if (
    blockReason &&
    ['SAFETY', 'IMAGE_SAFETY', 'PROHIBITED_CONTENT', 'RECITATION', 'BLOCKLIST'].includes(
      String(blockReason).toUpperCase()
    )
  ) {
    throw new AppError({
      statusCode: 422,
      code: 'GEMINI_SAFETY_BLOCKED',
      category: 'user',
      title: 'Yêu cầu bị bộ lọc an toàn của AI từ chối',
      message: `Ảnh hoặc nội dung ghi chú chạm bộ lọc an toàn của Google Gemini (${blockReason}).`,
      suggestion: 'Thử viết lại ghi chú trung tính hơn, hoặc dùng ảnh chân dung rõ mặt và không chứa nội dung nhạy cảm.',
      details: `finishReason=${blockReason}`,
    });
  }

  const parts = candidate?.content?.parts || [];
  const imgPart = parts.find((p) => p.inlineData?.data);
  if (!imgPart) {
    const textReply = parts.map((p) => p.text).filter(Boolean).join(' ').trim();
    throw new AppError({
      statusCode: 502,
      code: 'GEMINI_NO_IMAGE',
      category: 'system',
      title: 'AI không trả về dữ liệu ảnh',
      message: textReply
        ? `Mô hình chỉ phản hồi văn bản thay vì xuất ảnh: "${textReply.slice(0, 220)}"`
        : 'Mô hình AI hoàn tất nhưng không kèm theo ảnh kết quả.',
      suggestion: 'Nhấn "Thử lại" hoặc rút gọn phần ghi chú rồi chạy lại.',
      details: `finishReason=${candidate?.finishReason || 'UNKNOWN'}`,
    });
  }

  const outMime = imgPart.inlineData.mimeType || 'image/png';
  return {
    imageDataUrl: `data:${outMime};base64,${imgPart.inlineData.data}`,
    modelUsed: model,
    usageMetadata: data.usageMetadata || null,
  };
}

export async function checkGeminiApiKey({ apiKeyOverride, imageModelOverride, probeImage = true }) {
  const apiKey = resolveApiKey(apiKeyOverride);
  const imageModel = (imageModelOverride && imageModelOverride.trim()) || env.geminiImageModel;

  if (!apiKey) {
    return {
      valid: false,
      quotaStatus: 'missing',
      imageSupported: false,
      imageModel,
      message: 'Chưa có Gemini API Key nào được cấu hình.',
      retryAfterMs: null,
    };
  }

  // Bước 1: Kiểm tra key hợp lệ qua danh sách model (không tốn token)
  let modelsRes;
  try {
    modelsRes = await fetch(
      `${GEMINI_BASE_URL}?key=${encodeURIComponent(apiKey)}`,
      { signal: AbortSignal.timeout(15000) }
    );
  } catch (err) {
    throw new AppError({
      statusCode: 502,
      code: 'GEMINI_NETWORK_ERROR',
      category: 'system',
      title: 'Không kết nối được tới Google AI Studio',
      message: 'Không thể kiểm tra API Key do lỗi kết nối mạng từ máy chủ.',
      suggestion: 'Thử lại sau vài giây.',
      details: err.message,
    });
  }

  const modelsData = await modelsRes.json().catch(() => ({}));
  if (!modelsRes.ok) {
    return {
      valid: false,
      quotaStatus: 'invalid',
      imageSupported: false,
      imageModel,
      message: modelsData.error?.message || `API Key bị từ chối (HTTP ${modelsRes.status}).`,
      retryAfterMs: null,
    };
  }

  const availableModels = (modelsData.models || []).map((m) =>
    String(m.name || '').replace(/^models\//, '')
  );
  const hasImageModel = availableModels.includes(imageModel);

  if (!probeImage) {
    return {
      valid: true,
      quotaStatus: 'ok',
      imageSupported: hasImageModel,
      imageModel,
      message: 'API Key hợp lệ.',
      retryAfterMs: null,
    };
  }

  // Bước 2: Kiểm tra nhanh xem key có quota cho model tạo ảnh (Free Tier limit: 0 hay Paid Tier)
  try {
    const probeEndpoint = `${GEMINI_BASE_URL}/${encodeURIComponent(imageModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const probeRes = await fetch(probeEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: 'Reply with OK' }] }],
        generationConfig: { maxOutputTokens: 4 },
      }),
      signal: AbortSignal.timeout(15000),
    });
    const probeData = await probeRes.json().catch(() => ({}));

    if (probeRes.ok) {
      return {
        valid: true,
        quotaStatus: 'ok',
        imageSupported: true,
        imageModel,
        message: `Key hoạt động tốt — đã mở quota cho model ảnh ${imageModel}.`,
        retryAfterMs: null,
      };
    }

    const errMsg = probeData.error?.message || `HTTP ${probeRes.status}`;
    const lower = errMsg.toLowerCase();

    if (probeRes.status === 429) {
      const isFreeZero = lower.includes('free_tier') && lower.includes('limit: 0');
      return {
        valid: true,
        quotaStatus: isFreeZero ? 'free_tier_blocked' : 'rate_limited',
        imageSupported: false,
        imageModel,
        message: isFreeZero
          ? `Key hợp lệ nhưng đang ở Free Tier (limit: 0 cho ${imageModel}). Cần bật Billing hoặc đổi sang key trả phí.`
          : `Key hợp lệ nhưng đang bị chạm giới hạn tốc độ / quota (HTTP 429).`,
        rawError: errMsg,
      };
    }

    return {
      valid: true,
      quotaStatus: 'unknown',
      imageSupported: hasImageModel,
      imageModel,
      message: errMsg,
      rawError: errMsg,
    };
  } catch (err) {
    return {
      valid: true,
      quotaStatus: 'unknown',
      imageSupported: hasImageModel,
      imageModel,
      message: `Key hợp lệ nhưng kiểm tra quota bị timeout: ${err.message}`,
    };
  }
}
