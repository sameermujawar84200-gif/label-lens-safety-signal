import fssaiData from '../data/fssai.json';
import {
  FssaiAdditive,
  ProductAnalysis,
  ProductIngredient,
  SafetyLevel,
} from '../types/ingredient';
import { cleanOcrIngredientText } from './scanSession';

const FSSAI_DATABASE = fssaiData as FssaiAdditive[];

export interface FssaiFuzzyMatchResult {
  additive: FssaiAdditive;
  confidence: number;
  method: 'exact-code' | 'exact-name' | 'fuzzy';
  matchedOn: string;
}

export const FUZZY_MATCH_THRESHOLD = 0.72;

export function normalizeInsCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/\b(?:1NS|IN5|IN\$|INS)\s*[-:]?\s*(\d{3,4}[A-Z]?(?:\([IVX]+\))?)\b/g, 'INS $1')
    .replace(/\bE\s*[-:]?\s*(\d{3,4}[A-Z]?(?:\([IVX]+\))?)\b/g, 'INS $1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractInsCodesFromText(text: string): string[] {
  const matches = new Set<string>();
  const regex = /\b(?:INS|1NS|IN5|E)\s*[-:]?\s*(\d{3,4}[a-z]?(?:\([ivx]+\))?)/gi;
  let m: RegExpExecArray | null;
  while ((m = regex.exec(text)) !== null) {
    matches.add(`INS ${m[1].toUpperCase()}`);
  }
  return Array.from(matches);
}

/**
 * Computes standard Levenshtein edit distance between two strings.
 */
export function levenshteinDistance(a: string, b: string): number {
  const s = a.toLowerCase();
  const t = b.toLowerCase();
  const m = s.length;
  const n = t.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = s[i - 1] === t[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

/**
 * Normalized similarity in [0, 1] using Levenshtein distance.
 */
export function computeStringSimilarity(a: string, b: string): number {
  const cleanA = a.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const cleanB = b.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleanA || !cleanB) return 0;
  if (cleanA === cleanB) return 1;
  const maxLen = Math.max(cleanA.length, cleanB.length);
  const dist = levenshteinDistance(cleanA, cleanB);
  return Math.max(0, 1 - dist / maxLen);
}

function normalizeCandidatePhrase(raw: string): string {
  return cleanOcrIngredientText(raw)
    .toLowerCase()
    .replace(/\b\d+(?:\.\d+)?\s*%/g, ' ')
    .replace(/\b(?:permitted|added|class\s*ii|synthetic|natural|food|colour|color|preservative|emulsifier|stabilizer|acidity\s+regulator|thickener|antioxidant|sweetener|flavour\s+enhancer)\b/gi, ' ')
    .replace(/[()[\]{}]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripParenthetical(name: string): string {
  return name.replace(/\s*\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
}

export function extractShortSourceTag(source?: string): string {
  if (!source) return 'FSSAI';
  const upper = source.toUpperCase();
  if (upper.startsWith('EFSA')) return 'EFSA';
  if (upper.startsWith('WHO')) return 'WHO';
  if (upper.startsWith('FSSAI')) return 'FSSAI';
  return source.split(/[—\-–(]/)[0].trim() || 'FSSAI';
}

/**
 * Matches a single ingredient or additive phrase against fssai.json using
 * INS/E code matching + exact alias matching + Levenshtein fuzzy string matching.
 */
export function matchIngredientFuzzy(rawItem: string): FssaiFuzzyMatchResult | null {
  const trimmed = rawItem.trim();
  if (!trimmed) return null;

  const detectedCodes = extractInsCodesFromText(trimmed);
  const rawLower = trimmed.toLowerCase();
  const cleanPhrase = normalizeCandidatePhrase(trimmed);

  // Extract sub-segments inside brackets or separators too
  const bracketParts = Array.from(trimmed.matchAll(/\(([^)]+)\)/g)).map((m) =>
    normalizeCandidatePhrase(m[1])
  );
  const candidateStrings = Array.from(
    new Set([cleanPhrase, rawLower.replace(/[()[\]{}]/g, ' ').replace(/\s+/g, ' ').trim(), ...bracketParts].filter((s) => s.length >= 3))
  );

  // 1. Exact INS / E-code check
  if (detectedCodes.length > 0) {
    for (const entry of FSSAI_DATABASE) {
      const entryIns = (entry.insCode || entry.insNumber).toUpperCase();
      const baseDigits = entryIns.replace(/^INS\s+/, '').replace(/\([^)]+\)/g, '');
      const exactHit = detectedCodes.find(
        (c) => c === entryIns || c === `INS ${baseDigits}` || c.replace(/\([^)]+\)/g, '') === `INS ${baseDigits}`
      );
      if (exactHit) {
        const isExactVariant = detectedCodes.includes(entryIns);
        return {
          additive: entry,
          confidence: isExactVariant ? 100 : 94,
          method: 'exact-code',
          matchedOn: exactHit,
        };
      }
    }
  }

  // 2. Exact name or alternativeName check
  for (const entry of FSSAI_DATABASE) {
    const aliases = [
      entry.name,
      stripParenthetical(entry.name),
      ...(entry.alternativeNames || []),
    ].filter((a) => a.length >= 3);

    for (const alias of aliases) {
      const aliasClean = alias.toLowerCase().trim();
      if (candidateStrings.includes(aliasClean)) {
        return {
          additive: entry,
          confidence: 98,
          method: 'exact-name',
          matchedOn: alias,
        };
      }
      if (aliasClean.length >= 5 && rawLower.includes(aliasClean) && !/^(e|ins)\s*\d/i.test(aliasClean)) {
        return {
          additive: entry,
          confidence: 95,
          method: 'exact-name',
          matchedOn: alias,
        };
      }
    }
  }

  // 3. Fuzzy Levenshtein matching on name & non-code alternativeNames (never fuzzy-guess INS numbers!)
  let bestMatch: FssaiFuzzyMatchResult | null = null;

  for (const entry of FSSAI_DATABASE) {
    const searchableNames = [
      entry.name,
      stripParenthetical(entry.name),
      ...(entry.alternativeNames || []).filter((a) => !/^(?:E|INS)\s*-?\d/i.test(a.trim())),
    ].filter((n) => n.trim().length >= 4);

    for (const target of searchableNames) {
      const targetClean = target.toLowerCase().trim();
      for (const candidate of candidateStrings) {
        if (candidate.length < 4 || Math.abs(candidate.length - targetClean.length) > 10) continue;

        const wholeSim = computeStringSimilarity(candidate, targetClean);
        if (wholeSim >= FUZZY_MATCH_THRESHOLD) {
          const conf = Math.min(96, Math.round(wholeSim * 100));
          if (!bestMatch || conf > bestMatch.confidence) {
            bestMatch = {
              additive: entry,
              confidence: conf,
              method: 'fuzzy',
              matchedOn: target,
            };
          }
        }

        // Check word-level sub-windows if candidate has multiple words
        const candWords = candidate.split(' ').filter(Boolean);
        const targetWordCount = targetClean.split(' ').length;
        if (candWords.length > targetWordCount && targetWordCount >= 1) {
          for (let i = 0; i <= candWords.length - targetWordCount; i++) {
            const windowStr = candWords.slice(i, i + targetWordCount).join(' ');
            if (windowStr.length < 4) continue;
            const winSim = computeStringSimilarity(windowStr, targetClean);
            if (winSim >= Math.max(FUZZY_MATCH_THRESHOLD, 0.78)) {
              const conf = Math.min(94, Math.round(winSim * 100));
              if (!bestMatch || conf > bestMatch.confidence) {
                bestMatch = {
                  additive: entry,
                  confidence: conf,
                  method: 'fuzzy',
                  matchedOn: target,
                };
              }
            }
          }
        }
      }
    }
  }

  return bestMatch;
}

const COMMON_CULINARY_TERMS = [
  'water',
  'sugar',
  'cane sugar',
  'invert sugar',
  'liquid glucose',
  'glucose syrup',
  'corn syrup',
  'jaggery',
  'gur',
  'honey',
  'salt',
  'iodised salt',
  'iodized salt',
  'rock salt',
  'black salt',
  'wheat flour',
  'refined wheat flour',
  'whole wheat flour',
  'maida',
  'atta',
  'rice',
  'rice flour',
  'corn flour',
  'cornstarch',
  'starch',
  'modified starch',
  'maltodextrin',
  'dextrose',
  'fructose',
  'sucrose',
  'lactose',
  'oats',
  'rolled oats',
  'barley',
  'malt',
  'malt extract',
  'semolina',
  'suji',
  'sooji',
  'besan',
  'gram flour',
  'chickpea',
  'lentil',
  'moong',
  'urad',
  'chana',
  'ragi',
  'jowar',
  'bajra',
  'millet',
  'quinoa',
  'chia',
  'flax',
  'palm oil',
  'palmolein',
  'sunflower oil',
  'soybean oil',
  'soya oil',
  'groundnut oil',
  'peanut oil',
  'coconut oil',
  'olive oil',
  'mustard oil',
  'rapeseed oil',
  'canola oil',
  'vegetable oil',
  'edible vegetable oil',
  'hydrogenated vegetable fat',
  'milk',
  'milk solids',
  'skimmed milk',
  'milk fat',
  'butter',
  'ghee',
  'cream',
  'cheese',
  'paneer',
  'curd',
  'yogurt',
  'whey',
  'casein',
  'caseinate',
  'buttermilk',
  'cocoa',
  'cocoa solids',
  'cocoa butter',
  'chocolate',
  'coffee',
  'chicory',
  'tea',
  'almond',
  'almonds',
  'cashew',
  'cashews',
  'peanut',
  'peanuts',
  'walnut',
  'pistachio',
  'hazelnut',
  'raisin',
  'raisins',
  'dates',
  'sesame',
  'onion',
  'garlic',
  'ginger',
  'tomato',
  'potato',
  'carrot',
  'chilli',
  'chili',
  'pepper',
  'black pepper',
  'turmeric',
  'cumin',
  'coriander',
  'cardamom',
  'cinnamon',
  'clove',
  'nutmeg',
  'fennel',
  'fenugreek',
  'asafoetida',
  'hing',
  'spices',
  'condiments',
  'herbs',
  'seasoning',
  'yeast',
  'vinegar',
  'tamarind',
  'mango',
  'apple',
  'orange',
  'lemon',
  'lime',
  'pineapple',
  'strawberry',
  'banana',
  'soy',
  'soya',
  'soy protein',
  'whey protein',
  'milk protein',
  'natural flavour',
  'nature identical flavour',
  'flavouring substances',
  'dietary fibre',
  'vitamin',
  'vitamins',
  'minerals',
  'iron',
  'calcium',
  'zinc',
];

export function isRecognizedCommonFood(rawName: string): { matched: boolean; confidence: number } {
  const normalized = rawName
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized || normalized.length < 3) {
    return { matched: false, confidence: 0 };
  }

  for (const term of COMMON_CULINARY_TERMS) {
    if (normalized === term || normalized.includes(term)) {
      return { matched: true, confidence: 95 };
    }
  }

  // Fuzzy match for minor typos on common whole-food terms
  let best = 0;
  for (const term of COMMON_CULINARY_TERMS) {
    if (Math.abs(normalized.length - term.length) > 5) continue;
    const sim = computeStringSimilarity(normalized, term);
    if (sim > best) best = sim;
  }

  if (best >= 0.82) {
    return { matched: true, confidence: Math.round(best * 100) };
  }

  return { matched: false, confidence: Math.round(best * 100) };
}

export function getAllFssaiFuzzyMatches(ingredientsText: string): Array<FssaiFuzzyMatchResult> {
  const cleaned = cleanOcrIngredientText(ingredientsText);
  if (!cleaned) return [];

  // Split by comma, semicolon, brackets, and 'contains' phrases
  const tokens = cleaned
    .replace(/\bcontains\b\s*[:\-]?/gi, ', ')
    .split(/[,;()[\]{}/]+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 3);

  const byIns = new Map<string, FssaiFuzzyMatchResult>();
  for (const token of tokens) {
    const match = matchIngredientFuzzy(token);
    if (match) {
      const existing = byIns.get(match.additive.insNumber);
      if (!existing || match.confidence > existing.confidence) {
        byIns.set(match.additive.insNumber, match);
      }
    }
  }

  // Also run whole-string check for multi-word aliases that may cross token boundaries
  for (const entry of FSSAI_DATABASE) {
    if (byIns.has(entry.insNumber)) continue;
    const codes = extractInsCodesFromText(cleaned);
    const entryIns = entry.insNumber.toUpperCase();
    const baseDigits = entryIns.replace(/^INS\s+/, '').replace(/\([^)]+\)/g, '');
    if (
      codes.some(
        (c) => c === entryIns || c === `INS ${baseDigits}` || c.replace(/\([^)]+\)/g, '') === `INS ${baseDigits}`
      )
    ) {
      byIns.set(entry.insNumber, {
        additive: entry,
        confidence: 100,
        method: 'exact-code',
        matchedOn: entry.insNumber,
      });
    }
  }

  return Array.from(byIns.values());
}

export function findFssaiMatchesInText(ingredientsText: string): FssaiAdditive[] {
  return getAllFssaiFuzzyMatches(ingredientsText).map((m) => m.additive);
}

function detectUnverifiedIngredientReason(ing: ProductIngredient): string | null {
  const combined = `${ing.name} ${ing.originalName || ''} ${ing.insNumber || ''}`.trim();
  const codes = extractInsCodesFromText(combined);

  // Unknown explicit INS / E number (present on label, absent from 202-item FSSAI DB)
  if (codes.length > 0) {
    return `Additive code ${codes.join(', ')} was not found in the FSSAI database; verify the exact declaration on the physical pack.`;
  }

  // Explicitly unreadable / garbled / generic additive phrase
  if (/\b(?:unknown|unlisted|illegible|unreadable|unclear|garbled|blurred|proprietary|\?\?\?)\b/i.test(combined)) {
    return 'Label print was unclear or ambiguous during OCR; inspect the physical ingredient panel directly.';
  }

  if (/^permitted\s+(?:class|colour|color|preservative|flavour|flavor|additive)/i.test(combined.trim())) {
    return 'Generic additive declaration without a specific INS/E code or chemical name.';
  }

  if (ing.name.replace(/[^a-zA-Z0-9]/g, '').length < 3) {
    return 'Truncated OCR fragment; verify spelling on the package.';
  }

  if (ing.safetyLevel === 'unverified') {
    return (
      ing.unverifiedReason ||
      'No confident match found in the FSSAI additive index or standard food vocabulary; check the physical pack.'
    );
  }

  return null;
}

export function mergeWithFssaiData(
  aiIngredients: ProductAnalysis['ingredients'],
  localMatches: FssaiAdditive[]
): ProductAnalysis['ingredients'] {
  return aiIngredients.map((ing) => {
    const query = `${ing.name} ${ing.originalName || ''} ${ing.insNumber || ''}`.trim();
    const fuzzyResult = matchIngredientFuzzy(query);
    const localCodeMatch = !fuzzyResult
      ? localMatches.find((f) => {
          const fIns = f.insNumber.toUpperCase();
          const ingCodes = extractInsCodesFromText(query);
          if (ingCodes.some((c) => c === fIns || fIns.startsWith(c))) return true;
          return ing.name.toLowerCase().includes(stripParenthetical(f.name).toLowerCase());
        })
      : undefined;

    const matchedFssai = fuzzyResult?.additive || localCodeMatch;

    if (matchedFssai) {
      const confidence = fuzzyResult?.confidence ?? 92;
      const method = fuzzyResult?.method ?? 'exact-name';
      const sourceShort = extractShortSourceTag(matchedFssai.source);
      const sourceNote = `[${sourceShort} ${matchedFssai.insCode || matchedFssai.insNumber}: ${matchedFssai.note}]`;
      const hasNoteAlready = ing.explanation.includes(matchedFssai.insNumber);

      return {
        ...ing,
        insNumber: ing.insNumber || matchedFssai.insNumber,
        safetyLevel: matchedFssai.safetyLevel as SafetyLevel,
        fssaiMatched: true,
        fssaiCategory: matchedFssai.category,
        matchedAdditiveName: matchedFssai.name,
        matchConfidence: confidence,
        matchMethod: method,
        sourceTag: sourceShort,
        sourceReference: matchedFssai.source,
        purpose: matchedFssai.purpose,
        warnings: matchedFssai.warnings,
        lastReviewed: matchedFssai.lastReviewed,
        unverifiedReason: undefined,
        explanation: hasNoteAlready ? ing.explanation : `${ing.explanation} ${sourceNote}`.trim(),
      };
    }

    // Not matched in FSSAI DB -> check explicit unverified flags/unknown codes vs common whole foods
    const commonFood = isRecognizedCommonFood(ing.name) || isRecognizedCommonFood(ing.englishName || '');
    const explicitReason = detectUnverifiedIngredientReason(ing);
    const hasUnknownInsCode = extractInsCodesFromText(query).length > 0;

    if (
      hasUnknownInsCode ||
      explicitReason !== null ||
      (!commonFood.matched && commonFood.confidence < 72 && ing.sourceTag !== 'FSSAI Common Food')
    ) {
      const reason =
        explicitReason ||
        `No confident FSSAI or common food match (confidence ${Math.max(commonFood.confidence, 35)}%); check the physical package label.`;

      return {
        ...ing,
        safetyLevel: 'unverified' as SafetyLevel,
        fssaiMatched: false,
        matchConfidence: Math.max(25, commonFood.confidence),
        matchMethod: 'unverified',
        unverifiedReason: reason,
        sourceTag: 'Unverified — Needs checking',
        sourceReference: 'No exact or fuzzy match in FSSAI/WHO/EFSA database',
      };
    }

    // Verified common whole-food / culinary ingredient (never mark unverified or auto-harmful)
    const safeLevel: SafetyLevel = ing.safetyLevel === 'harmful' && !ing.whoShouldAvoid?.length ? 'caution' : ing.safetyLevel;
    return {
      ...ing,
      safetyLevel: safeLevel,
      fssaiMatched: false,
      matchConfidence: commonFood.matched ? commonFood.confidence : 84,
      matchMethod: commonFood.matched ? 'whole-food' : 'ai-verified',
      sourceTag: ing.sourceTag || 'FSSAI Food Labelling Reference',
      sourceReference: 'FSSAI Labelling & Display Regulations — Standard Culinary Ingredient',
    };
  });
}
