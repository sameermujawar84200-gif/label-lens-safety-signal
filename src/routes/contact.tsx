import { createFileRoute } from '@tanstack/react-router';
import { CheckCircle2 } from 'lucide-react';
import { FormEvent, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Card, Input, Select, Textarea } from '../components/ui';

function ContactPage() {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [topic, setTopic] = useState('INS Additive Feedback');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
    if (!name.trim() || !emailValid || !message.trim()) {
      setError(t('contact.errorRequired'));
      return;
    }
    setError(null);
    setSubmitted(true);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-12 sm:px-6 lg:py-16">
      <div>
        <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-foreground sm:text-[42px] sm:leading-[1.12]">
          {t('contact.title')}
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-muted-foreground">
          {t('contact.subtitle')}
        </p>
      </div>

      {submitted ? (
        <Card tone="emerald" role="status" className="p-7 text-foreground">
          <div className="flex items-center gap-2.5">
            <CheckCircle2
              className="h-5 w-5 text-primary"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <h2 className="font-display text-lg font-bold">{t('contact.successTitle')}</h2>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{t('contact.successDesc')}</p>
        </Card>
      ) : (
        <Card className="p-7">
          <form onSubmit={handleSubmit} noValidate className="space-y-5">
            {error && (
              <div
                role="alert"
                className="rounded-[12px] border border-harmful/25 bg-harmful-soft px-4 py-2.5 text-xs font-medium text-harmful-foreground"
              >
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="contact-name"
                className="block text-xs font-semibold text-foreground"
              >
                {t('contact.nameLabel')}
              </label>
              <Input
                id="contact-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1.5"
              />
            </div>

            <div>
              <label
                htmlFor="contact-email"
                className="block text-xs font-semibold text-foreground"
              >
                {t('contact.emailLabel')}
              </label>
              <Input
                id="contact-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5"
              />
            </div>

            <div>
              <label
                htmlFor="contact-topic"
                className="block text-xs font-semibold text-foreground"
              >
                {t('contact.topicLabel')}
              </label>
              <Select
                id="contact-topic"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="mt-1.5"
              >
                <option value="INS Additive Feedback">INS Additive Feedback</option>
                <option value="Product Suggestion">Product Suggestion</option>
                <option value="Translation Improvement">Translation Improvement</option>
              </Select>
            </div>

            <div>
              <label
                htmlFor="contact-message"
                className="block text-xs font-semibold text-foreground"
              >
                {t('contact.messageLabel')}
              </label>
              <Textarea
                id="contact-message"
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="mt-1.5"
              />
            </div>

            <Button type="submit" variant="primary" size="md">
              {t('contact.submitBtn')}
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}

export const Route = createFileRoute('/contact')({
  head: () => ({
    meta: [
      { title: 'Contact | LabelSense' },
      { name: 'description', content: 'Send feedback or get in touch with the LabelSense team.' },
      { property: 'og:title', content: 'Contact | LabelSense' },
      { property: 'og:description', content: 'Send feedback or get in touch with the LabelSense team.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: ContactPageRoute,
});

function ContactPageRoute() {

  return (
    <ContactPage />
  );
}
