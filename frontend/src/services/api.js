import { AppClientError, createSystemError } from '../utils/errorHelper.js';

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

function buildHeaders(customConfig = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (customConfig.apiKey?.trim()) {
    headers['x-gemini-api-key'] = customConfig.apiKey.trim();
  }
  if (customConfig.imageModel?.trim()) {
    headers['x-gemini-image-model'] = customConfig.imageModel.trim();
  }
  if (customConfig.visionModel?.trim()) {
    headers['x-gemini-vision-model'] = customConfig.visionModel.trim();
  }
  return headers;
}

function mapNonJsonHttpError(status, rawText = '') {
  if (status === 413) {
    return new AppClientError({
      category: 'user',
      code: 'PAYLOAD_TOO_LARGE',
      status: 413,
      title: 'Dung lượng ảnh quá lớn (HTTP 413)',
      message: 'Gói dữ liệu ảnh gửi lên vượt giới hạn của máy chủ hoặc proxy.',
      suggestion: 'Hãy nhấn Ctrl+F5 để cập nhật bản nén ảnh mới nhất, hoặc chọn file ảnh nhẹ hơn.',
      details: rawText.slice(0, 200),
      retryable: false,
    });
  }

  if (status === 502 || status === 503 || status === 504) {
    return createSystemError({
      code: `GATEWAY_${status}`,
      status,
      title: `Máy chủ đang khởi động lại hoặc quá tải (HTTP ${status})`,
      message: 'Backend trên Render có thể đang đánh thức từ chế độ nghỉ hoặc tạm thời gián đoạn.',
      suggestion: 'Đợi khoảng 15–30 giây rồi nhấn "Thử lại".',
      details: rawText.slice(0, 200),
    });
  }

  if (status === 429) {
    return createSystemError({
      code: 'RATE_LIMITED',
      status: 429,
      title: 'Gửi yêu cầu quá nhanh (HTTP 429)',
      message: 'Hệ thống đang tạm giới hạn tần suất yêu cầu.',
      suggestion: 'Đợi khoảng 30 giây rồi thử lại.',
      details: rawText.slice(0, 200),
    });
  }

  return createSystemError({
    code: `HTTP_${status}`,
    status,
    title: `Máy chủ trả về lỗi không mong đợi (HTTP ${status})`,
    message: 'Phản hồi từ máy chủ không đúng định dạng JSON chuẩn.',
    suggestion: 'Kiểm tra trạng thái Backend trong mục ⚙️ Cấu hình rồi thử lại.',
    details: rawText.slice(0, 200),
    action: 'open-settings',
  });
}

async function request(path, options = {}, { timeoutMs = 30000, externalSignal = null } = {}) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw createSystemError({
      code: 'NETWORK_OFFLINE',
      title: 'Mất kết nối Internet',
      message: 'Trình duyệt hiện không có mạng nên không thể gọi máy chủ AI.',
      suggestion: 'Kiểm tra kết nối mạng rồi nhấn "Thử lại".',
    });
  }

  const controller = new AbortController();
  let timedOut = false;
  let userAborted = false;

  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => {
    userAborted = true;
    controller.abort();
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      const abortErr = new Error('USER_ABORTED');
      abortErr.code = 'USER_ABORTED';
      throw abortErr;
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);

    if (userAborted) {
      const abortErr = new Error('USER_ABORTED');
      abortErr.code = 'USER_ABORTED';
      throw abortErr;
    }
    if (timedOut) {
      throw createSystemError({
        code: 'CLIENT_TIMEOUT',
        title: 'Hết thời gian chờ phản hồi',
        message: `Máy chủ không phản hồi trong ${Math.round(timeoutMs / 1000)} giây.`,
        suggestion:
          'Nếu máy chủ Render vừa thức dậy từ chế độ nghỉ hoặc ảnh phức tạp, hãy nhấn "Thử lại".',
        details: `${path} timeout after ${timeoutMs}ms`,
      });
    }
    throw err;
  }

  clearTimeout(timer);
  if (externalSignal) externalSignal.removeEventListener('abort', onExternalAbort);

  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    const rawText = await res.text().catch(() => '');
    if (!res.ok) {
      throw mapNonJsonHttpError(res.status, rawText);
    }
    throw mapNonJsonHttpError(res.status || 502, rawText);
  }

  const data = await res.json();
  if (!res.ok || data?.ok === false) {
    const code = data?.code || `HTTP_${res.status}`;
    const needsKeySwap = [
      'GEMINI_KEY_MISSING',
      'GEMINI_KEY_INVALID',
      'GEMINI_FREE_TIER_BLOCKED',
      'GEMINI_QUOTA_EXCEEDED',
    ].includes(code);
    const needsSettings = ['GEMINI_MODEL_NOT_FOUND'].includes(code);
    throw new AppClientError({
      category: data?.category || (res.status >= 400 && res.status < 500 && res.status !== 429 ? 'user' : 'system'),
      code,
      status: data?.status || res.status,
      title: data?.title || `Lỗi từ máy chủ (HTTP ${res.status})`,
      message: data?.error || `Yêu cầu thất bại với mã trạng thái HTTP ${res.status}.`,
      suggestion: data?.suggestion || 'Vui lòng thử lại hoặc kiểm tra mục 🔑 Quản lý API Key.',
      details: data?.details || null,
      retryable: res.status >= 500 || res.status === 429,
      action: needsKeySwap ? 'open-key-panel' : needsSettings ? 'open-settings' : null,
    });
  }

  return data;
}

export function fetchHealth() {
  return request('/api/health', {}, { timeoutMs: 25000 });
}

export function analyzePromptApi(payload, customConfig, signal) {
  return request(
    '/api/ai/analyze-prompt',
    {
      method: 'POST',
      headers: buildHeaders(customConfig),
      body: JSON.stringify(payload),
    },
    { timeoutMs: 45000, externalSignal: signal }
  );
}

export function processImageApi(payload, customConfig, signal) {
  return request(
    '/api/ai/process',
    {
      method: 'POST',
      headers: buildHeaders(customConfig),
      body: JSON.stringify(payload),
    },
    { timeoutMs: 120000, externalSignal: signal }
  );
}

export function fetchJobsApi(limit = 25) {
  return request(`/api/jobs?limit=${limit}`, {}, { timeoutMs: 25000 });
}

export function fetchJobDetailApi(id) {
  return request(`/api/jobs/${encodeURIComponent(id)}`, {}, { timeoutMs: 25000 });
}

export function deleteJobApi(id) {
  return request(
    `/api/jobs/${encodeURIComponent(id)}`,
    { method: 'DELETE' },
    { timeoutMs: 20000 }
  );
}

export function fetchApiUsageApi(customConfig) {
  return request(
    '/api/ai/usage',
    { method: 'GET', headers: buildHeaders(customConfig) },
    { timeoutMs: 20000 }
  );
}

export function checkApiKeyApi(customConfig) {
  return request(
    '/api/ai/check-key',
    {
      method: 'POST',
      headers: buildHeaders(customConfig),
      body: JSON.stringify({
        apiKey: customConfig?.apiKey || '',
        imageModel: customConfig?.imageModel || '',
      }),
    },
    { timeoutMs: 25000 }
  );
}

export function updateUsageLimitApi(dailyLimitHint, customConfig) {
  return request(
    '/api/ai/usage-limit',
    {
      method: 'PATCH',
      headers: buildHeaders(customConfig),
      body: JSON.stringify({ dailyLimitHint }),
    },
    { timeoutMs: 20000 }
  );
}
