import React from 'react';

export default function RestoreControls({
  optScratch,
  setOptScratch,
  optFace,
  setOptFace,
  optColorize,
  setOptColorize,
  optLighting,
  setOptLighting,
  restoreBg,
  setRestoreBg,
  restoreOutfit,
  setRestoreOutfit,
}) {
  return (
    <div className="p-4 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-4">
      <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400 block">
        2. Tùy chọn phục chế &amp; Nâng cấp
      </span>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <label className="flex items-center gap-2 p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 cursor-pointer hover:border-zinc-700 transition">
          <input
            type="checkbox"
            checked={optScratch}
            onChange={(e) => setOptScratch(e.target.checked)}
          />
          Xóa xước, nếp gấp
        </label>
        <label className="flex items-center gap-2 p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 cursor-pointer hover:border-zinc-700 transition">
          <input
            type="checkbox"
            checked={optFace}
            onChange={(e) => setOptFace(e.target.checked)}
          />
          Làm nét khuôn mặt
        </label>
        <label className="flex items-center gap-2 p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 cursor-pointer hover:border-zinc-700 transition">
          <input
            type="checkbox"
            checked={optColorize}
            onChange={(e) => setOptColorize(e.target.checked)}
          />
          Tô màu ảnh đen trắng
        </label>
        <label className="flex items-center gap-2 p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 cursor-pointer hover:border-zinc-700 transition">
          <input
            type="checkbox"
            checked={optLighting}
            onChange={(e) => setOptLighting(e.target.checked)}
          />
          Cân bằng ánh sáng
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="text-[11px] text-zinc-400 block mb-1">Phông nền phục hồi</label>
          <select
            value={restoreBg}
            onChange={(e) => setRestoreBg(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-2 text-xs text-zinc-200"
          >
            <option value="keep">Giữ nguyên nền gốc</option>
            <option value="studio_bokeh">Nền Studio xóa phông</option>
            <option value="classic_sepia">Nền Studio cổ điển</option>
            <option value="blue">Nền xanh dương chuẩn</option>
            <option value="white">Nền trắng sáng</option>
          </select>
        </div>
        <div>
          <label className="text-[11px] text-zinc-400 block mb-1">Trang phục</label>
          <select
            value={restoreOutfit}
            onChange={(e) => setRestoreOutfit(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-2 text-xs text-zinc-200"
          >
            <option value="keep">Giữ nguyên trang phục</option>
            <option value="suit">Vest công sở lịch lãm</option>
            <option value="shirt">Áo sơ mi trắng</option>
            <option value="aodai">Áo dài truyền thống</option>
          </select>
        </div>
      </div>
    </div>
  );
}
