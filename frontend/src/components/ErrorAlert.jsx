import React, { useState } from 'react';

export default function ErrorAlert({ error, onClose, onRetry, onOpenSettings, onOpenKeyPanel }) {
  const [showDetails, setShowDetails] = useState(false);

  if (!error) return null;

  const isUser = error.category === 'user';
  const containerStyle = isUser
    ? 'bg-amber-500/10 border-amber-500/40 text-amber-100'
    : 'bg-rose-500/10 border-rose-500/40 text-rose-100';
  const badgeStyle = isUser
    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
    : 'bg-rose-500/20 text-rose-300 border-rose-500/40';

  return (
    <div
      role="alert"
      className={`rounded-xl border p-3.5 text-xs shadow-lg transition ${containerStyle}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${badgeStyle}`}>
              {isUser ? '⚠️ Lỗi thao tác / Đầu vào' : '🚨 Lỗi hệ thống'}
            </span>
            {error.code && (
              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-zinc-950/70 text-zinc-300 border border-zinc-800">
                {error.code}
                {error.status ? ` • HTTP ${error.status}` : ''}
              </span>
            )}
          </div>

          <p className="font-semibold text-sm text-white leading-snug">{error.title}</p>
          <p className="text-zinc-200 leading-relaxed">{error.message}</p>

          {error.suggestion && (
            <p className="text-[11px] text-zinc-300 bg-zinc-950/60 border border-zinc-800/80 rounded-lg px-2.5 py-1.5">
              <span className="font-semibold text-amber-300">💡 Cách khắc phục:</span>{' '}
              {error.suggestion}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {onRetry && error.retryable !== false && (
              <button
                onClick={onRetry}
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-[11px] transition"
              >
                ↻ Thử lại
              </button>
            )}
            {error.action === 'open-key-panel' && onOpenKeyPanel && (
              <button
                onClick={onOpenKeyPanel}
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold text-[11px] transition"
              >
                🔑 Thay API Key ngay
              </button>
            )}
            {error.action === 'open-settings' && onOpenSettings && (
              <button
                onClick={onOpenSettings}
                className="px-3 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-medium text-[11px] border border-zinc-700 transition"
              >
                ⚙️ Mở Cấu hình
              </button>
            )}
            {(error.details || error.timestamp) && (
              <button
                onClick={() => setShowDetails((prev) => !prev)}
                className="px-2 py-1 rounded text-[11px] text-zinc-400 hover:text-zinc-200 underline"
              >
                {showDetails ? 'Ẩn chi tiết kỹ thuật' : 'Xem chi tiết kỹ thuật'}
              </button>
            )}
          </div>

          {showDetails && (
            <pre className="mt-1.5 p-2.5 rounded-lg bg-zinc-950/90 border border-zinc-800 text-[10px] font-mono text-zinc-400 overflow-x-auto whitespace-pre-wrap break-all">
              {[
                `Code: ${error.code || 'N/A'}`,
                error.status ? `HTTP Status: ${error.status}` : null,
                error.timestamp ? `Time: ${new Date(error.timestamp).toLocaleString('vi-VN')}` : null,
                error.details ? `Details: ${error.details}` : null,
              ]
                .filter(Boolean)
                .join('\n')}
            </pre>
          )}
        </div>

        <button
          onClick={onClose}
          className="px-2 py-1 rounded-lg bg-zinc-950/60 hover:bg-zinc-900 text-zinc-300 hover:text-white shrink-0 transition"
          aria-label="Đóng thông báo lỗi"
        >
          ✕
        </button>
      </div>
    </div>
  );
}
