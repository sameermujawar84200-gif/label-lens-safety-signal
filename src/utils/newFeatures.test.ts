import assert from 'node:assert/strict';
import { describe, it } from 'vitest';
import { MOCK_PRODUCTS } from '../data/mockProducts';
import { matchOfflineAskResponse } from '../data/sampleAskQas';
import { parseChatMarkdownBlocks } from './chatContext';
import {
  applyMemberToProfile,
  computeAnalysisConfidence,
  computeTodayIntakeTotals,
  DEFAULT_FAMILY_MEMBERS,
  getHealthierAlternatives,
  getIngredientReferenceTags,
  parseVoiceCommandRoute,
} from './extraFeatures';
import {
  buildOfflineCompareSpokenSummary,
  buildOfflineProductSpokenSummary,
  selectFemaleSpeechVoice,
  splitSummaryIntoSentences,
} from './spokenVoice';

describe('Spoken Voice Selection & Offline Summaries', () => {
  it('prefers female Hindi voices and rejects male exclusions', () => {
    const mockVoices = [
      { name: 'Microsoft Madhur Online (Natural)', lang: 'hi-IN', voiceURI: 'madhur' },
      { name: 'Microsoft Swara Online (Natural)', lang: 'hi-IN', voiceURI: 'swara' },
      { name: 'Google US English', lang: 'en-US', voiceURI: 'en-us' },
    ] as unknown as SpeechSynthesisVoice[];

    const res = selectFemaleSpeechVoice(mockVoices, 'hi');
    assert.equal(res.requiresCloudFallback, false);
    assert.equal(res.voice?.name, 'Microsoft Swara Online (Natural)');
  });

  it('triggers Gemini TTS fallback when Marathi female voice is missing', () => {
    const mockVoices = [
      { name: 'Microsoft Neerja Online (Natural)', lang: 'en-IN', voiceURI: 'neerja' },
    ] as unknown as SpeechSynthesisVoice[];

    const res = selectFemaleSpeechVoice(mockVoices, 'mr');
    assert.equal(res.requiresCloudFallback, true);
    assert.equal(res.showWindowsTip, true);
  });

  it('splits English, Hindi, and Marathi sentences properly including danda', () => {
    const hiSentences = splitSummaryIntoSentences('यह उत्पाद मध्यम है। इसमें चीनी अधिक है।');
    assert.equal(hiSentences.length, 2);

    const enSummary = buildOfflineProductSpokenSummary({
      product: MOCK_PRODUCTS[0],
      score: 42,
      allergens: ['Gluten'],
      language: 'en',
    });
    assert.ok(enSummary.sentences.length >= 3);

    const cmpSummary = buildOfflineCompareSpokenSummary({
      products: [MOCK_PRODUCTS[0], MOCK_PRODUCTS[2]],
      language: 'mr',
    });
    assert.ok(cmpSummary.summary.includes(MOCK_PRODUCTS[2].name));
  });
});

describe('Markdown Table Parsing & Offline Ask Q&A', () => {
  it('parses markdown pipe tables cleanly', () => {
    const blocks = parseChatMarkdownBlocks(
      '### Snack Table\n\n| Snack | Protein |\n| --- | --- |\n| Chana | 6.5g |\n| Peanuts | 7.5g |'
    );
    const tableBlock = blocks.find((b) => b.type === 'table');
    assert.ok(tableBlock);
    if (tableBlock.type !== 'table') throw new Error('Expected table block');
    assert.deepEqual(tableBlock.headers, ['Snack', 'Protein']);
    assert.equal(tableBlock.rows?.length, 2);
  });

  it('matches offline Ask AI answers across EN/HI/MR', () => {
    assert.ok(matchOfflineAskResponse('What does INS 621 mean?', 'en')?.includes('MSG'));
    assert.ok(matchOfflineAskResponse('INS 621 का क्या मतलब है?', 'hi')?.includes('मोनोसोडियम'));
    assert.ok(matchOfflineAskResponse('INS 621 चा अर्थ काय आहे?', 'mr')?.includes('मोनोसोडियम'));
  });
});

describe('Extra Features: Family Profiles, Alternatives, Intake, Confidence, Voice Nav', () => {
  it('switches active family member allergies and healthGoal', () => {
    const base = {
      allergies: [],
      diets: [],
      healthGoal: 'balanced' as const,
      updatedAt: new Date().toISOString(),
      familyMembers: DEFAULT_FAMILY_MEMBERS,
      activeMemberId: 'adult',
    };
    const child = DEFAULT_FAMILY_MEMBERS.find((m) => m.id === 'child')!;
    const updated = applyMemberToProfile(base, child);
    assert.equal(updated.activeMemberId, 'child');
    assert.equal(updated.healthGoal, 'kids');
    assert.deepEqual(updated.allergies, ['peanuts']);
  });

  it('suggests 3 healthier alternatives for low-scoring snacks', () => {
    const noodles = MOCK_PRODUCTS[0];
    const alts = getHealthierAlternatives(noodles, MOCK_PRODUCTS);
    assert.equal(alts.length, 3);
    assert.ok(alts.every((a) => a.score > noodles.healthScore));
  });

  it('computes today daily intake totals and caps percentages at 100', () => {
    const totals = computeTodayIntakeTotals(
      [
        {
          id: '1',
          productId: 'a',
          productName: 'Noodles',
          brand: 'Test',
          servings: 1,
          calories: 335,
          sugarG: 15,
          sodiumMg: 1200,
          loggedAt: '2026-12-13T10:00:00.000Z',
          dateKey: '2026-12-13',
        },
        {
          id: '2',
          productId: 'b',
          productName: 'Cola',
          brand: 'Test',
          servings: 1,
          calories: 140,
          sugarG: 20,
          sodiumMg: 40,
          loggedAt: '2026-12-13T12:00:00.000Z',
          dateKey: '2026-12-13',
        },
      ],
      '2026-12-13'
    );
    assert.equal(totals.calories, 475);
    assert.equal(totals.sugarG, 35);
    assert.equal(totals.sugarPct, 100);
    assert.equal(totals.sodiumMg, 1240);
  });

  it('assigns confidence levels and FSSAI/WHO reference tags', () => {
    const noodles = MOCK_PRODUCTS.find((p) =>
      p.ingredients.some((i) => i.safetyLevel === 'harmful')
    )!;
    const conf = computeAnalysisConfidence(noodles);
    assert.equal(conf.level, 'High');

    const harmfulIng = noodles.ingredients.find((i) => i.safetyLevel === 'harmful')!;
    const tags = getIngredientReferenceTags(harmfulIng);
    assert.ok(tags.includes('FSSAI') && tags.includes('WHO'));
  });

  it('parses global voice commands across EN, HI, and MR', () => {
    assert.equal(parseVoiceCommandRoute('open scan page'), '/scan');
    assert.equal(parseVoiceCommandRoute('go to compare'), '/compare');
    assert.equal(parseVoiceCommandRoute('ask ai'), '/ask');
    assert.equal(parseVoiceCommandRoute('इतिहास दिखाओ'), '/history');
    assert.equal(parseVoiceCommandRoute('डॅशबोर्ड उघडा'), '/dashboard');
    assert.equal(parseVoiceCommandRoute('unrelated gibberish'), null);
  });
});
