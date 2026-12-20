import { test } from 'vitest';
import assert from 'node:assert/strict';
import { MOCK_PRODUCTS } from '../data/mockProducts';
import { ProductAnalysis } from '../types/ingredient';
import {
  compareMultipleProducts,
  computeDashboardAnalytics,
  filterAndSortHistory,
} from './phase3Logic';

test('MOCK_PRODUCTS provides 5 pre-analyzed products for offline Demo Mode', () => {
  assert.equal(MOCK_PRODUCTS.length, 5);
  const ids = new Set(MOCK_PRODUCTS.map((p) => p.id));
  assert.equal(ids.size, 5);
  assert.ok(ids.has('oat-digestive-biscuits'));
  assert.ok(ids.has('masala-instant-noodles'));
  assert.ok(ids.has('almond-brew-unsweetened'));
  assert.ok(ids.has('berry-cola-soda'));
  assert.ok(ids.has('peanut-protein-crunch-bar'));
});

test('filterAndSortHistory filters by query, safety level, date window, and favorites', () => {
  const nowMs = Date.UTC(2026, 11, 10, 12, 0, 0);
  const items: ProductAnalysis[] = [
    { ...MOCK_PRODUCTS[2], scannedAt: new Date(nowMs - 2 * 86_400_000).toISOString(), isFavorite: true },
    { ...MOCK_PRODUCTS[0], scannedAt: new Date(nowMs - 12 * 86_400_000).toISOString(), isFavorite: false },
    { ...MOCK_PRODUCTS[1], scannedAt: new Date(nowMs - 45 * 86_400_000).toISOString(), isFavorite: true },
  ];

  const favOnly = filterAndSortHistory(
    items,
    { query: '', scoreFilter: 'all', safetyFilter: 'all', dateFilter: 'all', favoritesOnly: true },
    nowMs
  );
  assert.equal(favOnly.length, 2);
  assert.equal(favOnly[0].id, MOCK_PRODUCTS[2].id);

  const safeLast7Days = filterAndSortHistory(
    items,
    { query: '', scoreFilter: 'all', safetyFilter: 'safeOnly', dateFilter: '7d', favoritesOnly: false },
    nowMs
  );
  assert.equal(safeLast7Days.length, 1);
  assert.equal(safeLast7Days[0].id, 'almond-brew-unsweetened');

  const harmfulOnly = filterAndSortHistory(
    items,
    { query: 'noodles', scoreFilter: 'all', safetyFilter: 'hasHarmful', dateFilter: 'all', favoritesOnly: false },
    nowMs
  );
  assert.equal(harmfulOnly.length, 1);
  assert.equal(harmfulOnly[0].id, 'masala-instant-noodles');
});

test('compareMultipleProducts handles 2 and 3 products and picks winner + extremes', () => {
  const biscuit = MOCK_PRODUCTS[0];
  const noodles = MOCK_PRODUCTS[1];
  const almond = MOCK_PRODUCTS[2];

  const comparison = compareMultipleProducts([biscuit, noodles, almond]);
  assert.equal(comparison.winnerId, almond.id);
  assert.equal(comparison.lowestSugarId, almond.id);
  assert.equal(comparison.fewestHarmfulId, biscuit.id === almond.id ? biscuit.id : 'tie');
  assert.equal(comparison.harmfulCounts[noodles.id], 2);
  assert.ok(comparison.fallbackVerdict.includes(almond.name));
});

test('computeDashboardAnalytics calculates average score, safety ratio, and top bad additives', () => {
  const analytics = computeDashboardAnalytics(MOCK_PRODUCTS);
  assert.ok(analytics.averageScore > 0 && analytics.averageScore <= 100);
  assert.equal(analytics.scoreTrend.length, 5);

  const safeBucket = analytics.safetyRatio.find((s) => s.key === 'safe');
  const cautionBucket = analytics.safetyRatio.find((s) => s.key === 'caution');
  const harmfulBucket = analytics.safetyRatio.find((s) => s.key === 'harmful');
  assert.ok((safeBucket?.value ?? 0) > 0);
  assert.ok((cautionBucket?.value ?? 0) > 0);
  assert.ok((harmfulBucket?.value ?? 0) > 0);

  assert.ok(analytics.topBadIngredients.length > 0);
  assert.equal(analytics.topBadIngredients[0].safetyLevel, 'harmful');
});
