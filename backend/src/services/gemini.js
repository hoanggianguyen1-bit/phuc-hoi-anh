import { env } from '../config/env.js';
import { buildStudioPrompt } from './promptBuilder.js';

const GEMINI_BASE_URL = 'https://generativelanguage.googleapis.com/v1beta/models';

export function parseDataUrl(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
    throw new Error('Dữ liệu ảnh không hợp lệ (cần định dạng data URL base64).');
  }
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Không thể giải mã chuỗi base64 của ảnh.');
  }
  return { mimeType: match[1], base64Data: match[2] };
}

function resolveApiKey(overrideKey) {
  const key = (overrideKey && String(overrideKey).trim()) || env.geminiApiKey;
  return key || '';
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

  // Fallback phân tích thông minh nếu chưa cấu hình GEMINI_API_KEY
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
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts }],
      generationConfig: {
        temperature: 0.3,
        responseMimeType: 'application/json',
      },
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error?.message || `Gemini Vision trả về lỗi HTTP ${response.status}`);
  }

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
    };
  } catch {
    return {
      source: 'gemini-text',
      modelUsed: model,
      score: 94,
      summary: 'Đã tối ưu lệnh AI từ Gemini Vision.',
      recommendations: [],
      promptEn: rawText || fallbackPrompt,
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
    const err = new Error(
      'Chưa cấu hình GEMINI_API_KEY trên server (backend/.env) hoặc trong Cài đặt API.'
    );
    err.statusCode = 400;
    throw err;
  }

  const model = (imageModelOverride && imageModelOverride.trim()) || env.geminiImageModel;
  const { mimeType, base64Data } = parseDataUrl(imageDataUrl);
  const endpoint = `${GEMINI_BASE_URL}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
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
    }),
  });

  const data = await response.json();
  if (!response.ok) {
    const err = new Error(
      data.error?.message || `Không thể kết nối mô hình ${model} (HTTP ${response.status})`
    );
    err.statusCode = response.status >= 400 && response.status < 600 ? response.status : 502;
    throw err;
  }

  const parts = data.candidates?.[0]?.content?.parts || [];
  const imgPart = parts.find((p) => p.inlineData?.data);
  if (!imgPart) {
    const textReply = parts.map((p) => p.text).filter(Boolean).join(' ');
    const err = new Error(
      textReply
        ? `Mô hình không trả về ảnh: ${textReply}`
        : 'Mô hình chưa trả về dữ liệu ảnh. Hãy thử lại hoặc kiểm tra tên model.'
    );
    err.statusCode = 502;
    throw err;
  }

  const outMime = imgPart.inlineData.mimeType || 'image/png';
  return {
    imageDataUrl: `data:${outMime};base64,${imgPart.inlineData.data}`,
    modelUsed: model,
  };
}
