import { Download, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Button } from './ui/Button';

const DISMISS_KEY = 'labelsense_pwa_banner_dismissed_v1';

export function PWAInstallBanner() {
  const { t } = useTranslation();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState(true);
  const [showIosTip, setShowIosTip] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.sessionStorage.getItem(DISMISS_KEY) === '1') return;
    // Wait briefly so we never interrupt initial arrival
    const timer = window.setTimeout(() => setDismissed(false), 12000);
    return () => window.clearTimeout(timer);
  }, []);

  const handleDismiss = () => {
    setDismissed(true);
    if (typeof window !== 'undefined') {
      window.sessionStorage.setItem(DISMISS_KEY, '1');
    }
  };

  const visible = !isInstalled && !dismissed && (isInstallable || isIOS);

  return (
    <AnimatePresence>
      {visible && (
        <motion.aside
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          aria-label={t('elevation.pwaBannerTitle')}
          className="fixed bottom-24 left-4 right-4 z-40 mx-auto max-w-md rounded-[20px] border border-border bg-card/95 p-4 card-soft-shadow backdrop-blur-md md:bottom-5 md:left-5 md:right-auto md:mx-0"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <span className="bg-gradient-brand flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] text-white shadow-[0_6px_16px_-4px_hsl(160_84%_39%/0.45)]">
                <Download className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="font-display text-sm font-bold text-foreground">
                  {t('elevation.pwaBannerTitle')}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                  {showIosTip ? t('pwa.iosGuideDesc') : t('elevation.pwaBannerDesc')}
                </p>
                <div className="mt-3 flex items-center gap-2">
                  {isInstallable ? (
                    <Button variant="gradient" size="sm" onClick={() => void install()}>
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{t('pwa.installBtn')}</span>
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setShowIosTip((prev) => !prev)}
                    >
                      {t('pwa.installIosBtn')}
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" onClick={handleDismiss}>
                    {t('elevation.pwaDismiss')}
                  </Button>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleDismiss}
              aria-label={t('elevation.pwaDismiss')}
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
