import {
  AlertCircle,
  Info,
  Languages,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  GeminiServiceError,
  generateGeminiTtsAudio,
  generateSpokenSummary,
  translateAnswerText,
} from '../services/gemini';
import {
  ChatAnswerLanguage,
  ProductAnalysis,
  SpokenSummaryData,
  SupportedLanguage,
} from '../types/ingredient';
import {
  detectTextLanguage,
  getCachedAnswerTranslation,
  getStoredAnswerLanguage,
  setCachedAnswerTranslation,
  setStoredAnswerLanguage,
  stripMarkdownForSpeech,
} from '../utils/chatContext';
import {
  buildOfflineCompareSpokenSummary,
  buildOfflineProductSpokenSummary,
  getCachedSpokenSummary,
  selectFemaleSpeechVoice,
  setCachedSpokenSummary,
  splitSummaryIntoSentences,
} from '../utils/spokenVoice';
import { getSpeechRecognitionLocale } from '../utils/voiceLogic';
import { AiGirlAvatar } from './AiGirlAvatar';
import { Button, Card } from './ui';

interface SpokenSummaryCardProps {
  mode: 'result' | 'compare';
  product?: ProductAnalysis;
  products?: ProductAnalysis[];
  score?: number;
  allergens?: string[];
}

type PlaybackSpeed = 0.75 | 1 | 1.25;

export function SpokenSummaryCard({
  mode,
  product,
  products,
  score,
  allergens = [],
}: SpokenSummaryCardProps) {
  const { t, i18n } = useTranslation();
  const appLang = (i18n.language?.slice(0, 2) || 'en') as SupportedLanguage;

  const [summaryLangPref, setSummaryLangPref] = useState<ChatAnswerLanguage>(() =>
    getStoredAnswerLanguage('labelsense_summary_lang_v1', 'auto')
  );
  const speechLang: SupportedLanguage =
    summaryLangPref === 'auto' ? appLang : summaryLangPref;

  const [listenLang, setListenLang] = useState<SupportedLanguage>(speechLang);
  const [userPickedListenLang, setUserPickedListenLang] = useState(false);

  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [summaryData, setSummaryData] = useState<SpokenSummaryData | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

  const [translations, setTranslations] = useState<
    Partial<Record<SupportedLanguage, string>>
  >({});
  const [activeTranslationLang, setActiveTranslationLang] =
    useState<SupportedLanguage | null>(null);
  const [translatingLang, setTranslatingLang] = useState<SupportedLanguage | null>(null);
  const [translateError, setTranslateError] = useState<{
    lang: SupportedLanguage;
    message: string;
  } | null>(null);

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [activeSentenceIdx, setActiveSentenceIdx] = useState<number>(-1);
  const [usingCloudAudio, setUsingCloudAudio] = useState(false);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const playTokenRef = useRef(0);
  const speedRef = useRef<PlaybackSpeed>(speed);
  speedRef.current = speed;

  const latestPropsRef = useRef({
    mode,
    product,
    products,
    score,
    allergens,
  });
  latestPropsRef.current = { mode, product, products, score, allergens };

  useEffect(() => {
    if (!userPickedListenLang) {
      setListenLang(speechLang);
    }
  }, [speechLang, userPickedListenLang]);

  const handleSummaryLangChange = (next: ChatAnswerLanguage) => {
    setSummaryLangPref(next);
    setStoredAnswerLanguage('labelsense_summary_lang_v1', next);
    setActiveTranslationLang(null);
    setTranslateError(null);
  };

  // Load browser speechSynthesis voices
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const syncVoices = () => {
      try {
        setVoices(window.speechSynthesis.getVoices() || []);
      } catch {
        setVoices([]);
      }
    };
    syncVoices();
    const synth = window.speechSynthesis;
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', syncVoices);
      return () => synth.removeEventListener('voiceschanged', syncVoices);
    }
    return undefined;
  }, []);

  const voiceSelection = useMemo(
    () => selectFemaleSpeechVoice(voices, listenLang),
    [voices, listenLang]
  );

  const allergensKey = [...allergens].sort().join(',');
  const compareIdsKey = (products ?? []).map((p) => `${p.id}:${p.healthScore}`).join('|');

  const cacheKey = useMemo(() => {
    if (mode === 'compare') {
      return `compare::${compareIdsKey}::${speechLang}`;
    }
    return `result::${product?.id ?? 'none'}::${score ?? product?.healthScore ?? 0}::${allergensKey}::${speechLang}`;
  }, [mode, compareIdsKey, product?.id, product?.healthScore, score, allergensKey, speechLang]);

  const stopPlayback = useCallback((cancelBrowserSynth = true) => {
    playTokenRef.current += 1;
    if (
      cancelBrowserSynth &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window
    ) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore headless speech errors
      }
    }
    if (audioElRef.current) {
      try {
        audioElRef.current.pause();
        audioElRef.current.currentTime = 0;
      } catch {
        // Ignore
      }
      audioElRef.current = null;
    }
    setIsSpeaking(false);
    setIsPaused(false);
    setActiveSentenceIdx(-1);
    setUsingCloudAudio(false);
    setLoadingAudio(false);
  }, []);

  useEffect(() => {
    const onGlobalStop = (evt: Event) => {
      const detail = (evt as CustomEvent<{ sourceId?: string }>).detail;
      if (detail?.sourceId !== 'spoken-summary-card') {
        stopPlayback(false);
      }
    };
    window.addEventListener('labelsense:stop-speech', onGlobalStop);
    return () => {
      window.removeEventListener('labelsense:stop-speech', onGlobalStop);
      stopPlayback(false);
    };
  }, [stopPlayback]);

  // Load cached or offline summary immediately when cacheKey changes; generate AI summary once per key if online
  const loadOrGenerateSummary = useCallback(
    async (forceRefresh = false) => {
      const {
        mode: curMode,
        product: curProduct,
        products: curProducts,
        score: curScore,
        allergens: curAllergens,
      } = latestPropsRef.current;

      stopPlayback(true);
      setFallbackNotice(null);
      setSpeechError(null);
      setTranslateError(null);
      setActiveTranslationLang(null);
      setTranslations({});

      if (!forceRefresh) {
        const cached = getCachedSpokenSummary(cacheKey);
        if (cached) {
          setSummaryData(cached);
          return;
        }
      }

      const offlineFallback =
        curMode === 'compare'
          ? buildOfflineCompareSpokenSummary({
              products: curProducts ?? [],
              language: speechLang,
            })
          : curProduct
            ? buildOfflineProductSpokenSummary({
                product: curProduct,
                score: curScore ?? curProduct.healthScore,
                allergens: curAllergens,
                language: speechLang,
              })
            : null;

      if (offlineFallback) {
        setSummaryData(offlineFallback);
      }

      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        return;
      }
      if (curMode === 'result' && !curProduct) return;
      if (curMode === 'compare' && (!curProducts || curProducts.length < 2)) return;

      setLoadingSummary(true);
      try {
        const res = await generateSpokenSummary({
          mode: curMode,
          product: curProduct,
          products: curProducts,
          score: curScore,
          allergens: curAllergens,
          language: speechLang,
          forceRefresh,
        });
        if (res.source === 'fallback') {
          if (forceRefresh) {
            setFallbackNotice(t('summaryCard.errorFallback'));
          }
        } else {
          const fresh: SpokenSummaryData = {
            summary: res.summary,
            sentences:
              res.sentences.length > 0 ? res.sentences : splitSummaryIntoSentences(res.summary),
            language: speechLang,
            cachedAt: new Date().toISOString(),
            source: 'gemini',
          };
          setCachedSpokenSummary(cacheKey, fresh);
          setSummaryData(fresh);
        }
      } catch {
        if (forceRefresh) {
          setFallbackNotice(t('summaryCard.errorFallback'));
        }
      } finally {
        setLoadingSummary(false);
      }
    },
    [cacheKey, speechLang, stopPlayback, t]
  );

  useEffect(() => {
    void loadOrGenerateSummary(false);
  }, [loadOrGenerateSummary]);

  const resolveSummaryTranslation = useCallback(
    async (targetLang: SupportedLanguage): Promise<string> => {
      const sourceText = summaryData?.summary || '';
      if (!sourceText) return '';

      if (translations[targetLang]) {
        return translations[targetLang]!;
      }
      const cached = getCachedAnswerTranslation(sourceText, targetLang);
      if (cached) {
        setTranslations((prev) => ({ ...prev, [targetLang]: cached }));
        return cached;
      }
      if (targetLang === 'en' && !/[\u0900-\u097F]/.test(sourceText)) {
        return sourceText;
      }

      const res = await translateAnswerText(sourceText, targetLang);
      setCachedAnswerTranslation(sourceText, targetLang, res.translatedText);
      setTranslations((prev) => ({ ...prev, [targetLang]: res.translatedText }));
      return res.translatedText;
    },
    [summaryData?.summary, translations]
  );

  const handleTranslateSummary = async (targetLang: SupportedLanguage) => {
    if (!summaryData?.summary || translatingLang) return;
    setTranslateError(null);

    if (activeTranslationLang === targetLang) {
      setActiveTranslationLang(null);
      return;
    }

    const cached =
      translations[targetLang] ||
      getCachedAnswerTranslation(summaryData.summary, targetLang);
    if (cached) {
      setTranslations((prev) => ({ ...prev, [targetLang]: cached }));
      setActiveTranslationLang(targetLang);
      return;
    }

    setTranslatingLang(targetLang);
    try {
      await resolveSummaryTranslation(targetLang);
      setActiveTranslationLang(targetLang);
    } catch (err) {
      const message =
        err instanceof GeminiServiceError && err.message
          ? err.message
          : t('chatLang.translateError');
      setTranslateError({ lang: targetLang, message });
    } finally {
      setTranslatingLang(null);
    }
  };

  const speakWithBrowserSentences = useCallback(
    (
      sentences: string[],
      startIndex: number,
      targetLang: SupportedLanguage,
      chosenVoice: SpeechSynthesisVoice | null,
      highlightOriginal: boolean,
      token: number
    ) => {
      if (
        playTokenRef.current !== token ||
        typeof window === 'undefined' ||
        !('speechSynthesis' in window)
      ) {
        return;
      }

      if (startIndex >= sentences.length) {
        setIsSpeaking(false);
        setIsPaused(false);
        setActiveSentenceIdx(-1);
        return;
      }

      if (highlightOriginal) {
        setActiveSentenceIdx(startIndex);
      }

      try {
        const utterance = new SpeechSynthesisUtterance(sentences[startIndex]);
        utterance.lang = getSpeechRecognitionLocale(targetLang);
        if (chosenVoice) {
          utterance.voice = chosenVoice;
        }
        utterance.rate = speedRef.current;
        utterance.pitch = 1.05;

        utterance.onend = () => {
          if (playTokenRef.current !== token) return;
          speakWithBrowserSentences(
            sentences,
            startIndex + 1,
            targetLang,
            chosenVoice,
            highlightOriginal,
            token
          );
        };
        utterance.onerror = () => {
          if (playTokenRef.current !== token) return;
          setIsSpeaking(false);
          setIsPaused(false);
          setActiveSentenceIdx(-1);
          setSpeechError(t('chatLang.voiceError'));
        };

        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
        setIsPaused(false);
        setActiveSentenceIdx(-1);
        setSpeechError(t('summaryCard.noVoiceFallback'));
      }
    },
    [t]
  );

  const playWithCloudTts = useCallback(
    async (
      cleanText: string,
      sentences: string[],
      targetLang: SupportedLanguage,
      chosenVoice: SpeechSynthesisVoice | null,
      highlightOriginal: boolean,
      token: number
    ) => {
      setLoadingAudio(true);
      setUsingCloudAudio(true);
      setFallbackNotice(null);
      setSpeechError(null);
      try {
        const { audioBase64, mimeType } = await generateGeminiTtsAudio(cleanText, targetLang);
        if (playTokenRef.current !== token) return;

        const audio = new Audio(`data:${mimeType};base64,${audioBase64}`);
        audio.playbackRate = speedRef.current;
        audioElRef.current = audio;

        const charThresholds: number[] = [];
        let acc = 0;
        const totalChars = Math.max(1, sentences.reduce((sum, s) => sum + s.length, 0));
        for (const s of sentences) {
          acc += s.length;
          charThresholds.push(acc / totalChars);
        }

        audio.ontimeupdate = () => {
          if (!highlightOriginal || playTokenRef.current !== token || !audio.duration) return;
          const progress = audio.currentTime / audio.duration;
          const idx = charThresholds.findIndex((th) => progress <= th);
          setActiveSentenceIdx(idx === -1 ? sentences.length - 1 : idx);
        };
        audio.onended = () => {
          if (playTokenRef.current !== token) return;
          setIsSpeaking(false);
          setIsPaused(false);
          setActiveSentenceIdx(-1);
        };
        audio.onerror = () => {
          if (playTokenRef.current !== token) return;
          setUsingCloudAudio(false);
          if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            speakWithBrowserSentences(
              sentences,
              0,
              targetLang,
              chosenVoice,
              highlightOriginal,
              token
            );
          } else {
            setIsSpeaking(false);
            setSpeechError(t('chatLang.voiceError'));
          }
        };

        setLoadingAudio(false);
        setIsSpeaking(true);
        setIsPaused(false);
        if (highlightOriginal) setActiveSentenceIdx(0);
        await audio.play();
      } catch (err) {
        if (playTokenRef.current !== token) return;
        setLoadingAudio(false);
        setUsingCloudAudio(false);
        if (typeof window !== 'undefined' && 'speechSynthesis' in window && chosenVoice) {
          setIsSpeaking(true);
          setIsPaused(false);
          speakWithBrowserSentences(
            sentences,
            0,
            targetLang,
            chosenVoice,
            highlightOriginal,
            token
          );
        } else {
          setIsSpeaking(false);
          const msg =
            err instanceof GeminiServiceError && err.message
              ? err.message
              : t('chatLang.voiceError');
          setSpeechError(msg);
        }
      }
    },
    [speakWithBrowserSentences, t]
  );

  const handlePlayOrResume = async () => {
    if (!summaryData || !summaryData.sentences.length) return;
    setSpeechError(null);

    if (isSpeaking && isPaused) {
      if (usingCloudAudio && audioElRef.current) {
        audioElRef.current.playbackRate = speed;
        void audioElRef.current.play();
        setIsPaused(false);
        return;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.resume();
          setIsPaused(false);
          return;
        } catch {
          // Fall through to restart
        }
      }
    }

    window.dispatchEvent(
      new CustomEvent('labelsense:stop-speech', {
        detail: { sourceId: 'spoken-summary-card' },
      })
    );
    stopPlayback(true);
    const token = ++playTokenRef.current;

    const detectedSourceLang = detectTextLanguage(summaryData.summary, speechLang);
    let textToSpeak = summaryData.summary;
    const needsTranslation = listenLang !== detectedSourceLang;

    if (needsTranslation) {
      setLoadingAudio(true);
      try {
        textToSpeak = await resolveSummaryTranslation(listenLang);
        if (playTokenRef.current !== token) return;
      } catch (err) {
        if (playTokenRef.current !== token) return;
        setLoadingAudio(false);
        const msg =
          err instanceof GeminiServiceError && err.message
            ? err.message
            : t('chatLang.translateError');
        setSpeechError(msg);
        return;
      }
    }

    const cleanSpeech = stripMarkdownForSpeech(textToSpeak);
    const speakSentences = needsTranslation
      ? splitSummaryIntoSentences(cleanSpeech)
      : summaryData.sentences.map((s) => stripMarkdownForSpeech(s)).filter(Boolean);

    if (!cleanSpeech || speakSentences.length === 0) {
      setLoadingAudio(false);
      return;
    }

    const targetSelection = selectFemaleSpeechVoice(voices, listenLang);
    const hasBrowserSpeech = typeof window !== 'undefined' && 'speechSynthesis' in window;
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    const highlightOriginal = !needsTranslation;

    if (targetSelection.requiresCloudFallback && isOnline) {
      void playWithCloudTts(
        cleanSpeech,
        speakSentences,
        listenLang,
        targetSelection.voice,
        highlightOriginal,
        token
      );
      return;
    }

    setLoadingAudio(false);
    if (hasBrowserSpeech) {
      setUsingCloudAudio(false);
      setIsSpeaking(true);
      setIsPaused(false);
      speakWithBrowserSentences(
        speakSentences,
        0,
        listenLang,
        targetSelection.voice,
        highlightOriginal,
        token
      );
      return;
    }

    if (isOnline) {
      void playWithCloudTts(
        cleanSpeech,
        speakSentences,
        listenLang,
        targetSelection.voice,
        highlightOriginal,
        token
      );
    } else {
      setSpeechError(t('summaryCard.noVoiceFallback'));
    }
  };

  const handlePause = () => {
    if (!isSpeaking || isPaused) return;
    if (usingCloudAudio && audioElRef.current) {
      audioElRef.current.pause();
      setIsPaused(true);
      return;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.pause();
        setIsPaused(true);
      } catch {
        stopPlayback(true);
      }
    }
  };

  const handleSpeedChange = (nextSpeed: PlaybackSpeed) => {
    setSpeed(nextSpeed);
    if (audioElRef.current) {
      audioElRef.current.playbackRate = nextSpeed;
    }
  };

  const sentences = summaryData?.sentences ?? [];

  return (
    <Card
      tone="emerald"
      data-testid="spoken-summary-card"
      className="p-5 sm:p-6"
    >
      <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
        {/* Animated AI Girl Avatar */}
        <div className="flex shrink-0 items-center gap-4 sm:flex-col sm:items-center">
          <AiGirlAvatar isSpeaking={isSpeaking} isPaused={isPaused} />
          <div className="sm:hidden">
            <h2 className="font-display text-base font-bold text-foreground dark:text-emerald-100">
              {t('summaryCard.title')}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {t('summaryCard.subtitle')}
            </p>
          </div>
        </div>

        <div className="min-w-0 flex-1 space-y-4">
          {/* Header & Controls Row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="hidden sm:block">
              <div className="flex flex-wrap items-baseline gap-2">
                <h2 className="font-display text-lg font-bold tracking-tight text-foreground dark:text-emerald-100">
                  {t('summaryCard.title')}
                </h2>
                {summaryData && (
                  <span className="text-xs font-medium text-emerald-700/80 dark:text-emerald-300/80">
                    ·{' '}
                    {summaryData.source === 'gemini'
                      ? t('summaryCard.cachedBadge')
                      : t('summaryCard.offlineBadge')}
                  </span>
                )}
                {loadingSummary && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-primary">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    <span>{t('summaryCard.generatingLabel')}</span>
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                {t('summaryCard.subtitle')}
              </p>
            </div>

            {/* Playback & Language/Speed Controls */}
            <div className="flex flex-wrap items-center gap-2">
              {!isSpeaking || isPaused ? (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={loadingAudio || sentences.length === 0}
                  onClick={() => void handlePlayOrResume()}
                  data-testid="summary-play-btn"
                >
                  {loadingAudio ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                  )}
                  <span>{isPaused ? t('summaryCard.resumeBtn') : t('summaryCard.listenBtn')}</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handlePause}
                  data-testid="summary-pause-btn"
                >
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('summaryCard.pauseBtn')}</span>
                </Button>
              )}

              {isSpeaking && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => stopPlayback(true)}
                  data-testid="summary-stop-btn"
                >
                  <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                  <span>{t('summaryCard.stopBtn')}</span>
                </Button>
              )}

              {/* Listen-in Speech Language Picker */}
              <select
                aria-label={t('chatLang.listenInLabel')}
                value={listenLang}
                onChange={(e) => {
                  const next = e.target.value as SupportedLanguage;
                  setUserPickedListenLang(true);
                  setListenLang(next);
                  if (isSpeaking || isPaused) {
                    stopPlayback(true);
                  }
                }}
                data-testid="summary-listen-lang-select"
                className="h-8 cursor-pointer rounded-xl border border-border bg-card px-2 text-xs font-semibold text-slate-800 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:border-slate-700 dark:bg-[#111A15] dark:text-slate-100"
              >
                <option value="en">{t('chatLang.enOption')}</option>
                <option value="hi">{t('chatLang.hiOption')}</option>
                <option value="mr">{t('chatLang.mrOption')}</option>
              </select>

              {/* Speed Segmented Control */}
              <div
                role="group"
                aria-label={t('summaryCard.speedLabel')}
                className="flex items-center rounded-xl border border-border bg-card p-0.5 dark:border-slate-700 dark:bg-[#111A15]"
              >
                {([0.75, 1, 1.25] as PlaybackSpeed[]).map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    aria-pressed={speed === spd}
                    onClick={() => handleSpeedChange(spd)}
                    className={`cursor-pointer rounded-lg px-2 py-1 font-mono text-[11px] font-semibold transition-colors ${
                      speed === spd
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>

              {/* Summary Generation Language Selector */}
              <select
                aria-label={t('chatLang.answerLangLabel')}
                value={summaryLangPref}
                onChange={(e) => handleSummaryLangChange(e.target.value as ChatAnswerLanguage)}
                data-testid="summary-lang-select"
                className="h-8 cursor-pointer rounded-xl border border-border bg-card px-2.5 text-xs font-semibold text-slate-800 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:border-slate-700 dark:bg-[#111A15] dark:text-slate-100"
              >
                <option value="auto">{t('chatLang.sameAsAppOption')}</option>
                <option value="en">{t('chatLang.enOption')}</option>
                <option value="hi">{t('chatLang.hiOption')}</option>
                <option value="mr">{t('chatLang.mrOption')}</option>
              </select>

              <button
                type="button"
                onClick={() => void loadOrGenerateSummary(true)}
                disabled={loadingSummary}
                aria-label="Refresh spoken summary"
                title="Refresh spoken summary"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-border bg-card text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-[#111A15] dark:text-slate-300"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loadingSummary ? 'animate-spin' : ''}`}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>
            </div>
          </div>

          {/* Captions / Sentence-Highlighted Summary Text */}
          <div
            aria-live="polite"
            data-testid="spoken-summary-text"
            className="border-t border-emerald-200/70 pt-3.5 text-[14.5px] leading-[1.7] text-slate-800 dark:border-emerald-900/60 dark:text-slate-100"
          >
            {sentences.map((sentence, idx) => {
              const highlighted = isSpeaking && idx === activeSentenceIdx;
              return (
                <span
                  key={`${idx}-${sentence.slice(0, 12)}`}
                  data-highlighted={highlighted ? 'true' : 'false'}
                  className={`mr-1.5 inline rounded-md px-1 py-0.5 transition-colors duration-200 ${
                    highlighted
                      ? 'bg-safe-soft font-semibold text-safe-foreground ring-1 ring-primary/35'
                      : ''
                  }`}
                >
                  {sentence}
                </span>
              );
            })}
          </div>

          {/* Inline Translate Buttons for Summary */}
          {summaryData?.summary && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['hi', 'mr', 'en'] as SupportedLanguage[]).map((code) => {
                  const isActive = activeTranslationLang === code;
                  const isTranslatingThis = translatingLang === code;
                  const labelKey =
                    code === 'hi'
                      ? 'chatLang.translateHiBtn'
                      : code === 'mr'
                        ? 'chatLang.translateMrBtn'
                        : 'chatLang.translateEnBtn';
                  return (
                    <button
                      key={code}
                      type="button"
                      disabled={Boolean(translatingLang)}
                      onClick={() => void handleTranslateSummary(code)}
                      data-testid={`summary-translate-btn-${code}`}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                        isActive
                          ? 'border-primary/40 bg-safe-soft text-safe-foreground'
                          : 'border-border bg-card/85 text-foreground/85 hover:border-primary/40 hover:text-primary'
                      }`}
                    >
                      {isTranslatingThis && (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      )}
                      <span>{t(labelKey)}</span>
                    </button>
                  );
                })}
              </div>

              {activeTranslationLang && translations[activeTranslationLang] && (
                <div
                  data-testid={`summary-translated-${activeTranslationLang}`}
                  className="rounded-xl border border-emerald-200/90 bg-white/85 px-3.5 py-2.5 text-[13.5px] leading-relaxed text-slate-800 dark:border-emerald-900/70 dark:bg-[#0B130F]/80 dark:text-slate-100"
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-safe-foreground">
                      <Languages className="h-3 w-3" aria-hidden="true" />
                      <span>
                        {activeTranslationLang === 'hi'
                          ? t('chatLang.translationHeadingHi')
                          : activeTranslationLang === 'mr'
                            ? t('chatLang.translationHeadingMr')
                            : t('chatLang.translationHeadingEn')}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTranslationLang(null)}
                      className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400"
                    >
                      {t('chatLang.hideTranslationBtn')}
                    </button>
                  </div>
                  <p>{translations[activeTranslationLang]}</p>
                </div>
              )}

              {translateError && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50/90 px-3 py-2 text-[11px] text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{translateError.message}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleTranslateSummary(translateError.lang)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white px-2 py-1 font-semibold text-red-800 ring-1 ring-red-200 hover:bg-red-50 dark:bg-red-950 dark:text-red-100"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>{t('chatLang.retryBtn')}</span>
                  </button>
                </div>
              )}

              {speechError && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50/90 px-3 py-2 text-[11px] text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{speechError}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => void handlePlayOrResume()}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white px-2 py-1 font-semibold text-red-800 ring-1 ring-red-200 hover:bg-red-50 dark:bg-red-950 dark:text-red-100"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>{t('chatLang.retryBtn')}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Voice Source & Windows Speech Tip */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <Volume2 className="h-3.5 w-3.5 text-primary dark:text-emerald-400" aria-hidden="true" />
              {usingCloudAudio || voiceSelection.requiresCloudFallback
                ? t('summaryCard.cloudVoiceFallback')
                : voiceSelection.voice
                  ? t('summaryCard.femaleVoiceActive', { voice: voiceSelection.voice.name })
                  : t('summaryCard.femaleVoiceActive', { voice: 'Default Female' })}
            </span>

            {fallbackNotice && (
              <span className="inline-flex items-center gap-2 font-medium text-amber-700 dark:text-amber-300">
                <span>{fallbackNotice}</span>
                <button
                  type="button"
                  onClick={() => void loadOrGenerateSummary(true)}
                  className="underline hover:no-underline"
                >
                  {t('chatLang.retryBtn')}
                </button>
              </span>
            )}
          </div>

          {(voiceSelection.showWindowsTip || usingCloudAudio) && (
            <p className="flex items-start gap-1.5 rounded-xl bg-white/60 px-3 py-2 text-[11px] text-slate-600 dark:bg-[#0B130F]/60 dark:text-slate-400">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary dark:text-emerald-400" aria-hidden="true" />
              <span>{t('chatLang.windowsVoiceTip')}</span>
            </p>
          )}
        </div>
      </div>
    </Card>
  );
}
