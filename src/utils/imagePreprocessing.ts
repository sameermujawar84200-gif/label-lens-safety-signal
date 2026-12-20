import { CompressedImageResult } from './imageCompression';

export interface ImagePreprocessOptions {
  grayscale?: boolean;
  contrastStretch?: boolean;
  sharpen?: boolean;
  maxDimension?: number;
  quality?: number;
}

export interface PreprocessedImageBundle {
  enhanced: CompressedImageResult;
  originalResized: CompressedImageResult;
  orientation: number;
  width: number;
  height: number;
  grayscale: boolean;
}

/**
 * Reads JPEG EXIF Orientation tag (0x0112) from binary bytes (returns 1..8, default 1).
 */
export function parseJpegExifOrientation(buffer: ArrayBuffer): number {
  const view = new DataView(buffer);
  if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) {
    return 1;
  }

  let offset = 2;
  const length = view.byteLength;

  while (offset + 4 <= length) {
    const marker = view.getUint16(offset, false);
    offset += 2;

    if (marker === 0xffe1) {
      if (offset + 8 > length) return 1;
      const exifHeader = view.getUint32(offset + 2, false);
      if (exifHeader !== 0x45786966) {
        return 1;
      }

      const tiffStart = offset + 8;
      if (tiffStart + 8 > length) return 1;

      const little = view.getUint16(tiffStart, false) === 0x4949;
      if (view.getUint16(tiffStart + 2, little) !== 0x002a) {
        return 1;
      }

      const firstIfdOffset = view.getUint32(tiffStart + 4, little);
      const ifdStart = tiffStart + firstIfdOffset;
      if (ifdStart + 2 > length) return 1;

      const entries = view.getUint16(ifdStart, little);
      for (let i = 0; i < entries; i++) {
        const entryOffset = ifdStart + 2 + i * 12;
        if (entryOffset + 12 > length) break;
        const tag = view.getUint16(entryOffset, little);
        if (tag === 0x0112) {
          const val = view.getUint16(entryOffset + 8, little);
          return val >= 1 && val <= 8 ? val : 1;
        }
      }
      return 1;
    }

    if ((marker & 0xff00) !== 0xff00) {
      break;
    }
    if (marker === 0xffda || marker === 0xffd9) {
      break;
    }
    if (offset + 2 > length) break;
    const segmentSize = view.getUint16(offset, false);
    if (segmentSize < 2) break;
    offset += segmentSize;
  }

  return 1;
}

export function getOrientedDimensions(
  orientation: number,
  width: number,
  height: number
): { width: number; height: number } {
  if (orientation >= 5 && orientation <= 8) {
    return { width: height, height: width };
  }
  return { width, height };
}

export function applyExifCanvasTransform(
  ctx: CanvasRenderingContext2D,
  orientation: number,
  drawW: number,
  drawH: number
): void {
  switch (orientation) {
    case 2:
      ctx.transform(-1, 0, 0, 1, drawW, 0);
      break;
    case 3:
      ctx.transform(-1, 0, 0, -1, drawW, drawH);
      break;
    case 4:
      ctx.transform(1, 0, 0, -1, 0, drawH);
      break;
    case 5:
      ctx.transform(0, 1, 1, 0, 0, 0);
      break;
    case 6:
      ctx.transform(0, 1, -1, 0, drawH, 0);
      break;
    case 7:
      ctx.transform(0, -1, -1, 0, drawH, drawW);
      break;
    case 8:
      ctx.transform(0, -1, 1, 0, 0, drawW);
      break;
    default:
      break;
  }
}

/**
 * Percentile-based linear contrast stretch across RGB channels (1st-99th percentile).
 */
export function applyContrastStretch(data: Uint8ClampedArray): void {
  const hist = new Uint32Array(256);
  const pixelCount = data.length / 4;
  if (pixelCount === 0) return;

  for (let i = 0; i < data.length; i += 4) {
    const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    hist[Math.min(255, Math.max(0, lum))] += 1;
  }

  const lowTarget = Math.max(1, Math.floor(pixelCount * 0.01));
  const highTarget = Math.min(pixelCount - 1, Math.ceil(pixelCount * 0.99));

  let acc = 0;
  let minLum = 0;
  for (let i = 0; i < 256; i++) {
    acc += hist[i];
    if (acc >= lowTarget) {
      minLum = i;
      break;
    }
  }

  acc = 0;
  let maxLum = 255;
  for (let i = 0; i < 256; i++) {
    acc += hist[i];
    if (acc >= highTarget) {
      maxLum = i;
      break;
    }
  }

  const range = maxLum - minLum;
  if (range < 12 || (minLum <= 4 && maxLum >= 250)) {
    return;
  }

  const scale = 255 / range;
  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.min(255, Math.max(0, Math.round((data[i] - minLum) * scale)));
    data[i + 1] = Math.min(255, Math.max(0, Math.round((data[i + 1] - minLum) * scale)));
    data[i + 2] = Math.min(255, Math.max(0, Math.round((data[i + 2] - minLum) * scale)));
  }
}

export function applyGrayscale(data: Uint8ClampedArray): void {
  for (let i = 0; i < data.length; i += 4) {
    const gray = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    data[i] = gray;
    data[i + 1] = gray;
    data[i + 2] = gray;
  }
}

/**
 * Light 3x3 unsharp kernel to crisp small printed ingredient lettering without amplifying noise excessively.
 */
export function applyLightSharpen(data: Uint8ClampedArray, width: number, height: number): void {
  if (width < 3 || height < 3) return;
  const copy = new Uint8ClampedArray(data);
  const centerWeight = 2.4;
  const sideWeight = -0.35;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4;
      const top = idx - width * 4;
      const bottom = idx + width * 4;
      const left = idx - 4;
      const right = idx + 4;

      for (let c = 0; c < 3; c++) {
        const val =
          copy[idx + c] * centerWeight +
          (copy[top + c] + copy[bottom + c] + copy[left + c] + copy[right + c]) * sideWeight;
        data[idx + c] = val < 0 ? 0 : val > 255 ? 255 : Math.round(val);
      }
    }
  }
}

async function sourceToBlobAndBytes(source: File | string): Promise<{
  blob: Blob;
  buffer: ArrayBuffer;
  originalBytes: number;
}> {
  if (typeof source !== 'string') {
    const buffer = await source.arrayBuffer();
    return {
      blob: source,
      buffer,
      originalBytes: source.size,
    };
  }

  const res = await fetch(source);
  const blob = await res.blob();
  const buffer = await blob.arrayBuffer();
  return {
    blob,
    buffer,
    originalBytes: buffer.byteLength || Math.round((source.length * 3) / 4),
  };
}

function canvasToCompressedResult(
  canvas: HTMLCanvasElement,
  quality: number,
  originalBytes: number
): CompressedImageResult {
  const previewDataUrl = canvas.toDataURL('image/jpeg', quality);
  const base64 = previewDataUrl.split(',')[1] || '';
  return {
    base64,
    mimeType: 'image/jpeg',
    previewDataUrl,
    originalBytes,
    compressedBytes: Math.round((base64.length * 3) / 4),
  };
}

/**
 * Full canvas preprocessing pipeline for food label photos:
 * 1. Parse JPEG EXIF orientation and normalize upright rotation.
 * 2. Resize proportionally up to maxDimension (default 1600px).
 * 3. Build an original resized JPEG (fallback if OCR struggles) plus an enhanced canvas:
 *    - Optional grayscale conversion
 *    - Contrast stretch (1%-99% luminance)
 *    - Light sharpening filter
 */
export async function preprocessLabelImage(
  source: File | string,
  options: ImagePreprocessOptions = {}
): Promise<PreprocessedImageBundle> {
  const maxDimension = options.maxDimension ?? 1600;
  const quality = options.quality ?? 0.86;
  const grayscale = Boolean(options.grayscale);
  const contrastStretch = options.contrastStretch !== false;
  const sharpen = options.sharpen !== false;

  const { blob, buffer, originalBytes } = await sourceToBlobAndBytes(source);
  const orientation = parseJpegExifOrientation(buffer);

  let bitmap: ImageBitmap | null = null;
  let imgEl: HTMLImageElement | null = null;
  let usedRawBitmapOrientation = false;

  if (typeof createImageBitmap === 'function') {
    try {
      bitmap = await createImageBitmap(blob, { imageOrientation: 'none' });
      usedRawBitmapOrientation = true;
    } catch {
      bitmap = null;
    }
  }

  if (!bitmap) {
    const objectUrl = URL.createObjectURL(blob);
    try {
      imgEl = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Invalid image format'));
        el.src = objectUrl;
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  const rawW = bitmap ? bitmap.width : imgEl!.naturalWidth || imgEl!.width || 1;
  const rawH = bitmap ? bitmap.height : imgEl!.naturalHeight || imgEl!.height || 1;
  const effectiveOrientation = usedRawBitmapOrientation ? orientation : 1;

  const oriented = getOrientedDimensions(effectiveOrientation, rawW, rawH);
  const scale = Math.min(1, maxDimension / Math.max(oriented.width, oriented.height));
  const outW = Math.max(1, Math.round(oriented.width * scale));
  const outH = Math.max(1, Math.round(oriented.height * scale));
  const drawW = Math.max(1, Math.round(rawW * scale));
  const drawH = Math.max(1, Math.round(rawH * scale));

  const originalCanvas = document.createElement('canvas');
  originalCanvas.width = outW;
  originalCanvas.height = outH;
  const origCtx = originalCanvas.getContext('2d');
  if (!origCtx) {
    if (bitmap) bitmap.close();
    throw new Error('Canvas 2D context unavailable');
  }

  origCtx.save();
  if (effectiveOrientation !== 1) {
    applyExifCanvasTransform(origCtx, effectiveOrientation, drawW, drawH);
  }
  origCtx.drawImage(bitmap || imgEl!, 0, 0, drawW, drawH);
  origCtx.restore();

  if (bitmap) {
    bitmap.close();
  }

  const originalResized = canvasToCompressedResult(originalCanvas, quality, originalBytes);

  const enhancedCanvas = document.createElement('canvas');
  enhancedCanvas.width = outW;
  enhancedCanvas.height = outH;
  const enhCtx = enhancedCanvas.getContext('2d');
  if (!enhCtx) {
    return {
      enhanced: originalResized,
      originalResized,
      orientation,
      width: outW,
      height: outH,
      grayscale,
    };
  }

  enhCtx.drawImage(originalCanvas, 0, 0);
  const imageData = enhCtx.getImageData(0, 0, outW, outH);

  if (grayscale) {
    applyGrayscale(imageData.data);
  }
  if (contrastStretch) {
    applyContrastStretch(imageData.data);
  }
  if (sharpen) {
    applyLightSharpen(imageData.data, outW, outH);
  }

  enhCtx.putImageData(imageData, 0, 0);
  const enhanced = canvasToCompressedResult(enhancedCanvas, quality, originalBytes);

  return {
    enhanced,
    originalResized,
    orientation,
    width: outW,
    height: outH,
    grayscale,
  };
}
