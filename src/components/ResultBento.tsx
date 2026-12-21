import { Link } from '@tanstack/react-router';
import {
  ArrowRight,
  Candy,
  ChevronDown,
  Droplets,
  FlaskConical,
  Leaf,
  Megaphone,
  Sparkles,
  Waves,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn } from '../lib/utils';
import {
  MisleadingClaimFlag,
  NutritionMetric,
  ProductAnalysis,
  ProductIngredient,
  SafetyLevel,
} from '../types/ingredient';
import { getScoreCategory } from '../utils/analysisLogic';
import { HealthierAlternativeItem } from '../utils/extraFeatures';
import { IngredientBadge } from './IngredientBadge';

const bentoCard =
  'rounded-[20px] border border-border bg-card p-5 text-card-foreground shadow-[var(--shadow-soft)] transition-shadow duration-200 hover:shadow-[var(--shadow-float)] sm:p-6';

/** Safe / Moderate / High Risk, from the same score bands as the gauge. */
export function VerdictBadge({ score, className }: { score: number; className?: string }) {
  const { t } = useTranslation();
  const category = getScoreCategory(score);
  const tone =
    category === 'good'
      ? 'border-safe/30 bg-safe-soft text-safe-foreground'
      : category === 'moderate'
        ? 'border-caution/40 bg-caution-soft text-caution-foreground'
        : 'border-harmful/30 bg-harmful-soft text-harmful-foreground';
  const dot =
    category === 'good' ? 'text-safe' : category === 'moderate' ? 'text-caution' : 'text-harmful';
  const label =
    category === 'good'
      ? t('fresh.verdict.safe')
      : category === 'moderate'
        ? t('fresh.verdict.moderate')
        : t('fresh.verdict.highRisk');

  return (
    <span
      data-testid="verdict-badge"
      className={cn(
        'inline-flex items-center gap-2 rounded-full border px-4 py-1.5 font-display text-sm font-bold',
        tone,
        className
      )}
    >
      <span className={cn('traffic-dot', dot)} aria-hidden="true" />
      {label}
    </span>
  );
}

const levelBar: Record<'safe' | 'caution' | 'harmful', string> = {
  safe: 'bg-safe',
  caution: 'bg-caution',
  harmful: 'bg-harmful',
};
const levelText: Record<'safe' | 'caution' | 'harmful', string> = {
  safe: 'text-safe-foreground',
  caution: 'text-caution-foreground',
  harmful: 'text-harmful-foreground',
};

function NutrientBars({ metrics }: { metrics: NutritionMetric[] }) {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const rows = [
    { key: 'sugar', icon: Candy },
    { key: 'sodium', icon: Waves },
    { key: 'fat', icon: Droplets },
  ] as const;

  return (
    <section className={cn(bentoCard, 'lg:col-span-5')} data-testid="bento-nutrients">
      <h2 className="font-display text-lg font-bold text-foreground">
        {t('fresh.bento.nutrientsTitle')}
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">{t('fresh.bento.nutrientsDesc')}</p>

      <ul className="mt-5 space-y-5">
        {rows.map(({ key, icon: Icon }, idx) => {
          const metric = metrics.find((m) => m.key === key);
          const missing = !metric || metric.missingOnPack;
          const pct =
            metric && metric.dailyLimit > 0
              ? Math.round((metric.value / metric.dailyLimit) * 100)
              : 0;
          const level = metric?.status ?? 'safe';
          const levelLabel =
            level === 'safe'
              ? t('fresh.bento.levelLow')
              : level === 'caution'
                ? t('fresh.bento.levelMedium')
                : t('fresh.bento.levelHigh');
          return (
            <li key={key}>
              <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-mint text-primary">
                  <Icon className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">
                    {metric?.label ?? t(`result.nutrition.${key}`, key)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {missing
                      ? t('fresh.bento.notListed')
                      : t('fresh.bento.ofDailyLimit', { pct })}
                  </p>
                </div>
                {!missing && metric && (
                  <div className="shrink-0 text-right">
                    <p className="font-mono text-sm font-bold tabular-nums text-foreground">
                      {metric.value}
                      <span className="ml-0.5 text-[11px] font-medium text-muted-foreground">
                        {metric.unit}
                      </span>
                    </p>
                    <p className={cn('text-[11px] font-bold', levelText[level])}>{levelLabel}</p>
                  </div>
                )}
              </div>
              <div
                className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-label={metric?.label ?? key}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={missing ? 0 : Math.min(100, pct)}
              >
                {!missing && (
                  <motion.div
                    className={cn('h-full rounded-full', levelBar[level])}
                    initial={reduceMotion ? false : { width: 0 }}
                    animate={{ width: `${Math.max(3, Math.min(100, pct))}%` }}
                    transition={{ duration: 0.7, delay: 0.1 + idx * 0.08, ease: [0.16, 1, 0.3, 1] }}
                  />
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const additiveTone: Record<SafetyLevel, string> = {
  safe: 'border-safe/25 hover:border-safe/50',
  caution: 'border-caution/35 hover:border-caution/60',
  harmful: 'border-harmful/30 hover:border-harmful/55',
  unverified: 'border-border hover:border-primary/30',
};

export function isAdditive(ing: ProductIngredient): boolean {
  return Boolean(ing.insNumber) || /\b(INS|E)[\s-]?\d{3}/i.test(ing.name);
}

function AdditiveCards({ ingredients }: { ingredients: ProductIngredient[] }) {
  const { t } = useTranslation();
  const [openId, setOpenId] = useState<string | null>(null);
  const order: Record<SafetyLevel, number> = { harmful: 0, caution: 1, unverified: 2, safe: 3 };
  const additives = ingredients
    .filter(isAdditive)
    .sort((a, b) => order[a.safetyLevel] - order[b.safetyLevel]);

  return (
    <section className={cn(bentoCard, 'lg:col-span-7')} data-testid="bento-additives">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold text-foreground">
            {t('fresh.bento.additivesTitle')}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">{t('fresh.bento.additivesDesc')}</p>
        </div>
        {additives.length > 0 && (
          <span className="shrink-0 rounded-full bg-mint px-2.5 py-1 text-[11px] font-bold text-mint-foreground">
            {t('fresh.bento.additivesFound', { count: additives.length })}
          </span>
        )}
      </div>

      {additives.length === 0 ? (
        <p className="mt-5 flex items-center gap-2.5 rounded-[14px] bg-safe-soft px-4 py-3 text-sm font-medium text-safe-foreground">
          <Leaf className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span>{t('fresh.bento.noAdditives')}</span>
        </p>
      ) : (
        <ul className="mt-4 space-y-2.5">
          {additives.map((ing) => {
            const open = openId === ing.id;
            return (
              <li
                key={ing.id}
                className={cn(
                  'overflow-hidden rounded-[16px] border bg-card transition-colors',
                  additiveTone[ing.safetyLevel],
                  open && 'bg-muted/40'
                )}
              >
                <button
                  type="button"
                  onClick={() => setOpenId(open ? null : ing.id)}
                  aria-expanded={open}
                  data-testid={`additive-card-${ing.id}`}
                  className="grid w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-3 px-3.5 py-3 text-left focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-muted text-muted-foreground">
                    <FlaskConical className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-foreground">
                      {ing.name}
                    </span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {[ing.insNumber, ing.role].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <IngredientBadge level={ing.safetyLevel} />
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200',
                      open && 'rotate-180'
                    )}
                    aria-hidden="true"
                  />
                </button>
                <AnimatePresence initial={false}>
                  {open && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="space-y-2.5 px-3.5 pb-4 pt-1 text-sm leading-relaxed text-muted-foreground">
                        <p>{ing.explanation}</p>
                        {ing.warnings && (
                          <p className="font-medium text-foreground">{ing.warnings}</p>
                        )}
                        {ing.whoShouldAvoid && ing.whoShouldAvoid.length > 0 && (
                          <div>
                            <p className="text-[11px] font-bold uppercase tracking-wide text-foreground">
                              {t('fresh.bento.whoShouldAvoid')}
                            </p>
                            <ul className="mt-1.5 flex flex-wrap gap-1.5">
                              {ing.whoShouldAvoid.map((who) => (
                                <li
                                  key={who}
                                  className="rounded-full border border-border bg-card px-2.5 py-0.5 text-[11px] font-medium text-foreground"
                                >
                                  {who}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                        {ing.sourceTag && (
                          <p className="text-[11px] text-muted-foreground">{ing.sourceTag}</p>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function HealthierSwapCard({
  swap,
  hasMore,
  wide,
}: {
  swap: HealthierAlternativeItem;
  hasMore: boolean;
  wide: boolean;
}) {
  const { t } = useTranslation();
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <section
      data-testid="bento-healthier-swap"
      className={cn(
        'bg-gradient-mint rounded-[20px] border border-primary/25 p-5 shadow-[var(--shadow-soft)] sm:p-6',
        wide ? 'lg:col-span-12' : 'lg:col-span-5'
      )}
    >
      <p className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-primary-foreground">
        <Sparkles className="h-3 w-3" strokeWidth={2.2} aria-hidden="true" />
        {t('fresh.bento.swapKicker')}
      </p>
      <div className="mt-4 grid grid-cols-[auto_minmax(0,1fr)] items-center gap-4">
        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-[16px] border border-border bg-card">
          {swap.imageUrl && !imgFailed ? (
            <img
              src={swap.imageUrl}
              alt=""
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-primary">
              <Leaf className="h-7 w-7" strokeWidth={1.6} aria-hidden="true" />
            </span>
          )}
        </div>
        <div className="min-w-0">
          <h2 className="font-display text-base font-bold leading-snug text-foreground">
            {swap.name}
          </h2>
          <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold text-safe-foreground">
            <span className="traffic-dot text-safe" aria-hidden="true" />
            <span className="tabular-nums">{swap.score}/100</span>
          </p>
        </div>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{swap.reason}</p>
      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        {swap.linkedProductId && (
          <Link
            to="/result/{-$id}"
            params={{ id: swap.linkedProductId }}
            className="bg-gradient-brand inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-semibold text-primary-foreground shadow-[var(--shadow-glow-primary)] transition-transform hover:-translate-y-0.5 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <span>{t('fresh.bento.viewSwap')}</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
          </Link>
        )}
        {hasMore && (
          <a
            href="#healthier-alternatives"
            className="inline-flex h-10 items-center rounded-full border border-border bg-card px-4 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:bg-mint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {t('fresh.bento.moreSwaps')}
          </a>
        )}
      </div>
    </section>
  );
}

function MarketingTrapAlert({ flags, wide }: { flags: MisleadingClaimFlag[]; wide: boolean }) {
  const { t } = useTranslation();
  return (
    <section
      role="alert"
      data-testid="bento-marketing-trap"
      className={cn(
        'rounded-[20px] border border-harmful/30 bg-harmful-soft p-5 shadow-[var(--shadow-soft)] sm:p-6',
        wide ? 'lg:col-span-12' : 'lg:col-span-7'
      )}
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3.5">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-harmful text-primary-foreground">
          <Megaphone className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="font-display text-lg font-bold text-harmful-foreground">
            {t('fresh.bento.trapTitle')}
          </h2>
          <p className="mt-0.5 text-xs text-harmful-foreground/80">{t('fresh.bento.trapDesc')}</p>
        </div>
      </div>
      <ul className="mt-4 space-y-2.5">
        {flags.map((flag) => (
          <li
            key={`${flag.claim}-${flag.reason}`}
            className="rounded-[14px] border border-harmful/20 bg-card px-4 py-3"
          >
            <p className="flex items-center gap-2 text-sm font-bold text-foreground">
              <span
                className={cn(
                  'traffic-dot',
                  flag.verdict === 'misleading' ? 'text-harmful' : 'text-caution'
                )}
                aria-hidden="true"
              />
              <span className="min-w-0 break-words">“{flag.claim}”</span>
            </p>
            <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{flag.reason}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

interface ResultBentoProps {
  product: ProductAnalysis;
  claimFlags: MisleadingClaimFlag[];
  alternatives: HealthierAlternativeItem[];
}

/** Nutrient bars, additive cards, healthier swap and marketing trap alert. */
export function ResultBento({ product, claimFlags, alternatives }: ResultBentoProps) {
  const traps = claimFlags.filter((flag) => flag.verdict !== 'verified');
  const swap = alternatives[0];

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6" data-testid="result-bento">
      <NutrientBars metrics={product.nutrition} />
      <AdditiveCards ingredients={product.ingredients} />
      {swap && (
        <HealthierSwapCard swap={swap} hasMore={alternatives.length > 1} wide={traps.length === 0} />
      )}
      {traps.length > 0 && <MarketingTrapAlert flags={traps} wide={!swap} />}
    </div>
  );
}
