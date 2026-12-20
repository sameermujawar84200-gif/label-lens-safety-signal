import {
  ConfidenceLevel,
  ExplainableScoreResult,
  HealthGoalMode,
  NutritionBasis,
  NutritionMetric,
  ProductAnalysis,
  ProductIngredient,
  ScoreContribution,
} from '../types/ingredient';
import { detectHiddenSugars } from './detectors';
import { isValidFssaiLicense } from './indianVerification';
import {
  getMissingNutritionFields,
  parseServingSizeGrams,
} from './nutritionNormalization';

export const SCORE_ESTIMATE_DISCLAIMER =
  'This score is an informational estimate, not a medical judgment or a definitive measure of food safety.';

export interface ExplainableScoreContext {
  servingSize?: string;
  fssaiLicense?: string;
  isEstimatedFromFront?: boolean;
  labelQualityIssue?: ProductAnalysis['labelQualityIssue'];
  analysisSource?: ProductAnalysis['analysisSource'];
  rawIngredientsText?: string;
  nutritionBasis?: NutritionBasis;
}

export function calculateExplainableScore(
  ingredients: ProductIngredient[],
  nutrition: NutritionMetric[],
  claims: string[] = [],
  goal: HealthGoalMode = 'balanced',
  context: ExplainableScoreContext = {}
): ExplainableScoreResult {
  let score = 90;
  const contributions: ScoreContribution[] = [];

  const findMetric = (key: NutritionMetric['key']) =>
    nutrition.find((m) => m.key === key);
  const isMissing = (key: NutritionMetric['key']) => {
    const m = findMetric(key);
    return !m || Boolean(m.missingOnPack);
  };
  const getMetric = (key: NutritionMetric['key']) => findMetric(key)?.value ?? 0;

  const sugar = getMetric('sugar');
  const sodium = getMetric('sodium');
  const satFat = getMetric('saturatedFat');
  const fiber = getMetric('fiber');
  const protein = getMetric('protein');
  const calories = getMetric('energy');

  const basisLabel =
    context.nutritionBasis === 'per_100g'
      ? 'per 100 g'
      : context.servingSize
        ? `per serving (${context.servingSize})`
        : 'per serving';

  const rawText =
    context.rawIngredientsText ||
    ingredients.map((i) => `${i.name} ${i.insNumber || ''}`).join(', ');
  const hiddenSugars = detectHiddenSugars(rawText, ingredients);

  // Per-ingredient additive & base-ingredient contributions
  ingredients.forEach((ing, idx) => {
    const isSyntheticDye = /102|110|122|124|129/.test(ing.insNumber || '');
    const isSweetener = /950|951|952|954|955/.test(ing.insNumber || '');
    const srcText = ing.sourceReference || ing.sourceTag || 'Local FSSAI additive reference';
    const matchText =
      typeof ing.matchConfidence === 'number'
        ? ` (match ${Math.round(ing.matchConfidence * 100)}%)`
        : '';

    if (ing.safetyLevel === 'harmful') {
      let delta = -12;
      if (goal === 'kids' && isSyntheticDye) delta = -18;
      score += delta;
      contributions.push({
        id: `ing-${idx}`,
        label: ing.insNumber ? `${ing.name} (${ing.insNumber})` : ing.name,
        delta,
        reason:
          goal === 'kids' && isSyntheticDye
            ? 'Harmful synthetic colour penalized extra for Kids mode.'
            : 'Harmful additive or high-concern processing agent.',
        evidence: `${ing.warnings || ing.explanation || 'Listed as high-concern additive.'} Source: ${srcText}${matchText}.`,
        kind: 'negative',
      });
    } else if (ing.safetyLevel === 'caution') {
      let delta = -5;
      if (goal === 'kids' && isSweetener) delta = -10;
      if (goal === 'diabetic' && /refined|maida/i.test(ing.name)) delta = -10;
      score += delta;
      contributions.push({
        id: `ing-${idx}`,
        label: ing.insNumber ? `${ing.name} (${ing.insNumber})` : ing.name,
        delta,
        reason:
          goal === 'diabetic' && /refined|maida/i.test(ing.name)
            ? 'Refined flour spikes blood glucose (extra penalty in Diabetic mode).'
            : 'Caution-rated ingredient or additive requiring moderation.',
        evidence: `${ing.warnings || ing.explanation || 'Flagged for moderation.'} Source: ${srcText}${matchText}.`,
        kind: 'negative',
      });
    } else if (ing.safetyLevel === 'unverified') {
      // Unverified ingredients must never be automatically penalized as harmful
    } else if (/wholegrain|rolled oats|almond|millet|chia|flax/i.test(ing.name)) {
      const delta = 3;
      score += delta;
      contributions.push({
        id: `ing-${idx}`,
        label: ing.name,
        delta,
        reason: 'Whole-food nutrient-dense base ingredient.',
        evidence: `Identified in ingredient list: "${ing.name}". Source: ${srcText}.`,
        kind: 'positive',
      });
    }
  });

  // Nutrition contributions adjusted by Health Goal Mode (skip missing values honestly)
  if (!isMissing('sugar')) {
    if (sugar > 4) {
      const multiplier = goal === 'diabetic' ? 2.2 : goal === 'weightLoss' ? 1.6 : 1.1;
      const delta = -Math.min(25, Math.round(sugar * multiplier));
      score += delta;
      contributions.push({
        id: 'nut-sugar',
        label: `Added Sugar (${sugar} g)`,
        delta,
        reason:
          goal === 'diabetic'
            ? 'High glycaemic impact in Diabetic-Friendly mode.'
            : 'Exceeds low-sugar threshold (>4 g per serving).',
        evidence: `Nutrition label reports ${sugar} g sugar ${basisLabel} (low-sugar benchmark ≤ 4 g).`,
        kind: 'negative',
      });
    } else if (sugar <= 1) {
      const delta = goal === 'diabetic' ? 6 : 3;
      score += delta;
      contributions.push({
        id: 'nut-low-sugar',
        label: `Zero / Minimal Sugar (${sugar} g)`,
        delta,
        reason: 'Keeps glycaemic response steady.',
        evidence: `Nutrition label reports ${sugar} g sugar ${basisLabel} (≤ 1 g).`,
        kind: 'positive',
      });
    }
  }

  if (hiddenSugars.length > 0) {
    const delta = goal === 'diabetic' ? -10 : -6;
    score += delta;
    contributions.push({
      id: 'hidden-sugar',
      label: `Hidden Sugars (${hiddenSugars.map((h) => h.alias).join(', ')})`,
      delta,
      reason: 'Contains fast-digesting sugar aliases.',
      evidence: `Found sugar alias term(s) in ingredients: ${hiddenSugars.map((h) => `"${h.ingredientName}"`).join(', ')}.`,
      kind: 'negative',
    });
  }

  if (!isMissing('sodium') && sodium > 300) {
    const multiplier = goal === 'kids' ? 1.5 : 1;
    const delta = -Math.min(20, Math.round(((sodium - 250) / 60) * multiplier));
    if (delta < 0) {
      score += delta;
      contributions.push({
        id: 'nut-sodium',
        label: `High Sodium (${sodium} mg)`,
        delta,
        reason: 'Exceeds 300 mg per serving moderate-sodium mark.',
        evidence: `Nutrition label reports ${sodium} mg sodium ${basisLabel} (moderate mark 300 mg).`,
        kind: 'negative',
      });
    }
  }

  if (!isMissing('saturatedFat') && satFat > 3) {
    const delta = -Math.min(14, Math.round((satFat - 2) * (goal === 'weightLoss' ? 2.5 : 1.8)));
    if (delta < 0) {
      score += delta;
      contributions.push({
        id: 'nut-satfat',
        label: `Saturated Fat (${satFat} g)`,
        delta,
        reason: 'Elevated saturated fat per serving.',
        evidence: `Nutrition label reports ${satFat} g saturated fat ${basisLabel} (threshold 3 g).`,
        kind: 'negative',
      });
    }
  }

  if (!isMissing('energy') && goal === 'weightLoss' && calories > 250) {
    const delta = -Math.min(14, Math.round((calories - 220) / 15));
    score += delta;
    contributions.push({
      id: 'nut-calories',
      label: `Calorie Density (${calories} kcal)`,
      delta,
      reason: 'High calorie load per serving for Weight Loss mode.',
      evidence: `Nutrition label reports ${calories} kcal ${basisLabel} (Weight Loss threshold 250 kcal).`,
      kind: 'negative',
    });
  }

  if (!isMissing('fiber') && fiber >= 3) {
    const delta = goal === 'weightLoss' || goal === 'diabetic' ? 6 : 4;
    score += delta;
    contributions.push({
      id: 'nut-fiber',
      label: `Dietary Fibre (${fiber} g)`,
      delta,
      reason: 'Supports satiety and slows glucose absorption.',
      evidence: `Nutrition label reports ${fiber} g fibre ${basisLabel} (≥ 3 g supportive mark).`,
      kind: 'positive',
    });
  }

  if (!isMissing('protein')) {
    if (protein >= 6) {
      const delta = goal === 'gym' ? 8 : 3;
      score += delta;
      contributions.push({
        id: 'nut-protein',
        label: `Protein (${protein} g)`,
        delta,
        reason:
          goal === 'gym'
            ? 'Solid protein support for Gym / Muscle mode.'
            : 'Good protein contribution.',
        evidence: `Nutrition label reports ${protein} g protein ${basisLabel} (≥ 6 g mark).`,
        kind: 'positive',
      });
    } else if (goal === 'gym' && protein < 3) {
      score -= 6;
      contributions.push({
        id: 'nut-low-protein',
        label: `Low Protein (${protein} g)`,
        delta: -6,
        reason: 'Low protein density for Gym mode.',
        evidence: `Nutrition label reports ${protein} g protein ${basisLabel} (< 3 g in Gym mode).`,
        kind: 'negative',
      });
    }
  }

  if (claims.some((c) => /natural|no added sugar/i.test(c)) && hiddenSugars.length > 0) {
    score -= 4;
    contributions.push({
      id: 'claim-penalty',
      label: 'Front-of-pack claim mismatch',
      delta: -4,
      reason: 'Marketing claim conflicts with hidden sugar ingredients.',
      evidence: `Claim(s) [${claims.join(', ')}] conflict with detected sugar alias(es): ${hiddenSugars.map((h) => h.alias).join(', ')}.`,
      kind: 'negative',
    });
  }

  // Missing information inventory that lowers confidence (without inflating/punishing safety score)
  const missingInformation: string[] = [];
  let confidencePenalty = 0;

  const missingNutrients = getMissingNutritionFields(nutrition);
  if (missingNutrients.length > 0) {
    missingInformation.push(
      `Nutrition values not available on the pack: ${missingNutrients.map((m) => m.label).join(', ')}.`
    );
    confidencePenalty += Math.min(35, missingNutrients.length * 6);
  }

  if (context.servingSize !== undefined) {
    const { grams } = parseServingSizeGrams(context.servingSize);
    if (grams === null) {
      missingInformation.push(
        'Exact serving weight in g/ml is missing, so per-100 g normalization cannot be calculated reliably.'
      );
      confidencePenalty += 12;
    }
  }

  const unverifiedIngs = ingredients.filter((i) => i.safetyLevel === 'unverified');
  if (unverifiedIngs.length > 0) {
    missingInformation.push(
      `${unverifiedIngs.length} ingredient(s) could not be matched with high confidence and need manual checking.`
    );
    confidencePenalty += Math.min(25, unverifiedIngs.length * 8);
  }

  if (ingredients.length === 0) {
    missingInformation.push('Full ingredient list is missing.');
    confidencePenalty += 35;
  }

  if (context.isEstimatedFromFront) {
    missingInformation.push(
      'Estimated from front photo only — scan the back ingredient & nutrition panel for verified results.'
    );
    confidencePenalty += 30;
  }

  if (context.labelQualityIssue && context.labelQualityIssue !== 'ok') {
    missingInformation.push(
      `Label photo quality issue (${context.labelQualityIssue}) may hide small print or "may contain" allergen notes.`
    );
    confidencePenalty += 22;
  }

  if (context.fssaiLicense !== undefined && !isValidFssaiLicense(context.fssaiLicense)) {
    missingInformation.push(
      '14-digit FSSAI license number was not detected on the label or database record.'
    );
    confidencePenalty += 8;
  }

  if (
    rawText &&
    !/may contain|produced in a facility|traces of|allergen/i.test(rawText) &&
    context.analysisSource !== 'sample-demo'
  ) {
    missingInformation.push(
      'No "may contain" / allergen statement appeared in the captured text — check the pack directly.'
    );
    confidencePenalty += 6;
  }

  const adjustedConfidence: ConfidenceLevel =
    confidencePenalty >= 30 || Boolean(context.isEstimatedFromFront)
      ? 'Low'
      : confidencePenalty >= 12
        ? 'Medium'
        : 'High';

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  const raisedBy = contributions.filter((c) => c.delta > 0).sort((a, b) => b.delta - a.delta);
  const loweredBy = contributions.filter((c) => c.delta < 0).sort((a, b) => a.delta - b.delta);

  const goalAdviceMap: Record<HealthGoalMode, string> = {
    balanced:
      finalScore >= 75
        ? 'Balanced everyday option with clean ingredients and moderate sodium/sugar.'
        : finalScore >= 50
          ? 'Enjoy occasionally; watch serving sizes and caution-rated additives.'
          : 'Limit frequency due to high processing, sodium/saturated fat, or flagged additives.',
    weightLoss:
      calories > 250 || satFat > 4
        ? 'Calorie-dense per serving; pair with vegetables or pick a higher-fibre, lower-fat snack.'
        : 'Light calorie footprint and supportive fibre for weight management.',
    diabetic:
      sugar > 4 || hiddenSugars.length > 0
        ? 'Contains fast sugars or refined starches that can spike blood glucose.'
        : 'Low sugar impact; verify total carbohydrate portion size.',
    kids:
      ingredients.some((i) => i.safetyLevel === 'harmful') || sodium > 400
        ? 'Not ideal for children due to synthetic dyes/additives or high sodium.'
        : 'Kid-friendly profile with low additive burden.',
    gym:
      protein >= 6
        ? 'Contributes useful protein toward daily recovery macros.'
        : 'Low protein; pair with a clean protein source if used post-workout.',
  };

  return {
    score: finalScore,
    goal,
    contributions,
    raisedBy,
    loweredBy,
    goalAdvice: goalAdviceMap[goal],
    missingInformation,
    adjustedConfidence,
    confidencePenalty,
    disclaimerNote: SCORE_ESTIMATE_DISCLAIMER,
  };
}
