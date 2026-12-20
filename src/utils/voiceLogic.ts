import { ProductAnalysis, SupportedLanguage } from '../types/ingredient';

export type VoiceErrorType =
  | 'unsupported'
  | 'permission-denied'
  | 'service-not-allowed'
  | 'no-speech'
  | 'audio-capture'
  | 'network'
  | 'aborted'
  | 'unknown';

export function getSpeechRecognitionLocale(lang: SupportedLanguage | string): 'en-IN' | 'hi-IN' | 'mr-IN' {
  const short = lang.slice(0, 2).toLowerCase();
  if (short === 'hi') return 'hi-IN';
  if (short === 'mr') return 'mr-IN';
  return 'en-IN';
}

export function mapSpeechErrorToType(code: string | undefined | null): VoiceErrorType {
  const normalized = (code || '').trim().toLowerCase();
  if (normalized === 'not-allowed') {
    return 'permission-denied';
  }
  if (normalized === 'service-not-allowed') {
    return 'service-not-allowed';
  }
  if (normalized === 'no-speech') {
    return 'no-speech';
  }
  if (normalized === 'audio-capture') {
    return 'audio-capture';
  }
  if (normalized === 'network') {
    return 'network';
  }
  if (normalized === 'aborted') {
    return 'aborted';
  }
  return 'unknown';
}

export function mapMediaErrorToVoiceType(err: unknown): VoiceErrorType {
  const name =
    err && typeof err === 'object' && 'name' in err
      ? String((err as { name?: unknown }).name || '')
      : '';
  const msg =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message?: unknown }).message || '')
      : '';
  const combined = `${name} ${msg}`.toLowerCase();

  if (
    combined.includes('notallowederror') ||
    combined.includes('permissiondeniederror') ||
    combined.includes('permission denied')
  ) {
    return 'permission-denied';
  }
  if (combined.includes('securityerror') || combined.includes('service-not-allowed')) {
    return 'service-not-allowed';
  }
  if (
    combined.includes('notfounderror') ||
    combined.includes('devicesnotfounderror') ||
    combined.includes('notreadableerror') ||
    combined.includes('trackstarterror')
  ) {
    return 'audio-capture';
  }
  return 'permission-denied';
}

/**
 * Extracts continuous barcode digits from spoken input such as "8901 4911 01837"
 * or "three zero one seven six..." -> handles Devanagari/ASCII digits too.
 */
export function extractBarcodeDigits(spoken: string): string {
  const devanagariConverted = spoken.replace(/[०-९]/g, (ch) =>
    String(ch.charCodeAt(0) - 0x0966)
  );
  const digitsOnly = devanagariConverted.replace(/\D+/g, '');
  return digitsOnly.length >= 8 ? digitsOnly : '';
}

export function filterScanQuickSearch(
  products: ProductAnalysis[],
  rawQuery: string
): ProductAnalysis[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return products;
  const digitQuery = extractBarcodeDigits(q);

  return products.filter((item) => {
    if (digitQuery && item.barcode && item.barcode.includes(digitQuery)) {
      return true;
    }
    return (
      item.name.toLowerCase().includes(q) ||
      item.brand.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      Boolean(item.barcode && item.barcode.toLowerCase().includes(q)) ||
      item.ingredients.some((ing) => ing.name.toLowerCase().includes(q))
    );
  });
}
