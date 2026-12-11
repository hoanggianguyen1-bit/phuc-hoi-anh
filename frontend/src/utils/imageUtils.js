export const ID_SIZE_RATIOS = {
  '2x3': 2 / 3,
  '3x4': 3 / 4,
  '4x6': 4 / 6,
  '3.5x4.5': 3.5 / 4.5,
  '5x5': 1,
  free: null,
};

export const ID_CARD_300DPI = {
  '2x3': [236, 354],
  '3x4': [354, 472],
  '4x6': [472, 709],
  '3.5x4.5': [413, 531],
  '5x5': [591, 591],
  free: [354, 472],
};

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Không thể tải dữ liệu ảnh.'));
    img.src = src;
  });
}

export async function rotateDataUrl(dataUrl, deg) {
  const img = await loadImage(dataUrl);
  const canvas = document.createElement('canvas');
  canvas.width = img.height;
  canvas.height = img.width;
  const ctx = canvas.getContext('2d');
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((deg * Math.PI) / 180);
  ctx.drawImage(img, -img.width / 2, -img.height / 2);
  return {
    dataUrl: canvas.toDataURL('image/png'),
    width: canvas.width,
    height: canvas.height,
  };
}

export async function getCroppedSource(dataUrl, { mode, idSize, cropZoom, cropOffsetY }) {
  if (!dataUrl || mode !== 'idphoto') return dataUrl;
  const needsCrop = idSize !== 'free' || cropZoom !== 100 || cropOffsetY !== 0;
  if (!needsCrop) return dataUrl;

  const img = await loadImage(dataUrl);
  const targetRatio = ID_SIZE_RATIOS[idSize] || img.width / img.height;

  let srcW = img.width;
  let srcH = img.height;
  if (srcW / srcH > targetRatio) {
    srcW = srcH * targetRatio;
  } else {
    srcH = srcW / targetRatio;
  }

  const scale = Math.max(1, cropZoom / 100);
  const cropW = srcW / scale;
  const cropH = srcH / scale;
  const sx = (img.width - cropW) / 2;
  const maxOffsetY = (img.height - cropH) / 2;
  const centeredY = maxOffsetY;
  // Đồng bộ hướng dịch dọc với preview CSS translateY(cropOffsetY%)
  const sy = Math.max(0, Math.min(img.height - cropH, centeredY - (cropOffsetY / 100) * img.height));

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(cropW));
  canvas.height = Math.max(1, Math.round(cropH));
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.92);
}

// Nén & giới hạn độ phân giải hợp lý trước khi gửi lên Backend/Gemini để tránh lỗi 413 Payload Too Large
export async function prepareImageForApi(dataUrl, { maxDimension = 2048, quality = 0.9 } = {}) {
  if (!dataUrl) return dataUrl;
  const img = await loadImage(dataUrl);

  let targetW = img.width;
  let targetH = img.height;
  const longest = Math.max(targetW, targetH);

  if (longest > maxDimension) {
    const ratio = maxDimension / longest;
    targetW = Math.max(1, Math.round(targetW * ratio));
    targetH = Math.max(1, Math.round(targetH * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetW, targetH);

  return canvas.toDataURL('image/jpeg', quality);
}

// Vẽ ảnh theo chế độ object-fit: cover để không bao giờ bị kéo dãn/méo mặt khi xuất khổ in
export function drawImageCover(ctx, img, dx, dy, dWidth, dHeight) {
  const imgRatio = img.width / img.height;
  const targetRatio = dWidth / dHeight;

  let sx = 0;
  let sy = 0;
  let sWidth = img.width;
  let sHeight = img.height;

  if (imgRatio > targetRatio) {
    sWidth = img.height * targetRatio;
    sx = (img.width - sWidth) / 2;
  } else {
    sHeight = img.width / targetRatio;
    sy = (img.height - sHeight) / 2;
  }

  ctx.drawImage(img, sx, sy, sWidth, sHeight, dx, dy, dWidth, dHeight);
}

export async function downloadHighResImage({ targetDataUrl, exportSize, exportUpscale, exportFormat }) {
  const scale = parseInt(exportUpscale, 10) || 1;
  const img = await loadImage(targetDataUrl);

  let w = img.width * scale;
  let h = img.height * scale;
  const dpiFactor = scale >= 4 ? 2 : 1; // 300 DPI chuẩn hoặc 600 DPI ở 4x

  if (exportSize === '20x30') {
    w = 2362 * dpiFactor;
    h = 3543 * dpiFactor;
  } else if (exportSize === '13x18') {
    w = 1535 * dpiFactor;
    h = 2126 * dpiFactor;
  } else if (exportSize === '10x15') {
    w = 1181 * dpiFactor;
    h = 1772 * dpiFactor;
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w);
  canvas.height = Math.round(h);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.filter = scale > 1 ? 'contrast(1.03) saturate(1.02)' : 'none';

  if (exportSize === 'orig') {
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  } else {
    drawImageCover(ctx, img, 0, 0, canvas.width, canvas.height);
  }

  const link = document.createElement('a');
  const ext = exportFormat === 'image/png' ? 'png' : 'jpg';
  link.download = `Studio-AI-${exportSize}-${scale}x.${ext}`;
  link.href = canvas.toDataURL(exportFormat, 0.98);
  link.click();
}

export async function exportIdPrintSheet({ targetDataUrl, exportSize, idSize }) {
  const sheetSize = exportSize === '20x30' ? '20x30' : '10x15';
  const [cardW, cardH] = ID_CARD_300DPI[idSize] || [354, 472];
  const img = await loadImage(targetDataUrl);

  const canvas = document.createElement('canvas');
  canvas.width = sheetSize === '20x30' ? 2362 : 1181;
  canvas.height = sheetSize === '20x30' ? 3543 : 1772;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const gap = 24;
  const cols = Math.max(1, Math.floor((canvas.width - gap) / (cardW + gap)));
  const rows = Math.max(1, Math.floor((canvas.height - gap) / (cardH + gap)));
  const startX = (canvas.width - (cols * cardW + (cols - 1) * gap)) / 2;
  const startY = (canvas.height - (rows * cardH + (rows - 1) * gap)) / 2;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = startX + c * (cardW + gap);
      const y = startY + r * (cardH + gap);
      drawImageCover(ctx, img, x, y, cardW, cardH);
      ctx.strokeStyle = '#d4d4d8';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, cardW, cardH);
    }
  }

  const link = document.createElement('a');
  link.download = `Trang-In-Anh-The-${idSize}-${sheetSize}cm-300DPI.jpg`;
  link.href = canvas.toDataURL('image/jpeg', 0.98);
  link.click();
}
