import { test } from 'vitest';
import assert from 'node:assert/strict';
import { CaptureFrameItem } from '../types/ingredient';
import { validateVisionFrameDetection } from './geminiValidation';
import {
  chunkIngredientItems,
  getGuidanceStatusKey,
  mergeCapturedFrames,
  mergeIngredientsText,
  splitIngredientList,
} from './scanSession';

test('splitIngredientList preserves commas inside parentheses and handles Hindi/Marathi headers', () => {
  const raw =
    'Ingredients: Refined Wheat Flour (Maida), Permitted Colours (INS 102, INS 110), Sugar; Palm Oil (8.5%).';
  const items = splitIngredientList(raw);
  assert.deepEqual(items, [
    'Refined Wheat Flour (Maida)',
    'Permitted Colours (INS 102, INS 110)',
    'Sugar',
    'Palm Oil (8.5%)',
  ]);

  const hiRaw = 'सामग्री: गेहूँ का आटा, पाम ऑयल, आयोडीन युक्त नमक।';
  const hiItems = splitIngredientList(hiRaw);
  assert.equal(hiItems.length, 3);
  assert.equal(hiItems[2], 'आयोडीन युक्त नमक');
});

test('chunkIngredientItems splits 24 ingredients into complete batches with zero drops', () => {
  const items = Array.from({ length: 24 }, (_, idx) => `Ingredient ${idx + 1}`);
  const chunks = chunkIngredientItems(items, 10);
  assert.equal(chunks.length, 3);
  assert.equal(chunks.flat().length, 24);
  assert.equal(chunks[2][3], 'Ingredient 24');
});

test('mergeIngredientsText deduplicates overlapping items from partial frames', () => {
  const first = 'Refined Wheat Flour, Palm Oil, Salt';
  const second = 'Palm Oil, Salt, Sugar, INS 635';
  const merged = mergeIngredientsText(first, second);
  assert.equal(merged, 'Refined Wheat Flour, Palm Oil, Salt, Sugar, INS 635');
});

test('mergeCapturedFrames gives back label priority and preserves front name/claims/barcode', () => {
  const frames: CaptureFrameItem[] = [
    {
      id: 'f1',
      previewUrl: 'data:image/jpeg;base64,front',
      base64: 'front',
      mimeType: 'image/jpeg',
      capturedAt: '2026-12-14T10:00:00Z',
      detection: {
        side: 'front',
        productName: 'Maggi Masala Noodles',
        brand: 'Nestle',
        variant: '2-Minute Masala',
        category: 'Instant Noodles',
        packSize: '70 g',
        barcodeNumber: '8901058000238',
        ingredientsText: '',
        nutritionFacts: {},
        claims: ['Made with Choicest Spices'],
        language: 'en',
        confidence: 92,
        qualityIssue: 'ok',
        guidance: 'ok',
      },
    },
    {
      id: 'f2',
      previewUrl: 'data:image/jpeg;base64,back',
      base64: 'back',
      mimeType: 'image/jpeg',
      capturedAt: '2026-12-14T10:00:10Z',
      detection: {
        side: 'back',
        productName: 'Packaged Food Product',
        brand: 'Unknown Brand',
        category: 'Packaged Food',
        ingredientsText: 'Refined wheat flour, Palm oil, Salt, INS 635',
        nutritionFacts: { servingSize: '70 g', energyKcal: 310, sodiumMg: 820 },
        claims: [],
        language: 'en',
        confidence: 90,
        qualityIssue: 'ok',
        guidance: 'ok',
      },
    },
  ];

  const merged = mergeCapturedFrames(frames);
  assert.equal(merged.extracted.productName, 'Maggi Masala Noodles');
  assert.equal(merged.extracted.brand, 'Nestle');
  assert.equal(merged.hasBackIngredients, true);
  assert.equal(merged.hasNutritionTable, true);
  assert.equal(merged.bestBarcode, '8901058000238');
  assert.equal(merged.extracted.nutrition.sodiumMg, 820);
  assert.ok(merged.capturedSides.includes('front') && merged.capturedSides.includes('back'));
});

test('validateVisionFrameDetection accepts valid Gemini frame output and getGuidanceStatusKey maps chips', () => {
  const parsed = validateVisionFrameDetection({
    side: 'front',
    productName: 'Parle-G',
    brand: 'Parle',
    ingredientsText: '',
    confidence: 88,
    qualityIssue: 'ok',
    guidance: 'ok',
  });
  assert.ok(parsed);
  const chip = getGuidanceStatusKey(parsed);
  assert.equal(chip.key, 'smartScan.statusFrontDetected');
  assert.equal(chip.tone, 'emerald');
});
