import {
  ExtractedNutritionInput,
  HiddenSugarMatch,
  MisleadingClaimFlag,
  NutritionBasis,
  NutritionMetric,
  ProductAnalysis,
  ProductIngredient,
} from '../types/ingredient';
import { normalizeNutritionMetrics } from './nutritionNormalization';

const HIDDEN_SUGAR_ALIASES = [
  'maltodextrin',
  'dextrose',
  'high fructose corn syrup',
  'hfcs',
  'corn syrup',
  'invert sugar',
  'invert syrup',
  'glucose syrup',
  'liquid glucose',
  'rice syrup',
  'maltose',
  'fructose',
  'sucrose',
  'galactose',
  'agave',
  'cane juice',
  'jaggery',
  'treacle',
  'molasses',
  'date syrup',
  'caramel',
  'honey',
  'fruit juice concentrate',
];

export function detectHiddenSugars(
  ingredientsText: string,
  ingredients: ProductIngredient[] = []
): HiddenSugarMatch[] {
  const results: HiddenSugarMatch[] = [];
  const seen = new Set<string>();

  const sources =
    ingredients.length > 0
      ? ingredients.map((i) => i.name)
      : ingredientsText.split(/[,;]+/).map((s) => s.trim());

  for (const source of sources) {
    const lower = source.toLowerCase();
    for (const alias of HIDDEN_SUGAR_ALIASES) {
      if (lower.includes(alias) && !seen.has(alias)) {
        seen.add(alias);
        results.push({ alias, ingredientName: source });
      }
    }
  }

  return results;
}

export function detectMisleadingClaims(
  claims: string[],
  ingredientsText: string,
  ingredients: ProductIngredient[],
  nutrition: NutritionMetric[]
): MisleadingClaimFlag[] {
  if (!claims || claims.length === 0) return [];

  const lowerText = `${ingredientsText} ${ingredients.map((i) => i.name).join(' ')}`.toLowerCase();
  const sugarMetric = nutrition.find((n) => n.key === 'sugar');
  const sugarMissing = Boolean(sugarMetric?.missingOnPack);
  const sugarVal = sugarMetric?.value ?? 0;
  const hiddenSugars = detectHiddenSugars(ingredientsText, ingredients);
  const hasArtificialSweetener = /(950|951|952|954|955|961|acesulfame|aspartame|sucralose|saccharin)/i.test(
    lowerText
  );
  const hasSyntheticAdditives = ingredients.some(
    (i) => i.safetyLevel === 'harmful' || /102|110|122|124|129|319|320|321|635|211/.test(i.insNumber || '')
  );

  const flags: MisleadingClaimFlag[] = [];

  for (const claim of claims) {
    const c = claim.toLowerCase();

    if (c.includes('no added sugar') || c.includes('sugar free') || c.includes('zero sugar')) {
      if (hiddenSugars.length > 0 || (!sugarMissing && sugarVal > 0.5)) {
        flags.push({
          claim,
          verdict: 'misleading',
          reason: `Contains ${
            hiddenSugars.length > 0
              ? `hidden sugar (${hiddenSugars.map((h) => h.alias).join(', ')})`
              : `${sugarVal} g sugar per serving`
          }.`,
        });
      } else if (hasArtificialSweetener) {
        flags.push({
          claim,
          verdict: 'caution',
          reason: 'Uses synthetic sweeteners instead of cane sugar.',
        });
      } else if (sugarMissing) {
        flags.push({
          claim,
          verdict: 'caution',
          reason: 'Sugar value is not available on the pack; verify nutrition panel directly.',
        });
      } else {
        flags.push({
          claim,
          verdict: 'verified',
          reason: 'Consistent with nutrition panel and ingredient list.',
        });
      }
      continue;
    }

    if (c.includes('natural') || c.includes('100% real') || c.includes('pure')) {
      if (hasSyntheticAdditives) {
        flags.push({
          claim,
          verdict: 'misleading',
          reason: 'Contains synthetic additives or artificial dyes/antioxidants.',
        });
      } else {
        flags.push({
          claim,
          verdict: 'verified',
          reason: 'No synthetic dyes or high-risk preservatives flagged.',
        });
      }
      continue;
    }

    if (c.includes('multigrain') || c.includes('wholegrain') || c.includes('high fibre')) {
      const firstIngredient = (ingredients[0]?.name || ingredientsText.split(',')[0] || '').toLowerCase();
      if (firstIngredient.includes('refined') || firstIngredient.includes('maida')) {
        flags.push({
          claim,
          verdict: 'misleading',
          reason: 'Primary ingredient by weight is refined flour (maida), not whole grain.',
        });
      } else {
        flags.push({
          claim,
          verdict: 'verified',
          reason: 'Whole grains appear at the start of the ingredient list.',
        });
      }
      continue;
    }

    if (c.includes('no added msg')) {
      if (/(621|627|631|635|hydrolysed|yeast extract)/i.test(lowerText)) {
        flags.push({
          claim,
          verdict: 'caution',
          reason: 'Uses glutamates or nucleotide flavour enhancers (e.g. INS 635 / hydrolysed protein) with similar umami effect.',
        });
      }
    }
  }

  return flags;
}

export function buildNutritionMetrics(
  input: ExtractedNutritionInput,
  options: {
    servingSize?: string;
    basis?: NutritionBasis;
    analysisSource?: ProductAnalysis['analysisSource'];
    missingFields?: Array<NutritionMetric['key']>;
  } = {}
): NutritionMetric[] {
  const missingSet = new Set(options.missingFields || input.missingFields || []);
  const raw: NutritionMetric[] = [
    {
      key: 'energy',
      label: 'Energy',
      value: input.energyKcal,
      unit: 'kcal',
      dailyLimit: 2000,
      status: missingSet.has('energy')
        ? 'safe'
        : input.energyKcal > 400
          ? 'harmful'
          : input.energyKcal > 250
            ? 'caution'
            : 'safe',
      missingOnPack: missingSet.has('energy'),
    },
    {
      key: 'protein',
      label: 'Protein',
      value: input.proteinG,
      unit: 'g',
      dailyLimit: 50,
      status: 'safe',
      missingOnPack: missingSet.has('protein'),
    },
    {
      key: 'carbs',
      label: 'Carbohydrates',
      value: input.carbsG,
      unit: 'g',
      dailyLimit: 275,
      status: missingSet.has('carbs') ? 'safe' : input.carbsG > 55 ? 'caution' : 'safe',
      missingOnPack: missingSet.has('carbs'),
    },
    {
      key: 'sugar',
      label: 'Added Sugar',
      value: input.sugarG,
      unit: 'g',
      dailyLimit: 25,
      status: missingSet.has('sugar')
        ? 'safe'
        : input.sugarG > 10
          ? 'harmful'
          : input.sugarG > 4
            ? 'caution'
            : 'safe',
      missingOnPack: missingSet.has('sugar'),
    },
    {
      key: 'fat',
      label: 'Total Fat',
      value: input.fatG,
      unit: 'g',
      dailyLimit: 65,
      status: missingSet.has('fat')
        ? 'safe'
        : input.fatG > 18
          ? 'harmful'
          : input.fatG > 10
            ? 'caution'
            : 'safe',
      missingOnPack: missingSet.has('fat'),
    },
    {
      key: 'saturatedFat',
      label: 'Saturated Fat',
      value: input.saturatedFatG,
      unit: 'g',
      dailyLimit: 20,
      status: missingSet.has('saturatedFat')
        ? 'safe'
        : input.saturatedFatG > 5
          ? 'harmful'
          : input.saturatedFatG > 2.5
            ? 'caution'
            : 'safe',
      missingOnPack: missingSet.has('saturatedFat'),
    },
    {
      key: 'fiber',
      label: 'Dietary Fibre',
      value: input.fiberG,
      unit: 'g',
      dailyLimit: 28,
      status: missingSet.has('fiber') ? 'safe' : input.fiberG < 2 ? 'caution' : 'safe',
      missingOnPack: missingSet.has('fiber'),
    },
    {
      key: 'sodium',
      label: 'Sodium',
      value: input.sodiumMg,
      unit: 'mg',
      dailyLimit: 2000,
      status: missingSet.has('sodium')
        ? 'safe'
        : input.sodiumMg > 600
          ? 'harmful'
          : input.sodiumMg > 300
            ? 'caution'
            : 'safe',
      missingOnPack: missingSet.has('sodium'),
    },
  ];

  return normalizeNutritionMetrics(raw, {
    servingSize: options.servingSize,
    basis: options.basis || input.nutritionBasis,
    analysisSource: options.analysisSource,
    missingFields: options.missingFields || input.missingFields,
  }).metrics;
}
