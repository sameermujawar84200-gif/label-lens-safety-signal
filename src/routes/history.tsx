import { createFileRoute } from '@tanstack/react-router';
import { useAppState } from '../context/AppStateContext';
import {
  ArrowRight,
  Database,
  Heart,
  LayoutGrid,
  LayoutList,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from '@tanstack/react-router';
import { PackDatesBlock } from '../components/PackDatesBlock';
import { ProductImage } from '../components/ProductImage';
import { Button, Card, Input, Select } from '../components/ui';
import { ProductAnalysis } from '../types/ingredient';
import { calculateSafetyBreakdown, getScoreCategory } from '../utils/analysisLogic';
import { filterAndSortHistory } from '../utils/phase3Logic';

interface HistoryPageProps {
  history: ProductAnalysis[];
  onDelete: (id: string) => void;
  onToggleFavorite: (id: string) => void;
  onClearAll: () => void;
  onLoadDemoSuite: () => void;
}

function HistoryEmptyIllustration() {
  return (
    <svg
      viewBox="0 0 128 84"
      className="mx-auto mb-4 h-20 w-32 text-emerald-500/50 dark:text-emerald-400/40"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="18"
        y="10"
        width="92"
        height="64"
        rx="14"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeDasharray="4 4"
      />
      <rect x="30" y="24" width="22" height="22" rx="6" stroke="currentColor" strokeWidth="1.75" />
      <path d="M62 28 H96 M62 38 H88 M30 56 H96" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function HistoryPage({
  history,
  onDelete,
  onToggleFavorite,
  onClearAll,
  onLoadDemoSuite,
}: HistoryPageProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [scoreFilter, setScoreFilter] = useState<'all' | 'good' | 'moderate' | 'poor'>('all');
  const [safetyFilter, setSafetyFilter] = useState<
    'all' | 'safeOnly' | 'hasCaution' | 'hasHarmful'
  >('all');
  const [dateFilter, setDateFilter] = useState<'all' | '7d' | '30d'>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>(() => {
    if (typeof window === 'undefined') return 'list';
    const saved = window.localStorage.getItem('labelsense_history_view');
    return saved === 'grid' ? 'grid' : 'list';
  });

  const handleSetViewMode = (nextMode: 'list' | 'grid') => {
    setViewMode(nextMode);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('labelsense_history_view', nextMode);
    }
  };

  const filtered = useMemo(
    () =>
      filterAndSortHistory(history, {
        query,
        scoreFilter,
        safetyFilter,
        dateFilter,
        favoritesOnly,
      }),
    [history, query, scoreFilter, safetyFilter, dateFilter, favoritesOnly]
  );

  return (
    <div className="mx-auto max-w-[1200px] space-y-8 px-4 py-10 sm:px-6 lg:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-primary">
            <Database className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{t('history.indexedDbBadge')}</span>
          </div>
          <h1 className="mt-1.5 font-display text-3xl font-extrabold tracking-[-0.03em] text-foreground sm:text-[42px] sm:leading-[1.12]">
            {t('history.title')}
          </h1>
          <p className="mt-1.5 text-sm text-muted-foreground sm:text-base">{t('history.subtitle')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="gradient" size="sm" onClick={onLoadDemoSuite}>
            <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{t('history.loadDemoModeBtn')}</span>
          </Button>

          {history.length > 0 && (
            <Button variant="secondary" size="sm" onClick={onClearAll}>
              {t('history.clearAll')}
            </Button>
          )}
        </div>
      </div>

      {/* Filter Toolbar */}
      <Card className="space-y-3 p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          <div className="relative md:col-span-5">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('history.searchPlaceholder')}
              aria-label={t('history.searchPlaceholder')}
              className="pl-10"
            />
          </div>

          <div className="md:col-span-3">
            <Select
              aria-label={t('history.safetyFilterLabel')}
              value={safetyFilter}
              onChange={(e) =>
                setSafetyFilter(e.target.value as 'all' | 'safeOnly' | 'hasCaution' | 'hasHarmful')
              }
              className="text-xs font-medium"
            >
              <option value="all">{t('history.safetyAll')}</option>
              <option value="safeOnly">{t('history.safetyClean')}</option>
              <option value="hasCaution">{t('history.safetyHasCaution')}</option>
              <option value="hasHarmful">{t('history.safetyHasHarmful')}</option>
            </Select>
          </div>

          <div className="md:col-span-2">
            <Select
              aria-label={t('history.dateFilterLabel')}
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as 'all' | '7d' | '30d')}
              className="text-xs font-medium"
            >
              <option value="all">{t('history.dateAll')}</option>
              <option value="7d">{t('history.date7d')}</option>
              <option value="30d">{t('history.date30d')}</option>
            </Select>
          </div>

          <div className="md:col-span-2">
            <button
              type="button"
              aria-pressed={favoritesOnly}
              onClick={() => setFavoritesOnly((prev) => !prev)}
              className={`flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
                favoritesOnly
                  ? 'border-rose-400 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950/40 dark:text-rose-200'
                  : 'border-border bg-card text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0B130F] dark:text-slate-200'
              }`}
            >
              <Heart
                className={`h-3.5 w-3.5 ${favoritesOnly ? 'fill-current' : ''}`}
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <span>{t('history.favoritesOnlyBtn')}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'all', label: t('history.filterAll') },
                { key: 'good', label: t('history.filterGood') },
                { key: 'moderate', label: t('history.filterModerate') },
                { key: 'poor', label: t('history.filterPoor') },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setScoreFilter(tab.key)}
                className={`min-h-[36px] cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all ${
                  scoreFilter === tab.key
                    ? 'border-primary/40 bg-primary text-primary-foreground shadow-xs'
                    : 'border-border bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* List / Grid View Toggle */}
          <div
            role="group"
            aria-label="History view mode"
            className="inline-flex items-center gap-1 rounded-xl border border-border bg-muted p-1"
          >
            <button
              type="button"
              aria-pressed={viewMode === 'list'}
              aria-label={t('history.listView')}
              onClick={() => handleSetViewMode('list')}
              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                viewMode === 'list'
                  ? 'bg-card text-foreground shadow-[var(--shadow-soft-sm)]'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <LayoutList className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">{t('history.listView')}</span>
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'grid'}
              aria-label={t('history.gridView')}
              onClick={() => handleSetViewMode('grid')}
              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition-colors ${
                viewMode === 'grid'
                  ? 'bg-card text-foreground shadow-[var(--shadow-soft-sm)]'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span className="hidden sm:inline">{t('history.gridView')}</span>
            </button>
          </div>
        </div>
      </Card>

      {/* Results List */}
      {filtered.length === 0 ? (
        <Card className="px-6 py-14 text-center">
          <HistoryEmptyIllustration />
          <h2 className="font-display text-lg font-bold text-foreground dark:text-slate-100">
            {t('history.emptyTitle')}
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-600 dark:text-slate-300">
            {t('history.emptyDesc')}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button variant="outline" size="md" onClick={onLoadDemoSuite}>
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('history.loadDemoModeBtn')}</span>
            </Button>
            <Link
              to="/scan"
              className="bg-gradient-brand inline-flex h-10 items-center rounded-[12px] px-4 text-sm font-semibold text-white shadow-[0_6px_18px_-4px_hsl(160_84%_39%/0.4)] transition-all hover:opacity-95 active:scale-[0.98]"
            >
              {t('nav.scanCta')}
            </Link>
          </div>
        </Card>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((item) => {
            const cat = getScoreCategory(item.healthScore);
            const bd = calculateSafetyBreakdown(item.ingredients);
            const scoreColor =
              cat === 'good'
                ? 'text-safe'
                : cat === 'moderate'
                  ? 'text-caution'
                  : 'text-harmful';
            return (
              <Card key={item.id} interactive className="flex flex-col justify-between overflow-hidden">
                <div>
                  <div className="relative">
                    <ProductImage
                      src={item.imageUrl}
                      alt={item.name}
                      category={item.category}
                      brand={item.brand}
                      quantity={item.quantity || item.servingSize}
                      imageSource={item.imageSource}
                      zoomable
                      className="aspect-[4/3] w-full"
                    />
                    <span
                      className={`absolute left-3 top-3 rounded-lg bg-white/95 px-2.5 py-1 font-mono text-xs font-bold tabular-nums shadow-xs backdrop-blur-xs dark:bg-[#0B130F]/95 ${scoreColor}`}
                    >
                      {item.healthScore}/100
                    </span>
                  </div>
                  <div className="p-5">
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {item.brand}
                      {item.quantity ? ` · ${item.quantity}` : ''}
                      {' · '}
                      <span className="font-mono tabular-nums">
                        {new Date(item.scannedAt).toLocaleDateString()}
                      </span>
                    </p>
                    <h2 className="mt-1 line-clamp-2 font-display text-base font-bold text-foreground dark:text-slate-100">
                      {item.name}
                    </h2>
                    <p className="mt-1 font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      {bd.safe} {t('result.safetyCounts.safe')} · {bd.caution}{' '}
                      {t('result.safetyCounts.caution')} · {bd.harmful}{' '}
                      {t('result.safetyCounts.harmful')}
                      {bd.unverified > 0
                        ? ` · ${bd.unverified} ${t('result.safetyCounts.unverifiedShort', 'Unverified')}`
                        : ''}
                    </p>
                    <PackDatesBlock product={item} compact />
                    {item.imageSource === 'openfoodfacts' && (
                      <p className="mt-1.5 text-[10px] text-slate-400 dark:text-slate-500">
                        {t('result.imageSourceOff')}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-5 py-3.5 dark:border-slate-800/80">
                  <button
                    type="button"
                    aria-pressed={Boolean(item.isFavorite)}
                    onClick={() => onToggleFavorite(item.id)}
                    aria-label={`${t('history.favoriteItem')} ${item.name}`}
                    className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border transition-colors ${
                      item.isFavorite
                        ? 'border-rose-300 bg-rose-50 text-rose-600 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-400'
                        : 'border-border bg-card text-slate-400 hover:bg-slate-50 hover:text-rose-600 dark:border-slate-700 dark:bg-[#0B130F] dark:hover:bg-slate-800'
                    }`}
                  >
                    <Heart
                      className={`h-4 w-4 ${item.isFavorite ? 'fill-current' : ''}`}
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </button>

                  <Link
                    to="/result/{-$id}" params={{ id: item.id }}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-border bg-card px-3 text-xs font-semibold text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0B130F] dark:text-slate-100 dark:hover:bg-slate-800"
                  >
                    <span>{t('history.viewReport')}</span>
                    <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </Link>

                  <button
                    type="button"
                    onClick={() => onDelete(item.id)}
                    aria-label={`${t('history.deleteItem')} ${item.name}`}
                    className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-border bg-card text-slate-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 dark:border-slate-700 dark:bg-[#0B130F] dark:text-slate-400 dark:hover:border-red-900 dark:hover:bg-red-950/40 dark:hover:text-red-400"
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <ul className="divide-y divide-slate-200/80 dark:divide-slate-800/80">
            {filtered.map((item) => {
              const cat = getScoreCategory(item.healthScore);
              const bd = calculateSafetyBreakdown(item.ingredients);
              const scoreColor =
                cat === 'good'
                  ? 'text-safe'
                  : cat === 'moderate'
                    ? 'text-caution'
                    : 'text-harmful';
              return (
                <li
                  key={item.id}
                  className="flex flex-col justify-between gap-4 p-4 transition-colors hover:bg-muted/45 sm:flex-row sm:items-center sm:p-5"
                >
                  <div className="flex items-center gap-4">
                    <ProductImage
                      src={item.imageUrl}
                      alt={item.name}
                      category={item.category}
                      brand={item.brand}
                      quantity={item.quantity || item.servingSize}
                      imageSource={item.imageSource}
                      zoomable
                      className="h-16 w-16 shrink-0 rounded-2xl border border-slate-200/80 dark:border-slate-800"
                    />
                    <div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {item.brand}
                        {item.quantity ? ` · ${item.quantity}` : ''}
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        {item.category}
                        <span className="mx-1.5" aria-hidden="true">
                          ·
                        </span>
                        <span className="font-mono tabular-nums">
                          {new Date(item.scannedAt).toLocaleDateString()}
                        </span>
                      </p>
                      <h2 className="mt-0.5 font-display text-base font-bold text-foreground dark:text-slate-100">
                        {item.name}
                      </h2>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                        {bd.safe} {t('result.safetyCounts.safe')} · {bd.caution}{' '}
                        {t('result.safetyCounts.caution')} · {bd.harmful}{' '}
                        {t('result.safetyCounts.harmful')}
                        {bd.unverified > 0
                          ? ` · ${bd.unverified} ${t('result.safetyCounts.unverifiedShort', 'Unverified')}`
                          : ''}
                      </p>
                      <PackDatesBlock product={item} compact />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <span className={`font-mono text-lg font-bold tabular-nums ${scoreColor}`}>
                      {item.healthScore}/100
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-pressed={Boolean(item.isFavorite)}
                        onClick={() => onToggleFavorite(item.id)}
                        aria-label={`${t('history.favoriteItem')} ${item.name}`}
                        className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border transition-colors ${
                          item.isFavorite
                            ? 'border-rose-300 bg-rose-50 text-rose-600 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-400'
                            : 'border-border bg-card text-slate-400 hover:bg-slate-50 hover:text-rose-600 dark:border-slate-700 dark:bg-[#0B130F] dark:hover:bg-slate-800'
                        }`}
                      >
                        <Heart
                          className={`h-4 w-4 ${item.isFavorite ? 'fill-current' : ''}`}
                          strokeWidth={1.75}
                          aria-hidden="true"
                        />
                      </button>

                      <Link
                        to="/result/{-$id}" params={{ id: item.id }}
                        className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border bg-card px-3 text-xs font-semibold text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0B130F] dark:text-slate-100 dark:hover:bg-slate-800"
                      >
                        <span>{t('history.viewReport')}</span>
                        <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                      </Link>

                      <button
                        type="button"
                        onClick={() => onDelete(item.id)}
                        aria-label={`${t('history.deleteItem')} ${item.name}`}
                        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-[12px] border border-border bg-card text-muted-foreground transition-colors hover:border-harmful/30 hover:bg-harmful-soft hover:text-harmful"
                      >
                        <Trash2 className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}

export const Route = createFileRoute('/history')({
  head: () => ({
    meta: [
      { title: 'Scan history | LabelSense' },
      { name: 'description', content: 'Your saved food label scans, favourites and past reports, stored on this device.' },
      { property: 'og:title', content: 'Scan history | LabelSense' },
      { property: 'og:description', content: 'Your saved food label scans, favourites and past reports, stored on this device.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: HistoryPageRoute,
});

function HistoryPageRoute() {
  const s = useAppState();
  return (
    <HistoryPage
      history={s.history}
      onDelete={s.deleteScan}
      onToggleFavorite={s.toggleFavorite}
      onClearAll={s.clearHistory}
      onLoadDemoSuite={s.loadDemoSuite}
    />
  );
}
