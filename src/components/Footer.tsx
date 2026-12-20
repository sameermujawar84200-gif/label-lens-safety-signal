import { Leaf } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from '@tanstack/react-router';

export function Footer() {
  const { t } = useTranslation();

  return (
    <footer className="hidden border-t border-border bg-card pb-14 pt-16 text-sm text-muted-foreground md:block">
      <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-5">
            <Link
              to="/"
              className="inline-flex items-center gap-2.5 font-display text-lg font-extrabold tracking-tight text-foreground"
            >
              <span className="bg-gradient-brand flex h-8 w-8 items-center justify-center rounded-full text-white shadow-[0_4px_12px_-2px_hsl(160_84%_39%/0.45)]">
                <Leaf className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
              </span>
              <span>{t('brand')}</span>
            </Link>
            <p className="mt-4 max-w-sm leading-relaxed text-muted-foreground">
              {t('footer.tagline')}
            </p>
            <p className="mt-4 text-xs text-muted-foreground/80">
              English · हिन्दी · मराठी · FSSAI 202-item reference
            </p>
          </div>

          <div className="md:col-span-2">
            <h2 className="font-display text-sm font-bold text-foreground">
              {t('footer.explore')}
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/scan" className="transition-colors hover:text-primary">
                  {t('nav.scan')}
                </Link>
              </li>
              <li>
                <Link to="/ask" className="transition-colors hover:text-primary">
                  {t('nav.ask')}
                </Link>
              </li>
              <li>
                <Link to="/compare" className="transition-colors hover:text-primary">
                  {t('nav.compare')}
                </Link>
              </li>
              <li>
                <Link to="/dashboard" className="transition-colors hover:text-primary">
                  {t('nav.dashboard')}
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2">
            <h2 className="font-display text-sm font-bold text-foreground">
              Account
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/history" className="transition-colors hover:text-primary">
                  {t('nav.history')}
                </Link>
              </li>
              <li>
                <Link to="/profile" className="transition-colors hover:text-primary">
                  {t('nav.profile')}
                </Link>
              </li>
              <li>
                <Link to="/settings" className="transition-colors hover:text-primary">
                  {t('nav.settings')}
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <h2 className="font-display text-sm font-bold text-foreground">
              {t('footer.company')}
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/about" className="transition-colors hover:text-primary">
                  {t('footer.about')}
                </Link>
              </li>
              <li>
                <Link to="/faq" className="transition-colors hover:text-primary">
                  {t('footer.faq')}
                </Link>
              </li>
              <li>
                <Link to="/contact" className="transition-colors hover:text-primary">
                  {t('footer.contact')}
                </Link>
              </li>
              <li>
                <Link to="/privacy" className="transition-colors hover:text-primary">
                  {t('footer.privacy')}
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-6 text-xs text-muted-foreground">
          <p className="leading-relaxed">
            {t('elevation.trustPrivacyNote')} · {t('elevation.trustDisclaimerShort')}
          </p>
        </div>

        <div className="mt-4 flex flex-col justify-between gap-2 text-xs text-muted-foreground/85 sm:flex-row">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              &copy; {new Date().getFullYear()} {t('brand')}
            </span>
            <span aria-hidden="true">·</span>
            <a
              href="https://world.openfoodfacts.org/"
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-border underline-offset-2 transition-colors hover:text-primary"
            >
              {t('footer.imageSourceCredit')}
            </a>
          </div>
          <span>{t('footer.rights')}</span>
        </div>
      </div>
    </footer>
  );
}
