import { test } from 'vitest';
import assert from 'node:assert/strict';
import { MOCK_PRODUCTS } from '../data/mockProducts';
import { UserProfilePreferences } from '../types/ingredient';
import { detectAllergenAlerts } from './analysisLogic';
import {
  buildNutritionMetrics,
  detectHiddenSugars,
  detectMisleadingClaims,
} from './detectors';
import {
  extractInsCodesFromText,
  findFssaiMatchesInText,
  mergeWithFssaiData,
} from './fssaiMatcher';
import {
  validateAnalyzedIngredients,
  validateExtractedLabel,
  validateIngredientExplanation,
} from './geminiValidation';
import { calculateExplainableScore } from './score';

test('fssaiMatcher extracts INS and E-numbers and merges local FSSAI safety levels', () => {
  const text = 'Refined flour, E319, Sunset Yellow (INS 110), Guar Gum';
  const codes = extractInsCodesFromText(text);
  assert.ok(codes.includes('INS 319'));
  assert.ok(codes.includes('INS 110'));

  const matches = findFssaiMatchesInText(text);
  assert.ok(matches.some((m) => m.insNumber === 'INS 319' && m.safetyLevel === 'harmful'));
  assert.ok(matches.some((m) => m.insNumber === 'INS 110' && m.safetyLevel === 'harmful'));

  const merged = mergeWithFssaiData(
    [
      {
        id: '1',
        name: 'TBHQ',
        insNumber: 'INS 319',
        role: 'Antioxidant',
        safetyLevel: 'caution',
        explanation: 'AI note',
      },
    ],
    matches
  );
  assert.equal(merged[0].safetyLevel, 'harmful');
  assert.equal(merged[0].fssaiMatched, true);
});

test('detectHiddenSugars and detectMisleadingClaims flag sugar aliases and mismatched claims', () => {
  const hidden = detectHiddenSugars('Whole wheat, Maltodextrin, Invert Sugar Syrup, Oats');
  assert.ok(hidden.some((h) => h.alias === 'maltodextrin'));
  assert.ok(hidden.some((h) => h.alias === 'invert sugar'));

  const nutrition = buildNutritionMetrics({
    energyKcal: 200,
    proteinG: 4,
    carbsG: 30,
    sugarG: 6,
    fatG: 5,
    saturatedFatG: 1,
    fiberG: 2,
    sodiumMg: 180,
  });

  const claims = detectMisleadingClaims(
    ['No Added Sugar', 'Natural'],
    'Refined wheat flour, maltodextrin, INS 110',
    [
      {
        id: 'x',
        name: 'Sunset Yellow FCF',
        insNumber: 'INS 110',
        role: 'Dye',
        safetyLevel: 'harmful',
        explanation: 'Synthetic dye',
      },
    ],
    nutrition
  );

  assert.equal(claims.find((c) => c.claim === 'No Added Sugar')?.verdict, 'misleading');
  assert.equal(claims.find((c) => c.claim === 'Natural')?.verdict, 'misleading');
});

test('detectAllergenAlerts catches hidden allergen names such as casein -> lactose', () => {
  const biscuits = MOCK_PRODUCTS.find((p) => p.id === 'oat-digestive-biscuits')!;
  const profile: UserProfilePreferences = {
    allergies: ['lactose'],
    diets: [],
    updatedAt: '2026-12-12T00:00:00Z',
  };

  const alerts = detectAllergenAlerts(biscuits, profile);
  const lactoseAlert = alerts.find((a) => a.key === 'lactose');
  assert.ok(lactoseAlert);
  assert.ok(lactoseAlert.hiddenMatches?.some((h) => h.includes('casein')));
});

test('calculateExplainableScore changes with Health Goal mode', () => {
  const noodles = MOCK_PRODUCTS.find((p) => p.id === 'masala-instant-noodles')!;
  const balanced = calculateExplainableScore(
    noodles.ingredients,
    noodles.nutrition,
    noodles.claims,
    'balanced'
  );
  const kids = calculateExplainableScore(
    noodles.ingredients,
    noodles.nutrition,
    noodles.claims,
    'kids'
  );

  assert.ok(kids.score < balanced.score, 'Kids mode should penalize synthetic dye + sodium more heavily');
  assert.ok(balanced.loweredBy.length > 0);
});

test('geminiValidation rejects malformed outputs and accepts valid shapes', () => {
  assert.equal(validateExtractedLabel({ productName: 'X', ingredientsText: '' }), null);
  assert.ok(
    validateExtractedLabel({
      productName: 'Biscuit',
      ingredientsText: 'Oats, wheat',
      qualityIssue: 'ok',
      nutrition: { energyKcal: 120, sugarG: 3 },
    })
  );

  assert.equal(validateAnalyzedIngredients({ summary: 'ok', ingredients: [] }), null);
  assert.ok(
    validateAnalyzedIngredients({
      summary: 'Clean snack',
      isVegetarian: true,
      isVegan: true,
      isJainFriendly: true,
      ingredients: [
        { name: 'Oats', role: 'Grain', safetyLevel: 'safe', explanation: 'Whole grain.' },
      ],
    })
  );

  assert.equal(validateIngredientExplanation({}), null);
  assert.ok(
    validateIngredientExplanation({
      ingredientName: 'Oats',
      simpleExplanation: 'Whole grain oats.',
      whyUsed: 'Base flour.',
      healthierAlternatives: ['Steel-cut oats'],
      safetyContext: 'Safe for most people.',
    })
  );
});
