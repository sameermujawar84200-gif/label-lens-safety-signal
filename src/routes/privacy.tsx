import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Card } from '../components/ui';

function PrivacyPage() {
  const { t } = useTranslation();

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-12 sm:px-6 lg:py-16">
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-foreground sm:text-[42px] sm:leading-[1.12]">
          {t('privacy.title')}
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
          {t('privacy.subtitle')}
        </p>
      </div>

      <Card className="p-7">
        <h2 className="font-display text-lg font-bold tracking-tight text-foreground">
          {t('privacy.privacyHeading')}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {t('privacy.privacyBody')}
        </p>
      </Card>

      <div className="rounded-[24px] border border-caution/25 bg-caution-soft p-7">
        <h2 className="font-display text-lg font-bold tracking-tight text-caution-foreground">
          {t('privacy.disclaimerHeading')}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-caution-foreground/90">
          {t('privacy.disclaimerBody')}
        </p>
      </div>
    </div>
  );
}

export const Route = createFileRoute('/privacy')({
  head: () => ({
    meta: [
      { title: 'Privacy and disclaimer | LabelSense' },
      { name: 'description', content: 'How LabelSense handles your data on this device, and its informational-use disclaimer.' },
      { property: 'og:title', content: 'Privacy and disclaimer | LabelSense' },
      { property: 'og:description', content: 'How LabelSense handles your data on this device, and its informational-use disclaimer.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: PrivacyPageRoute,
});

function PrivacyPageRoute() {

  return (
    <PrivacyPage />
  );
}
