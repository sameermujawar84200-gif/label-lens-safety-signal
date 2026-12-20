import { ImageUp, Maximize2, Sparkles, SunMedium, TableProperties, X } from 'lucide-react';
import { motion } from 'motion/react';
import { ChangeEvent, DragEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from './ui';

interface ImageDropzoneProps {
  previewUrl: string | null;
  fileName: string | null;
  onFileSelected: (dataUrl: string, fileName: string) => void;
  onFilesSelected?: (files: Array<{ dataUrl: string; fileName: string }>) => void;
  onClear: () => void;
  onAnalyze: () => void;
}

export function ImageDropzone({
  previewUrl,
  fileName,
  onFileSelected,
  onFilesSelected,
  onClear,
  onAnalyze,
}: ImageDropzoneProps) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const readMultipleFiles = async (fileList: FileList | File[]) => {
    const validFiles = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (validFiles.length === 0) return;

    const readOne = (file: File) =>
      new Promise<{ dataUrl: string; fileName: string } | null>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === 'string') {
            resolve({ dataUrl: reader.result, fileName: file.name });
          } else {
            resolve(null);
          }
        };
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(file);
      });

    const resolved = (await Promise.all(validFiles.map(readOne))).filter(
      (item): item is { dataUrl: string; fileName: string } => Boolean(item)
    );
    if (resolved.length === 0) return;

    if (onFilesSelected) {
      onFilesSelected(resolved);
    } else {
      onFileSelected(resolved[0].dataUrl, resolved[0].fileName);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      void readMultipleFiles(e.dataTransfer.files);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files?.length) {
      void readMultipleFiles(e.target.files);
    }
    e.target.value = '';
  };

  if (previewUrl) {
    return (
      <div className="space-y-4">
        <div className="relative overflow-hidden rounded-[20px] border border-border bg-muted/40">
          <img
            src={previewUrl}
            alt={fileName ?? 'Uploaded food label preview'}
            className="max-h-80 w-full object-contain p-3"
          />
          <button
            type="button"
            onClick={onClear}
            aria-label={t('scan.clearImage')}
            className="absolute right-3 top-3 flex h-10 w-10 cursor-pointer items-center justify-center rounded-[12px] border border-border bg-card/95 text-foreground shadow-sm backdrop-blur-sm transition-colors hover:bg-muted"
          >
            <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="truncate text-xs font-medium text-muted-foreground">
            {fileName}
          </span>
          <div className="flex items-center gap-3">
            <Button variant="secondary" size="md" onClick={onClear}>
              {t('scan.clearImage')}
            </Button>
            <Button variant="gradient" size="md" onClick={onAnalyze}>
              <Sparkles className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('scan.analyzeImage')}</span>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <motion.div
        whileHover={{ scale: 1.005 }}
        transition={{ duration: 0.16 }}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`group relative flex flex-col items-center justify-center overflow-hidden rounded-[24px] border-2 border-dashed px-6 py-14 text-center transition-all duration-200 ${
          isDragging
            ? 'border-primary bg-primary/8 shadow-[0_0_0_6px_hsl(160_84%_39%/0.14),0_20px_48px_-16px_hsl(160_84%_39%/0.35)]'
            : 'border-primary/30 bg-muted/35 hover:border-primary/55 hover:bg-primary/4'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          onChange={handleFileChange}
          className="sr-only"
          id="label-file-upload"
        />
        <div className="flex h-16 w-16 items-center justify-center rounded-[20px] border border-primary/20 bg-card text-primary shadow-[var(--shadow-soft)] transition-transform duration-200 group-hover:-translate-y-1">
          <ImageUp className="h-7 w-7" strokeWidth={1.8} aria-hidden="true" />
        </div>
        <p className="mt-5 font-display text-lg font-bold tracking-tight text-foreground">
          {t('scan.dropTitle')}
        </p>
        <p className="mt-1.5 max-w-md text-xs text-muted-foreground sm:text-sm">
          {t('smartScan.dropMultiSubtitle')}
        </p>
        <Button
          variant="secondary"
          size="md"
          onClick={() => inputRef.current?.click()}
          className="mt-6"
        >
          {t('scan.browseFiles')}
        </Button>
      </motion.div>

      <div className="grid grid-cols-1 gap-3 border-t border-border pt-4 sm:grid-cols-3">
        <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
          <SunMedium className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.8} aria-hidden="true" />
          <span>{t('scan.tipLight')}</span>
        </div>
        <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
          <Maximize2 className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.8} aria-hidden="true" />
          <span>{t('scan.tipFlat')}</span>
        </div>
        <div className="flex items-center gap-2.5 text-xs text-muted-foreground">
          <TableProperties className="h-4 w-4 shrink-0 text-primary" strokeWidth={1.8} aria-hidden="true" />
          <span>{t('scan.tipTable')}</span>
        </div>
      </div>
    </div>
  );
}
