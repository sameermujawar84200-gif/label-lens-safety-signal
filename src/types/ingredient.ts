export type FssaiSafetyLevel = 'safe' | 'caution' | 'harmful';

export type SafetyLevel = FssaiSafetyLevel | 'unverified';

export type SupportedLanguage = 'en' | 'hi' | 'mr';

export type ChatAnswerLanguage = 'auto' | SupportedLanguage;

export type ThemeMode = 'light' | 'dark';

export type HealthGoalMode = 'balanced' | 'weightLoss' | 'diabetic' | 'kids' | 'gym';

export type ImageSourceType = 'user-upload' | 'openfoodfacts' | 'demo' | 'placeholder';

export interface FssaiAdditive {
  name: string;
  alternativeNames?: string[];
  insNumber: string;
  insCode?: string;
  category: string;
  purpose?: string;
  safetyLevel: FssaiSafetyLevel;
  warnings?: string;
  source?: string;
  lastReviewed?: string;
  note: string;
}

export interface ProductIngredient {
  id: string;
  name: string;
  originalName?: string;
  englishName?: string;
  insNumber?: string;
  role: string;
  safetyLevel: SafetyLevel;
  explanation: string;
  whoShouldAvoid?: string[];
  sourceTag?: string;
  sourceReference?: string;
  purpose?: string;
  warnings?: string;
  lastReviewed?: string;
  fssaiMatched?: boolean;
  fssaiCategory?: string;
  allergenTags?: AllergenKey[];
  matchConfidence?: number;
  matchMethod?: 'exact-code' | 'exact-name' | 'fuzzy' | 'whole-food' | 'ai-verified' | 'unverified';
  matchedAdditiveName?: string;
  unverifiedReason?: string;
}

export type NutritionBasis = 'per_100g' | 'per_serving';

export interface NutritionMetric {
  key: 'energy' | 'protein' | 'carbs' | 'sugar' | 'fat' | 'saturatedFat' | 'fiber' | 'sodium';
  label: string;
  value: number;
  unit: string;
  dailyLimit: number;
  status: FssaiSafetyLevel;
  per100gValue?: number | null;
  perServingValue?: number | null;
  missingOnPack?: boolean;
}

export type AllergenKey =
  | 'nuts'
  | 'peanuts'
  | 'lactose'
  | 'gluten'
  | 'soy'
  | 'sesame'
  | 'sulfites'
  | 'mustard';

export type DietPreferenceKey =
  | 'vegetarian'
  | 'vegan'
  | 'jain'
  | 'glutenFree'
  | 'lactoseFree'
  | 'nutFree'
  | 'lowSugar'
  | 'lowSodium';

export type FamilyMemberRole = 'adult' | 'child' | 'elderly' | 'diabetic' | 'custom';

export interface FamilyMemberProfile {
  id: string;
  name: string;
  role: FamilyMemberRole;
  allergies: AllergenKey[];
  diets: DietPreferenceKey[];
  healthGoal: HealthGoalMode;
}

export interface UserProfilePreferences {
  allergies: AllergenKey[];
  diets: DietPreferenceKey[];
  healthGoal?: HealthGoalMode;
  activeMemberId?: string;
  familyMembers?: FamilyMemberProfile[];
  updatedAt: string;
}

export interface HiddenSugarMatch {
  alias: string;
  ingredientName: string;
}

export interface MisleadingClaimFlag {
  claim: string;
  verdict: 'misleading' | 'caution' | 'verified';
  reason: string;
}

export interface ScoreContribution {
  id: string;
  label: string;
  delta: number;
  reason: string;
  evidence?: string;
  kind: 'positive' | 'negative' | 'neutral';
}

export interface ExplainableScoreResult {
  score: number;
  goal: HealthGoalMode;
  contributions: ScoreContribution[];
  raisedBy: ScoreContribution[];
  loweredBy: ScoreContribution[];
  goalAdvice: string;
  missingInformation: string[];
  adjustedConfidence: ConfidenceLevel;
  confidencePenalty: number;
  disclaimerNote: string;
}

export type PackSide = 'front' | 'back' | 'nutrition_table' | 'barcode_only' | 'unclear';

export type FrameGuidance =
  | 'ok'
  | 'move_closer'
  | 'hold_steady'
  | 'more_light'
  | 'move_left'
  | 'move_right'
  | 'move_up'
  | 'move_down';

export interface VisionNutritionFacts {
  servingSize?: string;
  energyKcal?: number;
  proteinG?: number;
  carbsG?: number;
  sugarG?: number;
  fatG?: number;
  saturatedFatG?: number;
  fiberG?: number;
  sodiumMg?: number;
}

export interface VisionFrameDetection {
  side: PackSide;
  productName: string;
  brand: string;
  variant?: string;
  category: string;
  packSize?: string;
  barcodeNumber?: string;
  ingredientsText: string;
  nutritionFacts: VisionNutritionFacts;
  claims: string[];
  language: string;
  confidence: number;
  qualityIssue: 'ok' | 'blurry' | 'glare' | 'no_label' | 'partial';
  missingPartHint?: string;
  guidance: FrameGuidance;
  mfgDate?: string;
  expiryDate?: string;
  bestBeforeText?: string;
}

export interface CaptureFrameItem {
  id: string;
  previewUrl: string;
  base64: string;
  mimeType: string;
  detection: VisionFrameDetection;
  capturedAt: string;
}

export interface OffSearchCandidate {
  productName: string;
  brand: string;
  category: string;
  servingSize: string;
  quantity?: string;
  barcode?: string;
  imageUrl?: string;
  claims: string[];
  ingredientsText: string;
  nutrition: ExtractedNutritionInput;
  score?: number;
  isIndianProduct?: boolean;
  countriesTags?: string[];
  fssaiLicense?: string;
}

export interface FrontResolveResult {
  resolvedBy: 'barcode' | 'off-search' | 'gemini-estimate' | 'none';
  confidenceLevel: ConfidenceLevel;
  notice?: string;
  matchedImageUrl?: string;
  imageSource?: ImageSourceType;
  barcode?: string;
  fssaiLicense?: string;
  extracted?: ExtractedLabelData;
  candidates?: OffSearchCandidate[];
}

export interface ProductAnalysis {
  id: string;
  name: string;
  brand: string;
  variant?: string;
  category: string;
  servingSize: string;
  quantity?: string;
  imageUrl: string;
  imageSource?: ImageSourceType;
  barcode?: string;
  claims?: string[];
  rawIngredientsText?: string;
  healthScore: number;
  fssaiLicense: string;
  scannedAt: string;
  isVegetarian: boolean;
  isVegan: boolean;
  isJainFriendly: boolean;
  allergensPresent: AllergenKey[];
  summary: string;
  ingredients: ProductIngredient[];
  nutrition: NutritionMetric[];
  analysisSource?: 'gemini-ai' | 'barcode-db' | 'sample-demo' | 'off-search' | 'gemini-estimate';
  isEstimatedFromFront?: boolean;
  ingredientStats?: {
    analyzed: number;
    total: number;
  };
  capturedSides?: PackSide[];
  isFavorite?: boolean;
  mfgDate?: string;
  expiryDate?: string;
  bestBeforeText?: string;
  labelQualityIssue?: 'ok' | 'blurry' | 'glare' | 'partial' | 'no_text';
  mayContainWarnings?: string[];
  allergenVerification?: {
    status: 'verified' | 'insufficient';
    reason?: string;
    mayContainMentions?: string[];
  };
  ocrRetryUsed?: boolean;
  preprocessingApplied?: {
    grayscale: boolean;
    contrastStretch: boolean;
    sharpen: boolean;
    maxDimension: number;
    retriedWithOriginal: boolean;
  };
  nutritionBasis?: NutritionBasis;
  isIndianProduct?: boolean;
  countriesTags?: string[];
  offIngredientsText?: string;
  offVerification?: OffVerificationSummary;
}

export interface VerificationCheckItem {
  key: 'identity' | 'ingredients' | 'additives' | 'nutrition' | 'fssaiLicense' | 'indianOrigin';
  label: string;
  status: 'Verified' | 'Not verified';
  detail: string;
}

export interface OffVerificationSummary {
  usedOpenFoodFacts: boolean;
  isIndianProduct: boolean;
  overallStatus: 'Verified' | 'Not verified';
  checks: VerificationCheckItem[];
  note: string;
}

export interface AllergenAlertItem {
  type: 'allergy' | 'diet';
  key: string;
  severity: 'harmful' | 'caution';
  matchedIngredients: string[];
  hiddenMatches?: string[];
}

export interface ExtractedNutritionInput {
  energyKcal: number;
  proteinG: number;
  carbsG: number;
  sugarG: number;
  fatG: number;
  saturatedFatG: number;
  fiberG: number;
  sodiumMg: number;
  nutritionBasis?: NutritionBasis;
  missingFields?: Array<NutritionMetric['key']>;
}

export interface ExtractedLabelData {
  productName: string;
  brand: string;
  variant?: string;
  category: string;
  servingSize: string;
  quantity?: string;
  claims: string[];
  ingredientsText: string;
  nutrition: ExtractedNutritionInput;
  qualityIssue: 'ok' | 'blurry' | 'no_text';
  mfgDate?: string;
  expiryDate?: string;
  bestBeforeText?: string;
  mayContainWarnings?: string[];
  ocrRetryUsed?: boolean;
  isIndianProduct?: boolean;
  countriesTags?: string[];
  offIngredientsText?: string;
  fssaiLicense?: string;
}

export interface IngredientExplanation {
  ingredientName: string;
  simpleExplanation: string;
  whyUsed: string;
  healthierAlternatives: string[];
  safetyContext: string;
  sourceTag?: string;
  sourceReference?: string;
  isUnverified?: boolean;
}

export interface BarcodeLookupResponse {
  found: boolean;
  barcode: string;
  source: 'curated-sample' | 'openfoodfacts' | 'none';
  extracted?: ExtractedLabelData;
  imageUrl?: string;
  imageSource?: ImageSourceType;
  quantity?: string;
  fssaiLicense?: string;
  isIndianProduct?: boolean;
  countriesTags?: string[];
}

export type ConfidenceLevel = 'High' | 'Medium' | 'Low';

export interface DailyIntakeEntry {
  id: string;
  productId: string;
  productName: string;
  brand: string;
  imageUrl?: string;
  servings: number;
  calories: number;
  sugarG: number;
  sodiumMg: number;
  loggedAt: string;
  dateKey: string;
}

export interface ResultFeedbackEntry {
  productId: string;
  vote: 'up' | 'down';
  comment: string;
  updatedAt: string;
}

export interface SpokenSummaryData {
  summary: string;
  sentences: string[];
  language: SupportedLanguage;
  cachedAt: string;
  source: 'gemini' | 'demo-offline';
}

