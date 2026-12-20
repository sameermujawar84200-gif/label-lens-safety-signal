import { AlertOctagon, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from '@tanstack/react-router';
import { AllergenAlertItem, ProductAnalysis } from '../types/ingredient';

interface AllergenBannerProps {
  alerts: AllergenAlertItem[];
  allergenVerification?: ProductAnalysis['allergenVerification'];
}

export function AllergenBanner({ alerts, allergenVerification }: AllergenBannerProps) {
  const { t } = useTranslation();
  const isInsufficient = allergenVerification?.status === 'insufficient';
  const mayContainMentions = allergenVerification?.mayContainMentions || [];

  return (
    <div className="space-y-3">
      {/* Separate Red Section for Confirmed Personal Allergen / Diet Warnings */}
      {alerts.length > 0 && (
        <div
          role="alert"
          data-testid="allergen-red-section"
          className="allergen-alert-pulse rounded-2xl border border-red-300/90 bg-red-50/90 p-5 text-red-950 dark:border-red-800/90 dark:bg-red-950/45 dark:text-red-100"
        >
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-100 text-red-600 dark:bg-red-900/60 dark:text-red-300">
                <AlertOctagon className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-sm font-bold">{t('result.allergenBannerTitle')}</h2>
                <p className="mt-0.5 text-xs text-red-800 dark:text-red-200">
                  {t('result.allergenMatchPrefix')}
                </p>
                <ul className="mt-2.5 space-y-1.5 text-sm">
                  {alerts.map((alert) => {
                    const label =
                      alert.type === 'allergy'
                        ? t(`profile.allergenLabels.${alert.key}`)
                        : t(`profile.dietLabels.${alert.key}`);
                    return (
                      <li key={`${alert.type}-${alert.key}`} className="flex flex-wrap items-baseline gap-1.5">
                        <span className="font-semibold">{label}:</span>
                        <span className="text-red-900 dark:text-red-200">
                          {alert.matchedIngredients.join(', ')}
                        </span>
                        {alert.hiddenMatches && alert.hiddenMatches.length > 0 && (
                          <span className="font-mono text-xs text-red-700 dark:text-red-300">
                            ({t('result.hiddenAllergenTag')}: {alert.hiddenMatches.join(', ')})
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
            <Link
              to="/profile"
              className="inline-flex h-9 shrink-0 items-center whitespace-nowrap rounded-xl border border-harmful/35 bg-card px-3.5 text-xs font-semibold text-harmful-foreground transition-colors hover:bg-harmful-soft"
            >
              {t('result.editProfileBtn')}
            </Link>
          </div>
        </div>
      )}

      {/* Amber Note when Label is Incomplete, Blurry, Estimated, or Says "May Contain" — Never Say Safe */}
      {isInsufficient && (
        <div
          role="status"
          data-testid="allergen-insufficient-banner"
          className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-amber-300/90 bg-amber-50/90 px-5 py-4 text-sm text-amber-950 dark:border-amber-800/80 dark:bg-amber-950/40 dark:text-amber-100"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-semibold">
                {t(
                  'result.allergenInsufficientNote',
                  'Insufficient information to verify allergens, please check the pack.'
                )}
              </p>
              {(allergenVerification?.reason || mayContainMentions.length > 0) && (
                <p className="text-xs text-amber-900/90 dark:text-amber-200">
                  {mayContainMentions.length > 0
                    ? `${t('result.mayContainDetectedLabel', 'Label advisory')}: ${mayContainMentions.join('; ')}`
                    : allergenVerification?.reason}
                </p>
              )}
            </div>
          </div>
          <Link
            to="/profile"
            className="shrink-0 text-xs font-semibold text-amber-900 underline underline-offset-2 hover:text-amber-700 dark:text-amber-200 dark:hover:text-amber-100"
          >
            {t('result.editProfileBtn')}
          </Link>
        </div>
      )}

      {/* Green Safe Banner ONLY when there are no alerts AND allergen info is complete & verified */}
      {alerts.length === 0 && !isInsufficient && (
        <div
          role="status"
          data-testid="allergen-safe-banner"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-safe/25 bg-safe-soft px-5 py-3.5 text-sm text-safe-foreground"
        >
          <div className="flex items-center gap-2.5">
            <CheckCircle2
              className="h-5 w-5 shrink-0 text-safe"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span className="font-medium">{t('result.allergenSafeBanner')}</span>
          </div>
          <Link
            to="/profile"
            className="text-xs font-semibold text-primary underline underline-offset-2 hover:text-safe-foreground"
          >
            {t('result.editProfileBtn')}
          </Link>
        </div>
      )}
    </div>
  );
}
