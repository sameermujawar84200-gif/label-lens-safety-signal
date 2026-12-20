import { AlertCircle, Info, TrendingDown, TrendingUp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ExplainableScoreResult } from '../types/ingredient';
import { SCORE_ESTIMATE_DISCLAIMER } from '../utils/score';
import { Card } from './ui';

interface WhyThisScorePanelProps {
  scoreResult: ExplainableScoreResult;
}

export function WhyThisScorePanel({ scoreResult }: WhyThisScorePanelProps) {
  const { t } = useTranslation();

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-foreground">
            {t('result.whyScoreTitle')}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {t('result.whyScoreFormula')}
          </p>
        </div>
        <span className="font-mono text-sm font-semibold text-foreground/80 tabular-nums">
          90 base → {scoreResult.score}/100
        </span>
      </div>

      <div className="mt-4 rounded-xl border border-safe/25 bg-safe-soft px-4 py-3 text-sm text-safe-foreground">
        {scoreResult.goalAdvice}
      </div>

      <div className="mt-5 grid grid-cols-1 gap-8 md:grid-cols-2">
        <div>
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-safe">
            <TrendingUp className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>{t('result.raisedByTitle')}</span>
          </h3>
          {scoreResult.raisedBy.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              {t('result.noPositiveDrivers')}
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-slate-200/75 dark:divide-slate-800">
              {scoreResult.raisedBy.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {item.label}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                      {item.reason}
                    </p>
                    {item.evidence && (
                      <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-slate-600 dark:text-slate-300">
                          {t('result.evidenceLabel', 'Evidence')}:{' '}
                        </span>
                        {item.evidence}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-xs font-bold text-safe tabular-nums">
                    +{item.delta}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div>
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400">
            <TrendingDown className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>{t('result.loweredByTitle')}</span>
          </h3>
          {scoreResult.loweredBy.length === 0 ? (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              {t('result.noNegativeDrivers')}
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-slate-200/75 dark:divide-slate-800">
              {scoreResult.loweredBy.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {item.label}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                      {item.reason}
                    </p>
                    {item.evidence && (
                      <p className="mt-1 text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-slate-600 dark:text-slate-300">
                          {t('result.evidenceLabel', 'Evidence')}:{' '}
                        </span>
                        {item.evidence}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0 font-mono text-xs font-bold text-red-700 tabular-nums dark:text-red-400">
                    {item.delta}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Missing information that lowers confidence */}
      {scoreResult.missingInformation && scoreResult.missingInformation.length > 0 && (
        <div
          data-testid="missing-info-panel"
          className="mt-5 rounded-xl border border-amber-200/90 bg-amber-50/70 p-4 dark:border-amber-900/60 dark:bg-amber-950/25"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('result.missingInfoTitle', 'Missing information')}</span>
            </h3>
            <span className="font-mono text-[11px] font-semibold text-amber-800 tabular-nums dark:text-amber-300">
              {t('extras.confidenceLabel')}: {t(`extras.confidence${scoreResult.adjustedConfidence}`)}
            </span>
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-amber-900/90 dark:text-amber-200/90">
            {scoreResult.missingInformation.map((info, idx) => (
              <li key={idx}>{info}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Required informational estimate disclaimer */}
      <div
        role="note"
        data-testid="score-disclaimer-note"
        className="mt-4 flex items-start gap-2 rounded-xl border border-border bg-muted/60 px-3.5 py-2.5 text-xs text-muted-foreground"
      >
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" strokeWidth={1.75} aria-hidden="true" />
        <span>
          {t('result.scoreEstimateDisclaimer', scoreResult.disclaimerNote || SCORE_ESTIMATE_DISCLAIMER)}
        </span>
      </div>
    </Card>
  );
}
