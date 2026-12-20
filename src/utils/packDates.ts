import { ProductAnalysis } from '../types/ingredient';

export interface PackDateLabels {
  manufacturedOn: string;
  expiryDate: string;
  calculatedTag: string;
  notFoundHint: string;
}

export interface PackDateDisplayInfo {
  hasAny: boolean;
  manufacturedValue?: string;
  expiryValue?: string;
  isCalculatedExpiry: boolean;
  bestBeforeNote?: string;
  manufacturedLine?: string;
  expiryLine?: string;
  emptyHint: string;
}

export interface ParsedPackDate {
  year: number;
  month: number; // 1-12
  day?: number; // 1-31
  hasDay: boolean;
}

export interface BestBeforeDuration {
  amount: number;
  unit: 'days' | 'weeks' | 'months' | 'years';
}

const DEFAULT_LABELS: PackDateLabels = {
  manufacturedOn: 'Manufactured on',
  expiryDate: 'Expiry date',
  calculatedTag: 'calculated',
  notFoundHint:
    'Date not found. Dates are often printed on the bottom, lid, or side of the pack. Turn the pack and scan again.',
};

const EMPTY_DATE_TOKENS = new Set([
  '',
  'not found',
  'not visible',
  'none',
  'n/a',
  'na',
  'null',
  'undefined',
  'unknown',
  'unreadable',
  'nil',
  '-',
  '--',
  '—',
  'नहीं मिली',
  'उपलब्ध नहीं',
  'सापडले नाही',
]);

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  जनवरी: 1,
  जानेवारी: 1,
  feb: 2,
  february: 2,
  फरवरी: 2,
  फेब्रुवारी: 2,
  mar: 3,
  march: 3,
  मार्च: 3,
  apr: 4,
  april: 4,
  अप्रैल: 4,
  एप्रिल: 4,
  may: 5,
  मई: 5,
  मे: 5,
  jun: 6,
  june: 6,
  जून: 6,
  jul: 7,
  july: 7,
  जुलाई: 7,
  जुलै: 7,
  aug: 8,
  august: 8,
  अगस्त: 8,
  ऑगस्ट: 8,
  sep: 9,
  sept: 9,
  september: 9,
  सितंबर: 9,
  सप्टेंबर: 9,
  oct: 10,
  october: 10,
  अक्टूबर: 10,
  ऑक्टोबर: 10,
  nov: 11,
  november: 11,
  नवंबर: 11,
  नोव्हेंबर: 11,
  dec: 12,
  december: 12,
  दिसंबर: 12,
  डिसेंबर: 12,
};

/**
 * Converts Devanagari numerals (०-९) to ASCII digits (0-9).
 */
export function normalizeDevanagariDigits(text: string): string {
  return text.replace(/[\u0966-\u096F]/g, (ch) => String(ch.charCodeAt(0) - 0x0966));
}

/**
 * Normalizes a printed date string, returning undefined if blank or placeholder ("Not found", "N/A", etc.).
 */
export function normalizePrintedDateValue(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.replace(/\s+/g, ' ').trim();
  if (!trimmed) return undefined;
  if (EMPTY_DATE_TOKENS.has(trimmed.toLowerCase())) return undefined;
  return trimmed;
}

function normalizeYear(rawYear: number): number | null {
  if (!Number.isFinite(rawYear)) return null;
  if (rawYear >= 0 && rawYear < 100) {
    return 2000 + rawYear;
  }
  if (rawYear >= 1990 && rawYear <= 2099) {
    return rawYear;
  }
  return null;
}

function isValidDayMonth(day: number, month: number, year: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const maxDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return day <= maxDays;
}

/**
 * Parses common packaged-food date strings such as:
 * DD/MM/YYYY, DD-MM-YY, MM/YYYY, YYYY-MM-DD, "EXP: DEC 2026", "MFD 03/2026",
 * "निर्माण दिनांक 15/08/2026", or Devanagari digits.
 */
export function parsePackDate(raw: string): ParsedPackDate | null {
  const cleaned = normalizeDevanagariDigits(raw)
    .replace(
      /^(?:mfd\.?|mfg\.?|pkd\.?|packed\s*on|manufacture(?:d)?\s*(?:on|date)?|exp\.?|expiry\s*(?:date)?|use\s*by|best\s*before|b\.?b\.?|निर्माण\s*दिनांक|उत्पादन\s*(?:तिथि|दिनांक)|पैकिंग\s*दिनांक|समाप्ती\s*दिनांक|अंतिम\s*मुदत)\s*[:\-–.]?\s*/i,
      ''
    )
    .trim();

  if (!cleaned) return null;

  // 1. YYYY-MM-DD or YYYY/MM/DD
  let m = cleaned.match(/\b(20\d{2})[/\-.](\d{1,2})[/\-.](\d{1,2})\b/);
  if (m) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    if (isValidDayMonth(day, month, year)) {
      return { year, month, day, hasDay: true };
    }
  }

  // 2. DD/MM/YYYY, DD-MM-YY, DD.MM.YYYY
  m = cleaned.match(/\b(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})\b/);
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    const year = normalizeYear(Number(m[3]));
    if (year && isValidDayMonth(day, month, year)) {
      return { year, month, day, hasDay: true };
    }
  }

  // 3. DD MMM YYYY or DD-MMM-YY (including Devanagari month words)
  m = cleaned.match(/(\d{1,2})[\s/\-.]+([^\d\s/\-.]+)[\s/\-.]+(\d{2,4})/u);
  if (m) {
    const day = Number(m[1]);
    const month = MONTH_MAP[m[2].toLowerCase()];
    const year = normalizeYear(Number(m[3]));
    if (month && year && isValidDayMonth(day, month, year)) {
      return { year, month, day, hasDay: true };
    }
  }

  // 4. MM/YYYY or MM-YY
  m = cleaned.match(/\b(\d{1,2})[/\-.](\d{2,4})\b/);
  if (m) {
    const month = Number(m[1]);
    const year = normalizeYear(Number(m[2]));
    if (year && month >= 1 && month <= 12) {
      return { year, month, hasDay: false };
    }
  }

  // 5. MMM YYYY or Month YYYY (e.g. "DEC 2026", "मार्च 2026")
  m = cleaned.match(/([^\d\s/\-.]+)[\s/\-.,]+(\d{2,4})/u);
  if (m) {
    const month = MONTH_MAP[m[1].toLowerCase()];
    const year = normalizeYear(Number(m[2]));
    if (month && year) {
      return { year, month, hasDay: false };
    }
  }

  return null;
}

/**
 * Extracts duration from phrases like "Best before 6 months from manufacture",
 * "Use within 180 days from packaging", or Hindi/Marathi equivalents.
 */
export function parseBestBeforeDuration(text: string): BestBeforeDuration | null {
  const normalized = normalizeDevanagariDigits(text).toLowerCase().trim();
  if (!normalized) return null;

  // English duration
  const enMatch = normalized.match(
    /(?:best\s*before|use\s*within|shelf\s*life|consume\s*within|valid\s*for|b\.?b\.?)\D{0,12}(\d{1,3})\s*(days?|weeks?|months?|yrs?|years?)\b/i
  );
  if (enMatch) {
    const amount = Number(enMatch[1]);
    const rawUnit = enMatch[2].toLowerCase();
    if (amount > 0 && amount <= 1000) {
      if (rawUnit.startsWith('day')) return { amount, unit: 'days' };
      if (rawUnit.startsWith('week')) return { amount, unit: 'weeks' };
      if (rawUnit.startsWith('month')) return { amount, unit: 'months' };
      if (rawUnit.startsWith('yr') || rawUnit.startsWith('year')) return { amount, unit: 'years' };
    }
  }

  // Generic "<N> <unit> from manufacture/packaging"
  const fromMatch = normalized.match(
    /(\d{1,3})\s*(days?|weeks?|months?|yrs?|years?)\s*(?:from|of)\s*(?:the\s*date\s*of\s*)?(?:manufactur|mfg|mfd|pack|pkd|production)/i
  );
  if (fromMatch) {
    const amount = Number(fromMatch[1]);
    const rawUnit = fromMatch[2].toLowerCase();
    if (amount > 0 && amount <= 1000) {
      if (rawUnit.startsWith('day')) return { amount, unit: 'days' };
      if (rawUnit.startsWith('week')) return { amount, unit: 'weeks' };
      if (rawUnit.startsWith('month')) return { amount, unit: 'months' };
      if (rawUnit.startsWith('yr') || rawUnit.startsWith('year')) return { amount, unit: 'years' };
    }
  }

  // Hindi / Marathi phrase: e.g. "निर्माण से 6 महीने", "उत्पादनापासून 9 महिने"
  const indicMatch = normalized.match(
    /(\d{1,3})\s*(दिन|दिनों|दिवस|सप्ताह|हफ्ते|आठवडे|माह|महीने|महीनों|महिना|महिने|महिन्यांपर्यंत|साल|वर्ष|वर्षे)/u
  );
  if (indicMatch) {
    const amount = Number(indicMatch[1]);
    const unitToken = indicMatch[2];
    if (amount > 0 && amount <= 1000) {
      if (unitToken === 'दिन' || unitToken === 'दिनों' || unitToken === 'दिवस') {
        return { amount, unit: 'days' };
      }
      if (unitToken === 'सप्ताह' || unitToken === 'हफ्ते' || unitToken === 'आठवडे') {
        return { amount, unit: 'weeks' };
      }
      if (unitToken === 'साल' || unitToken === 'वर्ष' || unitToken === 'वर्षे') {
        return { amount, unit: 'years' };
      }
      return { amount, unit: 'months' };
    }
  }

  return null;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function addMonthsUTC(year: number, month1to12: number, day: number | undefined, deltaMonths: number) {
  const totalMonths = year * 12 + (month1to12 - 1) + deltaMonths;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  if (!day) {
    return { year: targetYear, month: targetMonth, day: undefined };
  }
  const maxDay = new Date(Date.UTC(targetYear, targetMonth, 0)).getUTCDate();
  return {
    year: targetYear,
    month: targetMonth,
    day: Math.min(day, maxDay),
  };
}

/**
 * Calculates an expiry date from a manufacture date and a printed "Best before ..." text.
 * Returns undefined if either input cannot be parsed cleanly.
 */
export function calculateExpiryFromBestBefore(
  mfgDate?: string,
  bestBeforeText?: string
): string | undefined {
  const cleanMfg = normalizePrintedDateValue(mfgDate);
  const cleanBb = normalizePrintedDateValue(bestBeforeText);
  if (!cleanMfg || !cleanBb) return undefined;

  const parsedDate = parsePackDate(cleanMfg);
  const duration = parseBestBeforeDuration(cleanBb);
  if (!parsedDate || !duration) return undefined;

  if (duration.unit === 'months' || duration.unit === 'years') {
    const monthsToAdd = duration.unit === 'years' ? duration.amount * 12 : duration.amount;
    const res = addMonthsUTC(parsedDate.year, parsedDate.month, parsedDate.day, monthsToAdd);
    return parsedDate.hasDay && res.day
      ? `${pad2(res.day)}/${pad2(res.month)}/${res.year}`
      : `${pad2(res.month)}/${res.year}`;
  }

  const daysToAdd = duration.unit === 'weeks' ? duration.amount * 7 : duration.amount;
  const baseDay = parsedDate.day ?? 1;
  const utc = new Date(Date.UTC(parsedDate.year, parsedDate.month - 1, baseDay + daysToAdd));
  if (!parsedDate.hasDay) {
    return `${pad2(utc.getUTCMonth() + 1)}/${utc.getUTCFullYear()}`;
  }
  return `${pad2(utc.getUTCDate())}/${pad2(utc.getUTCMonth() + 1)}/${utc.getUTCFullYear()}`;
}

/**
 * Resolves localized display lines for printed manufacture & expiry dates.
 */
export function getPackDateDisplayInfo(
  product: Pick<ProductAnalysis, 'mfgDate' | 'expiryDate' | 'bestBeforeText'>,
  customLabels?: Partial<PackDateLabels>
): PackDateDisplayInfo {
  const labels: PackDateLabels = {
    ...DEFAULT_LABELS,
    ...customLabels,
  };

  const mfg = normalizePrintedDateValue(product.mfgDate);
  const exp = normalizePrintedDateValue(product.expiryDate);
  const bb = normalizePrintedDateValue(product.bestBeforeText);

  const calculated = !exp && mfg && bb ? calculateExpiryFromBestBefore(mfg, bb) : undefined;
  const resolvedExpiry = exp || calculated || bb;
  const isCalculatedExpiry = Boolean(!exp && calculated);

  const manufacturedLine = mfg ? `${labels.manufacturedOn}: ${mfg}` : undefined;
  const expiryLine = resolvedExpiry
    ? isCalculatedExpiry
      ? `${labels.expiryDate}: ${resolvedExpiry} (${labels.calculatedTag})`
      : `${labels.expiryDate}: ${resolvedExpiry}`
    : undefined;

  return {
    hasAny: Boolean(manufacturedLine || expiryLine),
    manufacturedValue: mfg,
    expiryValue: resolvedExpiry,
    isCalculatedExpiry,
    bestBeforeNote: bb,
    manufacturedLine,
    expiryLine,
    emptyHint: labels.notFoundHint,
  };
}

/**
 * Formats ASCII-safe date lines for PDF Helvetica fonts (normalizes Devanagari digits if needed).
 */
export function toPdfSafeDateText(text: string): string {
  const asciiDigits = normalizeDevanagariDigits(text);
  // Strip characters outside Latin-1 printable range that jsPDF Helvetica cannot render cleanly
  return asciiDigits.replace(/[^\x20-\xFF]/g, '').replace(/\s+/g, ' ').trim();
}
