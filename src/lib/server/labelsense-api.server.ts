// LabelSense API handlers, ported from the original Express server.
// Prompts, schemas and business rules are unchanged; AI calls go through the Lovable AI Gateway.
import fssaiJson from "../../data/fssai.json";
import {
  FALLBACK_MODEL,
  GoogleGenAI,
  PRIMARY_MODEL,
  ThinkingLevel,
  Type,
  synthesizeSpeech,
} from "./genai-shim.server";
import { createMiniApp, type MiniApp, type Request, type Response } from "./mini-http.server";

interface FssaiEntry {
  name: string;
  insNumber: string;
  category: string;
  safetyLevel: 'safe' | 'caution' | 'harmful';
  note: string;
}

const MODEL_NAME: string = PRIMARY_MODEL;
const FALLBACK_MODEL_NAME: string = FALLBACK_MODEL;

const fssaiData = fssaiJson as unknown as FssaiEntry[];

const sharedClient = new GoogleGenAI();
function getGeminiClient(): GoogleGenAI | null {
  return sharedClient;
}

const ALL_MODELS = [MODEL_NAME, FALLBACK_MODEL_NAME];
const modelCooldownUntil = new Map<string, number>();

function isDailyQuotaError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  return (
    lower.includes('generaterequestsperday') ||
    lower.includes('perday') ||
    (lower.includes('429') && lower.includes('quota'))
  );
}

function shouldFallbackModel(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  return (
    lower.includes('504') ||
    lower.includes('503') ||
    lower.includes('502') ||
    lower.includes('500') ||
    lower.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit') ||
    lower.includes('404') ||
    lower.includes('not_found') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('deadline') ||
    lower.includes('expired') ||
    lower.includes('timeout') ||
    lower.includes('aborted')
  );
}

function getOrderedModels(): string[] {
  const now = Date.now();
  const active = ALL_MODELS.filter((m) => (modelCooldownUntil.get(m) ?? 0) <= now);
  if (active.length > 0) {
    return [...active];
  }
  return [...ALL_MODELS].sort(
    (a, b) => (modelCooldownUntil.get(a) ?? 0) - (modelCooldownUntil.get(b) ?? 0)
  );
}

function noteModelFailure(modelUsed: string, err: unknown) {
  if (!shouldFallbackModel(err)) return;
  const cooldownMs = isDailyQuotaError(err) ? 60 * 60 * 1000 : 2 * 60 * 1000;
  modelCooldownUntil.set(modelUsed, Date.now() + cooldownMs);
}

async function generateWithModelFallback(
  ai: GoogleGenAI,
  paramsFactory: (model: string) => Parameters<GoogleGenAI['models']['generateContent']>[0]
) {
  const candidates = getOrderedModels();
  let lastError: unknown;

  for (const model of candidates) {
    for (let retry = 0; retry < 2; retry++) {
      try {
        return await ai.models.generateContent(paramsFactory(model));
      } catch (err) {
        lastError = err;
        if (!shouldFallbackModel(err)) {
          throw err;
        }
        // Only retry the same model once on transient non-daily errors (503/504/timeout)
        if (!isDailyQuotaError(err) && retry === 0) {
          await new Promise((r) => setTimeout(r, 700));
          continue;
        }
        noteModelFailure(model, err);
        break;
      }
    }
  }

  throw lastError;
}

function languageName(code: string): string {
  if (code === 'hi') return 'Hindi (Devanagari script)';
  if (code === 'mr') return 'Marathi (Devanagari script)';
  return 'English';
}

function plainLanguageLabel(code: string): 'English' | 'Hindi' | 'Marathi' {
  if (code === 'hi') return 'Hindi';
  if (code === 'mr') return 'Marathi';
  return 'English';
}

function inferQuestionLanguage(
  text: string,
  fallbackCode: string
): 'en' | 'hi' | 'mr' {
  const trimmed = text.trim();
  const safeFallback: 'en' | 'hi' | 'mr' =
    fallbackCode === 'hi' || fallbackCode === 'mr' ? fallbackCode : 'en';
  if (!trimmed) return safeFallback;

  if (/[\u0900-\u097F]/.test(trimmed)) {
    const marathiRegex =
      /(ळ|ऍ|ऑ|(?:^|[\s.,!?()'"-])(?:आहे|आहेत|नाही|नाहीत|काय|कसे|तुमच्या|तुमचे|साखर|प्रथिने|माझ्या|मुलांसाठी|मुलांना|अ‍ॅलर्जी|भाजलेले|घटक|कृपया|चांगले|घ्या|करावे|वापरा|असलेले|पर्याय|किंवा|सोबत|मध्ये|यामुळे|म्हणून|तुम्ही|त्यामुळे|मिळतात|ठेवा)(?=$|[\s.,!?()'"-]))/;
    return marathiRegex.test(trimmed) ? 'mr' : 'hi';
  }

  return 'en';
}

function buildAnswerLanguageInstruction(
  answerLanguage: unknown,
  userQuestion: string,
  fallbackLanguage: unknown
): string {
  const fallback = typeof fallbackLanguage === 'string' ? fallbackLanguage : 'en';
  const explicit =
    answerLanguage === 'en' || answerLanguage === 'hi' || answerLanguage === 'mr'
      ? answerLanguage
      : null;

  if (explicit) {
    const selectedLanguage = plainLanguageLabel(explicit);
    return (
      `LANGUAGE RULE: Reply in ${selectedLanguage}. ` +
      `Use natural, simple ${selectedLanguage} in the proper script (Devanagari for Hindi and Marathi). ` +
      `Keep food and ingredient names understandable. ` +
      `Always reply ONLY in ${selectedLanguage}, even if the user's question or context JSON is in another language.`
    );
  }

  const inferred = inferQuestionLanguage(userQuestion, fallback);
  const selectedLanguage = plainLanguageLabel(inferred);
  return (
    `LANGUAGE RULE: Match the language the user wrote in (English, Hindi, or Marathi). ` +
    `Based on their message, Reply in ${selectedLanguage} (or match Hindi/Marathi if they wrote Hinglish/Marathish). ` +
    `Use natural, simple ${selectedLanguage} in the proper script (Devanagari for Hindi and Marathi). ` +
    `Keep food and ingredient names understandable.`
  );
}

function classifyGeminiError(err: unknown): { status: number; code: string; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return {
      status: 429,
      code: 'RATE_LIMIT',
      message: 'AI rate limit reached. Please wait a few seconds and retry.',
    };
  }
  if (lower.includes('api_key') || lower.includes('permission_denied') || lower.includes('403')) {
    return {
      status: 503,
      code: 'API_KEY_MISSING',
      message: 'Gemini API key is not configured or lacks permission. Check Settings > Secrets.',
    };
  }
  if (
    lower.includes('504') ||
    lower.includes('503') ||
    lower.includes('deadline') ||
    lower.includes('expired') ||
    lower.includes('unavailable') ||
    lower.includes('high demand') ||
    lower.includes('network') ||
    lower.includes('fetch') ||
    lower.includes('econn') ||
    lower.includes('timeout')
  ) {
    return {
      status: 503,
      code: 'UPSTREAM_UNAVAILABLE',
      message: 'Unable to reach AI service right now. Please try again in a moment.',
    };
  }
  return {
    status: 502,
    code: 'API_ERROR',
    message: 'AI processing failed on this request. Please retry.',
  };
}

function logServerError(scope: string, err: unknown) {
  const raw = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
  const sanitized = raw.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]').slice(0, 260);
  console.warn(`[LabelSense Server] ${scope}:`, sanitized);
}

function stripJsonCodeFences(rawText: string | undefined): string {
  let cleaned = (rawText ?? '').trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  if (!cleaned.startsWith('{') && !cleaned.startsWith('[')) {
    const firstObj = cleaned.indexOf('{');
    const lastObj = cleaned.lastIndexOf('}');
    if (firstObj !== -1 && lastObj > firstObj) {
      cleaned = cleaned.slice(firstObj, lastObj + 1);
    }
  }
  return cleaned;
}

async function generateStrictJsonWithRetry<T>(
  ai: GoogleGenAI,
  requestFactory: (retryAttempt: number) => Promise<string | undefined>,
  validator: (parsed: unknown) => T | null
): Promise<T> {
  let lastError = 'Invalid JSON response from AI';

  for (let attempt = 0; attempt < 2; attempt++) {
    const rawText = await requestFactory(attempt);
    const cleaned = stripJsonCodeFences(rawText);
    try {
      const parsed = JSON.parse(cleaned);
      const valid = validator(parsed);
      if (valid !== null) {
        return valid;
      }
      lastError = 'Schema validation failed on AI JSON output';
      console.error(`[LabelSense JSON] Validation failed on attempt ${attempt + 1}:`, cleaned.slice(0, 400));
    } catch (parseErr) {
      lastError = 'Failed to parse AI JSON output';
      console.error(
        `[LabelSense JSON] Parse failed on attempt ${attempt + 1}:`,
        parseErr instanceof Error ? parseErr.message : parseErr,
        cleaned.slice(0, 300)
      );
    }
  }

  throw new Error(lastError);
}

function isObject(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object');
}

const CURATED_SAMPLE_BARCODES: Record<
  string,
  {
    imageUrl: string;
    imageSource: 'demo';
    quantity: string;
    fssaiLicense: string;
    extracted: {
      productName: string;
      brand: string;
      category: string;
      servingSize: string;
      quantity: string;
      claims: string[];
      ingredientsText: string;
      nutrition: {
        energyKcal: number;
        proteinG: number;
        carbsG: number;
        sugarG: number;
        fatG: number;
        saturatedFatG: number;
        fiberG: number;
        sodiumMg: number;
      };
      qualityIssue: 'ok';
      mfgDate?: string;
      expiryDate?: string;
      bestBeforeText?: string;
    };
  }
> = {
  '8901058000238': {
    imageUrl: '/demo/masala-noodles.jpg',
    imageSource: 'demo',
    quantity: '75 g',
    fssaiLicense: '10014011001895',
    extracted: {
      productName: 'Spiced Masala Instant Noodles',
      brand: 'Masala Magic',
      category: 'Instant Meals & Noodles',
      servingSize: '75 g (1 pack)',
      quantity: '75 g',
      claims: ['100% Real Spices', 'No Added MSG'],
      ingredientsText:
        'Refined Wheat Flour (Maida), Refined Palmolein Oil, Dehydrated Onion & Garlic Powder, Iodised Salt, Hydrolysed Soy Protein, Maltodextrin, Disodium 5\'-Ribonucleotides (INS 635), Tertiary Butylhydroquinone (INS 319), Sunset Yellow FCF (INS 110), Guar Gum (INS 412)',
      nutrition: {
        energyKcal: 335,
        proteinG: 6.8,
        carbsG: 46.5,
        sugarG: 2.1,
        fatG: 13.4,
        saturatedFatG: 6.2,
        fiberG: 1.8,
        sodiumMg: 890,
      },
      qualityIssue: 'ok',
      mfgDate: 'MFD 10/2026',
      bestBeforeText: 'Best before 9 months from manufacture',
    },
  },
  '8901491101837': {
    imageUrl: '/demo/oat-biscuits.jpg',
    imageSource: 'demo',
    quantity: '250 g',
    fssaiLicense: '10018022007412',
    extracted: {
      productName: 'Wholegrain Oat Digestive Biscuits',
      brand: 'Oat & Co.',
      category: 'Biscuits & Bakery',
      servingSize: '30 g (2 biscuits)',
      quantity: '250 g',
      claims: ['High Fibre', 'Natural'],
      ingredientsText:
        'Wholegrain Rolled Oats (44%), Whole Wheat Flour, Invert Sugar Syrup, Cold-Pressed Sunflower Oil, Skimmed Milk Solids, Sodium Hydrogen Carbonate (INS 500(ii)), Soy Lecithin (INS 322), Sodium Metabisulfite (INS 223)',
      nutrition: {
        energyKcal: 138,
        proteinG: 3.4,
        carbsG: 19.2,
        sugarG: 4.8,
        fatG: 5.1,
        saturatedFatG: 1.1,
        fiberG: 3.1,
        sodiumMg: 112,
      },
      qualityIssue: 'ok',
      mfgDate: '12/09/2026',
      expiryDate: '11/03/2027',
      bestBeforeText: 'Best before 6 months from manufacture',
    },
  },
  '8906010501204': {
    imageUrl: '/demo/almond-drink.jpg',
    imageSource: 'demo',
    quantity: '1 L',
    fssaiLicense: '10020043003109',
    extracted: {
      productName: 'Unsweetened Roasted Almond Beverage',
      brand: 'Almond Brew',
      category: 'Plant-Based Beverages',
      servingSize: '250 ml (1 glass)',
      quantity: '1 L',
      claims: ['No Added Sugar', 'Dairy Free', 'Vegan'],
      ingredientsText:
        'Filtered Water, Roasted California Almonds (5.5%), Tricalcium Phosphate (INS 341(iii)), Gellan Gum (INS 418), Sunflower Lecithin (INS 322), Mixed Tocopherols (INS 306)',
      nutrition: {
        energyKcal: 42,
        proteinG: 1.6,
        carbsG: 1.2,
        sugarG: 0,
        fatG: 3.4,
        saturatedFatG: 0.3,
        fiberG: 0.9,
        sodiumMg: 78,
      },
      qualityIssue: 'ok',
      mfgDate: '05/11/2026',
      expiryDate: '04/08/2027',
    },
  },
};

function buildApp(): MiniApp {
  const app = createMiniApp();

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, fssaiCount: fssaiData.length });
  });

  app.get('/api/gemini/status', async (_req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.json({
        ok: false,
        code: 'API_KEY_MISSING',
        message: 'Gemini API key is not configured on the server.',
      });
      return;
    }

    const startedAt = Date.now();
    try {
      const response = await generateWithModelFallback(ai, (model) => ({
        model,
        contents: 'Reply with OK.',
      }));
      const text = (response.text || '').trim();
      res.json({
        ok: Boolean(text),
        latencyMs: Date.now() - startedAt,
        message: text ? 'Connected' : 'Empty response from Gemini API.',
      });
    } catch (err) {
      const classified = classifyGeminiError(err);
      res.json({
        ok: false,
        code: classified.code,
        message: classified.message,
        latencyMs: Date.now() - startedAt,
      });
    }
  });

  app.post('/api/gemini/extract', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'API_KEY_MISSING',
        message: 'Gemini API key is not configured on the server. Set GEMINI_API_KEY in Secrets.',
      });
      return;
    }

    const { imageBase64, mimeType } = req.body ?? {};
    if (typeof imageBase64 !== 'string' || !imageBase64.trim()) {
      res.status(400).json({ code: 'INVALID_INPUT', message: 'Image payload is required.' });
      return;
    }

    const safeMime =
      typeof mimeType === 'string' && mimeType.startsWith('image/') ? mimeType : 'image/jpeg';

    try {
      const result = await generateStrictJsonWithRetry(
        ai,
        async (attempt) => {
          const response = await generateWithModelFallback(ai, (model) => ({
            model,
            contents: {
              parts: [
                {
                  inlineData: {
                    mimeType: safeMime,
                    data: imageBase64,
                  },
                },
                {
                  text:
                    'Extract the packaged food label information from this image into strict JSON. ' +
                    'If the image is too blurry to read text reliably, set qualityIssue="blurry". ' +
                    'If no food label / ingredient / nutrition text is present, set qualityIssue="no_text". ' +
                    'Otherwise set qualityIssue="ok" and transcribe ingredientsText verbatim (preserving INS/E numbers), front-of-pack claims, nutrition facts (set nutrition.nutritionBasis to "per_100g" if values are per 100g/100ml or "per_serving" if per serving, and list any missing nutrient keys among ["energy","protein","carbs","sugar","fat","saturatedFat","fiber","sodium"] in nutrition.missingFields instead of inventing values), and any printed dates on the pack: ' +
                    'mfgDate (manufacture/packed date copied verbatim, e.g. "12/09/2026", "MFD 03/2026", "निर्माण दिनांक 15/08/2026", or "" if not visible), ' +
                    'expiryDate (expiry/use-by date copied verbatim, e.g. "EXP: DEC 2026", "BB 11/03/2027", "समाप्ती दिनांक ...", or "" if not visible), and ' +
                    'bestBeforeText (exact best-before duration phrase printed, e.g. "Best before 6 months from manufacture", or "" if not visible). NEVER invent or guess dates.' +
                    (attempt > 0 ? ' Ensure output strictly conforms to the JSON schema.' : ''),
                },
              ],
            },
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  productName: { type: Type.STRING },
                  brand: { type: Type.STRING },
                  category: { type: Type.STRING },
                  servingSize: { type: Type.STRING },
                  claims: { type: Type.ARRAY, items: { type: Type.STRING } },
                  ingredientsText: { type: Type.STRING },
                  qualityIssue: { type: Type.STRING },
                  mfgDate: { type: Type.STRING },
                  expiryDate: { type: Type.STRING },
                  bestBeforeText: { type: Type.STRING },
                  nutrition: {
                    type: Type.OBJECT,
                    properties: {
                      energyKcal: { type: Type.NUMBER },
                      proteinG: { type: Type.NUMBER },
                      carbsG: { type: Type.NUMBER },
                      sugarG: { type: Type.NUMBER },
                      fatG: { type: Type.NUMBER },
                      saturatedFatG: { type: Type.NUMBER },
                      fiberG: { type: Type.NUMBER },
                      sodiumMg: { type: Type.NUMBER },
                      nutritionBasis: { type: Type.STRING },
                      missingFields: { type: Type.ARRAY, items: { type: Type.STRING } },
                    },
                  },
                },
                required: ['productName', 'ingredientsText', 'qualityIssue', 'nutrition'],
              },
            },
          }));
          return response.text;
        },
        (parsed) => {
          if (!isObject(parsed)) return null;
          const qi = parsed.qualityIssue;
          if (qi !== 'ok' && qi !== 'blurry' && qi !== 'no_text') return null;
          if (typeof parsed.ingredientsText !== 'string') return null;
          if (qi === 'ok' && parsed.ingredientsText.trim().length < 3) return null;
          return parsed;
        }
      );

      res.json(result);
    } catch (err) {
      const classified = classifyGeminiError(err);
      res.status(classified.status).json({ code: classified.code, message: classified.message });
    }
  });

  app.post('/api/gemini/detect-frame', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'API_KEY_MISSING',
        message: 'Gemini API key is not configured on the server. Set GEMINI_API_KEY in Secrets.',
      });
      return;
    }

    const { imageBase64, mimeType, mode } = req.body ?? {};
    if (typeof imageBase64 !== 'string' || !imageBase64.trim()) {
      res.status(400).json({ code: 'INVALID_INPUT', message: 'Image payload is required.' });
      return;
    }

    const safeMime =
      typeof mimeType === 'string' && mimeType.startsWith('image/') ? mimeType : 'image/jpeg';
    const isLive = mode === 'live';

    const prompt =
      'Inspect this packaged food camera frame (may show front brand/logo, back ingredient list, nutrition table, barcode, or unclear shot). ' +
      'Handle English, Hindi (Devanagari), Marathi (Devanagari), curved/rotated wrappers, small text, glare, and multi-line lists carefully.\n' +
      'Return strict JSON with:\n' +
      '- side: EXACTLY one of "front", "back", "nutrition_table", "barcode_only", "unclear".\n' +
      '  Use "front" when brand/product packaging front is visible (even without ingredients).\n' +
      '  Use "back" when ingredient list text is visible.\n' +
      '  Use "nutrition_table" when primarily a nutrition facts table is visible without full ingredients.\n' +
      '  Use "barcode_only" when only a barcode is clearly legible.\n' +
      '  Use "unclear" when blurry, dark, glared over, or no packaged food label is recognizable.\n' +
      '- productName, brand, variant (e.g. "Masala", "Classic"), category, packSize (e.g. "75 g", "250 ml"), barcodeNumber (digits only if visible, else ""), claims (front/pack claims array), language (detected text language like "en", "hi", "mr", or "mixed").\n' +
      '- ingredientsText: verbatim transcribed ingredients (preserving INS/E numbers, original script, parenthetical details, and any "May contain..." / shared-facility allergen advisory lines). If side is "back" and part of the ingredient list is cut off at an edge, transcribe what is visible, set qualityIssue="partial", and explain clearly in missingPartHint (e.g. "Move the camera to the right to see the full list").\n' +
      '- nutritionFacts: object with servingSize, energyKcal, proteinG, carbsG, sugarG, fatG, saturatedFatG, fiberG, sodiumMg (0 if not visible).\n' +
      '- mfgDate: printed manufacture/packed date copied EXACTLY as shown (supports DD/MM/YYYY, DD-MM-YY, MM/YYYY, "MFD 03/2026", Hindi/Marathi labels like "निर्माण दिनांक", "उत्पादन दिनांक", "पैकिंग दिनांक", Devanagari digits). Empty string "" if not visible — NEVER invent a date.\n' +
      '- expiryDate: printed expiry / use-by / BB date copied EXACTLY as shown (e.g. "EXP: DEC 2026", "BB 15/08/2027", "Use by ...", "समाप्ती दिनांक", "अंतिम मुदत"). Empty string "" if not visible — NEVER invent a date.\n' +
      '- bestBeforeText: exact printed best-before text if present (e.g. "Best before 6 months from manufacture"), else "". Note: if a frame shows ONLY printed date stamps (such as bottom/lid/side of a pack), set side="back" and qualityIssue="ok" so the dates are captured.\n' +
      '- confidence: 0 to 100.\n' +
      '- qualityIssue: EXACTLY one of "ok", "blurry", "glare", "no_label", "partial".\n' +
      '- guidance: EXACTLY one of "ok", "move_closer", "hold_steady", "more_light", "move_left", "move_right", "move_up", "move_down".';

    try {
      const result = await generateStrictJsonWithRetry(
        ai,
        async (attempt) => {
          const response = await generateWithModelFallback(ai, (model) => {
            const canUseLowThinking = isLive && model === MODEL_NAME;
            return {
              model,
              contents: {
                parts: [
                  {
                    inlineData: {
                      mimeType: safeMime,
                      data: imageBase64,
                    },
                  },
                  {
                    text:
                      prompt +
                      (attempt > 0
                        ? '\nIMPORTANT: Return ONLY valid JSON strictly matching the schema.'
                        : ''),
                  },
                ],
              },
              config: {
                ...(canUseLowThinking
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : {}),
                responseMimeType: 'application/json',
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    side: { type: Type.STRING },
                    productName: { type: Type.STRING },
                    brand: { type: Type.STRING },
                    variant: { type: Type.STRING },
                    category: { type: Type.STRING },
                    packSize: { type: Type.STRING },
                    barcodeNumber: { type: Type.STRING },
                    ingredientsText: { type: Type.STRING },
                    mfgDate: { type: Type.STRING },
                    expiryDate: { type: Type.STRING },
                    bestBeforeText: { type: Type.STRING },
                    claims: { type: Type.ARRAY, items: { type: Type.STRING } },
                    language: { type: Type.STRING },
                    confidence: { type: Type.NUMBER },
                    qualityIssue: { type: Type.STRING },
                    missingPartHint: { type: Type.STRING },
                    guidance: { type: Type.STRING },
                    nutritionFacts: {
                      type: Type.OBJECT,
                      properties: {
                        servingSize: { type: Type.STRING },
                        energyKcal: { type: Type.NUMBER },
                        proteinG: { type: Type.NUMBER },
                        carbsG: { type: Type.NUMBER },
                        sugarG: { type: Type.NUMBER },
                        fatG: { type: Type.NUMBER },
                        saturatedFatG: { type: Type.NUMBER },
                        fiberG: { type: Type.NUMBER },
                        sodiumMg: { type: Type.NUMBER },
                      },
                    },
                  },
                  required: ['side', 'productName', 'brand', 'ingredientsText', 'confidence', 'qualityIssue', 'guidance'],
                },
              },
            };
          });
          return response.text;
        },
        (parsed) => {
          if (!isObject(parsed)) return null;
          const validSides = new Set(['front', 'back', 'nutrition_table', 'barcode_only', 'unclear']);
          if (typeof parsed.side !== 'string' || !validSides.has(parsed.side)) return null;
          return parsed;
        }
      );

      res.json(result);
    } catch (err) {
      logServerError('/api/gemini/detect-frame', err);
      const classified = classifyGeminiError(err);
      res.status(classified.status).json({ code: classified.code, message: classified.message });
    }
  });

  app.post('/api/gemini/estimate-product', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'API_KEY_MISSING',
        message: 'Gemini API key is not configured on the server. Set GEMINI_API_KEY in Secrets.',
      });
      return;
    }

    const { productName, brand, variant, category, packSize, claims } = req.body ?? {};
    const queryName = typeof productName === 'string' ? productName.trim() : '';
    const queryBrand = typeof brand === 'string' ? brand.trim() : '';
    if (!queryName && !queryBrand) {
      res.status(400).json({ code: 'INVALID_INPUT', message: 'Product name or brand is required.' });
      return;
    }

    try {
      const result = await generateStrictJsonWithRetry(
        ai,
        async (attempt) => {
          const response = await generateWithModelFallback(ai, (model) => ({
            model,
            contents:
              `Identify this packaged food product from its front-of-pack name and provide its typical published ingredient list and nutrition per serving in strict JSON.\n` +
              `Product: ${queryName || 'Unknown'}\n` +
              `Brand: ${queryBrand || 'Unknown'}\n` +
              `Variant: ${variant || ''}\n` +
              `Category: ${category || ''}\n` +
              `Pack Size: ${packSize || ''}\n` +
              `Claims: ${Array.isArray(claims) ? claims.join(', ') : ''}\n` +
              `If this is clearly NOT a real/recognizable packaged food product or is random gibberish, set recognized=false and ingredientsText="".\n` +
              `Otherwise set recognized=true and provide canonical productName, brand, category, servingSize, claims, comma-separated ingredientsText (with INS numbers if typical for the Indian/global formulation), and nutritionFacts.` +
              (attempt > 0 ? '\nReturn ONLY valid JSON.' : ''),
            config: {
              ...(model === MODEL_NAME
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  recognized: { type: Type.BOOLEAN },
                  productName: { type: Type.STRING },
                  brand: { type: Type.STRING },
                  category: { type: Type.STRING },
                  servingSize: { type: Type.STRING },
                  claims: { type: Type.ARRAY, items: { type: Type.STRING } },
                  ingredientsText: { type: Type.STRING },
                  nutrition: {
                    type: Type.OBJECT,
                    properties: {
                      energyKcal: { type: Type.NUMBER },
                      proteinG: { type: Type.NUMBER },
                      carbsG: { type: Type.NUMBER },
                      sugarG: { type: Type.NUMBER },
                      fatG: { type: Type.NUMBER },
                      saturatedFatG: { type: Type.NUMBER },
                      fiberG: { type: Type.NUMBER },
                      sodiumMg: { type: Type.NUMBER },
                    },
                  },
                },
                required: ['recognized', 'productName', 'brand', 'ingredientsText', 'nutrition'],
              },
            },
          }));
          return response.text;
        },
        (parsed) => {
          if (!isObject(parsed) || typeof parsed.recognized !== 'boolean') return null;
          if (parsed.recognized && (typeof parsed.ingredientsText !== 'string' || !parsed.ingredientsText.trim())) {
            return null;
          }
          return parsed;
        }
      );

      res.json(result);
    } catch (err) {
      logServerError('/api/gemini/estimate-product', err);
      const classified = classifyGeminiError(err);
      res.status(classified.status).json({ code: classified.code, message: classified.message });
    }
  });

  app.post('/api/gemini/analyze', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'API_KEY_MISSING',
        message: 'Gemini API key is not configured on the server. Set GEMINI_API_KEY in Secrets.',
      });
      return;
    }

    const {
      productName,
      brand,
      claims,
      ingredientsText,
      ingredientItems,
      nutrition,
      language,
      fssaiMatches,
      batchOnly,
    } = req.body ?? {};
    const itemsList = Array.isArray(ingredientItems)
      ? ingredientItems.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
      : [];

    if ((typeof ingredientsText !== 'string' || !ingredientsText.trim()) && itemsList.length === 0) {
      res.status(400).json({ code: 'NO_TEXT_FOUND', message: 'Ingredient text is empty.' });
      return;
    }

    const targetLang = languageName(typeof language === 'string' ? language : 'en');
    const explicitBatchPrompt =
      itemsList.length > 0
        ? `CRITICAL COMPLETENESS RULE: You MUST return one analyzed object for EVERY SINGLE ONE of these ${itemsList.length} ingredients in exact order without skipping, combining, or truncating ANY item:\n${itemsList
            .map((item, idx) => `${idx + 1}. ${item}`)
            .join('\n')}`
        : `CRITICAL COMPLETENESS RULE: Analyze EVERY SINGLE ingredient present in the list without skipping or truncating any ingredient.`;

    try {
      const result = await generateStrictJsonWithRetry(
        ai,
        async (attempt) => {
          const response = await generateWithModelFallback(ai, (model) => ({
            model,
            contents:
              `Analyze this packaged food product and return strict JSON.\n` +
              `Output language for summary, role, explanation, and whoShouldAvoid fields MUST be: ${targetLang}.\n` +
              `Product: ${productName || 'Packaged Product'} (${brand || 'Unknown'})\n` +
              `Claims: ${Array.isArray(claims) ? claims.join(', ') : 'None'}\n` +
              `Ingredients text: ${ingredientsText || itemsList.join(', ')}\n` +
              `${explicitBatchPrompt}\n` +
              `Nutrition: ${JSON.stringify(nutrition || {})}\n` +
              `Pre-matched FSSAI local entries (respect these safety levels when applicable): ${JSON.stringify(
                fssaiMatches || []
              )}\n` +
              `For EVERY ingredient return:\n` +
              `- name: display name (if label is Hindi/Marathi include Original + English, e.g. "मैदा (Refined Wheat Flour)")\n` +
              `- originalName: exact text from label\n` +
              `- englishName: standard English ingredient name\n` +
              `- insNumber: optional INS/E code (e.g. "INS 319")\n` +
              `- role: category such as "Preservative", "Artificial Colour", "Emulsifier", "Sweetener", "Flavour Enhancer", "Antioxidant", "Thickener", "Base Grain", "Oil / Fat", "Spice"\n` +
              `- safetyLevel: MUST be exactly "safe", "caution", "harmful", or "unverified". CRITICAL: If an ingredient, code, or OCR fragment is unknown, ambiguous, obscured, missing an exact INS/E number, or cannot be verified confidently, set safetyLevel="unverified" and explain why in unverifiedReason — NEVER classify an unknown/unverified ingredient as "harmful" automatically.\n` +
              `- unverifiedReason: concise reason in ${targetLang} only when safetyLevel="unverified"\n` +
              `- explanation: concise 1-line health/safety reason in ${targetLang}\n` +
              `- whoShouldAvoid: array of affected groups in ${targetLang} (e.g. ["Kids", "Diabetics", "Soy allergic"], or [] if safe for general consumption)\n` +
              `- sourceTag: regulatory reference tag when known such as "FSSAI", "WHO", "EFSA", or "FSSAI · WHO"\n` +
              (batchOnly ? 'Keep top-level summary brief (1 sentence).' : 'Write a clear 2-sentence product summary.') +
              (attempt > 0 ? ' Return strictly valid JSON matching the schema.' : ''),
            config: {
              ...(model === MODEL_NAME
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  summary: { type: Type.STRING },
                  isVegetarian: { type: Type.BOOLEAN },
                  isVegan: { type: Type.BOOLEAN },
                  isJainFriendly: { type: Type.BOOLEAN },
                  ingredients: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        name: { type: Type.STRING },
                        originalName: { type: Type.STRING },
                        englishName: { type: Type.STRING },
                        insNumber: { type: Type.STRING },
                        role: { type: Type.STRING },
                        safetyLevel: { type: Type.STRING },
                        unverifiedReason: { type: Type.STRING },
                        explanation: { type: Type.STRING },
                        whoShouldAvoid: { type: Type.ARRAY, items: { type: Type.STRING } },
                        sourceTag: { type: Type.STRING },
                      },
                      required: ['name', 'role', 'safetyLevel', 'explanation'],
                    },
                  },
                },
                required: ['summary', 'isVegetarian', 'isVegan', 'isJainFriendly', 'ingredients'],
              },
            },
          }));
          return response.text;
        },
        (parsed) => {
          if (!isObject(parsed)) return null;
          if (typeof parsed.summary !== 'string' || !parsed.summary.trim()) return null;
          if (!Array.isArray(parsed.ingredients) || parsed.ingredients.length === 0) return null;
          for (const item of parsed.ingredients) {
            if (!isObject(item)) return null;
            if (typeof item.name !== 'string' || !item.name.trim()) return null;
            const normLevel =
              typeof item.safetyLevel === 'string' ? item.safetyLevel.trim().toLowerCase() : '';
            if (
              normLevel !== 'safe' &&
              normLevel !== 'caution' &&
              normLevel !== 'harmful' &&
              normLevel !== 'unverified'
            ) {
              return null;
            }
            item.safetyLevel = normLevel;
            if (typeof item.explanation !== 'string' || !item.explanation.trim()) return null;
          }
          return parsed;
        }
      );

      res.json(result);
    } catch (err) {
      logServerError('/api/gemini/analyze', err);
      const classified = classifyGeminiError(err);

      // If daily Gemini quota is exhausted across all models, degrade gracefully using local FSSAI dataset
      if (classified.code === 'RATE_LIMIT' || classified.code === 'UPSTREAM_UNAVAILABLE') {
        const rawText = typeof ingredientsText === 'string' ? ingredientsText : itemsList.join(', ');
        const parsedTokens =
          itemsList.length > 0
            ? itemsList
            : rawText
                .split(/,(?![^(]*\))/)
                .map((s: string) => s.trim())
                .filter(Boolean);

        const safeTokens = parsedTokens.length > 0 ? parsedTokens : [rawText.trim()];
        const lowerFull = rawText.toLowerCase();

        const analyzedItems = safeTokens.map((itemText: string) => {
          const lower = itemText.toLowerCase();
          const insMatch = itemText.match(/\b(?:ins|e)\s*[-:]?\s*(\d{3,4}[a-z]?(?:\([ivx]+\))?)/i);
          const normIns = insMatch ? `INS ${insMatch[1].toUpperCase()}` : undefined;
          const fssaiHit = fssaiData.find(
            (f) =>
              (normIns && f.insNumber.toUpperCase() === normIns) ||
              lower.includes(f.name.toLowerCase()) ||
              (Array.isArray((f as { alternativeNames?: string[] }).alternativeNames) &&
                (f as { alternativeNames?: string[] }).alternativeNames!.some((alt) =>
                  lower.includes(alt.toLowerCase())
                ))
          );

          if (fssaiHit) {
            return {
              name: itemText,
              originalName: itemText,
              englishName: fssaiHit.name,
              insNumber: fssaiHit.insNumber,
              role: fssaiHit.category,
              safetyLevel: fssaiHit.safetyLevel,
              explanation: fssaiHit.note,
              whoShouldAvoid:
                fssaiHit.safetyLevel === 'harmful'
                  ? ['Children', 'Sensitive individuals']
                  : [],
              sourceTag: (fssaiHit as { source?: string }).source?.split('—')[0]?.trim() || 'FSSAI',
            };
          }

          const isSugarOrSaltOrPalm =
            /\b(sugar|sucrose|fructose|corn syrup|maltodextrin|dextrose|palmolein|palm oil|salt|sodium)\b/i.test(
              lower
            );
          const isRefinedFlour = /\b(maida|refined wheat)\b/i.test(lower);
          const isCommonWhole =
            /\b(spice|turmeric|chilli|cumin|coriander|garlic|onion|ginger|water|milk|oat|wheat|almond|peanut|soy|rice|butter|ghee|cocoa|oil|flour|starch|vinegar|yeast|honey|cream|cheese|mango|tomato|potato)\b/i.test(
              lower
            );

          let safetyLevel: 'safe' | 'caution' | 'harmful' | 'unverified' = 'unverified';
          let role = 'Ingredient';
          let explanation =
            'Ingredient not verified against the FSSAI additive index; inspect the physical label for exact details.';
          let unverifiedReason: string | undefined = normIns
            ? `Code ${normIns} was not found in the FSSAI additive database.`
            : 'No confident FSSAI or common-ingredient match found during offline review.';
          let whoShouldAvoid: string[] = [];

          if (isSugarOrSaltOrPalm) {
            safetyLevel = 'caution';
            unverifiedReason = undefined;
            role = /salt|sodium/i.test(lower)
              ? 'Seasoning / Sodium'
              : /palm/i.test(lower)
                ? 'Oil / Fat'
                : 'Sweetener / Sugar';
            explanation =
              'Safe in moderation; limit frequent excess intake for heart or blood sugar balance.';
            whoShouldAvoid = /salt|sodium/i.test(lower)
              ? ['Hypertension']
              : /palm/i.test(lower)
                ? ['Heart risk']
                : ['Diabetics'];
          } else if (isRefinedFlour) {
            safetyLevel = 'caution';
            unverifiedReason = undefined;
            role = 'Base Grain';
            explanation = 'Refined grain flour with low fibre and faster glycemic response.';
            whoShouldAvoid = ['Diabetics', 'Gluten allergic'];
          } else if (isCommonWhole && !normIns) {
            safetyLevel = 'safe';
            unverifiedReason = undefined;
            role = /\b(turmeric|chilli|cumin|coriander|garlic|onion|ginger)\b/i.test(lower)
              ? 'Spice / Seasoning'
              : 'Whole Ingredient';
            explanation = 'Standard culinary food ingredient recognized in packaged food formulations.';
          }

          return {
            name: itemText,
            originalName: itemText,
            englishName: itemText,
            insNumber: normIns,
            role,
            safetyLevel,
            unverifiedReason,
            explanation,
            whoShouldAvoid,
            sourceTag: safetyLevel === 'unverified' ? 'Unverified — Check Pack' : 'FSSAI Reference',
          };
        });

        res.json({
          summary: `${productName || 'This product'} was analyzed via the local FSSAI additive reference across ${analyzedItems.length} ingredients because the Gemini AI quota limit was reached.`,
          isVegetarian: !/\b(chicken|meat|fish|egg|gelatin|carmine|ins 120)\b/i.test(lowerFull),
          isVegan: !/\b(milk|whey|casein|butter|ghee|honey|egg|lactose|chicken|meat|fish)\b/i.test(lowerFull),
          isJainFriendly: !/\b(onion|garlic|potato|ginger|carrot|beet)\b/i.test(lowerFull),
          ingredients: analyzedItems,
        });
        return;
      }

      res.status(classified.status).json({ code: classified.code, message: classified.message });
    }
  });

  app.post('/api/gemini/explain', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'API_KEY_MISSING',
        message: 'Gemini API key is not configured on the server.',
      });
      return;
    }

    const {
      ingredientName,
      insNumber,
      productContext,
      language,
      sourceTag,
      sourceReference,
      safetyLevel,
      unverifiedReason,
    } = req.body ?? {};
    if (typeof ingredientName !== 'string' || !ingredientName.trim()) {
      res.status(400).json({ code: 'INVALID_INPUT', message: 'Ingredient name is required.' });
      return;
    }
    const targetLang = languageName(typeof language === 'string' ? language : 'en');
    const isUnverified = safetyLevel === 'unverified';

    try {
      const result = await generateStrictJsonWithRetry(
        ai,
        async () => {
          const response = await generateWithModelFallback(ai, (model) => ({
            model,
            contents:
              `Explain food ingredient "${ingredientName}" ${insNumber ? `(${insNumber})` : ''} ` +
              `found in "${productContext || 'a packaged food'}" in ${targetLang}.\n` +
              (isUnverified
                ? `NOTE: This item is marked "Unverified / needs checking" (${unverifiedReason || 'not matched in FSSAI index'}). Clearly tell the user why it requires verification and do NOT assume it is harmful without evidence.\n`
                : '') +
              `Database regulatory context: ${sourceReference || sourceTag || 'FSSAI Food Additives Index'}.\n` +
              `Return simpleExplanation, whyUsed, 2-3 healthierAlternatives, safetyContext, sourceTag (e.g. "${sourceTag || 'FSSAI'}"), and sourceReference in strict JSON.`,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  ingredientName: { type: Type.STRING },
                  simpleExplanation: { type: Type.STRING },
                  whyUsed: { type: Type.STRING },
                  healthierAlternatives: { type: Type.ARRAY, items: { type: Type.STRING } },
                  safetyContext: { type: Type.STRING },
                  sourceTag: { type: Type.STRING },
                  sourceReference: { type: Type.STRING },
                },
                required: [
                  'ingredientName',
                  'simpleExplanation',
                  'whyUsed',
                  'healthierAlternatives',
                  'safetyContext',
                ],
              },
            },
          }));
          return response.text;
        },
        (parsed) => {
          if (!isObject(parsed)) return null;
          if (typeof parsed.simpleExplanation !== 'string' || !parsed.simpleExplanation.trim())
            return null;
          if (typeof parsed.whyUsed !== 'string' || !parsed.whyUsed.trim()) return null;
          if (!Array.isArray(parsed.healthierAlternatives)) return null;
          return {
            ...parsed,
            sourceTag:
              (typeof parsed.sourceTag === 'string' && parsed.sourceTag.trim()) ||
              (typeof sourceTag === 'string' ? sourceTag : undefined),
            sourceReference:
              (typeof parsed.sourceReference === 'string' && parsed.sourceReference.trim()) ||
              (typeof sourceReference === 'string' ? sourceReference : undefined),
            isUnverified,
          };
        }
      );

      res.json(result);
    } catch (err) {
      const classified = classifyGeminiError(err);
      res.status(classified.status).json({ code: classified.code, message: classified.message });
    }
  });

  app.post('/api/gemini/ask', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'API_KEY_MISSING',
        message: 'Gemini API key is not configured on the server.',
      });
      return;
    }

    const {
      ingredientName,
      productContext,
      question,
      history,
      language,
      unverifiedIngredients,
      sourceReference,
    } = req.body ?? {};
    if (typeof question !== 'string' || !question.trim()) {
      res.status(400).json({ code: 'INVALID_INPUT', message: 'Question is required.' });
      return;
    }
    const targetLang = languageName(typeof language === 'string' ? language : 'en');
    const unverifiedList = Array.isArray(unverifiedIngredients) ? unverifiedIngredients : [];

    try {
      const result = await generateStrictJsonWithRetry(
        ai,
        async () => {
          const response = await generateWithModelFallback(ai, (model) => ({
            model,
            contents:
              `You are answering a follow-up question about ingredient "${ingredientName || 'food ingredient'}" ` +
              `in product "${productContext || 'packaged food'}". Respond clearly and concisely in ${targetLang}.\n` +
              `Regulatory reference: ${sourceReference || 'FSSAI'}.\n` +
              `Unverified ingredients needing further checking on this product: ${JSON.stringify(unverifiedList)}\n` +
              `If the user asks which ingredients require further checking, list each item from the unverified list with its reason (or state clearly if zero ingredients require further checking).\n` +
              `Prior turns: ${JSON.stringify(Array.isArray(history) ? history.slice(-4) : [])}\n` +
              `User question: ${question}`,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  answer: { type: Type.STRING },
                },
                required: ['answer'],
              },
            },
          }));
          return response.text;
        },
        (parsed) => {
          if (!isObject(parsed) || typeof parsed.answer !== 'string' || !parsed.answer.trim())
            return null;
          return parsed;
        }
      );

      res.json(result);
    } catch (err) {
      const classified = classifyGeminiError(err);
      res.status(classified.status).json({ code: classified.code, message: classified.message });
    }
  });

  app.post('/api/gemini/compare-verdict', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'API_KEY_MISSING',
        message: 'Gemini API key is not configured on the server.',
      });
      return;
    }

    const { products, language, profile } = req.body ?? {};
    if (!Array.isArray(products) || products.length < 2) {
      res.status(400).json({ code: 'INVALID_INPUT', message: 'At least 2 products are required.' });
      return;
    }
    const targetLang = languageName(typeof language === 'string' ? language : 'en');
    const profileNote =
      profile && typeof profile === 'object'
        ? `User profile: ${JSON.stringify(profile)}. CRITICAL: Never recommend a product that conflicts with the user's selected allergies/diets, and tailor the recommendation to their health goal. `
        : '';

    try {
      const result = await generateStrictJsonWithRetry(
        ai,
        async () => {
          const response = await generateWithModelFallback(ai, (model) => ({
            model,
            contents:
              `Compare these packaged food products using their per-100g nutrition, ingredients, and allergens. ` +
              profileNote +
              `Give ONE concise, practical verdict in ${targetLang} (max 34 words) explaining the key difference and which option is better. Do not make medical claims; if key data is marked "not available on the pack", acknowledge it:\n` +
              JSON.stringify(products),
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  verdict: { type: Type.STRING },
                },
                required: ['verdict'],
              },
            },
          }));
          return response.text;
        },
        (parsed) => {
          if (!isObject(parsed) || typeof parsed.verdict !== 'string' || !parsed.verdict.trim()) {
            return null;
          }
          return parsed;
        }
      );

      res.json(result);
    } catch (err) {
      const classified = classifyGeminiError(err);
      res.status(classified.status).json({ code: classified.code, message: classified.message });
    }
  });

  app.post('/api/gemini/chat', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'API_KEY_MISSING',
        message: 'Gemini API key is not configured on the server. Set GEMINI_API_KEY in Secrets.',
      });
      return;
    }

    const { message, history, context, language, answerLanguage } = req.body ?? {};
    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ code: 'INVALID_INPUT', message: 'Message is required.' });
      return;
    }

    const langRule = buildAnswerLanguageInstruction(answerLanguage, message, language);
    const contextJson = JSON.stringify(context ?? {});
    const safeHistory = Array.isArray(history)
      ? history
          .slice(-8)
          .filter(
            (m): m is { role: string; text: string } =>
              Boolean(m && typeof m.text === 'string' && m.text.trim())
          )
      : [];

    const systemInstruction =
      `You are LabelSense AI, a concise packaged-food ingredient & nutrition assistant.\n` +
      `${langRule}\n` +
      `Keep every answer short (3 to 5 sentences max) and in simple, everyday words. Use clean markdown bullets only when listing alternatives or comparisons.\n` +
      `If the user asks which ingredients require further checking (or unverified ingredients), inspect "unverifiedIngredients" (or ingredients with safetyLevel="unverified") in the JSON context, list each item and its reason (without claiming unverified items are harmful), or state clearly if all ingredients are verified.\n` +
      `For any health, medical, kids, pregnancy, or disease-related question (like diabetes or allergies), include a brief note that this is informational guidance, not medical advice.\n` +
      `If the user asks about topics unrelated to food, nutrition, packaged products, FSSAI additives, or allergies, politely decline and invite them to ask about food labels or ingredients instead.\n` +
      `Structured App Context (JSON):\n${contextJson}`;

    const contents = [
      ...safeHistory.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.text }],
      })),
      {
        role: 'user',
        parts: [{ text: message.trim() }],
      },
    ];

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(': connected\n\n');

    let closed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        closed = true;
      }
    });

    const streamModel = async (model: string) => {
      const stream = await ai.models.generateContentStream({
        model,
        contents,
        config: {
          systemInstruction,
        },
      });

      let emitted = false;
      for await (const chunk of stream) {
        if (closed) break;
        const delta = chunk.text;
        if (delta) {
          emitted = true;
          res.write(`data: ${JSON.stringify({ delta })}\n\n`);
        }
      }
      return emitted;
    };

    try {
      const candidates = getOrderedModels();
      let streamErr: unknown;
      let streamedOk = false;

      for (const model of candidates) {
        if (closed) break;
        try {
          await streamModel(model);
          streamedOk = true;
          break;
        } catch (err) {
          streamErr = err;
          if (!closed && shouldFallbackModel(err)) {
            noteModelFailure(model, err);
            continue;
          }
          throw err;
        }
      }

      if (!streamedOk && !closed && streamErr) {
        throw streamErr;
      }

      if (!closed) {
        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
        res.end();
      }
    } catch (err) {
      const classified = classifyGeminiError(err);
      if (!closed) {
        res.write(
          `data: ${JSON.stringify({ error: classified.message, code: classified.code })}\n\n`
        );
        res.end();
      }
    }
  });

  const spokenSummaryCache = new Map<
    string,
    { data: { summary: string; sentences: string[]; source: 'gemini' }; expiresAt: number }
  >();

  app.post('/api/gemini/spoken-summary', async (req: Request, res: Response) => {
    const { mode, product, products, score, allergens, language, forceRefresh } = req.body ?? {};
    const langCode = typeof language === 'string' ? language : 'en';
    const targetLang = languageName(langCode);
    const summaryMode = mode === 'compare' ? 'compare' : 'result';

    if (summaryMode === 'result' && !product) {
      res.status(400).json({ code: 'INVALID_INPUT', message: 'Product data is required.' });
      return;
    }
    if (summaryMode === 'compare' && (!Array.isArray(products) || products.length < 2)) {
      res.status(400).json({ code: 'INVALID_INPUT', message: 'At least 2 products are required.' });
      return;
    }

    const cacheKey = JSON.stringify({
      summaryMode,
      productName: product?.name ?? '',
      score: typeof score === 'number' ? score : product?.healthScore ?? 0,
      productNames: Array.isArray(products) ? products.map((p: { name?: string }) => p?.name ?? '') : [],
      allergens: Array.isArray(allergens) ? [...allergens].sort() : [],
      langCode,
    });

    const now = Date.now();
    if (!forceRefresh) {
      const cached = spokenSummaryCache.get(cacheKey);
      if (cached && cached.expiresAt > now) {
        res.json(cached.data);
        return;
      }
    }

    const buildServerFallbackSummary = () => {
      if (summaryMode === 'compare' && Array.isArray(products) && products.length >= 2) {
        const sorted = [...products].sort(
          (a: { healthScore?: number }, b: { healthScore?: number }) =>
            (b?.healthScore ?? 0) - (a?.healthScore ?? 0)
        );
        const best = sorted[0];
        const other = sorted[sorted.length - 1];
        let text = '';
        if (langCode === 'hi') {
          text = `तुलना में ${best?.name || 'पहला उत्पाद'} 100 में से ${best?.healthScore ?? 0} स्कोर के साथ बेहतर है, जबकि ${other?.name || 'दूसरा उत्पाद'} का स्कोर ${other?.healthScore ?? 0} है। रोज़ाना के उपयोग के लिए बेहतर पोषण संतुलन वाला विकल्प चुनें।`;
        } else if (langCode === 'mr') {
          text = `तुलनेमध्ये ${best?.name || 'पहिले उत्पादन'} 100 पैकी ${best?.healthScore ?? 0} स्कोअरसह अधिक चांगले आहे, तर ${other?.name || 'दुसरे उत्पादन'} ला ${other?.healthScore ?? 0} स्कोअर मिळाला आहे। दैनंदिन वापरासाठी अधिक चांगल्या पोषणाचा पर्याय निवडा.`;
        } else {
          text = `${best?.name || 'The top product'} scores ${best?.healthScore ?? 0} out of 100 compared to ${other?.name || 'the alternative'} at ${other?.healthScore ?? 0} out of 100, making it the cleaner overall choice for regular use.`;
        }
        return { summary: text, sentences: [text], source: 'fallback' as const };
      }
      const pScore = typeof score === 'number' ? score : product?.healthScore ?? 0;
      const pName = product?.name || 'This packaged product';
      let text = '';
      if (langCode === 'hi') {
        text = `${pName} का हेल्थ स्कोर 100 में से ${pScore} है। इसे नियमित खाने से पहले इसकी सामग्री सूची, चीनी और सोडियम की मात्रा अवश्य जांचें।`;
      } else if (langCode === 'mr') {
        text = `${pName} चा आरोग्य स्कोअर 100 पैकी ${pScore} आहे. हे नियमित खाण्यापूर्वी घटक यादी, साखर आणि सोडियमचे प्रमाण नक्की तपासा.`;
      } else {
        text = `${pName} holds a health score of ${pScore} out of 100. Review its ingredient list, added sugar, and sodium per serving before making it a daily staple.`;
      }
      return { summary: text, sentences: [text], source: 'fallback' as const };
    };

    const ai = getGeminiClient();
    if (!ai) {
      res.json(buildServerFallbackSummary());
      return;
    }

    const selectedLanguage = plainLanguageLabel(langCode);
    const promptText =
      summaryMode === 'compare'
        ? `Reply in ${selectedLanguage}. Use natural, simple ${selectedLanguage} in the proper script (Devanagari for Hindi and Marathi). Keep food and ingredient names understandable.\n` +
          `Write a warm, conversational spoken audio summary in ${targetLang} (4 to 5 complete sentences, no markdown bullets, no emojis, natural punctuation for speech synthesis).\n` +
          `Explain which packaged product is healthier, compare key concerns (additives, sugar, sodium), mention allergen differences, and give a clear everyday recommendation.\n` +
          `Products JSON: ${JSON.stringify(products)}`
        : `Reply in ${selectedLanguage}. Use natural, simple ${selectedLanguage} in the proper script (Devanagari for Hindi and Marathi). Keep food and ingredient names understandable.\n` +
          `Write a warm, conversational spoken audio summary in ${targetLang} (4 to 5 complete sentences, no markdown bullets, no emojis, natural punctuation for speech synthesis).\n` +
          `Cover: (1) product name and its ${typeof score === 'number' ? score : product?.healthScore ?? 0}/100 health score, (2) main ingredient or sugar/sodium concerns, (3) personalized allergen/diet warnings (${JSON.stringify(allergens || [])}), and (4) a practical takeaway recommendation.\n` +
          `Product JSON: ${JSON.stringify(product)}`;

    try {
      const result = await generateStrictJsonWithRetry(
        ai,
        async () => {
          const response = await generateWithModelFallback(ai, (model) => ({
            model,
            contents: promptText,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  summary: { type: Type.STRING },
                },
                required: ['summary'],
              },
            },
          }));
          return response.text;
        },
        (parsed) => {
          if (!isObject(parsed) || typeof parsed.summary !== 'string' || !parsed.summary.trim()) {
            return null;
          }
          const summary = parsed.summary.replace(/\s+/g, ' ').trim();
          const sentences = summary
            .split(/(?<=[.!?।])\s+/)
            .map((s) => s.trim())
            .filter(Boolean);
          return {
            summary,
            sentences: sentences.length > 0 ? sentences : [summary],
            source: 'gemini' as const,
          };
        }
      );

      if (spokenSummaryCache.size >= 200) {
        const oldestKey = spokenSummaryCache.keys().next().value;
        if (oldestKey) spokenSummaryCache.delete(oldestKey);
      }
      spokenSummaryCache.set(cacheKey, {
        data: result,
        expiresAt: now + 30 * 60 * 1000,
      });

      res.json(result);
    } catch {
      res.json(buildServerFallbackSummary());
    }
  });

  app.post('/api/gemini/tts', async (req: Request, res: Response) => {
    const { text, language } = req.body ?? {};
    if (typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ code: 'INVALID_INPUT', message: 'Text to synthesize is required.' });
      return;
    }

    const cleanText = text.trim().slice(0, 1200);
    const targetLang = languageName(typeof language === 'string' ? language : 'en');

    try {
      const { audioBase64, mimeType } = await synthesizeSpeech(
        `Speak clearly in a warm, natural female voice in ${targetLang}: ${cleanText}`,
        'Kore'
      );
      if (!audioBase64) {
        res.status(502).json({
          code: 'TTS_EMPTY',
          message: 'Gemini TTS did not return audio data.',
        });
        return;
      }

      res.json({
        audioBase64,
        mimeType,
        voiceName: 'Kore',
      });
    } catch (err) {
      const classified = classifyGeminiError(err);
      res.status(classified.status).json({ code: classified.code, message: classified.message });
    }
  });

  app.post('/api/gemini/ask-chat', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'API_KEY_MISSING',
        message: 'Gemini API key is not configured on the server. Set GEMINI_API_KEY in Secrets.',
      });
      return;
    }

    const { message, history, profile, attachedProduct, language, answerLanguage } = req.body ?? {};
    if (typeof message !== 'string' || !message.trim()) {
      res.status(400).json({ code: 'INVALID_INPUT', message: 'Message is required.' });
      return;
    }

    const langRule = buildAnswerLanguageInstruction(answerLanguage, message, language);
    const safeHistory = Array.isArray(history)
      ? history
          .slice(-10)
          .filter(
            (m): m is { role: string; text: string } =>
              Boolean(m && typeof m.text === 'string' && m.text.trim())
          )
      : [];

    const contextPayload = {
      userProfile: profile || null,
      attachedProduct: attachedProduct || null,
    };

    const systemInstruction =
      `You are LabelSense AI, a helpful, evidence-aware Indian packaged-food, nutrition, and FSSAI ingredient assistant.\n` +
      `${langRule}\n` +
      `FORMATTING RULE: Use clear, friendly everyday language with clean Markdown formatting—short headings (##/###), bold highlights, bullet lists, and Markdown pipe tables (| Column | Column |) whenever comparing snacks, nutrients, or swaps.\n` +
      `UNVERIFIED CHECK RULE: If the user asks which ingredients require further checking, inspect attachedProduct.unverifiedIngredients (or ingredients with safetyLevel="unverified") in JSON, list each ingredient and its reason neutrally, or confirm if every ingredient was matched and verified.\n` +
      `SCOPE RULE: Stay strictly within food, packaged products, nutrition, Indian snacks, FSSAI INS codes, allergens, diets, and wellness. If asked about unrelated topics (coding, politics, finance, homework, etc.), politely decline and invite a food/nutrition question instead.\n` +
      `SAFETY RULE: State briefly that guidance is informational and not medical advice, and recommend consulting a doctor or registered dietitian when questions involve medical conditions, diabetes, allergies, pregnancy, or children.\n` +
      `Optional App Context (JSON):\n${JSON.stringify(contextPayload)}`;

    const contents = [
      ...safeHistory.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.text }],
      })),
      {
        role: 'user',
        parts: [{ text: message.trim() }],
      },
    ];

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(': connected\n\n');

    let closed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        closed = true;
      }
    });

    const streamModel = async (model: string) => {
      const stream = await ai.models.generateContentStream({
        model,
        contents,
        config: {
          systemInstruction,
        },
      });

      for await (const chunk of stream) {
        if (closed) break;
        const delta = chunk.text;
        if (delta) {
          res.write(`data: ${JSON.stringify({ delta })}\n\n`);
        }
      }
    };

    try {
      const candidates = getOrderedModels();
      let streamErr: unknown;
      let streamedOk = false;

      for (const model of candidates) {
        if (closed) break;
        try {
          await streamModel(model);
          streamedOk = true;
          break;
        } catch (err) {
          streamErr = err;
          if (!closed && shouldFallbackModel(err)) {
            noteModelFailure(model, err);
            continue;
          }
          throw err;
        }
      }

      if (!streamedOk && !closed && streamErr) {
        throw streamErr;
      }

      if (!closed) {
        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
        res.end();
      }
    } catch (err) {
      const classified = classifyGeminiError(err);
      if (!closed) {
        res.write(
          `data: ${JSON.stringify({ error: classified.message, code: classified.code })}\n\n`
        );
        res.end();
      }
    }
  });

  const translationCache = new Map<string, { translatedText: string; expiresAt: number }>();

  app.post('/api/gemini/translate', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'API_KEY_MISSING',
        message: 'Gemini API key is not configured on the server.',
      });
      return;
    }

    const { text, targetLanguage } = req.body ?? {};
    if (typeof text !== 'string' || !text.trim()) {
      res.status(400).json({ code: 'INVALID_INPUT', message: 'Text to translate is required.' });
      return;
    }

    const targetCode = targetLanguage === 'hi' || targetLanguage === 'mr' ? targetLanguage : 'en';
    const selectedLanguage = plainLanguageLabel(targetCode);
    const trimmedText = text.trim().slice(0, 6000);
    const cacheKey = `${targetCode}::${trimmedText}`;

    const now = Date.now();
    const cached = translationCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      res.json({ translatedText: cached.translatedText, targetLanguage: targetCode, cached: true });
      return;
    }

    try {
      const result = await generateStrictJsonWithRetry(
        ai,
        async () => {
          const response = await generateWithModelFallback(ai, (model) => ({
            model,
            contents:
              `Translate the packaged-food & nutrition answer below into ${selectedLanguage}.\n` +
              `Reply in ${selectedLanguage}. Use natural, simple ${selectedLanguage} in the proper script (Devanagari for Hindi and Marathi). Keep food and ingredient names understandable.\n` +
              `CRITICAL FORMATTING RULES:\n` +
              `- Preserve ALL Markdown formatting structure exactly: headings (##/###), bold (**...**), bullet lists (- ), numbered lists (1. ), and Markdown pipe tables (| col | col |).\n` +
              `- Keep numbers, quantities (g, mg, kcal), and FSSAI INS numbers accurate.\n\n` +
              `TEXT TO TRANSLATE:\n${trimmedText}`,
            config: {
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  translatedText: { type: Type.STRING },
                },
                required: ['translatedText'],
              },
            },
          }));
          return response.text;
        },
        (parsed) => {
          if (
            !isObject(parsed) ||
            typeof parsed.translatedText !== 'string' ||
            !parsed.translatedText.trim()
          ) {
            return null;
          }
          return { translatedText: parsed.translatedText.trim() };
        }
      );

      if (translationCache.size >= 300) {
        const oldest = translationCache.keys().next().value;
        if (oldest) translationCache.delete(oldest);
      }
      translationCache.set(cacheKey, {
        translatedText: result.translatedText,
        expiresAt: now + 6 * 60 * 60 * 1000,
      });

      res.json({ translatedText: result.translatedText, targetLanguage: targetCode, cached: false });
    } catch (err) {
      logServerError('/api/gemini/translate', err);
      const classified = classifyGeminiError(err);
      res.status(classified.status).json({ code: classified.code, message: classified.message });
    }
  });

  app.get('/api/barcode/:code', async (req: Request, res: Response) => {
    const code = String(req.params.code || '').replace(/[^0-9A-Za-z]/g, '');
    if (!code) {
      res.status(400).json({ found: false, barcode: '', source: 'none' });
      return;
    }

    const sample = CURATED_SAMPLE_BARCODES[code];
    if (sample) {
      res.json({
        found: true,
        barcode: code,
        source: 'curated-sample',
        imageUrl: sample.imageUrl,
        imageSource: sample.imageSource,
        quantity: sample.quantity,
        fssaiLicense: sample.fssaiLicense,
        extracted: sample.extracted,
      });
      return;
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      const offRes = await fetch(
        `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json`,
        { signal: controller.signal }
      );
      clearTimeout(timeoutId);

      if (!offRes.ok) {
        res.json({ found: false, barcode: code, source: 'none' });
        return;
      }

      const data = (await offRes.json()) as {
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
      };

      const p = data.product;
      const ingredientsText = (p?.ingredients_text_en || p?.ingredients_text || '').trim();
      const imageUrl = (p?.image_front_url || p?.image_url || p?.image_front_small_url || '').trim();
      if (data.status !== 1 || !p || (!ingredientsText && !imageUrl && !p.product_name)) {
        res.json({ found: false, barcode: code, source: 'none' });
        return;
      }

      const countriesTags = Array.isArray(p.countries_tags)
        ? p.countries_tags.filter((t): t is string => typeof t === 'string')
        : [];
      const brandStr = (p.brands || '').trim() || 'Unknown Brand';
      const productNameStr = (p.product_name_en || p.product_name || '').trim() || `Product ${code}`;
      const isIndianBrand =
        /\b(amul|parle|britannia|maggi|nestle india|itc|aashirvaad|sunfeast|yippee|bingo|haldiram|bikaji|mtr|dabur|patanjali|tata|mother dairy|balaji|saffola|marico|fortune|everest|mdh|kissan|knorr|bournvita|horlicks|paper boat|epigamia|yoga bar|slurrp farm|kurkure|thums up|limca|maaza|frooti|slice|real|too yumm)\b/i.test(
          `${brandStr} ${productNameStr}`
        );
      const isIndianProduct =
        code.startsWith('890') ||
        countriesTags.some((t) => /india|\bin\b/i.test(t)) ||
        isIndianBrand;

      const n = p.nutriments || {};
      const missingFields: string[] = [];
      const readOffNum = (key: string, raw: number | string | undefined, scale = 1, decimals = 1) => {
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
      const quantity = (p.quantity || '').trim() || undefined;
      res.json({
        found: true,
        barcode: code,
        source: 'openfoodfacts',
        imageUrl,
        imageSource: imageUrl ? 'openfoodfacts' : 'placeholder',
        quantity,
        isIndianProduct,
        countriesTags,
        extracted: {
          productName: productNameStr,
          brand: brandStr,
          category: (p.categories || 'Packaged Food').split(',')[0].replace(/^en:/, '').trim() || 'Packaged Food',
          servingSize: p.serving_size || quantity || '100 g',
          quantity,
          isIndianProduct,
          countriesTags,
          offIngredientsText: ingredientsText || undefined,
          claims: Array.isArray(p.labels_tags)
            ? p.labels_tags.slice(0, 4).map((t) => t.replace(/^en:/, '').replace(/-/g, ' '))
            : [],
          ingredientsText:
            ingredientsText ||
            `Ingredients list not provided on Open Food Facts for ${productNameStr}; edit before analyzing.`,
          qualityIssue: 'ok',
          nutrition: {
            energyKcal: readOffNum('energy', n['energy-kcal_100g'] ?? n['energy-kcal'], 1, 0),
            proteinG: readOffNum('protein', n['proteins_100g'], 1, 1),
            carbsG: readOffNum('carbs', n['carbohydrates_100g'], 1, 1),
            sugarG: readOffNum('sugar', n['sugars_100g'], 1, 1),
            fatG: readOffNum('fat', n['fat_100g'], 1, 1),
            saturatedFatG: readOffNum('saturatedFat', n['saturated-fat_100g'], 1, 1),
            fiberG: readOffNum('fiber', n['fiber_100g'], 1, 1),
            sodiumMg: readOffNum('sodium', n['sodium_100g'], 1000, 0),
            nutritionBasis: 'per_100g',
            missingFields,
          },
        },
      });
    } catch {
      res.json({ found: false, barcode: code, source: 'none' });
    }
  });

  app.get('/api/off/search', async (req: Request, res: Response) => {
    const query = String(req.query.q || '').trim();
    if (!query) {
      res.status(400).json({ found: false, candidates: [] });
      return;
    }

    const tokens = query
      .toLowerCase()
      .split(/\s+/)
      .map((t) => t.trim())
      .filter((t) => t.length >= 2);

    const indianBrandRegex =
      /\b(amul|parle|britannia|maggi|nestle india|itc|aashirvaad|sunfeast|yippee|bingo|haldiram|bikaji|mtr|dabur|patanjali|tata|mother dairy|balaji|saffola|marico|fortune|everest|mdh|kissan|knorr|bournvita|horlicks|paper boat|epigamia|yoga bar|slurrp farm|kurkure|thums up|limca|maaza|frooti|slice|real|too yumm)\b/i;

    const scoreCandidate = (
      name: string,
      brand: string,
      barcode: string,
      countriesTags: string[],
      hasIngredients: boolean,
      hasImage: boolean
    ) => {
      const hay = `${brand} ${name}`.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 10;
      }
      if (hasIngredients) score += 15;
      if (hasImage) score += 5;
      const isIndian =
        barcode.startsWith('890') ||
        countriesTags.some((t) => /india|\bin\b/i.test(t)) ||
        indianBrandRegex.test(`${brand} ${name}`);
      if (isIndian) score += 25;
      return { score, isIndian };
    };

    const localMatches = Object.entries(CURATED_SAMPLE_BARCODES)
      .map(([barcode, entry]) => {
        const { score, isIndian } = scoreCandidate(
          entry.extracted.productName,
          entry.extracted.brand,
          barcode,
          ['en:india'],
          true,
          true
        );
        return {
          barcode,
          productName: entry.extracted.productName,
          brand: entry.extracted.brand,
          category: entry.extracted.category,
          servingSize: entry.extracted.servingSize,
          quantity: entry.quantity,
          fssaiLicense: entry.fssaiLicense,
          imageUrl: entry.imageUrl,
          claims: entry.extracted.claims,
          ingredientsText: entry.extracted.ingredientsText,
          nutrition: {
            ...entry.extracted.nutrition,
            nutritionBasis: 'per_serving' as const,
          },
          isIndianProduct: isIndian,
          countriesTags: ['en:india'],
          score: score + 10,
        };
      })
      .filter((c) => c.score >= 50);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 6500);
      const url =
        `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}` +
        `&search_simple=1&action=process&json=1&page_size=16&lc=en` +
        `&fields=code,product_name,product_name_en,brands,quantity,categories,serving_size,ingredients_text,ingredients_text_en,image_front_url,image_url,image_front_small_url,nutriments,labels_tags,countries_tags`;

      const offRes = await fetch(url, { signal: controller.signal });
      clearTimeout(timeoutId);

      if (!offRes.ok) {
        res.json({ found: localMatches.length > 0, candidates: localMatches });
        return;
      }

      const payload = (await offRes.json()) as {
        products?: Array<{
          code?: string;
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
        }>;
      };

      const remoteCandidates = (payload.products || [])
        .map((p) => {
          const productName = (p.product_name_en || p.product_name || '').trim();
          const brand = (p.brands || '').trim() || 'Unknown Brand';
          const ingredientsText = (p.ingredients_text_en || p.ingredients_text || '').trim();
          const imageUrl = (p.image_front_url || p.image_url || p.image_front_small_url || '').trim();
          if (!productName) return null;
          const barcode = (p.code || '').trim();
          const countriesTags = Array.isArray(p.countries_tags)
            ? p.countries_tags.filter((t): t is string => typeof t === 'string')
            : [];
          const n = p.nutriments || {};
          const missingFields: string[] = [];
          const readNum = (key: string, raw: number | string | undefined, scale = 1, decimals = 1) => {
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
          const quantity = (p.quantity || '').trim() || undefined;
          const { score, isIndian } = scoreCandidate(
            productName,
            brand,
            barcode,
            countriesTags,
            Boolean(ingredientsText),
            Boolean(imageUrl)
          );
          return {
            barcode: barcode || undefined,
            productName,
            brand,
            category:
              (p.categories || 'Packaged Food').split(',')[0].replace(/^en:/, '').trim() ||
              'Packaged Food',
            servingSize: (p.serving_size || quantity || '100 g').trim(),
            quantity,
            imageUrl: imageUrl || undefined,
            isIndianProduct: isIndian,
            countriesTags,
            claims: Array.isArray(p.labels_tags)
              ? p.labels_tags.slice(0, 4).map((t) => t.replace(/^en:/, '').replace(/-/g, ' '))
              : [],
            ingredientsText,
            nutrition: {
              energyKcal: readNum('energy', n['energy-kcal_100g'] ?? n['energy-kcal'], 1, 0),
              proteinG: readNum('protein', n['proteins_100g'], 1, 1),
              carbsG: readNum('carbs', n['carbohydrates_100g'], 1, 1),
              sugarG: readNum('sugar', n['sugars_100g'], 1, 1),
              fatG: readNum('fat', n['fat_100g'], 1, 1),
              saturatedFatG: readNum('saturatedFat', n['saturated-fat_100g'], 1, 1),
              fiberG: readNum('fiber', n['fiber_100g'], 1, 1),
              sodiumMg: readNum('sodium', n['sodium_100g'], 1000, 0),
              nutritionBasis: 'per_100g' as const,
              missingFields,
            },
            score,
          };
        })
        .filter((item): item is NonNullable<typeof item> => Boolean(item && item.ingredientsText));

      const merged = [...localMatches, ...remoteCandidates]
        .sort((a, b) => {
          if (a.isIndianProduct !== b.isIndianProduct) return a.isIndianProduct ? -1 : 1;
          return b.score - a.score;
        })
        .slice(0, 6);

      res.json({
        found: merged.length > 0,
        candidates: merged,
      });
    } catch (err) {
      logServerError('/api/off/search', err);
      res.json({ found: localMatches.length > 0, candidates: localMatches });
    }
  });

  return app;
}

let cachedApp: MiniApp | null = null;
export function handleApiRequest(request: globalThis.Request): Promise<globalThis.Response> {
  if (!cachedApp) cachedApp = buildApp();
  return cachedApp.handle(request);
}
