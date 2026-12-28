function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('圖片載入失敗'));
    img.src = src;
  });
}

/**
 * Encodes a canvas into a compact WebP (or JPEG fallback on older browsers)
 * so 100+ exam question crops stay lightweight and sync reliably.
 */
export function encodeCanvasCompact(canvas: HTMLCanvasElement, quality = 0.72): string {
  try {
    const webp = canvas.toDataURL('image/webp', quality);
    if (webp.startsWith('data:image/webp')) {
      return webp;
    }
  } catch {
    // fallback to jpeg
  }
  return canvas.toDataURL('image/jpeg', Math.min(0.7, quality));
}

/**
 * Vertically stitches two or more images (e.g. a cross-page question stem + diagram)
 * into a single clean compressed image with a subtle divider line between pages.
 */
export async function stitchImagesVertically(
  dataUrls: string[],
  maxWidth = 860
): Promise<string> {
  const valid = dataUrls.filter(Boolean);
  if (valid.length === 0) return '';
  if (valid.length === 1) return valid[0];

  const imgs = await Promise.all(valid.map(loadImage));
  const targetWidth = Math.min(
    maxWidth,
    Math.max(...imgs.map((img) => img.naturalWidth || img.width || 600))
  );

  const dividerH = 14;
  const scaledHeights = imgs.map((img) => {
    const w = img.naturalWidth || img.width || targetWidth;
    const h = img.naturalHeight || img.height || 200;
    return Math.round((h * targetWidth) / w);
  });

  const totalHeight =
    scaledHeights.reduce((sum, h) => sum + h, 0) + dividerH * (imgs.length - 1);

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = totalHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  let y = 0;
  imgs.forEach((img, idx) => {
    const h = scaledHeights[idx];
    ctx.drawImage(img, 0, y, targetWidth, h);
    y += h;
    if (idx < imgs.length - 1) {
      ctx.save();
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(16, y + dividerH / 2);
      ctx.lineTo(targetWidth - 16, y + dividerH / 2);
      ctx.stroke();
      ctx.restore();
      y += dividerH;
    }
  });

  const outUrl = encodeCanvasCompact(canvas, 0.72);
  canvas.width = 0;
  canvas.height = 0;
  return outUrl;
}

/**
 * Compresses a user-selected image File to a compact data URL (maxWidth=860).
 */
export function compressImageFile(file: File, maxWidth = 860): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('讀取圖片失敗'));
    reader.onload = async (ev) => {
      try {
        const img = await loadImage(String(ev.target?.result || ''));
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const scale = w > maxWidth ? maxWidth / w : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(w * scale);
        canvas.height = Math.round(h * scale);
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const outUrl = encodeCanvasCompact(canvas, 0.7);
        canvas.width = 0;
        canvas.height = 0;
        resolve(outUrl);
      } catch (err) {
        reject(err);
      }
    };
    reader.readAsDataURL(file);
  });
}
