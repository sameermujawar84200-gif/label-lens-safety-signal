import {
  AllergenAlertItem,
  HealthGoalMode,
  NutritionMetric,
  ProductAnalysis,
  SafetyLevel,
  UserProfilePreferences,
} from '../types/ingredient';
import { calculateSafetyBreakdown, detectAllergenAlerts, getScoreCategory } from './analysisLogic';
import {
  CORE_NUTRITION_KEYS,
  normalizeNutritionMetrics,
  NOT_AVAILABLE_LABEL,
} from './nutritionNormalization';
import { calculateExplainableScore } from './score';

export interface HistoryFilterOptions {
  query: string;
  scoreFilter: 'all' | 'good' | 'moderate' | 'poor';
  safetyFilter: 'all' | 'safeOnly' | 'hasCaution' | 'hasHarmful';
  dateFilter: 'all' | '7d' | '30d';
  favoritesOnly: boolean;
}

export function filterAndSortHistory(
  items: ProductAnalysis[],
  options: HistoryFilterOptions,
  nowMs = Date.now()
): ProductAnalysis[] {
  const q = options.query.trim().toLowerCase();
  const cutoffMs =
    options.dateFilter === '7d'
      ? nowMs - 7 * 86_400_000
      : options.dateFilter === '30d'
        ? nowMs - 30 * 86_400_000
        : 0;

  return items
    .filter((item) => {
      if (options.favoritesOnly && !item.isFavorite) return false;

      if (q) {
        const matchesText =
          item.name.toLowerCase().includes(q) ||
          item.brand.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.ingredients.some((ing) => ing.name.toLowerCase().includes(q));
        if (!matchesText) return false;
      }

      if (options.scoreFilter !== 'all') {
        if (getScoreCategory(item.healthScore) !== options.scoreFilter) return false;
      }

      const breakdown = calculateSafetyBreakdown(item.ingredients);
      if (options.safetyFilter === 'safeOnly' && (breakdown.caution > 0 || breakdown.harmful > 0)) {
        return false;
      }
      if (options.safetyFilter === 'hasCaution' && breakdown.caution === 0) {
        return false;
      }
      if (options.safetyFilter === 'hasHarmful' && breakdown.harmful === 0) {
        return false;
      }

      if (cutoffMs > 0) {
        const scannedMs = new Date(item.scannedAt).getTime();
        if (!Number.isFinite(scannedMs) || scannedMs < cutoffMs) return false;
      }

      return true;
    })
    .sort((a, b) => new Date(b.scannedAt).getTime() - new Date(a.scannedAt).getTime());
}

export interface ProductIngredientDiff {
  productId: string;
  uniqueHarmful: string[];
  uniqueCaution: string[];
  uniqueUnverified: string[];
}

export interface MultiComparisonResult {
  winnerId: string | 'tie';
  lowestSugarId: string | 'tie';
  lowestSodiumId: string | 'tie';
  fewestHarmfulId: string | 'tie';
  harmfulCounts: Record<string, number>;
  fallbackVerdict: string;
  per100gByProduct: Record<string, Record<NutritionMetric['key'], number | null>>;
  allergenConflictsByProduct: Record<string, AllergenAlertItem[]>;
  goalScores: Record<string, number>;
  recommendedId: string | 'tie';
  recommendationReason: string;
  differenceBullets: string[];
  ingredientDiffs: ProductIngredientDiff[];
}

const GOAL_LABEL: Record<HealthGoalMode, string> = {
  balanced: 'Balanced Eating',
  weightLoss: 'Weight Loss',
  diabetic: 'Diabetic-Friendly',
  kids: 'Kids Safe',
  gym: 'Gym / High Protein',
};

function getMetric(product: ProductAnalysis, key: string): number {
  return product.nutrition.find((n) => n.key === key)?.value ?? 0;
}

export function compareMultipleProducts(
  products: ProductAnalysis[],
  profile?: UserProfilePreferences
): MultiComparisonResult {
  if (products.length === 0) {
    return {
      winnerId: 'tie',
      lowestSugarId: 'tie',
      lowestSodiumId: 'tie',
      fewestHarmfulId: 'tie',
      harmfulCounts: {},
      fallbackVerdict: 'Select at least two products to compare.',
      per100gByProduct: {},
      allergenConflictsByProduct: {},
      goalScores: {},
      recommendedId: 'tie',
      recommendationReason: 'Select at least two products to get a recommendation.',
      differenceBullets: [],
      ingredientDiffs: [],
    };
  }

  const goal: HealthGoalMode = profile?.healthGoal || 'balanced';
  const harmfulCounts: Record<string, number> = {};
  const per100gByProduct: Record<string, Record<NutritionMetric['key'], number | null>> = {};
  const allergenConflictsByProduct: Record<string, AllergenAlertItem[]> = {};
  const goalScores: Record<string, number> = {};

  for (const p of products) {
    harmfulCounts[p.id] = p.ingredients.filter((i) => i.safetyLevel === 'harmful').length;
    const normalized = normalizeNutritionMetrics(p.nutrition, {
      servingSize: p.servingSize,
      basis: p.nutritionBasis,
      analysisSource: p.analysisSource,
    });

    const map: Record<NutritionMetric['key'], number | null> = {
      energy: null,
      sugar: null,
      sodium: null,
      saturatedFat: null,
      fat: null,
      protein: null,
      carbs: null,
      fiber: null,
    };
    for (const m of normalized.metrics) {
      map[m.key] = m.missingOnPack ? null : (m.per100gValue ?? null);
    }
    per100gByProduct[p.id] = map;

    allergenConflictsByProduct[p.id] = profile ? detectAllergenAlerts(p, profile) : [];

    goalScores[p.id] = profile
      ? calculateExplainableScore(p.ingredients, normalized.metrics, p.claims, goal, {
          servingSize: p.servingSize,
          fssaiLicense: p.fssaiLicense,
          isEstimatedFromFront: p.isEstimatedFromFront,
          labelQualityIssue: p.labelQualityIssue,
          analysisSource: p.analysisSource,
          rawIngredientsText: p.rawIngredientsText,
          nutritionBasis: p.nutritionBasis,
        }).score
      : p.healthScore;
  }

  const getComparableNutrient = (p: ProductAnalysis, key: NutritionMetric['key']): number | null =>
    per100gByProduct[p.id]?.[key] ?? null;

  const pickExtremeComparable = (
    key: NutritionMetric['key'],
    mode: 'min' | 'max'
  ): string | 'tie' => {
    const valid = products
      .map((p) => ({ id: p.id, val: getComparableNutrient(p, key) }))
      .filter((item): item is { id: string; val: number } => item.val !== null);
    if (valid.length < 2) return 'tie';
    const bestVal =
      mode === 'min'
        ? Math.min(...valid.map((v) => v.val))
        : Math.max(...valid.map((v) => v.val));
    const winners = valid.filter((v) => v.val === bestVal);
    return winners.length === 1 ? winners[0].id : 'tie';
  };

  const pickExtreme = (
    selector: (p: ProductAnalysis) => number,
    mode: 'max' | 'min'
  ): string | 'tie' => {
    const values = products.map((p) => ({ id: p.id, val: selector(p) }));
    const bestVal =
      mode === 'max'
        ? Math.max(...values.map((v) => v.val))
        : Math.min(...values.map((v) => v.val));
    const winners = values.filter((v) => v.val === bestVal);
    return winners.length === 1 ? winners[0].id : 'tie';
  };

  // Winner uses healthScore first; tie-breaker favors fewer harmful additives then lower sugar (per 100g when available)
  const sortedByOverall = [...products].sort((a, b) => {
    if (b.healthScore !== a.healthScore) return b.healthScore - a.healthScore;
    if (harmfulCounts[a.id] !== harmfulCounts[b.id]) {
      return harmfulCounts[a.id] - harmfulCounts[b.id];
    }
    const aSugar = getComparableNutrient(a, 'sugar') ?? getMetric(a, 'sugar');
    const bSugar = getComparableNutrient(b, 'sugar') ?? getMetric(b, 'sugar');
    return aSugar - bSugar;
  });

  const top = sortedByOverall[0];
  const second = sortedByOverall[1];
  const isFullTie =
    Boolean(second) &&
    top.healthScore === second.healthScore &&
    harmfulCounts[top.id] === harmfulCounts[second.id] &&
    (getComparableNutrient(top, 'sugar') ?? getMetric(top, 'sugar')) ===
      (getComparableNutrient(second, 'sugar') ?? getMetric(second, 'sugar'));

  const winnerId: string | 'tie' = isFullTie ? 'tie' : top.id;
  const lowestSugarId =
    pickExtremeComparable('sugar', 'min') !== 'tie'
      ? pickExtremeComparable('sugar', 'min')
      : pickExtreme((p) => getMetric(p, 'sugar'), 'min');
  const lowestSodiumId =
    pickExtremeComparable('sodium', 'min') !== 'tie'
      ? pickExtremeComparable('sodium', 'min')
      : pickExtreme((p) => getMetric(p, 'sodium'), 'min');
  const fewestHarmfulId = pickExtreme((p) => harmfulCounts[p.id], 'min');

  // Unique ingredient differences per product
  const ingredientSets = products.map((p) => ({
    id: p.id,
    names: new Set(p.ingredients.map((i) => i.name.trim().toLowerCase())),
  }));
  const ingredientDiffs: ProductIngredientDiff[] = products.map((p) => {
    const others = ingredientSets.filter((s) => s.id !== p.id);
    const isUnique = (name: string) => {
      const key = name.trim().toLowerCase();
      return !others.some((o) => o.names.has(key));
    };
    return {
      productId: p.id,
      uniqueHarmful: p.ingredients
        .filter((i) => i.safetyLevel === 'harmful' && isUnique(i.name))
        .map((i) => (i.insNumber ? `${i.name} (${i.insNumber})` : i.name)),
      uniqueCaution: p.ingredients
        .filter((i) => i.safetyLevel === 'caution' && isUnique(i.name))
        .map((i) => (i.insNumber ? `${i.name} (${i.insNumber})` : i.name)),
      uniqueUnverified: p.ingredients
        .filter((i) => i.safetyLevel === 'unverified' && isUnique(i.name))
        .map((i) => i.name),
    };
  });

  // Profile-aware recommendation: never recommend an allergen-conflicting option over a non-conflicting one
  const sortedForProfile = [...products].sort((a, b) => {
    const aHasAllergen = (allergenConflictsByProduct[a.id]?.length ?? 0) > 0 ? 1 : 0;
    const bHasAllergen = (allergenConflictsByProduct[b.id]?.length ?? 0) > 0 ? 1 : 0;
    if (aHasAllergen !== bHasAllergen) return aHasAllergen - bHasAllergen;
    const aScore = goalScores[a.id] ?? a.healthScore;
    const bScore = goalScores[b.id] ?? b.healthScore;
    if (bScore !== aScore) return bScore - aScore;
    if (harmfulCounts[a.id] !== harmfulCounts[b.id]) {
      return harmfulCounts[a.id] - harmfulCounts[b.id];
    }
    const aSugar = getComparableNutrient(a, 'sugar') ?? getMetric(a, 'sugar');
    const bSugar = getComparableNutrient(b, 'sugar') ?? getMetric(b, 'sugar');
    return aSugar - bSugar;
  });

  const recTop = sortedForProfile[0];
  const recSecond = sortedForProfile[1];
  const allConflict = products.every((p) => (allergenConflictsByProduct[p.id]?.length ?? 0) > 0);
  const recTie =
    allConflict ||
    (Boolean(recSecond) &&
      (allergenConflictsByProduct[recTop.id]?.length ?? 0) ===
        (allergenConflictsByProduct[recSecond.id]?.length ?? 0) &&
      goalScores[recTop.id] === goalScores[recSecond.id] &&
      harmfulCounts[recTop.id] === harmfulCounts[recSecond.id]);

  const recommendedId: string | 'tie' = recTie ? 'tie' : recTop.id;
  let recommendationReason = '';
  if (allConflict) {
    recommendationReason =
      'Warning: all compared products trigger conflicts with your saved allergy or diet profile. Avoid them or verify the physical pack.';
  } else if (recTie) {
    recommendationReason = `Close match for ${GOAL_LABEL[goal]}; compare per-100 g sugar, sodium, and missing pack details before choosing.`;
  } else {
    const conflictsSkipped = products.filter(
      (p) => p.id !== recTop.id && (allergenConflictsByProduct[p.id]?.length ?? 0) > 0
    );
    const conflictNote =
      conflictsSkipped.length > 0
        ? ` Other option(s) (${conflictsSkipped.map((c) => c.name).join(', ')}) conflict with your saved allergies/diet.`
        : '';
    const sugarPer100 = per100gByProduct[recTop.id]?.sugar;
    const sugarNote =
      sugarPer100 !== null && sugarPer100 !== undefined
        ? `${sugarPer100} g sugar/100 g`
        : `${NOT_AVAILABLE_LABEL} for sugar/100 g`;
    recommendationReason = `${recTop.name} fits your ${GOAL_LABEL[goal]} goal best (estimate ${goalScores[recTop.id]}/100, ${harmfulCounts[recTop.id]} harmful additive(s), ${sugarNote}).${conflictNote}`;
  }

  // Plain-language key difference bullets based on per-100 g nutrition, ingredients & allergens
  const differenceBullets: string[] = [];
  if (products.length >= 2) {
    const nutrientUnits: Partial<Record<NutritionMetric['key'], { label: string; unit: string; lowerBetter: boolean }>> = {
      sugar: { label: 'Sugar', unit: 'g', lowerBetter: true },
      sodium: { label: 'Sodium', unit: 'mg', lowerBetter: true },
      saturatedFat: { label: 'Saturated fat', unit: 'g', lowerBetter: true },
      protein: { label: 'Protein', unit: 'g', lowerBetter: false },
      energy: { label: 'Energy', unit: 'kcal', lowerBetter: true },
    };

    for (const key of CORE_NUTRITION_KEYS) {
      const meta = nutrientUnits[key];
      if (!meta) continue;
      const valid = products
        .map((p) => ({ p, val: getComparableNutrient(p, key) }))
        .filter((x): x is { p: ProductAnalysis; val: number } => x.val !== null);
      if (valid.length >= 2) {
        const sorted = [...valid].sort((a, b) => (meta.lowerBetter ? a.val - b.val : b.val - a.val));
        const best = sorted[0];
        const worst = sorted[sorted.length - 1];
        const diff = Number(Math.abs(worst.val - best.val).toFixed(1));
        if (diff > 0) {
          differenceBullets.push(
            `${meta.label} per 100 g: ${best.p.name} (${best.val} ${meta.unit}) vs ${worst.p.name} (${worst.val} ${meta.unit}) — ${diff} ${meta.unit} ${meta.lowerBetter ? 'lower' : 'higher'}.`
          );
        }
      }
    }

    const withAllergens = products.filter((p) => (allergenConflictsByProduct[p.id]?.length ?? 0) > 0);
    if (withAllergens.length > 0) {
      differenceBullets.push(
        `Allergen/diet conflict: ${withAllergens
          .map((p) => `${p.name} (${allergenConflictsByProduct[p.id].map((a) => a.key).join(', ')})`)
          .join('; ')}.`
      );
    }

    const withHarmful = ingredientDiffs.filter((d) => d.uniqueHarmful.length > 0);
    if (withHarmful.length > 0) {
      differenceBullets.push(
        `Unique harmful additives: ${withHarmful
          .map((d) => {
            const p = products.find((x) => x.id === d.productId);
            return `${p?.name || d.productId} contains ${d.uniqueHarmful.slice(0, 3).join(', ')}`;
          })
          .join('; ')}.`
      );
    }

    const missingCount = products.filter((p) =>
      CORE_NUTRITION_KEYS.some((k) => per100gByProduct[p.id]?.[k] === null)
    ).length;
    if (missingCount > 0) {
      differenceBullets.push(
        `Some per-100 g values are marked "${NOT_AVAILABLE_LABEL}" because the pack lacked serving weight or nutrient details.`
      );
    }
  }

  const topSugarPer100 = per100gByProduct[top.id]?.sugar;
  const fallbackVerdict =
    winnerId === 'tie'
      ? `Matched overall nutritional balance (${top.healthScore}/100); review personal allergen tags before choosing.`
      : `${top.name} leads at ${top.healthScore}/100 with ${harmfulCounts[top.id]} harmful additive(s) and ${
          topSugarPer100 !== null && topSugarPer100 !== undefined
            ? `${topSugarPer100}g sugar per 100g`
            : `${getMetric(top, 'sugar')}g sugar per serving`
        }.`;

  return {
    winnerId,
    lowestSugarId,
    lowestSodiumId,
    fewestHarmfulId,
    harmfulCounts,
    fallbackVerdict,
    per100gByProduct,
    allergenConflictsByProduct,
    goalScores,
    recommendedId,
    recommendationReason,
    differenceBullets,
    ingredientDiffs,
  };
}

export interface DashboardAnalytics {
  averageScore: number;
  scoreTrend: Array<{
    dateLabel: string;
    shortName: string;
    score: number;
    harmfulCount: number;
  }>;
  safetyRatio: Array<{
    key: SafetyLevel;
    name: string;
    value: number;
  }>;
  topBadIngredients: Array<{
    name: string;
    count: number;
    safetyLevel: 'caution' | 'harmful';
  }>;
}

export function computeDashboardAnalytics(history: ProductAnalysis[]): DashboardAnalytics {
  if (history.length === 0) {
    return {
      averageScore: 0,
      scoreTrend: [],
      safetyRatio: [
        { key: 'safe', name: 'Safe', value: 0 },
        { key: 'caution', name: 'Caution', value: 0 },
        { key: 'harmful', name: 'Harmful', value: 0 },
      ],
      topBadIngredients: [],
    };
  }

  const averageScore = Math.round(
    history.reduce((sum, p) => sum + p.healthScore, 0) / history.length
  );

  const chronological = [...history].sort(
    (a, b) => new Date(a.scannedAt).getTime() - new Date(b.scannedAt).getTime()
  );

  const scoreTrend = chronological.map((item) => {
    const d = new Date(item.scannedAt);
    const dateLabel = Number.isNaN(d.getTime())
      ? item.name.slice(0, 10)
      : d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
    return {
      dateLabel,
      shortName: item.name.length > 18 ? `${item.name.slice(0, 16)}…` : item.name,
      score: item.healthScore,
      harmfulCount: item.ingredients.filter((i) => i.safetyLevel === 'harmful').length,
    };
  });

  let safe = 0;
  let caution = 0;
  let harmful = 0;
  let unverified = 0;
  const badMap = new Map<string, { name: string; count: number; safetyLevel: 'caution' | 'harmful' }>();

  for (const product of history) {
    for (const ing of product.ingredients) {
      if (ing.safetyLevel === 'safe') safe += 1;
      else if (ing.safetyLevel === 'caution') caution += 1;
      else if (ing.safetyLevel === 'harmful') harmful += 1;
      else unverified += 1;

      if (ing.safetyLevel === 'caution' || ing.safetyLevel === 'harmful') {
        const normalized = ing.name.replace(/\s*\([^)]*\)/g, '').trim();
        const key = (ing.insNumber || normalized).toLowerCase();
        const label = ing.insNumber ? `${normalized} (${ing.insNumber})` : normalized;
        const existing = badMap.get(key);
        if (existing) {
          existing.count += 1;
          if (ing.safetyLevel === 'harmful') existing.safetyLevel = 'harmful';
        } else {
          badMap.set(key, {
            name: label,
            count: 1,
            safetyLevel: ing.safetyLevel,
          });
        }
      }
    }
  }

  const topBadIngredients = Array.from(badMap.values())
    .sort((a, b) => {
      if (a.safetyLevel !== b.safetyLevel) {
        return a.safetyLevel === 'harmful' ? -1 : 1;
      }
      if (b.count !== a.count) return b.count - a.count;
      return a.name.localeCompare(b.name);
    })
    .slice(0, 6);

  const safetyRatio: Array<{ key: SafetyLevel; name: string; value: number }> = [
    { key: 'safe', name: 'Safe', value: safe },
    { key: 'caution', name: 'Caution', value: caution },
    { key: 'harmful', name: 'Harmful', value: harmful },
  ];
  if (unverified > 0) {
    safetyRatio.push({ key: 'unverified', name: 'Unverified', value: unverified });
  }

  return {
    averageScore,
    scoreTrend,
    safetyRatio,
    topBadIngredients,
  };
}

export interface DashboardProductHighlights {
  recentlyScanned: ProductAnalysis[];
  worstProductsScanned: ProductAnalysis[];
}

export function getDashboardProductHighlights(
  history: ProductAnalysis[],
  limit = 4
): DashboardProductHighlights {
  const recentlyScanned = [...history]
    .sort((a, b) => new Date(b.scannedAt).getTime() - new Date(a.scannedAt).getTime())
    .slice(0, limit);

  const worstProductsScanned = [...history]
    .sort((a, b) => {
      if (a.healthScore !== b.healthScore) return a.healthScore - b.healthScore;
      return new Date(b.scannedAt).getTime() - new Date(a.scannedAt).getTime();
    })
    .slice(0, limit);

  return {
    recentlyScanned,
    worstProductsScanned,
  };
}
