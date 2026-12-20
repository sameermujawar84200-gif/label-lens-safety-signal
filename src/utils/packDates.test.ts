import { test } from 'vitest';
import assert from 'node:assert/strict';
import { CaptureFrameItem } from '../types/ingredient';
import { validateExtractedLabel, validateVisionFrameDetection } from './geminiValidation';
import {
  calculateExpiryFromBestBefore,
  getPackDateDisplayInfo,
  normalizeDevanagariDigits,
  normalizePrintedDateValue,
  parseBestBeforeDuration,
  parsePackDate,
} from './packDates';
import { mergeCapturedFrames } from './scanSession';

test('normalizePrintedDateValue strips placeholders and keeps exact printed dates', () => {
  assert.equal(normalizePrintedDateValue(''), undefined);
  assert.equal(normalizePrintedDateValue('Not found'), undefined);
  assert.equal(normalizePrintedDateValue('N/A'), undefined);
  assert.equal(normalizePrintedDateValue('EXP: DEC 2026'), 'EXP: DEC 2026');
  assert.equal(normalizePrintedDateValue('MFD 03/2026'), 'MFD 03/2026');
});

test('parsePackDate handles DD/MM/YYYY, DD-MM-YY, MM/YYYY, EXP: DEC 2026, and Hindi/Marathi Devanagari', () => {
  assert.deepEqual(parsePackDate('15/08/2026'), { year: 2026, month: 8, day: 15, hasDay: true });
  assert.deepEqual(parsePackDate('05-11-26'), { year: 2026, month: 11, day: 5, hasDay: true });
  assert.deepEqual(parsePackDate('MFD 03/2026'), { year: 2026, month: 3, hasDay: false });
  assert.deepEqual(parsePackDate('EXP: DEC 2026'), { year: 2026, month: 12, hasDay: false });
  assert.deepEqual(parsePackDate('निर्माण दिनांक १५/०८/२०२६'), {
    year: 2026,
    month: 8,
    day: 15,
    hasDay: true,
  });
  assert.equal(normalizeDevanagariDigits('१२/०९/२०२६'), '12/09/2026');
});

test('calculateExpiryFromBestBefore calculates expiry from mfgDate + Best Before text in EN/HI/MR', () => {
  assert.equal(
    calculateExpiryFromBestBefore('12/09/2026', 'Best before 6 months from manufacture'),
    '12/03/2027'
  );
  assert.equal(
    calculateExpiryFromBestBefore('MFD 10/2026', 'Best before 9 months from manufacture'),
    '07/2027'
  );
  assert.equal(
    calculateExpiryFromBestBefore('15/01/2026', 'निर्माण से 6 महीने के अंदर उत्तम'),
    '15/07/2026'
  );
  assert.equal(
    calculateExpiryFromBestBefore('01/03/2026', 'उत्पादनापासून 12 महिने'),
    '01/03/2027'
  );
  assert.ok(parseBestBeforeDuration('Use within 45 days from packaging'));
});

test('getPackDateDisplayInfo enforces both-dates, expiry-only, calculated, and no-date display rules', () => {
  const both = getPackDateDisplayInfo({
    mfgDate: '12/09/2026',
    expiryDate: '11/03/2027',
    bestBeforeText: 'Best before 6 months from manufacture',
  });
  assert.equal(both.hasAny, true);
  assert.equal(both.manufacturedLine, 'Manufactured on: 12/09/2026');
  assert.equal(both.expiryLine, 'Expiry date: 11/03/2027');
  assert.equal(both.isCalculatedExpiry, false);

  const expiryOnly = getPackDateDisplayInfo({
    expiryDate: 'EXP: DEC 2026',
  });
  assert.equal(expiryOnly.hasAny, true);
  assert.equal(expiryOnly.manufacturedLine, undefined);
  assert.equal(expiryOnly.expiryLine, 'Expiry date: EXP: DEC 2026');

  const calculatedOnly = getPackDateDisplayInfo({
    mfgDate: 'MFD 10/2026',
    bestBeforeText: 'Best before 9 months from manufacture',
  });
  assert.equal(calculatedOnly.hasAny, true);
  assert.equal(calculatedOnly.manufacturedLine, 'Manufactured on: MFD 10/2026');
  assert.equal(calculatedOnly.expiryLine, 'Expiry date: 07/2027 (calculated)');
  assert.equal(calculatedOnly.isCalculatedExpiry, true);

  const none = getPackDateDisplayInfo({});
  assert.equal(none.hasAny, false);
  assert.equal(none.manufacturedLine, undefined);
  assert.equal(none.expiryLine, undefined);
  assert.ok(none.emptyHint.includes('bottom, lid, or side'));
});

test('mergeCapturedFrames merges dates printed on a bottom/lid second photo into the same product record', () => {
  const frames: CaptureFrameItem[] = [
    {
      id: 'f-front',
      previewUrl: 'data:image/jpeg;base64,front',
      base64: 'front',
      mimeType: 'image/jpeg',
      capturedAt: '2026-12-14T10:00:00Z',
      detection: {
        side: 'back',
        productName: 'Masala Noodles',
        brand: 'Masala Magic',
        category: 'Instant Noodles',
        ingredientsText: 'Refined wheat flour, Palm oil, Salt',
        nutritionFacts: {},
        claims: [],
        language: 'en',
        confidence: 91,
        qualityIssue: 'ok',
        guidance: 'ok',
      },
    },
    {
      id: 'f-bottom',
      previewUrl: 'data:image/jpeg;base64,bottom',
      base64: 'bottom',
      mimeType: 'image/jpeg',
      capturedAt: '2026-12-14T10:00:08Z',
      detection: {
        side: 'back',
        productName: 'Packaged Food Product',
        brand: 'Unknown Brand',
        category: 'Packaged Food',
        ingredientsText: '',
        mfgDate: '12/09/2026',
        expiryDate: '11/03/2027',
        bestBeforeText: 'Best before 6 months from manufacture',
        nutritionFacts: {},
        claims: [],
        language: 'en',
        confidence: 88,
        qualityIssue: 'ok',
        guidance: 'ok',
      },
    },
  ];

  const merged = mergeCapturedFrames(frames);
  assert.equal(merged.extracted.mfgDate, '12/09/2026');
  assert.equal(merged.extracted.expiryDate, '11/03/2027');
  assert.equal(merged.extracted.bestBeforeText, 'Best before 6 months from manufacture');
});

test('geminiValidation accepts optional dates without breaking when dates are missing or unreadable', () => {
  const frameWithoutDates = validateVisionFrameDetection({
    side: 'back',
    productName: 'Test Snack',
    brand: 'Brand',
    ingredientsText: 'Wheat, Salt',
    mfgDate: 'Not found',
    expiryDate: '',
    confidence: 85,
    qualityIssue: 'ok',
    guidance: 'ok',
  });
  assert.ok(frameWithoutDates);
  assert.equal(frameWithoutDates.mfgDate, undefined);
  assert.equal(frameWithoutDates.expiryDate, undefined);

  const labelWithDates = validateExtractedLabel({
    productName: 'Test Snack',
    ingredientsText: 'Wheat, Salt',
    qualityIssue: 'ok',
    mfgDate: 'MFD 03/2026',
    expiryDate: 'EXP: DEC 2026',
    bestBeforeText: 'Best before 9 months from manufacture',
    nutrition: {},
  });
  assert.ok(labelWithDates);
  assert.equal(labelWithDates.mfgDate, 'MFD 03/2026');
  assert.equal(labelWithDates.expiryDate, 'EXP: DEC 2026');
});
