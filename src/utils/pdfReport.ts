import { jsPDF } from 'jspdf';
import {
  AllergenAlertItem,
  ExplainableScoreResult,
  ProductAnalysis,
  UserProfilePreferences,
} from '../types/ingredient';

import { evaluateAllergenStatus } from './analysisLogic';
import { loadImageDataUrlForExport } from './imageCompression';
import { verifyOpenFoodFactsData } from './indianVerification';
import {
  CORE_NUTRITION_KEYS,
  formatNutrientDisplay,
  normalizeNutritionMetrics,
  NOT_AVAILABLE_LABEL,
} from './nutritionNormalization';
import { getPackDateDisplayInfo, toPdfSafeDateText } from './packDates';
import type { MultiComparisonResult } from './phase3Logic';
import { SCORE_ESTIMATE_DISCLAIMER } from './score';

export interface ProductPdfOptions {
  comparison?: MultiComparisonResult;
  comparedProducts?: ProductAnalysis[];
}

export async function downloadProductPdfReport(
  product: ProductAnalysis,
  scoreResult: ExplainableScoreResult,
  alerts: AllergenAlertItem[],
  options: ProductPdfOptions = {}
): Promise<void> {
  const imageDataUrl = await loadImageDataUrlForExport(product.imageUrl, 360, 4500);
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const maxWidth = pageWidth - margin * 2;
  let y = 16;

  const ensureSpace = (needed: number) => {
    if (y + needed > 276) {
      doc.addPage();
      y = 18;
    }
  };

  // Top Header Strip
  doc.setFillColor(4, 120, 87);
  doc.rect(0, 0, pageWidth, 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  doc.text('LabelSense — Food Ingredient & FSSAI Report', margin, 11);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Generated: ${new Date().toLocaleDateString()} | FSSAI Lic: ${product.fssaiLicense || 'Not verified'} | Goal: ${scoreResult.goal} | Confidence: ${scoreResult.adjustedConfidence}`,
    margin,
    18
  );

  y = 31;
  const imgSize = 26;
  const textX = margin + imgSize + 5;
  const titleWidth = maxWidth - imgSize - 39;

  // Product Thumbnail Card
  doc.setFillColor(241, 248, 244);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, y - 2, imgSize, imgSize, 2, 2, 'FD');
  if (imageDataUrl) {
    try {
      doc.addImage(imageDataUrl, 'JPEG', margin + 0.5, y - 1.5, imgSize - 1, imgSize - 1);
    } catch {
      doc.setTextColor(4, 120, 87);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text('PRODUCT', margin + imgSize / 2, y + imgSize / 2 - 1, { align: 'center' });
    }
  } else {
    doc.setTextColor(4, 120, 87);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('NO PHOTO', margin + imgSize / 2, y + imgSize / 2 - 1, { align: 'center' });
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14.5);
  const titleLines = doc.splitTextToSize(product.name, titleWidth);
  doc.text(titleLines, textX, y + 3);

  // Score Box on top right
  const scoreColor: [number, number, number] =
    scoreResult.score >= 75
      ? [4, 120, 87]
      : scoreResult.score >= 50
        ? [180, 83, 9]
        : [185, 28, 28];
  doc.setDrawColor(...scoreColor);
  doc.setLineWidth(0.7);
  doc.roundedRect(pageWidth - margin - 32, y - 2, 32, 19, 2, 2);
  doc.setTextColor(...scoreColor);
  doc.setFontSize(15);
  doc.setFont('helvetica', 'bold');
  doc.text(`${scoreResult.score}/100`, pageWidth - margin - 16, y + 7, { align: 'center' });
  doc.setFontSize(6.5);
  doc.text('ESTIMATE SCORE', pageWidth - margin - 16, y + 13, { align: 'center' });

  const metaY = y + Math.max(10, titleLines.length * 6.5) + 2;
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  const qtyText = product.quantity ? `  |  Net: ${product.quantity}` : '';
  const metaLines = doc.splitTextToSize(
    `${product.brand}  |  ${product.category}${qtyText}  |  Serving: ${product.servingSize}`,
    maxWidth - imgSize - 6
  );
  doc.text(metaLines, textX, metaY);

  y = Math.max(y + imgSize + 4, metaY + metaLines.length * 4.5 + 3);

  const dateInfo = getPackDateDisplayInfo(product);
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  if (dateInfo.hasAny) {
    if (dateInfo.manufacturedLine) {
      doc.text(toPdfSafeDateText(dateInfo.manufacturedLine), margin, y);
      y += 4.5;
    }
    if (dateInfo.expiryLine) {
      doc.text(toPdfSafeDateText(dateInfo.expiryLine), margin, y);
      y += 4.5;
    }
    y += 1.5;
  } else {
    const emptyDateLines = doc.splitTextToSize(dateInfo.emptyHint, maxWidth);
    doc.text(emptyDateLines, margin, y);
    y += emptyDateLines.length * 4.5 + 1.5;
  }

  doc.setTextColor(30, 41, 59);
  doc.setFontSize(9.5);
  const summaryLines = doc.splitTextToSize(product.summary, maxWidth);
  doc.text(summaryLines, margin, y);
  y += summaryLines.length * 4.8 + 4;

  // 1. Verification Status (Indian Food & Open Food Facts Cross-Check)
  const verification = product.offVerification || verifyOpenFoodFactsData(product);
  ensureSpace(26);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(margin, y, maxWidth, 10 + verification.checks.length * 4.8, 2, 2, 'FD');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(
    `Verification Status: ${verification.overallStatus} (${verification.isIndianProduct ? 'Indian Market Product' : 'Market Origin Unconfirmed'})`,
    margin + 3,
    y + 5.5
  );
  doc.setFontSize(8);
  let vy = y + 10;
  for (const check of verification.checks) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(
      check.status === 'Verified' ? 4 : 146,
      check.status === 'Verified' ? 120 : 64,
      check.status === 'Verified' ? 87 : 14
    );
    doc.text(`[${check.status}]`, margin + 3, vy);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    const line = `${check.label}: ${check.detail}`;
    doc.text(doc.splitTextToSize(line, maxWidth - 28)[0], margin + 24, vy);
    vy += 4.6;
  }
  y += 14 + verification.checks.length * 4.8;

  // 2. Detected Allergens Section (separate from health score)
  const allergenStatus = product.allergenVerification || evaluateAllergenStatus(product);
  ensureSpace(22);
  if (alerts.length > 0) {
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(220, 38, 38);
    doc.roundedRect(margin, y, maxWidth, 12 + alerts.length * 5, 2, 2, 'FD');
    doc.setTextColor(153, 27, 27);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('Detected Allergens & Diet Conflicts (Separate from Score):', margin + 3, y + 5.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    alerts.forEach((a, idx) => {
      const hidden = a.hiddenMatches?.length ? ` (${a.hiddenMatches.join(', ')})` : '';
      doc.text(
        `- ${a.key}: ${a.matchedIngredients.join(', ')}${hidden}`.slice(0, 98),
        margin + 3,
        y + 10.5 + idx * 4.8
      );
    });
    y += 16 + alerts.length * 5;
  }

  if (allergenStatus.status === 'insufficient') {
    ensureSpace(14);
    doc.setFillColor(255, 251, 235);
    doc.setDrawColor(217, 119, 6);
    doc.roundedRect(margin, y, maxWidth, 11, 2, 2, 'FD');
    doc.setTextColor(146, 64, 14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.text(
      'Insufficient information to verify allergens, please check the pack.',
      margin + 3,
      y + 6.8
    );
    y += 15;
  } else if (alerts.length === 0) {
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(16, 185, 129);
    doc.roundedRect(margin, y, maxWidth, 9.5, 2, 2, 'FD');
    doc.setTextColor(6, 95, 70);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.text('No conflicts found with your saved allergy or diet profile.', margin + 3, y + 6);
    y += 13.5;
  }

  // 3. Explainable Score Breakdown & Missing Information
  ensureSpace(26);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Explainable Score Breakdown & Evidence', margin, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  const scoreNoteLines = doc.splitTextToSize(
    scoreResult.disclaimerNote || SCORE_ESTIMATE_DISCLAIMER,
    maxWidth
  );
  doc.text(scoreNoteLines, margin, y);
  y += scoreNoteLines.length * 4 + 2;

  for (const item of [...scoreResult.loweredBy, ...scoreResult.raisedBy].slice(0, 14)) {
    const sign = item.delta > 0 ? `+${item.delta}` : `${item.delta}`;
    const lineText = `${sign}  ${item.label}: ${item.reason}${item.evidence ? ` [Evidence: ${item.evidence}]` : ''}`;
    const wrapped = doc.splitTextToSize(lineText, maxWidth - 4);
    ensureSpace(wrapped.length * 4 + 2);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(item.delta > 0 ? 4 : 153, item.delta > 0 ? 120 : 27, item.delta > 0 ? 87 : 27);
    doc.text(wrapped, margin + 2, y + 2);
    y += wrapped.length * 4 + 1.5;
  }

  if (scoreResult.missingInformation && scoreResult.missingInformation.length > 0) {
    ensureSpace(16);
    y += 2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(146, 64, 14);
    doc.text(`Missing information (Confidence: ${scoreResult.adjustedConfidence}):`, margin, y + 2);
    y += 5.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120, 53, 15);
    for (const info of scoreResult.missingInformation) {
      const mLines = doc.splitTextToSize(`- ${info}`, maxWidth - 4);
      ensureSpace(mLines.length * 4 + 1);
      doc.text(mLines, margin + 2, y);
      y += mLines.length * 3.9 + 1;
    }
  }

  y += 5;

  // 4. Nutrition Table (Per 100 g + Per Serving)
  const normalized = normalizeNutritionMetrics(product.nutrition, {
    servingSize: product.servingSize,
    basis: product.nutritionBasis,
    analysisSource: product.analysisSource,
  });

  ensureSpace(26);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(`Nutrition Table (Normalized per 100 ${normalized.servingUnit} & per Serving)`, margin, y);
  y += 5;

  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, maxWidth, 7, 'F');
  doc.setFontSize(8.2);
  doc.text('Nutrient', margin + 2, y + 4.8);
  doc.text(`Per 100 ${normalized.servingUnit}`, margin + 52, y + 4.8);
  doc.text('Per Serving', margin + 98, y + 4.8);
  doc.text('% Daily', margin + 142, y + 4.8);
  doc.text('Status', margin + 162, y + 4.8);
  y += 8;

  doc.setFont('helvetica', 'normal');
  for (const m of normalized.metrics) {
    ensureSpace(7);
    const pct =
      m.missingOnPack || m.perServingValue === null || m.perServingValue === undefined || m.dailyLimit <= 0
        ? '—'
        : `${Math.round((m.perServingValue / m.dailyLimit) * 100)}%`;
    doc.setFontSize(8);
    doc.setTextColor(30, 41, 59);
    doc.text(m.label, margin + 2, y + 4);
    doc.text(
      formatNutrientDisplay(m.per100gValue, m.unit, m.missingOnPack),
      margin + 52,
      y + 4
    );
    doc.text(
      formatNutrientDisplay(m.perServingValue, m.unit, m.missingOnPack),
      margin + 98,
      y + 4
    );
    doc.text(pct, margin + 142, y + 4);
    doc.text(m.missingOnPack ? 'MISSING' : m.status.toUpperCase(), margin + 162, y + 4);
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + 5.5, pageWidth - margin, y + 5.5);
    y += 6.5;
  }

  // 5. Full Ingredient List text
  if (product.rawIngredientsText) {
    y += 5;
    ensureSpace(16);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text('Full Ingredient List (from label)', margin, y);
    y += 4.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    const rawLines = doc.splitTextToSize(product.rawIngredientsText, maxWidth);
    ensureSpace(rawLines.length * 3.8 + 4);
    doc.text(rawLines, margin, y);
    y += rawLines.length * 3.8 + 4;
  }

  // 6. Ingredient Explanations & Source References
  ensureSpace(24);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Ingredient Explanations & Source References', margin, y);
  y += 5;

  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, maxWidth, 7, 'F');
  doc.setFontSize(8.2);
  doc.text('Ingredient / INS', margin + 2, y + 4.8);
  doc.text('Safety', margin + 62, y + 4.8);
  doc.text('Explanation, Source & Match Confidence', margin + 86, y + 4.8);
  y += 9;

  for (const ing of product.ingredients) {
    const nameStr = ing.insNumber ? `${ing.name} (${ing.insNumber})` : ing.name;
    const nameLines = doc.splitTextToSize(nameStr, 56);
    const sourceMeta = [
      ing.sourceReference || ing.sourceTag ? `Source: ${ing.sourceReference || ing.sourceTag}` : '',
      ing.lastReviewed ? `Reviewed: ${ing.lastReviewed}` : '',
      typeof ing.matchConfidence === 'number'
        ? `Match: ${Math.round(ing.matchConfidence * 100)}%`
        : '',
    ]
      .filter(Boolean)
      .join(' | ');
    const fullNote = sourceMeta
      ? `${ing.explanation || ing.role} [${sourceMeta}]`
      : ing.explanation || ing.role;
    const noteLines = doc.splitTextToSize(fullNote, maxWidth - 88);
    const rowHeight = Math.max(nameLines.length, noteLines.length) * 4.1 + 3;
    ensureSpace(rowHeight + 2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(nameLines, margin + 2, y + 3);

    const badgeColor: [number, number, number] =
      ing.safetyLevel === 'safe'
        ? [4, 120, 87]
        : ing.safetyLevel === 'caution'
          ? [180, 83, 9]
          : ing.safetyLevel === 'unverified'
            ? [100, 116, 139]
            : [185, 28, 28];
    doc.setTextColor(...badgeColor);
    doc.text(
      ing.safetyLevel === 'unverified' ? 'UNVERIFIED' : ing.safetyLevel.toUpperCase(),
      margin + 62,
      y + 3
    );

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(noteLines, margin + 86, y + 3);

    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + rowHeight, pageWidth - margin, y + rowHeight);
    y += rowHeight + 1.8;
  }

  // 7. Uncertain Ingredients Section
  const uncertain = product.ingredients.filter((i) => i.safetyLevel === 'unverified');
  if (uncertain.length > 0) {
    y += 4;
    ensureSpace(18);
    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text('Ingredients That Need Further Checking (Unverified)', margin, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    for (const u of uncertain) {
      const reason = u.unverifiedReason || 'No confident match found in local FSSAI database.';
      const uLines = doc.splitTextToSize(`- ${u.name}: ${reason}`, maxWidth - 4);
      ensureSpace(uLines.length * 4 + 1);
      doc.text(uLines, margin + 2, y);
      y += uLines.length * 4 + 1;
    }
  }

  // 8. Comparison Results (if passed)
  if (options.comparison && options.comparedProducts && options.comparedProducts.length >= 2) {
    y += 5;
    ensureSpace(22);
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Product Comparison Summary', margin, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(30, 41, 59);
    const recLines = doc.splitTextToSize(options.comparison.recommendationReason, maxWidth);
    doc.text(recLines, margin, y);
    y += recLines.length * 4.2 + 2;
    for (const bullet of options.comparison.differenceBullets) {
      const bLines = doc.splitTextToSize(`- ${bullet}`, maxWidth - 4);
      ensureSpace(bLines.length * 4 + 1);
      doc.text(bLines, margin + 2, y);
      y += bLines.length * 4 + 1;
    }
  }

  // 9. Data-Source References
  y += 5;
  ensureSpace(22);
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Data-Source References', margin, y);
  y += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  const refs = [
    '- Local FSSAI Additive Index (202 curated entries with INS codes, safety ratings, and review dates).',
    '- WHO / EFSA international additive safety evaluations cited per ingredient where applicable.',
    verification.usedOpenFoodFacts
      ? '- Open Food Facts (world.openfoodfacts.org) — crowd-sourced product data; cross-check against pack.'
      : '- Label photo / manual text extracted via LabelSense OCR pipeline.',
  ];
  for (const ref of refs) {
    const rLines = doc.splitTextToSize(ref, maxWidth);
    ensureSpace(rLines.length * 3.8 + 1);
    doc.text(rLines, margin, y);
    y += rLines.length * 3.8 + 0.8;
  }

  // 10. Disclaimer Footer
  ensureSpace(18);
  y += 3;
  doc.setDrawColor(203, 213, 225);
  doc.line(margin, y, pageWidth - margin, y);
  y += 4;
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  const disclaimer = `${SCORE_ESTIMATE_DISCLAIMER} Always inspect physical packaging for severe allergies, verify FSSAI licence status on FoSCoS if unsure, and consult a healthcare professional for medical nutrition advice.`;
  doc.text(doc.splitTextToSize(disclaimer, maxWidth), margin, y);

  const safeSlug = product.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  doc.save(`${safeSlug || 'labelsense'}-report.pdf`);
}

export async function downloadComparisonPdfReport(
  products: ProductAnalysis[],
  comparison: MultiComparisonResult,
  profile?: UserProfilePreferences
): Promise<void> {
  if (products.length < 2) return;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const maxWidth = pageWidth - margin * 2;
  let y = 16;

  const ensureSpace = (needed: number) => {
    if (y + needed > 276) {
      doc.addPage();
      y = 18;
    }
  };

  doc.setFillColor(4, 120, 87);
  doc.rect(0, 0, pageWidth, 22, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('LabelSense — Side-by-Side Comparison Report', margin, 10.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(
    `Generated: ${new Date().toLocaleDateString()} | Goal: ${profile?.healthGoal || 'balanced'} | Allergies: ${profile?.allergies?.join(', ') || 'None'}`,
    margin,
    17
  );

  y = 30;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Recommendation for Your Profile & Goal', margin, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  const recLines = doc.splitTextToSize(comparison.recommendationReason, maxWidth);
  doc.text(recLines, margin, y);
  y += recLines.length * 4.6 + 4;

  // Per-100 g Comparison Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Per-100 g Nutrition Comparison', margin, y);
  y += 5;

  const colW = (maxWidth - 36) / products.length;
  doc.setFillColor(241, 245, 249);
  doc.rect(margin, y, maxWidth, 8, 'F');
  doc.setFontSize(8);
  doc.text('Metric (per 100g)', margin + 2, y + 5);
  products.forEach((p, idx) => {
    doc.text(p.name.slice(0, 18), margin + 36 + idx * colW + 1, y + 5);
  });
  y += 9;

  doc.setFont('helvetica', 'normal');
  const labelMap: Record<string, { label: string; unit: string }> = {
    energy: { label: 'Energy', unit: 'kcal' },
    sugar: { label: 'Sugar', unit: 'g' },
    sodium: { label: 'Sodium', unit: 'mg' },
    saturatedFat: { label: 'Sat. Fat', unit: 'g' },
    fat: { label: 'Total Fat', unit: 'g' },
    protein: { label: 'Protein', unit: 'g' },
    carbs: { label: 'Carbs', unit: 'g' },
    fiber: { label: 'Fibre', unit: 'g' },
  };
  for (const key of CORE_NUTRITION_KEYS) {
    ensureSpace(7);
    const meta = labelMap[key];
    doc.setTextColor(30, 41, 59);
    doc.text(meta.label, margin + 2, y + 4);
    products.forEach((p, idx) => {
      const val = comparison.per100gByProduct[p.id]?.[key];
      doc.text(
        val === null || val === undefined ? NOT_AVAILABLE_LABEL.slice(0, 16) : `${val} ${meta.unit}`,
        margin + 36 + idx * colW + 1,
        y + 4
      );
    });
    doc.setDrawColor(226, 232, 240);
    doc.line(margin, y + 5.5, pageWidth - margin, y + 5.5);
    y += 6.5;
  }

  y += 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text('Key Differences', margin, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  for (const bullet of comparison.differenceBullets) {
    const bLines = doc.splitTextToSize(`- ${bullet}`, maxWidth - 2);
    ensureSpace(bLines.length * 4.2 + 1);
    doc.text(bLines, margin + 2, y);
    y += bLines.length * 4.2 + 1.2;
  }

  y += 6;
  ensureSpace(16);
  doc.setFontSize(7.8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    doc.splitTextToSize(
      `${SCORE_ESTIMATE_DISCLAIMER} Sources: local 202-item FSSAI index, WHO/EFSA notes, and product pack/Open Food Facts entries.`,
      maxWidth
    ),
    margin,
    y
  );

  doc.save('labelsense-comparison-report.pdf');
}
