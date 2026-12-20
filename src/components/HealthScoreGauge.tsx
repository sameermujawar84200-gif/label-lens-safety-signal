import { motion, useReducedMotion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getScoreCategory } from '../utils/analysisLogic';

interface HealthScoreGaugeProps {
  score: number;
  size?: number;
}

export function HealthScoreGauge({ score, size = 196 }: HealthScoreGaugeProps) {
  const { t } = useTranslation();
  const prefersReducedMotion = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const category = getScoreCategory(clamped);

  const [displayValue, setDisplayValue] = useState(clamped);

  useEffect(() => {
    if (prefersReducedMotion) {
      setDisplayValue(clamped);
      return;
    }
    let rafId = 0;
    const duration = 680;
    const startTime = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(clamped * eased));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };
    setDisplayValue(0);
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [clamped, prefersReducedMotion]);

  const strokeWidth = 14;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const strokeHex =
    category === 'good'
      ? 'hsl(158 76% 40%)'
      : category === 'moderate'
        ? 'hsl(36 92% 50%)'
        : 'hsl(0 78% 55%)';

  const ringBgGlow =
    category === 'good'
      ? 'bg-safe-soft/80 score-good-glow'
      : category === 'moderate'
        ? 'bg-caution-soft/75'
        : 'bg-harmful-soft/75';

  const labelColor =
    category === 'good'
      ? 'text-safe'
      : category === 'moderate'
        ? 'text-caution'
        : 'text-harmful';

  const verdictText =
    category === 'good'
      ? t('elevation.verdictGood', 'Good choice')
      : category === 'moderate'
        ? t('elevation.verdictOccasional', 'Consume occasionally')
        : t('elevation.verdictAvoid', 'Better avoid');

  const verdictHint =
    category === 'good'
      ? t('elevation.verdictHintGood', 'Mostly clean ingredients with low additive load.')
      : category === 'moderate'
        ? t('elevation.verdictHintOccasional', 'Moderate sugars, fats, or additives — watch serving size.')
        : t('elevation.verdictHintAvoid', 'High sodium, sugar, or flagged synthetic additives.');

  return (
    <div className="flex flex-col items-center text-center">
      <div
        className={`relative flex items-center justify-center rounded-full p-2.5 transition-shadow ${ringBgGlow}`}
        style={{ width: size + 20, height: size + 20 }}
        role="img"
        aria-label={`${t('result.scoreLabel')}: ${clamped} out of 100 — ${verdictText}`}
      >
        <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            className="stroke-border"
          />
          <motion.circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            stroke={strokeHex}
            strokeDasharray={circumference}
            initial={prefersReducedMotion ? false : { strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: offset }}
            transition={{ type: 'spring', stiffness: 75, damping: 18, mass: 0.9 }}
          />
        </svg>
        <motion.div
          initial={prefersReducedMotion ? false : { scale: 0.92, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 180, damping: 20, delay: 0.08 }}
          className="absolute inset-0 flex flex-col items-center justify-center"
        >
          <span className="font-display text-5xl font-extrabold tracking-tight text-foreground tabular-nums">
            {displayValue}
          </span>
          <span className="mt-0.5 font-mono text-xs font-medium text-muted-foreground tabular-nums">
            / 100
          </span>
        </motion.div>
      </div>
      <h2 className={`mt-4 font-display text-xl font-extrabold tracking-tight ${labelColor}`}>
        {verdictText}
      </h2>
      <p className="mt-1 max-w-[230px] text-xs leading-relaxed text-muted-foreground">
        {verdictHint}
      </p>
      <p className="mt-1.5 text-[11px] font-medium text-muted-foreground/80">
        {t('result.scoreLabel')}
      </p>
    </div>
  );
}
