import {
  AllergenAlertItem,
  AllergenKey,
  FssaiAdditive,
  ProductAnalysis,
  ProductIngredient,
  SafetyLevel,
  UserProfilePreferences,
} from '../types/ingredient';

export const HIDDEN_ALLERGEN_ALIASES: Record<AllergenKey, string[]> = {
  lactose: [
    'milk',
    'lactose',
    'casein',
    'caseinate',
    'whey',
    'lactalbumin',
    'ghee',
    'butterfat',
    'butter oil',
    'curd',
    'paneer',
    'cheese',
    'milk solids',
    'skimmed milk',
    'lactitol',
    'ins 966',
  ],
  gluten: [
    'wheat',
    'maida',
    'gluten',
    'barley',
    'rye',
    'malt',
    'semolina',
    'suji',
    'sooji',
    'spelt',
    'triticale',
    'atta',
    'seitan',
  ],
  soy: ['soy', 'soya', 'soybean', 'lecithin', 'ins 322', 'tofu', 'edamame', 'tempeh', 'tvp'],
  nuts: ['almond', 'cashew', 'walnut', 'pistachio', 'hazelnut', 'pecan', 'macadamia', 'marzipan'],
  peanuts: ['peanut', 'groundnut', 'arachis', 'monkey nut'],
  sesame: ['sesame', 'til', 'tahini', 'gingelly'],
  sulfites: ['sulfite', 'sulphite', 'metabisulfite', 'sulfur dioxide', 'ins 220', 'ins 221', 'ins 222', 'ins 223', 'ins 224', 'ins 226'],
  mustard: ['mustard', 'rai', 'sarson'],
};

export function inferAllergensFromIngredients(ingredients: ProductIngredient[]): AllergenKey[] {
  const found = new Set<AllergenKey>();
  for (const ing of ingredients) {
    if (ing.allergenTags) {
      ing.allergenTags.forEach((tag) => found.add(tag));
    }
    const text = `${ing.name} ${ing.insNumber || ''}`.toLowerCase();
    for (const [key, aliases] of Object.entries(HIDDEN_ALLERGEN_ALIASES) as Array<
      [AllergenKey, string[]]
    >) {
      if (aliases.some((alias) => text.includes(alias))) {
        found.add(key);
      }
    }
  }
  return Array.from(found);
}

export function getScoreCategory(score: number): 'good' | 'moderate' | 'poor' {
  if (score >= 75) return 'good';
  if (score >= 50) return 'moderate';
  return 'poor';
}

export function calculateSafetyBreakdown(ingredients: ProductIngredient[]): {
  safe: number;
  caution: number;
  harmful: number;
  unverified: number;
  total: number;
} {
  let safe = 0;
  let caution = 0;
  let harmful = 0;
  let unverified = 0;
  for (const item of ingredients) {
    if (item.safetyLevel === 'safe') safe += 1;
    else if (item.safetyLevel === 'caution') caution += 1;
    else if (item.safetyLevel === 'harmful') harmful += 1;
    else unverified += 1;
  }
  return { safe, caution, harmful, unverified, total: ingredients.length };
}

export function detectMayContainStatements(
  rawText: string,
  ingredients: ProductIngredient[] = []
): string[] {
  const combinedText = [
    rawText,
    ...ingredients.map((i) => `${i.name} ${i.originalName || ''} ${i.explanation || ''}`),
  ]
    .filter(Boolean)
    .join(' | ');

  const patterns = [
    /\bmay\s+contain\b[^.;|\n]*/gi,
    /\bprocessed\s+(?:in\s+a\s+|on\s+)?(?:facility|plant|equipment)\b[^.;|\n]*/gi,
    /\bmanufactured\s+(?:in\s+a\s+|on\s+)(?:shared\s+)?(?:facility|plant|equipment)\b[^.;|\n]*/gi,
    /\b(?:contains\s+)?traces\s+of\b[^.;|\n]*/gi,
    /(?:अंश हो सकते हैं|संभवतः[^।|]*|असण्याची शक्यता[^।|]*)/gi,
  ];

  const found = new Set<string>();
  for (const rx of patterns) {
    const matches = combinedText.match(rx) || [];
    for (const m of matches) {
      const clean = m.trim();
      if (clean.length >= 6) {
        found.add(clean);
      }
    }
  }
  return Array.from(found);
}

export function evaluateAllergenStatus(
  product: Pick<
    ProductAnalysis,
    | 'rawIngredientsText'
    | 'ingredients'
    | 'isEstimatedFromFront'
    | 'analysisSource'
    | 'labelQualityIssue'
    | 'mayContainWarnings'
  >
): {
  status: 'verified' | 'insufficient';
  reason?: string;
  mayContainMentions: string[];
} {
  const mayContainMentions = Array.from(
    new Set([
      ...(product.mayContainWarnings || []),
      ...detectMayContainStatements(product.rawIngredientsText || '', product.ingredients),
    ])
  );

  const hasUnclearIngredient = product.ingredients.some(
    (ing) =>
      ing.safetyLevel === 'unverified' &&
      /unclear|blur|partial|incomplete|illegible|unreadable|garbled|missing|ocr/i.test(
        ing.unverifiedReason || ing.name
      )
  );

  const isMissingLabel =
    !product.rawIngredientsText ||
    product.rawIngredientsText.trim().length < 8 ||
    product.ingredients.length === 0;

  if (mayContainMentions.length > 0) {
    return {
      status: 'insufficient',
      reason: `Precautionary statement detected: "${mayContainMentions[0]}"`,
      mayContainMentions,
    };
  }

  if (product.isEstimatedFromFront || product.analysisSource === 'gemini-estimate') {
    return {
      status: 'insufficient',
      reason: 'Analyzed from front-of-pack estimate without full back-label ingredient text.',
      mayContainMentions,
    };
  }

  if (product.labelQualityIssue && product.labelQualityIssue !== 'ok') {
    return {
      status: 'insufficient',
      reason: `Label capture quality was ${product.labelQualityIssue}.`,
      mayContainMentions,
    };
  }

  if (isMissingLabel || hasUnclearIngredient) {
    return {
      status: 'insufficient',
      reason: 'Ingredient list appears incomplete or had unreadable segments.',
      mayContainMentions,
    };
  }

  return {
    status: 'verified',
    mayContainMentions: [],
  };
}

export function detectAllergenAlerts(
  product: ProductAnalysis,
  profile: UserProfilePreferences
): AllergenAlertItem[] {
  const alerts: AllergenAlertItem[] = [];

  for (const allergy of profile.allergies) {
    const aliases = HIDDEN_ALLERGEN_ALIASES[allergy] || [allergy];
    const matchedDirect: string[] = [];
    const hiddenMatched: string[] = [];

    for (const ing of product.ingredients) {
      const lower = `${ing.name} ${ing.insNumber || ''}`.toLowerCase();
      const tagged = ing.allergenTags?.includes(allergy);
      const matchedAliases = aliases.filter((alias) => lower.includes(alias));

      if (tagged || matchedAliases.length > 0) {
        matchedDirect.push(ing.name);
        if (!lower.includes(allergy)) {
          for (const alias of matchedAliases) {
            if (alias === allergy) continue;
            if (
              alias === 'milk' &&
              matchedAliases.some((other) => other !== 'milk' && other.includes('milk'))
            ) {
              continue;
            }
            const tag = `${alias} -> ${allergy}`;
            if (!hiddenMatched.includes(tag)) {
              hiddenMatched.push(tag);
            }
          }
        }
      }
    }

    if (product.allergensPresent.includes(allergy) || matchedDirect.length > 0) {
      alerts.push({
        type: 'allergy',
        key: allergy,
        severity: 'harmful',
        matchedIngredients: matchedDirect.length > 0 ? matchedDirect : [product.name],
        hiddenMatches: hiddenMatched.length > 0 ? hiddenMatched : undefined,
      });
    }
  }

  for (const diet of profile.diets) {
    if (diet === 'vegetarian' && !product.isVegetarian) {
      alerts.push({ type: 'diet', key: diet, severity: 'harmful', matchedIngredients: [product.name] });
    } else if (diet === 'vegan' && !product.isVegan) {
      const dairyOrAnimal = product.ingredients
        .filter(
          (ing) =>
            ing.allergenTags?.includes('lactose') ||
            /milk|casein|whey|ghee|honey|beeswax|shellac|ins 901|ins 904/i.test(
              `${ing.name} ${ing.insNumber || ''}`
            )
        )
        .map((ing) => ing.name);
      alerts.push({
        type: 'diet',
        key: diet,
        severity: 'caution',
        matchedIngredients: dairyOrAnimal.length > 0 ? dairyOrAnimal : [product.name],
      });
    } else if (diet === 'jain' && !product.isJainFriendly) {
      const rootItems = product.ingredients
        .filter((ing) => /onion|garlic|potato|ginger|carrot|beet|radish/i.test(ing.name))
        .map((ing) => ing.name);
      alerts.push({
        type: 'diet',
        key: diet,
        severity: 'caution',
        matchedIngredients: rootItems.length > 0 ? rootItems : [product.name],
      });
    } else if (diet === 'glutenFree' && inferAllergensFromIngredients(product.ingredients).includes('gluten')) {
      const glutenItems = product.ingredients
        .filter((ing) =>
          HIDDEN_ALLERGEN_ALIASES.gluten.some((a) => ing.name.toLowerCase().includes(a))
        )
        .map((ing) => ing.name);
      alerts.push({
        type: 'diet',
        key: diet,
        severity: 'harmful',
        matchedIngredients: glutenItems.length > 0 ? glutenItems : [product.name],
      });
    } else if (diet === 'lactoseFree' && inferAllergensFromIngredients(product.ingredients).includes('lactose')) {
      const lactoseItems = product.ingredients
        .filter((ing) =>
          HIDDEN_ALLERGEN_ALIASES.lactose.some((a) =>
            `${ing.name} ${ing.insNumber || ''}`.toLowerCase().includes(a)
          )
        )
        .map((ing) => ing.name);
      alerts.push({
        type: 'diet',
        key: diet,
        severity: 'harmful',
        matchedIngredients: lactoseItems.length > 0 ? lactoseItems : [product.name],
      });
    } else if (
      diet === 'nutFree' &&
      (product.allergensPresent.includes('nuts') || product.allergensPresent.includes('peanuts'))
    ) {
      const nutItems = product.ingredients
        .filter((ing) => ing.allergenTags?.includes('nuts') || ing.allergenTags?.includes('peanuts'))
        .map((ing) => ing.name);
      alerts.push({
        type: 'diet',
        key: diet,
        severity: 'harmful',
        matchedIngredients: nutItems,
      });
    } else if (diet === 'lowSugar') {
      const sugarMetric = product.nutrition.find((n) => n.key === 'sugar');
      if (sugarMetric && sugarMetric.value > 4) {
        alerts.push({
          type: 'diet',
          key: diet,
          severity: 'caution',
          matchedIngredients: [`${sugarMetric.value} ${sugarMetric.unit} sugar/serving`],
        });
      }
    } else if (diet === 'lowSodium') {
      const sodiumMetric = product.nutrition.find((n) => n.key === 'sodium');
      if (sodiumMetric && sodiumMetric.value > 300) {
        alerts.push({
          type: 'diet',
          key: diet,
          severity: 'caution',
          matchedIngredients: [`${sodiumMetric.value} ${sodiumMetric.unit} sodium/serving`],
        });
      }
    }
  }

  return alerts;
}

export function filterFssaiAdditives(
  items: FssaiAdditive[],
  query: string,
  category: string,
  safetyLevel: SafetyLevel | 'all'
): FssaiAdditive[] {
  const normalizedQuery = query.trim().toLowerCase();
  return items.filter((item) => {
    const altMatch = (item.alternativeNames || []).some((alt) =>
      alt.toLowerCase().includes(normalizedQuery)
    );
    const matchesQuery =
      normalizedQuery.length === 0 ||
      item.name.toLowerCase().includes(normalizedQuery) ||
      item.insNumber.toLowerCase().includes(normalizedQuery) ||
      (item.insCode || '').toLowerCase().includes(normalizedQuery) ||
      (item.purpose || '').toLowerCase().includes(normalizedQuery) ||
      (item.source || '').toLowerCase().includes(normalizedQuery) ||
      altMatch ||
      item.note.toLowerCase().includes(normalizedQuery);
    const matchesCategory = category === 'all' || item.category === category;
    const matchesSafety = safetyLevel === 'all' || item.safetyLevel === safetyLevel;
    return matchesQuery && matchesCategory && matchesSafety;
  });
}

export interface ComparisonSummary {
  healthierProductId: string | 'tie';
  scoreDifference: number;
  sugarWinnerId: string | 'tie';
  sodiumWinnerId: string | 'tie';
  fiberWinnerId: string | 'tie';
  proteinWinnerId: string | 'tie';
}

export function compareProducts(a: ProductAnalysis, b: ProductAnalysis): ComparisonSummary {
  const getVal = (p: ProductAnalysis, key: string) =>
    p.nutrition.find((n) => n.key === key)?.value ?? 0;

  const sugarA = getVal(a, 'sugar');
  const sugarB = getVal(b, 'sugar');
  const sodiumA = getVal(a, 'sodium');
  const sodiumB = getVal(b, 'sodium');
  const fiberA = getVal(a, 'fiber');
  const fiberB = getVal(b, 'fiber');
  const proteinA = getVal(a, 'protein');
  const proteinB = getVal(b, 'protein');

  return {
    healthierProductId:
      a.healthScore === b.healthScore ? 'tie' : a.healthScore > b.healthScore ? a.id : b.id,
    scoreDifference: Math.abs(a.healthScore - b.healthScore),
    sugarWinnerId: sugarA === sugarB ? 'tie' : sugarA < sugarB ? a.id : b.id,
    sodiumWinnerId: sodiumA === sodiumB ? 'tie' : sodiumA < sodiumB ? a.id : b.id,
    fiberWinnerId: fiberA === fiberB ? 'tie' : fiberA > fiberB ? a.id : b.id,
    proteinWinnerId: proteinA === proteinB ? 'tie' : proteinA > proteinB ? a.id : b.id,
  };
}
