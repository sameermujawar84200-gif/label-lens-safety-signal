import { ExternalLink, Mic, RotateCcw, Square, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { VoiceErrorType } from '../utils/voiceLogic';

interface VoiceMicButtonProps {
  listening: boolean;
  supported: boolean;
  locale: string;
  onStart: () => void;
  onStop: () => void;
  disabled?: boolean;
  size?: 'sm' | 'md';
}

export function VoiceMicButton({
  listening,
  supported,
  locale,
  onStart,
  onStop,
  disabled = false,
  size = 'md',
}: VoiceMicButtonProps) {
  const { t } = useTranslation();
  const dim = size === 'sm' ? 'h-9 w-9' : 'h-10 w-10';

  if (listening) {
    return (
      <button
        type="button"
        onClick={onStop}
        aria-label={t('voice.stopListeningBtn')}
        title={t('voice.stopListeningBtn')}
        className={`relative inline-flex ${dim} shrink-0 cursor-pointer items-center justify-center rounded-xl border border-red-300 bg-red-50 text-red-600 transition-colors hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-red-600 dark:border-red-800 dark:bg-red-950/60 dark:text-red-400 dark:hover:bg-red-950`}
      >
        <span
          aria-hidden="true"
          className="absolute inset-0 animate-ping rounded-xl bg-red-400/35"
        />
        <Square className="relative h-3.5 w-3.5 fill-current" strokeWidth={1.75} aria-hidden="true" />
      </button>
    );
  }

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onStart}
      aria-label={`${t('voice.startMicBtn')} (${locale})`}
      title={
        supported
          ? `${t('voice.startMicBtn')} (${locale})`
          : t('voice.unsupportedTitle')
      }
      className={`inline-flex ${dim} shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border bg-card text-foreground/80 shadow-[var(--shadow-soft-sm)] transition-colors hover:border-primary/45 hover:bg-safe-soft hover:text-primary focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50`}
    >
      <Mic className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
    </button>
  );
}

interface VoiceStatusBannerProps {
  listening: boolean;
  transcript: string;
  locale: string;
  errorType: VoiceErrorType | null;
  onStop: () => void;
  onDismissError: () => void;
  onRetry?: () => void;
  onFallbackType?: () => void;
}

export function VoiceStatusBanner({
  listening,
  transcript,
  locale,
  errorType,
  onStop,
  onDismissError,
  onRetry,
  onFallbackType,
}: VoiceStatusBannerProps) {
  const { t } = useTranslation();

  if (!listening && !errorType) return null;

  const isPermissionBlocked =
    errorType === 'permission-denied' || errorType === 'service-not-allowed';

  const errorMessage =
    errorType === 'unsupported'
      ? t('voice.errUnsupported')
      : errorType === 'permission-denied'
        ? t('voice.errDenied')
        : errorType === 'service-not-allowed'
          ? t('voice.errServiceNotAllowed')
          : errorType === 'no-speech'
            ? t('voice.errNoSpeech')
            : errorType === 'audio-capture'
              ? t('voice.errNoMic')
              : errorType === 'network'
                ? t('voice.errNetwork')
                : t('voice.errGeneric');

  const currentHref = typeof window !== 'undefined' ? window.location.href : '/';

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="voice-status-banner"
      className={`mt-2 rounded-xl border px-3 py-2.5 text-xs ${
        errorType
          ? 'border-amber-200 bg-amber-50/90 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/35 dark:text-amber-200'
          : 'border-safe/30 bg-safe-soft text-safe-foreground'
      }`}
    >
      {listening ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="relative flex h-2.5 w-2.5 shrink-0" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-safe opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-safe" />
            </span>
            <span className="shrink-0 font-semibold">
              {t('voice.listeningLabel')} ({locale}):
            </span>
            <span className="truncate italic text-slate-700 dark:text-emerald-100/90">
              {transcript || t('voice.speakPrompt')}
            </span>
          </div>
          <button
            type="button"
            onClick={onStop}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-red-700"
          >
            <Square className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
            <span>{t('voice.stopListeningBtn')}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="font-semibold">{errorMessage}</p>

              {isPermissionBlocked && (
                <div className="space-y-1 text-[11px] leading-relaxed text-amber-900/90 dark:text-amber-200/90">
                  <p className="font-medium">{t('voice.permissionStepsTitle')}</p>
                  <ol className="list-inside list-decimal space-y-0.5 pl-0.5">
                    <li>{t('voice.permissionStep1')}</li>
                    <li>{t('voice.permissionStep2')}</li>
                    <li>{t('voice.permissionStep3')}</li>
                  </ol>
                  <p className="pt-0.5 font-medium">
                    {t('voice.previewBlockHint')}{' '}
                    <a
                      href={currentHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 underline decoration-amber-600/60 underline-offset-2 hover:text-amber-950 dark:hover:text-white"
                    >
                      <span>{t('voice.openNewTabBtn')}</span>
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                    </a>
                  </p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onDismissError}
              aria-label={t('explainer.closeLabel')}
              className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-amber-800 hover:bg-amber-200/60 dark:text-amber-200 dark:hover:bg-amber-900/50"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {onRetry && errorType !== 'unsupported' && (
              <button
                type="button"
                onClick={() => {
                  onDismissError();
                  onRetry();
                }}
                data-testid="voice-retry-btn"
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-amber-900 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-amber-950 dark:bg-amber-700 dark:hover:bg-amber-600"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                <span>{t('voice.retryMicBtn')}</span>
              </button>
            )}
            {onFallbackType && (
              <button
                type="button"
                onClick={() => {
                  onDismissError();
                  onFallbackType();
                }}
                className="cursor-pointer rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100"
              >
                {t('voice.typeInsteadBtn')}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
