import React from 'react';

export default function UploadPanel({
  originalImg,
  imgMeta,
  fileInputRef,
  onLoadFile,
  onRotate,
  onInvalidDrop,
}) {
  return (
    <div className="p-4 rounded-xl bg-zinc-900/70 border border-zinc-800 space-y-3">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
          1. Ảnh đầu vào
        </span>
        {originalImg && (
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => onRotate(-90)}
              className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-xs transition"
            >
              ↺ Xoay
            </button>
            <button
              onClick={() => onRotate(90)}
              className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-xs transition"
            >
              ↻
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-xs text-amber-400 transition"
            >
              Đổi ảnh
            </button>
          </div>
        )}
      </div>

      <div
        onClick={() => fileInputRef.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer?.files?.[0];
          if (!f) return;
          if (!f.type.startsWith('image/')) {
            onInvalidDrop?.(f);
            return;
          }
          onLoadFile(f);
        }}
        className="border-2 border-dashed border-zinc-700 hover:border-amber-500/70 rounded-xl p-5 text-center cursor-pointer transition bg-zinc-950/50"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            onLoadFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        {!originalImg ? (
          <div className="space-y-1.5">
            <div className="text-2xl">🖼️</div>
            <p className="text-xs font-medium text-zinc-200">
              Nhấn chọn ảnh, kéo thả hoặc dán{' '}
              <kbd className="px-1.5 py-0.5 bg-zinc-800 rounded text-[10px]">Ctrl+V</kbd>
            </p>
            <p className="text-[11px] text-zinc-500">
              Hỗ trợ JPG, PNG, WEBP, TIFF dung lượng lớn
            </p>
          </div>
        ) : (
          <div className="text-xs text-zinc-300 flex items-center justify-between gap-2">
            <span className="truncate max-w-[190px] font-medium">{imgMeta.name}</span>
            <span className="text-[11px] text-amber-400 font-mono shrink-0">
              {imgMeta.width}×{imgMeta.height}px • {imgMeta.sizeKB}KB
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
