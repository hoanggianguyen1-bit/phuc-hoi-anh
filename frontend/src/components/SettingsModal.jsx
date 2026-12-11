import React, { useState, useEffect } from 'react';

export default function SettingsModal({ open, onClose, health, clientConfig, onSaveConfig, onRefreshHealth }) {
  const [apiKey, setApiKey] = useState(clientConfig.apiKey || '');
  const [imageModel, setImageModel] = useState(clientConfig.imageModel || '');
  const [visionModel, setVisionModel] = useState(clientConfig.visionModel || '');

  useEffect(() => {
    if (open) {
      setApiKey(clientConfig.apiKey || '');
      setImageModel(clientConfig.imageModel || '');
      setVisionModel(clientConfig.visionModel || '');
    }
  }, [open, clientConfig]);

  if (!open) return null;

  const handleSave = (e) => {
    e.preventDefault();
    onSaveConfig({
      apiKey: apiKey.trim(),
      imageModel: imageModel.trim(),
      visionModel: visionModel.trim(),
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-lg rounded-2xl bg-zinc-950 border border-zinc-800 shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-zinc-800 flex items-center justify-between">
          <h2 className="text-sm font-bold text-white">Cấu hình Hệ thống &amp; Gemini API</h2>
          <button
            onClick={onClose}
            className="px-2 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-xs text-zinc-400"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4 text-xs">
          {/* Status Overview */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1">
              <div className="text-[11px] text-zinc-400">PostgreSQL Database</div>
              <div
                className={`font-semibold ${
                  health?.database?.connected ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {health?.database?.connected ? '● Đã kết nối' : '○ Chưa kết nối'}
              </div>
              {health?.database?.error && (
                <p className="text-[10px] text-zinc-500 break-words">{health.database.error}</p>
              )}
            </div>

            <div className="p-3 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1">
              <div className="text-[11px] text-zinc-400">Server Gemini Key (.env)</div>
              <div
                className={`font-semibold ${
                  health?.ai?.configured ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {health?.ai?.configured ? '● Đã cấu hình sẵn' : '○ Chưa cấu hình'}
              </div>
              <p className="text-[10px] text-zinc-500 truncate">
                Model: {health?.ai?.imageModel || 'gemini-3.1-flash-image'}
              </p>
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <div>
              <label className="block text-zinc-300 font-medium mb-1">
                Gemini API Key tạm thời (tùy chọn ghi đè server)
              </label>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="AIza... hoặc AQ... (lưu bền trên trình duyệt này)"
                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:border-amber-500"
              />
              <p className="text-[10px] text-zinc-500 mt-1">
                Khi deploy production, nên đặt <code>GEMINI_API_KEY</code> trực tiếp trên Render thay vì nhập ở trình duyệt.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-zinc-400 mb-1">Image Model (tùy chọn)</label>
                <input
                  type="text"
                  value={imageModel}
                  onChange={(e) => setImageModel(e.target.value)}
                  placeholder={health?.ai?.imageModel || 'gemini-3.1-flash-image'}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-2 text-xs text-zinc-200 focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Vision Model (tùy chọn)</label>
                <input
                  type="text"
                  value={visionModel}
                  onChange={(e) => setVisionModel(e.target.value)}
                  placeholder={health?.ai?.visionModel || 'gemini-3-flash-preview'}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-2 text-xs text-zinc-200 focus:outline-none focus:border-amber-500"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-zinc-800">
            <button
              type="button"
              onClick={onRefreshHealth}
              className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-300"
            >
              ↻ Kiểm tra kết nối
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300"
              >
                Đóng
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-zinc-950 font-bold"
              >
                Lưu cấu hình
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
