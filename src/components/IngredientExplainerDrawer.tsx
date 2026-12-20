import { Send, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useVoiceInput } from '../hooks/useVoiceInput';
import {
  askQuestion,
  explainIngredient,
  GeminiServiceError,
} from '../services/gemini';
import {
  IngredientExplanation,
  ProductIngredient,
  SupportedLanguage,
} from '../types/ingredient';
import { ErrorBanner } from './ErrorBanner';
import { IngredientBadge } from './IngredientBadge';
import { Button, Input, Skeleton } from './ui';
import { VoiceMicButton, VoiceStatusBanner } from './VoiceMicControl';

interface IngredientExplainerDrawerProps {
  ingredient: ProductIngredient | null;
  productName: string;
  unverifiedIngredients?: Array<{ name: string; reason?: string }>;
  onClose: () => void;
}

export function IngredientExplainerDrawer({
  ingredient,
  productName,
  unverifiedIngredients = [],
  onClose,
}: IngredientExplainerDrawerProps) {
  const { t, i18n } = useTranslation();
  const lang = (i18n.language?.slice(0, 2) || 'en') as SupportedLanguage;

  const [loading, setLoading] = useState(false);
  const [explanation, setExplanation] = useState<IngredientExplanation | null>(null);
  const [error, setError] = useState<{ code?: GeminiServiceError['code']; message: string } | null>(
    null
  );

  const [questionInput, setQuestionInput] = useState('');
  const [asking, setAsking] = useState(false);
  const [chatHistory, setChatHistory] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>(
    []
  );
  const questionInputRef = useRef<HTMLInputElement | null>(null);

  const voice = useVoiceInput({
    lang,
    onTranscriptChange: (spoken) => {
      setQuestionInput(spoken);
    },
    onFinalTranscript: (spoken) => {
      setQuestionInput(spoken);
    },
  });

  const loadExplanation = async (target: ProductIngredient) => {
    setLoading(true);
    setError(null);
    setExplanation(null);
    setChatHistory([]);
    try {
      const res = await explainIngredient({
        ingredientName: target.name,
        insNumber: target.insNumber,
        productContext: productName,
        language: lang,
        sourceTag: target.sourceTag,
        sourceReference: target.sourceReference,
        safetyLevel: target.safetyLevel,
        unverifiedReason: target.unverifiedReason,
        unverifiedIngredients,
      });
      setExplanation(res);
    } catch (err) {
      if (err instanceof GeminiServiceError) {
        setError({ code: err.code, message: err.message });
      } else {
        setError({ message: 'Failed to load ingredient explanation.' });
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (ingredient) {
      loadExplanation(ingredient);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ingredient?.id, lang]);

  useEffect(() => {
    if (!ingredient) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ingredient, onClose]);

  const submitQuestion = async (rawQuestion: string) => {
    if (!ingredient) return;
    const q = rawQuestion.trim();
    if (!q || asking) return;

    const nextHistory = [...chatHistory, { role: 'user' as const, text: q }];
    setChatHistory(nextHistory);
    setQuestionInput('');
    setAsking(true);

    try {
      const answer = await askQuestion({
        ingredientName: ingredient.name,
        productContext: productName,
        question: q,
        history: nextHistory,
        language: lang,
        unverifiedIngredients,
        sourceReference: ingredient.sourceReference,
      });
      setChatHistory([...nextHistory, { role: 'assistant', text: answer }]);
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to answer right now. Please retry.';
      setChatHistory([...nextHistory, { role: 'assistant', text: msg }]);
    } finally {
      setAsking(false);
    }
  };

  const handleAsk = async (e: FormEvent) => {
    e.preventDefault();
    await submitQuestion(questionInput);
  };

  return (
    <AnimatePresence>
      {ingredient && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="explainer-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end justify-end bg-slate-950/55 backdrop-blur-xs sm:items-stretch"
        >
          <motion.div
            initial={{ x: 24, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 24, opacity: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="flex h-[88vh] w-full flex-col overflow-hidden rounded-t-[24px] border-t border-border bg-card text-card-foreground shadow-2xl sm:h-full sm:max-w-lg sm:rounded-l-[24px] sm:rounded-tr-none sm:border-l sm:border-t-0"
          >
            <div className="mx-auto mt-2.5 h-1.5 w-12 rounded-full bg-muted-foreground/25 sm:hidden" aria-hidden="true" />
            <div className="flex items-start justify-between gap-4 border-b border-border px-6 py-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 id="explainer-title" className="font-display text-lg font-bold text-foreground">
                    {ingredient.name}
                  </h2>
                  <IngredientBadge level={ingredient.safetyLevel} />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {ingredient.insNumber ? `${ingredient.insNumber} · ` : ''}
                  {ingredient.role}
                </p>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label={t('explainer.closeLabel')}
                className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-[12px] border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              >
                <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              {loading && (
                <div aria-busy="true" className="space-y-3">
                  <Skeleton className="h-20 w-full rounded-[18px]" />
                  <Skeleton className="h-16 w-full rounded-[18px]" />
                  <Skeleton className="h-24 w-full rounded-[18px]" />
                </div>
              )}

              {error && (
                <ErrorBanner
                  code={error.code}
                  message={error.message}
                  onRetry={() => loadExplanation(ingredient)}
                />
              )}

              {ingredient.safetyLevel === 'unverified' && (
                <div
                  data-testid="explainer-unverified-notice"
                  className="rounded-[18px] border border-unverified/25 bg-unverified-soft p-4 text-xs text-unverified-foreground"
                >
                  <p className="font-semibold">
                    {t('result.safetyCounts.unverified', 'Unverified / needs checking')}
                  </p>
                  <p className="mt-1 leading-relaxed opacity-90">
                    {ingredient.unverifiedReason ||
                      t(
                        'result.unverifiedDefaultReason',
                        'Not found with high confidence in FSSAI database; never automatically labelled harmful. Verify on the physical package.'
                      )}
                  </p>
                </div>
              )}

              {explanation && !loading && (
                <>
                  <div className="rounded-[18px] border border-border bg-muted/50 p-4">
                    <h3 className="text-xs font-semibold text-muted-foreground">
                      {t('explainer.simpleLabel')}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-foreground">
                      {explanation.simpleExplanation}
                    </p>
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold text-muted-foreground">
                      {t('explainer.whyUsedLabel')}
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-foreground/90">
                      {explanation.whyUsed}
                    </p>
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold text-muted-foreground">
                      {t('explainer.safetyContextLabel')}
                    </h3>
                    <p className="mt-1 text-sm leading-relaxed text-foreground/90">
                      {explanation.safetyContext}
                    </p>
                  </div>

                  <div
                    data-testid="explainer-source-tag"
                    className="rounded-[14px] border border-primary/20 bg-primary/8 px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-semibold text-foreground">
                      {t('result.sourceLabel', 'Source')}:{' '}
                      {explanation.sourceTag || ingredient.sourceTag || 'FSSAI'}
                    </span>
                    {(explanation.sourceReference || ingredient.sourceReference) && (
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {explanation.sourceReference || ingredient.sourceReference}
                      </p>
                    )}
                  </div>

                  {explanation.healthierAlternatives.length > 0 && (
                    <div>
                      <h3 className="text-xs font-semibold text-primary">
                        {t('explainer.alternativesLabel')}
                      </h3>
                      <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-foreground/90">
                        {explanation.healthierAlternatives.map((alt) => (
                          <li key={alt}>{alt}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}

              <div className="border-t border-border pt-5">
                <h3 className="text-xs font-semibold text-foreground">
                  {t('explainer.askTitle')}
                </h3>

                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={asking}
                    onClick={() => void submitQuestion('Which ingredients require further checking?')}
                    className="cursor-pointer rounded-full border border-border bg-muted/60 px-3 py-1.5 text-[11px] font-medium text-foreground transition-colors hover:border-primary/35 hover:bg-primary/8"
                  >
                    {t('result.askNeedsCheckingChip', 'Which ingredients require further checking?')}
                  </button>
                </div>

                {chatHistory.length > 0 && (
                  <div className="mt-3 space-y-2.5">
                    {chatHistory.map((msg, idx) => (
                      <div
                        key={idx}
                        className={`rounded-[18px] px-4 py-2.5 text-xs leading-relaxed ${
                          msg.role === 'user'
                            ? 'ml-8 bg-gradient-brand text-white'
                            : 'mr-8 border border-border bg-muted/50 text-foreground'
                        }`}
                      >
                        {msg.text}
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleAsk} className="mt-3 flex items-center gap-2">
                  <Input
                    ref={questionInputRef}
                    type="text"
                    value={questionInput}
                    onChange={(e) => setQuestionInput(e.target.value)}
                    placeholder={t('explainer.askPlaceholder')}
                    aria-label={t('explainer.askPlaceholder')}
                    className="h-10 flex-1 text-xs"
                  />
                  <VoiceMicButton
                    size="sm"
                    listening={voice.listening}
                    supported={voice.supported}
                    locale={voice.locale}
                    onStart={voice.startListening}
                    onStop={voice.stopListening}
                    disabled={asking}
                  />
                  <Button
                    type="submit"
                    variant="gradient"
                    size="sm"
                    disabled={asking || !questionInput.trim()}
                    aria-label={t('explainer.sendBtn')}
                  >
                    <Send className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span>{asking ? '...' : t('explainer.sendBtn')}</span>
                  </Button>
                </form>
                <VoiceStatusBanner
                  listening={voice.listening}
                  transcript={voice.transcript}
                  locale={voice.locale}
                  errorType={voice.errorType}
                  onStop={voice.stopListening}
                  onDismissError={voice.clearError}
                  onRetry={voice.startListening}
                  onFallbackType={() => questionInputRef.current?.focus()}
                />
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
