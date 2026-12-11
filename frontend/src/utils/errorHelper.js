export class AppClientError extends Error {
  constructor({
    category = 'system', // 'user' | 'system'
    code = 'UNKNOWN_ERROR',
    title = 'Đã xảy ra lỗi',
    message = 'Có lỗi xảy ra trong quá trình xử lý.',
    suggestion = 'Vui lòng thử lại sau vài giây.',
    details = null,
    status = null,
    retryable = true,
    action = null, // 'open-settings' | 'check-health' | null
  }) {
    super(message);
    this.name = 'AppClientError';
    this.category = category;
    this.code = code;
    this.title = title;
    this.suggestion = suggestion;
    this.details = details;
    this.status = status;
    this.retryable = retryable;
    this.action = action;
    this.timestamp = new Date().toISOString();
  }
}

export function createUserError(fields) {
  return new AppClientError({
    category: 'user',
    retryable: false,
    ...fields,
  });
}

export function createSystemError(fields) {
  return new AppClientError({
    category: 'system',
    retryable: true,
    ...fields,
  });
}

export function normalizeClientError(err, fallbackTitle = 'Không thể hoàn tất thao tác') {
  if (err instanceof AppClientError) {
    return err;
  }

  if (err?.code === 'USER_ABORTED') {
    return createUserError({
      code: 'USER_ABORTED',
      title: 'Đã hủy xử lý theo yêu cầu',
      message: 'Bạn đã dừng quá trình xử lý AI.',
      suggestion: 'Bạn có thể chỉnh lại tùy chọn và bấm "Bắt Đầu Xử Lý Bằng AI" bất cứ lúc nào.',
    });
  }

  if (err?.name === 'AbortError' || err?.name === 'TimeoutError') {
    return createSystemError({
      code: 'CLIENT_TIMEOUT',
      title: 'Quá thời gian chờ máy chủ phản hồi',
      message: 'Yêu cầu đã chạy quá lâu mà chưa nhận được phản hồi từ máy chủ.',
      suggestion:
        'Nếu Backend Render vừa ngủ dậy (gói Free), hãy nhấn "Thử lại" — lần thứ hai sẽ chạy nhanh hơn rất nhiều.',
      details: err?.message,
    });
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return createSystemError({
      code: 'NETWORK_OFFLINE',
      title: 'Mất kết nối Internet',
      message: 'Trình duyệt hiện đang ngoại tuyến nên không thể gửi yêu cầu tới máy chủ AI.',
      suggestion: 'Kiểm tra lại Wi-Fi / mạng dây rồi nhấn "Thử lại".',
    });
  }

  if (err instanceof TypeError && /fetch|network|load failed/i.test(err.message || '')) {
    return createSystemError({
      code: 'SERVER_UNREACHABLE',
      title: 'Không kết nối được tới máy chủ Backend',
      message:
        'Không thể liên lạc với API Backend (có thể máy chủ Render đang khởi động lại, mất mạng hoặc bị chặn CORS).',
      suggestion:
        'Đợi khoảng 20–30 giây để máy chủ Render thức dậy rồi nhấn "Thử lại", hoặc bấm "Kiểm tra kết nối".',
      details: err.message,
      action: 'open-settings',
    });
  }

  return createSystemError({
    code: err?.code || 'UNEXPECTED_ERROR',
    title: fallbackTitle,
    message: err?.message || 'Đã xảy ra lỗi không xác định trên trình duyệt.',
    suggestion: 'Thử thao tác lại hoặc tải lại trang (Ctrl+F5) nếu tình trạng tiếp diễn.',
    details: err?.stack ? err.stack.split('\n')[0] : err?.message,
  });
}
