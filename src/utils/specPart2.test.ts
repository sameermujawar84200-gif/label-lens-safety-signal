import { test } from 'vitest';
import assert from 'node:assert/strict';
import {
  formatNutrientDisplay,
  normalizeNutritionMetrics,
  NOT_AVAILABLE_LABEL,
  parseServingSizeGrams,
} from './nutritionNormalization';
import { calculateExplainableScore, SCORE_ESTIMATE_DISCLAIMER } from './score';
import { compareMultipleProducts } from './phase3Logic';
import { isIndianPackagedProduct, verifyOpenFoodFactsData } from './indianVerification';
import { parseOpenFoodFactsProduct } from './openFoodFacts';
import { NutritionMetric, ProductAnalysis, UserProfilePreferences } from '../types/ingredient';

function makeNutrition(overrides: Partial<Record<NutritionMetric['key'], number>> = {}): NutritionMetric[] {
  const defaults: Record<
    NutritionMetric['key'],
    { label: string; unit: string; val: number; status: NutritionMetric['status']; dailyLimit: number }
  > = {
    energy: { label: 'Energy', unit: 'kcal', val: 150, status: 'safe', dailyLimit: 2000 },
    sugar: { label: 'Sugar', unit: 'g', val: 6, status: 'caution', dailyLimit: 50 },
    sodium: { label: 'Sodium', unit: 'mg', val: 120, status: 'safe', dailyLimit: 2000 },
    saturatedFat: { label: 'Saturated Fat', unit: 'g', val: 2, status: 'caution', dailyLimit: 20 },
    fat: { label: 'Total Fat', unit: 'g', val: 5, status: 'safe', dailyLimit: 67 },
    protein: { label: 'Protein', unit: 'g', val: 3, status: 'safe', dailyLimit: 50 },
    carbs: { label: 'Carbohydrates', unit: 'g', val: 20, status: 'caution', dailyLimit: 275 },
    fiber: { label: 'Dietary Fiber', unit: 'g', val: 1.5, status: 'safe', dailyLimit: 28 },
  };
  return (Object.keys(defaults) as Array<NutritionMetric['key']>).map((key) => ({
    key,
    label: defaults[key].label,
    value: overrides[key] ?? defaults[key].val,
    unit: defaults[key].unit,
    status: defaults[key].status,
    dailyLimit: defaults[key].dailyLimit,
  }));
}

function makeProduct(partial: Partial<ProductAnalysis> & Pick<ProductAnalysis, 'id' | 'name'>): ProductAnalysis {
  return {
    brand: 'Test Brand',
    category: 'Snacks',
    barcode: '8901234567890',
    fssaiLicense: '10012011000168',
    imageUrl: '',
    imageSource: 'placeholder',
    servingSize: '30 g',
    healthScore: 65,
    summary: 'Test summary',
    claims: [],
    rawIngredientsText: 'Whole wheat flour, sugar, sunflower oil',
    ingredients: [
      {
        id: 'i1',
        name: 'Whole wheat flour',
        role: 'Base',
        safetyLevel: 'safe',
        explanation: 'Common cereal flour.',
        fssaiMatched: true,
      },
    ],
    nutrition: makeNutrition(),
    isVegetarian: true,
    isVegan: true,
    isJainFriendly: true,
    allergensPresent: [],
    scannedAt: new Date().toISOString(),
    ...partial,
  };
}

test('nutritionNormalization: parses serving sizes accurately', () => {
  assert.deepEqual(parseServingSizeGrams('30 g (2 biscuits)'), { grams: 30, unit: 'g' });
  assert.deepEqual(parseServingSizeGrams('200 ml'), { grams: 200, unit: 'ml' });
  assert.deepEqual(parseServingSizeGrams('100 g'), { grams: 100, unit: 'g' });
  assert.deepEqual(parseServingSizeGrams('1 L'), { grams: 1000, unit: 'ml' });
  assert.deepEqual(parseServingSizeGrams('2 pieces'), { grams: null, unit: 'g' });
});

test('nutritionNormalization: normalizes per-serving to per-100g and marks missing fields', () => {
  const result = normalizeNutritionMetrics(makeNutrition({ sugar: 6, sodium: 150, fiber: 0 }), {
    servingSize: '30 g (2 biscuits)',
    basis: 'per_serving',
    missingFields: ['fiber'],
  });
  const sugar = result.metrics.find((m) => m.key === 'sugar');
  const sodium = result.metrics.find((m) => m.key === 'sodium');
  const fiber = result.metrics.find((m) => m.key === 'fiber');

  assert.equal(sugar?.perServingValue, 6);
  assert.equal(sugar?.per100gValue, 20);
  assert.equal(sodium?.per100gValue, 500);
  assert.equal(fiber?.missingOnPack, true);
  assert.equal(formatNutrientDisplay(fiber?.per100gValue, 'g', fiber?.missingOnPack), NOT_AVAILABLE_LABEL);
});

test('nutritionNormalization: treats all-zero nutrition table as missing on the pack', () => {
  const zeros = makeNutrition({
    energy: 0,
    sugar: 0,
    sodium: 0,
    saturatedFat: 0,
    fat: 0,
    protein: 0,
    carbs: 0,
    fiber: 0,
  });
  const result = normalizeNutritionMetrics(zeros, { servingSize: '30 g' });
  assert.equal(result.hasMissingValues, true);
  assert.ok(result.metrics.every((m) => m.missingOnPack));
  assert.equal(formatNutrientDisplay(0, 'g', true), 'not available on the pack');
});

test('score: includes evidence, missingInformation, lowered confidence, and exact disclaimer', () => {
  const res = calculateExplainableScore(
    [
      {
        id: 'h1',
        name: 'Sodium Benzoate',
        insNumber: 'INS 211',
        role: 'Preservative',
        safetyLevel: 'caution',
        explanation: 'Preservative.',
        fssaiMatched: true,
        sourceTag: 'FSSAI',
      },
      {
        id: 'u1',
        name: 'MysteryGumX',
        role: 'Unknown',
        safetyLevel: 'unverified',
        explanation: 'Not matched.',
        fssaiMatched: false,
      },
    ],
    makeNutrition({ sugar: 22, sodium: 450, fiber: 0 }).map((m) =>
      m.key === 'fiber' ? { ...m, missingOnPack: true, per100gValue: null, perServingValue: null } : m
    ),
    [],
    'balanced',
    {
      servingSize: '100 g',
      isEstimatedFromFront: true,
      labelQualityIssue: 'blurry',
      nutritionBasis: 'per_100g',
    }
  );

  assert.equal(
    res.disclaimerNote,
    'This score is an informational estimate, not a medical judgment or a definitive measure of food safety.'
  );
  assert.equal(res.disclaimerNote, SCORE_ESTIMATE_DISCLAIMER);
  assert.ok(res.loweredBy.length > 0);
  assert.ok(res.loweredBy.every((c) => Boolean(c.evidence && c.evidence.length > 5)));
  assert.ok(res.missingInformation.length >= 3);
  assert.ok(res.confidencePenalty > 0);
  assert.equal(res.adjustedConfidence, 'Low');
});

test('compareMultipleProducts: compares per-100g fairly and respects profile allergies', () => {
  const profile: UserProfilePreferences = {
    allergies: ['peanuts'],
    diets: [],
    healthGoal: 'diabetic',
    updatedAt: new Date().toISOString(),
  };

  // Product A has smaller serving (20g) with 4g sugar => 20g/100g AND contains peanuts
  const prodA = makeProduct({
    id: 'a',
    name: 'Peanut Chikki Bar',
    servingSize: '20 g',
    healthScore: 80,
    rawIngredientsText: 'Roasted peanuts, sugar, glucose syrup',
    allergensPresent: ['peanuts'],
    ingredients: [
      { id: '1', name: 'Peanuts', role: 'Base', safetyLevel: 'safe', explanation: 'Nut.' },
    ],
    nutrition: makeNutrition({ sugar: 4, sodium: 20, energy: 100 }),
  });

  // Product B has larger serving (50g) with 5g sugar => 10g/100g and NO peanuts
  const prodB = makeProduct({
    id: 'b',
    name: 'Plain Roasted Oats',
    servingSize: '50 g',
    healthScore: 72,
    rawIngredientsText: 'Whole grain oats, sea salt',
    allergensPresent: [],
    ingredients: [
      { id: '2', name: 'Whole grain oats', role: 'Base', safetyLevel: 'safe', explanation: 'Grain.' },
    ],
    nutrition: makeNutrition({ sugar: 5, sodium: 100, energy: 180, protein: 7, fiber: 5 }),
  });

  const cmp = compareMultipleProducts([prodA, prodB], profile);
  assert.equal(cmp.per100gByProduct.a.sugar, 20);
  assert.equal(cmp.per100gByProduct.b.sugar, 10);
  assert.equal(cmp.lowestSugarId, 'b');
  assert.ok(cmp.allergenConflictsByProduct.a.length > 0);
  assert.equal(cmp.allergenConflictsByProduct.b.length, 0);
  assert.equal(cmp.recommendedId, 'b');
  assert.ok(cmp.differenceBullets.some((b) => b.includes('Sugar per 100 g')));
  assert.ok(cmp.differenceBullets.some((b) => b.includes('Allergen/diet conflict')));
});

test('compareMultipleProducts: preserves backwards-compatible 1-arg usage', () => {
  const p1 = makeProduct({ id: 'p1', name: 'Good Biscuit', healthScore: 78, nutrition: makeNutrition({ sugar: 8 }) });
  const p2 = makeProduct({ id: 'p2', name: 'Sweet Biscuit', healthScore: 42, nutrition: makeNutrition({ sugar: 28 }) });
  const cmp = compareMultipleProducts([p1, p2]);
  assert.equal(cmp.winnerId, 'p1');
  assert.equal(cmp.lowestSugarId, 'p1');
  assert.equal(cmp.fewestHarmfulId, 'tie');
  assert.ok(typeof cmp.fallbackVerdict === 'string' && cmp.fallbackVerdict.length > 0);
});

test('indianVerification: detects Indian products and cross-checks Open Food Facts accurately', () => {
  assert.equal(isIndianPackagedProduct({ barcode: '8901058851234' }), true);
  assert.equal(isIndianPackagedProduct({ brand: 'Haldiram', productName: 'Bhujia' }), true);
  assert.equal(isIndianPackagedProduct({ fssaiLicense: '10012011000168' }), true);
  assert.equal(isIndianPackagedProduct({ countriesTags: ['en:india'] }), true);
  assert.equal(isIndianPackagedProduct({ barcode: '3017620422003', brand: 'ForeignCo', productName: 'Spread' }), false);

  const verified = verifyOpenFoodFactsData({
    name: 'Amul Butter',
    brand: 'Amul',
    barcode: '8901262010016',
    fssaiLicense: '10012021000071',
    analysisSource: 'barcode-db',
    isEstimatedFromFront: false,
    rawIngredientsText: 'Pasteurized milk fat, common salt, annatto',
    offIngredientsText: 'Pasteurized milk fat, common salt, annatto',
    ingredients: [
      { id: '1', name: 'Milk fat', role: 'Fat', safetyLevel: 'safe', explanation: 'Dairy fat.', fssaiMatched: true },
    ],
    nutrition: makeNutrition({ energy: 722, fat: 81, sodium: 600 }),
    countriesTags: ['en:india'],
    isIndianProduct: true,
  });
  assert.equal(verified.overallStatus, 'Verified');
  assert.equal(verified.checks.find((c) => c.key === 'ingredients')?.status, 'Verified');
  assert.equal(verified.checks.find((c) => c.key === 'fssaiLicense')?.status, 'Verified');

  const unverified = verifyOpenFoodFactsData({
    name: 'Unknown Brand Snack',
    brand: 'Unknown Brand',
    barcode: '3017620422003',
    fssaiLicense: '',
    analysisSource: 'barcode-db',
    rawIngredientsText: 'Palm oil, sugar, cocoa',
    offIngredientsText: 'Hazelnuts, skim milk, whey powder',
    ingredients: [
      { id: '1', name: 'WeirdAdditive', role: 'Unknown', safetyLevel: 'unverified', explanation: 'Unmatched.' },
    ],
    nutrition: makeNutrition({ fiber: 0 }).map((m) => (m.key === 'fiber' ? { ...m, missingOnPack: true } : m)),
  });
  assert.equal(unverified.overallStatus, 'Not verified');
  assert.equal(unverified.checks.find((c) => c.key === 'ingredients')?.status, 'Not verified');
  assert.equal(unverified.checks.find((c) => c.key === 'additives')?.status, 'Not verified');
  assert.equal(unverified.checks.find((c) => c.key === 'nutrition')?.status, 'Not verified');
});

test('openFoodFacts: marks missing nutriments and detects Indian origin', () => {
  const parsed = parseOpenFoodFactsProduct('8901058851234', {
    status: 1,
    product: {
      product_name: 'Maggi 2-Minute Noodles',
      brands: 'Nestle India',
      serving_size: '70 g',
      ingredients_text: 'Refined wheat flour, palm oil, salt, spices',
      countries_tags: ['en:india'],
      nutriments: {
        'energy-kcal_100g': 427,
        proteins_100g: 8.2,
        carbohydrates_100g: 63.5,
      },
    },
  });

  assert.equal(parsed.found, true);
  assert.equal(parsed.isIndianProduct, true);
  assert.equal(parsed.extracted?.nutrition.nutritionBasis, 'per_100g');
  assert.ok(parsed.extracted?.nutrition.missingFields?.includes('sugar'));
  assert.ok(parsed.extracted?.nutrition.missingFields?.includes('sodium'));
  assert.ok(!parsed.extracted?.nutrition.missingFields?.includes('energy'));
});
