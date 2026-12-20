import {
  AlertCircle,
  Info,
  Languages,
  MessageSquareText,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAssistantContext } from '../context/AssistantContext';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { GeminiServiceError, streamAssistantChat } from '../services/gemini';
import {
  ChatAnswerLanguage,
  ProductAnalysis,
  SupportedLanguage,
  UserProfilePreferences,
} from '../types/ingredient';
import {
  AssistantChatMessage,
  buildChatContextKey,
  buildStructuredChatContext,
  clearConversationForKey,
  detectTextLanguage,
  getStoredAnswerLanguage,
  getSuggestedQuestions,
  loadConversationForKey,
  saveConversationForKey,
  setStoredAnswerLanguage,
} from '../utils/chatContext';
import { AnswerAudioTranslateBar } from './AnswerAudioTranslateBar';
import { MarkdownMessage } from './MarkdownMessage';
import { Button, Input } from './ui';
import { VoiceMicButton, VoiceStatusBanner } from './VoiceMicControl';

interface ChatAssistantProps {
  history: ProductAnalysis[];
  profile: UserProfilePreferences;
}

export function ChatAssistant({ history, profile }: ChatAssistantProps) {
  const { t, i18n } = useTranslation();
  const lang = (i18n.language?.slice(0, 2) || 'en') as SupportedLanguage;
  const { pageState } = useAssistantContext();

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<AssistantChatMessage[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [answerLanguage, setAnswerLanguage] = useState<ChatAnswerLanguage>(() =>
    getStoredAnswerLanguage('labelsense_floating_answer_lang_v1', 'auto')
  );

  const inputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const effectiveLang: SupportedLanguage =
    answerLanguage === 'auto' ? lang : answerLanguage;

  const handleAnswerLanguageChange = (next: ChatAnswerLanguage) => {
    setAnswerLanguage(next);
    setStoredAnswerLanguage('labelsense_floating_answer_lang_v1', next);
  };

  const contextKey = useMemo(
    () =>
      buildChatContextKey({
        pageType: pageState.pageType,
        product: pageState.product,
        comparedProducts: pageState.comparedProducts,
      }),
    [pageState.pageType, pageState.product, pageState.comparedProducts]
  );

  const structuredContext = useMemo(
    () =>
      buildStructuredChatContext({
        pageType: pageState.pageType,
        profile,
        product: pageState.product,
        scoreResult: pageState.scoreResult,
        alerts: pageState.alerts,
        comparedProducts: pageState.comparedProducts,
        history,
      }),
    [pageState, profile, history]
  );

  const suggestedQuestions = useMemo(
    () => getSuggestedQuestions(pageState.pageType, effectiveLang),
    [pageState.pageType, effectiveLang]
  );

  const contextLabel = useMemo(() => {
    if (pageState.pageType === 'result' && pageState.product) {
      return t('chat.contextResult', {
        name: pageState.product.name,
        score: pageState.scoreResult?.score ?? pageState.product.healthScore,
      });
    }
    if (pageState.pageType === 'compare' && pageState.comparedProducts?.length) {
      return t('chat.contextCompare', { count: pageState.comparedProducts.length });
    }
    return t('chat.contextGeneral');
  }, [pageState, t]);

  const stopSpeech = () => {
    window.dispatchEvent(
      new CustomEvent('labelsense:stop-speech', { detail: { sourceId: 'floating-reset' } })
    );
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  };

  useEffect(() => {
    setMessages(loadConversationForKey(contextKey));
    stopSpeech();
  }, [contextKey]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, open]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      stopSpeech();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const voice = useVoiceInput({
    lang: effectiveLang,
    onTranscriptChange: (spoken) => {
      setInput(spoken);
    },
    onFinalTranscript: (spoken) => {
      setInput(spoken);
    },
  });

  const handleClose = () => {
    voice.stopListening();
    stopSpeech();
    setOpen(false);
  };

  const handleClearChat = () => {
    abortRef.current?.abort();
    setStreaming(false);
    stopSpeech();
    clearConversationForKey(contextKey);
    setMessages([]);
    setLastFailedPrompt(null);
  };

  const handleSaveTranslation = (
    messageId: string,
    tLang: SupportedLanguage,
    translatedText: string
  ) => {
    setMessages((prev) => {
      const updated = prev.map((m) =>
        m.id === messageId
          ? {
              ...m,
              translations: {
                ...(m.translations || {}),
                [tLang]: translatedText,
              },
            }
          : m
      );
      saveConversationForKey(contextKey, updated);
      return updated;
    });
  };

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || streaming) return;

    voice.stopListening();
    stopSpeech();
    setLastFailedPrompt(null);

    const userMsg: AssistantChatMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
      createdAt: new Date().toISOString(),
    };
    const assistantId = `assistant-${Date.now() + 1}`;
    const placeholderMsg: AssistantChatMessage = {
      id: assistantId,
      role: 'assistant',
      text: '',
      createdAt: new Date().toISOString(),
    };

    const priorHistory = messages.filter((m) => !m.isError);
    const optimistic = [...messages.filter((m) => !m.isError), userMsg, placeholderMsg];
    setMessages(optimistic);
    setInput('');
    setStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    let accumulated = '';
    try {
      const finalText = await streamAssistantChat({
        message: trimmed,
        history: priorHistory.map((m) => ({ role: m.role, text: m.text })),
        context: structuredContext,
        language: lang,
        answerLanguage,
        signal: controller.signal,
        onDelta: (delta) => {
          accumulated += delta;
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, text: accumulated } : m))
          );
        },
      });

      const completedText = finalText || accumulated;
      setMessages((prev) => {
        const updated = prev.map((m) =>
          m.id === assistantId ? { ...m, text: completedText } : m
        );
        saveConversationForKey(contextKey, updated);
        return updated;
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setMessages((prev) => {
          const updated = accumulated
            ? prev.map((m) => (m.id === assistantId ? { ...m, text: accumulated } : m))
            : prev.filter((m) => m.id !== assistantId);
          saveConversationForKey(contextKey, updated);
          return updated;
        });
      } else {
        const message =
          err instanceof GeminiServiceError
            ? err.message
            : 'Unable to reach the AI assistant right now. Please try again.';
        setLastFailedPrompt(trimmed);
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, text: message, isError: true } : m
          )
        );
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t('chat.fabLabel')}
          data-testid="chat-assistant-fab"
          className="bg-gradient-brand fixed bottom-40 right-4 z-40 inline-flex h-12 w-12 cursor-pointer items-center justify-center gap-2 rounded-full text-primary-foreground sm:h-11 sm:w-auto sm:px-4 shadow-[var(--shadow-glow-primary)] transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:bottom-5 md:right-5"
        >
          <MessageSquareText className="h-4 w-4 shrink-0" strokeWidth={1.9} aria-hidden="true" />
          
          <span className="hidden text-xs font-semibold sm:inline">{t('chat.fabLabel')}</span>
        </button>
      )}

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={handleClose}
            className="fixed inset-0 z-50 flex items-end justify-end bg-slate-950/55 sm:pointer-events-none sm:bg-transparent"
          >
            <motion.section
              role="dialog"
              aria-modal="true"
              aria-labelledby="chat-assistant-title"
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              onClick={(e) => e.stopPropagation()}
              data-testid="chat-assistant-panel"
              className="pointer-events-auto flex h-[84vh] w-full flex-col overflow-hidden rounded-t-[24px] border-t border-border bg-card shadow-2xl sm:mb-6 sm:mr-6 sm:h-[600px] sm:max-h-[calc(100vh-3rem)] sm:w-[420px] sm:rounded-[24px] sm:border"
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="bg-gradient-brand flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-white shadow-sm">
                      <Sparkles className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                    </span>
                    <h2
                      id="chat-assistant-title"
                      className="truncate font-display text-sm font-bold text-foreground"
                    >
                      {t('chat.title')}
                    </h2>
                  </div>
                  <p
                    data-testid="chat-context-label"
                    className="mt-1.5 inline-block max-w-full truncate rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-foreground"
                  >
                    {contextLabel}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleClearChat}
                    disabled={messages.length === 0 && !streaming}
                    aria-label={t('chat.clearBtn')}
                    title={t('chat.clearBtn')}
                    className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-[12px] border border-border px-2.5 text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    <span className="hidden sm:inline">{t('chat.clearBtn')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClose}
                    aria-label={t('chat.closeBtn')}
                    className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[12px] border border-border text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Answer Language Bar + Informational Disclaimer */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/45 px-4 py-2 text-[11px] text-muted-foreground">
                <span className="inline-flex min-w-0 items-center gap-1.5">
                  <Info className="h-3.5 w-3.5 shrink-0 text-primary" strokeWidth={1.75} aria-hidden="true" />
                  <span className="truncate">{t('chat.disclaimer')}</span>
                </span>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Languages className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <select
                    aria-label={t('chatLang.answerLangLabel')}
                    value={answerLanguage}
                    onChange={(e) =>
                      handleAnswerLanguageChange(e.target.value as ChatAnswerLanguage)
                    }
                    data-testid="chat-answer-lang-select"
                    className="h-7 cursor-pointer rounded-[10px] border border-border bg-card px-2 text-[11px] font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <option value="auto">{t('chatLang.autoOption')}</option>
                    <option value="en">{t('chatLang.enOption')}</option>
                    <option value="hi">{t('chatLang.hiOption')}</option>
                    <option value="mr">{t('chatLang.mrOption')}</option>
                  </select>
                </div>
              </div>

              {/* Scrollable Messages */}
              <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
                {messages.length === 0 && (
                  <div className="space-y-4">
                    <div className="rounded-[18px] border border-border bg-muted/50 p-3.5 text-xs leading-relaxed text-foreground">
                      {t('chat.welcome')}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {suggestedQuestions.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => void sendMessage(chip)}
                          className="cursor-pointer rounded-full border border-primary/20 bg-primary/8 px-3 py-1.5 text-left text-xs font-medium text-foreground transition-colors hover:border-primary/45 hover:bg-primary/14"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((msg) => {
                  const isUser = msg.role === 'user';

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[88%] px-3.5 py-2.5 ${
                          isUser
                            ? 'bg-gradient-brand rounded-[20px] rounded-br-[6px] text-white shadow-sm'
                            : msg.isError
                              ? 'rounded-[20px] rounded-bl-[6px] border border-harmful/25 bg-harmful-soft text-harmful-foreground'
                              : 'rounded-[20px] rounded-bl-[6px] border border-border bg-muted/55 text-foreground'
                        }`}
                      >
                        {isUser ? (
                          <p className="text-[13px] leading-relaxed">{msg.text}</p>
                        ) : msg.isError ? (
                          <div className="space-y-2 text-xs">
                            <div className="flex items-start gap-2">
                              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                              <span>{msg.text}</span>
                            </div>
                            {lastFailedPrompt && (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => void sendMessage(lastFailedPrompt)}
                              >
                                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                                <span>{t('askPage.retryBtn')}</span>
                              </Button>
                            )}
                          </div>
                        ) : msg.text ? (
                          <MarkdownMessage text={msg.text} />
                        ) : (
                          <span className="inline-flex items-center gap-1.5 py-0.5 text-xs text-muted-foreground">
                            <span className="typing-dot h-2 w-2 rounded-full bg-primary" style={{ animationDelay: '0ms' }} />
                            <span className="typing-dot h-2 w-2 rounded-full bg-primary" style={{ animationDelay: '160ms' }} />
                            <span className="typing-dot h-2 w-2 rounded-full bg-primary" style={{ animationDelay: '320ms' }} />
                            <span className="ml-1">{t('chat.streamingLabel')}</span>
                          </span>
                        )}
                      </div>

                      {!isUser && msg.text && !msg.isError && (
                        <AnswerAudioTranslateBar
                          compact
                          messageId={msg.id}
                          text={msg.text}
                          defaultListenLang={
                            answerLanguage === 'auto'
                              ? detectTextLanguage(msg.text, lang)
                              : answerLanguage
                          }
                          cachedTranslations={msg.translations}
                          onTranslated={(tLang, translatedText) =>
                            handleSaveTranslation(msg.id, tLang, translatedText)
                          }
                        />
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Quick Suggested Chips when history exists */}
              {messages.length > 0 && !streaming && (
                <div className="flex gap-1.5 overflow-x-auto border-t border-slate-100 px-4 py-2 dark:border-slate-800/80">
                  {suggestedQuestions.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => void sendMessage(chip)}
                      className="shrink-0 cursor-pointer rounded-full border border-border bg-muted/60 px-2.5 py-1 text-[11px] font-medium text-foreground/85 transition-colors hover:border-primary/40 hover:bg-safe-soft hover:text-safe-foreground"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              )}

              {/* Floating Input + Voice Controls */}
              <div className="border-t border-border bg-card px-4 py-3">
                <form
                  onSubmit={handleSubmit}
                  className="flex items-center gap-1.5 rounded-full border border-border bg-muted/40 p-1 pl-3.5 focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-ring/20"
                >
                  <Input
                    ref={inputRef}
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder={t('chat.placeholder')}
                    aria-label={t('chat.placeholder')}
                    className="h-9 flex-1 border-0 bg-transparent px-1 text-sm shadow-none focus-visible:ring-0"
                  />
                  <VoiceMicButton
                    listening={voice.listening}
                    supported={voice.supported}
                    locale={voice.locale}
                    onStart={voice.startListening}
                    onStop={voice.stopListening}
                    disabled={streaming}
                  />
                  {streaming ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon"
                      onClick={() => abortRef.current?.abort()}
                      aria-label={t('voice.stopListeningBtn')}
                      className="h-9 w-9 rounded-full"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" strokeWidth={1.75} aria-hidden="true" />
                    </Button>
                  ) : (
                    <Button
                      type="submit"
                      variant="gradient"
                      size="icon"
                      disabled={!input.trim()}
                      aria-label={t('chat.sendLabel')}
                      className="h-9 w-9 rounded-full"
                    >
                      <Send className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
                    </Button>
                  )}
                </form>

                <VoiceStatusBanner
                  listening={voice.listening}
                  transcript={voice.transcript}
                  locale={voice.locale}
                  errorType={voice.errorType}
                  onStop={voice.stopListening}
                  onDismissError={voice.clearError}
                  onRetry={voice.startListening}
                  onFallbackType={() => inputRef.current?.focus()}
                />
              </div>
            </motion.section>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
