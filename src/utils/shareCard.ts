import { AllergenAlertItem, ProductAnalysis } from '../types/ingredient';
import { calculateSafetyBreakdown, evaluateAllergenStatus } from './analysisLogic';
import { loadImageDataUrlForExport } from './imageCompression';
import { getPackDateDisplayInfo, PackDateLabels } from './packDates';

export interface GeneratedShareCard {
  dataUrl: string;
  blob: Blob;
  filename: string;
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines) break;
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

export async function generateResultShareCard(
  product: ProductAnalysis,
  score: number,
  alerts: AllergenAlertItem[],
  dateLabels?: Partial<PackDateLabels>
): Promise<GeneratedShareCard> {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 675;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable');

  // Background
  ctx.fillStyle = '#F8FAF8';
  ctx.fillRect(0, 0, 1200, 675);

  // Top Header Strip
  ctx.fillStyle = '#047857';
  ctx.fillRect(0, 0, 1200, 88);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText('LabelSense', 48, 54);
  ctx.font = '500 20px sans-serif';
  ctx.fillStyle = '#D1FAE5';
  ctx.fillText('FSSAI Ingredient & Nutrition Report', 240, 53);

  const imageDataUrl = await loadImageDataUrlForExport(product.imageUrl, 360, 4000);

  // Main Card Container
  ctx.fillStyle = '#FFFFFF';
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(48, 122, 1104, 468, 20);
  ctx.fill();
  ctx.stroke();

  // Product Photo Box on top-left inside card
  const photoX = 112;
  const photoY = 152;
  const photoSize = 186;
  ctx.fillStyle = '#F0FDF4';
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(photoX, photoY, photoSize, photoSize, 20);
  ctx.fill();
  ctx.stroke();

  if (imageDataUrl) {
    try {
      const photoImg = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('load failed'));
        el.src = imageDataUrl;
      });
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(photoX + 2, photoY + 2, photoSize - 4, photoSize - 4, 18);
      ctx.clip();
      const iw = photoImg.naturalWidth || photoSize;
      const ih = photoImg.naturalHeight || photoSize;
      const scale = Math.max((photoSize - 4) / iw, (photoSize - 4) / ih);
      const drawW = iw * scale;
      const drawH = ih * scale;
      ctx.drawImage(
        photoImg,
        photoX + (photoSize - drawW) / 2,
        photoY + (photoSize - drawH) / 2,
        drawW,
        drawH
      );
      ctx.restore();
    } catch {
      // Fallback initials shown below if image draw throws
    }
  } else {
    ctx.fillStyle = '#047857';
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(product.brand.slice(0, 2).toUpperCase() || 'LS', photoX + photoSize / 2, photoY + photoSize / 2 + 14);
  }

  // Score Gauge below Product Photo
  const cx = 205;
  const cy = 456;
  const radius = 78;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 16;
  ctx.stroke();

  const scoreColor = score >= 75 ? '#047857' : score >= 50 ? '#D97706' : '#DC2626';
  const startAngle = -Math.PI / 2;
  const endAngle = startAngle + (Math.max(0, Math.min(100, score)) / 100) * Math.PI * 2;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, startAngle, endAngle);
  ctx.strokeStyle = scoreColor;
  ctx.lineWidth = 16;
  ctx.lineCap = 'round';
  ctx.stroke();

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 48px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(String(score), cx, cy + 12);
  ctx.fillStyle = '#64748B';
  ctx.font = '500 18px sans-serif';
  ctx.fillText('/ 100', cx, cy + 40);

  // Product Info on right
  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748B';
  ctx.font = '600 20px sans-serif';
  const metaParts = [product.brand, product.quantity, product.servingSize].filter(Boolean);
  ctx.fillText(metaParts.join('  ·  '), 360, 190);

  ctx.fillStyle = '#0F172A';
  ctx.font = 'bold 38px sans-serif';
  const titleLines = wrapLines(ctx, product.name, 735, 2);
  titleLines.forEach((line, i) => ctx.fillText(line, 360, 242 + i * 44));

  const dateInfo = getPackDateDisplayInfo(product, dateLabels);
  let cursorY = 242 + titleLines.length * 44;
  ctx.fillStyle = '#475569';
  ctx.font = '500 18px sans-serif';
  if (dateInfo.hasAny) {
    if (dateInfo.manufacturedLine) {
      ctx.fillText(dateInfo.manufacturedLine, 360, cursorY);
      cursorY += 25;
    }
    if (dateInfo.expiryLine) {
      ctx.fillText(dateInfo.expiryLine, 360, cursorY);
      cursorY += 25;
    }
  } else {
    const missingLines = wrapLines(ctx, dateInfo.emptyHint, 735, 2);
    missingLines.forEach((line) => {
      ctx.fillText(line, 360, cursorY);
      cursorY += 24;
    });
  }

  const summaryTop = cursorY + 8;
  ctx.fillStyle = '#334155';
  ctx.font = '400 21px sans-serif';
  const maxSummaryLines = titleLines.length > 1 ? 2 : 3;
  const summaryLines = wrapLines(ctx, product.summary, 735, maxSummaryLines);
  summaryLines.forEach((line, i) => ctx.fillText(line, 360, summaryTop + i * 29));

  // Breakdown badges
  const breakdown = calculateSafetyBreakdown(product.ingredients);
  const pillY = 468;
  const pills = [
    { label: `${breakdown.safe} Safe`, bg: '#ECFDF5', fg: '#047857' },
    { label: `${breakdown.caution} Caution`, bg: '#FFFBEB', fg: '#B45309' },
    { label: `${breakdown.harmful} Harmful`, bg: '#FEF2F2', fg: '#B91C1C' },
  ];
  if (breakdown.unverified > 0) {
    pills.push({ label: `${breakdown.unverified} Unverified`, bg: '#F1F5F9', fg: '#475569' });
  }
  let px = 360;
  for (const p of pills) {
    ctx.fillStyle = p.bg;
    ctx.beginPath();
    ctx.roundRect(px, pillY, pills.length > 3 ? 172 : 152, 44, 10);
    ctx.fill();
    ctx.fillStyle = p.fg;
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText(p.label, px + 16, pillY + 29);
    px += pills.length > 3 ? 186 : 168;
  }

  // Allergen summary line
  const allergenStatus = product.allergenVerification || evaluateAllergenStatus(product);
  ctx.fillStyle =
    alerts.length > 0 ? '#B91C1C' : allergenStatus.status === 'insufficient' ? '#B45309' : '#047857';
  ctx.font = '600 18px sans-serif';
  const alertLine =
    alerts.length > 0
      ? `Profile Alert: ${alerts.map((a) => a.key).join(', ')} detected`
      : allergenStatus.status === 'insufficient'
        ? 'Insufficient information to verify allergens, please check the pack.'
        : 'No allergen conflicts against active profile';
  ctx.fillText(alertLine, 360, 550);

  // Footer
  ctx.fillStyle = '#64748B';
  ctx.font = '500 18px sans-serif';
  const offSuffix = product.imageSource === 'openfoodfacts' ? '  ·  Image source: Open Food Facts' : '';
  ctx.fillText(`FSSAI License: ${product.fssaiLicense}${offSuffix}  ·  LabelSense`, 48, 632);

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png');
  });

  const slug = product.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return {
    dataUrl,
    blob,
    filename: `${slug || 'labelsense'}-card.png`,
  };
}
