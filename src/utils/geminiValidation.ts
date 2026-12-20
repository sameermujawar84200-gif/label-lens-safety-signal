import {
  ExtractedLabelData,
  FrameGuidance,
  IngredientExplanation,
  NutritionMetric,
  PackSide,
  ProductIngredient,
  SafetyLevel,
  VisionFrameDetection,
} from '../types/ingredient';
import { normalizePrintedDateValue } from './packDates';

export interface AnalyzedIngredientsPayload {
  summary: string;
  isVegetarian: boolean;
  isVegan: boolean;
  isJainFriendly: boolean;
  mayContainWarnings?: string[];
  ingredients: Array<{
    name: string;
    originalName?: string;
    englishName?: string;
    insNumber?: string;
    role: string;
    safetyLevel: SafetyLevel;
    explanation: string;
    whoShouldAvoid?: string[];
    sourceTag?: string;
    unverifiedReason?: string;
  }>;
}

const VALID_SAFETY: ReadonlySet<string> = new Set(['safe', 'caution', 'harmful', 'unverified']);
const VALID_QUALITY: ReadonlySet<string> = new Set(['ok', 'blurry', 'no_text']);
const VALID_PACK_SIDES: ReadonlySet<string> = new Set([
  'front',
  'back',
  'nutrition_table',
  'barcode_only',
  'unclear',
]);
const VALID_VISION_QUALITY: ReadonlySet<string> = new Set([
  'ok',
  'blurry',
  'glare',
  'no_label',
  'partial',
]);
const VALID_GUIDANCE: ReadonlySet<string> = new Set([
  'ok',
  'move_closer',
  'hold_steady',
  'more_light',
  'move_left',
  'move_right',
  'move_up',
  'move_down',
]);

function toFiniteNumber(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val) && val >= 0) return val;
  if (typeof val === 'string') {
    const parsed = Number.parseFloat(val);
    if (Number.isFinite(parsed) && parsed >= 0) return parsed;
  }
  return fallback;
}

export function validateVisionFrameDetection(raw: unknown): VisionFrameDetection | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  if (typeof obj.side !== 'string' || !VALID_PACK_SIDES.has(obj.side)) return null;

  const nf =
    obj.nutritionFacts && typeof obj.nutritionFacts === 'object'
      ? (obj.nutritionFacts as Record<string, unknown>)
      : {};

  const claimsRaw = Array.isArray(obj.claims)
    ? obj.claims.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
    : [];

  const qualityIssue =
    typeof obj.qualityIssue === 'string' && VALID_VISION_QUALITY.has(obj.qualityIssue)
      ? (obj.qualityIssue as VisionFrameDetection['qualityIssue'])
      : 'ok';

  const guidance =
    typeof obj.guidance === 'string' && VALID_GUIDANCE.has(obj.guidance)
      ? (obj.guidance as FrameGuidance)
      : 'ok';

  return {
    side: obj.side as PackSide,
    productName:
      typeof obj.productName === 'string' && obj.productName.trim()
        ? obj.productName.trim()
        : 'Packaged Food Product',
    brand:
      typeof obj.brand === 'string' && obj.brand.trim() ? obj.brand.trim() : 'Unknown Brand',
    variant:
      typeof obj.variant === 'string' && obj.variant.trim() ? obj.variant.trim() : undefined,
    category:
      typeof obj.category === 'string' && obj.category.trim()
        ? obj.category.trim()
        : 'Packaged Food',
    packSize:
      typeof obj.packSize === 'string' && obj.packSize.trim() ? obj.packSize.trim() : undefined,
    barcodeNumber:
      typeof obj.barcodeNumber === 'string'
        ? obj.barcodeNumber.replace(/[^0-9]/g, '').trim() || undefined
        : undefined,
    ingredientsText: typeof obj.ingredientsText === 'string' ? obj.ingredientsText.trim() : '',
    claims: claimsRaw,
    language:
      typeof obj.language === 'string' && obj.language.trim() ? obj.language.trim() : 'en',
    confidence: Math.min(100, Math.max(0, toFiniteNumber(obj.confidence, 50))),
    qualityIssue,
    missingPartHint:
      typeof obj.missingPartHint === 'string' && obj.missingPartHint.trim()
        ? obj.missingPartHint.trim()
        : undefined,
    guidance,
    mfgDate: normalizePrintedDateValue(obj.mfgDate),
    expiryDate: normalizePrintedDateValue(obj.expiryDate),
    bestBeforeText: normalizePrintedDateValue(obj.bestBeforeText),
    nutritionFacts: {
      servingSize:
        typeof nf.servingSize === 'string' && nf.servingSize.trim()
          ? nf.servingSize.trim()
          : undefined,
      energyKcal: toFiniteNumber(nf.energyKcal, 0),
      proteinG: toFiniteNumber(nf.proteinG, 0),
      carbsG: toFiniteNumber(nf.carbsG, 0),
      sugarG: toFiniteNumber(nf.sugarG, 0),
      fatG: toFiniteNumber(nf.fatG, 0),
      saturatedFatG: toFiniteNumber(nf.saturatedFatG, 0),
      fiberG: toFiniteNumber(nf.fiberG, 0),
      sodiumMg: toFiniteNumber(nf.sodiumMg, 0),
    },
  };
}

export function validateExtractedLabel(raw: unknown): ExtractedLabelData | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const qualityIssue =
    typeof obj.qualityIssue === 'string' && VALID_QUALITY.has(obj.qualityIssue)
      ? (obj.qualityIssue as ExtractedLabelData['qualityIssue'])
      : 'ok';

  const ingredientsText = typeof obj.ingredientsText === 'string' ? obj.ingredientsText.trim() : '';
  const productName = typeof obj.productName === 'string' ? obj.productName.trim() : '';

  if (qualityIssue === 'ok' && ingredientsText.length === 0) {
    return null;
  }

  const nutritionRaw =
    obj.nutrition && typeof obj.nutrition === 'object'
      ? (obj.nutrition as Record<string, unknown>)
      : {};

  const claimsRaw = Array.isArray(obj.claims)
    ? obj.claims.filter((c): c is string => typeof c === 'string' && c.trim().length > 0)
    : [];

  const mayContainWarnings = Array.isArray(obj.mayContainWarnings)
    ? obj.mayContainWarnings.filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
    : undefined;

  const validBasis =
    nutritionRaw.nutritionBasis === 'per_100g' || nutritionRaw.nutritionBasis === 'per_serving'
      ? nutritionRaw.nutritionBasis
      : undefined;
  const validNutritionKeys = new Set([
    'energy',
    'protein',
    'carbs',
    'sugar',
    'fat',
    'saturatedFat',
    'fiber',
    'sodium',
  ]);
  const missingFields = Array.isArray(nutritionRaw.missingFields)
    ? nutritionRaw.missingFields.filter(
        (k): k is NutritionMetric['key'] =>
          typeof k === 'string' && validNutritionKeys.has(k)
      )
    : undefined;

  return {
    productName: productName || 'Packaged Food Product',
    brand: typeof obj.brand === 'string' && obj.brand.trim() ? obj.brand.trim() : 'Unknown Brand',
    category:
      typeof obj.category === 'string' && obj.category.trim()
        ? obj.category.trim()
        : 'Packaged Food',
    servingSize:
      typeof obj.servingSize === 'string' && obj.servingSize.trim()
        ? obj.servingSize.trim()
        : '100 g',
    claims: claimsRaw,
    ingredientsText,
    qualityIssue,
    mfgDate: normalizePrintedDateValue(obj.mfgDate),
    expiryDate: normalizePrintedDateValue(obj.expiryDate),
    bestBeforeText: normalizePrintedDateValue(obj.bestBeforeText),
    mayContainWarnings: mayContainWarnings && mayContainWarnings.length > 0 ? mayContainWarnings : undefined,
    nutrition: {
      energyKcal: toFiniteNumber(nutritionRaw.energyKcal, 0),
      proteinG: toFiniteNumber(nutritionRaw.proteinG, 0),
      carbsG: toFiniteNumber(nutritionRaw.carbsG, 0),
      sugarG: toFiniteNumber(nutritionRaw.sugarG, 0),
      fatG: toFiniteNumber(nutritionRaw.fatG, 0),
      saturatedFatG: toFiniteNumber(nutritionRaw.saturatedFatG, 0),
      fiberG: toFiniteNumber(nutritionRaw.fiberG, 0),
      sodiumMg: toFiniteNumber(nutritionRaw.sodiumMg, 0),
      ...(validBasis ? { nutritionBasis: validBasis } : {}),
      ...(missingFields && missingFields.length > 0 ? { missingFields } : {}),
    },
  };
}

export function validateAnalyzedIngredients(raw: unknown): AnalyzedIngredientsPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  if (typeof obj.summary !== 'string' || obj.summary.trim().length === 0) return null;
  if (!Array.isArray(obj.ingredients) || obj.ingredients.length === 0) return null;

  const validatedIngredients: AnalyzedIngredientsPayload['ingredients'] = [];

  for (const item of obj.ingredients) {
    if (!item || typeof item !== 'object') return null;
    const ing = item as Record<string, unknown>;
    if (typeof ing.name !== 'string' || ing.name.trim().length === 0) return null;
    if (typeof ing.safetyLevel !== 'string' || !VALID_SAFETY.has(ing.safetyLevel)) return null;
    if (typeof ing.explanation !== 'string' || ing.explanation.trim().length === 0) return null;

    const whoShouldAvoid = Array.isArray(ing.whoShouldAvoid)
      ? ing.whoShouldAvoid.filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
      : undefined;

    validatedIngredients.push({
      name: ing.name.trim(),
      originalName:
        typeof ing.originalName === 'string' && ing.originalName.trim().length > 0
          ? ing.originalName.trim()
          : undefined,
      englishName:
        typeof ing.englishName === 'string' && ing.englishName.trim().length > 0
          ? ing.englishName.trim()
          : undefined,
      insNumber:
        typeof ing.insNumber === 'string' && ing.insNumber.trim().length > 0
          ? ing.insNumber.trim()
          : undefined,
      role: typeof ing.role === 'string' && ing.role.trim() ? ing.role.trim() : 'Ingredient',
      safetyLevel: ing.safetyLevel as SafetyLevel,
      explanation: ing.explanation.trim(),
      whoShouldAvoid: whoShouldAvoid && whoShouldAvoid.length > 0 ? whoShouldAvoid : undefined,
      sourceTag:
        typeof ing.sourceTag === 'string' && ing.sourceTag.trim().length > 0
          ? ing.sourceTag.trim()
          : undefined,
      unverifiedReason:
        typeof ing.unverifiedReason === 'string' && ing.unverifiedReason.trim().length > 0
          ? ing.unverifiedReason.trim()
          : undefined,
    });
  }

  const mayContainWarnings = Array.isArray(obj.mayContainWarnings)
    ? obj.mayContainWarnings.filter((m): m is string => typeof m === 'string' && m.trim().length > 0)
    : undefined;

  return {
    summary: obj.summary.trim(),
    isVegetarian: typeof obj.isVegetarian === 'boolean' ? obj.isVegetarian : true,
    isVegan: typeof obj.isVegan === 'boolean' ? obj.isVegan : false,
    isJainFriendly: typeof obj.isJainFriendly === 'boolean' ? obj.isJainFriendly : true,
    mayContainWarnings: mayContainWarnings && mayContainWarnings.length > 0 ? mayContainWarnings : undefined,
    ingredients: validatedIngredients,
  };
}

export function validateIngredientExplanation(raw: unknown): IngredientExplanation | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  if (typeof obj.simpleExplanation !== 'string' || !obj.simpleExplanation.trim()) return null;
  if (typeof obj.whyUsed !== 'string' || !obj.whyUsed.trim()) return null;
  if (typeof obj.safetyContext !== 'string' || !obj.safetyContext.trim()) return null;
  if (!Array.isArray(obj.healthierAlternatives)) return null;

  const alternatives = obj.healthierAlternatives.filter(
    (a): a is string => typeof a === 'string' && a.trim().length > 0
  );

  return {
    ingredientName:
      typeof obj.ingredientName === 'string' && obj.ingredientName.trim()
        ? obj.ingredientName.trim()
        : 'Ingredient',
    simpleExplanation: obj.simpleExplanation.trim(),
    whyUsed: obj.whyUsed.trim(),
    healthierAlternatives: alternatives,
    safetyContext: obj.safetyContext.trim(),
    sourceTag:
      typeof obj.sourceTag === 'string' && obj.sourceTag.trim().length > 0
        ? obj.sourceTag.trim()
        : undefined,
    sourceReference:
      typeof obj.sourceReference === 'string' && obj.sourceReference.trim().length > 0
        ? obj.sourceReference.trim()
        : undefined,
    isUnverified: typeof obj.isUnverified === 'boolean' ? obj.isUnverified : undefined,
  };
}

export function validateAskQuestionPayload(raw: unknown): { answer: string } | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.answer !== 'string' || obj.answer.trim().length === 0) return null;
  return { answer: obj.answer.trim() };
}

export function toProductIngredients(
  items: AnalyzedIngredientsPayload['ingredients']
): ProductIngredient[] {
  return items.map((item, idx) => ({
    id: `ai-ing-${idx + 1}`,
    name: item.name,
    originalName: item.originalName,
    englishName: item.englishName,
    insNumber: item.insNumber,
    role: item.role,
    safetyLevel: item.safetyLevel,
    explanation: item.explanation,
    whoShouldAvoid: item.whoShouldAvoid,
    sourceTag: item.sourceTag,
    unverifiedReason: item.unverifiedReason,
  }));
}

