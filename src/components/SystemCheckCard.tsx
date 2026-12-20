import {
  Activity,
  Camera,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Mic,
  Sparkles,
  Wifi,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getSpeechRecognitionConstructor } from '../hooks/useVoiceInput';
import { SupportedLanguage } from '../types/ingredient';
import { getSpeechRecognitionLocale, mapMediaErrorToVoiceType } from '../utils/voiceLogic';
import { Button, Card } from './ui';

type CheckState = 'idle' | 'checking' | 'pass' | 'fail';

interface CheckRow {
  status: CheckState;
  detail: string;
  showNewTabHint?: boolean;
}

const INITIAL_ROW: CheckRow = { status: 'idle', detail: '' };

export function SystemCheckCard() {
  const { t, i18n } = useTranslation();
  const lang = (i18n.language?.slice(0, 2) || 'en') as SupportedLanguage;
  const locale = getSpeechRecognitionLocale(lang);

  const [running, setRunning] = useState(false);
  const [camera, setCamera] = useState<CheckRow>(INITIAL_ROW);
  const [mic, setMic] = useState<CheckRow>(INITIAL_ROW);
  const [internet, setInternet] = useState<CheckRow>(INITIAL_ROW);
  const [gemini, setGemini] = useState<CheckRow>(INITIAL_ROW);

  const runCameraCheck = async (): Promise<CheckRow> => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return { status: 'fail', detail: t('systemCheck.cameraMissing') };
    }
    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
      } catch (firstErr) {
        const firstType = mapMediaErrorToVoiceType(firstErr);
        if (firstType === 'permission-denied' || firstType === 'service-not-allowed') {
          throw firstErr;
        }
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }
      for (const track of stream.getTracks()) {
        track.stop();
      }
      return { status: 'pass', detail: t('systemCheck.cameraOk') };
    } catch (err) {
      const errType = mapMediaErrorToVoiceType(err);
      if (errType === 'permission-denied' || errType === 'service-not-allowed') {
        return {
          status: 'fail',
          detail: t('systemCheck.cameraDenied'),
          showNewTabHint: true,
        };
      }
      return { status: 'fail', detail: t('systemCheck.cameraMissing') };
    }
  };

  const runMicCheck = async (): Promise<CheckRow> => {
    const hasSpeechApi = Boolean(getSpeechRecognitionConstructor());
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return {
        status: 'fail',
        detail: hasSpeechApi ? t('systemCheck.micMissing') : t('voice.errUnsupported'),
      };
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      for (const track of stream.getTracks()) {
        track.stop();
      }
      if (!hasSpeechApi) {
        return { status: 'fail', detail: t('systemCheck.micNoSpeechApi') };
      }
      return { status: 'pass', detail: t('systemCheck.micOk', { locale }) };
    } catch (err) {
      const errType = mapMediaErrorToVoiceType(err);
      if (errType === 'permission-denied' || errType === 'service-not-allowed') {
        return {
          status: 'fail',
          detail: t('systemCheck.micDenied'),
          showNewTabHint: true,
        };
      }
      return { status: 'fail', detail: t('systemCheck.micMissing') };
    }
  };

  const runInternetCheck = async (): Promise<CheckRow> => {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return { status: 'fail', detail: t('systemCheck.internetOffline') };
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch('/api/health', {
        cache: 'no-store',
        signal: controller.signal,
      });
      if (!res.ok) {
        return { status: 'fail', detail: t('systemCheck.internetOffline') };
      }
      return { status: 'pass', detail: t('systemCheck.internetOk') };
    } catch {
      return { status: 'fail', detail: t('systemCheck.internetOffline') };
    } finally {
      window.clearTimeout(timer);
    }
  };

  const runGeminiCheck = async (): Promise<CheckRow> => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 14000);
    try {
      const res = await fetch('/api/gemini/status', {
        cache: 'no-store',
        signal: controller.signal,
      });
      const data = (await res.json()) as { ok?: boolean; latencyMs?: number; message?: string };
      if (data.ok) {
        return {
          status: 'pass',
          detail: t('systemCheck.geminiOk', { ms: data.latencyMs ?? 0 }),
        };
      }
      return {
        status: 'fail',
        detail: t('systemCheck.geminiFail', { reason: data.message || 'Unavailable' }),
      };
    } catch {
      return {
        status: 'fail',
        detail: t('systemCheck.geminiFail', { reason: 'Network error' }),
      };
    } finally {
      window.clearTimeout(timer);
    }
  };

  const handleRunAll = async () => {
    if (running) return;
    setRunning(true);
    const checking: CheckRow = { status: 'checking', detail: t('systemCheck.checkingLabel') };
    setCamera(checking);
    setMic(checking);
    setInternet(checking);
    setGemini(checking);

    const [netRes, geminiRes] = await Promise.all([runInternetCheck(), runGeminiCheck()]);
    setInternet(netRes);
    setGemini(geminiRes);

    // Run camera and microphone sequentially so mobile Chrome permission prompts don't collide
    const camRes = await runCameraCheck();
    setCamera(camRes);
    const micRes = await runMicCheck();
    setMic(micRes);

    setRunning(false);
  };

  const currentHref = typeof window !== 'undefined' ? window.location.href : '/';

  const items = [
    { key: 'camera', label: t('systemCheck.cameraLabel'), icon: Camera, row: camera },
    { key: 'mic', label: t('systemCheck.micLabel'), icon: Mic, row: mic },
    { key: 'internet', label: t('systemCheck.internetLabel'), icon: Wifi, row: internet },
    { key: 'gemini', label: t('systemCheck.geminiLabel'), icon: Sparkles, row: gemini },
  ] as const;

  return (
    <Card className="p-6" data-testid="system-check-card">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-primary">
            <Activity className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-foreground">
              {t('systemCheck.title')}
            </h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            {t('systemCheck.subtitle')}
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          disabled={running}
          onClick={() => void handleRunAll()}
          data-testid="run-system-check-btn"
        >
          {running ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Activity className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          )}
          <span>{running ? t('systemCheck.runningBtn') : t('systemCheck.runBtn')}</span>
        </Button>
      </div>

      <ul className="mt-5 divide-y divide-border rounded-xl border border-border">
        {items.map((item) => {
          const Icon = item.icon;
          const st = item.row.status;
          const statusColor =
            st === 'pass'
              ? 'text-safe'
              : st === 'fail'
                ? 'text-harmful'
                : st === 'checking'
                  ? 'text-foreground/80'
                  : 'text-muted-foreground';
          const statusDotBg =
            st === 'pass'
              ? 'bg-safe-soft text-safe'
              : st === 'fail'
                ? 'bg-harmful-soft text-harmful'
                : 'bg-muted text-muted-foreground';

          return (
            <li
              key={item.key}
              data-testid={`system-check-${item.key}`}
              className="flex flex-wrap items-start justify-between gap-3 px-4 py-3.5"
            >
              <div className="flex min-w-0 flex-1 items-start gap-3">
                <span
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${statusDotBg}`}
                >
                  <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground">
                    {item.label}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                    {item.row.detail || t('systemCheck.idleLabel')}
                  </p>
                  {item.row.showNewTabHint && (
                    <p className="mt-1 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                      {t('voice.previewBlockHint')}{' '}
                      <a
                        href={currentHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 underline underline-offset-2 hover:text-amber-950 dark:hover:text-white"
                      >
                        <span>{t('voice.openNewTabBtn')}</span>
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </p>
                  )}
                </div>
              </div>

              <span className={`inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold ${statusColor}`}>
                {st === 'pass' && <CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
                {st === 'fail' && <XCircle className="h-4 w-4" aria-hidden="true" />}
                {st === 'checking' && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
                <span>
                  {st === 'pass'
                    ? t('systemCheck.passedLabel')
                    : st === 'fail'
                      ? t('systemCheck.failedLabel')
                      : st === 'checking'
                        ? t('systemCheck.checkingLabel')
                        : t('systemCheck.idleLabel')}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
