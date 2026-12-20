import {
  AlertOctagon,
  ArrowUpRight,
  CheckCircle2,
  Lock,
  ShieldAlert,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from '@tanstack/react-router';
import { MOCK_PRODUCTS } from '../data/mockProducts';
import { calculateExplainableScore } from '../utils/score';
import { Badge } from './ui/Badge';
import { ProductImage } from './ProductImage';

const PREVIEW_SAMPLES = [
  { id: 'oat-digestive-biscuits', shortLabel: 'Oats', alertText: 'Hidden milk alias found: Skimmed Milk Solids (Casein).', isUrgent: false },
  { id: 'masala-instant-noodles', shortLabel: 'Noodles', alertText: 'INS 319 (TBHQ) & INS 110 flagged · High sodium 890 mg.', isUrgent: true },
  { id: 'almond-brew-unsweetened', shortLabel: 'Almond', alertText: 'Tree nut allergen detected (Almonds) — safe low-sugar base.', isUrgent: false },
] as const;

export function HeroPhoneMockup() {
  const { t } = useTranslation();
  const prefersReducedMotion = useReducedMotion();
  const [selectedIdx, setSelectedIdx] = useState(0);

  const meta = PREVIEW_SAMPLES[selectedIdx] ?? PREVIEW_SAMPLES[0];
  const sample =
    MOCK_PRODUCTS.find((p) => p.id === meta.id) ?? MOCK_PRODUCTS[0];
  const displayScore = calculateExplainableScore(
    sample.ingredients,
    sample.nutrition,
    sample.claims ?? [],
    'balanced'
  ).score;

  const [animatedScore, setAnimatedScore] = useState(displayScore);

  useEffect(() => {
    if (prefersReducedMotion) {
      setAnimatedScore(displayScore);
      return;
    }
    let rafId = 0;
    const duration = 560;
    const startTime = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setAnimatedScore(Math.round(displayScore * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    setAnimatedScore(0);
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [displayScore, sample.id, prefersReducedMotion]);

  const isGood = displayScore >= 70;
  const isModerate = displayScore >= 45 && displayScore < 70;
  const strokeColor = isGood
    ? 'hsl(158 76% 40%)'
    : isModerate
      ? 'hsl(36 92% 50%)'
      : 'hsl(0 78% 55%)';
  const scoreTextClass = isGood
    ? 'text-safe'
    : isModerate
      ? 'text-caution'
      : 'text-harmful';

  const verdictText = isGood
    ? t('elevation.verdictGood', 'Good choice')
    : isModerate
      ? t('elevation.verdictOccasional', 'Consume occasionally')
      : t('elevation.verdictAvoid', 'Better avoid');

  const safeCount = sample.ingredients.filter((i) => i.safetyLevel === 'safe').length;
  const cautionCount = sample.ingredients.filter((i) => i.safetyLevel === 'caution').length;
  const harmfulCount = sample.ingredients.filter((i) => i.safetyLevel === 'harmful').length;

  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (displayScore / 100) * circumference;

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 20, rotate: 0 }}
      animate={{ opacity: 1, y: 0, rotate: -1.2 }}
      whileHover={prefersReducedMotion ? undefined : { rotate: 0, y: -4 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="relative mx-auto w-full max-w-[470px]"
    >
      {/* Layered radial glow behind browser frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-6 -z-10 rounded-[36px] bg-gradient-to-tr from-emerald-400/25 via-teal-400/18 to-transparent blur-3xl dark:from-emerald-500/25 dark:via-teal-500/15"
      />

      {/* Tilted Browser-Frame Mockup */}
      <div className="overflow-hidden rounded-[24px] border border-border bg-card card-soft-shadow">
        {/* Browser Chrome */}
        <div className="flex items-center justify-between gap-3 border-b border-border bg-muted/60 px-4 py-2.5">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400/80" />
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
          </div>
          <div className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-[11px] font-medium text-muted-foreground">
            <Lock className="h-3 w-3 text-primary" strokeWidth={2} aria-hidden="true" />
            <span className="truncate">labelsense.app/result/{sample.id}</span>
          </div>
          <div className="w-8" aria-hidden="true" />
        </div>

        {/* Mockup Body */}
        <div className="p-4 sm:p-5">
          <p className="mb-2 px-0.5 text-[11px] font-semibold text-muted-foreground">
            {t('elevation.heroDemoTry', 'Try a sample pack')}
          </p>

          {/* 3-Sample Interactive Tabs */}
          <div
            role="tablist"
            aria-label={t('elevation.heroDemoTry', 'Try a sample pack')}
            className="grid grid-cols-3 gap-1 rounded-[14px] border border-border bg-muted/70 p-1"
          >
            {PREVIEW_SAMPLES.map((item, idx) => {
              const active = selectedIdx === idx;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setSelectedIdx(idx)}
                  className={`min-h-[36px] cursor-pointer rounded-[10px] px-2 text-xs font-semibold transition-all focus-visible:outline-2 focus-visible:outline-ring active:scale-[0.97] ${
                    active
                      ? 'bg-card text-foreground shadow-[var(--shadow-soft)]'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {item.shortLabel}
                </button>
              );
            })}
          </div>

          {/* Product Score Row */}
          <div
            className={`mt-4 flex items-center gap-4 rounded-[18px] border border-border bg-muted/40 p-3.5 transition-shadow ${
              isGood ? 'score-good-glow' : ''
            }`}
          >
            <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
              <svg width="80" height="80" className="-rotate-90" aria-hidden="true">
                <circle
                  cx="40"
                  cy="40"
                  r={radius}
                  fill="none"
                  strokeWidth="7"
                  className="stroke-muted"
                />
                <motion.circle
                  key={sample.id}
                  cx="40"
                  cy="40"
                  r={radius}
                  fill="none"
                  strokeWidth="7"
                  strokeLinecap="round"
                  stroke={strokeColor}
                  strokeDasharray={circumference}
                  initial={prefersReducedMotion ? false : { strokeDashoffset: circumference }}
                  animate={{ strokeDashoffset: offset }}
                  transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className={`font-display text-xl font-extrabold tabular-nums ${scoreTextClass}`}>
                  {animatedScore}
                </span>
                <span className="font-mono text-[9px] text-muted-foreground">/100</span>
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-muted-foreground">{sample.brand}</p>
              <p className="line-clamp-1 font-display text-base font-bold text-foreground">
                {sample.name}
              </p>
              <p className={`mt-0.5 text-xs font-semibold ${scoreTextClass}`}>{verdictText}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                <Badge tone="safe" className="tabular-nums">{safeCount} Safe</Badge>
                <Badge tone="caution" className="tabular-nums">{cautionCount} Caution</Badge>
                {harmfulCount > 0 && (
                  <Badge tone="harmful" className="tabular-nums">{harmfulCount} Harmful</Badge>
                )}
              </div>
            </div>
          </div>

          {/* Product Preview Image */}
          <div className="mt-3.5 overflow-hidden rounded-[16px] border border-border">
            <ProductImage
              src={sample.imageUrl}
              alt={sample.name}
              category={sample.category}
              brand={sample.brand}
              quantity={sample.quantity || sample.servingSize}
              imageSource={sample.imageSource}
              loading="eager"
              className="h-24 w-full"
            />
          </div>

          {/* Staggered Ingredient Chips appearing one by one */}
          <div className="mt-3 flex min-h-[28px] flex-wrap gap-1.5" aria-live="polite">
            <AnimatePresence mode="popLayout">
              {sample.ingredients.slice(0, 5).map((ing, idx) => (
                <motion.span
                  key={`${sample.id}-${ing.id}`}
                  initial={prefersReducedMotion ? false : { opacity: 0, y: 6, scale: 0.94 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.94 }}
                  transition={{
                    duration: 0.22,
                    delay: prefersReducedMotion ? 0 : idx * 0.08,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                >
                  <Badge
                    tone={
                      ing.safetyLevel === 'harmful'
                        ? 'harmful'
                        : ing.safetyLevel === 'caution'
                          ? 'caution'
                          : ing.safetyLevel === 'unverified'
                            ? 'unverified'
                            : 'safe'
                    }
                    className="max-w-[160px] truncate"
                  >
                    {ing.insNumber ? ing.insNumber : ing.name}
                  </Badge>
                </motion.span>
              ))}
            </AnimatePresence>
          </div>

          {/* Alert & Verification Footer */}
          <div className="mt-3 space-y-2.5">
            <motion.div
              key={`alert-${sample.id}`}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: prefersReducedMotion ? 0 : 0.16 }}
              className={`flex items-start gap-2.5 rounded-[14px] border px-3 py-2.5 text-xs ${
                meta.isUrgent
                  ? 'allergen-alert-pulse border-harmful/40 bg-harmful-soft text-harmful-foreground'
                  : 'border-caution/30 bg-caution-soft text-caution-foreground'
              }`}
            >
              {meta.isUrgent ? (
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-harmful" strokeWidth={1.9} aria-hidden="true" />
              ) : (
                <AlertOctagon className="mt-0.5 h-4 w-4 shrink-0 text-caution" strokeWidth={1.9} aria-hidden="true" />
              )}
              <span className="leading-snug">{meta.alertText}</span>
            </motion.div>

            <div className="flex items-center justify-between px-1 text-xs">
              <span className="flex items-center gap-1.5 font-medium text-muted-foreground tabular-nums">
                <CheckCircle2 className="h-3.5 w-3.5 text-safe" strokeWidth={2} aria-hidden="true" />
                <span>FSSAI {sample.fssaiLicense}</span>
              </span>
              <Link
                to="/result/{-$id}" params={{ id: sample.id }}
                className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
              >
                <span>Open report</span>
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </div>
    </motion.div>
  );
}
