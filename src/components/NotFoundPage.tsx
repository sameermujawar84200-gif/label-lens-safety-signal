import { useTranslation } from 'react-i18next';
import { Link } from '@tanstack/react-router';

export function NotFoundPage() {
  const { t } = useTranslation();

  return (
    <div className="mx-auto flex max-w-xl flex-col items-center px-4 py-24 text-center sm:px-6">
      <p className="gradient-text-brand font-display text-6xl font-extrabold tracking-tight tabular-nums">
        {t('notFound.code')}
      </p>
      <h1 className="mt-4 font-display text-2xl font-bold tracking-tight text-foreground">
        {t('notFound.title')}
      </h1>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {t('notFound.desc')}
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link
          to="/"
          className="bg-gradient-brand inline-flex h-11 items-center rounded-[12px] px-6 text-sm font-semibold text-white shadow-[0_8px_24px_-6px_hsl(160_84%_39%/0.45)] transition-all hover:opacity-95 active:scale-[0.97]"
        >
          {t('notFound.homeBtn')}
        </Link>
        <Link
          to="/scan"
          className="inline-flex h-11 items-center rounded-[12px] border border-border bg-card px-6 text-sm font-semibold text-foreground shadow-[var(--shadow-soft-sm)] transition-colors hover:bg-muted"
        >
          {t('notFound.scanBtn')}
        </Link>
      </div>
    </div>
  );
}
