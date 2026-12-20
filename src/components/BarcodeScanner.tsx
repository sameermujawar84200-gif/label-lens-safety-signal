import { BrowserMultiFormatReader, IScannerControls } from '@zxing/browser';
import { Barcode, Camera, CameraOff, Search } from 'lucide-react';
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useVoiceInput } from '../hooks/useVoiceInput';
import { extractBarcodeDigits } from '../utils/voiceLogic';
import { Button, Input } from './ui';
import { VoiceMicButton, VoiceStatusBanner } from './VoiceMicControl';

interface BarcodeScannerProps {
  onBarcodeDetected: (code: string) => void;
  onFallbackToImage: () => void;
  notFoundCode: string | null;
  isLookingUp: boolean;
}

const SAMPLE_BARCODES = [
  { code: '8901491101837', label: 'Biscuit (Oat & Co.)' },
  { code: '8906010501204', label: 'Drink (Almond Brew)' },
  { code: '8901058000238', label: 'Noodles (Masala Magic)' },
];

export function BarcodeScanner({
  onBarcodeDetected,
  onFallbackToImage,
  notFoundCode,
  isLookingUp,
}: BarcodeScannerProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || 'en';
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualCode, setManualCode] = useState('');

  const voice = useVoiceInput({
    lang,
    onTranscriptChange: (spoken) => {
      const digits = extractBarcodeDigits(spoken);
      setManualCode(digits || spoken.trim());
    },
    onFinalTranscript: (spoken) => {
      const digits = extractBarcodeDigits(spoken);
      if (digits) {
        setManualCode(digits);
        onBarcodeDetected(digits);
      } else if (spoken.trim()) {
        setManualCode(spoken.trim());
      }
    },
  });

  const stopScanner = useCallback(() => {
    if (controlsRef.current) {
      controlsRef.current.stop();
      controlsRef.current = null;
    }
    setScanning(false);
  }, []);

  useEffect(() => {
    return () => {
      stopScanner();
    };
  }, [stopScanner]);

  const startScanner = async () => {
    setCameraError(null);
    if (!videoRef.current) return;

    try {
      const reader = new BrowserMultiFormatReader();
      setScanning(true);
      const controls = await reader.decodeFromVideoDevice(
        undefined,
        videoRef.current,
        (result) => {
          if (result) {
            const text = result.getText().trim();
            if (text) {
              stopScanner();
              setManualCode(text);
              onBarcodeDetected(text);
            }
          }
        }
      );
      controlsRef.current = controls;
    } catch {
      setScanning(false);
      setCameraError(t('scan.barcodeCameraUnavailable'));
    }
  };

  const handleManualSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = manualCode.trim();
    if (!cleaned) return;
    onBarcodeDetected(cleaned);
  };

  return (
    <div className="space-y-5">
      <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 dark:border-slate-800">
        <video
          ref={videoRef}
          playsInline
          muted
          className={`h-full w-full object-cover ${scanning ? 'block' : 'hidden'}`}
        />
        {scanning && (
          <div className="pointer-events-none absolute inset-6 rounded-xl border border-emerald-400/50">
            <div className="animate-laser-sweep absolute inset-x-0 h-0.5 bg-gradient-to-r from-transparent via-primary to-transparent shadow-[0_0_12px_hsl(160_84%_39%/0.9)]" />
          </div>
        )}
        {!scanning && (
          <div className="flex h-full flex-col items-center justify-center px-6 text-center text-slate-200">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
              <Barcode className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <p className="mt-3 font-display text-sm font-bold text-white">{t('scan.barcodeTitle')}</p>
            <p className="mt-1 max-w-md text-xs text-slate-400">
              {cameraError || t('scan.barcodeDesc')}
            </p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {!scanning ? (
          <Button variant="primary" size="md" onClick={startScanner}>
            <Camera className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>{t('scan.barcodeStartCamera')}</span>
          </Button>
        ) : (
          <Button variant="secondary" size="md" onClick={stopScanner}>
            <CameraOff className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            <span>{t('scan.cameraStop')}</span>
          </Button>
        )}
      </div>

      <div>
        <form onSubmit={handleManualSubmit} className="flex flex-col gap-2.5 sm:flex-row">
          <div className="relative flex flex-1 items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <Input
                ref={manualInputRef}
                type="text"
                inputMode="numeric"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder={t('scan.barcodePlaceholder')}
                aria-label={t('scan.barcodePlaceholder')}
                className="pl-10 font-mono placeholder:font-sans"
              />
            </div>
            <VoiceMicButton
              listening={voice.listening}
              supported={voice.supported}
              locale={voice.locale}
              onStart={voice.startListening}
              onStop={voice.stopListening}
              disabled={isLookingUp}
            />
          </div>
          <Button type="submit" variant="primary" size="md" disabled={isLookingUp || !manualCode.trim()}>
            {isLookingUp ? t('scan.barcodeSearching') : t('scan.barcodeLookupBtn')}
          </Button>
        </form>

        <VoiceStatusBanner
          listening={voice.listening}
          transcript={voice.transcript}
          locale={voice.locale}
          errorType={voice.errorType}
          onStop={voice.stopListening}
          onDismissError={voice.clearError}
          onRetry={voice.startListening}
          onFallbackType={() => manualInputRef.current?.focus()}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
        <span>{t('scan.sampleBarcodesLabel')}:</span>
        {SAMPLE_BARCODES.map((sample) => (
          <button
            key={sample.code}
            type="button"
            onClick={() => {
              setManualCode(sample.code);
              onBarcodeDetected(sample.code);
            }}
            className="cursor-pointer rounded-xl border border-border bg-muted/60 px-3 py-1 font-mono text-xs text-foreground/85 transition-colors hover:border-primary/50 hover:bg-safe-soft hover:text-safe-foreground"
          >
            {sample.label}
          </button>
        ))}
      </div>

      {notFoundCode && (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/85 p-4 text-sm text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
        >
          <span>{t('scan.barcodeNotFound', { code: notFoundCode })}</span>
          <button
            type="button"
            onClick={onFallbackToImage}
            className="shrink-0 cursor-pointer rounded-xl bg-amber-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-amber-700"
          >
            {t('scan.fallbackToImageBtn')}
          </button>
        </div>
      )}
    </div>
  );
}
