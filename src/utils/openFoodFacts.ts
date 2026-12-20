import { BarcodeLookupResponse, ImageSourceType, NutritionMetric } from '../types/ingredient';
import { isIndianPackagedProduct } from './indianVerification';

const OFF_CACHE_KEY = 'labelsense_off_cache_v1';
const OFF_CACHE_TTL_MS = 30 * 86_400_000; // 30 days
const OFF_CACHE_MAX_ENTRIES = 60;

interface CachedOffEntry {
  cachedAt: number;
  response: BarcodeLookupResponse;
}

const memoryCache = new Map<string, CachedOffEntry>();

const LEGACY_DEMO_IMAGE_MAP: Record<string, string> = {
  '/src/assets/images/product_oat_biscuits_1797077397618.jpg': '/demo/oat-biscuits.jpg',
  '/src/assets/images/product_masala_noodles_1797077399208.jpg': '/demo/masala-noodles.jpg',
  '/src/assets/images/product_almond_drink_1797077399894.jpg': '/demo/almond-drink.jpg',
  '/src/assets/images/product_berry_cola_1797079605017.jpg': '/demo/berry-cola.jpg',
  '/src/assets/images/product_peanut_bar_1797079604393.jpg': '/demo/peanut-bar.jpg',
};

export function normalizeLegacyDemoImageUrl(url?: string | null): string {
  if (!url) return '';
  const trimmed = url.trim();
  return LEGACY_DEMO_IMAGE_MAP[trimmed] || trimmed;
}

export function resolveProductImage(options: {
  userUploadUrl?: string | null;
  openFoodFactsUrl?: string | null;
  demoUrl?: string | null;
}): { url: string; source: ImageSourceType } {
  const userUrl = normalizeLegacyDemoImageUrl(options.userUploadUrl);
  if (userUrl) {
    return { url: userUrl, source: 'user-upload' };
  }

  const offUrl = (options.openFoodFactsUrl || '').trim();
  if (offUrl) {
    return { url: offUrl, source: 'openfoodfacts' };
  }

  const demoUrl = normalizeLegacyDemoImageUrl(options.demoUrl);
  if (demoUrl) {
    return { url: demoUrl, source: 'demo' };
  }

  return { url: '', source: 'placeholder' };
}

export type CategoryIconKey =
  | 'biscuit'
  | 'noodles'
  | 'drink'
  | 'milk'
  | 'protein'
  | 'chocolate'
  | 'snack'
  | 'package';

export function getCategoryIconKey(category?: string): CategoryIconKey {
  const lower = (category || '').toLowerCase();
  if (/biscuit|cookie|bakery|bread|cereal|cracker|oat/.test(lower)) return 'biscuit';
  if (/noodle|pasta|instant|meal|soup|ramen/.test(lower)) return 'noodles';
  if (/milk|dairy|almond|soy|plant-based|yogurt|curd/.test(lower)) return 'milk';
  if (/soda|cola|carbonated|beverage|drink|juice|tea|coffee/.test(lower)) return 'drink';
  if (/protein|bar|nutrition|energy|fitness/.test(lower)) return 'protein';
  if (/chocolate|spread|candy|sweet|dessert/.test(lower)) return 'chocolate';
  if (/chip|snack|namkeen|crisp|nut/.test(lower)) return 'snack';
  return 'package';
}

export interface RawOpenFoodFactsResponse {
  status?: number;
  product?: {
    product_name?: string;
    product_name_en?: string;
    brands?: string;
    quantity?: string;
    categories?: string;
    serving_size?: string;
    ingredients_text?: string;
    ingredients_text_en?: string;
    image_front_url?: string;
    image_url?: string;
    image_front_small_url?: string;
    nutriments?: Record<string, number | string>;
    labels_tags?: string[];
    countries_tags?: string[];
  };
}

export function parseOpenFoodFactsProduct(
  barcode: string,
  payload: RawOpenFoodFactsResponse | null | undefined
): BarcodeLookupResponse {
  const p = payload?.product;
  if (!payload || payload.status !== 1 || !p) {
    return { found: false, barcode, source: 'none' };
  }

  const ingredientsText = (p.ingredients_text_en || p.ingredients_text || '').trim();
  const productName = (p.product_name_en || p.product_name || '').trim() || `Product ${barcode}`;
  const brand = (p.brands || '').trim() || 'Unknown Brand';
  const quantity = (p.quantity || '').trim();
  const servingSize = (p.serving_size || quantity || '100 g').trim();
  const category =
    (p.categories || 'Packaged Food')
      .split(',')[0]
      .replace(/^en:/, '')
      .trim() || 'Packaged Food';

  const imageUrl = (p.image_front_url || p.image_url || p.image_front_small_url || '').trim();
  const imageSource: ImageSourceType = imageUrl ? 'openfoodfacts' : 'placeholder';

  if (!ingredientsText && !imageUrl && !p.product_name) {
    return { found: false, barcode, source: 'none' };
  }

  const countriesTags = Array.isArray(p.countries_tags)
    ? p.countries_tags.filter((t): t is string => typeof t === 'string')
    : [];
  const isIndianProduct = isIndianPackagedProduct({
    barcode,
    brand,
    productName,
    countriesTags,
  });

  const n = p.nutriments || {};
  const missingFields: Array<NutritionMetric['key']> = [];
  const readNum = (
    key: NutritionMetric['key'],
    raw: number | string | undefined,
    scale = 1,
    decimals = 1
  ): number => {
    if (raw === undefined || raw === null || raw === '') {
      missingFields.push(key);
      return 0;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) {
      missingFields.push(key);
      return 0;
    }
    const scaled = parsed * scale;
    return decimals === 0 ? Math.round(scaled) : Number(scaled.toFixed(decimals));
  };

  const energyRaw = n['energy-kcal_100g'] ?? n['energy-kcal'];
  const sodiumRaw = n['sodium_100g'];

  return {
    found: true,
    barcode,
    source: 'openfoodfacts',
    imageUrl,
    imageSource,
    quantity: quantity || undefined,
    isIndianProduct,
    countriesTags,
    extracted: {
      productName,
      brand,
      category,
      servingSize,
      quantity: quantity || undefined,
      isIndianProduct,
      countriesTags,
      offIngredientsText: ingredientsText || undefined,
      claims: Array.isArray(p.labels_tags)
        ? p.labels_tags.slice(0, 4).map((tag) => tag.replace(/^en:/, '').replace(/-/g, ' '))
        : [],
      ingredientsText:
        ingredientsText ||
        `Ingredients list not provided on Open Food Facts for ${productName}; edit before analyzing.`,
      qualityIssue: 'ok',
      nutrition: {
        energyKcal: readNum('energy', energyRaw, 1, 0),
        proteinG: readNum('protein', n['proteins_100g'], 1, 1),
        carbsG: readNum('carbs', n['carbohydrates_100g'], 1, 1),
        sugarG: readNum('sugar', n['sugars_100g'], 1, 1),
        fatG: readNum('fat', n['fat_100g'], 1, 1),
        saturatedFatG: readNum('saturatedFat', n['saturated-fat_100g'], 1, 1),
        fiberG: readNum('fiber', n['fiber_100g'], 1, 1),
        sodiumMg: readNum('sodium', sodiumRaw, 1000, 0),
        nutritionBasis: 'per_100g',
        missingFields,
      },
    },
  };
}

function readLocalCacheMap(): Record<string, CachedOffEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(OFF_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, CachedOffEntry>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeLocalCacheMap(map: Record<string, CachedOffEntry>): void {
  if (typeof window === 'undefined') return;
  try {
    const entries = Object.entries(map)
      .sort((a, b) => b[1].cachedAt - a[1].cachedAt)
      .slice(0, OFF_CACHE_MAX_ENTRIES);
    window.localStorage.setItem(OFF_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore storage quota errors
  }
}

export function getCachedOpenFoodFacts(
  barcode: string,
  nowMs = Date.now()
): BarcodeLookupResponse | null {
  const cleanCode = barcode.trim();
  if (!cleanCode) return null;

  const mem = memoryCache.get(cleanCode);
  if (mem) {
    if (nowMs - mem.cachedAt <= OFF_CACHE_TTL_MS) {
      return mem.response;
    }
    memoryCache.delete(cleanCode);
  }

  const storedMap = readLocalCacheMap();
  const stored = storedMap[cleanCode];
  if (!stored) return null;

  if (nowMs - stored.cachedAt > OFF_CACHE_TTL_MS) {
    delete storedMap[cleanCode];
    writeLocalCacheMap(storedMap);
    return null;
  }

  memoryCache.set(cleanCode, stored);
  return stored.response;
}

export function setCachedOpenFoodFacts(
  barcode: string,
  response: BarcodeLookupResponse,
  nowMs = Date.now()
): void {
  const cleanCode = barcode.trim();
  if (!cleanCode || !response.found) return;

  const entry: CachedOffEntry = { cachedAt: nowMs, response };
  memoryCache.set(cleanCode, entry);

  const storedMap = readLocalCacheMap();
  storedMap[cleanCode] = entry;
  writeLocalCacheMap(storedMap);
}

export function clearOpenFoodFactsCache(): void {
  memoryCache.clear();
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(OFF_CACHE_KEY);
    } catch {
      // ignore
    }
  }
}

export async function fetchOpenFoodFactsDirect(
  barcode: string
): Promise<BarcodeLookupResponse> {
  const cleanCode = barcode.trim();
  if (!cleanCode) {
    return { found: false, barcode: cleanCode, source: 'none' };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6500);
  try {
    const res = await fetch(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(cleanCode)}.json`,
      { signal: controller.signal }
    );
    if (!res.ok) {
      return { found: false, barcode: cleanCode, source: 'none' };
    }
    const payload = (await res.json()) as RawOpenFoodFactsResponse;
    return parseOpenFoodFactsProduct(cleanCode, payload);
  } catch {
    return { found: false, barcode: cleanCode, source: 'none' };
  } finally {
    clearTimeout(timeoutId);
  }
}
