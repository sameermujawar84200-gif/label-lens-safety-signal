import { Download } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { Button, Modal } from './ui';

export function PWAInstallButton() {
  const { t } = useTranslation();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <Button variant="gradient" size="sm" onClick={install}>
        <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
        <span>{t('pwa.installBtn')}</span>
      </Button>
    );
  }

  if (isIOS) {
    return (
      <>
        <Button variant="secondary" size="sm" onClick={() => setShowIOSGuide(true)}>
          <Download className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>{t('pwa.installIosBtn')}</span>
        </Button>

        <Modal
          open={showIOSGuide}
          onClose={() => setShowIOSGuide(false)}
          title={t('pwa.iosGuideTitle')}
          closeLabel={t('explainer.closeLabel')}
          maxWidthClass="max-w-sm"
        >
          <p className="text-sm leading-relaxed text-muted-foreground">
            {t('pwa.iosGuideDesc')}
          </p>
          <Button
            variant="gradient"
            size="sm"
            onClick={() => setShowIOSGuide(false)}
            className="mt-4 w-full"
          >
            {t('explainer.closeLabel')}
          </Button>
        </Modal>
      </>
    );
  }

  return null;
}
