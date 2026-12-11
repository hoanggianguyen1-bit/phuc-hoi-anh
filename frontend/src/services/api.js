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

async function request(path, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, options);
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : { error: await res.text() };
  if (!res.ok) {
    throw new Error(data.error || `Lỗi máy chủ (HTTP ${res.status})`);
  }
  return data;
}

export function fetchHealth() {
  return request('/api/health');
}

export function analyzePromptApi(payload, customConfig) {
  return request('/api/ai/analyze-prompt', {
    method: 'POST',
    headers: buildHeaders(customConfig),
    body: JSON.stringify(payload),
  });
}

export function processImageApi(payload, customConfig) {
  return request('/api/ai/process', {
    method: 'POST',
    headers: buildHeaders(customConfig),
    body: JSON.stringify(payload),
  });
}

export function fetchJobsApi(limit = 25) {
  return request(`/api/jobs?limit=${limit}`);
}

export function fetchJobDetailApi(id) {
  return request(`/api/jobs/${encodeURIComponent(id)}`);
}

export function deleteJobApi(id) {
  return request(`/api/jobs/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}
