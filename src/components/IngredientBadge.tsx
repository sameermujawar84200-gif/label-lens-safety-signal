import { AlertTriangle, CheckCircle2, HelpCircle, ShieldAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SafetyLevel } from '../types/ingredient';
import { Badge } from './ui';

interface IngredientBadgeProps {
  level: SafetyLevel;
}

export function IngredientBadge({ level }: IngredientBadgeProps) {
  const { t } = useTranslation();

  if (level === 'safe') {
    return (
      <Badge tone="safe">
        <span className="traffic-dot text-safe" aria-hidden="true" />
        <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.85} aria-hidden="true" />
        <span>{t('result.safetyCounts.safe')}</span>
      </Badge>
    );
  }

  if (level === 'caution') {
    return (
      <Badge tone="caution">
        <span className="traffic-dot text-caution" aria-hidden="true" />
        <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.85} aria-hidden="true" />
        <span>{t('result.safetyCounts.caution')}</span>
      </Badge>
    );
  }

  if (level === 'unverified') {
    return (
      <Badge tone="unverified" data-testid="unverified-ingredient-badge">
        <HelpCircle className="h-3.5 w-3.5" strokeWidth={1.85} aria-hidden="true" />
        <span>{t('result.safetyCounts.unverified', 'Unverified / needs checking')}</span>
      </Badge>
    );
  }

  return (
    <Badge tone="harmful">
      <span className="traffic-dot text-harmful" aria-hidden="true" />
      <ShieldAlert className="h-3.5 w-3.5" strokeWidth={1.85} aria-hidden="true" />
      <span>{t('result.safetyCounts.harmful')}</span>
    </Badge>
  );
}
