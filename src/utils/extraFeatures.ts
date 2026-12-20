import milletNoodlesAsset from '../assets/alt_millet_noodles.jpg.asset.json';
import makhanaMixAsset from '../assets/alt_makhana_mix.jpg.asset.json';
import coconutWaterAsset from '../assets/alt_coconut_water.jpg.asset.json';
import jeeraChaasAsset from '../assets/alt_jeera_chaas.jpg.asset.json';
import {
  ConfidenceLevel,
  DailyIntakeEntry,
  FamilyMemberProfile,
  ProductAnalysis,
  ProductIngredient,
  ResultFeedbackEntry,
  UserProfilePreferences,
} from '../types/ingredient';

// ---------- 1. FAMILY PROFILES ----------
export const DEFAULT_FAMILY_MEMBERS: FamilyMemberProfile[] = [
  {
    id: 'adult',
    name: 'Adult',
    role: 'adult',
    allergies: ['lactose'],
    diets: ['vegetarian'],
    healthGoal: 'balanced',
  },
  {
    id: 'child',
    name: 'Child',
    role: 'child',
    allergies: ['peanuts'],
    diets: ['vegetarian'],
    healthGoal: 'kids',
  },
  {
    id: 'elderly',
    name: 'Elderly',
    role: 'elderly',
    allergies: [],
    diets: ['vegetarian', 'lowSodium'],
    healthGoal: 'balanced',
  },
  {
    id: 'diabetic',
    name: 'Diabetic Care',
    role: 'diabetic',
    allergies: [],
    diets: ['vegetarian', 'lowSugar'],
    healthGoal: 'diabetic',
  },
];

export function ensureFamilyMembers(profile: UserProfilePreferences): FamilyMemberProfile[] {
  if (Array.isArray(profile.familyMembers) && profile.familyMembers.length > 0) {
    return profile.familyMembers;
  }
  return DEFAULT_FAMILY_MEMBERS.map((m, idx) =>
    idx === 0
      ? {
          ...m,
          allergies: [...profile.allergies],
          diets: [...profile.diets],
          healthGoal: profile.healthGoal || 'balanced',
        }
      : { ...m, allergies: [...m.allergies], diets: [...m.diets] }
  );
}

export function getActiveFamilyMember(profile: UserProfilePreferences): FamilyMemberProfile {
  const members = ensureFamilyMembers(profile);
  const found = members.find((m) => m.id === profile.activeMemberId);
  return found || members[0];
}

export function applyMemberToProfile(
  profile: UserProfilePreferences,
  member: FamilyMemberProfile
): UserProfilePreferences {
  const members = ensureFamilyMembers(profile).map((m) =>
    m.id === member.id ? member : m
  );
  return {
    ...profile,
    activeMemberId: member.id,
    allergies: [...member.allergies],
    diets: [...member.diets],
    healthGoal: member.healthGoal,
    familyMembers: members,
    updatedAt: new Date().toISOString(),
  };
}

// ---------- 2. HEALTHIER ALTERNATIVES ----------
export interface HealthierAlternativeItem {
  id: string;
  name: string;
  score: number;
  reason: string;
  linkedProductId?: string;
  imageUrl?: string;
}

const ALT_IMAGES = {
  milletNoodles: milletNoodlesAsset.url,
  makhanaMix: makhanaMixAsset.url,
  coconutWater: coconutWaterAsset.url,
  jeeraChaas: jeeraChaasAsset.url,
  almondDrink: '/demo/almond-drink.jpg',
  oatBiscuits: '/demo/oat-biscuits.jpg',
  peanutBar: '/demo/peanut-bar.jpg',
} as const;

const CATEGORY_SWAPS: Array<{
  match: RegExp;
  alternatives: HealthierAlternativeItem[];
}> = [
  {
    match: /noodle|pasta|instant/i,
    alternatives: [
      {
        id: 'alt-millet-noodles',
        name: 'Whole Millet / Ragi Air-Dried Noodles',
        score: 82,
        reason: 'Non-fried, higher fibre, and avoids palmolein oil + TBHQ (INS 319).',
        imageUrl: ALT_IMAGES.milletNoodles,
      },
      {
        id: 'alt-oats-upma',
        name: 'Roasted Makhana & Chana Crunch Mix',
        score: 91,
        reason: 'Zero synthetic flavour enhancers (INS 635) and under 250 mg sodium.',
        imageUrl: ALT_IMAGES.makhanaMix,
      },
      {
        id: 'alt-peanut-bar',
        name: 'Roasted Peanut & Cocoa Seed Bar',
        score: 82,
        reason: 'Whole-food energy snack with 7.8 g protein and no artificial dyes.',
        linkedProductId: 'cocoa-peanut-crunch',
        imageUrl: ALT_IMAGES.peanutBar,
      },
      {
        id: 'alt-oat-digestive-n',
        name: 'Wholegrain Oat Digestive Biscuits',
        score: 76,
        reason: '44% rolled oats with soluble beta-glucan fibre.',
        linkedProductId: 'oat-digestive-biscuits',
        imageUrl: ALT_IMAGES.oatBiscuits,
      },
    ],
  },
  {
    match: /cola|soda|soft drink|beverage|juice|drink/i,
    alternatives: [
      {
        id: 'alt-almond-brew',
        name: 'Unsweetened Roasted Almond Beverage',
        score: 91,
        reason: '0 g added sugar, no caramel colour (INS 150d), and gentle on blood glucose.',
        linkedProductId: 'almond-brew-unsweetened',
        imageUrl: ALT_IMAGES.almondDrink,
      },
      {
        id: 'alt-tender-coconut',
        name: 'Fresh Tender Coconut Water (Unsweetened)',
        score: 94,
        reason: 'Natural electrolytes with zero preservatives or carbonation acid.',
        imageUrl: ALT_IMAGES.coconutWater,
      },
      {
        id: 'alt-spiced-buttermilk',
        name: 'Home-style Jeera Chaas (Spiced Buttermilk)',
        score: 89,
        reason: 'Probiotic-rich hydration with negligible sugar and low calories.',
        imageUrl: ALT_IMAGES.jeeraChaas,
      },
      {
        id: 'alt-makhana-bev',
        name: 'Roasted Makhana & Almond Snack',
        score: 92,
        reason: 'Clean whole-ingredient pairing instead of sugary packaged drinks.',
        imageUrl: ALT_IMAGES.makhanaMix,
      },
    ],
  },
  {
    match: /biscuit|cookie|bakery|snack|bar|chip/i,
    alternatives: [
      {
        id: 'alt-roasted-chana',
        name: 'Roasted Bengal Gram (Chana) & Makhana Mix',
        score: 92,
        reason: 'Unrefined crunch packed with protein and fibre without invert sugar syrup.',
        imageUrl: ALT_IMAGES.makhanaMix,
      },
      {
        id: 'alt-oat-digestive',
        name: 'Wholegrain Oat Digestive Biscuits',
        score: 76,
        reason: '44% wholegrain oats and 3.1 g fibre per serving with moderate sugar.',
        linkedProductId: 'oat-digestive-biscuits',
        imageUrl: ALT_IMAGES.oatBiscuits,
      },
      {
        id: 'alt-peanut-crunch',
        name: 'Cocoa Roasted Peanut Crunch Bar',
        score: 82,
        reason: 'Clean roasted nut base with steady protein and zero palm oil.',
        linkedProductId: 'cocoa-peanut-crunch',
        imageUrl: ALT_IMAGES.peanutBar,
      },
      {
        id: 'alt-almond-pair',
        name: 'Unsweetened Roasted Almond Beverage',
        score: 91,
        reason: 'Dairy-free, zero added sugar companion for tea-time snacks.',
        linkedProductId: 'almond-brew-unsweetened',
        imageUrl: ALT_IMAGES.almondDrink,
      },
    ],
  },
];

export function getHealthierAlternatives(
  product: ProductAnalysis,
  pool: ProductAnalysis[] = []
): HealthierAlternativeItem[] {
  const fromPool = pool
    .filter((p) => p.id !== product.id && p.healthScore > Math.max(product.healthScore + 8, 70))
    .sort((a, b) => b.healthScore - a.healthScore);

  const matchedRule = CATEGORY_SWAPS.find((rule) =>
    rule.match.test(`${product.category} ${product.name}`)
  );

  const baseList = matchedRule
    ? matchedRule.alternatives.filter((a) => a.linkedProductId !== product.id)
    : [
        {
          id: 'alt-default-almond',
          name: 'Unsweetened Roasted Almond Beverage',
          score: 91,
          reason: 'Zero added sugar and clean whole-almond ingredient profile.',
          linkedProductId: 'almond-brew-unsweetened',
          imageUrl: ALT_IMAGES.almondDrink,
        },
        {
          id: 'alt-default-peanut',
          name: 'Cocoa Roasted Peanut Crunch Bar',
          score: 82,
          reason: 'Whole-nut protein snack with low sodium and no artificial additives.',
          linkedProductId: 'cocoa-peanut-crunch',
          imageUrl: ALT_IMAGES.peanutBar,
        },
        {
          id: 'alt-default-wholefood',
          name: 'Roasted Makhana, Nuts & Seed Trail Mix',
          score: 90,
          reason: 'Minimally processed whole ingredients without INS preservatives.',
          imageUrl: ALT_IMAGES.makhanaMix,
        },
        {
          id: 'alt-default-coconut',
          name: 'Fresh Tender Coconut Water',
          score: 94,
          reason: 'Naturally hydrating with zero added sugars or preservatives.',
          imageUrl: ALT_IMAGES.coconutWater,
        },
      ];

  const merged: HealthierAlternativeItem[] = [...baseList];
  for (const p of fromPool) {
    if (merged.length >= 4) break;
    if (!merged.some((m) => m.linkedProductId === p.id)) {
      merged.push({
        id: `pool-${p.id}`,
        name: p.name,
        score: p.healthScore,
        reason: p.summary,
        linkedProductId: p.id,
        imageUrl: p.imageUrl,
      });
    }
  }
  return merged.slice(0, 4);
}

// ---------- 3. DAILY INTAKE TRACKER ----------
const DAILY_INTAKE_KEY = 'labelsense_daily_intake_v1';

export const DAILY_NUTRITION_LIMITS = {
  calories: 2000,
  sugarG: 25,
  sodiumMg: 2000,
} as const;

export function getTodayDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadDailyIntakeLog(): DailyIntakeEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(DAILY_INTAKE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DailyIntakeEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveDailyIntakeLog(entries: DailyIntakeEntry[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(DAILY_INTAKE_KEY, JSON.stringify(entries.slice(0, 100)));
  } catch {
    // Ignore quota errors
  }
}

export function logProductAsEaten(
  product: ProductAnalysis,
  servings = 1,
  now = new Date()
): DailyIntakeEntry {
  const getVal = (key: ProductAnalysis['nutrition'][number]['key']) =>
    product.nutrition.find((n) => n.key === key)?.value ?? 0;

  const entry: DailyIntakeEntry = {
    id: `intake-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    productId: product.id,
    productName: product.name,
    brand: product.brand,
    imageUrl: product.imageUrl,
    servings,
    calories: Math.round(getVal('energy') * servings),
    sugarG: Number((getVal('sugar') * servings).toFixed(1)),
    sodiumMg: Math.round(getVal('sodium') * servings),
    loggedAt: now.toISOString(),
    dateKey: getTodayDateKey(now),
  };

  const existing = loadDailyIntakeLog();
  saveDailyIntakeLog([entry, ...existing]);
  return entry;
}

export function removeIntakeEntry(id: string): DailyIntakeEntry[] {
  const next = loadDailyIntakeLog().filter((e) => e.id !== id);
  saveDailyIntakeLog(next);
  return next;
}

export function computeTodayIntakeTotals(entries: DailyIntakeEntry[], todayKey = getTodayDateKey()) {
  const todayEntries = entries.filter((e) => e.dateKey === todayKey);
  const calories = todayEntries.reduce((acc, e) => acc + e.calories, 0);
  const sugarG = Number(todayEntries.reduce((acc, e) => acc + e.sugarG, 0).toFixed(1));
  const sodiumMg = todayEntries.reduce((acc, e) => acc + e.sodiumMg, 0);
  return {
    todayEntries,
    calories,
    sugarG,
    sodiumMg,
    caloriesPct: Math.min(100, Math.round((calories / DAILY_NUTRITION_LIMITS.calories) * 100)),
    sugarPct: Math.min(100, Math.round((sugarG / DAILY_NUTRITION_LIMITS.sugarG) * 100)),
    sodiumPct: Math.min(100, Math.round((sodiumMg / DAILY_NUTRITION_LIMITS.sodiumMg) * 100)),
  };
}

// ---------- 4. CONFIDENCE & REFERENCE TAGS ----------
export function computeAnalysisConfidence(product: ProductAnalysis): {
  level: ConfidenceLevel;
  reason: string;
} {
  if (product.isEstimatedFromFront || product.analysisSource === 'gemini-estimate') {
    return {
      level: 'Low',
      reason: 'Estimated from product knowledge, scan the back for exact ingredients.',
    };
  }

  const ingCount = product.ingredients.length;
  const fssaiMatchedCount = product.ingredients.filter((i) => i.fssaiMatched || i.insNumber).length;
  const hasNutrition = product.nutrition.some((n) => n.value > 0);
  const hasFssaiLicense =
    Boolean(product.fssaiLicense) && product.fssaiLicense !== 'Not printed';

  let points = 0;
  if (ingCount >= 4) points += 2;
  else if (ingCount >= 2) points += 1;
  if (hasNutrition) points += 2;
  if (fssaiMatchedCount >= 1) points += 1;
  if (hasFssaiLicense || product.analysisSource === 'sample-demo') points += 1;

  if (points >= 5) {
    return {
      level: 'High',
      reason: 'Complete ingredient list, per-serving nutrition facts, and FSSAI reference coverage.',
    };
  }
  if (points >= 3) {
    return {
      level: 'Medium',
      reason: 'Core ingredients and partial nutrition facts verified; review label serving units.',
    };
  }
  return {
    level: 'Low',
    reason: 'Limited label text or missing nutrition facts; verify directly with product packaging.',
  };
}

export function getIngredientReferenceTags(ing: ProductIngredient): Array<'FSSAI' | 'WHO'> {
  const tags: Array<'FSSAI' | 'WHO'> = [];
  if (ing.fssaiMatched || ing.insNumber) {
    tags.push('FSSAI');
  }
  if (
    /sugar|syrup|fructose|maltodextrin|dextrose|salt|sodium|palm|trans|hydrogenated|sweetener|102|110|122|124|129|211|223|319|621|635/i.test(
      `${ing.name} ${ing.insNumber || ''} ${ing.explanation}`
    ) ||
    ing.safetyLevel === 'caution' ||
    ing.safetyLevel === 'harmful'
  ) {
    tags.push('WHO');
  }
  if (tags.length === 0) {
    tags.push('FSSAI');
  }
  return tags;
}

// ---------- 5. RESULT FEEDBACK ----------
const FEEDBACK_STORAGE_KEY = 'labelsense_feedback_v1';

export function loadFeedbackMap(): Record<string, ResultFeedbackEntry> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(FEEDBACK_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, ResultFeedbackEntry>) : {};
  } catch {
    return {};
  }
}

export function saveProductFeedback(entry: ResultFeedbackEntry): void {
  if (typeof window === 'undefined') return;
  try {
    const map = loadFeedbackMap();
    map[entry.productId] = entry;
    window.localStorage.setItem(FEEDBACK_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

// ---------- 6. VOICE COMMAND PARSER ----------
export type VoiceCommandRoute =
  | '/'
  | '/scan'
  | '/compare'
  | '/history'
  | '/dashboard'
  | '/profile'
  | '/settings'
  | '/ask';

export function parseVoiceCommandRoute(transcript: string): VoiceCommandRoute | null {
  const q = transcript.trim().toLowerCase();
  if (!q) return null;

  if (/\b(ask|chat|chatbot|assistant|ai)\b|पूछ|चैट|सहायक|विचारा|चॅट/.test(q)) {
    return '/ask';
  }
  if (/\b(scan|camera|barcode|upload|label)\b|स्कैन|बारकोड|स्कॅन/.test(q)) {
    return '/scan';
  }
  if (/\b(compare|comparison|versus)\b|तुलना/.test(q)) {
    return '/compare';
  }
  if (/\b(history|saved|past scans)\b|इतिहास|हिस्ट्री/.test(q)) {
    return '/history';
  }
  if (/\b(dashboard|analytics|tracker|intake|stats)\b|डैशबोर्ड|डॅशबोर्ड/.test(q)) {
    return '/dashboard';
  }
  if (/\b(profile|allergy|allergies|diet|family)\b|प्रोफ़ाइल|प्रोफाइल|एलर्जी|अ‍ॅलर्जी/.test(q)) {
    return '/profile';
  }
  if (/\b(settings|preferences|theme)\b|सेटिंग/.test(q)) {
    return '/settings';
  }
  if (/\b(home|landing|start)\b|होम|मुख्य/.test(q)) {
    return '/';
  }

  return null;
}
