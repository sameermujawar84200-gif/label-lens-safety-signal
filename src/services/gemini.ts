import {
  BarcodeLookupResponse,
  ChatAnswerLanguage,
  ExtractedLabelData,
  ExtractedNutritionInput,
  FrontResolveResult,
  HealthGoalMode,
  ImageSourceType,
  IngredientExplanation,
  OffSearchCandidate,
  PackSide,
  ProductAnalysis,
  SupportedLanguage,
  UserProfilePreferences,
  VisionFrameDetection,
} from '../types/ingredient';
import {
  getCachedAnswerTranslation,
  setCachedAnswerTranslation,
} from '../utils/chatContext';
import {
  detectMayContainStatements,
  evaluateAllergenStatus,
  inferAllergensFromIngredients,
} from '../utils/analysisLogic';
import { buildNutritionMetrics } from '../utils/detectors';
import { findFssaiMatchesInText, mergeWithFssaiData } from '../utils/fssaiMatcher';
import { isIndianPackagedProduct, verifyOpenFoodFactsData } from '../utils/indianVerification';
import { normalizeNutritionMetrics } from '../utils/nutritionNormalization';
import {
  fetchOpenFoodFactsDirect,
  getCachedOpenFoodFacts,
  resolveProductImage,
  setCachedOpenFoodFacts,
} from '../utils/openFoodFacts';
import {
  AnalyzedIngredientsPayload,
  toProductIngredients,
  validateAnalyzedIngredients,
  validateAskQuestionPayload,
  validateExtractedLabel,
  validateIngredientExplanation,
  validateVisionFrameDetection,
} from '../utils/geminiValidation';
import { chunkIngredientItems, splitIngredientList } from '../utils/scanSession';
import { calculateExplainableScore } from '../utils/score';
import { normalizePrintedDateValue } from '../utils/packDates';

export type GeminiErrorCode =
  | 'OFFLINE'
  | 'BLURRY_IMAGE'
  | 'NO_TEXT_FOUND'
  | 'PRODUCT_NOT_FOUND'
  | 'RATE_LIMIT'
  | 'API_KEY_MISSING'
  | 'INVALID_JSON'
  | 'API_ERROR';

export class GeminiServiceError extends Error {
  code: GeminiErrorCode;
  constructor(code: GeminiErrorCode, message: string) {
    super(message);
    this.code = code;
    this.name = 'GeminiServiceError';
  }
}

async function postJsonWithValidation<T>(
  endpoint: string,
  body: unknown,
  validator: (raw: unknown) => T | null
): Promise<T> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    console.error(`[LabelSense Client] ${endpoint} aborted: navigator offline`);
    throw new GeminiServiceError('OFFLINE', 'No internet connection detected. Check Wi-Fi or mobile data.');
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
    } catch (networkErr) {
      console.error(`[LabelSense Client] Network error calling ${endpoint}:`, networkErr);
      throw new GeminiServiceError('OFFLINE', 'No internet or server unreachable. Check your connection.');
    }

    const payload = await response.json().catch(() => null);

    if (!response.ok) {
      const code = (payload?.code as GeminiErrorCode) || 'API_ERROR';
      const msg =
        typeof payload?.message === 'string'
          ? payload.message
          : 'AI service failed to respond.';
      console.error(`[LabelSense Client] ${endpoint} HTTP ${response.status} (${code}):`, msg);
      if (attempt === 0 && (response.status === 429 || response.status === 503 || response.status === 504)) {
        await new Promise((resolve) => setTimeout(resolve, 1200));
        continue;
      }
      throw new GeminiServiceError(
        response.status === 429 ? 'RATE_LIMIT' : code,
        msg
      );
    }

    const validated = validator(payload);
    if (validated !== null) {
      return validated;
    }
    console.error(`[LabelSense Client] ${endpoint} schema validation failed on attempt ${attempt + 1}`, payload);
  }

  throw new GeminiServiceError(
    'INVALID_JSON',
    'AI returned an unexpected format twice. Please retry.'
  );
}

/**
 * Vision auto-detection for any packaged food frame (front, back, nutrition table, barcode, or unclear).
 */
export async function detectCameraFrame(
  imageBase64: string,
  mimeType = 'image/jpeg',
  mode: 'live' | 'capture' = 'capture'
): Promise<VisionFrameDetection> {
  return postJsonWithValidation(
    '/api/gemini/detect-frame',
    { imageBase64, mimeType, mode },
    validateVisionFrameDetection
  );
}

/**
 * Searches Open Food Facts + curated local dataset by product name/brand.
 */
export async function searchProductsByName(query: string): Promise<OffSearchCandidate[]> {
  const q = query.trim();
  if (!q) return [];
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new GeminiServiceError('OFFLINE', 'No internet connection for product search.');
  }
  try {
    const res = await fetch(`/api/off/search?q=${encodeURIComponent(q)}`);
    if (!res.ok) return [];
    const data = (await res.json()) as { found?: boolean; candidates?: OffSearchCandidate[] };
    return Array.isArray(data.candidates) ? data.candidates : [];
  } catch (err) {
    console.error('[LabelSense Client] /api/off/search error:', err);
    return [];
  }
}

/**
 * Front-of-pack ingredient resolution order:
 * (a) Barcode lookup via Open Food Facts
 * (b) Open Food Facts text search by brand + product name
 * (c) Gemini product knowledge fallback (clearly marked as estimated)
 */
export async function resolveFrontOfPackProduct(
  detection: VisionFrameDetection
): Promise<FrontResolveResult> {
  // (a) Barcode if visible
  if (detection.barcodeNumber && detection.barcodeNumber.replace(/\D/g, '').length >= 8) {
    try {
      const barcodeRes = await lookupBarcode(detection.barcodeNumber);
      if (barcodeRes.found && barcodeRes.extracted) {
        return {
          resolvedBy: 'barcode',
          confidenceLevel: 'High',
          matchedImageUrl: barcodeRes.imageUrl || undefined,
          imageSource: barcodeRes.imageSource || 'openfoodfacts',
          barcode: barcodeRes.barcode,
          fssaiLicense: barcodeRes.fssaiLicense,
          extracted: {
            ...barcodeRes.extracted,
            variant: detection.variant || barcodeRes.extracted.variant,
            isIndianProduct: barcodeRes.isIndianProduct ?? barcodeRes.extracted.isIndianProduct,
            countriesTags: barcodeRes.countriesTags ?? barcodeRes.extracted.countriesTags,
            offIngredientsText:
              barcodeRes.extracted.offIngredientsText || barcodeRes.extracted.ingredientsText,
            mfgDate: normalizePrintedDateValue(detection.mfgDate) || barcodeRes.extracted.mfgDate,
            expiryDate: normalizePrintedDateValue(detection.expiryDate) || barcodeRes.extracted.expiryDate,
            bestBeforeText: normalizePrintedDateValue(detection.bestBeforeText) || barcodeRes.extracted.bestBeforeText,
          },
        };
      }
    } catch (err) {
      console.error('[LabelSense Client] Front barcode step failed:', err);
    }
  }

  // (b) Open Food Facts text search by brand + productName
  const searchTerms = [
    detection.brand && !/unknown/i.test(detection.brand) ? detection.brand : '',
    detection.productName && !/packaged food product/i.test(detection.productName)
      ? detection.productName
      : '',
    detection.variant || '',
  ]
    .filter(Boolean)
    .join(' ')
    .trim();

  if (searchTerms.length >= 2) {
    try {
      const candidates = await searchProductsByName(searchTerms);
      if (candidates.length > 0) {
        const best = candidates[0];
        return {
          resolvedBy: 'off-search',
          confidenceLevel: 'Medium',
          matchedImageUrl: best.imageUrl,
          imageSource: best.imageUrl ? 'openfoodfacts' : 'placeholder',
          barcode: best.barcode,
          fssaiLicense: best.fssaiLicense,
          candidates,
          extracted: {
            productName: best.productName,
            brand: best.brand,
            variant: detection.variant,
            category: best.category || detection.category,
            servingSize: best.servingSize || detection.packSize || '100 g',
            quantity: best.quantity || detection.packSize,
            isIndianProduct: best.isIndianProduct,
            countriesTags: best.countriesTags,
            fssaiLicense: best.fssaiLicense,
            offIngredientsText: best.ingredientsText,
            claims: Array.from(new Set([...(best.claims || []), ...(detection.claims || [])])),
            ingredientsText: best.ingredientsText,
            nutrition: best.nutrition,
            qualityIssue: 'ok',
            mfgDate: normalizePrintedDateValue(detection.mfgDate),
            expiryDate: normalizePrintedDateValue(detection.expiryDate),
            bestBeforeText: normalizePrintedDateValue(detection.bestBeforeText),
          },
        };
      }
    } catch (err) {
      console.error('[LabelSense Client] Front OFF text search failed:', err);
    }
  }

  // (c) Gemini's own knowledge of typical ingredients
  if (searchTerms.length >= 2) {
    const estimated = await postJsonWithValidation(
      '/api/gemini/estimate-product',
      {
        productName: detection.productName,
        brand: detection.brand,
        variant: detection.variant,
        category: detection.category,
        packSize: detection.packSize,
        claims: detection.claims,
      },
      (raw) => {
        if (!raw || typeof raw !== 'object') return null;
        const obj = raw as Record<string, unknown>;
        if (typeof obj.recognized !== 'boolean') return null;
        return obj as {
          recognized: boolean;
          productName?: string;
          brand?: string;
          category?: string;
          servingSize?: string;
          claims?: string[];
          ingredientsText?: string;
          nutrition?: Partial<ExtractedNutritionInput>;
        };
      }
    );

    if (estimated.recognized && estimated.ingredientsText?.trim()) {
      const n = estimated.nutrition || {};
      return {
        resolvedBy: 'gemini-estimate',
        confidenceLevel: 'Low',
        notice: 'Estimated from product knowledge, scan the back for exact ingredients',
        extracted: {
          productName: estimated.productName || detection.productName,
          brand: estimated.brand || detection.brand,
          variant: detection.variant,
          category: estimated.category || detection.category,
          servingSize: estimated.servingSize || detection.packSize || '100 g',
          quantity: detection.packSize,
          claims: Array.from(new Set([...(estimated.claims || []), ...(detection.claims || [])])),
          ingredientsText: estimated.ingredientsText.trim(),
          nutrition: {
            energyKcal: Number(n.energyKcal || 0),
            proteinG: Number(n.proteinG || 0),
            carbsG: Number(n.carbsG || 0),
            sugarG: Number(n.sugarG || 0),
            fatG: Number(n.fatG || 0),
            saturatedFatG: Number(n.saturatedFatG || 0),
            fiberG: Number(n.fiberG || 0),
            sodiumMg: Number(n.sodiumMg || 0),
          },
          qualityIssue: 'ok',
          mfgDate: normalizePrintedDateValue(detection.mfgDate),
          expiryDate: normalizePrintedDateValue(detection.expiryDate),
          bestBeforeText: normalizePrintedDateValue(detection.bestBeforeText),
        },
      };
    }
  }

  return {
    resolvedBy: 'none',
    confidenceLevel: 'Low',
  };
}

/**
 * Vision OCR extraction from compressed label image via server-side Gemini proxy.
 */
export async function extractFromImage(
  imageBase64: string,
  mimeType = 'image/jpeg'
): Promise<ExtractedLabelData> {
  const extracted = await postJsonWithValidation(
    '/api/gemini/extract',
    { imageBase64, mimeType },
    validateExtractedLabel
  );

  if (extracted.qualityIssue === 'blurry') {
    throw new GeminiServiceError(
      'BLURRY_IMAGE',
      'Image too blurry — hold steady for 1 second, tap video to focus, or turn on brighter light.'
    );
  }
  if (extracted.qualityIssue === 'no_text' || !extracted.ingredientsText.trim()) {
    throw new GeminiServiceError(
      'NO_TEXT_FOUND',
      'No label found — point directly at the front logo or the back ingredient list in good light.'
    );
  }

  return extracted;
}

/**
 * Matches FSSAI local database first, runs Gemini ingredient classification in active language
 * (automatically chunking long lists so zero ingredients are dropped), merges FSSAI regulatory ratings,
 * and computes transparent explainable score.
 */
export async function analyzeIngredients(params: {
  productName: string;
  brand: string;
  variant?: string;
  category: string;
  servingSize: string;
  quantity?: string;
  claims: string[];
  ingredientsText: string;
  nutrition: ExtractedNutritionInput;
  language: SupportedLanguage;
  healthGoal: HealthGoalMode;
  previewImageUrl?: string;
  imageSource?: ImageSourceType;
  barcode?: string;
  fssaiLicense?: string;
  analysisSource?: ProductAnalysis['analysisSource'];
  isEstimatedFromFront?: boolean;
  capturedSides?: PackSide[];
  mfgDate?: string;
  expiryDate?: string;
  bestBeforeText?: string;
  labelQualityIssue?: ProductAnalysis['labelQualityIssue'];
  ocrRetryUsed?: boolean;
  preprocessingApplied?: ProductAnalysis['preprocessingApplied'];
  isIndianProduct?: boolean;
  countriesTags?: string[];
  offIngredientsText?: string;
  onProgress?: (info: {
    analyzed: number;
    total: number;
    step: 'reading' | 'fssai' | 'scoring';
  }) => void;
}): Promise<ProductAnalysis> {
  if (!params.ingredientsText.trim()) {
    throw new GeminiServiceError(
      'NO_TEXT_FOUND',
      'Ingredient list cannot be empty before analysis.'
    );
  }

  const parsedItems = splitIngredientList(params.ingredientsText);
  const batches = parsedItems.length > 12 ? chunkIngredientItems(parsedItems, 10) : [parsedItems];
  const expectedTotal = Math.max(parsedItems.length, 1);

  params.onProgress?.({ analyzed: 0, total: expectedTotal, step: 'fssai' });

  const allAiIngredients: AnalyzedIngredientsPayload['ingredients'] = [];
  let combinedSummary = '';
  let isVegetarian = true;
  let isVegan = true;
  let isJainFriendly = true;

  for (let bIdx = 0; bIdx < batches.length; bIdx++) {
    const batchItems = batches[bIdx];
    const batchText = batchItems.length > 0 ? batchItems.join(', ') : params.ingredientsText;
    const localFssaiMatches = findFssaiMatchesInText(batchText);

    const aiResult = await postJsonWithValidation(
      '/api/gemini/analyze',
      {
        productName: params.productName,
        brand: params.brand,
        claims: params.claims,
        ingredientsText: batchText,
        ingredientItems: batchItems.length > 0 ? batchItems : undefined,
        nutrition: params.nutrition,
        language: params.language,
        fssaiMatches: localFssaiMatches,
        batchOnly: bIdx > 0,
      },
      validateAnalyzedIngredients
    );

    allAiIngredients.push(...aiResult.ingredients);
    if (bIdx === 0) {
      combinedSummary = aiResult.summary;
    }
    isVegetarian = isVegetarian && aiResult.isVegetarian;
    isVegan = isVegan && aiResult.isVegan;
    isJainFriendly = isJainFriendly && aiResult.isJainFriendly;

    const analyzedSoFar = Math.min(expectedTotal, allAiIngredients.length);
    params.onProgress?.({
      analyzed: analyzedSoFar,
      total: Math.max(expectedTotal, allAiIngredients.length),
      step: bIdx === batches.length - 1 ? 'scoring' : 'fssai',
    });
  }

  const allLocalFssaiMatches = findFssaiMatchesInText(params.ingredientsText);
  const baseIngredients = toProductIngredients(allAiIngredients);
  const mergedIngredients = mergeWithFssaiData(baseIngredients, allLocalFssaiMatches);
  const servingSize = params.servingSize.trim() || '100 g';
  const analysisSource = params.analysisSource || 'gemini-ai';
  const nutritionBasis =
    params.nutrition.nutritionBasis ||
    (analysisSource === 'barcode-db' || analysisSource === 'off-search'
      ? 'per_100g'
      : 'per_serving');
  const nutritionMetrics = buildNutritionMetrics(params.nutrition, {
    servingSize,
    basis: nutritionBasis,
    analysisSource,
    missingFields: params.nutrition.missingFields,
  });
  const scoreResult = calculateExplainableScore(
    mergedIngredients,
    nutritionMetrics,
    params.claims,
    params.healthGoal,
    {
      servingSize,
      fssaiLicense: params.fssaiLicense,
      isEstimatedFromFront: params.isEstimatedFromFront,
      labelQualityIssue: params.labelQualityIssue || 'ok',
      analysisSource,
      rawIngredientsText: params.ingredientsText,
      nutritionBasis,
    }
  );

  const resolvedImage = resolveProductImage({
    userUploadUrl: params.imageSource === 'user-upload' ? params.previewImageUrl : undefined,
    openFoodFactsUrl: params.imageSource === 'openfoodfacts' ? params.previewImageUrl : undefined,
    demoUrl:
      params.imageSource === 'demo' || (!params.imageSource && params.previewImageUrl)
        ? params.previewImageUrl
        : undefined,
  });

  const finalTotal = Math.max(parsedItems.length, mergedIngredients.length);
  const mayContainWarnings = detectMayContainStatements(params.ingredientsText, mergedIngredients);
  const allergenVerification = evaluateAllergenStatus({
    rawIngredientsText: params.ingredientsText,
    ingredients: mergedIngredients,
    isEstimatedFromFront: params.isEstimatedFromFront,
    analysisSource,
    labelQualityIssue: params.labelQualityIssue || 'ok',
    mayContainWarnings,
  });

  const isIndianProduct =
    Boolean(params.isIndianProduct) ||
    isIndianPackagedProduct({
      barcode: params.barcode,
      brand: params.brand,
      productName: params.productName,
      fssaiLicense: params.fssaiLicense,
      countriesTags: params.countriesTags,
    });

  const offVerification = verifyOpenFoodFactsData({
    name: params.productName.trim() || 'Scanned Packaged Product',
    brand: params.brand.trim() || 'Unknown Brand',
    barcode: params.barcode,
    fssaiLicense: params.fssaiLicense || 'Not printed',
    analysisSource,
    isEstimatedFromFront: params.isEstimatedFromFront,
    rawIngredientsText: params.ingredientsText,
    offIngredientsText: params.offIngredientsText,
    ingredients: mergedIngredients,
    nutrition: nutritionMetrics,
    countriesTags: params.countriesTags,
    isIndianProduct,
  });

  return {
    id: `scan-${Date.now()}`,
    name: params.productName.trim() || 'Scanned Packaged Product',
    brand: params.brand.trim() || 'Unknown Brand',
    variant: params.variant?.trim() || undefined,
    category: params.category.trim() || 'Packaged Food',
    servingSize,
    quantity: params.quantity?.trim() || undefined,
    imageUrl: resolvedImage.url,
    imageSource: params.imageSource || resolvedImage.source,
    barcode: params.barcode,
    claims: params.claims,
    rawIngredientsText: params.ingredientsText,
    healthScore: scoreResult.score,
    fssaiLicense: params.fssaiLicense || 'Not printed',
    scannedAt: new Date().toISOString(),
    isVegetarian,
    isVegan,
    isJainFriendly,
    allergensPresent: inferAllergensFromIngredients(mergedIngredients),
    summary: combinedSummary || 'Complete ingredient and FSSAI safety review.',
    ingredients: mergedIngredients,
    nutrition: nutritionMetrics,
    nutritionBasis,
    analysisSource,
    isEstimatedFromFront: params.isEstimatedFromFront,
    ingredientStats: {
      analyzed: mergedIngredients.length,
      total: finalTotal,
    },
    capturedSides: params.capturedSides,
    mfgDate: normalizePrintedDateValue(params.mfgDate),
    expiryDate: normalizePrintedDateValue(params.expiryDate),
    bestBeforeText: normalizePrintedDateValue(params.bestBeforeText),
    labelQualityIssue: params.labelQualityIssue || 'ok',
    mayContainWarnings: mayContainWarnings.length > 0 ? mayContainWarnings : undefined,
    allergenVerification,
    ocrRetryUsed: params.ocrRetryUsed,
    preprocessingApplied: params.preprocessingApplied,
    isIndianProduct,
    countriesTags: params.countriesTags,
    offIngredientsText: params.offIngredientsText,
    offVerification,
  };
}

/**
 * Simple explanation + healthier alternatives for a tapped ingredient.
 */
export async function explainIngredient(params: {
  ingredientName: string;
  insNumber?: string;
  productContext: string;
  language: SupportedLanguage;
  sourceTag?: string;
  sourceReference?: string;
  safetyLevel?: string;
  unverifiedReason?: string;
  unverifiedIngredients?: Array<{ name: string; reason?: string }>;
}): Promise<IngredientExplanation> {
  return postJsonWithValidation(
    '/api/gemini/explain',
    params,
    validateIngredientExplanation
  );
}

/**
 * Follow-up Q&A chat on an ingredient inside the explainer panel.
 */
export async function askQuestion(params: {
  ingredientName: string;
  productContext: string;
  question: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  language: SupportedLanguage;
  unverifiedIngredients?: Array<{ name: string; reason?: string }>;
  sourceReference?: string;
}): Promise<string> {
  const res = await postJsonWithValidation(
    '/api/gemini/ask',
    params,
    validateAskQuestionPayload
  );
  return res.answer;
}

/**
 * AI one-line comparison verdict for 2-3 packaged products.
 */
export async function generateCompareVerdict(
  products: ProductAnalysis[],
  language: SupportedLanguage,
  profile?: UserProfilePreferences
): Promise<string> {
  const compact = products.map((p) => {
    const norm = normalizeNutritionMetrics(p.nutrition, {
      servingSize: p.servingSize,
      basis: p.nutritionBasis,
      analysisSource: p.analysisSource,
    });
    const per100 = (key: string) =>
      norm.metrics.find((m) => m.key === key)?.per100gValue ?? 'not available on the pack';
    return {
      name: p.name,
      brand: p.brand,
      healthScore: p.healthScore,
      servingSize: p.servingSize,
      harmfulIngredients: p.ingredients.filter((i) => i.safetyLevel === 'harmful').map((i) => i.name),
      cautionIngredients: p.ingredients.filter((i) => i.safetyLevel === 'caution').map((i) => i.name),
      per100g: {
        energyKcal: per100('energy'),
        sugarG: per100('sugar'),
        sodiumMg: per100('sodium'),
        saturatedFatG: per100('saturatedFat'),
        proteinG: per100('protein'),
      },
      allergens: p.allergensPresent,
    };
  });

  const res = await postJsonWithValidation(
    '/api/gemini/compare-verdict',
    {
      products: compact,
      language,
      profile: profile
        ? {
            allergies: profile.allergies,
            diets: profile.diets,
            healthGoal: profile.healthGoal,
          }
        : undefined,
    },
    (raw) => {
      if (raw && typeof raw === 'object' && typeof (raw as { verdict?: unknown }).verdict === 'string') {
        const verdict = ((raw as { verdict: string }).verdict || '').trim();
        return verdict ? { verdict } : null;
      }
      return null;
    }
  );
  return res.verdict;
}

async function consumeSseStream(
  endpoint: string,
  payload: unknown,
  onDelta: (delta: string) => void,
  signal?: AbortSignal
): Promise<string> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new GeminiServiceError('OFFLINE', 'You appear to be offline. Reconnect and retry.');
  }

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new GeminiServiceError('OFFLINE', 'Unable to reach AI assistant. Check your connection.');
  }

  if (!response.ok) {
    const errBody = await response.json().catch(() => null);
    const code = (errBody?.code as GeminiErrorCode) || 'API_ERROR';
    const message =
      typeof errBody?.message === 'string'
        ? errBody.message
        : 'AI assistant failed to respond.';
    throw new GeminiServiceError(response.status === 429 ? 'RATE_LIMIT' : code, message);
  }

  const reader = response.body?.getReader();
  if (!reader) {
    throw new GeminiServiceError('API_ERROR', 'Streaming response unavailable.');
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const events = buffer.split('\n\n');
    buffer = events.pop() || '';

    for (const evt of events) {
      const lines = evt.split('\n');
      for (const line of lines) {
        if (!line.startsWith('data:')) continue;
        const jsonStr = line.slice(5).trim();
        if (!jsonStr) continue;
        const parsed = JSON.parse(jsonStr) as {
          delta?: string;
          done?: boolean;
          error?: string;
          code?: GeminiErrorCode;
        };
        if (parsed.error) {
          throw new GeminiServiceError(parsed.code || 'API_ERROR', parsed.error);
        }
        if (parsed.delta) {
          fullText += parsed.delta;
          onDelta(parsed.delta);
        }
      }
    }
  }

  return fullText;
}

/**
 * Streams responses from the contextual Gemini AI assistant via SSE.
 */
export async function streamAssistantChat(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  context: unknown;
  language: SupportedLanguage;
  answerLanguage?: ChatAnswerLanguage;
  onDelta: (delta: string) => void;
  signal?: AbortSignal;
}): Promise<string> {
  return consumeSseStream(
    '/api/gemini/chat',
    {
      message: params.message,
      history: params.history,
      context: params.context,
      language: params.language,
      answerLanguage: params.answerLanguage ?? 'auto',
    },
    params.onDelta,
    params.signal
  );
}

/**
 * Streams responses for the standalone Ask AI chatbot page (/ask) via SSE.
 */
export async function streamStandaloneAskChat(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  profile?: unknown;
  attachedProduct?: unknown;
  language: SupportedLanguage;
  answerLanguage?: ChatAnswerLanguage;
  onDelta: (delta: string) => void;
  signal?: AbortSignal;
}): Promise<string> {
  return consumeSseStream(
    '/api/gemini/ask-chat',
    {
      message: params.message,
      history: params.history,
      profile: params.profile,
      attachedProduct: params.attachedProduct,
      language: params.language,
      answerLanguage: params.answerLanguage ?? 'auto',
    },
    params.onDelta,
    params.signal
  );
}

/**
 * Translates an AI answer into English, Hindi, or Marathi while preserving Markdown formatting,
 * backed by localStorage + server caches to prevent duplicate API calls.
 */
export async function translateAnswerText(
  text: string,
  targetLanguage: SupportedLanguage
): Promise<{ translatedText: string; targetLanguage: SupportedLanguage; cached: boolean }> {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new GeminiServiceError('NO_TEXT_FOUND', 'Nothing to translate.');
  }

  const localCached = getCachedAnswerTranslation(trimmed, targetLanguage);
  if (localCached) {
    return {
      translatedText: localCached,
      targetLanguage,
      cached: true,
    };
  }

  const res = await postJsonWithValidation(
    '/api/gemini/translate',
    { text: trimmed, targetLanguage },
    (raw) => {
      if (!raw || typeof raw !== 'object') return null;
      const obj = raw as { translatedText?: unknown; cached?: unknown };
      if (typeof obj.translatedText !== 'string' || !obj.translatedText.trim()) return null;
      return {
        translatedText: obj.translatedText.trim(),
        targetLanguage,
        cached: Boolean(obj.cached),
      };
    }
  );

  setCachedAnswerTranslation(trimmed, targetLanguage, res.translatedText);
  return res;
}

/**
 * Generates a 4-6 sentence conversational audio summary for Result or Compare pages.
 */
export async function generateSpokenSummary(params: {
  mode: 'result' | 'compare';
  product?: ProductAnalysis;
  products?: ProductAnalysis[];
  score?: number;
  allergens?: string[];
  language: SupportedLanguage;
  forceRefresh?: boolean;
}): Promise<{ summary: string; sentences: string[]; source?: 'gemini' | 'fallback' }> {
  const compactProduct = params.product
    ? {
        name: params.product.name,
        brand: params.product.brand,
        healthScore: params.score ?? params.product.healthScore,
        harmfulIngredients: params.product.ingredients
          .filter((i) => i.safetyLevel === 'harmful')
          .map((i) => i.name),
        cautionIngredients: params.product.ingredients
          .filter((i) => i.safetyLevel === 'caution')
          .slice(0, 4)
          .map((i) => i.name),
        sugarG: params.product.nutrition.find((n) => n.key === 'sugar')?.value ?? 0,
        sodiumMg: params.product.nutrition.find((n) => n.key === 'sodium')?.value ?? 0,
      }
    : undefined;

  const compactProducts = params.products?.map((p) => ({
    name: p.name,
    brand: p.brand,
    healthScore: p.healthScore,
    harmfulIngredients: p.ingredients
      .filter((i) => i.safetyLevel === 'harmful')
      .map((i) => i.name),
    sugarG: p.nutrition.find((n) => n.key === 'sugar')?.value ?? 0,
    sodiumMg: p.nutrition.find((n) => n.key === 'sodium')?.value ?? 0,
    allergens: p.allergensPresent,
  }));

  return postJsonWithValidation(
    '/api/gemini/spoken-summary',
    {
      mode: params.mode,
      product: compactProduct,
      products: compactProducts,
      score: params.score,
      allergens: params.allergens ?? [],
      language: params.language,
      forceRefresh: Boolean(params.forceRefresh),
    },
    (raw) => {
      if (!raw || typeof raw !== 'object') return null;
      const obj = raw as { summary?: unknown; sentences?: unknown; source?: unknown };
      if (typeof obj.summary !== 'string' || !obj.summary.trim()) return null;
      const sentences = Array.isArray(obj.sentences)
        ? obj.sentences.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        : [obj.summary.trim()];
      return {
        summary: obj.summary.trim(),
        sentences: sentences.length > 0 ? sentences : [obj.summary.trim()],
        source: obj.source === 'fallback' ? 'fallback' : 'gemini',
      };
    }
  );
}

/**
 * Synthesizes female speech audio via server-side Gemini TTS fallback (v1beta Kore voice).
 */
export async function generateGeminiTtsAudio(
  text: string,
  language: SupportedLanguage
): Promise<{ audioBase64: string; mimeType: string }> {
  return postJsonWithValidation(
    '/api/gemini/tts',
    { text, language },
    (raw) => {
      if (!raw || typeof raw !== 'object') return null;
      const obj = raw as { audioBase64?: unknown; mimeType?: unknown };
      if (typeof obj.audioBase64 !== 'string' || !obj.audioBase64.trim()) return null;
      return {
        audioBase64: obj.audioBase64,
        mimeType: typeof obj.mimeType === 'string' ? obj.mimeType : 'audio/wav',
      };
    }
  );
}

/**
 * Lookup packaged food barcode using local cache first (works offline), then server proxy,
 * with direct Open Food Facts API v2 fallback.
 */
export async function lookupBarcode(code: string): Promise<BarcodeLookupResponse> {
  const cleanCode = code.trim();
  const cached = getCachedOpenFoodFacts(cleanCode);
  if (cached && cached.found) {
    return cached;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new GeminiServiceError('OFFLINE', 'Offline: cannot look up uncached barcode.');
  }

  try {
    const res = await fetch(`/api/barcode/${encodeURIComponent(cleanCode)}`);
    if (res.ok) {
      const data = (await res.json()) as BarcodeLookupResponse;
      if (data.found) {
        setCachedOpenFoodFacts(cleanCode, data);
        return data;
      }
    }
  } catch {
    // Fall through to direct Open Food Facts API v2 query
  }

  const direct = await fetchOpenFoodFactsDirect(cleanCode);
  if (direct.found) {
    setCachedOpenFoodFacts(cleanCode, direct);
    return direct;
  }

  return { found: false, barcode: cleanCode, source: 'none' };
}
