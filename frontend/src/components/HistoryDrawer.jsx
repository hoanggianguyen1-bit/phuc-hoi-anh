import React from 'react';

export default function HistoryDrawer({
  open,
  onClose,
  jobs,
  dbConnected,
  loadingJobId,
  onLoadJob,
  onDeleteJob,
  onRefresh,
}) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-md bg-zinc-950 border-l border-zinc-800 h-full flex flex-col shadow-2xl">
        <div className="px-4 py-3.5 border-b border-zinc-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-white">Lịch sử xử lý (PostgreSQL)</h2>
            <p className="text-[11px] text-zinc-400">
              {dbConnected
                ? `Đã kết nối PostgreSQL • ${jobs.length} bản ghi gần nhất`
                : 'Chưa kết nối PostgreSQL — bật Docker hoặc cấu hình DATABASE_URL'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={onRefresh}
              className="px-2 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300"
            >
              ↻
            </button>
            <button
              onClick={onClose}
              className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs text-zinc-300"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {jobs.length === 0 ? (
            <div className="text-center py-12 text-xs text-zinc-500 space-y-2">
              <div className="text-2xl">🗂️</div>
              <p>Chưa có lịch sử xử lý nào được lưu trong cơ sở dữ liệu.</p>
            </div>
          ) : (
            jobs.map((job) => (
              <div
                key={job.id}
                className="p-3 rounded-xl bg-zinc-900/80 border border-zinc-800 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                          job.mode === 'idphoto'
                            ? 'bg-sky-500/20 text-sky-300'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {job.mode === 'idphoto' ? 'Ảnh thẻ' : 'Phục hồi'}
                      </span>
                      <span
                        className={`text-[10px] px-1.5 py-0.5 rounded ${
                          job.status === 'completed'
                            ? 'bg-emerald-500/15 text-emerald-400'
                            : 'bg-rose-500/15 text-rose-400'
                        }`}
                      >
                        {job.status === 'completed' ? 'Thành công' : 'Lỗi'}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-zinc-200 truncate mt-1">
                      {job.original_filename}
                    </p>
                    <p className="text-[10px] text-zinc-500">
                      {new Date(job.created_at).toLocaleString('vi-VN')}
                      {job.processing_ms ? ` • ${(job.processing_ms / 1000).toFixed(1)}s` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {job.has_result && (
                      <button
                        onClick={() => onLoadJob(job.id)}
                        disabled={loadingJobId === job.id}
                        className="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-semibold text-[11px] transition disabled:opacity-50"
                      >
                        {loadingJobId === job.id ? '...' : 'Mở lại'}
                      </button>
                    )}
                    <button
                      onClick={() => onDeleteJob(job.id)}
                      className="px-2 py-1 rounded-lg bg-zinc-800 hover:bg-rose-600/80 text-zinc-300 hover:text-white text-[11px] transition"
                      title="Xóa bản ghi"
                    >
                      🗑
                    </button>
                  </div>
                </div>

                {job.error_message && (
                  <p className="text-[11px] text-rose-400 bg-rose-950/40 px-2 py-1 rounded">
                    {job.error_message}
                  </p>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
