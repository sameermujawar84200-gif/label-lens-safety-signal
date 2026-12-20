import { Calendar, Check, Pencil, X } from 'lucide-react';
import { FormEvent, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ProductAnalysis } from '../types/ingredient';
import { getPackDateDisplayInfo, normalizePrintedDateValue } from '../utils/packDates';
import { Button, Input } from './ui';

interface PackDatesBlockProps {
  product: Pick<ProductAnalysis, 'mfgDate' | 'expiryDate' | 'bestBeforeText'>;
  editable?: boolean;
  compact?: boolean;
  onSaveDates?: (dates: {
    mfgDate?: string;
    expiryDate?: string;
    bestBeforeText?: string;
  }) => void;
}

export function PackDatesBlock({
  product,
  editable = false,
  compact = false,
  onSaveDates,
}: PackDatesBlockProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState(false);
  const [mfgInput, setMfgInput] = useState(product.mfgDate || '');
  const [expiryInput, setExpiryInput] = useState(product.expiryDate || '');
  const [bbInput, setBbInput] = useState(product.bestBeforeText || '');

  useEffect(() => {
    setMfgInput(product.mfgDate || '');
    setExpiryInput(product.expiryDate || '');
    setBbInput(product.bestBeforeText || '');
    setEditing(false);
  }, [product.mfgDate, product.expiryDate, product.bestBeforeText]);

  const info = getPackDateDisplayInfo(product, {
    manufacturedOn: t('packDates.manufacturedOn'),
    expiryDate: t('packDates.expiryDate'),
    calculatedTag: t('packDates.calculatedTag'),
    notFoundHint: t('packDates.notFoundHint'),
  });

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSaveDates?.({
      mfgDate: normalizePrintedDateValue(mfgInput),
      expiryDate: normalizePrintedDateValue(expiryInput),
      bestBeforeText: normalizePrintedDateValue(bbInput),
    });
    setEditing(false);
  };

  if (editing && editable) {
    return (
      <form
        onSubmit={handleSubmit}
        data-testid="pack-dates-edit-form"
        className="mt-2.5 space-y-2.5 rounded-xl border border-border bg-muted/60 p-3"
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div>
            <label
              htmlFor="edit-mfg-date"
              className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
            >
              {t('packDates.manufacturedOn')}
            </label>
            <Input
              id="edit-mfg-date"
              type="text"
              value={mfgInput}
              onChange={(e) => setMfgInput(e.target.value)}
              placeholder={t('packDates.mfgPlaceholder')}
              className="mt-1 h-8 px-2.5 font-mono text-xs"
            />
          </div>
          <div>
            <label
              htmlFor="edit-expiry-date"
              className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
            >
              {t('packDates.expiryDate')}
            </label>
            <Input
              id="edit-expiry-date"
              type="text"
              value={expiryInput}
              onChange={(e) => setExpiryInput(e.target.value)}
              placeholder={t('packDates.expiryPlaceholder')}
              className="mt-1 h-8 px-2.5 font-mono text-xs"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="edit-best-before"
            className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300"
          >
            {t('packDates.bestBeforeLabel')}
          </label>
          <Input
            id="edit-best-before"
            type="text"
            value={bbInput}
            onChange={(e) => setBbInput(e.target.value)}
            placeholder={t('packDates.bestBeforePlaceholder')}
            className="mt-1 h-8 px-2.5 text-xs"
          />
        </div>

        <div className="flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              setMfgInput(product.mfgDate || '');
              setExpiryInput(product.expiryDate || '');
              setBbInput(product.bestBeforeText || '');
              setEditing(false);
            }}
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('packDates.cancelBtn')}</span>
          </Button>
          <Button type="submit" variant="primary" size="sm" data-testid="pack-dates-save-btn">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{t('packDates.saveBtn')}</span>
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div
      data-testid="pack-dates-display"
      className={
        compact
          ? 'mt-1.5 space-y-0.5 text-[11px] font-normal leading-snug text-slate-500 dark:text-slate-400'
          : 'mt-2.5 flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300'
      }
    >
      {!compact && (
        <Calendar
          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 dark:text-slate-500"
          strokeWidth={1.75}
          aria-hidden="true"
        />
      )}
      <div className="min-w-0 flex-1 space-y-0.5">
        {info.hasAny ? (
          <>
            {info.manufacturedLine && (
              <p className="truncate font-normal">
                <span className="text-slate-500 dark:text-slate-400">
                  {t('packDates.manufacturedOn')}:{' '}
                </span>
                <span className="font-mono font-medium text-slate-700 dark:text-slate-200">
                  {info.manufacturedValue}
                </span>
              </p>
            )}
            {info.expiryLine && (
              <p className="truncate font-normal">
                <span className="text-slate-500 dark:text-slate-400">
                  {t('packDates.expiryDate')}:{' '}
                </span>
                <span className="font-mono font-medium text-slate-700 dark:text-slate-200">
                  {info.expiryValue}
                </span>
                {info.isCalculatedExpiry && (
                  <span className="text-slate-500 dark:text-slate-400">
                    {' '}({t('packDates.calculatedTag')})
                  </span>
                )}
              </p>
            )}
          </>
        ) : (
          <p className="font-normal text-slate-500 dark:text-slate-400">{info.emptyHint}</p>
        )}
      </div>

      {editable && onSaveDates && (
        <button
          type="button"
          onClick={() => setEditing(true)}
          aria-label={t('packDates.editBtn')}
          title={t('packDates.editBtn')}
          data-testid="pack-dates-edit-btn"
          className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md border border-border bg-card text-muted-foreground transition-colors hover:border-primary/40 hover:bg-safe-soft hover:text-primary"
        >
          <Pencil className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
