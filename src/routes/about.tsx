import { createFileRoute } from '@tanstack/react-router';
import { ShieldCheck, Database, Lock, Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from '@tanstack/react-router';
import { Badge, Card } from '../components/ui';

function AboutPage() {
  const { t } = useTranslation();

  const sources = [
    'FSSAI INS Index (202)',
    'WHO / Codex Alimentarius',
    'EFSA Additive Reviews',
    'Open Food Facts',
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-12 sm:px-6 lg:py-16">
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-foreground sm:text-[42px] sm:leading-[1.12]">
          {t('about.title')}
        </h1>
        <p className="mt-3 text-base leading-relaxed text-muted-foreground">
          {t('about.subtitle')}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Card className="p-7">
          <h2 className="font-display text-lg font-bold tracking-tight text-foreground">
            {t('about.missionTitle')}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {t('about.missionBody')}
          </p>
        </Card>

        <Card className="p-7">
          <h2 className="font-display text-lg font-bold tracking-tight text-foreground">
            {t('about.scoringTitle')}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {t('about.scoringBody')}
          </p>
        </Card>
      </div>

      <Card className="space-y-4 p-7">
        <div className="flex items-center gap-2 text-primary">
          <Database className="h-4 w-4" strokeWidth={1.85} aria-hidden="true" />
          <h2 className="font-display text-lg font-bold tracking-tight text-foreground">
            {t('elevation.builtWithTitle')}
          </h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {sources.map((src) => (
            <Badge key={src} tone="safe">
              <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{src}</span>
            </Badge>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-3 border-t border-border pt-4 text-xs text-muted-foreground sm:grid-cols-2">
          <p className="flex items-start gap-2 leading-relaxed">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" strokeWidth={1.8} aria-hidden="true" />
            <span>{t('elevation.trustPrivacyNote')}</span>
          </p>
          <p className="flex items-start gap-2 leading-relaxed">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-caution" strokeWidth={1.8} aria-hidden="true" />
            <span>{t('elevation.trustDisclaimerShort')}</span>
          </p>
        </div>
      </Card>

      <div className="flex flex-wrap items-center gap-3">
        <Link
          to="/scan"
          className="bg-gradient-brand inline-flex h-11 items-center rounded-[12px] px-6 text-sm font-semibold text-white shadow-[0_8px_24px_-6px_hsl(160_84%_39%/0.45)] transition-all hover:opacity-95 active:scale-[0.97]"
        >
          {t('nav.scanCta')}
        </Link>
        <Link
          to="/privacy"
          className="inline-flex h-11 items-center rounded-[12px] border border-border bg-card px-5 text-sm font-semibold text-foreground shadow-[var(--shadow-soft-sm)] transition-colors hover:bg-muted"
        >
          {t('privacy.title')}
        </Link>
      </div>
    </div>
  );
}

export const Route = createFileRoute('/about')({
  head: () => ({
    meta: [
      { title: 'About LabelSense' },
      { name: 'description', content: 'How LabelSense reads labels, scores products and uses the FSSAI additive reference.' },
      { property: 'og:title', content: 'About LabelSense' },
      { property: 'og:description', content: 'How LabelSense reads labels, scores products and uses the FSSAI additive reference.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: AboutPageRoute,
});

function AboutPageRoute() {

  return (
    <AboutPage />
  );
}
