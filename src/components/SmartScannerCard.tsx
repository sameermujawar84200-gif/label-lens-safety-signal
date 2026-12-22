import { Link, useNavigate } from '@tanstack/react-router';
import { Barcode, Camera, ImageUp, ScanLine } from 'lucide-react';
import { motion } from 'motion/react';
import { ChangeEvent, DragEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppState } from '../context/AppStateContext';
import { MOCK_PRODUCTS } from '../data/mockProducts';
import { ProductAnalysis } from '../types/ingredient';
import { getScoreCategory } from '../utils/analysisLogic';
import { readImageFiles, setPendingScanUpload } from '../utils/pendingScanUpload';
import { cn } from '../lib/utils';

function scoreDotClass(score: number) {
  const category = getScoreCategory(score);
  return category === 'good' ? 'text-safe' : category === 'moderate' ? 'text-caution' : 'text-harmful';
}

/** One-tap sample products: opens the finished report straight away. */
export function SampleProductChips({ className }: { className?: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { addScan } = useAppState();

  const openSample = (product: ProductAnalysis) => {
    addScan(product);
    navigate({ to: '/result/{-$id}', params: { id: product.id }, state: { result: product } });
  };

  return (
    <div className={className}>
      <p className="text-xs font-semibold text-muted-foreground">{t('fresh.scanner.samplesLabel')}</p>
      <ul className="no-scrollbar -mx-1 mt-2.5 flex gap-2 overflow-x-auto px-1 pb-1">
        {MOCK_PRODUCTS.map((product) => (
          <li key={product.id} className="shrink-0">
            <motion.button
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.96 }}
              onClick={() => openSample(product)}
              data-testid={`sample-chip-${product.id}`}
              className="group flex cursor-pointer items-center gap-2.5 rounded-full border border-border bg-card py-1.5 pl-1.5 pr-3.5 text-left shadow-[var(--shadow-soft-sm)] transition-colors hover:border-primary/40 hover:bg-mint focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <img
                src={product.imageUrl}
                alt=""
                width={32}
                height={32}
                loading="lazy"
                className="h-8 w-8 shrink-0 rounded-full border border-border object-cover"
              />
              <span className="max-w-[150px] truncate text-xs font-semibold text-foreground">
                {product.name}
              </span>
              <span className={cn('traffic-dot', scoreDotClass(product.healthScore))} aria-hidden="true" />
            </motion.button>
          </li>
        ))}
      </ul>
    </div>
  );
}

const MOCK_LINES = [
  { width: '62%', dot: 'text-safe', delay: '0s' },
  { width: '78%', dot: 'text-safe', delay: '0.35s' },
  { width: '54%', dot: 'text-caution', delay: '0.7s' },
  { width: '70%', dot: 'text-harmful', delay: '1.05s' },
  { width: '46%', dot: 'text-safe', delay: '1.4s' },
];

export function SmartScannerCard({ className }: { className?: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isReading, setIsReading] = useState(false);

  const sendToScanner = async (files: FileList | File[]) => {
    setIsReading(true);
    const images = await readImageFiles(files);
    setIsReading(false);
    if (images.length === 0) return;
    setPendingScanUpload(images);
    // No mode in the URL: the scan page's mode effect would reset the stage to the input form.
    navigate({ to: '/scan' });
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) void sendToScanner(e.target.files);
    e.target.value = '';
  };

  const handleDrop = (e: DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) void sendToScanner(e.dataTransfer.files);
  };

  return (
    <section
      aria-labelledby="smart-scanner-title"
      data-testid="smart-scanner-card"
      className={cn(
        'card-float rounded-[24px] border border-border bg-card p-4 text-card-foreground sm:p-6',
        className
      )}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] bg-mint text-primary">
            <ScanLine className="h-5 w-5" strokeWidth={2} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 id="smart-scanner-title" className="truncate font-display text-lg font-bold text-foreground">
              {t('fresh.scanner.title')}
            </h2>
            <p className="text-xs leading-relaxed text-muted-foreground">{t('fresh.scanner.subtitle')}</p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-2 rounded-full border border-primary/20 bg-mint px-2.5 py-1 text-[11px] font-semibold text-mint-foreground">
          <span className="live-dot h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
          {t('fresh.scanner.ready')}
        </span>
      </div>

      <input
        ref={inputRef}
        id="home-label-upload"
        type="file"
        accept="image/*"
        multiple
        onChange={handleInputChange}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
      />

      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        aria-label={t('fresh.scanner.dropHint')}
        className={cn(
          'scan-frame mt-5 block aspect-[16/10] w-full cursor-pointer rounded-[20px] border border-primary/15 transition-shadow focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:aspect-[16/9]',
          isDragging && 'ring-3 ring-primary/40'
        )}
      >
        <span className="scan-corner left-4 top-4 rounded-tl-[10px] border-l-[3px] border-t-[3px]" aria-hidden="true" />
        <span className="scan-corner right-4 top-4 rounded-tr-[10px] border-r-[3px] border-t-[3px]" aria-hidden="true" />
        <span className="scan-corner bottom-4 left-4 rounded-bl-[10px] border-b-[3px] border-l-[3px]" aria-hidden="true" />
        <span className="scan-corner bottom-4 right-4 rounded-br-[10px] border-b-[3px] border-r-[3px]" aria-hidden="true" />

        {/* Mock label being read */}
        <span
          aria-hidden="true"
          className="absolute left-1/2 top-1/2 flex w-[62%] max-w-[300px] -translate-x-1/2 -translate-y-1/2 flex-col gap-2.5 rounded-[14px] border border-border bg-card/90 p-4 shadow-[var(--shadow-soft)]"
        >
          {MOCK_LINES.map((line) => (
            <span key={line.delay} className="flex items-center gap-2.5">
              <span
                className={cn('traffic-dot scan-detect-dot', line.dot)}
                style={{ animationDelay: line.delay }}
              />
              <span className="h-2 rounded-full bg-muted" style={{ width: line.width }} />
            </span>
          ))}
        </span>

        <span className="scan-beam" aria-hidden="true" />

        <span className="absolute inset-x-0 bottom-3 flex justify-center px-10">
          <span className="truncate rounded-full bg-card/90 px-3 py-1 text-[11px] font-semibold text-muted-foreground shadow-[var(--shadow-soft-sm)]">
            {isReading
              ? t('fresh.scanner.reading')
              : isDragging
                ? t('fresh.scanner.dropActive')
                : t('fresh.scanner.dropHint')}
          </span>
        </span>
      </button>

      <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <Link
          to="/scan"
          search={{ mode: 'camera' }}
          className="bg-gradient-brand inline-flex h-12 items-center justify-center gap-2 rounded-[14px] px-5 text-sm font-semibold text-primary-foreground shadow-[var(--shadow-glow-primary)] transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Camera className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden="true" />
          <span>{t('fresh.scanner.openCamera')}</span>
        </Link>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-[14px] border border-border bg-card px-5 text-sm font-semibold text-foreground shadow-[var(--shadow-soft-sm)] transition-all duration-150 hover:-translate-y-0.5 hover:border-primary/40 hover:bg-mint active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <ImageUp className="h-4 w-4 shrink-0 text-primary" strokeWidth={2} aria-hidden="true" />
          <span>{t('fresh.scanner.upload')}</span>
        </button>
      </div>

      <SampleProductChips className="mt-5 border-t border-border pt-4" />

      <Link
        to="/scan"
        search={{ mode: 'barcode' }}
        className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
      >
        <Barcode className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
        <span>{t('fresh.scanner.barcode')}</span>
      </Link>
    </section>
  );
}
