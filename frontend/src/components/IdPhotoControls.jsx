import React from 'react';

export default function IdPhotoControls({
  idSize,
  setIdSize,
  idBgColor,
  setIdBgColor,
  idOutfit,
  setIdOutfit,
  idNeatHair,
  setIdNeatHair,
  idEvenLight,
  setIdEvenLight,
  showIcaoGuide,
  setShowIcaoGuide,
  cropZoom,
  setCropZoom,
  cropOffsetY,
  setCropOffsetY,
}) {
  return (
    <div className="p-4 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          2. Cấu hình Ảnh Thẻ &amp; Crop ICAO
        </span>
        <button
          onClick={() => setShowIcaoGuide(!showIcaoGuide)}
          className="text-[11px] px-2 py-1 rounded bg-amber-500/20 text-amber-400 border border-amber-500/30 hover:bg-amber-500/30 transition"
        >
          🎯 {showIcaoGuide ? 'Ẩn lưới mặt' : 'Bật lưới mặt'}
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div>
          <label className="text-[11px] text-zinc-400 block mb-1">Kích thước</label>
          <select
            value={idSize}
            onChange={(e) => setIdSize(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-2 text-xs text-zinc-200"
          >
            <option value="3x4">3 x 4 cm</option>
            <option value="4x6">4 x 6 cm</option>
            <option value="2x3">2 x 3 cm</option>
            <option value="3.5x4.5">3.5 x 4.5 cm (Visa)</option>
            <option value="5x5">5 x 5 cm (Mỹ)</option>
            <option value="free">Tỷ lệ tự do</option>
          </select>
        </div>
        <div>
          <label className="text-[11px] text-zinc-400 block mb-1">Màu phông nền</label>
          <select
            value={idBgColor}
            onChange={(e) => setIdBgColor(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-2 text-xs text-zinc-200"
          >
            <option value="blue">Xanh dương chuẩn</option>
            <option value="white">Trắng (Hộ chiếu/CCCD)</option>
            <option value="gray">Xám nhạt Studio</option>
          </select>
        </div>
        <div>
          <label className="text-[11px] text-zinc-400 block mb-1">Trang phục</label>
          <select
            value={idOutfit}
            onChange={(e) => setIdOutfit(e.target.value)}
            className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-2 py-2 text-xs text-zinc-200"
          >
            <option value="keep">Giữ nguyên</option>
            <option value="white_shirt">Sơ mi trắng có cổ</option>
            <option value="black_suit">Vest đen + Sơ mi</option>
            <option value="navy_suit">Vest xanh than</option>
            <option value="white_aodai">Áo dài trắng</option>
          </select>
        </div>
      </div>

      {/* Custom Crop Sliders — phản ánh trực tiếp lên khung xem trước */}
      <div className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-2 text-xs">
        <div className="flex items-center justify-between">
          <span className="text-zinc-300 font-medium">✂️ Crop căn chỉnh khuôn mặt</span>
          <button
            onClick={() => {
              setCropZoom(100);
              setCropOffsetY(0);
            }}
            className="text-[11px] text-amber-400 hover:underline"
          >
            Đặt lại
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-[11px] text-zinc-400 block">
              Thu phóng vùng cắt: {cropZoom}%
            </span>
            <input
              type="range"
              min="100"
              max="180"
              value={cropZoom}
              onChange={(e) => setCropZoom(Number(e.target.value))}
              className="w-full"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] text-zinc-400 block">
              Dịch khung dọc: {cropOffsetY}%
            </span>
            <input
              type="range"
              min="-25"
              max="25"
              value={cropOffsetY}
              onChange={(e) => setCropOffsetY(Number(e.target.value))}
              className="w-full"
            />
          </label>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <label className="flex items-center gap-2 p-2 rounded-lg bg-zinc-950 border border-zinc-800 cursor-pointer hover:border-zinc-700 transition">
          <input
            type="checkbox"
            checked={idNeatHair}
            onChange={(e) => setIdNeatHair(e.target.checked)}
          />
          Làm gọn tóc &amp; lộ tai
        </label>
        <label className="flex items-center gap-2 p-2 rounded-lg bg-zinc-950 border border-zinc-800 cursor-pointer hover:border-zinc-700 transition">
          <input
            type="checkbox"
            checked={idEvenLight}
            onChange={(e) => setIdEvenLight(e.target.checked)}
          />
          Xóa bóng đổ, mịn da
        </label>
      </div>
    </div>
  );
}
