import React from 'react';
import { ID_SIZE_RATIOS } from '../utils/imageUtils.js';

export default function PreviewPanel({
  mode,
  originalImg,
  processedImg,
  isProcessing,
  processingElapsedSec,
  onCancelProcessing,
  statusText,
  previewZoom,
  setPreviewZoom,
  comparePos,
  setComparePos,
  showIcaoGuide,
  idSize,
  cropZoom,
  cropOffsetY,
  exportSize,
  setExportSize,
  exportUpscale,
  setExportUpscale,
  exportFormat,
  setExportFormat,
  onDownloadHighRes,
  onExportPrintSheet,
}) {
  const showLiveCropFrame = mode === 'idphoto' && !processedImg && originalImg;
  const aspectRatio = ID_SIZE_RATIOS[idSize] || null;

  return (
    <div className="lg:col-span-7 flex flex-col gap-4">
      <div className="flex-1 min-h-[460px] rounded-2xl bg-zinc-900/70 border border-zinc-800 flex flex-col overflow-hidden">
        {/* Preview Top Bar */}
        <div className="px-4 py-2.5 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-2 bg-zinc-950/60">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-zinc-300">Khung xem trước</span>
            <span className="text-[11px] px-2 py-0.5 rounded bg-zinc-800 text-zinc-400">
              {statusText}
            </span>
          </div>
          <label className="text-[11px] text-zinc-400 flex items-center gap-1">
            Zoom:
            <input
              type="range"
              min="100"
              max="250"
              value={previewZoom}
              onChange={(e) => setPreviewZoom(Number(e.target.value))}
              className="w-20"
            />
            <span className="w-9 text-zinc-300">{previewZoom}%</span>
          </label>
        </div>

        {/* Preview Canvas */}
        <div className="relative flex-1 checkerboard flex items-center justify-center overflow-auto p-4 select-none">
          {!originalImg ? (
            <div className="text-center space-y-2 max-w-xs">
              <div className="w-12 h-12 rounded-2xl bg-zinc-800/80 mx-auto flex items-center justify-center text-xl">
                📷
              </div>
              <p className="text-sm font-medium text-zinc-300">
                Chưa có ảnh nào được chọn
              </p>
              <p className="text-xs text-zinc-500">
                Tải ảnh cũ hoặc ảnh chân dung lên ở cột bên trái để bắt đầu.
              </p>
            </div>
          ) : (
            <div
              className="relative max-w-full max-h-[520px] transition-transform duration-150 origin-center"
              style={{ transform: `scale(${previewZoom / 100})` }}
            >
              {showLiveCropFrame && aspectRatio ? (
                /* Khung tỷ lệ ảnh thẻ thật: cropZoom & cropOffsetY áp dụng trực quan ngay lập tức */
                <div
                  className="relative overflow-hidden rounded-lg shadow-2xl bg-zinc-950 border border-zinc-700"
                  style={{
                    height: '460px',
                    width: `${Math.round(460 * aspectRatio)}px`,
                    maxWidth: '100%',
                  }}
                >
                  <img
                    src={originalImg}
                    alt="Gốc"
                    className="w-full h-full object-cover block transition-transform duration-100"
                    style={{
                      transform: `scale(${cropZoom / 100}) translateY(${cropOffsetY}%)`,
                    }}
                  />
                  {showIcaoGuide && (
                    <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                      <div className="w-[62%] h-[74%] border-2 border-dashed border-amber-400/85 rounded-[46%] relative">
                        <div className="absolute inset-x-0 top-[42%] border-t border-cyan-400/75" />
                        <div className="absolute inset-y-0 left-1/2 border-l border-cyan-400/75" />
                        <span className="absolute -top-5 left-1/2 -translate-x-1/2 bg-zinc-950/90 text-amber-400 text-[10px] px-1.5 py-0.5 rounded whitespace-nowrap">
                          Khung định vị ICAO ({idSize})
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="relative overflow-hidden rounded-lg shadow-2xl">
                  <img
                    src={originalImg}
                    alt="Gốc"
                    className="max-h-[500px] w-auto rounded-lg object-contain block"
                    style={
                      showLiveCropFrame
                        ? { transform: `scale(${cropZoom / 100}) translateY(${cropOffsetY}%)` }
                        : undefined
                    }
                  />

                  {processedImg && (
                    <>
                      <div
                        className="absolute inset-0 overflow-hidden rounded-lg"
                        style={{ clipPath: `inset(0 0 0 ${comparePos}%)` }}
                      >
                        <img
                          src={processedImg}
                          alt="Sau xử lý"
                          className="max-h-[500px] w-full h-full object-contain block bg-zinc-950"
                        />
                      </div>

                      <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-zinc-950/80 text-[10px] text-zinc-300 pointer-events-none z-10">
                        Trước
                      </div>
                      <div className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-amber-500/90 text-[10px] font-semibold text-zinc-950 pointer-events-none z-10">
                        Sau AI
                      </div>

                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={comparePos}
                        onChange={(e) => setComparePos(Number(e.target.value))}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize z-20"
                      />
                      <div
                        className="absolute inset-y-0 w-0.5 bg-amber-400 shadow-[0_0_10px_rgba(245,158,11,0.9)] pointer-events-none z-10"
                        style={{ left: `${comparePos}%` }}
                      >
                        <div className="w-7 h-7 rounded-full bg-amber-400 text-zinc-950 font-bold text-xs flex items-center justify-center -translate-x-1/2 top-1/2 -translate-y-1/2 relative shadow-lg">
                          ⇄
                        </div>
                      </div>
                    </>
                  )}

                  {showLiveCropFrame && showIcaoGuide && (
                    <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                      <div className="w-[62%] h-[78%] border-2 border-dashed border-amber-400/80 rounded-[45%] relative">
                        <div className="absolute inset-x-0 top-[42%] border-t border-cyan-400/70" />
                        <div className="absolute inset-y-0 left-1/2 border-l border-cyan-400/70" />
                        <span className="absolute -top-5 left-1/2 -translate-x-1/2 bg-zinc-950/90 text-amber-400 text-[10px] px-1.5 py-0.5 rounded whitespace-nowrap">
                          Khung định vị ICAO ({idSize})
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {isProcessing && (
            <div className="absolute inset-0 bg-zinc-950/85 backdrop-blur-sm flex flex-col items-center justify-center gap-3 z-30 p-4 text-center">
              <div className="w-10 h-10 border-4 border-amber-500 border-t-transparent rounded-full animate-spin" />
              <div className="space-y-1">
                <p className="text-xs font-semibold text-amber-300">
                  Nano Banana đang tái tạo chi tiết... ({processingElapsedSec || 0}s)
                </p>
                <p className="text-[11px] text-zinc-400 max-w-xs">
                  {(processingElapsedSec || 0) >= 12
                    ? 'Máy chủ Render gói miễn phí có thể đang đánh thức hoặc AI đang vẽ ảnh độ nét cao, vui lòng chờ thêm chút nhé.'
                    : 'Đang nén tối ưu và gửi ảnh tới hệ thống Gemini AI.'}
                </p>
              </div>
              {onCancelProcessing && (
                <button
                  onClick={onCancelProcessing}
                  className="mt-1 px-3.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-rose-600/80 border border-zinc-700 text-xs font-medium text-zinc-200 hover:text-white transition"
                >
                  ✕ Hủy xử lý
                </button>
              )}
            </div>
          )}
        </div>

        {/* Export Bar */}
        <div className="p-4 border-t border-zinc-800 bg-zinc-950/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={exportSize}
              onChange={(e) => setExportSize(e.target.value)}
              className="bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-2 text-zinc-200"
            >
              <option value="orig">Kích thước gốc / Ảnh thẻ</option>
              <option value="10x15">Khổ in 10 x 15 cm</option>
              <option value="13x18">Khổ in 13 x 18 cm</option>
              <option value="20x30">Khổ lớn 20 x 30 cm</option>
            </select>
            <select
              value={exportUpscale}
              onChange={(e) => setExportUpscale(e.target.value)}
              className="bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-2 text-zinc-200"
            >
              <option value="1">Độ nét 1x (Chuẩn)</option>
              <option value="2">Upscale 2x HD (300 DPI)</option>
              <option value="4">Upscale 4x Ultra (600 DPI)</option>
            </select>
            <select
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value)}
              className="bg-zinc-900 border border-zinc-700 rounded-lg px-2.5 py-2 text-zinc-200"
            >
              <option value="image/png">PNG (Không nén)</option>
              <option value="image/jpeg">JPEG 98% (In Lab)</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onExportPrintSheet}
              className="px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-semibold text-zinc-100 border border-zinc-700 transition"
            >
              🖨️ Xếp trang in 10x15 / 20x30
            </button>
            <button
              onClick={onDownloadHighRes}
              className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-bold shadow-lg shadow-emerald-500/20 transition"
            >
              ⬇️ Tải Ảnh Chất Lượng Cao
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
