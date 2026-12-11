import React from 'react';

export default function Header({
  health,
  hasClientKey,
  historyCount,
  onOpenHistory,
  onOpenSettings,
}) {
  const aiReady = Boolean(health?.ai?.configured || hasClientKey);
  const dbReady = Boolean(health?.database?.connected);

  return (
    <header className="border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-amber-400 to-orange-600 flex items-center justify-center text-zinc-950 font-bold shadow-lg shadow-amber-500/20">
            AI
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-white">
              Studio Phục Hồi &amp; Ảnh Thẻ AI
            </h1>
            <p className="text-[11px] text-zinc-400">
              Nano Banana • In chuẩn Lab 300–600 DPI
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onOpenHistory}
            className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 transition"
            title="Lịch sử ảnh đã lưu trong PostgreSQL"
          >
            <span>🗂️ Lịch sử</span>
            <span className="px-1.5 py-0.2 rounded-full bg-zinc-800 text-amber-400 text-[10px] font-semibold">
              {historyCount}
            </span>
          </button>

          <button
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-300 transition"
            title="Cài đặt Gemini API & trạng thái PostgreSQL"
          >
            <span>⚙️</span>
            <span className="hidden sm:inline">Cấu hình</span>
          </button>

          <span
            onClick={onOpenSettings}
            className={`cursor-pointer inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800 ${
              aiReady ? 'text-emerald-400' : 'text-amber-400'
            }`}
            title={
              aiReady
                ? `AI sẵn sàng • DB: ${dbReady ? 'Đã kết nối PostgreSQL' : 'Chưa kết nối DB'}`
                : 'Nhấn để cấu hình Gemini API Key'
            }
          >
            <span
              className={`w-2 h-2 rounded-full ${aiReady ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'}`}
            />
            <span className="hidden md:inline">
              {aiReady ? 'Nano Banana Ready' : 'Cần API Key'}
            </span>
          </span>
        </div>
      </div>
    </header>
  );
}
