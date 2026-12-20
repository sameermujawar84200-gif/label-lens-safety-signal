import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Card,
} from '../components/ui';

function FaqPage() {
  const { t } = useTranslation();
  const items = t('faq.items', { returnObjects: true }) as Array<{ q: string; a: string }>;

  return (
    <div className="mx-auto max-w-[900px] space-y-8 px-4 py-12 sm:px-6 lg:py-16">
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-foreground sm:text-[42px] sm:leading-[1.12]">
          {t('faq.title')}
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground sm:text-base">
          {t('faq.subtitle')}
        </p>
      </div>

      <Card className="overflow-hidden">
        <Accordion type="single" collapsible defaultValue="faq-0">
          {items.map((item, idx) => (
            <AccordionItem key={item.q} value={`faq-${idx}`}>
              <AccordionTrigger>{item.q}</AccordionTrigger>
              <AccordionContent>{item.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </Card>
    </div>
  );
}

export const Route = createFileRoute('/faq')({
  head: () => ({
    meta: [
      { title: 'FAQ | LabelSense' },
      { name: 'description', content: 'Answers to common questions about scanning, safety ratings, languages and privacy.' },
      { property: 'og:title', content: 'FAQ | LabelSense' },
      { property: 'og:description', content: 'Answers to common questions about scanning, safety ratings, languages and privacy.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: FaqPageRoute,
});

function FaqPageRoute() {

  return (
    <FaqPage />
  );
}
