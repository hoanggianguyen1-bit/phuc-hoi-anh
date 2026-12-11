export class AppError extends Error {
  constructor({
    statusCode = 500,
    code = 'INTERNAL_ERROR',
    category = 'system', // 'user' | 'system'
    title = 'Lỗi hệ thống',
    message = 'Đã xảy ra lỗi không xác định.',
    suggestion = 'Vui lòng thử lại sau vài giây.',
    details = null,
  }) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.category = category;
    this.title = title;
    this.suggestion = suggestion;
    this.details = details;
  }
}

export function normalizeError(err) {
  if (err instanceof AppError) {
    return err;
  }

  // Express JSON body quá lớn
  if (err?.type === 'entity.too.large' || err?.status === 413 || err?.statusCode === 413) {
    return new AppError({
      statusCode: 413,
      code: 'PAYLOAD_TOO_LARGE',
      category: 'user',
      title: 'Dung lượng ảnh vượt giới hạn',
      message: 'Dữ liệu ảnh gửi lên quá lớn (vượt quá giới hạn 50MB của máy chủ).',
      suggestion: 'Hãy chọn ảnh có dung lượng nhẹ hơn hoặc tải lại trang (Ctrl+F5) để bộ nén tự động hoạt động.',
      details: err.message,
    });
  }

  // Body JSON gửi lên sai cú pháp
  if (err?.type === 'entity.parse.failed' || (err instanceof SyntaxError && err.status === 400)) {
    return new AppError({
      statusCode: 400,
      code: 'INVALID_JSON',
      category: 'user',
      title: 'Dữ liệu gửi lên không hợp lệ',
      message: 'Định dạng yêu cầu JSON không hợp lệ hoặc bị cắt ngang trong lúc truyền.',
      suggestion: 'Kiểm tra lại kết nối mạng và thử thao tác lại.',
      details: err.message,
    });
  }

  // Lỗi timeout khi gọi dịch vụ bên ngoài (Gemini / DB)
  if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
    return new AppError({
      statusCode: 504,
      code: 'UPSTREAM_TIMEOUT',
      category: 'system',
      title: 'Quá thời gian chờ phản hồi',
      message: 'Hệ thống AI xử lý lâu hơn dự kiến nên yêu cầu đã tự động ngắt để tránh treo.',
      suggestion: 'Nhấn "Thử lại" hoặc thử với ảnh có kích thước gọn hơn.',
      details: err.message,
    });
  }

  // Lỗi PostgreSQL / Neon
  const pgCode = err?.code;
  if (pgCode === '22P02') {
    return new AppError({
      statusCode: 400,
      code: 'INVALID_ID',
      category: 'user',
      title: 'Mã bản ghi không hợp lệ',
      message: 'ID lịch sử ảnh không đúng định dạng hệ thống.',
      suggestion: 'Làm mới lại danh sách lịch sử và thử lại.',
      details: err.message,
    });
  }

  if (
    pgCode === 'ECONNREFUSED' ||
    pgCode === 'ETIMEDOUT' ||
    pgCode === '57P01' ||
    pgCode === '08006' ||
    err?.message?.toLowerCase?.().includes('postgres') ||
    err?.message?.toLowerCase?.().includes('connection terminated')
  ) {
    return new AppError({
      statusCode: 503,
      code: 'DB_UNAVAILABLE',
      category: 'system',
      title: 'Không thể kết nối cơ sở dữ liệu',
      message: 'Cơ sở dữ liệu PostgreSQL (Neon) đang tạm gián đoạn hoặc khởi động lại.',
      suggestion: 'Đợi khoảng 5–10 giây rồi thử lại; tính năng xử lý AI vẫn có thể chạy độc lập.',
      details: err.message || pgCode,
    });
  }

  return new AppError({
    statusCode: err?.statusCode || err?.status || 500,
    code: 'INTERNAL_ERROR',
    category: 'system',
    title: 'Lỗi máy chủ nội bộ',
    message: err?.message || 'Máy chủ gặp sự cố bất ngờ trong quá trình xử lý.',
    suggestion: 'Vui lòng nhấn "Thử lại". Nếu lỗi lặp lại, kiểm tra trạng thái Backend tại mục Cấu hình.',
    details: err?.stack ? err.stack.split('\n')[0] : err?.message,
  });
}

export function classifyGeminiHttpError(status, rawMessage = '', model = '') {
  const lower = String(rawMessage).toLowerCase();

  if (status === 401 || status === 403 || lower.includes('api key not valid') || lower.includes('permission denied')) {
    return new AppError({
      statusCode: 401,
      code: 'GEMINI_KEY_INVALID',
      category: 'user',
      title: 'Gemini API Key không hợp lệ hoặc bị khóa',
      message: 'Google AI Studio từ chối API Key hiện tại.',
      suggestion: 'Mở mục ⚙️ Cấu hình để kiểm tra hoặc thay bằng Gemini API Key mới.',
      details: rawMessage,
    });
  }

  if (status === 429 || lower.includes('quota') || lower.includes('rate limit') || lower.includes('resource_exhausted')) {
    const isFreeZero = lower.includes('free_tier') && lower.includes('limit: 0');
    return new AppError({
      statusCode: 429,
      code: isFreeZero ? 'GEMINI_FREE_TIER_BLOCKED' : 'GEMINI_QUOTA_EXCEEDED',
      category: isFreeZero ? 'user' : 'system',
      title: isFreeZero
        ? 'API Key đang ở Free Tier (limit: 0 cho model ảnh)'
        : 'API Key đã chạm giới hạn Quota (HTTP 429)',
      message: isFreeZero
        ? `Google AI Studio khóa tạo ảnh (limit: 0) trên Free Tier cho model "${model}".`
        : 'API Key đã vượt giới hạn số lượt gọi trong phút hoặc trong ngày.',
      suggestion: isFreeZero
        ? 'Bật Billing cho API Key này hoặc dán ngay một API Key đã bật Billing vào ô "🔑 Quản lý API Key" trên màn hình.'
        : 'Dán API Key dự phòng vào ô "🔑 Quản lý API Key" trên web để chạy tiếp ngay, hoặc đợi hết thời gian đếm ngược.',
      details: rawMessage,
    });
  }

  if (status === 404 || lower.includes('not found') || lower.includes('is not supported')) {
    return new AppError({
      statusCode: 404,
      code: 'GEMINI_MODEL_NOT_FOUND',
      category: 'system',
      title: 'Mô hình AI không khả dụng',
      message: `Mô hình "${model}" hiện không tồn tại hoặc không hỗ trợ thao tác này.`,
      suggestion: 'Mở ⚙️ Cấu hình để kiểm tra tên model (mặc định: gemini-3.1-flash-image).',
      details: rawMessage,
    });
  }

  if (status === 400 && (lower.includes('image') || lower.includes('mime') || lower.includes('invalid argument'))) {
    return new AppError({
      statusCode: 400,
      code: 'INVALID_IMAGE_INPUT',
      category: 'user',
      title: 'Ảnh đầu vào không được AI chấp nhận',
      message: 'Ảnh bị lỗi định dạng hoặc kích thước không hợp lệ đối với mô hình Gemini.',
      suggestion: 'Hãy thử lưu lại ảnh dưới dạng JPG/PNG chuẩn rồi tải lên lại.',
      details: rawMessage,
    });
  }

  return new AppError({
    statusCode: status >= 400 && status < 600 ? status : 502,
    code: 'GEMINI_UPSTREAM_ERROR',
    category: 'system',
    title: 'Lỗi kết nối tới dịch vụ Gemini AI',
    message: rawMessage || `Google Gemini trả về lỗi HTTP ${status}.`,
    suggestion: 'Đây là lỗi tạm thời từ phía hệ thống AI. Hãy thử lại sau vài giây.',
    details: `HTTP ${status} (${model}): ${rawMessage}`,
  });
}
