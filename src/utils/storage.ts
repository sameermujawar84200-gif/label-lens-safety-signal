import {
  HealthGoalMode,
  ProductAnalysis,
  ThemeMode,
  UserProfilePreferences,
} from '../types/ingredient';
import { DEFAULT_FAMILY_MEMBERS } from './extraFeatures';

export const STORAGE_KEYS = {
  theme: 'labelsense_theme',
  profile: 'labelsense_profile',
  history: 'labelsense_history',
} as const;

export const DEFAULT_PROFILE: UserProfilePreferences = {
  allergies: ['lactose'],
  diets: ['vegetarian'],
  healthGoal: 'balanced',
  activeMemberId: 'adult',
  familyMembers: DEFAULT_FAMILY_MEMBERS.map((m) => ({
    ...m,
    allergies: [...m.allergies],
    diets: [...m.diets],
  })),
  updatedAt: new Date('2026-12-01T00:00:00Z').toISOString(),
};

const VALID_GOALS: ReadonlySet<string> = new Set([
  'balanced',
  'weightLoss',
  'diabetic',
  'kids',
  'gym',
]);

export function loadTheme(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  const stored = window.localStorage.getItem(STORAGE_KEYS.theme);
  if (stored === 'dark' || stored === 'light') return stored;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function saveTheme(theme: ThemeMode): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEYS.theme, theme);
}

export function loadProfile(): UserProfilePreferences {
  if (typeof window === 'undefined') return DEFAULT_PROFILE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.profile);
    if (!raw) return DEFAULT_PROFILE;
    const parsed = JSON.parse(raw) as Partial<UserProfilePreferences>;
    return {
      allergies: Array.isArray(parsed.allergies) ? parsed.allergies : DEFAULT_PROFILE.allergies,
      diets: Array.isArray(parsed.diets) ? parsed.diets : DEFAULT_PROFILE.diets,
      healthGoal:
        typeof parsed.healthGoal === 'string' && VALID_GOALS.has(parsed.healthGoal)
          ? (parsed.healthGoal as HealthGoalMode)
          : 'balanced',
      activeMemberId:
        typeof parsed.activeMemberId === 'string' ? parsed.activeMemberId : 'adult',
      familyMembers:
        Array.isArray(parsed.familyMembers) && parsed.familyMembers.length > 0
          ? parsed.familyMembers
          : DEFAULT_PROFILE.familyMembers,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : DEFAULT_PROFILE.updatedAt,
    };
  } catch {
    return DEFAULT_PROFILE;
  }
}

export function saveProfile(profile: UserProfilePreferences): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile));
}

export function loadHistory(seed: ProductAnalysis[]): ProductAnalysis[] {
  if (typeof window === 'undefined') return seed;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.history);
    if (!raw) {
      window.localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ProductAnalysis[]) : seed;
  } catch {
    return seed;
  }
}

export function saveHistory(history: ProductAnalysis[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history));
}
