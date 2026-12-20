import { test } from 'vitest';
import assert from 'node:assert/strict';
import { MOCK_PRODUCTS } from '../data/mockProducts';
import { UserProfilePreferences } from '../types/ingredient';
import {
  buildChatContextKey,
  buildStructuredChatContext,
  detectTextLanguage,
  getCachedAnswerTranslation,
  getSuggestedQuestions,
  parseChatMarkdownBlocks,
  setCachedAnswerTranslation,
  stripMarkdownForSpeech,
} from './chatContext';
import {
  extractBarcodeDigits,
  filterScanQuickSearch,
  getSpeechRecognitionLocale,
  mapMediaErrorToVoiceType,
  mapSpeechErrorToType,
} from './voiceLogic';

const SAMPLE_PROFILE: UserProfilePreferences = {
  allergies: ['lactose'],
  diets: ['vegetarian'],
  healthGoal: 'diabetic',
  updatedAt: '2026-12-12T00:00:00Z',
};

test('getSpeechRecognitionLocale maps app language to Indian speech locales', () => {
  assert.equal(getSpeechRecognitionLocale('en'), 'en-IN');
  assert.equal(getSpeechRecognitionLocale('hi'), 'hi-IN');
  assert.equal(getSpeechRecognitionLocale('mr'), 'mr-IN');
  assert.equal(getSpeechRecognitionLocale('en-US'), 'en-IN');
});

test('mapSpeechErrorToType categorizes Web Speech API errors accurately', () => {
  assert.equal(mapSpeechErrorToType('not-allowed'), 'permission-denied');
  assert.equal(mapSpeechErrorToType('service-not-allowed'), 'service-not-allowed');
  assert.equal(mapSpeechErrorToType('no-speech'), 'no-speech');
  assert.equal(mapSpeechErrorToType('audio-capture'), 'audio-capture');
  assert.equal(mapSpeechErrorToType('network'), 'network');
  assert.equal(mapSpeechErrorToType('unknown-err'), 'unknown');
});

test('mapMediaErrorToVoiceType maps getUserMedia exceptions cleanly', () => {
  assert.equal(mapMediaErrorToVoiceType({ name: 'NotAllowedError' }), 'permission-denied');
  assert.equal(mapMediaErrorToVoiceType({ name: 'SecurityError' }), 'service-not-allowed');
  assert.equal(mapMediaErrorToVoiceType({ name: 'NotFoundError' }), 'audio-capture');
  assert.equal(mapMediaErrorToVoiceType({ name: 'NotReadableError' }), 'audio-capture');
});

test('extractBarcodeDigits extracts spoken ASCII and Devanagari barcode numbers', () => {
  assert.equal(extractBarcodeDigits('8901 4911 01837'), '8901491101837');
  assert.equal(extractBarcodeDigits('३०१७६२०४२२००३'), '3017620422003');
  assert.equal(extractBarcodeDigits('oat biscuits'), '');
});

test('filterScanQuickSearch filters by product name, brand, ingredient, or barcode', () => {
  assert.equal(filterScanQuickSearch(MOCK_PRODUCTS, '').length, MOCK_PRODUCTS.length);
  const byName = filterScanQuickSearch(MOCK_PRODUCTS, 'almond');
  assert.equal(byName.length, 1);
  assert.equal(byName[0].id, 'almond-brew-unsweetened');

  const byBarcode = filterScanQuickSearch(MOCK_PRODUCTS, '8901058000238');
  assert.equal(byBarcode.length, 1);
  assert.equal(byBarcode[0].id, 'masala-instant-noodles');
});

test('buildChatContextKey and buildStructuredChatContext capture result, compare, and profile context', () => {
  const biscuit = MOCK_PRODUCTS[0];
  const noodles = MOCK_PRODUCTS[1];

  assert.equal(
    buildChatContextKey({ pageType: 'result', product: biscuit }),
    'product:oat-digestive-biscuits'
  );
  assert.equal(
    buildChatContextKey({ pageType: 'compare', comparedProducts: [noodles, biscuit] }),
    'compare:masala-instant-noodles|oat-digestive-biscuits'
  );
  assert.equal(buildChatContextKey({ pageType: 'general' }), 'general');

  const resultCtx = buildStructuredChatContext({
    pageType: 'result',
    profile: SAMPLE_PROFILE,
    product: biscuit,
  });
  assert.equal(resultCtx.pageType, 'result');
  assert.equal(resultCtx.userProfile.healthGoal, 'diabetic');
  assert.deepEqual(resultCtx.userProfile.allergies, ['lactose']);
  assert.equal(resultCtx.currentProduct?.name, biscuit.name);
  assert.equal(resultCtx.currentProduct?.healthScore, biscuit.healthScore);

  const compareCtx = buildStructuredChatContext({
    pageType: 'compare',
    profile: SAMPLE_PROFILE,
    comparedProducts: [biscuit, noodles],
  });
  assert.equal(compareCtx.comparedProducts?.length, 2);
});

test('stripMarkdownForSpeech and parseChatMarkdownBlocks format answers cleanly', () => {
  const sampleMd = '**Verdict:** Skip daily use.\n- High sugar (18.5g)\n- Contains `INS 950`';
  const blocks = parseChatMarkdownBlocks(sampleMd);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].type, 'paragraph');
  assert.equal(blocks[1].type, 'list');
  assert.equal(blocks[1].lines.length, 2);

  const spoken = stripMarkdownForSpeech(sampleMd);
  assert.equal(spoken, 'Verdict: Skip daily use. High sugar (18.5g) Contains INS 950');
});

test('getSuggestedQuestions returns localized chips across EN, HI, MR', () => {
  assert.equal(getSuggestedQuestions('result', 'en').length, 4);
  assert.equal(getSuggestedQuestions('result', 'hi').length, 4);
  assert.equal(getSuggestedQuestions('compare', 'mr').length, 4);
});

test('stripMarkdownForSpeech strips markdown tables, headings, blockquotes cleanly', () => {
  const mdTable =
    '## Comparison\n> Pick lower sugar.\n| Snack | Protein |\n| --- | --- |\n| Roasted Chana | 18g |';
  const spoken = stripMarkdownForSpeech(mdTable);
  assert.equal(spoken.includes('|'), false);
  assert.equal(spoken.includes('#'), false);
  assert.equal(spoken.includes('---'), false);
  assert.equal(spoken.includes('>'), false);
  assert.equal(spoken.includes('Roasted Chana'), true);
});

test('detectTextLanguage distinguishes English, Hindi, and Marathi reliably', () => {
  assert.equal(detectTextLanguage('Is maida bad for kids?'), 'en');
  assert.equal(detectTextLanguage('क्या यह बच्चों के लिए सुरक्षित है?'), 'hi');
  assert.equal(detectTextLanguage('लहान मुलांसाठी हे उत्पादन सुरक्षित आहे का?'), 'mr');
  assert.equal(detectTextLanguage('मराठीत उत्तर द्या'), 'mr');
});

test('answer translation cache stores and retrieves translations by source + language', () => {
  const src = '## Protein Snacks\n- Roasted chana has 18g protein.';
  assert.equal(getCachedAnswerTranslation(src, 'hi'), null);
  setCachedAnswerTranslation(src, 'hi', '## प्रोटीन स्नैक्स\n- भुने चने में 18g प्रोटीन होता है।');
  assert.equal(
    getCachedAnswerTranslation(src, 'hi'),
    '## प्रोटीन स्नैक्स\n- भुने चने में 18g प्रोटीन होता है।'
  );
  assert.equal(getCachedAnswerTranslation(src, 'mr'), null);
});
