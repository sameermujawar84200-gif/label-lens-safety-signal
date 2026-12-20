import { createFileRoute } from '@tanstack/react-router';
import { useAppState } from '../context/AppStateContext';
import {
  AlertCircle,
  Info,
  Languages,
  Menu,
  MessageSquarePlus,
  Package,
  Pencil,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AnswerAudioTranslateBar } from '../components/AnswerAudioTranslateBar';
import { MarkdownMessage } from '../components/MarkdownMessage';
import { Button, Input } from '../components/ui';
import { VoiceMicButton, VoiceStatusBanner } from '../components/VoiceMicControl';
import { MOCK_PRODUCTS } from '../data/mockProducts';
import { matchOfflineAskResponse } from '../data/sampleAskQas';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { GeminiServiceError, streamStandaloneAskChat } from '../services/gemini';
import {
  ChatAnswerLanguage,
  ProductAnalysis,
  SupportedLanguage,
  UserProfilePreferences,
} from '../types/ingredient';
import {
  AskConversation,
  deleteAskConversation,
  listAskConversations,
  renameAskConversation,
  saveAskConversation,
} from '../utils/askChatDb';
import {
  AssistantChatMessage,
  detectTextLanguage,
  getStoredAnswerLanguage,
  setStoredAnswerLanguage,
} from '../utils/chatContext';
import { getActiveFamilyMember } from '../utils/extraFeatures';

interface AskAiPageProps {
  history: ProductAnalysis[];
  profile: UserProfilePreferences;
}

function AskAiPage({ history, profile }: AskAiPageProps) {
  const { t, i18n } = useTranslation();
  const lang = (i18n.language?.slice(0, 2) || 'en') as SupportedLanguage;
  const activeMember = useMemo(() => getActiveFamilyMember(profile), [profile]);

  const productPool = useMemo(() => {
    const map = new Map<string, ProductAnalysis>();
    for (const item of history) map.set(item.id, item);
    for (const demo of MOCK_PRODUCTS) {
      if (!map.has(demo.id)) map.set(demo.id, demo);
    }
    return Array.from(map.values());
  }, [history]);

  const [conversations, setConversations] = useState<AskConversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<AssistantChatMessage[]>([]);
  const [useProfile, setUseProfile] = useState(true);
  const [attachedProductId, setAttachedProductId] = useState<string>('');
  const [answerLanguage, setAnswerLanguage] = useState<ChatAnswerLanguage>(() =>
    getStoredAnswerLanguage('labelsense_ask_answer_lang_v1', 'auto')
  );
  const [input, setInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);

  const [sidebarOpenMobile, setSidebarOpenMobile] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const inputRef = useRef<HTMLInputElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const effectiveVoiceLang: SupportedLanguage =
    answerLanguage === 'auto' ? lang : answerLanguage;

  const handleAnswerLanguageChange = (next: ChatAnswerLanguage) => {
    setAnswerLanguage(next);
    setStoredAnswerLanguage('labelsense_ask_answer_lang_v1', next);
  };

  const attachedProduct = useMemo(
    () => productPool.find((p) => p.id === attachedProductId) ?? null,
    [productPool, attachedProductId]
  );

  const starterCards = useMemo(() => {
    const list = t('askPage.starters', { returnObjects: true });
    return Array.isArray(list) ? (list as string[]) : [];
  }, [t]);

  useEffect(() => {
    let mounted = true;
    listAskConversations().then((list) => {
      if (!mounted) return;
      setConversations(list);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, streaming]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      window.dispatchEvent(
        new CustomEvent('labelsense:stop-speech', { detail: { sourceId: 'unmount' } })
      );
    };
  }, []);

  const voice = useVoiceInput({
    lang: effectiveVoiceLang,
    onTranscriptChange: (spoken) => setInput(spoken),
    onFinalTranscript: (spoken) => setInput(spoken),
  });

  const stopSpeech = () => {
    window.dispatchEvent(
      new CustomEvent('labelsense:stop-speech', { detail: { sourceId: 'reset' } })
    );
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  };

  const handleNewChat = () => {
    abortRef.current?.abort();
    setStreaming(false);
    stopSpeech();
    setActiveConvId(null);
    setMessages([]);
    setLastFailedPrompt(null);
    setSidebarOpenMobile(false);
    inputRef.current?.focus();
  };

  const handleSelectConversation = (conv: AskConversation) => {
    abortRef.current?.abort();
    setStreaming(false);
    stopSpeech();
    setActiveConvId(conv.id);
    setMessages(conv.messages);
    setUseProfile(conv.useProfile);
    setAttachedProductId(conv.attachedProductId || '');
    setLastFailedPrompt(null);
    setSidebarOpenMobile(false);
  };

  const handleDeleteConversation = async (id: string) => {
    await deleteAskConversation(id);
    setConversations((prev) => prev.filter((c) => c.id !== id));
    if (activeConvId === id) {
      handleNewChat();
    }
  };

  const handleCommitRename = async (id: string) => {
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      setRenamingId(null);
      return;
    }
    await renameAskConversation(id, trimmed);
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title: trimmed } : c))
    );
    setRenamingId(null);
  };

  const persistConversation = async (
    convId: string,
    nextMessages: AssistantChatMessage[],
    firstPrompt: string
  ) => {
    const existing = conversations.find((c) => c.id === convId);
    const title =
      existing?.title ||
      (firstPrompt.length > 42 ? `${firstPrompt.slice(0, 40)}…` : firstPrompt);
    const now = new Date().toISOString();
    const record: AskConversation = {
      id: convId,
      title,
      messages: nextMessages,
      attachedProductId: attachedProductId || undefined,
      useProfile,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    await saveAskConversation(record);
    setConversations((prev) => {
      const rest = prev.filter((c) => c.id !== convId);
      return [record, ...rest];
    });
  };

  const handleSaveMessageTranslation = (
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
      if (activeConvId) {
        const existing = conversations.find((c) => c.id === activeConvId);
        if (existing) {
          const updatedConv: AskConversation = {
            ...existing,
            messages: updated,
            updatedAt: new Date().toISOString(),
          };
          void saveAskConversation(updatedConv);
        }
      }
      return updated;
    });
  };

  const sendMessage = async (rawText: string, replaceFromIndex?: number) => {
    const trimmed = rawText.trim();
    if (!trimmed || streaming) return;

    voice.stopListening();
    stopSpeech();
    setLastFailedPrompt(null);

    const convId = activeConvId || `ask-${Date.now()}`;
    if (!activeConvId) {
      setActiveConvId(convId);
    }

    const baseMessages =
      typeof replaceFromIndex === 'number'
        ? messages.slice(0, replaceFromIndex)
        : messages.filter((m) => !m.isError);

    const userMsg: AssistantChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      createdAt: new Date().toISOString(),
    };
    const assistantId = `a-${Date.now() + 1}`;
    const placeholder: AssistantChatMessage = {
      id: assistantId,
      role: 'assistant',
      text: '',
      createdAt: new Date().toISOString(),
    };

    const nextWithUser =
      typeof replaceFromIndex === 'number'
        ? [...baseMessages, placeholder]
        : [...baseMessages, userMsg, placeholder];

    const historyTurns = (
      typeof replaceFromIndex === 'number' ? baseMessages.slice(0, -1) : baseMessages
    ).map((m) => ({ role: m.role, text: m.text }));

    setMessages(nextWithUser);
    if (typeof replaceFromIndex !== 'number') {
      setInput('');
    }

    // Offline Demo Mode fallback
    const offlineTargetLang: SupportedLanguage =
      answerLanguage === 'auto' ? detectTextLanguage(trimmed, lang) : answerLanguage;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const offlineAns =
        matchOfflineAskResponse(trimmed, offlineTargetLang) ||
        `${t('askPage.offlineDemoBadge')}: Connect to the internet for custom Gemini answers, or try one of the 6 starter questions offline.`;
      const completed = nextWithUser.map((m) =>
        m.id === assistantId ? { ...m, text: offlineAns } : m
      );
      setMessages(completed);
      await persistConversation(convId, completed, trimmed);
      return;
    }

    setStreaming(true);
    const controller = new AbortController();
    abortRef.current = controller;

    const compactProfile = useProfile
      ? {
          memberName: activeMember.name,
          memberRole: activeMember.role,
          allergies: profile.allergies,
          diets: profile.diets,
          healthGoal: profile.healthGoal || 'balanced',
        }
      : undefined;

    const compactProduct = attachedProduct
      ? {
          name: attachedProduct.name,
          brand: attachedProduct.brand,
          category: attachedProduct.category,
          healthScore: attachedProduct.healthScore,
          servingSize: attachedProduct.servingSize,
          allergensPresent: attachedProduct.allergensPresent,
          ingredients: attachedProduct.ingredients.map((i) => ({
            name: i.name,
            insNumber: i.insNumber,
            safetyLevel: i.safetyLevel,
            unverifiedReason: i.unverifiedReason,
          })),
          unverifiedIngredients: attachedProduct.ingredients
            .filter((i) => i.safetyLevel === 'unverified')
            .map((i) => ({
              name: i.name,
              insNumber: i.insNumber,
              reason:
                i.unverifiedReason ||
                'Not confidently matched in FSSAI database; check the physical pack.',
            })),
          nutrition: attachedProduct.nutrition.map((n) => ({
            label: n.label,
            value: n.value,
            unit: n.unit,
          })),
        }
      : undefined;

    let accumulated = '';
    try {
      const finalText = await streamStandaloneAskChat({
        message: trimmed,
        history: historyTurns,
        profile: compactProfile,
        attachedProduct: compactProduct,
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

      const resolved = finalText || accumulated;
      const finalList = nextWithUser.map((m) =>
        m.id === assistantId ? { ...m, text: resolved } : m
      );
      setMessages(finalList);
      await persistConversation(convId, finalList, trimmed);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        const stoppedList = accumulated
          ? nextWithUser.map((m) => (m.id === assistantId ? { ...m, text: accumulated } : m))
          : nextWithUser.filter((m) => m.id !== assistantId);
        setMessages(stoppedList);
        if (stoppedList.length > 0) {
          await persistConversation(convId, stoppedList, trimmed);
        }
      } else {
        const offlineMatched = matchOfflineAskResponse(trimmed, offlineTargetLang);
        if (offlineMatched) {
          const fallbackList = nextWithUser.map((m) =>
            m.id === assistantId ? { ...m, text: offlineMatched } : m
          );
          setMessages(fallbackList);
          await persistConversation(convId, fallbackList, trimmed);
        } else {
          const errMsg =
            err instanceof GeminiServiceError
              ? err.message
              : 'Unable to reach LabelSense AI right now. Please try again.';
          setLastFailedPrompt(trimmed);
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, text: errMsg, isError: true } : m))
          );
        }
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  const handleRegenerate = () => {
    if (streaming || messages.length < 2) return;
    const lastUserIdx = [...messages]
      .reverse()
      .findIndex((m) => m.role === 'user');
    if (lastUserIdx === -1) return;
    const actualUserIdx = messages.length - 1 - lastUserIdx;
    const prompt = messages[actualUserIdx].text;
    void sendMessage(prompt, actualUserIdx + 1);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-border p-4">
        <Button
          type="button"
          variant="gradient"
          size="sm"
          onClick={handleNewChat}
          className="flex-1 justify-center rounded-full"
          data-testid="ask-new-chat-btn"
        >
          <MessageSquarePlus className="h-4 w-4" aria-hidden="true" />
          <span>{t('askPage.newChatBtn')}</span>
        </Button>

        <button
          type="button"
          onClick={() => setSidebarOpenMobile(false)}
          aria-label={t('askPage.closeSidebarBtn')}
          className="inline-flex h-10 w-10 items-center justify-center rounded-[12px] border border-border text-muted-foreground md:hidden"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="px-4 pb-1.5 pt-3.5">
        <p className="text-[11px] font-semibold tracking-wide text-muted-foreground">
          {t('askPage.historyTitle')}
        </p>
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto px-2.5 pb-4" data-testid="ask-history-list">
        {conversations.length === 0 ? (
          <p className="px-2 py-4 text-xs text-muted-foreground">
            {t('askPage.emptyHistory')}
          </p>
        ) : (
          conversations.map((conv) => {
            const isSelected = conv.id === activeConvId;
            const isRenaming = renamingId === conv.id;
            return (
              <div
                key={conv.id}
                data-testid={`ask-conv-item-${conv.id}`}
                className={`group flex min-h-[40px] items-center justify-between gap-1.5 rounded-[12px] px-3 py-2 text-xs transition-colors ${
                  isSelected
                    ? 'bg-primary/10 font-semibold text-foreground'
                    : 'text-muted-foreground hover:bg-muted/80 hover:text-foreground'
                }`}
              >
                {isRenaming ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleCommitRename(conv.id);
                    }}
                    className="flex flex-1 items-center gap-1"
                  >
                    <input
                      type="text"
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      autoFocus
                      aria-label={t('askPage.renameBtn')}
                      className="h-7 min-w-0 flex-1 rounded-lg border border-emerald-400 bg-white px-2 text-xs text-slate-900 dark:bg-[#0B130F] dark:text-slate-100"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-primary px-2 py-1 text-[11px] font-semibold text-primary-foreground"
                    >
                      {t('askPage.renameSaveBtn')}
                    </button>
                  </form>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleSelectConversation(conv)}
                      className="min-w-0 flex-1 cursor-pointer truncate text-left"
                    >
                      {conv.title}
                    </button>
                    <div className="flex shrink-0 items-center gap-0.5 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingId(conv.id);
                          setRenameDraft(conv.title);
                        }}
                        aria-label={t('askPage.renameBtn')}
                        title={t('askPage.renameBtn')}
                        className="rounded-md p-1 text-muted-foreground hover:bg-card hover:text-primary"
                      >
                        <Pencil className="h-3 w-3" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteConversation(conv.id)}
                        aria-label={t('askPage.deleteBtn')}
                        title={t('askPage.deleteBtn')}
                        className="rounded-md p-1 text-slate-500 hover:bg-white hover:text-red-600 dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  const lastMessage = messages[messages.length - 1];
  const canRegenerate =
    !streaming && messages.length >= 2 && lastMessage?.role === 'assistant';

  return (
    <div className="mx-auto flex h-[calc(100vh-10.5rem)] max-w-[1200px] overflow-hidden px-3 py-3 sm:px-6 sm:py-5 md:h-[calc(100vh-6rem)]">
      <div className="flex h-full w-full overflow-hidden rounded-[24px] border border-border bg-card card-soft-shadow">
        {/* Desktop Sidebar */}
        <aside
          aria-label={t('askPage.historyTitle')}
          className="hidden w-72 shrink-0 border-r border-border bg-muted/35 md:block"
        >
          {sidebarContent}
        </aside>

        {/* Mobile Drawer Sidebar */}
        {sidebarOpenMobile && (
          <div
            className="fixed inset-0 z-50 flex bg-slate-950/55 backdrop-blur-xs md:hidden"
            onClick={() => setSidebarOpenMobile(false)}
          >
            <aside
              onClick={(e) => e.stopPropagation()}
              className="h-full w-72 max-w-[85vw] rounded-r-[24px] bg-card shadow-2xl"
            >
              {sidebarContent}
            </aside>
          </div>
        )}

        {/* Main Chat Area */}
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Header & Context Bar */}
          <div className="border-b border-border bg-muted/25 px-4 py-3 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setSidebarOpenMobile(true)}
                  aria-label={t('askPage.showSidebarBtn')}
                  className="inline-flex h-10 items-center gap-1.5 rounded-[12px] border border-border bg-card px-3 text-xs font-semibold text-foreground md:hidden"
                >
                  <Menu className="h-4 w-4" aria-hidden="true" />
                  <span>{t('askPage.showSidebarBtn')}</span>
                </button>
                <div className="min-w-0">
                  <h1 className="truncate font-display text-sm font-bold text-foreground sm:text-base">
                    {conversations.find((c) => c.id === activeConvId)?.title || t('askPage.newChatBtn')}
                  </h1>
                  <p className="hidden truncate text-xs text-muted-foreground sm:block">
                    {t('askPage.subtitle')}
                  </p>
                </div>
              </div>

              {/* Context Controls: Answer Language + Use My Profile + Attach Scanned Product */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex items-center">
                  <Languages
                    className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-primary dark:text-emerald-400"
                    aria-hidden="true"
                  />
                  <select
                    aria-label={t('chatLang.answerLangLabel')}
                    value={answerLanguage}
                    onChange={(e) =>
                      handleAnswerLanguageChange(e.target.value as ChatAnswerLanguage)
                    }
                    data-testid="ask-answer-lang-select"
                    className="h-9 cursor-pointer rounded-xl border border-border bg-card pl-8 pr-6 text-xs font-semibold text-slate-800 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:border-slate-700 dark:bg-[#111A15] dark:text-slate-100"
                  >
                    <option value="auto">{t('chatLang.autoOption')}</option>
                    <option value="en">{t('chatLang.enOption')}</option>
                    <option value="hi">{t('chatLang.hiOption')}</option>
                    <option value="mr">{t('chatLang.mrOption')}</option>
                  </select>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={useProfile}
                  onClick={() => setUseProfile((p) => !p)}
                  data-testid="ask-use-profile-toggle"
                  className={`inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-xs font-semibold transition-colors ${
                    useProfile
                      ? 'border-primary/40 bg-safe-soft text-safe-foreground'
                      : 'border-border bg-card text-muted-foreground hover:bg-muted'
                  }`}
                >
                  <UserCheck className="h-3.5 w-3.5 text-primary dark:text-emerald-400" aria-hidden="true" />
                  <span>
                    {t('askPage.useProfileToggle')}
                    {useProfile ? ` · ${activeMember.name}` : ''}
                  </span>
                </button>

                <div className="relative flex items-center">
                  <Package
                    className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-slate-400"
                    aria-hidden="true"
                  />
                  <select
                    aria-label={t('askPage.attachProductLabel')}
                    value={attachedProductId}
                    onChange={(e) => setAttachedProductId(e.target.value)}
                    data-testid="ask-attach-product-select"
                    className="h-9 min-w-[190px] max-w-[270px] cursor-pointer truncate rounded-xl border border-border bg-card pl-8 pr-7 text-xs font-medium text-slate-800 focus-visible:outline-2 focus-visible:outline-emerald-600 dark:border-slate-700 dark:bg-[#111A15] dark:text-slate-100"
                  >
                    <option value="">{t('askPage.noProductOption')}</option>
                    {productPool.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.healthScore}/100)
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Scrollable Message Thread */}
          <div
            ref={scrollRef}
            aria-live="polite"
            data-testid="ask-messages-scroll"
            className="flex-1 overflow-y-auto px-4 py-6 sm:px-8"
          >
            {messages.length === 0 ? (
              <div className="mx-auto flex max-w-2xl flex-col items-center py-8 text-center">
                <div className="bg-gradient-brand flex h-14 w-14 items-center justify-center rounded-[20px] text-white shadow-[0_12px_28px_-8px_hsl(160_84%_39%/0.5)]">
                  <Sparkles className="h-6 w-6" aria-hidden="true" />
                </div>
                <h2 className="mt-5 font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                  {t('askPage.title')}
                </h2>
                <p className="mt-2 max-w-lg text-sm leading-relaxed text-muted-foreground">
                  {t('askPage.emptyWelcome')}
                </p>

                <div className="mt-8 grid w-full grid-cols-1 gap-3 text-left sm:grid-cols-2">
                  {attachedProduct && (
                    <button
                      type="button"
                      onClick={() => void sendMessage('Which ingredients require further checking?')}
                      data-testid="ask-attached-checking-chip"
                      className="cursor-pointer rounded-[18px] border border-border bg-muted/50 px-4 py-3.5 text-left text-xs font-semibold leading-relaxed text-foreground transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:bg-primary/5 sm:col-span-2"
                    >
                      {t('result.askNeedsCheckingChip', 'Which ingredients require further checking?')}{' '}
                      <span className="font-normal text-muted-foreground">
                        ({attachedProduct.name})
                      </span>
                    </button>
                  )}
                  {starterCards.map((question, idx) => (
                    <button
                      key={question}
                      type="button"
                      onClick={() => void sendMessage(question)}
                      data-testid={`ask-starter-${idx}`}
                      className="cursor-pointer rounded-[18px] border border-border bg-card px-4 py-4 text-left text-xs font-semibold leading-relaxed text-foreground card-soft-shadow transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:bg-primary/4"
                    >
                      {question}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mx-auto max-w-3xl space-y-5">
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[92%] px-4 py-3 sm:max-w-[85%] ${
                          isUser
                            ? 'bg-gradient-brand rounded-[22px] rounded-br-[6px] text-white shadow-[0_6px_18px_-6px_hsl(160_84%_39%/0.45)]'
                            : msg.isError
                              ? 'rounded-[22px] rounded-bl-[6px] border border-harmful/25 bg-harmful-soft text-harmful-foreground'
                              : 'rounded-[22px] rounded-bl-[6px] border border-border bg-muted/55 text-foreground'
                        }`}
                      >
                        {isUser ? (
                          <p className="text-sm leading-relaxed">{msg.text}</p>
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
                          <span className="inline-flex items-center gap-1.5 py-1 text-xs text-muted-foreground">
                            <span className="typing-dot h-2 w-2 rounded-full bg-primary" style={{ animationDelay: '0ms' }} />
                            <span className="typing-dot h-2 w-2 rounded-full bg-primary" style={{ animationDelay: '160ms' }} />
                            <span className="typing-dot h-2 w-2 rounded-full bg-primary" style={{ animationDelay: '320ms' }} />
                            <span className="ml-1.5">{t('chat.streamingLabel')}</span>
                          </span>
                        )}
                      </div>

                      {!isUser && msg.text && !msg.isError && (
                        <AnswerAudioTranslateBar
                          messageId={msg.id}
                          text={msg.text}
                          defaultListenLang={
                            answerLanguage === 'auto'
                              ? detectTextLanguage(msg.text, lang)
                              : answerLanguage
                          }
                          cachedTranslations={msg.translations}
                          onTranslated={(tLang, translatedText) =>
                            handleSaveMessageTranslation(msg.id, tLang, translatedText)
                          }
                        />
                      )}
                    </div>
                  );
                })}

                {canRegenerate && (
                  <div className="flex justify-start">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleRegenerate}
                      data-testid="ask-regenerate-btn"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('askPage.regenerateBtn')}</span>
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Floating Input Composer & Disclaimer */}
          <div className="bg-gradient-to-t from-card via-card/95 to-transparent px-4 pb-4 pt-2 sm:px-6">
            <div className="mx-auto max-w-3xl space-y-2">
              <form
                onSubmit={handleSubmit}
                className="flex items-center gap-2 rounded-full border border-border bg-card p-1.5 pl-4 card-soft-shadow focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-ring/20"
              >
                <Input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={t('askPage.placeholder')}
                  aria-label={t('askPage.placeholder')}
                  data-testid="ask-chat-input"
                  className="h-10 flex-1 border-0 bg-transparent px-1 text-sm shadow-none focus-visible:ring-0"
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
                    size="md"
                    onClick={() => abortRef.current?.abort()}
                    data-testid="ask-stop-generating-btn"
                    className="h-10 rounded-full px-3.5"
                  >
                    <Square className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                    <span className="hidden sm:inline">{t('askPage.stopGeneratingBtn')}</span>
                  </Button>
                ) : (
                  <Button
                    type="submit"
                    variant="gradient"
                    size="icon"
                    disabled={!input.trim()}
                    aria-label={t('chat.sendLabel')}
                    data-testid="ask-send-btn"
                    className="h-10 w-10 rounded-full"
                  >
                    <Send className="h-4 w-4" aria-hidden="true" />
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

              <p className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Info className="h-3 w-3 shrink-0 text-primary" aria-hidden="true" />
                  <span>
                    {t('askPage.disclaimer')} {t('askPage.doctorAdviceNote')}
                  </span>
                </span>
                <span className="font-medium text-primary">
                  {t('askPage.offlineDemoBadge')}
                </span>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export const Route = createFileRoute('/ask')({
  head: () => ({
    meta: [
      { title: 'Ask LabelSense AI | Food and nutrition questions' },
      { name: 'description', content: 'Chat with LabelSense AI about ingredients, additives, allergens and healthier choices.' },
      { property: 'og:title', content: 'Ask LabelSense AI | Food and nutrition questions' },
      { property: 'og:description', content: 'Chat with LabelSense AI about ingredients, additives, allergens and healthier choices.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: AskAiPageRoute,
});

function AskAiPageRoute() {
  const s = useAppState();
  return (
    <AskAiPage history={s.history} profile={s.profile} />
  );
}
