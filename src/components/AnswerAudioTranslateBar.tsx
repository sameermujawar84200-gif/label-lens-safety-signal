import {
  AlertCircle,
  Check,
  Copy,
  Info,
  Languages,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  GeminiServiceError,
  generateGeminiTtsAudio,
  translateAnswerText,
} from '../services/gemini';
import { SupportedLanguage } from '../types/ingredient';
import {
  detectTextLanguage,
  getCachedAnswerTranslation,
  setCachedAnswerTranslation,
  stripMarkdownForSpeech,
} from '../utils/chatContext';
import {
  selectFemaleSpeechVoice,
  splitSummaryIntoSentences,
} from '../utils/spokenVoice';
import { getSpeechRecognitionLocale } from '../utils/voiceLogic';
import { MarkdownMessage } from './MarkdownMessage';

type PlaybackSpeed = 0.75 | 1 | 1.25;

interface AnswerAudioTranslateBarProps {
  messageId: string;
  text: string;
  defaultListenLang?: SupportedLanguage;
  cachedTranslations?: Partial<Record<SupportedLanguage, string>>;
  onTranslated?: (lang: SupportedLanguage, translatedText: string) => void;
  compact?: boolean;
}

const STOP_SPEECH_EVENT = 'labelsense:stop-speech';

const TRANSLATE_BUTTONS: Array<{ code: SupportedLanguage; labelKey: string }> = [
  { code: 'hi', labelKey: 'chatLang.translateHiBtn' },
  { code: 'mr', labelKey: 'chatLang.translateMrBtn' },
  { code: 'en', labelKey: 'chatLang.translateEnBtn' },
];

export function AnswerAudioTranslateBar({
  messageId,
  text,
  defaultListenLang,
  cachedTranslations,
  onTranslated,
  compact = false,
}: AnswerAudioTranslateBarProps) {
  const { t } = useTranslation();
  const detectedSourceLang = useMemo(() => detectTextLanguage(text), [text]);

  const [listenLang, setListenLang] = useState<SupportedLanguage>(
    defaultListenLang || detectedSourceLang
  );
  const [userPickedListenLang, setUserPickedListenLang] = useState(false);

  const [speed, setSpeed] = useState<PlaybackSpeed>(1);
  const [copied, setCopied] = useState(false);

  const [localTranslations, setLocalTranslations] = useState<
    Partial<Record<SupportedLanguage, string>>
  >(() => cachedTranslations || {});
  const [activeTranslationLang, setActiveTranslationLang] =
    useState<SupportedLanguage | null>(null);
  const [translatingLang, setTranslatingLang] = useState<SupportedLanguage | null>(null);
  const [translateError, setTranslateError] = useState<{
    lang: SupportedLanguage;
    message: string;
  } | null>(null);

  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speechStatus, setSpeechStatus] = useState<
    'idle' | 'preparing' | 'playing' | 'paused'
  >('idle');
  const [usingCloudTts, setUsingCloudTts] = useState(false);
  const [showWindowsTip, setShowWindowsTip] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const playTokenRef = useRef(0);
  const speedRef = useRef<PlaybackSpeed>(speed);
  speedRef.current = speed;

  useEffect(() => {
    if (!userPickedListenLang) {
      setListenLang(defaultListenLang || detectedSourceLang);
    }
  }, [defaultListenLang, detectedSourceLang, userPickedListenLang]);

  useEffect(() => {
    if (!cachedTranslations) return;
    setLocalTranslations((prev) => ({ ...cachedTranslations, ...prev }));
  }, [cachedTranslations]);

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

  const stopOwnPlayback = useCallback((cancelBrowserSynth = true) => {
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
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      } catch {
        // Ignore audio cleanup errors
      }
      audioRef.current = null;
    }
    setSpeechStatus('idle');
    setUsingCloudTts(false);
  }, []);

  useEffect(() => {
    const handleGlobalStop = (evt: Event) => {
      const detail = (evt as CustomEvent<{ sourceId?: string }>).detail;
      if (detail?.sourceId !== messageId) {
        stopOwnPlayback(false);
      }
    };
    window.addEventListener(STOP_SPEECH_EVENT, handleGlobalStop);
    return () => {
      window.removeEventListener(STOP_SPEECH_EVENT, handleGlobalStop);
      stopOwnPlayback(false);
    };
  }, [messageId, stopOwnPlayback]);

  const voiceSelection = useMemo(
    () => selectFemaleSpeechVoice(voices, listenLang),
    [voices, listenLang]
  );

  const resolveTranslation = useCallback(
    async (targetLang: SupportedLanguage): Promise<string> => {
      const inState = localTranslations[targetLang] || cachedTranslations?.[targetLang];
      if (inState) {
        return inState;
      }
      const inStorage = getCachedAnswerTranslation(text, targetLang);
      if (inStorage) {
        setLocalTranslations((prev) => ({ ...prev, [targetLang]: inStorage }));
        onTranslated?.(targetLang, inStorage);
        return inStorage;
      }

      // If translating to English and source has no Devanagari characters, reuse directly without API call
      if (targetLang === 'en' && !/[\u0900-\u097F]/.test(text)) {
        return text;
      }

      const res = await translateAnswerText(text, targetLang);
      setCachedAnswerTranslation(text, targetLang, res.translatedText);
      setLocalTranslations((prev) => ({ ...prev, [targetLang]: res.translatedText }));
      onTranslated?.(targetLang, res.translatedText);
      return res.translatedText;
    },
    [cachedTranslations, localTranslations, onTranslated, text]
  );

  const handleTranslateClick = async (targetLang: SupportedLanguage) => {
    if (translatingLang) return;
    setTranslateError(null);

    if (activeTranslationLang === targetLang) {
      setActiveTranslationLang(null);
      return;
    }

    const existing =
      localTranslations[targetLang] ||
      cachedTranslations?.[targetLang] ||
      getCachedAnswerTranslation(text, targetLang);

    if (existing) {
      setLocalTranslations((prev) => ({ ...prev, [targetLang]: existing }));
      setActiveTranslationLang(targetLang);
      return;
    }

    setTranslatingLang(targetLang);
    try {
      const translated = await resolveTranslation(targetLang);
      setLocalTranslations((prev) => ({ ...prev, [targetLang]: translated }));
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

  const speakBrowserSentences = useCallback(
    (
      sentences: string[],
      idx: number,
      targetLang: SupportedLanguage,
      selectedVoice: SpeechSynthesisVoice | null,
      token: number
    ) => {
      if (
        playTokenRef.current !== token ||
        typeof window === 'undefined' ||
        !('speechSynthesis' in window)
      ) {
        return;
      }
      if (idx >= sentences.length) {
        setSpeechStatus('idle');
        return;
      }

      try {
        const utterance = new SpeechSynthesisUtterance(sentences[idx]);
        utterance.lang = getSpeechRecognitionLocale(targetLang);
        if (selectedVoice) {
          utterance.voice = selectedVoice;
        }
        utterance.rate = speedRef.current;
        utterance.pitch = 1.04;
        utterance.onend = () => {
          if (playTokenRef.current !== token) return;
          speakBrowserSentences(sentences, idx + 1, targetLang, selectedVoice, token);
        };
        utterance.onerror = () => {
          if (playTokenRef.current !== token) return;
          setSpeechStatus('idle');
          setSpeechError(t('chatLang.voiceError'));
        };
        window.speechSynthesis.speak(utterance);
      } catch {
        setSpeechStatus('idle');
        setSpeechError(t('chatLang.voiceError'));
      }
    },
    [t]
  );

  const handleListen = async () => {
    setSpeechError(null);

    if (speechStatus === 'paused') {
      if (usingCloudTts && audioRef.current) {
        audioRef.current.playbackRate = speedRef.current;
        void audioRef.current.play();
        setSpeechStatus('playing');
        return;
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.resume();
          setSpeechStatus('playing');
          return;
        } catch {
          // Restart below if resume fails
        }
      }
    }

    window.dispatchEvent(
      new CustomEvent(STOP_SPEECH_EVENT, { detail: { sourceId: messageId } })
    );
    stopOwnPlayback(true);
    const token = ++playTokenRef.current;

    setSpeechStatus('preparing');
    let textForSpeech = text;

    const needsTranslation =
      listenLang !== detectedSourceLang ||
      (listenLang === 'mr' && !localTranslations.mr && detectedSourceLang !== 'mr');

    if (needsTranslation) {
      try {
        textForSpeech = await resolveTranslation(listenLang);
        if (playTokenRef.current !== token) return;
      } catch (err) {
        if (playTokenRef.current !== token) return;
        setSpeechStatus('idle');
        setSpeechError(
          err instanceof GeminiServiceError && err.message
            ? err.message
            : t('chatLang.translateError')
        );
        return;
      }
    }

    const cleanSpeechText = stripMarkdownForSpeech(textForSpeech);
    if (!cleanSpeechText) {
      setSpeechStatus('idle');
      return;
    }

    const currentSelection = selectFemaleSpeechVoice(voices, listenLang);
    const hasBrowserSpeech =
      typeof window !== 'undefined' && 'speechSynthesis' in window;
    const isOnline = typeof navigator === 'undefined' || navigator.onLine;
    setShowWindowsTip(currentSelection.showWindowsTip || currentSelection.requiresCloudFallback);

    if (currentSelection.requiresCloudFallback || !hasBrowserSpeech) {
      if (!isOnline) {
        if (hasBrowserSpeech && currentSelection.voice) {
          setUsingCloudTts(false);
          setSpeechStatus('playing');
          speakBrowserSentences(
            splitSummaryIntoSentences(cleanSpeechText),
            0,
            listenLang,
            currentSelection.voice,
            token
          );
          return;
        }
        setSpeechStatus('idle');
        setSpeechError(t('chatLang.voiceError'));
        return;
      }

      try {
        setUsingCloudTts(true);
        const { audioBase64, mimeType } = await generateGeminiTtsAudio(
          cleanSpeechText,
          listenLang
        );
        if (playTokenRef.current !== token) return;

        const audio = new Audio(`data:${mimeType};base64,${audioBase64}`);
        audio.playbackRate = speedRef.current;
        audioRef.current = audio;

        audio.onended = () => {
          if (playTokenRef.current !== token) return;
          setSpeechStatus('idle');
        };
        audio.onerror = () => {
          if (playTokenRef.current !== token) return;
          setSpeechStatus('idle');
          setSpeechError(t('chatLang.voiceError'));
        };

        setSpeechStatus('playing');
        await audio.play();
        return;
      } catch (err) {
        if (playTokenRef.current !== token) return;
        setUsingCloudTts(false);
        if (hasBrowserSpeech && currentSelection.voice) {
          setSpeechStatus('playing');
          speakBrowserSentences(
            splitSummaryIntoSentences(cleanSpeechText),
            0,
            listenLang,
            currentSelection.voice,
            token
          );
          return;
        }
        setSpeechStatus('idle');
        setSpeechError(
          err instanceof GeminiServiceError && err.message
            ? err.message
            : t('chatLang.voiceError')
        );
        return;
      }
    }

    setUsingCloudTts(false);
    setSpeechStatus('playing');
    speakBrowserSentences(
      splitSummaryIntoSentences(cleanSpeechText),
      0,
      listenLang,
      currentSelection.voice,
      token
    );
  };

  const handlePause = () => {
    if (speechStatus !== 'playing') return;
    if (usingCloudTts && audioRef.current) {
      audioRef.current.pause();
      setSpeechStatus('paused');
      return;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.pause();
        setSpeechStatus('paused');
      } catch {
        stopOwnPlayback(true);
      }
    }
  };

  const handleSpeedChange = (nextSpeed: PlaybackSpeed) => {
    setSpeed(nextSpeed);
    if (audioRef.current) {
      audioRef.current.playbackRate = nextSpeed;
    }
  };

  const handleCopy = async () => {
    const displayedText =
      (activeTranslationLang && localTranslations[activeTranslationLang]) || text;
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(displayedText);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok && typeof document !== 'undefined') {
      try {
        const el = document.createElement('textarea');
        el.value = displayedText;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        ok = document.execCommand('copy');
        document.body.removeChild(el);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const activeTranslationText = activeTranslationLang
    ? localTranslations[activeTranslationLang] ||
      cachedTranslations?.[activeTranslationLang] ||
      null
    : null;

  const translationHeading =
    activeTranslationLang === 'hi'
      ? t('chatLang.translationHeadingHi')
      : activeTranslationLang === 'mr'
        ? t('chatLang.translationHeadingMr')
        : t('chatLang.translationHeadingEn');

  return (
    <div
      className={`mt-1.5 space-y-2 ${compact ? 'max-w-[92%]' : 'max-w-[92%] sm:max-w-[85%]'}`}
      data-testid={`answer-controls-${messageId}`}
    >
      {/* Inline Translation Output (shown below AI answer) */}
      {activeTranslationLang && activeTranslationText && (
        <div
          data-testid={`translated-answer-${messageId}-${activeTranslationLang}`}
          className="rounded-xl border border-emerald-200/80 bg-emerald-50/55 px-3.5 py-2.5 text-slate-800 dark:border-emerald-900/70 dark:bg-emerald-950/30 dark:text-slate-100"
        >
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-safe-foreground">
              <Languages className="h-3 w-3" aria-hidden="true" />
              <span>{translationHeading}</span>
            </span>
            <button
              type="button"
              onClick={() => setActiveTranslationLang(null)}
              className="cursor-pointer rounded px-1.5 py-0.5 text-[11px] font-medium text-slate-500 hover:bg-white/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              {t('chatLang.hideTranslationBtn')}
            </button>
          </div>
          <MarkdownMessage text={activeTranslationText} />
        </div>
      )}

      {/* Action Row: Copy + Inline Translate Buttons + Listen Controls */}
      <div className="flex flex-wrap items-center gap-1.5 pl-0.5">
        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label={copied ? t('chat.copiedBtn') : t('chat.copyBtn')}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          {copied ? (
            <Check className="h-3 w-3 text-safe" aria-hidden="true" />
          ) : (
            <Copy className="h-3 w-3" aria-hidden="true" />
          )}
          <span>{copied ? t('chat.copiedBtn') : t('chat.copyBtn')}</span>
        </button>

        {/* Per-answer quick translate buttons */}
        <div className="flex flex-wrap items-center gap-1 border-l border-slate-200 pl-1.5 dark:border-slate-700">
          {TRANSLATE_BUTTONS.map((btn) => {
            const isActive = activeTranslationLang === btn.code;
            const isTranslatingThis = translatingLang === btn.code;
            return (
              <button
                key={btn.code}
                type="button"
                disabled={Boolean(translatingLang)}
                onClick={() => void handleTranslateClick(btn.code)}
                data-testid={`translate-btn-${btn.code}-${messageId}`}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition-colors disabled:opacity-50 ${
                  isActive
                    ? 'border-primary/40 bg-safe-soft text-safe-foreground'
                    : 'border-border bg-card text-foreground/80 hover:border-primary/40 hover:text-primary'
                }`}
              >
                {isTranslatingThis && (
                  <Loader2 className="h-2.5 w-2.5 animate-spin" aria-hidden="true" />
                )}
                <span>{t(btn.labelKey)}</span>
              </button>
            );
          })}
        </div>

        {/* Listen Button + Language Dropdown + Pause/Stop + Speed */}
        <div className="flex flex-wrap items-center gap-1 border-l border-slate-200 pl-1.5 dark:border-slate-700">
          {speechStatus === 'playing' ? (
            <button
              type="button"
              onClick={handlePause}
              data-testid={`listen-pause-btn-${messageId}`}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-safe-soft px-2 py-0.5 text-[11px] font-semibold text-safe-foreground ring-1 ring-primary/30"
            >
              <Pause className="h-3 w-3" aria-hidden="true" />
              <span>{t('chatLang.pauseBtn')}</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={speechStatus === 'preparing'}
              onClick={() => void handleListen()}
              data-testid={`listen-btn-${messageId}`}
              className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold transition-colors disabled:opacity-60 ${
                speechStatus === 'paused'
                  ? 'bg-safe-soft text-safe-foreground ring-1 ring-primary/30'
                  : 'text-foreground/80 hover:bg-muted hover:text-foreground'
              }`}
            >
              {speechStatus === 'preparing' ? (
                <Loader2 className="h-3 w-3 animate-spin text-primary" aria-hidden="true" />
              ) : speechStatus === 'paused' ? (
                <Play className="h-3 w-3 fill-current" aria-hidden="true" />
              ) : (
                <Volume2 className="h-3 w-3 text-primary" aria-hidden="true" />
              )}
              <span>
                {speechStatus === 'preparing'
                  ? t('chatLang.loadingVoiceLabel')
                  : speechStatus === 'paused'
                    ? t('chatLang.resumeBtn')
                    : t('chatLang.listenBtn')}
              </span>
            </button>
          )}

          {(speechStatus === 'playing' || speechStatus === 'paused') && (
            <button
              type="button"
              onClick={() => stopOwnPlayback(true)}
              data-testid={`listen-stop-btn-${messageId}`}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border bg-card px-2 py-0.5 text-[11px] font-semibold text-foreground/85 hover:bg-muted"
            >
              <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
              <span>{t('chatLang.stopBtn')}</span>
            </button>
          )}

          <select
            aria-label={t('chatLang.listenInLabel')}
            value={listenLang}
            onChange={(e) => {
              const next = e.target.value as SupportedLanguage;
              setUserPickedListenLang(true);
              setListenLang(next);
              if (speechStatus !== 'idle') {
                stopOwnPlayback(true);
              }
            }}
            data-testid={`listen-lang-select-${messageId}`}
            className="h-6 cursor-pointer rounded-lg border border-border bg-card px-1.5 text-[11px] font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <option value="en">{t('chatLang.enOption')}</option>
            <option value="hi">{t('chatLang.hiOption')}</option>
            <option value="mr">{t('chatLang.mrOption')}</option>
          </select>

          <div
            role="group"
            aria-label={t('chatLang.speedLabel')}
            className="inline-flex items-center rounded-lg border border-border bg-card p-0.5"
          >
            {([0.75, 1, 1.25] as PlaybackSpeed[]).map((spd) => (
              <button
                key={spd}
                type="button"
                aria-pressed={speed === spd}
                onClick={() => handleSpeedChange(spd)}
                className={`cursor-pointer rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold transition-colors ${
                  speed === spd
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Female voice active / Windows voice pack tip */}
      {(speechStatus === 'playing' || speechStatus === 'paused') && (
        <div className="space-y-1 pl-1 text-[11px] text-slate-500 dark:text-slate-400">
          <p className="inline-flex items-center gap-1.5">
            <Volume2 className="h-3 w-3 text-primary" aria-hidden="true" />
            <span>
              {usingCloudTts || voiceSelection.requiresCloudFallback
                ? t('chatLang.cloudVoiceFallback')
                : voiceSelection.voice
                  ? t('chatLang.femaleVoiceActive', { voice: voiceSelection.voice.name })
                  : t('chatLang.femaleVoiceActive', { voice: 'Default Female' })}
            </span>
          </p>
          {showWindowsTip && (
            <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
              <Info className="mt-0.5 h-3 w-3 shrink-0 text-primary" aria-hidden="true" />
              <span>{t('chatLang.windowsVoiceTip')}</span>
            </p>
          )}
        </div>
      )}

      {/* Specific Translation Error + Retry */}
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
            onClick={() => void handleTranslateClick(translateError.lang)}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white px-2 py-1 font-semibold text-red-800 ring-1 ring-red-200 hover:bg-red-50 dark:bg-red-950 dark:text-red-100 dark:ring-red-800"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>{t('chatLang.retryBtn')}</span>
          </button>
        </div>
      )}

      {/* Specific Speech / TTS Error + Retry */}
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
            onClick={() => void handleListen()}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-white px-2 py-1 font-semibold text-red-800 ring-1 ring-red-200 hover:bg-red-50 dark:bg-red-950 dark:text-red-100 dark:ring-red-800"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>{t('chatLang.retryBtn')}</span>
          </button>
        </div>
      )}
    </div>
  );
}
