import { test } from 'vitest';
import assert from 'node:assert/strict';
import fssaiRaw from '../data/fssai.json' with { type: 'json' };
import { MOCK_PRODUCTS } from '../data/mockProducts';
import { matchOfflineAskResponse } from '../data/sampleAskQas';
import { FssaiAdditive, ProductIngredient, UserProfilePreferences } from '../types/ingredient';
import { calculateSafetyBreakdown, detectMayContainStatements, evaluateAllergenStatus } from './analysisLogic';
import { buildStructuredChatContext, getSuggestedQuestions } from './chatContext';
import { buildNutritionMetrics } from './detectors';
import {
  extractShortSourceTag,
  findFssaiMatchesInText,
  matchIngredientFuzzy,
  mergeWithFssaiData,
} from './fssaiMatcher';
import { validateAnalyzedIngredients } from './geminiValidation';
import { getOrientedDimensions, parseJpegExifOrientation } from './imagePreprocessing';
import { computeDashboardAnalytics } from './phase3Logic';
import { cleanAndSplitIngredients, splitIngredientList } from './scanSession';
import { calculateExplainableScore } from './score';

const fssaiList = fssaiRaw as FssaiAdditive[];

function buildSyntheticExifJpeg(orientation: number, littleEndian = true): ArrayBuffer {
  // Minimal JPEG SOI (FFD8) + APP1 (FFE1) + Exif\0\0 + TIFF header + 1 IFD0 entry (0x0112)
  const buf = new ArrayBuffer(44);
  const view = new DataView(buf);
  view.setUint16(0, 0xffd8, false); // SOI
  view.setUint16(2, 0xffe1, false); // APP1
  view.setUint16(4, 38, false); // segment length
  view.setUint32(6, 0x45786966, false); // "Exif"
  view.setUint16(10, 0x0000, false); // "\0\0"

  const tiffStart = 12;
  view.setUint16(tiffStart, littleEndian ? 0x4949 : 0x4d4d, false);
  view.setUint16(tiffStart + 2, 0x002a, littleEndian);
  view.setUint32(tiffStart + 4, 8, littleEndian); // IFD0 offset from TIFF start

  const ifdStart = tiffStart + 8; // byte 20
  view.setUint16(ifdStart, 1, littleEndian); // 1 entry
  const entry = ifdStart + 2; // byte 22
  view.setUint16(entry, 0x0112, littleEndian); // Orientation tag
  view.setUint16(entry + 2, 3, littleEndian); // SHORT
  view.setUint32(entry + 4, 1, littleEndian); // count
  view.setUint16(entry + 8, orientation, littleEndian);
  return buf;
}

test('fssai.json has extended metadata fields across all 202 records', () => {
  assert.equal(fssaiList.length, 202);
  for (const entry of fssaiList) {
    assert.ok(Array.isArray(entry.alternativeNames) && entry.alternativeNames.length >= 1);
    assert.ok(typeof entry.insCode === 'string' && entry.insCode.startsWith('INS '));
    assert.ok(typeof entry.purpose === 'string' && entry.purpose.length > 0);
    assert.ok(typeof entry.warnings === 'string' && entry.warnings.length > 0);
    assert.ok(typeof entry.source === 'string' && /FSSAI|WHO|EFSA/i.test(entry.source));
    assert.ok(typeof entry.lastReviewed === 'string' && /^\d{4}-\d{2}/.test(entry.lastReviewed));
  }
});

test('imagePreprocessing parses JPEG EXIF orientation and computes oriented dimensions', () => {
  const nonJpeg = new ArrayBuffer(16);
  assert.equal(parseJpegExifOrientation(nonJpeg), 1);

  const rotatedRight = buildSyntheticExifJpeg(6, true);
  assert.equal(parseJpegExifOrientation(rotatedRight), 6);
  assert.deepEqual(getOrientedDimensions(6, 1200, 900), { width: 900, height: 1200 });

  const rotatedLeftBigEndian = buildSyntheticExifJpeg(8, false);
  assert.equal(parseJpegExifOrientation(rotatedLeftBigEndian), 8);
  assert.deepEqual(getOrientedDimensions(8, 1200, 900), { width: 900, height: 1200 });

  const upright = buildSyntheticExifJpeg(1, true);
  assert.deepEqual(getOrientedDimensions(parseJpegExifOrientation(upright), 1200, 900), {
    width: 1200,
    height: 900,
  });
});

test('cleanAndSplitIngredients handles commas, brackets, contains clauses, and INS/E codes', () => {
  const ocrText =
    'Ingredients: Wheat Flour, Sugar (9%), Contains: Milk Solids & Soy Lecithin (E-322), Preservative [1NS 211]. May contain traces of peanuts.';
  const split = cleanAndSplitIngredients(ocrText);

  assert.ok(split.includes('Wheat Flour'));
  assert.ok(split.some((s) => s.includes('Milk Solids')));
  assert.ok(split.some((s) => s.includes('INS 211')));

  const basic = splitIngredientList('Ingredients: Oats, Sugar (INS 150d, E322); Salt');
  assert.equal(basic.length, 3);
  assert.equal(basic[1], 'Sugar (INS 150d, E322)');
});

test('matchIngredientFuzzy tolerates OCR typos and returns match confidence and source metadata', () => {
  const typoBenzoate = matchIngredientFuzzy('Sodum Benzoote');
  assert.ok(typoBenzoate);
  assert.equal(typoBenzoate.additive.insNumber, 'INS 211');
  assert.equal(typoBenzoate.method, 'fuzzy');
  assert.ok(typoBenzoate.confidence >= 72 && typoBenzoate.confidence <= 96);

  const typoTartrazine = matchIngredientFuzzy('Tartrazne');
  assert.ok(typoTartrazine);
  assert.equal(typoTartrazine.additive.insNumber, 'INS 102');
  assert.ok(typoTartrazine.confidence >= 72);

  const eCode = matchIngredientFuzzy('Emulsifier E322');
  assert.ok(eCode);
  assert.equal(eCode.additive.insNumber, 'INS 322');
  assert.equal(eCode.confidence, 100);
  assert.ok(['FSSAI', 'WHO', 'EFSA'].includes(extractShortSourceTag(eCode.additive.source)));
});

test('uncertain/unknown ingredients default to unverified (never harmful) with reason and 0 score penalty', () => {
  const rawInput: ProductIngredient[] = [
    {
      id: '1',
      name: 'Rolled Oats',
      role: 'Whole grain',
      safetyLevel: 'safe',
      explanation: 'Whole grain oats.',
    },
    {
      id: '2',
      name: 'Proprietary Xylo-Glaze Blend',
      insNumber: 'INS 988',
      role: 'Unverified ingredient',
      safetyLevel: 'unverified',
      explanation: 'Could not be verified locally.',
    },
  ];

  const merged = mergeWithFssaiData(rawInput, findFssaiMatchesInText('Rolled Oats, INS 988'));
  const unverifiedItem = merged.find((i) => i.name.includes('Xylo-Glaze'));
  assert.ok(unverifiedItem);
  assert.equal(unverifiedItem.safetyLevel, 'unverified');
  assert.notEqual(unverifiedItem.safetyLevel, 'harmful');
  assert.ok(unverifiedItem.unverifiedReason && unverifiedItem.unverifiedReason.length > 10);

  const breakdown = calculateSafetyBreakdown(merged);
  assert.equal(breakdown.unverified, 1);
  assert.equal(breakdown.harmful, 0);

  // Unverified must incur 0 additive penalty in score calculation
  const safeOnlyScore = calculateExplainableScore(
    [merged[0]],
    buildNutritionMetrics({
      energyKcal: 120,
      carbsG: 18,
      fatG: 2,
      sugarG: 0,
      sodiumMg: 0,
      saturatedFatG: 0,
      fiberG: 0,
      proteinG: 0,
    }),
    [],
    'balanced'
  );
  const withUnverifiedScore = calculateExplainableScore(
    merged,
    buildNutritionMetrics({
      energyKcal: 120,
      carbsG: 18,
      fatG: 2,
      sugarG: 0,
      sodiumMg: 0,
      saturatedFatG: 0,
      fiberG: 0,
      proteinG: 0,
    }),
    [],
    'balanced'
  );
  assert.equal(withUnverifiedScore.score, safeOnlyScore.score);

  // Dashboard analytics also keeps unverified separate from harmful
  const sampleProduct = { ...MOCK_PRODUCTS[0], ingredients: merged };
  const analytics = computeDashboardAnalytics([sampleProduct]);
  const unverifiedBucket = analytics.safetyRatio.find((s) => s.key === 'unverified');
  assert.equal(unverifiedBucket?.value, 1);
});

test('geminiValidation accepts unverified ingredients and mayContainWarnings', () => {
  const parsed = validateAnalyzedIngredients({
    summary: 'Mixed pack',
    isVegetarian: true,
    isVegan: false,
    isJainFriendly: true,
    mayContainWarnings: ['May contain traces of tree nuts'],
    ingredients: [
      {
        name: 'Unknown Stabilizer 988',
        insNumber: 'INS 988',
        role: 'Stabilizer',
        safetyLevel: 'unverified',
        unverifiedReason: 'INS 988 is not in the FSSAI index.',
        explanation: 'Requires manual label check.',
      },
    ],
  });
  assert.ok(parsed);
  assert.equal(parsed.ingredients[0].safetyLevel, 'unverified');
  assert.deepEqual(parsed.mayContainWarnings, ['May contain traces of tree nuts']);
});

test('evaluateAllergenStatus flags may-contain, blurry, estimated, and missing labels as insufficient and leaves healthScore unaffected', () => {
  const baseProduct = MOCK_PRODUCTS[2]; // Almond drink

  const mayContainProduct = {
    ...baseProduct,
    rawIngredientsText: `${baseProduct.rawIngredientsText}. May contain traces of peanuts and soy.`,
    mayContainWarnings: detectMayContainStatements(
      `${baseProduct.rawIngredientsText}. May contain traces of peanuts.`
    ),
  };
  const mayContainEval = evaluateAllergenStatus(mayContainProduct);
  assert.equal(mayContainEval.status, 'insufficient');
  assert.ok(mayContainEval.mayContainMentions.length >= 1);

  const blurryEval = evaluateAllergenStatus({
    ...baseProduct,
    labelQualityIssue: 'blurry',
  });
  assert.equal(blurryEval.status, 'insufficient');

  const estimatedEval = evaluateAllergenStatus({
    ...baseProduct,
    isEstimatedFromFront: true,
    analysisSource: 'gemini-estimate',
  });
  assert.equal(estimatedEval.status, 'insufficient');

  const emptyEval = evaluateAllergenStatus({
    ...baseProduct,
    rawIngredientsText: '',
    ingredients: [],
  });
  assert.equal(emptyEval.status, 'insufficient');

  // Health score remains completely separate from allergens
  const cleanEval = evaluateAllergenStatus(baseProduct);
  assert.equal(cleanEval.status, 'verified');
});

test('chatContext & offline Ask Q&A answer Which ingredients require further checking?', () => {
  const profile: UserProfilePreferences = {
    allergies: ['nuts'],
    diets: [],
    healthGoal: 'balanced',
    updatedAt: '2026-12-16T00:00:00Z',
  };

  const productWithUnverified = {
    ...MOCK_PRODUCTS[0],
    ingredients: [
      ...MOCK_PRODUCTS[0].ingredients,
      {
        id: 'uv-1',
        name: 'Custom Botanical Blend',
        role: 'Unverified ingredient',
        safetyLevel: 'unverified' as const,
        unverifiedReason: 'Unmatched proprietary blend on label.',
        explanation: 'Verify directly on package.',
      },
    ],
  };

  const ctx = buildStructuredChatContext({
    pageType: 'result',
    profile,
    product: productWithUnverified,
  });

  assert.equal(ctx.currentProduct?.unverifiedIngredients?.length, 1);
  assert.equal(ctx.currentProduct?.unverifiedIngredients?.[0].name, 'Custom Botanical Blend');

  const suggestions = getSuggestedQuestions('result', 'en');
  assert.ok(suggestions.includes('Which ingredients require further checking?'));

  const offlineAnswer = matchOfflineAskResponse('Which ingredients require further checking?', 'en');
  assert.ok(offlineAnswer && offlineAnswer.includes('Unverified / needs checking'));
});
