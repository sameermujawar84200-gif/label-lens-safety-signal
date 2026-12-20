import { createFileRoute } from '@tanstack/react-router';
import { useAppState } from '../context/AppStateContext';
import { AlertTriangle, FileDown, Plus, ScanLine, Sparkles, Trophy, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from '@tanstack/react-router';
import { PackDatesBlock } from '../components/PackDatesBlock';
import { ProductImage } from '../components/ProductImage';
import { SpokenSummaryCard } from '../components/SpokenSummaryCard';
import { Badge, Button, Card, Select } from '../components/ui';
import { useAssistantContext } from '../context/AssistantContext';
import { MOCK_PRODUCTS } from '../data/mockProducts';
import { generateCompareVerdict, GeminiServiceError } from '../services/gemini';
import {
  NutritionMetric,
  ProductAnalysis,
  SupportedLanguage,
  UserProfilePreferences,
} from '../types/ingredient';
import { calculateSafetyBreakdown, evaluateAllergenStatus } from '../utils/analysisLogic';
import {
  CORE_NUTRITION_KEYS,
  formatNutrientDisplay,
  normalizeNutritionMetrics,
  NOT_AVAILABLE_LABEL,
} from '../utils/nutritionNormalization';
import { downloadComparisonPdfReport } from '../utils/pdfReport';
import { compareMultipleProducts } from '../utils/phase3Logic';

interface ComparePageProps {
  history: ProductAnalysis[];
  profile?: UserProfilePreferences;
}

const COMPARE_NUTRIENT_META: Record<
  NutritionMetric['key'],
  { label: string; unit: string; lowerIsBetter: boolean }
> = {
  energy: { label: 'Energy', unit: 'kcal', lowerIsBetter: true },
  sugar: { label: 'Added Sugar', unit: 'g', lowerIsBetter: true },
  sodium: { label: 'Sodium', unit: 'mg', lowerIsBetter: true },
  saturatedFat: { label: 'Saturated Fat', unit: 'g', lowerIsBetter: true },
  fat: { label: 'Total Fat', unit: 'g', lowerIsBetter: true },
  protein: { label: 'Protein', unit: 'g', lowerIsBetter: false },
  carbs: { label: 'Carbohydrates', unit: 'g', lowerIsBetter: true },
  fiber: { label: 'Dietary Fibre', unit: 'g', lowerIsBetter: false },
};

function ComparePage({ history, profile }: ComparePageProps) {
  const { t, i18n } = useTranslation();
  const { setPageState, clearPageState } = useAssistantContext();
  const lang = (i18n.language?.slice(0, 2) || 'en') as SupportedLanguage;
  const routeSearch = Route.useSearch();

  const pool = useMemo(() => {
    const map = new Map<string, ProductAnalysis>();
    for (const item of history) map.set(item.id, item);
    for (const demo of MOCK_PRODUCTS) {
      if (!map.has(demo.id)) map.set(demo.id, demo);
    }
    return Array.from(map.values());
  }, [history]);

  const initialA = (routeSearch.a ?? null);
  const validInitialA = pool.some((p) => p.id === initialA) ? initialA! : pool[0]?.id ?? '';
  const initialB = pool.find((p) => p.id !== validInitialA)?.id ?? pool[0]?.id ?? '';
  const initialC =
    pool.find((p) => p.id !== validInitialA && p.id !== initialB)?.id ?? pool[0]?.id ?? '';

  const [productAId, setProductAId] = useState(validInitialA);
  const [productBId, setProductBId] = useState(initialB);
  const [productCId, setProductCId] = useState<string | null>(null);

  const [aiVerdict, setAiVerdict] = useState<string | null>(null);
  const [verdictLoading, setVerdictLoading] = useState(false);
  const [verdictError, setVerdictError] = useState<string | null>(null);

  const selectedProducts = useMemo(() => {
    const ids = productCId ? [productAId, productBId, productCId] : [productAId, productBId];
    return ids
      .map((id) => pool.find((p) => p.id === id))
      .filter((p): p is ProductAnalysis => Boolean(p));
  }, [pool, productAId, productBId, productCId]);

  useEffect(() => {
    setPageState({
      pageType: 'compare',
      comparedProducts: selectedProducts,
    });
  }, [selectedProducts, setPageState]);

  useEffect(() => {
    return () => {
      clearPageState();
    };
  }, [clearPageState]);

  const summary = useMemo(
    () => compareMultipleProducts(selectedProducts, profile),
    [selectedProducts, profile]
  );

  const normalizedByProduct = useMemo(() => {
    const map = new Map<string, ReturnType<typeof normalizeNutritionMetrics>>();
    for (const p of selectedProducts) {
      map.set(
        p.id,
        normalizeNutritionMetrics(p.nutrition, {
          servingSize: p.servingSize,
          basis: p.nutritionBasis,
          analysisSource: p.analysisSource,
        })
      );
    }
    return map;
  }, [selectedProducts]);

  const recommendedProduct =
    summary.recommendedId === 'tie'
      ? null
      : selectedProducts.find((p) => p.id === summary.recommendedId) ?? null;

  const winnerProduct =
    summary.winnerId === 'tie'
      ? null
      : selectedProducts.find((p) => p.id === summary.winnerId) ?? null;

  const handleSelectChange = (setter: (val: string) => void, val: string) => {
    setter(val);
    setAiVerdict(null);
    setVerdictError(null);
  };

  const handleGenerateAiVerdict = async () => {
    if (selectedProducts.length < 2) return;
    setVerdictLoading(true);
    setVerdictError(null);
    try {
      const verdict = await generateCompareVerdict(selectedProducts, lang, profile);
      setAiVerdict(verdict);
    } catch (err) {
      if (err instanceof GeminiServiceError) {
        setVerdictError(err.message);
      } else {
        setVerdictError(t('compare.verdictErrorFallback'));
      }
    } finally {
      setVerdictLoading(false);
    }
  };

  const handleDownloadPdf = () => {
    if (selectedProducts.length < 2) return;
    void downloadComparisonPdfReport(selectedProducts, summary, profile);
  };

  const pickBestNutrientId = (key: NutritionMetric['key'], lowerIsBetter: boolean): string | null => {
    const valid = selectedProducts
      .map((p) => ({ id: p.id, val: summary.per100gByProduct[p.id]?.[key] }))
      .filter((x): x is { id: string; val: number } => typeof x.val === 'number');
    if (valid.length < 2) return null;
    const bestVal = lowerIsBetter
      ? Math.min(...valid.map((v) => v.val))
      : Math.max(...valid.map((v) => v.val));
    const winners = valid.filter((v) => v.val === bestVal);
    return winners.length === 1 ? winners[0].id : null;
  };

  return (
    <div className="mx-auto max-w-[1200px] space-y-8 px-4 py-10 sm:px-6 lg:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold tracking-[-0.03em] text-foreground sm:text-[42px] sm:leading-[1.12]">
            {t('compare.title')}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {t('compare.subtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            disabled={selectedProducts.length < 2}
            onClick={handleDownloadPdf}
            data-testid="compare-download-pdf-btn"
          >
            <FileDown className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{t('compare.downloadComparePdfBtn', 'Download PDF')}</span>
          </Button>
          {!productCId && pool.length >= 3 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                setProductCId(initialC);
                setAiVerdict(null);
              }}
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>{t('compare.addThirdBtn')}</span>
            </Button>
          )}
          <Link
            to="/scan"
            className="bg-gradient-brand inline-flex h-9 items-center gap-1.5 rounded-[12px] px-4 text-xs font-semibold text-white shadow-[0_6px_18px_-6px_hsl(160_84%_39%/0.45)] transition-all hover:opacity-95 active:scale-[0.97]"
          >
            <ScanLine className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>{t('compare.scanNewBtn')}</span>
          </Link>
        </div>
      </div>

      {/* Spoken AI Summary with Animated Avatar */}
      {selectedProducts.length >= 2 && (
        <SpokenSummaryCard mode="compare" products={selectedProducts} />
      )}

      {/* Product Selectors (2 or 3 slots) */}
      <div
        className={`grid grid-cols-1 gap-5 ${
          productCId ? 'lg:grid-cols-3' : 'md:grid-cols-2'
        }`}
      >
        {[
          {
            slotKey: 'A',
            label: t('compare.productA'),
            value: productAId,
            onChange: (v: string) => handleSelectChange(setProductAId, v),
            product: selectedProducts[0],
            removable: false,
          },
          {
            slotKey: 'B',
            label: t('compare.productB'),
            value: productBId,
            onChange: (v: string) => handleSelectChange(setProductBId, v),
            product: selectedProducts[1],
            removable: false,
          },
          ...(productCId
            ? [
                {
                  slotKey: 'C',
                  label: t('compare.productC'),
                  value: productCId,
                  onChange: (v: string) => handleSelectChange((x) => setProductCId(x), v),
                  product: selectedProducts[2],
                  removable: true,
                },
              ]
            : []),
        ].map((slot) => {
          const isRecommended = slot.product && summary.recommendedId === slot.product.id;
          const isWinner = slot.product && summary.winnerId === slot.product.id;
          const conflicts = slot.product
            ? summary.allergenConflictsByProduct[slot.product.id] || []
            : [];
          return (
            <Card
              key={slot.slotKey}
              tone={isRecommended || isWinner ? 'emerald' : 'default'}
              className={`p-5 transition-colors ${
                isRecommended || isWinner ? 'border-emerald-400 dark:border-emerald-600' : ''
              }`}
            >
              <div className="flex min-h-6 items-center justify-between gap-2">
                <label
                  htmlFor={`compare-slot-${slot.slotKey}`}
                  className="text-xs font-semibold text-slate-500 dark:text-slate-400"
                >
                  {slot.label}
                </label>
                <div className="flex items-center gap-2">
                  {(isRecommended || isWinner) && (
                    <Badge tone="safe" className="px-2 py-0.5 text-[11px]">
                      <Trophy className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                      {isRecommended
                        ? t('compare.recommendedBadge', 'Recommended')
                        : t('compare.winnerBadge')}
                    </Badge>
                  )}
                  {slot.removable && (
                    <button
                      type="button"
                      onClick={() => {
                        setProductCId(null);
                        setAiVerdict(null);
                      }}
                      aria-label={t('compare.removeThirdBtn')}
                      className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              <Select
                id={`compare-slot-${slot.slotKey}`}
                aria-label={slot.label}
                value={slot.value}
                onChange={(e) => slot.onChange(e.target.value)}
                className="mt-2 font-medium"
              >
                {pool.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.healthScore}/100)
                  </option>
                ))}
              </Select>

              {slot.product && (
                <div className="mt-4 flex items-center gap-4">
                  <ProductImage
                    src={slot.product.imageUrl}
                    alt={slot.product.name}
                    category={slot.product.category}
                    brand={slot.product.brand}
                    quantity={slot.product.quantity || slot.product.servingSize}
                    imageSource={slot.product.imageSource}
                    zoomable
                    className="h-14 w-14 shrink-0 rounded-2xl border border-slate-200/80 dark:border-slate-800"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {slot.product.brand}
                    </p>
                    <p className="truncate font-display text-base font-bold text-foreground">
                      {slot.product.name}
                    </p>
                    <p className="mt-0.5 font-mono text-sm font-bold text-primary tabular-nums">
                      {slot.product.healthScore} / 100
                    </p>
                    {conflicts.length > 0 && (
                      <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-red-700 dark:text-red-400">
                        <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>Allergy/Diet conflict: {conflicts.map((c) => c.key).join(', ')}</span>
                      </p>
                    )}
                  </div>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {/* Recommendation, Winner & AI Verdict Banner */}
      <Card tone="emerald" className="space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Trophy
              className="h-4 w-4 text-primary"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            {recommendedProduct ? (
              <span>
                {t('compare.recommendedTitle', 'Recommended for your profile & goal:')}{' '}
                <strong className="font-bold">{recommendedProduct.name}</strong> (
                <span className="font-mono tabular-nums">
                  {summary.goalScores[recommendedProduct.id]}/100
                </span>
                )
              </span>
            ) : winnerProduct ? (
              <span>
                {t('compare.winnerBanner')}{' '}
                <strong className="font-bold">{winnerProduct.name}</strong> (
                <span className="font-mono tabular-nums">{winnerProduct.healthScore}/100</span>)
              </span>
            ) : (
              <span>{t('compare.tieBanner')}</span>
            )}
          </div>

          <Button
            variant="primary"
            size="sm"
            disabled={verdictLoading || selectedProducts.length < 2}
            onClick={handleGenerateAiVerdict}
          >
            <Sparkles className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>
              {verdictLoading ? t('compare.verdictLoading') : t('compare.generateVerdictBtn')}
            </span>
          </Button>
        </div>

        <p className="text-sm leading-relaxed text-safe-foreground">
          {aiVerdict ?? summary.recommendationReason}
        </p>

        {summary.differenceBullets.length > 0 && (
          <div className="rounded-xl border border-safe/25 bg-card/85 p-3.5">
            <h3 className="text-xs font-semibold text-safe-foreground">
              {t('compare.keyDifferencesTitle', 'Key differences (normalized per 100 g)')}
            </h3>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-slate-700 dark:text-slate-300">
              {summary.differenceBullets.map((b, idx) => (
                <li key={idx}>{b}</li>
              ))}
            </ul>
          </div>
        )}

        {verdictError && (
          <p className="text-xs font-medium text-amber-800 dark:text-amber-300">{verdictError}</p>
        )}
      </Card>

      {/* Side-by-Side Comparison Table (Per 100 g normalized + per serving sub-line) */}
      <Card className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-border bg-muted/60 text-xs font-semibold text-muted-foreground">
            <tr>
              <th className="w-48 px-5 py-4 align-bottom">
                <div>{t('compare.metric')}</div>
                <div className="mt-0.5 text-[11px] font-normal text-slate-500 dark:text-slate-400">
                  Normalized per 100 g/ml
                </div>
              </th>
              {selectedProducts.map((p, idx) => {
                const isWinner =
                  summary.recommendedId === p.id ||
                  (summary.recommendedId === 'tie' && summary.winnerId === p.id);
                return (
                  <th
                    key={`${p.id}-${idx}`}
                    className={`px-5 py-4 align-top ${
                      isWinner ? 'bg-emerald-50/70 dark:bg-emerald-950/25' : ''
                    }`}
                  >
                    <div className="flex flex-col gap-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <ProductImage
                          src={p.imageUrl}
                          alt={p.name}
                          category={p.category}
                          brand={p.brand}
                          quantity={p.quantity || p.servingSize}
                          imageSource={p.imageSource}
                          zoomable
                          className="h-16 w-16 shrink-0 rounded-2xl border border-slate-200/80 dark:border-slate-700"
                        />
                        {isWinner && (
                          <Badge tone="safe" className="px-2 py-0.5 text-[11px]">
                            <Trophy className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                            {summary.recommendedId === p.id
                              ? t('compare.recommendedBadge', 'Recommended')
                              : t('compare.winnerBadge')}
                          </Badge>
                        )}
                      </div>
                      <div>
                        <p
                          className={`font-display text-sm font-bold leading-snug ${
                            isWinner
                              ? 'text-primary'
                              : 'text-foreground'
                          }`}
                        >
                          {p.name}
                        </p>
                        <p className="mt-0.5 text-[11px] font-normal text-slate-500 dark:text-slate-400">
                          {p.brand}
                          {p.servingSize ? ` · Serve: ${p.servingSize}` : ''}
                        </p>
                        <PackDatesBlock product={p} compact />
                      </div>
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
            <tr>
              <td className="px-5 py-3.5 font-medium text-slate-900 dark:text-slate-100">
                {t('result.scoreLabel')} (Goal estimate)
              </td>
              {selectedProducts.map((p, idx) => (
                <td
                  key={`${p.id}-score-${idx}`}
                  className={`px-5 py-3.5 font-mono font-bold tabular-nums ${
                    summary.recommendedId === p.id || summary.winnerId === p.id
                      ? 'text-safe'
                      : 'text-foreground'
                  }`}
                >
                  {summary.goalScores[p.id] ?? p.healthScore}/100
                </td>
              ))}
            </tr>

            <tr>
              <td className="px-5 py-3.5 font-medium text-slate-900 dark:text-slate-100">
                {t('compare.harmfulIngredientsLabel')}
              </td>
              {selectedProducts.map((p, idx) => {
                const harmful = p.ingredients.filter((i) => i.safetyLevel === 'harmful');
                return (
                  <td
                    key={`${p.id}-harm-${idx}`}
                    className={`px-5 py-3.5 text-xs ${
                      summary.fewestHarmfulId === p.id
                        ? 'font-semibold text-safe'
                        : 'text-foreground/85'
                    }`}
                  >
                    <span className="font-mono font-bold tabular-nums">{harmful.length}</span>
                    {harmful.length > 0 && (
                      <span className="ml-1.5 text-slate-500 dark:text-slate-400">
                        ({harmful.map((h) => h.insNumber || h.name).join(', ')})
                      </span>
                    )}
                  </td>
                );
              })}
            </tr>

            <tr>
              <td className="px-5 py-3.5 font-medium text-slate-900 dark:text-slate-100">
                {t('compare.additivesCount')}
              </td>
              {selectedProducts.map((p, idx) => {
                const bd = calculateSafetyBreakdown(p.ingredients);
                return (
                  <td
                    key={`${p.id}-add-${idx}`}
                    className="px-5 py-3.5 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300"
                  >
                    {bd.caution + bd.harmful}
                    {bd.unverified > 0 ? ` (${bd.unverified} unverified)` : ''}
                  </td>
                );
              })}
            </tr>

            {/* All 8 core nutrients normalized per 100 g */}
            {CORE_NUTRITION_KEYS.map((key) => {
              const meta = COMPARE_NUTRIENT_META[key];
              const bestId = pickBestNutrientId(key, meta.lowerIsBetter);
              return (
                <tr key={key}>
                  <td className="px-5 py-3.5 font-medium text-slate-900 dark:text-slate-100">
                    {meta.label}{' '}
                    <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                      / 100 g
                    </span>
                  </td>
                  {selectedProducts.map((p, idx) => {
                    const norm = normalizedByProduct.get(p.id);
                    const metric = norm?.metrics.find((m) => m.key === key);
                    const isBest = bestId === p.id;
                    const missing = !metric || Boolean(metric.missingOnPack) || metric.per100gValue === null;
                    return (
                      <td
                        key={`${p.id}-${key}-${idx}`}
                        className={`px-5 py-3.5 text-xs ${
                          isBest
                            ? 'font-semibold text-safe'
                            : 'text-foreground/85'
                        }`}
                      >
                        {missing ? (
                          <span className="italic text-slate-500 dark:text-slate-400">
                            {t('result.notAvailableOnPack', NOT_AVAILABLE_LABEL)}
                          </span>
                        ) : (
                          <div>
                            <div className="font-mono tabular-nums">
                              {formatNutrientDisplay(metric.per100gValue, meta.unit, false)}
                            </div>
                            {metric.perServingValue !== null &&
                              metric.perServingValue !== undefined &&
                              metric.perServingValue !== metric.per100gValue && (
                                <div className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                                  ({formatNutrientDisplay(metric.perServingValue, meta.unit, false)} / serving)
                                </div>
                              )}
                          </div>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}

            <tr>
              <td className="px-5 py-3.5 font-medium text-slate-900 dark:text-slate-100">
                Unique Ingredient Differences
              </td>
              {selectedProducts.map((p, idx) => {
                const diff = summary.ingredientDiffs.find((d) => d.productId === p.id);
                const items = [
                  ...(diff?.uniqueHarmful.map((n) => ({ n, tone: 'text-red-700 dark:text-red-400' })) || []),
                  ...(diff?.uniqueCaution.slice(0, 3).map((n) => ({ n, tone: 'text-amber-700 dark:text-amber-400' })) || []),
                  ...(diff?.uniqueUnverified.slice(0, 2).map((n) => ({ n: `${n} (unverified)`, tone: 'text-slate-500 dark:text-slate-400' })) || []),
                ];
                return (
                  <td
                    key={`${p.id}-diff-${idx}`}
                    className="px-5 py-3.5 text-xs text-slate-700 dark:text-slate-300"
                  >
                    {items.length === 0 ? (
                      <span className="text-slate-500 dark:text-slate-400">None unique</span>
                    ) : (
                      <ul className="space-y-0.5">
                        {items.map((item, i) => (
                          <li key={i} className={item.tone}>
                            {item.n}
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                );
              })}
            </tr>

            <tr>
              <td className="px-5 py-3.5 font-medium text-slate-900 dark:text-slate-100">
                {t('compare.allergensLabel')}
              </td>
              {selectedProducts.map((p, idx) => {
                const verification = p.allergenVerification ?? evaluateAllergenStatus(p);
                const conflicts = summary.allergenConflictsByProduct[p.id] || [];
                return (
                  <td
                    key={`${p.id}-alg-${idx}`}
                    className="px-5 py-3.5 text-xs text-slate-700 dark:text-slate-300"
                  >
                    {conflicts.length > 0 && (
                      <p className="mb-1 font-semibold text-red-700 dark:text-red-400">
                        Profile alert: {conflicts.map((c) => c.key).join(', ')}
                      </p>
                    )}
                    {p.allergensPresent.length > 0 ? (
                      p.allergensPresent.join(', ')
                    ) : verification.status === 'insufficient' ? (
                      <span className="font-medium text-amber-800 dark:text-amber-300">
                        {t(
                          'result.allergenInsufficientNote',
                          'Insufficient information to verify allergens, please check the pack.'
                        )}
                      </span>
                    ) : (
                      t('compare.noMajorAllergens')
                    )}
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>
      </Card>
    </div>
  );
}

export const Route = createFileRoute('/compare')({
  validateSearch: (search: Record<string, unknown>): { a?: string } => {
    const a = search['a'];
    return typeof a === 'string' && a ? { a } : {};
  },
  head: () => ({
    meta: [
      { title: 'Compare products | LabelSense' },
      { name: 'description', content: 'Compare two scanned products side by side on health score, additives and nutrition.' },
      { property: 'og:title', content: 'Compare products | LabelSense' },
      { property: 'og:description', content: 'Compare two scanned products side by side on health score, additives and nutrition.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: ComparePageRoute,
});

function ComparePageRoute() {
  const s = useAppState();
  return (
    <ComparePage history={s.history} profile={s.profile} />
  );
}
