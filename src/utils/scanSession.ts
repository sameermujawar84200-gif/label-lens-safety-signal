import {
  CaptureFrameItem,
  ExtractedLabelData,
  ExtractedNutritionInput,
  FrameGuidance,
  PackSide,
  VisionFrameDetection,
  VisionNutritionFacts,
} from '../types/ingredient';
import { normalizePrintedDateValue } from './packDates';

const DEFAULT_NUTRITION: ExtractedNutritionInput = {
  energyKcal: 0,
  proteinG: 0,
  carbsG: 0,
  sugarG: 0,
  fatG: 0,
  saturatedFatG: 0,
  fiberG: 0,
  sodiumMg: 0,
};

/**
 * Cleans raw OCR text from ingredient panels: normalizes line breaks, bullets,
 * OCR typos in INS/E codes (e.g. 1NS -> INS), and strips leading labels.
 */
export function cleanOcrIngredientText(rawText: string): string {
  return rawText
    .replace(/\r\n/g, '\n')
    .replace(/[\u2022\u00B7|]+/g, ', ')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/^ingredients?\s*(?:list)?\s*[:\-]\s*/i, '')
    .replace(/^(?:सामग्री|घटक)\s*[:\-]\s*/i, '')
    .replace(/\b(?:1NS|IN5|IN\$)\s*[-:]?\s*(\d{3,4})/gi, 'INS $1')
    .replace(/\bINS\s*-\s*(\d{3,4})/gi, 'INS $1')
    .replace(/\bE\s*-\s*(\d{3,4})/gi, 'E$1')
    .replace(/[।]\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits an ingredient declaration string on top-level commas, semicolons, or sentence-level
 * "contains:" declarations, preserving commas inside parentheses/brackets.
 */
export function splitIngredientList(rawText: string): string[] {
  const cleaned = cleanOcrIngredientText(rawText)
    .replace(/\.\s*(?:contains?\s*[:\-]?\s*)/gi, ', ')
    .trim();
  if (!cleaned) return [];

  const items: string[] = [];
  let current = '';
  let depth = 0;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === '(' || ch === '[' || ch === '{') {
      depth += 1;
      current += ch;
    } else if (ch === ')' || ch === ']' || ch === '}') {
      depth = Math.max(0, depth - 1);
      current += ch;
    } else if ((ch === ',' || ch === ';' || ch === '،') && depth === 0) {
      const trimmed = current.replace(/^contains?\s*[:\-]\s*/i, '').replace(/\.\s*$/, '').trim();
      if (trimmed) items.push(trimmed);
      current = '';
    } else {
      current += ch;
    }
  }

  const tail = current.replace(/^contains?\s*[:\-]\s*/i, '').replace(/\.\s*$/, '').trim();
  if (tail) items.push(tail);
  return items;
}

/**
 * Expands cleaned ingredient text across commas, brackets, "contains", and INS/E tokens
 * for granular fuzzy lookup while preserving top-level context.
 */
export function cleanAndSplitIngredients(rawText: string): string[] {
  const topLevel = splitIngredientList(rawText);
  const expanded = new Set<string>();

  for (const item of topLevel) {
    expanded.add(item);
    const innerMatches = Array.from(item.matchAll(/\(([^)]+)\)|\[([^\]]+)\]/g));
    for (const m of innerMatches) {
      const inner = (m[1] || m[2] || '').replace(/\bcontains?\s*[:\-]?\s*/gi, ', ');
      for (const sub of inner.split(/[,;]+/)) {
        const s = sub.trim();
        if (s.length >= 2) expanded.add(s);
      }
    }
  }

  return Array.from(expanded);
}

/**
 * Splits ingredient items into deterministic batches so long labels never truncate.
 */
export function chunkIngredientItems(items: string[], batchSize = 10): string[][] {
  if (items.length === 0) return [];
  const size = Math.max(1, batchSize);
  const chunks: string[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/**
 * Merges two ingredient text fragments from sequential/partial captures,
 * deduplicating exact tokens and overlapping boundary phrases.
 */
export function mergeIngredientsText(existing: string, incoming: string): string {
  const base = existing.trim();
  const next = incoming.trim();
  if (!base) return next;
  if (!next) return base;

  const baseNorm = base.toLowerCase().replace(/\s+/g, ' ');
  const nextNorm = next.toLowerCase().replace(/\s+/g, ' ');
  if (baseNorm.includes(nextNorm)) return base;
  if (nextNorm.includes(baseNorm)) return next;

  const existingItems = splitIngredientList(base);
  const incomingItems = splitIngredientList(next);
  const seen = new Set(existingItems.map((i) => i.toLowerCase().replace(/\s+/g, ' ')));

  const merged = [...existingItems];
  for (const item of incomingItems) {
    const key = item.toLowerCase().replace(/\s+/g, ' ');
    if (key && !seen.has(key)) {
      seen.add(key);
      merged.push(item);
    }
  }
  return merged.join(', ');
}

function mergeNutritionFacts(
  acc: ExtractedNutritionInput,
  incoming?: VisionNutritionFacts
): ExtractedNutritionInput {
  if (!incoming) return acc;
  const pick = (cur: number, val?: number) =>
    typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : cur;

  return {
    energyKcal: pick(acc.energyKcal, incoming.energyKcal),
    proteinG: pick(acc.proteinG, incoming.proteinG),
    carbsG: pick(acc.carbsG, incoming.carbsG),
    sugarG: pick(acc.sugarG, incoming.sugarG),
    fatG: pick(acc.fatG, incoming.fatG),
    saturatedFatG: pick(acc.saturatedFatG, incoming.saturatedFatG),
    fiberG: pick(acc.fiberG, incoming.fiberG),
    sodiumMg: pick(acc.sodiumMg, incoming.sodiumMg),
  };
}

export interface MergedCaptureSessionData {
  extracted: ExtractedLabelData;
  hasBackIngredients: boolean;
  hasNutritionTable: boolean;
  bestBarcode?: string;
  preferredPreviewUrl?: string;
  frontDetection?: VisionFrameDetection;
  partialHints: string[];
  capturedSides: PackSide[];
}

const GENERIC_NAMES = new Set(['', 'unknown', 'packaged product', 'packaged food product']);

function pickBetterText(current: string, candidate: string | undefined, preferCandidate: boolean): string {
  const c = (candidate || '').trim();
  if (!c || GENERIC_NAMES.has(c.toLowerCase())) return current;
  if (!current || GENERIC_NAMES.has(current.toLowerCase()) || preferCandidate) {
    return c;
  }
  return current;
}

/**
 * Merges multiple captured frames (front, back, nutrition_table, barcode_only) into one
 * authoritative product record where back-of-pack ingredients/nutrition win over estimates.
 */
export function mergeCapturedFrames(frames: CaptureFrameItem[]): MergedCaptureSessionData {
  let productName = '';
  let brand = '';
  let variant = '';
  let category = '';
  let servingSize = '';
  let quantity = '';
  let ingredientsText = '';
  let nutrition: ExtractedNutritionInput = { ...DEFAULT_NUTRITION };
  let bestBarcode: string | undefined;
  let frontDetection: VisionFrameDetection | undefined;
  let preferredPreviewUrl: string | undefined;
  let mfgDate: string | undefined;
  let expiryDate: string | undefined;
  let bestBeforeText: string | undefined;

  const claimsSet = new Set<string>();
  const partialHints: string[] = [];
  const sidesSet = new Set<PackSide>();

  let hasBackIngredients = false;
  let hasNutritionTable = false;

  for (const frame of frames) {
    const d = frame.detection;
    sidesSet.add(d.side);

    if (d.side === 'front' && !frontDetection) {
      frontDetection = d;
      preferredPreviewUrl = frame.previewUrl;
    }
    if (!preferredPreviewUrl) {
      preferredPreviewUrl = frame.previewUrl;
    }

    const preferMeta = d.side === 'front' || d.side === 'back';
    productName = pickBetterText(productName, d.productName, d.side === 'front');
    brand = pickBetterText(brand, d.brand, d.side === 'front');
    if (d.variant?.trim() && (!variant || d.side === 'front')) {
      variant = d.variant.trim();
    }
    category = pickBetterText(category, d.category, preferMeta);
    if (d.packSize?.trim() && (!quantity || d.side === 'front')) {
      quantity = d.packSize.trim();
    }

    if (d.barcodeNumber && d.barcodeNumber.replace(/\D/g, '').length >= 8 && !bestBarcode) {
      bestBarcode = d.barcodeNumber.replace(/\D/g, '');
    }

    for (const c of d.claims || []) {
      const trimmed = c.trim();
      if (trimmed) claimsSet.add(trimmed);
    }

    if (d.ingredientsText && d.ingredientsText.trim().length >= 3) {
      hasBackIngredients = true;
      ingredientsText = mergeIngredientsText(ingredientsText, d.ingredientsText);
    }

    if (d.nutritionFacts) {
      const prevSum = Object.values(nutrition).reduce((a, b) => a + b, 0);
      nutrition = mergeNutritionFacts(nutrition, d.nutritionFacts);
      const nextSum = Object.values(nutrition).reduce((a, b) => a + b, 0);
      if (nextSum > prevSum || d.side === 'nutrition_table') {
        hasNutritionTable = true;
      }
      if (d.nutritionFacts.servingSize?.trim()) {
        servingSize = d.nutritionFacts.servingSize.trim();
      }
    }

    if (d.qualityIssue === 'partial' && d.missingPartHint?.trim()) {
      partialHints.push(d.missingPartHint.trim());
    }

    const frameMfg = normalizePrintedDateValue(d.mfgDate);
    if (frameMfg && !mfgDate) {
      mfgDate = frameMfg;
    }
    const frameExp = normalizePrintedDateValue(d.expiryDate);
    if (frameExp && !expiryDate) {
      expiryDate = frameExp;
    }
    const frameBb = normalizePrintedDateValue(d.bestBeforeText);
    if (frameBb && !bestBeforeText) {
      bestBeforeText = frameBb;
    }
  }

  return {
    extracted: {
      productName: productName || 'Packaged Food Product',
      brand: brand || 'Unknown Brand',
      variant: variant || undefined,
      category: category || 'Packaged Food',
      servingSize: servingSize || quantity || '100 g',
      quantity: quantity || undefined,
      claims: Array.from(claimsSet),
      ingredientsText: ingredientsText.trim(),
      nutrition,
      qualityIssue: 'ok',
      mfgDate,
      expiryDate,
      bestBeforeText,
    },
    hasBackIngredients,
    hasNutritionTable,
    bestBarcode,
    preferredPreviewUrl,
    frontDetection,
    partialHints,
    capturedSides: Array.from(sidesSet),
  };
}

export function getGuidanceStatusKey(detection: VisionFrameDetection): {
  key: string;
  vars?: Record<string, string>;
  tone: 'emerald' | 'amber' | 'neutral';
} {
  if (detection.qualityIssue === 'blurry' || detection.guidance === 'hold_steady') {
    return { key: 'smartScan.statusHoldSteady', tone: 'amber' };
  }
  if (detection.qualityIssue === 'glare' || detection.guidance === 'more_light') {
    return { key: 'smartScan.statusMoreLight', tone: 'amber' };
  }
  if (detection.guidance === 'move_closer') {
    return { key: 'smartScan.statusMoveCloser', tone: 'amber' };
  }
  if (detection.qualityIssue === 'partial' || detection.guidance === 'move_right') {
    return { key: 'smartScan.statusPartialMoveRight', tone: 'amber' };
  }
  if (detection.side === 'front') {
    const label = [detection.brand, detection.productName]
      .filter((s) => s && !GENERIC_NAMES.has(s.toLowerCase()))
      .join(' ')
      .trim();
    return {
      key: 'smartScan.statusFrontDetected',
      vars: { name: label || 'Packaged Product' },
      tone: 'emerald',
    };
  }
  if (detection.side === 'back') {
    return { key: 'smartScan.statusBackDetected', tone: 'emerald' };
  }
  if (detection.side === 'nutrition_table') {
    return { key: 'smartScan.statusNutritionDetected', tone: 'emerald' };
  }
  if (detection.side === 'barcode_only' && detection.barcodeNumber) {
    return {
      key: 'smartScan.statusBarcodeDetected',
      vars: { code: detection.barcodeNumber },
      tone: 'emerald',
    };
  }
  return { key: 'smartScan.statusUnclear', tone: 'neutral' };
}

export function isLiveDetectionCaptureReady(detection: VisionFrameDetection): boolean {
  if (detection.qualityIssue === 'blurry' || detection.qualityIssue === 'no_label') {
    return false;
  }
  if (detection.side === 'unclear') return false;
  return detection.confidence >= 65;
}

export const VALID_FRAME_GUIDANCE: ReadonlySet<FrameGuidance> = new Set([
  'ok',
  'move_closer',
  'hold_steady',
  'more_light',
  'move_left',
  'move_right',
  'move_up',
  'move_down',
]);
