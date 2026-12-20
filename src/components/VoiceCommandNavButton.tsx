import { Mic, MicOff } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRouter } from '@tanstack/react-router';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { SupportedLanguage } from '../types/ingredient';
import { parseVoiceCommandRoute } from '../utils/extraFeatures';
import { VoiceStatusBanner } from './VoiceMicControl';

export function VoiceCommandNavButton() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const lang = (i18n.language?.slice(0, 2) || 'en') as SupportedLanguage;
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const voice = useVoiceInput({
    lang,
    onFinalTranscript: (spoken) => {
      const targetRoute = parseVoiceCommandRoute(spoken);
      if (targetRoute) {
        router.history.push(targetRoute);
        const pageLabels: Record<string, string> = {
          '/': t('nav.home'),
          '/scan': t('nav.scan'),
          '/compare': t('nav.compare'),
          '/history': t('nav.history'),
          '/dashboard': t('nav.dashboard'),
          '/profile': t('nav.profile'),
          '/settings': t('nav.settings'),
          '/ask': t('nav.ask'),
        };
        setStatusMessage(t('nav.voiceCmdNavigated', { page: pageLabels[targetRoute] || targetRoute }));
        window.setTimeout(() => setStatusMessage(null), 2600);
      } else {
        setStatusMessage(t('nav.voiceCmdUnknown'));
        window.setTimeout(() => setStatusMessage(null), 3200);
      }
    },
  });

  if (!voice.supported) {
    return null;
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={voice.listening ? voice.stopListening : () => void voice.startListening()}
        aria-label={t('nav.voiceCmdBtn')}
        title={t('nav.voiceCmdBtn')}
        data-testid="voice-command-nav-btn"
        className={`flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
          voice.listening
            ? 'border-primary bg-safe-soft text-primary ring-2 ring-primary/35'
            : 'border-border bg-card text-foreground/80 shadow-[var(--shadow-soft-sm)] hover:bg-muted hover:text-foreground'
        }`}
      >
        {voice.listening ? (
          <MicOff className="h-4 w-4 motion-safe:animate-pulse" strokeWidth={1.85} aria-hidden="true" />
        ) : (
          <Mic className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
        )}
      </button>

      {(voice.listening || statusMessage) && (
        <div
          role="status"
          aria-live="polite"
          data-testid="voice-command-status"
          className="absolute right-0 top-11 z-50 w-72 rounded-xl border border-primary/30 bg-card p-2.5 text-xs font-medium text-safe-foreground shadow-[var(--shadow-soft-lg)]"
        >
          {voice.listening ? voice.transcript || t('nav.voiceCmdListening') : statusMessage}
        </div>
      )}

      {voice.errorType && !voice.listening && (
        <div className="absolute right-0 top-11 z-50 w-80 max-w-[90vw] rounded-xl border border-border bg-card p-1.5 shadow-[var(--shadow-soft-lg)]">
          <VoiceStatusBanner
            listening={false}
            transcript=""
            locale={voice.locale}
            errorType={voice.errorType}
            onStop={voice.stopListening}
            onDismissError={voice.clearError}
            onRetry={voice.startListening}
          />
        </div>
      )}
    </div>
  );
}
