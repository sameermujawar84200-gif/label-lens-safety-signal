import { AlertTriangle, CheckCircle2, ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { HiddenSugarMatch, MisleadingClaimFlag } from '../types/ingredient';
import { Card } from './ui';

interface DetectorsPanelProps {
  hiddenSugars: HiddenSugarMatch[];
  claimFlags: MisleadingClaimFlag[];
}

export function DetectorsPanel({ hiddenSugars, claimFlags }: DetectorsPanelProps) {
  const { t } = useTranslation();

  if (hiddenSugars.length === 0 && claimFlags.length === 0) {
    return null;
  }

  return (
    <section className="grid grid-cols-1 gap-6 md:grid-cols-2">
      <Card className="p-6">
        <h2 className="font-display text-base font-bold text-foreground">
          {t('result.hiddenSugarTitle')}
        </h2>
        {hiddenSugars.length === 0 ? (
          <p className="mt-3 flex items-center gap-2 text-xs text-safe">
            <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>{t('result.noHiddenSugar')}</span>
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {hiddenSugars.map((match) => (
              <li
                key={`${match.alias}-${match.ingredientName}`}
                className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/75 px-3.5 py-2.5 text-xs text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
              >
                <AlertTriangle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <div>
                  <span className="font-semibold capitalize">{match.alias}</span>
                  <span className="mx-1.5 text-amber-700/70" aria-hidden="true">
                    ·
                  </span>
                  <span>{match.ingredientName}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="p-6">
        <h2 className="font-display text-base font-bold text-foreground">
          {t('result.claimsCheckTitle')}
        </h2>
        {claimFlags.length === 0 ? (
          <p className="mt-3 text-xs text-muted-foreground">
            {t('result.noClaimsListed')}
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {claimFlags.map((flag) => {
              const isMisleading = flag.verdict === 'misleading';
              const isCaution = flag.verdict === 'caution';
              const Icon = isMisleading
                ? ShieldAlert
                : isCaution
                  ? AlertTriangle
                  : CheckCircle2;
              const style = isMisleading
                ? 'border-red-200 bg-red-50/80 text-red-950 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200'
                : isCaution
                  ? 'border-amber-200 bg-amber-50/75 text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200'
                  : 'border-safe/25 bg-safe-soft text-safe-foreground';
              return (
                <li key={flag.claim} className={`rounded-xl border px-3.5 py-2.5 text-xs ${style}`}>
                  <div className="flex items-center gap-1.5 font-semibold">
                    <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>&ldquo;{flag.claim}&rdquo;</span>
                  </div>
                  <p className="mt-1 opacity-90">{flag.reason}</p>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </section>
  );
}
