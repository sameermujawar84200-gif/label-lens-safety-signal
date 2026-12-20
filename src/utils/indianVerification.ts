import {
  OffVerificationSummary,
  ProductAnalysis,
  VerificationCheckItem,
} from '../types/ingredient';
import { cleanAndSplitIngredients } from './scanSession';

const INDIAN_BRAND_PATTERNS =
  /\b(amul|parle|britannia|maggi|nestle india|itc|aashirvaad|sunfeast|yippee|bingo|haldiram|bikaji|mtr|dabur|patanjali|tata|mother dairy|balaji|saffola|marico|fortune|everest|mdh|catch|kissan|knorr|bru|bournvita|horlicks|compl?an|paper boat|epigamia|yoga bar|slurrp farm|happilo|farmley|kurkure|uncle chipps|thums up|limca|maaza|frooti|slice|real|tropicana india|cothas|chings|ching's|smith & jones|veeba|wingreens|too yumm|act ii)\b/i;

export function isValidFssaiLicense(license?: string | null): boolean {
  if (!license) return false;
  const digits = license.replace(/\D/g, '');
  return digits.length === 14;
}

/**
 * Checks whether a packaged product is likely sold/manufactured for India
 * using EAN-13 890 prefix, Open Food Facts country tags, 14-digit FSSAI license,
 * or recognized Indian food brands.
 */
export function isIndianPackagedProduct(input: {
  barcode?: string;
  brand?: string;
  productName?: string;
  fssaiLicense?: string;
  countriesTags?: string[];
}): boolean {
  const cleanBarcode = (input.barcode || '').replace(/\D/g, '');
  if (cleanBarcode.startsWith('890')) {
    return true;
  }
  if (
    Array.isArray(input.countriesTags) &&
    input.countriesTags.some((t) => /india|\bin\b/i.test(t))
  ) {
    return true;
  }
  if (isValidFssaiLicense(input.fssaiLicense)) {
    return true;
  }
  if (INDIAN_BRAND_PATTERNS.test(`${input.brand || ''} ${input.productName || ''}`)) {
    return true;
  }
  return false;
}

function tokenSet(text: string): Set<string> {
  const tokens = cleanAndSplitIngredients(text)
    .flatMap((part) => part.toLowerCase().split(/[^a-z0-9]+/))
    .filter((tok) => tok.length >= 3);
  return new Set(tokens);
}

/**
 * Cross-checks Open Food Facts data against scanned/edited label text and the local FSSAI index.
 * Reports honest "Verified" or "Not verified" status per key field — never invents claims.
 */
export function verifyOpenFoodFactsData(
  product: Pick<
    ProductAnalysis,
    | 'name'
    | 'brand'
    | 'barcode'
    | 'fssaiLicense'
    | 'analysisSource'
    | 'isEstimatedFromFront'
    | 'rawIngredientsText'
    | 'offIngredientsText'
    | 'ingredients'
    | 'nutrition'
    | 'countriesTags'
    | 'isIndianProduct'
  >
): OffVerificationSummary {
  const usedOpenFoodFacts =
    product.analysisSource === 'barcode-db' ||
    product.analysisSource === 'off-search' ||
    Boolean(product.offIngredientsText);

  const isIndianProduct =
    Boolean(product.isIndianProduct) ||
    isIndianPackagedProduct({
      barcode: product.barcode,
      brand: product.brand,
      productName: product.name,
      fssaiLicense: product.fssaiLicense,
      countriesTags: product.countriesTags,
    });

  const checks: VerificationCheckItem[] = [];

  // 1. Product & Brand identity
  const hasRealIdentity =
    Boolean(product.name && product.name.trim().length > 2) &&
    !/^(unknown|packaged food product|manual food product)/i.test(product.name.trim()) &&
    Boolean(product.brand && !/^unknown/i.test(product.brand.trim()));
  checks.push({
    key: 'identity',
    label: 'Product & Brand',
    status: hasRealIdentity && !product.isEstimatedFromFront ? 'Verified' : 'Not verified',
    detail: hasRealIdentity
      ? product.isEstimatedFromFront
        ? 'Identified from front photo only; confirm variant on the pack.'
        : 'Product name and brand matched.'
      : 'Brand or exact product variant could not be confirmed.',
  });

  // 2. Ingredients vs. Open Food Facts / label text
  const rawText = (product.rawIngredientsText || '').trim();
  const hasPlaceholderOffText = /ingredients list not provided on open food facts/i.test(rawText);
  if (usedOpenFoodFacts && product.offIngredientsText && rawText && !hasPlaceholderOffText) {
    const offTokens = tokenSet(product.offIngredientsText);
    const labelTokens = tokenSet(rawText);
    let overlap = 0;
    for (const tok of labelTokens) {
      if (offTokens.has(tok)) overlap += 1;
    }
    const ratio = labelTokens.size > 0 ? overlap / labelTokens.size : 0;
    const isMatch = ratio >= 0.5 && labelTokens.size >= 2;
    checks.push({
      key: 'ingredients',
      label: 'Ingredients Cross-Check',
      status: isMatch ? 'Verified' : 'Not verified',
      detail: isMatch
        ? `Cross-checked against Open Food Facts (${Math.round(ratio * 100)}% keyword overlap).`
        : 'Label text differs from Open Food Facts or is incomplete; trust the physical pack.',
    });
  } else if (usedOpenFoodFacts) {
    checks.push({
      key: 'ingredients',
      label: 'Ingredients Cross-Check',
      status: 'Not verified',
      detail: hasPlaceholderOffText
        ? 'Open Food Facts lacked an ingredient list; scan the back label to verify.'
        : 'Open Food Facts ingredients have not been cross-checked against a back-label photo yet.',
    });
  } else {
    checks.push({
      key: 'ingredients',
      label: 'Ingredients Text',
      status:
        rawText.length >= 10 && !product.isEstimatedFromFront ? 'Verified' : 'Not verified',
      detail:
        rawText.length >= 10 && !product.isEstimatedFromFront
          ? 'Read directly from product label or manual entry.'
          : 'Estimated or incomplete text; scan the back of the pack.',
    });
  }

  // 3. FSSAI additive list cross-check
  const unverifiedCount = product.ingredients.filter((i) => i.safetyLevel === 'unverified').length;
  const fssaiMatchedCount = product.ingredients.filter((i) => i.fssaiMatched).length;
  checks.push({
    key: 'additives',
    label: 'FSSAI Additive Cross-Check',
    status:
      product.ingredients.length > 0 && unverifiedCount === 0 ? 'Verified' : 'Not verified',
    detail:
      product.ingredients.length === 0
        ? 'No ingredients available to cross-check.'
        : unverifiedCount > 0
          ? `${unverifiedCount} ingredient(s) could not be matched with high confidence; manual check required.`
          : fssaiMatchedCount > 0
            ? `${fssaiMatchedCount} additive(s) matched against the 202-item FSSAI index.`
            : 'No unverified INS/additive codes detected.',
  });

  // 4. Nutrition facts completeness
  const missingNutrition = product.nutrition.filter((n) => n.missingOnPack).length;
  const nonZeroCount = product.nutrition.filter((n) => n.value > 0).length;
  checks.push({
    key: 'nutrition',
    label: 'Nutrition Facts',
    status: missingNutrition === 0 && nonZeroCount >= 3 ? 'Verified' : 'Not verified',
    detail:
      missingNutrition > 0
        ? `${missingNutrition} nutrition value(s) missing on the pack.`
        : nonZeroCount >= 3
          ? 'Core energy and macro values present.'
          : 'Nutrition values appear incomplete or unverified.',
  });

  // 5. FSSAI 14-digit License
  const validFssai = isValidFssaiLicense(product.fssaiLicense);
  checks.push({
    key: 'fssaiLicense',
    label: 'FSSAI License (14-digit)',
    status: validFssai ? 'Verified' : 'Not verified',
    detail: validFssai
      ? `14-digit FSSAI format detected (${product.fssaiLicense}). Verify active status on FoSCoS portal if unsure.`
      : '14-digit FSSAI license not printed or not found on Open Food Facts.',
  });

  // 6. Indian origin / market indicator
  checks.push({
    key: 'indianOrigin',
    label: 'Indian Market Product',
    status: isIndianProduct ? 'Verified' : 'Not verified',
    detail: isIndianProduct
      ? product.barcode?.startsWith('890')
        ? `GS1 India barcode prefix (890) detected.`
        : 'Recognized Indian packaged food brand, country tag, or FSSAI license.'
      : 'Country of sale/India market could not be confirmed automatically.',
  });

  const keyChecksVerified = checks
    .filter((c) => c.key === 'ingredients' || c.key === 'additives' || c.key === 'nutrition')
    .every((c) => c.status === 'Verified');

  const overallStatus: 'Verified' | 'Not verified' =
    keyChecksVerified && hasRealIdentity ? 'Verified' : 'Not verified';

  const note = usedOpenFoodFacts
    ? 'Open Food Facts is crowd-sourced and may lag Indian recipe updates. Always treat the physical pack as the final source of truth; we do not make medical or safety guarantees.'
    : 'Cross-checked against our local 202-item FSSAI reference. We never invent medical or safety claims—if any item is marked Not verified, check the physical packaging.';

  return {
    usedOpenFoodFacts,
    isIndianProduct,
    overallStatus,
    checks,
    note,
  };
}
