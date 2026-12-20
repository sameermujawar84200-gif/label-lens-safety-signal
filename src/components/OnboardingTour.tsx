import { ArrowLeft, ArrowRight, Check, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge, Button, Modal } from './ui';

interface OnboardingTourProps {
  open: boolean;
  onClose: () => void;
  onLoadDemoMode?: () => void;
}

export function OnboardingTour({ open, onClose, onLoadDemoMode }: OnboardingTourProps) {
  const { t } = useTranslation();
  const [stepIndex, setStepIndex] = useState(0);

  const steps = [
    {
      title: t('tour.step1Title'),
      desc: t('tour.step1Desc'),
    },
    {
      title: t('tour.step2Title'),
      desc: t('tour.step2Desc'),
    },
    {
      title: t('tour.step3Title'),
      desc: t('tour.step3Desc'),
    },
    {
      title: t('tour.step4Title'),
      desc: t('tour.step4Desc'),
    },
  ];

  const current = steps[stepIndex];
  const isLast = stepIndex === steps.length - 1;

  const handleFinish = () => {
    setStepIndex(0);
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={handleFinish}
      title={current.title}
      titleId="onboarding-tour-title"
      closeLabel={t('tour.skipBtn')}
      maxWidthClass="max-w-md"
      headerBadge={
        <Badge tone="emerald">
          <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>
            {t('tour.badge')} · {stepIndex + 1}/{steps.length}
          </span>
        </Badge>
      }
    >
      <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{current.desc}</p>

      {/* Progress Indicator */}
      <div className="mt-5 flex gap-1.5" aria-hidden="true">
        {steps.map((_, idx) => (
          <div
            key={idx}
            className={`h-1.5 flex-1 rounded-full transition-colors ${
              idx <= stepIndex ? 'bg-primary' : 'bg-muted'
            }`}
          />
        ))}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {stepIndex > 0 ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setStepIndex((s) => Math.max(0, s - 1))}
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('tour.backBtn')}</span>
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={handleFinish}>
              {t('tour.skipBtn')}
            </Button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {isLast && onLoadDemoMode && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                onLoadDemoMode();
                handleFinish();
              }}
            >
              {t('tour.loadDemoBtn')}
            </Button>
          )}

          {isLast ? (
            <Button variant="primary" size="sm" onClick={handleFinish}>
              <Check className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('tour.finishBtn')}</span>
            </Button>
          ) : (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setStepIndex((s) => Math.min(steps.length - 1, s + 1))}
            >
              <span>{t('tour.nextBtn')}</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
}
