import { WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

export function OfflineIndicator() {
  const { t } = useTranslation();
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-24 left-4 z-40 flex items-center gap-2 rounded-xl border border-amber-300 bg-amber-50/95 px-3.5 py-2 text-xs font-semibold text-amber-900 shadow-lg backdrop-blur-sm dark:border-amber-800 dark:bg-amber-950/95 dark:text-amber-200 lg:bottom-4"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <span>{t('pwa.offlineNotice')}</span>
    </div>
  );
}
