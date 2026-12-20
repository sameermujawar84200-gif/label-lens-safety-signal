import { NutritionBasis, NutritionMetric, ProductAnalysis } from '../types/ingredient';

export const NOT_AVAILABLE_LABEL = 'not available on the pack';

/**
 * Extracts a numeric gram/ml serving weight from strings like "30 g (2 biscuits)",
 * "1 pack (75g)", "200 ml", or "100 g". Returns null when weight cannot be determined.
 */
export function parseServingSizeGrams(servingSize?: string): {
  grams: number | null;
  unit: 'g' | 'ml';
} {
  if (!servingSize || typeof servingSize !== 'string') {
    return { grams: null, unit: 'g' };
  }
  const clean = servingSize.trim().toLowerCase();
  const unitMatch = clean.match(/(\d+(?:\.\d+)?)\s*(g|gm|gms|gram|grams|ml|millilitre|milliliter|l|litre|liter)\b/);
  if (!unitMatch) {
    return { grams: null, unit: 'g' };
  }

  const rawNum = Number.parseFloat(unitMatch[1]);
  if (!Number.isFinite(rawNum) || rawNum <= 0) {
    return { grams: null, unit: 'g' };
  }

  const unitToken = unitMatch[2];
  if (unitToken === 'l' || unitToken === 'litre' || unitToken === 'liter') {
    return { grams: Number((rawNum * 1000).toFixed(1)), unit: 'ml' };
  }
  if (unitToken.startsWith('m')) {
    return { grams: rawNum, unit: 'ml' };
  }
  return { grams: rawNum, unit: 'g' };
}

function roundNutrient(key: NutritionMetric['key'], val: number): number {
  if (key === 'energy' || key === 'sodium') {
    return Math.round(val);
  }
  return Number(val.toFixed(1));
}

/**
 * Determines whether a stored product's base `nutrition[].value` numbers are already per 100 g
 * (e.g., Open Food Facts or serving size ~100 g) or per serving.
 */
export function inferNutritionBasis(
  servingSize?: string,
  explicitBasis?: NutritionBasis,
  analysisSource?: ProductAnalysis['analysisSource']
): NutritionBasis {
  if (explicitBasis === 'per_100g' || explicitBasis === 'per_serving') {
    return explicitBasis;
  }
  const { grams } = parseServingSizeGrams(servingSize);
  if (grams !== null && Math.abs(grams - 100) < 0.5) {
    return 'per_100g';
  }
  if (analysisSource === 'barcode-db' || analysisSource === 'off-search') {
    return 'per_100g';
  }
  return 'per_serving';
}

/**
 * Normalizes a product's nutrition metrics to both per-100g (or 100ml) and per-serving values
 * so products with different serving sizes compare fairly.
 */
export function normalizeNutritionMetrics(
  metrics: NutritionMetric[],
  options: {
    servingSize?: string;
    basis?: NutritionBasis;
    analysisSource?: ProductAnalysis['analysisSource'];
    missingFields?: Array<NutritionMetric['key']>;
  } = {}
): {
  metrics: NutritionMetric[];
  servingGrams: number | null;
  servingUnit: 'g' | 'ml';
  basis: NutritionBasis;
  hasMissingValues: boolean;
} {
  const { grams: servingGrams, unit: servingUnit } = parseServingSizeGrams(options.servingSize);
  const basis = inferNutritionBasis(options.servingSize, options.basis, options.analysisSource);
  const explicitMissing = new Set(options.missingFields || []);

  // If every single metric is 0 (e.g. manual entry or unreadable nutrition table), treat all as missing
  const allZero = metrics.length > 0 && metrics.every((m) => m.value === 0);

  const normalized = metrics.map((m) => {
    const isMissing = Boolean(m.missingOnPack) || explicitMissing.has(m.key) || allZero;
    if (isMissing) {
      return {
        ...m,
        missingOnPack: true,
        per100gValue: null,
        perServingValue: null,
      };
    }

    if (m.per100gValue !== undefined && m.perServingValue !== undefined) {
      return { ...m, missingOnPack: false };
    }

    let per100gValue: number | null = null;
    let perServingValue: number | null = null;

    if (basis === 'per_100g') {
      per100gValue = roundNutrient(m.key, m.value);
      if (servingGrams !== null && servingGrams > 0 && Math.abs(servingGrams - 100) >= 0.5) {
        perServingValue = roundNutrient(m.key, m.value * (servingGrams / 100));
      } else {
        perServingValue = per100gValue;
      }
    } else {
      // basis === 'per_serving'
      perServingValue = roundNutrient(m.key, m.value);
      if (servingGrams !== null && servingGrams > 0) {
        per100gValue = roundNutrient(m.key, m.value * (100 / servingGrams));
      } else {
        // Cannot convert reliably without serving size weight
        per100gValue = null;
      }
    }

    return {
      ...m,
      missingOnPack: false,
      per100gValue,
      perServingValue,
    };
  });

  return {
    metrics: normalized,
    servingGrams,
    servingUnit,
    basis,
    hasMissingValues: normalized.some((m) => m.missingOnPack),
  };
}

export function getNormalizedPer100g(
  product: Pick<ProductAnalysis, 'nutrition' | 'servingSize' | 'nutritionBasis' | 'analysisSource'>,
  key: NutritionMetric['key']
): number | null {
  const { metrics } = normalizeNutritionMetrics(product.nutrition, {
    servingSize: product.servingSize,
    basis: product.nutritionBasis,
    analysisSource: product.analysisSource,
  });
  const metric = metrics.find((m) => m.key === key);
  if (!metric || metric.missingOnPack || metric.per100gValue === undefined) {
    return null;
  }
  return metric.per100gValue;
}

export function formatNutrientDisplay(
  value: number | null | undefined,
  unit: string,
  missingOnPack?: boolean
): string {
  if (missingOnPack || value === null || value === undefined || !Number.isFinite(value)) {
    return NOT_AVAILABLE_LABEL;
  }
  return `${value} ${unit}`;
}

export function getMissingNutritionFields(metrics: NutritionMetric[]): NutritionMetric[] {
  return metrics.filter((m) => m.missingOnPack || (m.per100gValue === null && m.perServingValue === null));
}

export const CORE_NUTRITION_KEYS: Array<NutritionMetric['key']> = [
  'energy',
  'sugar',
  'sodium',
  'saturatedFat',
  'fat',
  'protein',
  'carbs',
  'fiber',
];
