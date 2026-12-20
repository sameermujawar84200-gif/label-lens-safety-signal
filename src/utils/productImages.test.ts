import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MOCK_PRODUCTS } from '../data/mockProducts';
import {
  clearOpenFoodFactsCache,
  getCachedOpenFoodFacts,
  getCategoryIconKey,
  parseOpenFoodFactsProduct,
  resolveProductImage,
  setCachedOpenFoodFacts,
} from './openFoodFacts';
import { getDashboardProductHighlights } from './phase3Logic';

test('MOCK_PRODUCTS use /demo/ bundled image paths with demo imageSource and files exist', () => {
  for (const product of MOCK_PRODUCTS) {
    assert.ok(product.imageUrl.startsWith('/demo/'), `Expected /demo/ path for ${product.id}`);
    assert.equal(product.imageSource, 'demo');
    assert.ok(product.quantity && product.quantity.length > 0);
    const diskPath = path.resolve(process.cwd(), 'public', product.imageUrl.slice(1));
    assert.ok(fs.existsSync(diskPath), `Missing demo image asset: ${diskPath}`);
  }
});

test('resolveProductImage follows priority: user upload > Open Food Facts > demo > placeholder', () => {
  const userFirst = resolveProductImage({
    userUploadUrl: 'data:image/jpeg;base64,abc',
    openFoodFactsUrl: 'https://images.openfoodfacts.org/front.jpg',
    demoUrl: '/demo/oat-biscuits.jpg',
  });
  assert.deepEqual(userFirst, {
    url: 'data:image/jpeg;base64,abc',
    source: 'user-upload',
  });

  const offSecond = resolveProductImage({
    userUploadUrl: '',
    openFoodFactsUrl: 'https://images.openfoodfacts.org/front.jpg',
    demoUrl: '/demo/oat-biscuits.jpg',
  });
  assert.deepEqual(offSecond, {
    url: 'https://images.openfoodfacts.org/front.jpg',
    source: 'openfoodfacts',
  });

  const demoThird = resolveProductImage({
    openFoodFactsUrl: '',
    demoUrl: '/src/assets/images/product_oat_biscuits_1797077397618.jpg',
  });
  assert.deepEqual(demoThird, {
    url: '/demo/oat-biscuits.jpg',
    source: 'demo',
  });

  const placeholderFourth = resolveProductImage({});
  assert.deepEqual(placeholderFourth, {
    url: '',
    source: 'placeholder',
  });
});

test('parseOpenFoodFactsProduct extracts product name, brand, quantity, and image_front_url with image_url fallback', () => {
  const withFrontUrl = parseOpenFoodFactsProduct('3017620422003', {
    status: 1,
    product: {
      product_name: 'Nutella',
      brands: 'Ferrero',
      quantity: '400 g',
      categories: 'Spreads, Chocolate spreads',
      serving_size: '15 g',
      ingredients_text: 'Sugar, Palm Oil, Hazelnuts, Skimmed Milk Powder, Fat-Reduced Cocoa',
      image_front_url: 'https://images.openfoodfacts.org/nutella_front.jpg',
      image_url: 'https://images.openfoodfacts.org/nutella_fallback.jpg',
      nutriments: {
        'energy-kcal_100g': 539,
        sugars_100g: 56.3,
        sodium_100g: 0.042,
      },
    },
  });

  assert.equal(withFrontUrl.found, true);
  assert.equal(withFrontUrl.source, 'openfoodfacts');
  assert.equal(withFrontUrl.imageUrl, 'https://images.openfoodfacts.org/nutella_front.jpg');
  assert.equal(withFrontUrl.imageSource, 'openfoodfacts');
  assert.equal(withFrontUrl.quantity, '400 g');
  assert.equal(withFrontUrl.extracted?.productName, 'Nutella');
  assert.equal(withFrontUrl.extracted?.brand, 'Ferrero');
  assert.equal(withFrontUrl.extracted?.nutrition.sodiumMg, 42);

  const fallbackImageUrl = parseOpenFoodFactsProduct('5449000000996', {
    status: 1,
    product: {
      product_name: 'Coca-Cola Original Taste',
      brands: 'Coca-Cola',
      quantity: '330 ml',
      image_url: 'https://images.openfoodfacts.org/coke_fallback.jpg',
      ingredients_text: 'Carbonated Water, Sugar, Colour (Caramel E150d), Phosphoric Acid',
    },
  });
  assert.equal(fallbackImageUrl.found, true);
  assert.equal(fallbackImageUrl.imageUrl, 'https://images.openfoodfacts.org/coke_fallback.jpg');

  const notFound = parseOpenFoodFactsProduct('0000000000000', { status: 0 });
  assert.equal(notFound.found, false);
});

test('Open Food Facts cache stores and retrieves entries offline within TTL', () => {
  clearOpenFoodFactsCache();
  const sample = parseOpenFoodFactsProduct('3017620422003', {
    status: 1,
    product: {
      product_name: 'Nutella',
      brands: 'Ferrero',
      quantity: '400 g',
      image_front_url: 'https://images.openfoodfacts.org/nutella_front.jpg',
      ingredients_text: 'Sugar, Palm Oil, Hazelnuts',
    },
  });

  const baseNow = 1_700_000_000_000;
  setCachedOpenFoodFacts('3017620422003', sample, baseNow);

  const hit = getCachedOpenFoodFacts('3017620422003', baseNow + 60_000);
  assert.ok(hit);
  assert.equal(hit.extracted?.productName, 'Nutella');

  const expired = getCachedOpenFoodFacts('3017620422003', baseNow + 40 * 86_400_000);
  assert.equal(expired, null);
  clearOpenFoodFactsCache();
});

test('getCategoryIconKey maps food categories to appropriate placeholder icon keys', () => {
  assert.equal(getCategoryIconKey('Biscuits & Bakery'), 'biscuit');
  assert.equal(getCategoryIconKey('Instant Meals & Noodles'), 'noodles');
  assert.equal(getCategoryIconKey('Carbonated Beverages'), 'drink');
  assert.equal(getCategoryIconKey('Plant-Based Beverages'), 'milk');
  assert.equal(getCategoryIconKey('Protein & Energy Bars'), 'protein');
  assert.equal(getCategoryIconKey('Unknown Stuff'), 'package');
});

test('getDashboardProductHighlights returns recently scanned and lowest-scoring scans correctly', () => {
  const highlights = getDashboardProductHighlights(MOCK_PRODUCTS, 3);
  assert.equal(highlights.recentlyScanned.length, 3);
  assert.equal(highlights.recentlyScanned[0].id, 'almond-brew-unsweetened');

  assert.equal(highlights.worstProductsScanned.length, 3);
  assert.equal(highlights.worstProductsScanned[0].id, 'berry-cola-soda');
  assert.equal(highlights.worstProductsScanned[1].id, 'masala-instant-noodles');
});
