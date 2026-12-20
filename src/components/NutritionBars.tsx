import { AlertTriangle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NutritionBasis, NutritionMetric, ProductAnalysis } from '../types/ingredient';
import {
  formatNutrientDisplay,
  normalizeNutritionMetrics,
  NOT_AVAILABLE_LABEL,
} from '../utils/nutritionNormalization';

interface NutritionBarsProps {
  metrics: NutritionMetric[];
  servingSize?: string;
  nutritionBasis?: NutritionBasis;
  analysisSource?: ProductAnalysis['analysisSource'];
}

export function NutritionBars({
  metrics,
  servingSize,
  nutritionBasis,
  analysisSource,
}: NutritionBarsProps) {
  const { t } = useTranslation();
  const normalized = useMemo(
    () =>
      normalizeNutritionMetrics(metrics, {
        servingSize,
        basis: nutritionBasis,
        analysisSource,
      }),
    [metrics, servingSize, nutritionBasis, analysisSource]
  );

  const hasAnyPer100g = normalized.metrics.some(
    (m) => !m.missingOnPack && m.per100gValue !== null && m.per100gValue !== undefined
  );
  const [viewMode, setViewMode] = useState<'per_100g' | 'per_serving'>(
    hasAnyPer100g ? 'per_100g' : 'per_serving'
  );

  const warnings = normalized.metrics.filter((m) => !m.missingOnPack && m.status === 'harmful');
  const effectiveMode: 'per_100g' | 'per_serving' =
    viewMode === 'per_100g' && !hasAnyPer100g ? 'per_serving' : viewMode;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label={t('result.nutritionBasisToggleLabel', 'Nutrition basis')}
          className="inline-flex rounded-xl border border-border bg-muted p-0.5 text-xs"
        >
          <button
            type="button"
            disabled={!hasAnyPer100g}
            aria-pressed={effectiveMode === 'per_100g'}
            onClick={() => setViewMode('per_100g')}
            className={`cursor-pointer rounded-lg px-2.5 py-1 font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
              effectiveMode === 'per_100g'
                ? 'bg-card text-foreground shadow-[var(--shadow-soft-sm)]'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {t('result.per100gToggle', { unit: normalized.servingUnit, defaultValue: `Per 100 ${normalized.servingUnit}` })}
          </button>
          <button
            type="button"
            aria-pressed={effectiveMode === 'per_serving'}
            onClick={() => setViewMode('per_serving')}
            className={`cursor-pointer rounded-lg px-2.5 py-1 font-semibold transition-colors ${
              effectiveMode === 'per_serving'
                ? 'bg-card text-foreground shadow-[var(--shadow-soft-sm)]'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {t('result.perServingToggle', 'Per Serving')}
          </button>
        </div>

        {!hasAnyPer100g && (
          <span className="text-[11px] text-amber-700 dark:text-amber-300">
            {t(
              'result.per100gUnavailableHint',
              'Serving weight missing; showing available values'
            )}
          </span>
        )}
      </div>

      {warnings.length > 0 && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/75 px-3.5 py-3 text-xs text-red-900 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-200"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <span>
            {t('result.nutritionWarningPrefix')}{' '}
            <strong className="font-semibold">
              {warnings.map((w) => `${w.label} (${w.value} ${w.unit})`).join(', ')}
            </strong>
          </span>
        </div>
      )}

      {normalized.metrics.map((metric) => {
        const isMissing = Boolean(metric.missingOnPack);
        const primaryVal =
          effectiveMode === 'per_100g' ? metric.per100gValue : metric.perServingValue;
        const secondaryVal =
          effectiveMode === 'per_100g' ? metric.perServingValue : metric.per100gValue;
        const secondaryLabel =
          effectiveMode === 'per_100g'
            ? servingSize
              ? `serving`
              : 'serving'
            : `100 ${normalized.servingUnit}`;

        const numericForBar =
          !isMissing && typeof metric.perServingValue === 'number'
            ? metric.perServingValue
            : !isMissing && typeof primaryVal === 'number'
              ? primaryVal
              : 0;
        const pct =
          isMissing || metric.dailyLimit <= 0
            ? 0
            : Math.min(100, Math.round((numericForBar / metric.dailyLimit) * 100));
        const barColor = isMissing
          ? 'bg-muted-foreground/30'
          : metric.status === 'safe'
            ? 'bg-safe'
            : metric.status === 'caution'
              ? 'bg-caution'
              : 'bg-harmful';

        const statusLabel = isMissing
          ? t('result.missingShort', 'Not listed')
          : t(`result.safetyCounts.${metric.status}`);

        return (
          <div key={metric.key} className="space-y-1.5">
            <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
              <div className="flex items-center gap-2">
                <span className="font-medium text-slate-900 dark:text-slate-100">
                  {metric.label}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  ({statusLabel})
                </span>
              </div>
              <div className="text-right font-mono text-xs text-slate-700 tabular-nums dark:text-slate-300">
                {isMissing || primaryVal === null || primaryVal === undefined ? (
                  <span className="font-sans italic text-slate-500 dark:text-slate-400">
                    {t('result.notAvailableOnPack', NOT_AVAILABLE_LABEL)}
                  </span>
                ) : (
                  <>
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {formatNutrientDisplay(primaryVal, metric.unit, isMissing)}
                    </span>
                    {secondaryVal !== null &&
                      secondaryVal !== undefined &&
                      secondaryVal !== primaryVal && (
                        <span className="ml-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          ({formatNutrientDisplay(secondaryVal, metric.unit, false)} / {secondaryLabel})
                        </span>
                      )}
                    <span className="mx-1.5 text-slate-400" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">
                      {pct}% {t('result.dailyLimitPrefix')}
                    </span>
                  </>
                )}
              </div>
            </div>
            <div
              role="progressbar"
              aria-label={metric.label}
              aria-valuenow={pct}
              aria-valuemin={0}
              aria-valuemax={100}
              className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800/80"
            >
              <div
                className={`h-full rounded-full transition-[width] duration-500 ${barColor}`}
                style={{ width: isMissing ? '0%' : `${Math.max(pct, 3)}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
