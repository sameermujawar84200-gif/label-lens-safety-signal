import {
  ProductAnalysis,
  SpokenSummaryData,
  SupportedLanguage,
} from '../types/ingredient';
import { getSpeechRecognitionLocale } from './voiceLogic';

const SPOKEN_SUMMARY_CACHE_KEY = 'labelsense_spoken_summary_cache_v1';

export const FEMALE_VOICE_HINTS = [
  'swara',
  'heera',
  'neerja',
  'aarohi',
  'zira',
  'kavya',
  'kalpana',
  'lekha',
  'aditi',
  'raveena',
  'google हिन्दी',
  'google hindi',
  'google marathi',
  'google मराठी',
  'aria',
  'jenny',
  'samantha',
  'victoria',
  'karen',
  'moira',
  'tessa',
  'veena',
  'female',
  'woman',
];

const MALE_VOICE_EXCLUSIONS = [
  'madhur',
  'hemant',
  'prabhat',
  'rishi',
  'david',
  'mark',
  'george',
  'daniel',
  'alex',
  'male',
];

export interface VoiceSelectionResult {
  voice: SpeechSynthesisVoice | null;
  requiresCloudFallback: boolean;
  showWindowsTip: boolean;
}

export function selectFemaleSpeechVoice(
  voices: SpeechSynthesisVoice[],
  lang: SupportedLanguage
): VoiceSelectionResult {
  if (!voices || voices.length === 0) {
    return {
      voice: null,
      requiresCloudFallback: lang === 'mr',
      showWindowsTip: lang === 'mr' || lang === 'hi',
    };
  }

  const targetLocale = getSpeechRecognitionLocale(lang).toLowerCase();
  const langPrefix = lang.toLowerCase();

  const matchingLangVoices = voices.filter((v) => {
    const vLang = (v.lang || '').toLowerCase();
    return vLang === targetLocale || vLang.startsWith(`${langPrefix}-`) || vLang === langPrefix;
  });

  if (matchingLangVoices.length === 0) {
    return {
      voice: null,
      requiresCloudFallback: true,
      showWindowsTip: lang === 'mr' || lang === 'hi',
    };
  }

  const scoreVoice = (v: SpeechSynthesisVoice): number => {
    const name = `${v.name} ${v.voiceURI}`.toLowerCase();
    if (MALE_VOICE_EXCLUSIONS.some((m) => name.includes(m))) return -100;

    let score = 0;
    if ((v.lang || '').toLowerCase() === targetLocale) score += 20;
    if (FEMALE_VOICE_HINTS.some((hint) => name.includes(hint))) score += 50;
    if (name.includes('natural') || name.includes('google') || name.includes('microsoft')) score += 10;
    return score;
  };

  const ranked = [...matchingLangVoices]
    .map((v) => ({ v, score: scoreVoice(v) }))
    .sort((a, b) => b.score - a.score);

  const best = ranked[0];
  if (!best || best.score < 0) {
    return {
      voice: null,
      requiresCloudFallback: true,
      showWindowsTip: lang === 'mr' || lang === 'hi',
    };
  }

  // For Marathi, many OS browsers only expose generic robotic voices unless the Marathi voice pack is installed
  const bestName = best.v.name.toLowerCase();
  const hasExplicitFemaleHint = FEMALE_VOICE_HINTS.some((h) => bestName.includes(h));
  if (lang === 'mr' && !hasExplicitFemaleHint) {
    return {
      voice: best.v,
      requiresCloudFallback: true,
      showWindowsTip: true,
    };
  }

  return {
    voice: best.v,
    requiresCloudFallback: false,
    showWindowsTip: false,
  };
}

export function splitSummaryIntoSentences(text: string): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) return [];
  const parts = normalized
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [normalized];
}

export function getCachedSpokenSummary(cacheKey: string): SpokenSummaryData | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SPOKEN_SUMMARY_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, SpokenSummaryData>;
    return map[cacheKey] || null;
  } catch {
    return null;
  }
}

export function setCachedSpokenSummary(cacheKey: string, data: SpokenSummaryData): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(SPOKEN_SUMMARY_CACHE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, SpokenSummaryData>) : {};
    map[cacheKey] = data;
    const keys = Object.keys(map);
    if (keys.length > 40) {
      for (const old of keys.slice(0, keys.length - 40)) {
        delete map[old];
      }
    }
    window.localStorage.setItem(SPOKEN_SUMMARY_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore quota errors
  }
}

export function buildOfflineProductSpokenSummary(params: {
  product: ProductAnalysis;
  score: number;
  allergens: string[];
  language: SupportedLanguage;
}): SpokenSummaryData {
  const { product, score, allergens, language } = params;
  const harmful = product.ingredients.filter((i) => i.safetyLevel === 'harmful').map((i) => i.name);
  const sugar = product.nutrition.find((n) => n.key === 'sugar')?.value ?? 0;
  const sodium = product.nutrition.find((n) => n.key === 'sodium')?.value ?? 0;

  let text = '';
  if (language === 'hi') {
    const concern =
      harmful.length > 0
        ? `इसमें ${harmful.slice(0, 2).join(' और ')} जैसे हानिकारक तत्व शामिल हैं।`
        : `इसमें प्रति सर्विंग ${sugar} ग्राम चीनी और ${sodium} मिलीग्राम सोडियम है।`;
    const alg =
      allergens.length > 0
        ? `सावधान रहें, यह आपकी ${allergens.join(', ')} एलर्जी या आहार से टकराता है।`
        : `आपकी सहेजी गई एलर्जी सूची से कोई सीधा टकराव नहीं मिला।`;
    const rec =
      score >= 75
        ? `यह संतुलित मात्रा में खाने के लिए एक अच्छा दैनिक विकल्प है।`
        : `इसे रोज़ाना खाने के बजाय कभी-कभार लें और अधिक फाइबर वाले विकल्प चुनें।`;
    text = `${product.name} का हेल्थ स्कोर 100 में से ${score} है। ${concern} ${alg} ${rec}`;
  } else if (language === 'mr') {
    const concern =
      harmful.length > 0
        ? `यामध्ये ${harmful.slice(0, 2).join(' आणि ')} हे हानिकारक घटक आहेत.`
        : `प्रति सर्व्हिंगमध्ये ${sugar} ग्रॅम साखर आणि ${sodium} मिलिग्रॅम सोडियम आहे.`;
    const alg =
      allergens.length > 0
        ? `लक्ष द्या, यामध्ये तुमच्या ${allergens.join(', ')} अ‍ॅलर्जीशी संबंधित घटक आहेत.`
        : `तुमच्या जतन केलेल्या अ‍ॅलर्जी प्रोफाइलशी कोणताही अडथळा आढळला नाही.`;
    const rec =
      score >= 75
        ? `हे दैनंदिन संतुलित आहारासाठी तुलनेने चांगले उत्पादन आहे.`
        : `हे नियमित खाण्याऐवजी मर्यादित प्रमाणात घ्या आणि नैसर्गिक पर्याय निवडा.`;
    text = `${product.name} ला 100 पैकी ${score} आरोग्य स्कोअर मिळाला आहे. ${concern} ${alg} ${rec}`;
  } else {
    const concern =
      harmful.length > 0
        ? `Its main concerns are ${harmful.slice(0, 2).join(' and ')}, alongside ${sugar} grams of sugar and ${sodium} milligrams of sodium per serving.`
        : `Each serving has ${sugar} grams of sugar and ${sodium} milligrams of sodium.`;
    const alg =
      allergens.length > 0
        ? `Watch out for allergen or diet conflicts matching ${allergens.join(', ')}.`
        : `No conflicts were detected with your saved allergy profile.`;
    const rec =
      score >= 75
        ? `Overall, this is a solid choice to include in moderation.`
        : `Limit regular intake and consider a whole-grain or lower-sodium alternative instead.`;
    text = `${product.name} by ${product.brand} scores ${score} out of 100. ${concern} ${alg} ${rec}`;
  }

  return {
    summary: text,
    sentences: splitSummaryIntoSentences(text),
    language,
    cachedAt: new Date().toISOString(),
    source: 'demo-offline',
  };
}

export function buildOfflineCompareSpokenSummary(params: {
  products: ProductAnalysis[];
  language: SupportedLanguage;
}): SpokenSummaryData {
  const sorted = [...params.products].sort((a, b) => b.healthScore - a.healthScore);
  const best = sorted[0];
  const other = sorted[sorted.length - 1];
  const lang = params.language;

  let text = '';
  if (!best || !other) {
    text = 'Select at least two products to generate a spoken comparison summary.';
  } else if (lang === 'hi') {
    text = `तुलना में ${best.name} 100 में से ${best.healthScore} स्कोर के साथ बेहतर विकल्प है, जबकि ${other.name} का स्कोर ${other.healthScore} है। ${best.name} में हानिकारक एडिटिव्स कम हैं और पोषण संतुलन बेहतर है। बेहतर सेहत के लिए रोज़ाना के उपयोग में ${best.name} चुनें।`;
  } else if (lang === 'mr') {
    text = `तुलनेमध्ये ${best.name} हा 100 पैकी ${best.healthScore} स्कोअरसह अधिक चांगला पर्याय आहे, तर ${other.name} ला ${other.healthScore} स्कोअर मिळाला आहे. ${best.name} मध्ये हानिकारक घटक कमी असून पोषण मूल्य अधिक चांगले आहे. आरोग्यदायी निवडीसाठी ${best.name} ला प्राधान्य द्या.`;
  } else {
    text = `Between these options, ${best.name} is clearly healthier with a score of ${best.healthScore} out of 100 compared to ${other.name} at ${other.healthScore}. It carries fewer flagged additives and a cleaner sugar-to-sodium balance per serving. Pick ${best.name} for everyday use and keep ${other.name} as an occasional treat.`;
  }

  return {
    summary: text,
    sentences: splitSummaryIntoSentences(text),
    language: lang,
    cachedAt: new Date().toISOString(),
    source: 'demo-offline',
  };
}
