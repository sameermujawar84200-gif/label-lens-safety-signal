import { createFileRoute } from '@tanstack/react-router';
import { useAppState } from '../context/AppStateContext';
import {
  Compass,
  Contrast,
  MonitorSmartphone,
  RotateCcw,
  Sparkles,
  Trash2,
  Type,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from '@tanstack/react-router';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { SystemCheckCard } from '../components/SystemCheckCard';
import { Button, Card, Toast } from '../components/ui';
import { setAppLanguage } from '../i18n';
import { SupportedLanguage, ThemeMode } from '../types/ingredient';

interface SettingsPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  largeText?: boolean;
  highContrast?: boolean;
  onToggleLargeText?: () => void;
  onToggleHighContrast?: () => void;
  onResetProfile: () => void;
  onClearHistory: () => void;
  onLoadDemoSuite: () => void;
  onReplayTour: () => void;
}

function SettingsPage({
  theme,
  onToggleTheme,
  largeText = false,
  highContrast = false,
  onToggleLargeText,
  onToggleHighContrast,
  onResetProfile,
  onClearHistory,
  onLoadDemoSuite,
  onReplayTour,
}: SettingsPageProps) {
  const { t, i18n } = useTranslation();
  const currentLang = (i18n.language?.slice(0, 2) || 'en') as SupportedLanguage;
  const [notice, setNotice] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const handleResetAllData = () => {
    onResetProfile();
    onClearHistory();
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem('labelsense_tour_seen');
    }
    showNotice(t('settings.resetAllSuccess'));
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10 sm:px-6 lg:py-12">
      <Toast message={notice} tone="success" onDismiss={() => setNotice(null)} />

      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-foreground sm:text-[42px] sm:leading-[1.12]">
          {t('settings.title')}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {t('settings.subtitle')}
        </p>
      </div>

      {/* Language & Appearance */}
      <Card className="grid grid-cols-1 gap-6 p-6 sm:grid-cols-2">
        <div>
          <h2 className="font-display text-base font-bold text-foreground">
            {t('settings.languageTitle')}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {t('settings.languageDesc')}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {(
              [
                { code: 'en', label: 'English' },
                { code: 'hi', label: 'हिन्दी' },
                { code: 'mr', label: 'मराठी' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.code}
                type="button"
                aria-pressed={currentLang === opt.code}
                onClick={() => setAppLanguage(opt.code)}
                className={`min-h-[40px] cursor-pointer rounded-[12px] border px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                  currentLang === opt.code
                    ? 'border-primary/50 bg-primary/10 text-primary'
                    : 'border-border bg-muted/50 text-foreground hover:bg-muted'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <h2 className="font-display text-base font-bold text-foreground">
            {t('settings.themeTitle')}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {t('settings.themeDesc')}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={theme === 'light'}
              onClick={() => {
                if (theme !== 'light') onToggleTheme();
              }}
              className={`min-h-[40px] cursor-pointer rounded-[12px] border px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                theme === 'light'
                  ? 'border-primary/50 bg-primary/10 text-primary'
                  : 'border-border bg-muted/50 text-foreground hover:bg-muted'
              }`}
            >
              {t('settings.themeLightOption')}
            </button>
            <button
              type="button"
              aria-pressed={theme === 'dark'}
              onClick={() => {
                if (theme !== 'dark') onToggleTheme();
              }}
              className={`min-h-[40px] cursor-pointer rounded-[12px] border px-4 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                theme === 'dark'
                  ? 'border-primary/50 bg-primary/10 text-primary'
                  : 'border-border bg-muted/50 text-foreground hover:bg-muted'
              }`}
            >
              {t('settings.themeDarkOption')}
            </button>
          </div>
        </div>
      </Card>

      {/* Accessibility Extras: Large Text & High-Contrast Mode */}
      <Card className="p-6" data-testid="accessibility-settings-card">
        <h2 className="font-display text-base font-bold text-foreground">
          {t('elevation.a11yTitle', 'Accessibility')}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {t(
            'elevation.a11yDesc',
            'Make text bigger or boost contrast for comfortable reading in any lighting.'
          )}
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            aria-pressed={largeText}
            onClick={() => onToggleLargeText?.()}
            data-testid="toggle-large-text-btn"
            className={`flex min-h-[56px] cursor-pointer items-center justify-between gap-3 rounded-[16px] border px-4 py-3 text-left transition-all focus-visible:outline-2 focus-visible:outline-ring ${
              largeText
                ? 'border-primary/50 bg-primary/10 text-foreground'
                : 'border-border bg-muted/40 text-foreground hover:bg-muted/70'
            }`}
          >
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-card text-primary shadow-xs">
                <Type className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold">
                  {t('elevation.a11yLargeText', 'Large text mode')}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t(
                    'elevation.a11yLargeTextDesc',
                    'Increases base typography across every page for easier reading.'
                  )}
                </p>
              </div>
            </div>
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                largeText
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-card text-muted-foreground ring-1 ring-border'
              }`}
            >
              {largeText ? t('elevation.a11yOn', 'On') : t('elevation.a11yOff', 'Off')}
            </span>
          </button>

          <button
            type="button"
            aria-pressed={highContrast}
            onClick={() => onToggleHighContrast?.()}
            data-testid="toggle-high-contrast-btn"
            className={`flex min-h-[56px] cursor-pointer items-center justify-between gap-3 rounded-[16px] border px-4 py-3 text-left transition-all focus-visible:outline-2 focus-visible:outline-ring ${
              highContrast
                ? 'border-primary/50 bg-primary/10 text-foreground'
                : 'border-border bg-muted/40 text-foreground hover:bg-muted/70'
            }`}
          >
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-card text-primary shadow-xs">
                <Contrast className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-semibold">
                  {t('elevation.a11yHighContrast', 'High-contrast mode')}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t(
                    'elevation.a11yHighContrastDesc',
                    'Sharpens borders, text contrast, and keyboard focus outlines.'
                  )}
                </p>
              </div>
            </div>
            <span
              className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                highContrast
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-card text-muted-foreground ring-1 ring-border'
              }`}
            >
              {highContrast ? t('elevation.a11yOn', 'On') : t('elevation.a11yOff', 'Off')}
            </span>
          </button>
        </div>
      </Card>

      {/* Judge / Offline Demo Mode */}
      <Card tone="emerald" className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-xl">
            <div className="flex items-center gap-2 text-xs font-semibold text-primary">
              <Sparkles className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('settings.demoBadge')}</span>
            </div>
            <h2 className="mt-1 font-display text-lg font-bold text-foreground">
              {t('settings.demoTitle')}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {t('settings.demoDesc')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="gradient"
              size="md"
              onClick={() => {
                onLoadDemoSuite();
                showNotice(t('settings.demoLoadedToast'));
              }}
            >
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('settings.loadDemoBtn')}</span>
            </Button>
            <Link
              to="/history"
              className="inline-flex h-10 items-center rounded-[12px] border border-border bg-card px-4 text-xs font-semibold text-foreground shadow-[var(--shadow-soft-sm)] transition-colors hover:bg-muted"
            >
              {t('nav.history')}
            </Link>
          </div>
        </div>
      </Card>

      {/* PWA Install & Onboarding Tour */}
      <section className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Card className="p-6">
          <div className="flex items-center gap-2 text-primary">
            <MonitorSmartphone className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-foreground">
              {t('settings.pwaTitle')}
            </h2>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
            {t('settings.pwaDesc')}
          </p>
          <div className="mt-4">
            <PWAInstallButton />
          </div>
        </Card>

        <Card className="p-6">
          <div className="flex items-center gap-2 text-primary">
            <Compass className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-foreground">
              {t('settings.tourTitle')}
            </h2>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
            {t('settings.tourDesc')}
          </p>
          <Button variant="secondary" size="sm" onClick={onReplayTour} className="mt-4">
            <Compass className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{t('settings.replayTourBtn')}</span>
          </Button>
        </Card>
      </section>

      {/* Data Reset Controls */}
      <Card className="p-6">
        <h2 className="font-display text-base font-bold text-foreground">
          {t('settings.dataTitle')}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {t('settings.dataDesc')}
        </p>

        <div className="mt-4 flex flex-wrap gap-3">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              onResetProfile();
              showNotice(t('settings.profileResetSuccess'));
            }}
          >
            <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{t('settings.resetProfileBtn')}</span>
          </Button>

          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              onClearHistory();
              showNotice(t('settings.historyClearedSuccess'));
            }}
          >
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{t('settings.clearHistoryBtn')}</span>
          </Button>

          <Button variant="danger" size="sm" onClick={handleResetAllData}>
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{t('settings.resetAllBtn')}</span>
          </Button>
        </div>
      </Card>

      <SystemCheckCard />
    </div>
  );
}

export const Route = createFileRoute('/settings')({
  head: () => ({
    meta: [
      { title: 'Settings | LabelSense' },
      { name: 'description', content: 'Theme, language, accessibility, demo data and app install options for LabelSense.' },
      { property: 'og:title', content: 'Settings | LabelSense' },
      { property: 'og:description', content: 'Theme, language, accessibility, demo data and app install options for LabelSense.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: SettingsPageRoute,
});

function SettingsPageRoute() {
  const s = useAppState();
  return (
    <SettingsPage
      theme={s.theme}
      onToggleTheme={s.toggleTheme}
      largeText={s.largeText}
      highContrast={s.highContrast}
      onToggleLargeText={s.toggleLargeText}
      onToggleHighContrast={s.toggleHighContrast}
      onResetProfile={s.resetProfile}
      onClearHistory={s.clearHistory}
      onLoadDemoSuite={s.loadDemoSuite}
      onReplayTour={s.openTour}
    />
  );
}
