export interface CompressedImageResult {
  base64: string;
  mimeType: string;
  previewDataUrl: string;
  originalBytes: number;
  compressedBytes: number;
}

export async function compressImageToJpeg(
  source: File | string,
  maxDimension = 1280,
  quality = 0.8
): Promise<CompressedImageResult> {
  const dataUrl =
    typeof source === 'string'
      ? source
      : await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('Failed to read image file'));
          reader.readAsDataURL(source);
        });

  const originalBytes =
    typeof source === 'string' ? Math.round((source.length * 3) / 4) : source.size;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image format'));
    el.src = dataUrl;
  });

  const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }
  ctx.drawImage(img, 0, 0, width, height);

  const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
  const base64 = compressedDataUrl.split(',')[1] || '';
  const compressedBytes = Math.round((base64.length * 3) / 4);

  return {
    base64,
    mimeType: 'image/jpeg',
    previewDataUrl: compressedDataUrl,
    originalBytes,
    compressedBytes,
  };
}

/**
 * Loads a local, data-URL, or CORS-enabled remote image into a JPEG data URL for PDF/canvas export.
 * Returns null gracefully on slow networks, 404s, or tainted/CORS-blocked images.
 */
export async function loadImageDataUrlForExport(
  url?: string | null,
  maxDimension = 360,
  timeoutMs = 4500
): Promise<string | null> {
  const cleanUrl = (url || '').trim();
  if (!cleanUrl || typeof window === 'undefined') return null;

  return new Promise<string | null>((resolve) => {
    let settled = false;
    const finish = (val: string | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(val);
    };

    const timer = window.setTimeout(() => finish(null), timeoutMs);
    const img = new Image();
    if (/^https?:\/\//i.test(cleanUrl)) {
      img.crossOrigin = 'anonymous';
    }
    img.referrerPolicy = 'no-referrer';

    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        if (!w || !h) {
          finish(null);
          return;
        }
        const scale = Math.min(1, maxDimension / Math.max(w, h));
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(null);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        finish(canvas.toDataURL('image/jpeg', 0.84));
      } catch {
        finish(null);
      }
    };

    img.onerror = () => finish(null);
    img.src = cleanUrl;
  });
}
