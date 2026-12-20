import { test } from 'vitest';
import assert from 'node:assert/strict';
import fssaiRaw from '../data/fssai.json' with { type: 'json' };
import { MOCK_PRODUCTS } from '../data/mockProducts';
import { FssaiAdditive, UserProfilePreferences } from '../types/ingredient';
import {
  calculateSafetyBreakdown,
  compareProducts,
  detectAllergenAlerts,
  filterFssaiAdditives,
  getScoreCategory,
} from './analysisLogic';

const fssaiList = fssaiRaw as FssaiAdditive[];

test('fssai.json contains exact 202 valid additive entries', () => {
  assert.equal(fssaiList.length, 202);
  for (const item of fssaiList) {
    assert.ok(item.name.length > 0);
    assert.ok(item.insNumber.startsWith('INS '));
    assert.ok(item.category.length > 0);
    assert.ok(['safe', 'caution', 'harmful'].includes(item.safetyLevel));
    assert.ok(item.note.length > 0);
  }
});

test('getScoreCategory classifies health scores accurately', () => {
  assert.equal(getScoreCategory(91), 'good');
  assert.equal(getScoreCategory(75), 'good');
  assert.equal(getScoreCategory(64), 'moderate');
  assert.equal(getScoreCategory(39), 'poor');
});

test('calculateSafetyBreakdown counts safe, caution, and harmful ingredients', () => {
  const noodles = MOCK_PRODUCTS.find((p) => p.id === 'masala-instant-noodles')!;
  const breakdown = calculateSafetyBreakdown(noodles.ingredients);
  assert.equal(breakdown.total, 8);
  assert.equal(breakdown.safe, 2);
  assert.equal(breakdown.caution, 4);
  assert.equal(breakdown.harmful, 2);
});

test('detectAllergenAlerts flags user allergies and Jain/Vegan preferences', () => {
  const noodles = MOCK_PRODUCTS.find((p) => p.id === 'masala-instant-noodles')!;
  const profile: UserProfilePreferences = {
    allergies: ['gluten', 'soy'],
    diets: ['jain', 'lowSodium'],
    updatedAt: '2026-12-12T00:00:00Z',
  };

  const alerts = detectAllergenAlerts(noodles, profile);
  const keys = alerts.map((a) => a.key);
  assert.ok(keys.includes('gluten'));
  assert.ok(keys.includes('soy'));
  assert.ok(keys.includes('jain'));
  assert.ok(keys.includes('lowSodium'));
});

test('filterFssaiAdditives filters by INS number, category, and safety level', () => {
  const byIns = filterFssaiAdditives(fssaiList, '319', 'all', 'all');
  assert.equal(byIns.length, 1);
  assert.equal(byIns[0].insNumber, 'INS 319');

  const harmfulColours = filterFssaiAdditives(fssaiList, '', 'Colour', 'harmful');
  assert.ok(harmfulColours.length >= 5);
  assert.ok(harmfulColours.every((i) => i.category === 'Colour' && i.safetyLevel === 'harmful'));
});

test('compareProducts picks healthier product and macro winners', () => {
  const oats = MOCK_PRODUCTS.find((p) => p.id === 'oat-digestive-biscuits')!;
  const noodles = MOCK_PRODUCTS.find((p) => p.id === 'masala-instant-noodles')!;
  const summary = compareProducts(oats, noodles);

  assert.equal(summary.healthierProductId, oats.id);
  assert.equal(summary.sodiumWinnerId, oats.id);
  assert.equal(summary.fiberWinnerId, oats.id);
  assert.equal(summary.sugarWinnerId, noodles.id);
});
