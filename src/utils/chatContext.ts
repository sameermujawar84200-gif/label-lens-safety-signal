import {
  AllergenAlertItem,
  ChatAnswerLanguage,
  ExplainableScoreResult,
  ProductAnalysis,
  SupportedLanguage,
  UserProfilePreferences,
} from '../types/ingredient';

export interface AssistantChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
  isError?: boolean;
  translations?: Partial<Record<SupportedLanguage, string>>;
}

export interface StructuredProductSummary {
  id: string;
  name: string;
  brand: string;
  category: string;
  quantity?: string;
  servingSize: string;
  healthScore: number;
  fssaiLicense: string;
  isVegetarian: boolean;
  isVegan: boolean;
  isJainFriendly: boolean;
  allergensPresent: string[];
  summary: string;
  ingredients: Array<{
    name: string;
    insNumber?: string;
    safetyLevel: string;
    role: string;
    unverifiedReason?: string;
    matchConfidence?: number;
  }>;
  unverifiedIngredients?: Array<{
    name: string;
    insNumber?: string;
    reason: string;
  }>;
  nutrition: Array<{
    label: string;
    value: number;
    unit: string;
    status: string;
  }>;
  personalAllergenAlerts?: Array<{
    key: string;
    severity: string;
    matchedIngredients: string[];
  }>;
}

export interface StructuredChatContext {
  pageType: 'result' | 'compare' | 'general';
  userProfile: {
    allergies: string[];
    diets: string[];
    healthGoal: string;
  };
  currentProduct?: StructuredProductSummary;
  comparedProducts?: StructuredProductSummary[];
  recentScans?: Array<{ id: string; name: string; brand: string; healthScore: number }>;
}

const CHAT_STORAGE_KEY = 'labelsense_assistant_chats_v1';
const MAX_STORED_CONVERSATIONS = 25;
const MAX_MESSAGES_PER_CONVERSATION = 30;

function toCompactProduct(
  product: ProductAnalysis,
  scoreOverride?: ExplainableScoreResult | null,
  alerts?: AllergenAlertItem[]
): StructuredProductSummary {
  return {
    id: product.id,
    name: product.name,
    brand: product.brand,
    category: product.category,
    quantity: product.quantity,
    servingSize: product.servingSize,
    healthScore: scoreOverride?.score ?? product.healthScore,
    fssaiLicense: product.fssaiLicense,
    isVegetarian: product.isVegetarian,
    isVegan: product.isVegan,
    isJainFriendly: product.isJainFriendly,
    allergensPresent: product.allergensPresent,
    summary: product.summary,
    ingredients: product.ingredients.slice(0, 25).map((ing) => ({
      name: ing.name,
      insNumber: ing.insNumber,
      safetyLevel: ing.safetyLevel,
      role: ing.role,
      unverifiedReason: ing.unverifiedReason,
      matchConfidence: ing.matchConfidence,
    })),
    unverifiedIngredients: product.ingredients
      .filter((ing) => ing.safetyLevel === 'unverified')
      .map((ing) => ({
        name: ing.name,
        insNumber: ing.insNumber,
        reason:
          ing.unverifiedReason ||
          'Not matched confidently against the FSSAI database; verify on the pack.',
      })),
    nutrition: product.nutrition.map((m) => ({
      label: m.label,
      value: m.value,
      unit: m.unit,
      status: m.status,
    })),
    personalAllergenAlerts: alerts?.map((a) => ({
      key: a.key,
      severity: a.severity,
      matchedIngredients: a.matchedIngredients,
    })),
  };
}

export function buildChatContextKey(params: {
  pageType: 'result' | 'compare' | 'general';
  product?: ProductAnalysis | null;
  comparedProducts?: ProductAnalysis[];
}): string {
  if (params.pageType === 'result' && params.product) {
    return `product:${params.product.id}`;
  }
  if (params.pageType === 'compare' && params.comparedProducts && params.comparedProducts.length > 0) {
    const ids = params.comparedProducts.map((p) => p.id).sort().join('|');
    return `compare:${ids}`;
  }
  return 'general';
}

export function buildStructuredChatContext(params: {
  pageType: 'result' | 'compare' | 'general';
  profile: UserProfilePreferences;
  product?: ProductAnalysis | null;
  scoreResult?: ExplainableScoreResult | null;
  alerts?: AllergenAlertItem[];
  comparedProducts?: ProductAnalysis[];
  history?: ProductAnalysis[];
}): StructuredChatContext {
  const ctx: StructuredChatContext = {
    pageType: params.pageType,
    userProfile: {
      allergies: params.profile.allergies,
      diets: params.profile.diets,
      healthGoal: params.profile.healthGoal || 'balanced',
    },
  };

  if (params.pageType === 'result' && params.product) {
    ctx.currentProduct = toCompactProduct(params.product, params.scoreResult, params.alerts);
  } else if (params.pageType === 'compare' && params.comparedProducts?.length) {
    ctx.comparedProducts = params.comparedProducts.map((p) => toCompactProduct(p));
  } else if (params.history?.length) {
    ctx.recentScans = params.history.slice(0, 4).map((p) => ({
      id: p.id,
      name: p.name,
      brand: p.brand,
      healthScore: p.healthScore,
    }));
  }

  return ctx;
}

export function loadChatHistoryMap(): Record<string, AssistantChatMessage[]> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, AssistantChatMessage[]>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function loadConversationForKey(key: string): AssistantChatMessage[] {
  const map = loadChatHistoryMap();
  const list = map[key];
  return Array.isArray(list) ? list : [];
}

export function saveConversationForKey(key: string, messages: AssistantChatMessage[]): void {
  if (typeof window === 'undefined') return;
  try {
    const map = loadChatHistoryMap();
    if (messages.length === 0) {
      delete map[key];
    } else {
      map[key] = messages.slice(-MAX_MESSAGES_PER_CONVERSATION);
    }
    const keys = Object.keys(map);
    if (keys.length > MAX_STORED_CONVERSATIONS) {
      for (const oldKey of keys.slice(0, keys.length - MAX_STORED_CONVERSATIONS)) {
        delete map[oldKey];
      }
    }
    window.localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearConversationForKey(key: string): void {
  saveConversationForKey(key, []);
}

export function stripMarkdownForSpeech(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*$/gm, ' ')
    .replace(/\|/g, ' ')
    .replace(/^\s*>+\s?/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/~~([^~]+)~~/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*•]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/[*_~`#>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const MARATHI_MARKER_REGEX =
  /(ळ|ऍ|ऑ|(?:^|[\s.,!?()'"-])(?:आहे|आहेत|नाही|नाहीत|काय|कसे|तुमच्या|तुमचे|साखर|प्रथिने|माझ्या|मुलांसाठी|मुलांना|अ‍ॅलर्जी|भाजलेले|घटक|कृपया|चांगले|घ्या|करावे|वापरा|असलेले|पर्याय|किंवा|सोबत|मध्ये|यामुळे|म्हणून|तुम्ही|त्यामुळे|मिळतात|ठेवा|मराठी|मराठीत|फायदे|वापरू)(?=$|[\s.,!?()'"-]))/;

export function detectTextLanguage(
  text: string,
  fallback: SupportedLanguage = 'en'
): SupportedLanguage {
  const trimmed = text.trim();
  if (!trimmed) return fallback;
  const hasDevanagari = /[\u0900-\u097F]/.test(trimmed);
  if (!hasDevanagari) {
    return 'en';
  }
  if (MARATHI_MARKER_REGEX.test(trimmed)) {
    return 'mr';
  }
  return 'hi';
}

const TRANSLATION_CACHE_KEY = 'labelsense_answer_translations_v1';
const memoryTranslationCache = new Map<string, string>();

function buildTranslationCacheKey(sourceText: string, targetLang: SupportedLanguage): string {
  const normalized = sourceText.trim();
  let hash = 5381;
  for (let i = 0; i < normalized.length; i++) {
    hash = ((hash << 5) + hash + normalized.charCodeAt(i)) | 0;
  }
  return `${targetLang}::${normalized.length}::${hash >>> 0}`;
}

export function getCachedAnswerTranslation(
  sourceText: string,
  targetLang: SupportedLanguage
): string | null {
  const trimmed = sourceText.trim();
  if (!trimmed) return null;
  if (detectTextLanguage(trimmed) === targetLang && trimmed.length > 0) {
    // Only short-circuit when caller asks; keep cache lookup exact for cross-script/English-only checks
  }
  const key = buildTranslationCacheKey(trimmed, targetLang);
  const memHit = memoryTranslationCache.get(key);
  if (memHit) return memHit;

  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(TRANSLATION_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    const hit = typeof map[key] === 'string' ? map[key] : null;
    if (hit) memoryTranslationCache.set(key, hit);
    return hit;
  } catch {
    return null;
  }
}

export function setCachedAnswerTranslation(
  sourceText: string,
  targetLang: SupportedLanguage,
  translatedText: string
): void {
  const trimmedSource = sourceText.trim();
  const trimmedOut = translatedText.trim();
  if (!trimmedSource || !trimmedOut) return;

  const key = buildTranslationCacheKey(trimmedSource, targetLang);
  memoryTranslationCache.set(key, trimmedOut);

  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(TRANSLATION_CACHE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[key] = trimmedOut;
    const keys = Object.keys(map);
    if (keys.length > 100) {
      for (const oldKey of keys.slice(0, keys.length - 100)) {
        delete map[oldKey];
      }
    }
    window.localStorage.setItem(TRANSLATION_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

export function getStoredAnswerLanguage(
  storageKey: string,
  fallback: ChatAnswerLanguage = 'auto'
): ChatAnswerLanguage {
  if (typeof window === 'undefined') return fallback;
  try {
    const val = window.localStorage.getItem(storageKey);
    if (val === 'auto' || val === 'en' || val === 'hi' || val === 'mr') {
      return val;
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function setStoredAnswerLanguage(
  storageKey: string,
  value: ChatAnswerLanguage
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, value);
  } catch {
    // Ignore storage quota errors
  }
}

export interface MarkdownBlock {
  type: 'paragraph' | 'list' | 'heading' | 'table';
  lines: string[];
  headers?: string[];
  rows?: string[][];
}

function splitPipeRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const cells = splitPipeRow(line);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

export function parseChatMarkdownBlocks(text: string): MarkdownBlock[] {
  const rawLines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let listLines: string[] = [];
  let paraLines: string[] = [];
  let tableLines: string[] = [];

  const flushPara = () => {
    if (paraLines.length > 0) {
      blocks.push({ type: 'paragraph', lines: [paraLines.join(' ')] });
      paraLines = [];
    }
  };
  const flushList = () => {
    if (listLines.length > 0) {
      blocks.push({ type: 'list', lines: listLines });
      listLines = [];
    }
  };
  const flushTable = () => {
    if (tableLines.length >= 2) {
      const headers = splitPipeRow(tableLines[0]);
      const dataStart = isTableSeparatorLine(tableLines[1]) ? 2 : 1;
      const rows = tableLines
        .slice(dataStart)
        .filter((l) => !isTableSeparatorLine(l))
        .map(splitPipeRow);
      blocks.push({ type: 'table', lines: tableLines, headers, rows });
    } else if (tableLines.length === 1) {
      blocks.push({ type: 'paragraph', lines: tableLines });
    }
    tableLines = [];
  };

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushPara();
      flushList();
      flushTable();
      continue;
    }

    if (trimmed.includes('|') && (trimmed.startsWith('|') || tableLines.length > 0 || isTableSeparatorLine(trimmed))) {
      flushPara();
      flushList();
      tableLines.push(trimmed);
      continue;
    } else {
      flushTable();
    }

    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      flushPara();
      flushList();
      blocks.push({ type: 'heading', lines: [headingMatch[1]] });
      continue;
    }

    const listMatch = trimmed.match(/^(?:[-*•]|\d+\.)\s+(.+)$/);
    if (listMatch) {
      flushPara();
      listLines.push(listMatch[1]);
      continue;
    }

    flushList();
    paraLines.push(trimmed);
  }

  flushPara();
  flushList();
  flushTable();
  return blocks;
}

export function getSuggestedQuestions(
  pageType: 'result' | 'compare' | 'general',
  lang: SupportedLanguage
): string[] {
  if (pageType === 'compare') {
    if (lang === 'hi') {
      return [
        'इनमें से कौन-सा अधिक स्वस्थ है?',
        'चीनी और सोडियम की तुलना करें',
        'क्या इनमें से कोई बच्चों के लिए सुरक्षित है?',
        'बेहतर स्वस्थ विकल्प क्या होगा?',
      ];
    }
    if (lang === 'mr') {
      return [
        'यापैकी कोणते उत्पादन अधिक आरोग्यदायी आहे?',
        'साखर आणि सोडियमची तुलना करा',
        'यापैकी कोणते मुलांसाठी सुरक्षित आहे?',
        'अधिक आरोग्यदायी पर्याय कोणता?',
      ];
    }
    return [
      'Which product is healthier?',
      'Compare sugar & sodium',
      'Is either safe for kids?',
      'Healthier alternative?',
    ];
  }

  if (lang === 'hi') {
    return [
      'क्या यह बच्चों के लिए सुरक्षित है?',
      'इसका स्कोर कम क्यों है?',
      'किन सामग्रियों की अतिरिक्त जांच आवश्यक है?',
      'कोई स्वस्थ विकल्प बताएं?',
    ];
  }
  if (lang === 'mr') {
    return [
      'हे मुलांसाठी सुरक्षित आहे का?',
      'याचा स्कोअर कमी का आहे?',
      'कोणत्या घटकांची अधिक तपासणी करणे आवश्यक आहे?',
      'अधिक आरोग्यदायी पर्याय कोणता?',
    ];
  }
  return [
    'Is this safe for kids?',
    'Why is the score low?',
    'Which ingredients require further checking?',
    'Healthier alternative?',
  ];
}
