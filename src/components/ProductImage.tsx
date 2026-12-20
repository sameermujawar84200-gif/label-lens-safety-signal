import {
  Candy,
  Cookie,
  CupSoda,
  Dumbbell,
  Milk,
  Package,
  Soup,
  Utensils,
  ZoomIn,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ImageSourceType } from '../types/ingredient';
import {
  CategoryIconKey,
  getCategoryIconKey,
  normalizeLegacyDemoImageUrl,
} from '../utils/openFoodFacts';
import { Modal } from './ui/Modal';

export interface ProductImageProps {
  src?: string | null;
  alt: string;
  category?: string;
  brand?: string;
  quantity?: string;
  imageSource?: ImageSourceType;
  loading?: 'lazy' | 'eager';
  zoomable?: boolean;
  className?: string;
  imgClassName?: string;
}

function renderCategoryIcon(iconKey: CategoryIconKey, sizeClass = 'h-8 w-8') {
  const props = {
    className: `${sizeClass} shrink-0 text-emerald-700/75 dark:text-emerald-400/80`,
    strokeWidth: 1.65,
    'aria-hidden': true as const,
  };
  switch (iconKey) {
    case 'biscuit':
      return <Cookie {...props} />;
    case 'noodles':
      return <Soup {...props} />;
    case 'drink':
      return <CupSoda {...props} />;
    case 'milk':
      return <Milk {...props} />;
    case 'protein':
      return <Dumbbell {...props} />;
    case 'chocolate':
      return <Candy {...props} />;
    case 'snack':
      return <Utensils {...props} />;
    default:
      return <Package {...props} />;
  }
}

export function ProductImage({
  src,
  alt,
  category,
  brand,
  quantity,
  imageSource,
  loading = 'lazy',
  zoomable = false,
  className = '',
  imgClassName = '',
}: ProductImageProps) {
  const normalizedSrc = normalizeLegacyDemoImageUrl(src);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(!normalizedSrc);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    setFailed(!normalizedSrc);
    if (!normalizedSrc) {
      setLoaded(false);
      return;
    }

    if (imgRef.current && imgRef.current.complete && imgRef.current.naturalWidth > 0) {
      setLoaded(true);
      return;
    }

    setLoaded(false);
    // Guard against slow/hanging remote hosts so UI falls back to clean placeholder instead of spinning indefinitely
    const timer = window.setTimeout(() => {
      setLoaded((prevLoaded) => {
        if (!prevLoaded) setFailed(true);
        return prevLoaded;
      });
    }, 9000);

    return () => window.clearTimeout(timer);
  }, [normalizedSrc]);

  const iconKey = getCategoryIconKey(category);
  const showPlaceholder = failed || !normalizedSrc;

  const content = showPlaceholder ? (
    <div
      role="img"
      aria-label={alt}
      title={alt}
      className="flex h-full w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-emerald-50 via-teal-50/70 to-slate-100 p-3 text-center dark:from-emerald-950/50 dark:via-[#0F1B15] dark:to-slate-900"
    >
      {renderCategoryIcon(iconKey)}
      {category && (
        <span className="line-clamp-1 max-w-full px-1 text-[10px] font-medium text-emerald-900/65 dark:text-emerald-200/65">
          {category}
        </span>
      )}
    </div>
  ) : (
    <>
      {!loaded && (
        <div
          aria-hidden="true"
          className="absolute inset-0 animate-pulse bg-gradient-to-br from-slate-100 to-emerald-50/60 dark:from-slate-800/80 dark:to-emerald-950/30"
        />
      )}
      <img
        ref={imgRef}
        src={normalizedSrc}
        alt={alt}
        loading={loading}
        decoding="async"
        referrerPolicy="no-referrer"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={`h-full w-full object-cover transition-opacity duration-200 ${
          loaded ? 'opacity-100' : 'opacity-0'
        } ${imgClassName}`}
      />
    </>
  );

  const canZoom = zoomable && !showPlaceholder;

  return (
    <>
      {canZoom ? (
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          aria-label={`Zoom ${alt}`}
          className={`group relative block cursor-zoom-in overflow-hidden bg-slate-100 text-left focus-visible:outline-2 focus-visible:outline-emerald-600 dark:bg-slate-900 ${className}`}
        >
          {content}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-2 right-2 flex h-7 w-7 items-center justify-center rounded-lg bg-slate-950/60 text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
          >
            <ZoomIn className="h-3.5 w-3.5" strokeWidth={1.75} />
          </span>
        </button>
      ) : (
        <div
          className={`relative overflow-hidden bg-slate-100 dark:bg-slate-900 ${className}`}
        >
          {content}
        </div>
      )}

      {canZoom && (
        <Modal
          open={lightboxOpen}
          onClose={() => setLightboxOpen(false)}
          title={alt}
          titleId={`lightbox-${alt.slice(0, 18).replace(/[^a-z0-9]/gi, '')}`}
          maxWidthClass="max-w-xl"
        >
          <div className="space-y-3">
            <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
              <img
                src={normalizedSrc}
                alt={alt}
                referrerPolicy="no-referrer"
                className="max-h-[65vh] w-full object-contain"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>
                {[brand, quantity, category].filter(Boolean).join(' · ')}
              </span>
              {imageSource === 'openfoodfacts' && (
                <span>Image source: Open Food Facts</span>
              )}
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
