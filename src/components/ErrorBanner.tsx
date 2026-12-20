import { AlertCircle, RefreshCw, WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { GeminiErrorCode } from '../services/gemini';
import { Button } from './ui';

interface ErrorBannerProps {
  code?: GeminiErrorCode;
  message: string;
  onRetry?: () => void;
}

export function ErrorBanner({ code, message, onRetry }: ErrorBannerProps) {
  const { t } = useTranslation();

  const Icon = code === 'OFFLINE' ? WifiOff : AlertCircle;

  const titleKey =
    code === 'BLURRY_IMAGE'
      ? 'errors.blurryTitle'
      : code === 'NO_TEXT_FOUND'
        ? 'errors.noTextTitle'
        : code === 'RATE_LIMIT'
          ? 'errors.rateLimitTitle'
          : code === 'OFFLINE'
            ? 'errors.offlineTitle'
            : 'errors.apiTitle';

  const hintKey =
    code === 'BLURRY_IMAGE'
      ? 'smartScan.errBlurryHint'
      : code === 'NO_TEXT_FOUND'
        ? 'smartScan.errNoLabelHint'
        : code === 'PRODUCT_NOT_FOUND'
          ? 'smartScan.errNotRecognizedHint'
          : code === 'RATE_LIMIT' || code === 'API_KEY_MISSING'
            ? 'smartScan.errQuotaHint'
            : code === 'OFFLINE'
              ? 'smartScan.errOfflineHint'
              : null;

  return (
    <div
      role="alert"
      className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-red-200 bg-red-50/90 p-4 text-red-950 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-100"
    >
      <div className="flex items-start gap-3">
        <Icon
          className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <div>
          <h2 className="font-display text-sm font-bold">{t(titleKey)}</h2>
          <p className="mt-0.5 text-xs leading-relaxed text-red-800 dark:text-red-200">{message}</p>
          {hintKey && (
            <p className="mt-1 text-xs font-medium text-red-900 dark:text-red-100">
              {t(hintKey)}
            </p>
          )}
        </div>
      </div>

      {onRetry && (
        <Button variant="danger" size="sm" onClick={onRetry}>
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>{t('errors.retryBtn')}</span>
        </Button>
      )}
    </div>
  );
}

