import { createFileRoute } from '@tanstack/react-router';
import { useAppState } from '../context/AppStateContext';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Clock,
  Database,
  Droplets,
  Flame,
  Gauge,
  GitCompare,
  MessageSquareText,
  ScanLine,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from '@tanstack/react-router';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { IngredientBadge } from '../components/IngredientBadge';
import { ProductImage } from '../components/ProductImage';
import { Badge, Card, CountUpNumber, Input, Select } from '../components/ui';
import fssaiData from '../data/fssai.json';
import {
  DailyIntakeEntry,
  FssaiAdditive,
  ProductAnalysis,
  SafetyLevel,
  UserProfilePreferences,
} from '../types/ingredient';
import { filterFssaiAdditives, getScoreCategory } from '../utils/analysisLogic';
import {
  computeTodayIntakeTotals,
  DAILY_NUTRITION_LIMITS,
  loadDailyIntakeLog,
  removeIntakeEntry,
} from '../utils/extraFeatures';
import { computeDashboardAnalytics, getDashboardProductHighlights } from '../utils/phase3Logic';

interface DashboardPageProps {
  history: ProductAnalysis[];
  profile: UserProfilePreferences;
}

const FSSAI_ITEMS = fssaiData as FssaiAdditive[];

const SAFETY_COLORS: Record<SafetyLevel, string> = {
  safe: '#10B981',
  caution: '#F59E0B',
  harmful: '#EF4444',
  unverified: '#64748B',
};

interface ChartTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number | string;
    color?: string;
    payload?: Record<string, unknown>;
  }>;
  label?: string;
  suffix?: string;
}

function DashboardChartTooltip({ active, payload, label, suffix = '' }: ChartTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl border border-border bg-popover/95 px-3.5 py-2.5 text-xs text-popover-foreground shadow-[var(--shadow-soft-hover)] backdrop-blur-md">
      {label && <p className="mb-1 font-display font-bold text-foreground">{label}</p>}
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div key={`${entry.name}-${idx}`} className="flex items-center justify-between gap-4">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              {entry.color && (
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: entry.color }}
                  aria-hidden="true"
                />
              )}
              <span>{entry.name}</span>
            </span>
            <span className="font-mono font-bold tabular-nums text-foreground">
              {entry.value}
              {suffix}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function IntakeRingCard({
  label,
  value,
  limit,
  unit,
  pct,
  icon: Icon,
  accentClass,
}: {
  label: string;
  value: number;
  limit: number;
  unit: string;
  pct: number;
  icon: typeof Flame;
  accentClass: string;
}) {
  const radius = 30;
  const circumference = 2 * Math.PI * radius;
  const clampedPct = Math.min(100, Math.max(0, pct));
  const dashOffset = circumference - (clampedPct / 100) * circumference;

  const isOver = pct >= 100;
  const isWatch = pct >= 75 && pct < 100;
  const ringColor = isOver ? '#EF4444' : isWatch ? '#F59E0B' : '#10B981';
  const statusTone = isOver ? 'harmful' : isWatch ? 'caution' : 'safe';
  const statusLabel = isOver ? 'Limit reached' : isWatch ? 'Approaching' : 'On track';

  return (
    <div className="flex items-center gap-4 rounded-[20px] border border-border bg-muted/45 p-4 transition-colors hover:bg-muted/70">
      <div className="relative flex h-[74px] w-[74px] shrink-0 items-center justify-center">
        <svg viewBox="0 0 74 74" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle
            cx="37"
            cy="37"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="6.5"
            className="text-border"
          />
          <circle
            cx="37"
            cy="37"
            r={radius}
            fill="none"
            stroke={ringColor}
            strokeWidth="6.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
          />
        </svg>
        <span className="absolute font-mono text-xs font-extrabold tabular-nums text-foreground">
          {pct}%
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
            <Icon className={`h-3.5 w-3.5 shrink-0 ${accentClass}`} strokeWidth={2} aria-hidden="true" />
            <span className="truncate">{label}</span>
          </span>
        </div>

        <p className="mt-1 flex items-baseline gap-1 font-display text-2xl font-extrabold tabular-nums text-foreground">
          <span>{value}</span>
          <span className="text-xs font-semibold text-muted-foreground">{unit}</span>
        </p>

        <div className="mt-1.5 flex items-center justify-between gap-2">
          <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
            of {limit} {unit}
          </span>
          <Badge tone={statusTone} className="px-2 py-0.5 text-[10px]">
            {statusLabel}
          </Badge>
        </div>
      </div>
    </div>
  );
}

function ChartEmptyIllustration({ message }: { message: string }) {
  return (
    <div className="flex h-60 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-border bg-muted/30 px-4 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <BarChart3 className="h-6 w-6" strokeWidth={1.75} aria-hidden="true" />
      </div>
      <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">{message}</p>
      <Link
        to="/scan"
        className="inline-flex h-8 items-center gap-1.5 rounded-full border border-border bg-card px-3.5 text-xs font-semibold text-foreground transition-colors hover:border-primary/40 hover:text-primary"
      >
        <ScanLine className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
        <span>Scan a product</span>
      </Link>
    </div>
  );
}

function DashboardPage({ history, profile }: DashboardPageProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [safetyFilter, setSafetyFilter] = useState<SafetyLevel | 'all'>('all');
  const [intakeEntries, setIntakeEntries] = useState<DailyIntakeEntry[]>(() =>
    loadDailyIntakeLog()
  );

  useEffect(() => {
    setIntakeEntries(loadDailyIntakeLog());
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of FSSAI_ITEMS) {
      set.add(item.category);
    }
    return Array.from(set).sort();
  }, []);

  const filteredAdditives = useMemo(
    () => filterFssaiAdditives(FSSAI_ITEMS, query, category, safetyFilter),
    [query, category, safetyFilter]
  );

  const analytics = useMemo(() => computeDashboardAnalytics(history), [history]);
  const highlights = useMemo(() => getDashboardProductHighlights(history, 4), [history]);
  const todayIntake = useMemo(
    () => computeTodayIntakeTotals(intakeEntries),
    [intakeEntries]
  );

  const activeFiltersCount = profile.allergies.length + profile.diets.length;

  const totalIngredientsAnalyzed = useMemo(
    () => analytics.safetyRatio.reduce((acc, item) => acc + item.value, 0),
    [analytics.safetyRatio]
  );

  const trendStats = useMemo(() => {
    if (analytics.scoreTrend.length === 0) {
      return { best: 0, lowest: 0, latest: 0 };
    }
    const scores = analytics.scoreTrend.map((d) => d.score);
    return {
      best: Math.max(...scores),
      lowest: Math.min(...scores),
      latest: scores[scores.length - 1] ?? 0,
    };
  }, [analytics.scoreTrend]);

  const avgCat = getScoreCategory(analytics.averageScore);
  const avgBarColor =
    avgCat === 'good' ? 'bg-safe' : avgCat === 'moderate' ? 'bg-caution' : 'bg-harmful';

  const safetyCounts = useMemo(() => {
    const counts = { all: FSSAI_ITEMS.length, safe: 0, caution: 0, harmful: 0 };
    for (const item of FSSAI_ITEMS) {
      if (item.safetyLevel === 'safe') counts.safe += 1;
      else if (item.safetyLevel === 'caution') counts.caution += 1;
      else if (item.safetyLevel === 'harmful') counts.harmful += 1;
    }
    return counts;
  }, []);

  return (
    <div className="mx-auto max-w-[1200px] space-y-7 px-4 py-8 sm:px-6 lg:py-10">
      {/* Executive Header Bar */}
      <Card
        tone="glass"
        className="relative overflow-hidden border-border p-6 sm:p-7"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-gradient-to-br from-emerald-500/18 to-teal-400/12 blur-3xl"
        />
        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="emerald">
                <Activity className="mr-1 h-3 w-3" strokeWidth={2.2} aria-hidden="true" />
                <span>Nutrition Command Center</span>
              </Badge>
              <Badge tone="neutral" className="capitalize">
                Goal: {t(`goals.${profile.healthGoal || 'balanced'}`)}
              </Badge>
            </div>
            <h1 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.03em] text-foreground sm:text-[38px] sm:leading-[1.1]">
              {t('dashboard.title')}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
              {t('dashboard.subtitle')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/scan"
              className="bg-gradient-brand inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-[12px] px-4 text-xs font-semibold text-white shadow-[0_8px_22px_-8px_hsl(160_84%_36%/0.6)] transition-all hover:-translate-y-0.5 active:scale-[0.97]"
            >
              <ScanLine className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              <span>{t('nav.scanCta', 'Scan product')}</span>
            </Link>
            <Link
              to="/compare"
              className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[12px] border border-border bg-card px-3.5 text-xs font-semibold text-foreground shadow-xs transition-colors hover:border-primary/35 hover:bg-muted/60"
            >
              <GitCompare className="h-3.5 w-3.5 text-primary" strokeWidth={2} aria-hidden="true" />
              <span>{t('nav.compare')}</span>
            </Link>
            <Link
              to="/ask"
              className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[12px] border border-border bg-card px-3.5 text-xs font-semibold text-foreground shadow-xs transition-colors hover:border-primary/35 hover:bg-muted/60"
            >
              <MessageSquareText className="h-3.5 w-3.5 text-primary" strokeWidth={2} aria-hidden="true" />
              <span>{t('nav.ask')}</span>
            </Link>
          </div>
        </div>
      </Card>

      {/* Executive KPI Stat Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card interactive className="flex flex-col justify-between p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-muted-foreground">
                {t('dashboard.kpiTotalScans')}
              </p>
              <p className="mt-2 font-display text-3xl font-extrabold text-foreground tabular-nums">
                <CountUpNumber target={history.length} />
              </p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
              <ScanLine className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 text-[11px] font-medium text-muted-foreground">
            {totalIngredientsAnalyzed > 0
              ? `${totalIngredientsAnalyzed} total ingredients parsed`
              : 'Ready for your first scan'}
          </p>
        </Card>

        <Card interactive className="flex flex-col justify-between p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-muted-foreground">
                {t('dashboard.kpiAvgScore')}
              </p>
              <p className="mt-2 flex items-baseline gap-1 font-display text-3xl font-extrabold tabular-nums">
                <span className="gradient-text-brand">
                  <CountUpNumber target={analytics.averageScore} />
                </span>
                <span className="text-sm font-semibold text-muted-foreground">/100</span>
              </p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-teal-500/12 text-teal-700 dark:text-teal-300">
              <Gauge className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className={`h-full rounded-full transition-all duration-500 ${avgBarColor}`}
              style={{ width: `${Math.min(100, Math.max(0, analytics.averageScore))}%` }}
            />
          </div>
        </Card>

        <Card interactive className="flex flex-col justify-between p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-muted-foreground">
                {t('dashboard.kpiAdditivesIndexed')}
              </p>
              <p className="mt-2 font-display text-3xl font-extrabold text-foreground tabular-nums">
                <CountUpNumber target={FSSAI_ITEMS.length} />
              </p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-sky-500/12 text-sky-700 dark:text-sky-300">
              <Database className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 text-[11px] font-medium text-muted-foreground">
            {safetyCounts.harmful} flagged high-risk · {safetyCounts.caution} caution
          </p>
        </Card>

        <Card interactive className="flex flex-col justify-between p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-muted-foreground">
                {t('dashboard.kpiFlaggedProfiles')}
              </p>
              <p className="mt-2 font-display text-3xl font-extrabold text-foreground tabular-nums">
                <CountUpNumber target={activeFiltersCount} />
              </p>
            </div>
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] bg-amber-500/12 text-amber-700 dark:text-amber-300">
              <ShieldAlert className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
            </span>
          </div>
          <Link
            to="/profile"
            className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
          >
            <span>
              {profile.allergies.length} allergies · {profile.diets.length} diet rules
            </span>
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </Card>
      </div>

      {/* Today's Daily Intake Progress Rings */}
      <Card className="p-6" data-testid="daily-intake-card">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary/12 text-primary">
                <Sparkles className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </span>
              <h2 className="font-display text-lg font-bold text-foreground">
                {t('extras.dashboardIntakeTitle')}
              </h2>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {t('extras.dashboardIntakeDesc')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge tone="neutral">
              {new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
            </Badge>
            <Link
              to="/scan"
              className="text-xs font-semibold text-primary hover:underline"
            >
              {t('nav.scanCta')}
            </Link>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
          <IntakeRingCard
            label={t('extras.caloriesLabel')}
            value={todayIntake.calories}
            limit={DAILY_NUTRITION_LIMITS.calories}
            unit="kcal"
            pct={todayIntake.caloriesPct}
            icon={Flame}
            accentClass="text-orange-500"
          />
          <IntakeRingCard
            label={t('extras.sugarLabel')}
            value={todayIntake.sugarG}
            limit={DAILY_NUTRITION_LIMITS.sugarG}
            unit="g"
            pct={todayIntake.sugarPct}
            icon={AlertTriangle}
            accentClass="text-rose-500"
          />
          <IntakeRingCard
            label={t('extras.sodiumLabel')}
            value={todayIntake.sodiumMg}
            limit={DAILY_NUTRITION_LIMITS.sodiumMg}
            unit="mg"
            pct={todayIntake.sodiumPct}
            icon={Droplets}
            accentClass="text-sky-500"
          />
        </div>

        {todayIntake.todayEntries.length === 0 ? (
          <p className="mt-4 rounded-xl bg-muted/45 px-4 py-3 text-xs text-muted-foreground">
            {t('extras.dashboardIntakeEmpty')}
          </p>
        ) : (
          <div className="mt-5 space-y-2 border-t border-border pt-4">
            <p className="text-xs font-bold text-foreground">{t('extras.todayLogTitle')}</p>
            <ul className="divide-y divide-border">
              {todayIntake.todayEntries.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-foreground">{entry.productName}</span>
                    <span className="ml-2 font-mono text-muted-foreground tabular-nums">
                      ({entry.servings}x · {entry.calories} kcal · {entry.sugarG}g sugar ·{' '}
                      {entry.sodiumMg}mg sodium)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIntakeEntries(removeIntakeEntry(entry.id))}
                    aria-label={`${t('extras.clearEntryLabel')} ${entry.productName}`}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-harmful-soft hover:text-harmful"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t('extras.clearEntryLabel')}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      {/* Analytics Bento Grid */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Chart 1: Score Trend Over Time */}
        <Card className="p-6 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-primary" strokeWidth={2} aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-foreground">
                  {t('dashboard.chartScoreTrendTitle')}
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {t('dashboard.chartScoreTrendDesc')}
              </p>
            </div>

            {analytics.scoreTrend.length > 0 && (
              <div className="flex items-center gap-2">
                <Badge tone="safe" className="tabular-nums">
                  Best {trendStats.best}
                </Badge>
                <Badge tone="neutral" className="tabular-nums">
                  Latest {trendStats.latest}
                </Badge>
              </div>
            )}
          </div>

          {analytics.scoreTrend.length === 0 ? (
            <div className="mt-4">
              <ChartEmptyIllustration message={t('dashboard.chartEmptyState')} />
            </div>
          ) : (
            <div className="mt-5 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={analytics.scoreTrend}
                  margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="scoreFillEmerald" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10B981" stopOpacity={0.34} />
                      <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="currentColor"
                    opacity={0.1}
                  />
                  <XAxis
                    dataKey="shortName"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                  />
                  <YAxis
                    domain={[0, 100]}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                  />
                  <Tooltip content={<DashboardChartTooltip suffix="/100" />} />
                  <Area
                    type="monotone"
                    dataKey="score"
                    name="Health Score"
                    stroke="#10B981"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#10B981', strokeWidth: 2, stroke: '#ffffff' }}
                    activeDot={{ r: 5.5, fill: '#059669', strokeWidth: 2, stroke: '#ffffff' }}
                    fillOpacity={1}
                    fill="url(#scoreFillEmerald)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        {/* Chart 2: Safe vs Caution vs Harmful Ratio */}
        <Card className="p-6 lg:col-span-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" strokeWidth={2} aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-foreground">
              {t('dashboard.chartRatioTitle')}
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t('dashboard.chartRatioDesc')}
          </p>

          {history.length === 0 ? (
            <div className="mt-4">
              <ChartEmptyIllustration message={t('dashboard.chartEmptyState')} />
            </div>
          ) : (
            <div className="mt-4 flex flex-col items-center">
              <div className="relative h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={analytics.safetyRatio}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={82}
                      paddingAngle={3}
                      strokeWidth={0}
                      isAnimationActive={false}
                    >
                      {analytics.safetyRatio.map((entry) => (
                        <Cell key={entry.key} fill={SAFETY_COLORS[entry.key]} />
                      ))}
                    </Pie>
                    <Tooltip content={<DashboardChartTooltip />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="font-display text-2xl font-extrabold tabular-nums text-foreground">
                    {totalIngredientsAnalyzed}
                  </span>
                  <span className="text-[10px] font-semibold text-muted-foreground">
                    ingredients
                  </span>
                </div>
              </div>

              <div className="mt-3 grid w-full grid-cols-2 gap-2">
                {analytics.safetyRatio.map((entry) => {
                  const pct =
                    totalIngredientsAnalyzed > 0
                      ? Math.round((entry.value / totalIngredientsAnalyzed) * 100)
                      : 0;
                  return (
                    <div
                      key={entry.key}
                      className="flex items-center justify-between rounded-xl border border-border bg-muted/45 px-3 py-2 text-xs"
                    >
                      <span className="inline-flex items-center gap-2 text-foreground">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: SAFETY_COLORS[entry.key] }}
                        />
                        <span className="font-medium">
                          {t(`result.safetyCounts.${entry.key}`)}
                        </span>
                      </span>
                      <span className="font-mono font-bold tabular-nums text-foreground">
                        {entry.value}{' '}
                        <span className="font-normal text-muted-foreground">({pct}%)</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Card>

        {/* Chart 3: Most Frequent Caution / Harmful Ingredients */}
        <Card className="p-6 lg:col-span-12">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-caution" strokeWidth={2} aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-foreground">
                  {t('dashboard.chartBadIngredientsTitle')}
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {t('dashboard.chartBadIngredientsDesc')}
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-medium text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-harmful" />
                <span>{t('result.safetyCounts.harmful')}</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-caution" />
                <span>{t('result.safetyCounts.caution')}</span>
              </span>
            </div>
          </div>

          {analytics.topBadIngredients.length === 0 ? (
            <div className="mt-4">
              <ChartEmptyIllustration message={t('dashboard.chartEmptyState')} />
            </div>
          ) : (
            <div className="mt-5 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics.topBadIngredients}
                  layout="vertical"
                  margin={{ top: 4, right: 24, left: 8, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    horizontal={false}
                    stroke="currentColor"
                    opacity={0.1}
                  />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={200}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(val: string) =>
                      val.length > 26 ? `${val.slice(0, 24)}…` : val
                    }
                    tick={{ fontSize: 11, fill: 'var(--foreground)' }}
                  />
                  <Tooltip content={<DashboardChartTooltip suffix=" packs" />} />
                  <Bar
                    dataKey="count"
                    name="Occurrences"
                    radius={[0, 8, 8, 0]}
                    barSize={18}
                    isAnimationActive={false}
                  >
                    {analytics.topBadIngredients.map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={entry.safetyLevel === 'harmful' ? '#EF4444' : '#F59E0B'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </section>

      {/* Recently Scanned & Lowest Scoring Highlights */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-primary" strokeWidth={2} aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-foreground">
                  {t('dashboard.recentlyScannedTitle')}
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {t('dashboard.recentlyScannedDesc')}
              </p>
            </div>
            <Link
              to="/history"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <span>{t('nav.history')}</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>

          {highlights.recentlyScanned.length === 0 ? (
            <p className="mt-6 rounded-xl bg-muted/45 px-4 py-5 text-center text-xs text-muted-foreground">
              {t('dashboard.highlightsEmpty')}
            </p>
          ) : (
            <ul className="mt-4 space-y-2">
              {highlights.recentlyScanned.map((item) => {
                const cat = getScoreCategory(item.healthScore);
                const badgeTone =
                  cat === 'good' ? 'safe' : cat === 'moderate' ? 'caution' : 'harmful';
                return (
                  <li key={`recent-${item.id}`}>
                    <Link
                      to="/result/{-$id}" params={{ id: item.id }}
                      className="group flex items-center justify-between gap-3 rounded-2xl border border-transparent bg-muted/40 p-2.5 transition-all hover:border-primary/25 hover:bg-card hover:shadow-xs"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <ProductImage
                          src={item.imageUrl}
                          alt={item.name}
                          category={item.category}
                          brand={item.brand}
                          quantity={item.quantity || item.servingSize}
                          imageSource={item.imageSource}
                          className="h-12 w-12 shrink-0 rounded-xl border border-border"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-display text-sm font-bold text-foreground group-hover:text-primary">
                            {item.name}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {item.brand}
                            {item.quantity ? ` · ${item.quantity}` : ''}
                            {' · '}
                            {new Date(item.scannedAt).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                      <Badge tone={badgeTone} className="shrink-0 tabular-nums">
                        {item.healthScore}/100
                      </Badge>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card className="p-6">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-harmful" strokeWidth={2} aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-foreground">
                  {t('dashboard.worstScannedTitle')}
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {t('dashboard.worstScannedDesc')}
              </p>
            </div>
            <Link
              to="/compare"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <span>{t('nav.compare')}</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>

          {highlights.worstProductsScanned.length === 0 ? (
            <p className="mt-6 rounded-xl bg-muted/45 px-4 py-5 text-center text-xs text-muted-foreground">
              {t('dashboard.highlightsEmpty')}
            </p>
          ) : (
            <ul className="mt-4 space-y-2">
              {highlights.worstProductsScanned.map((item) => {
                const cat = getScoreCategory(item.healthScore);
                const badgeTone =
                  cat === 'good' ? 'safe' : cat === 'moderate' ? 'caution' : 'harmful';
                const harmfulCount = item.ingredients.filter(
                  (i) => i.safetyLevel === 'harmful'
                ).length;
                return (
                  <li key={`worst-${item.id}`}>
                    <Link
                      to="/result/{-$id}" params={{ id: item.id }}
                      className="group flex items-center justify-between gap-3 rounded-2xl border border-transparent bg-muted/40 p-2.5 transition-all hover:border-harmful/25 hover:bg-card hover:shadow-xs"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <ProductImage
                          src={item.imageUrl}
                          alt={item.name}
                          category={item.category}
                          brand={item.brand}
                          quantity={item.quantity || item.servingSize}
                          imageSource={item.imageSource}
                          className="h-12 w-12 shrink-0 rounded-xl border border-border"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-display text-sm font-bold text-foreground group-hover:text-harmful">
                            {item.name}
                          </p>
                          <p className="truncate text-xs text-muted-foreground">
                            {item.brand}
                            {' · '}
                            <span className="font-mono tabular-nums">
                              {harmfulCount} {t('result.safetyCounts.harmful')}
                            </span>
                          </p>
                        </div>
                      </div>
                      <Badge tone={badgeTone} className="shrink-0 tabular-nums">
                        {item.healthScore}/100
                      </Badge>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </section>

      {/* 202-item FSSAI Additive Explorer */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-extrabold tracking-tight text-foreground">
              {t('dashboard.fssaiTitle')}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Cross-referenced with FSSAI INS codes, WHO, and EFSA notes
            </p>
          </div>
          <Badge tone="neutral" className="font-mono tabular-nums">
            {t('dashboard.showingCount', {
              count: filteredAdditives.length,
              total: FSSAI_ITEMS.length,
            })}
          </Badge>
        </div>

        <Card className="p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-center">
            <div className="relative lg:col-span-5">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                strokeWidth={1.85}
                aria-hidden="true"
              />
              <Input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('dashboard.fssaiSearchPlaceholder')}
                aria-label={t('dashboard.fssaiSearchPlaceholder')}
                className="pl-10"
              />
            </div>

            <div className="lg:col-span-3">
              <Select
                aria-label={t('dashboard.tableCategory')}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              >
                <option value="all">{t('dashboard.allCategories')}</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </Select>
            </div>

            <div
              role="group"
              aria-label={t('dashboard.tableSafety')}
              className="flex flex-wrap items-center gap-1 rounded-[12px] border border-border bg-muted/60 p-1 lg:col-span-4"
            >
              {(
                [
                  { key: 'all', label: 'All', count: safetyCounts.all },
                  { key: 'safe', label: t('result.safetyCounts.safe'), count: safetyCounts.safe },
                  { key: 'caution', label: t('result.safetyCounts.caution'), count: safetyCounts.caution },
                  { key: 'harmful', label: t('result.safetyCounts.harmful'), count: safetyCounts.harmful },
                ] as const
              ).map((opt) => {
                const active = safetyFilter === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSafetyFilter(opt.key)}
                    className={`flex-1 cursor-pointer whitespace-nowrap rounded-[9px] px-2.5 py-1.5 text-[11px] font-semibold tabular-nums transition-all ${
                      active
                        ? 'bg-card text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </Card>

        <Card className="max-h-[580px] overflow-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="sticky top-0 z-10 border-b border-border bg-muted/90 text-xs font-bold text-foreground backdrop-blur-md">
              <tr>
                <th className="px-4 py-3.5">{t('dashboard.tableIns')}</th>
                <th className="px-4 py-3.5">{t('dashboard.tableName')}</th>
                <th className="px-4 py-3.5">{t('dashboard.tableCategory')}</th>
                <th className="px-4 py-3.5">{t('dashboard.tableSafety')}</th>
                <th className="px-4 py-3.5">{t('dashboard.tableNote')}</th>
                <th className="px-4 py-3.5">{t('dashboard.tableSource', 'Source & Reviewed')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredAdditives.map((item, idx) => (
                <tr
                  key={`${item.insNumber}-${item.name}`}
                  className={`transition-colors hover:bg-primary/5 ${
                    idx % 2 === 1 ? 'bg-muted/25' : 'bg-transparent'
                  }`}
                >
                  <td className="whitespace-nowrap px-4 py-3.5 align-top font-mono text-xs font-bold text-primary tabular-nums">
                    {item.insCode || item.insNumber}
                  </td>
                  <td className="px-4 py-3.5 align-top">
                    <p className="font-semibold text-foreground">{item.name}</p>
                    {item.alternativeNames && item.alternativeNames.length > 0 && (
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        Also: {item.alternativeNames.slice(0, 4).join(', ')}
                      </p>
                    )}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3.5 align-top text-xs text-muted-foreground">
                    {item.category}
                  </td>
                  <td className="px-4 py-3.5 align-top">
                    <IngredientBadge level={item.safetyLevel} />
                  </td>
                  <td className="px-4 py-3.5 align-top text-xs leading-relaxed text-muted-foreground">
                    <p className="text-foreground/90">{item.note}</p>
                    {item.purpose && (
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        <span className="font-semibold text-foreground">Purpose:</span>{' '}
                        {item.purpose}
                      </p>
                    )}
                    {item.warnings && (
                      <p className="mt-0.5 text-[11px] font-medium text-caution-foreground">
                        <span className="font-semibold">Warnings:</span> {item.warnings}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3.5 align-top text-[11px]">
                    <p className="font-semibold text-primary">{item.source || 'FSSAI'}</p>
                    {item.lastReviewed && (
                      <p className="mt-0.5 font-mono text-muted-foreground tabular-nums">
                        {item.lastReviewed}
                      </p>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </section>
    </div>
  );
}

export const Route = createFileRoute('/dashboard')({
  head: () => ({
    meta: [
      { title: 'Nutrition and FSSAI dashboard | LabelSense' },
      { name: 'description', content: 'Trends across your scans: health scores, additive exposure and nutrition insights.' },
      { property: 'og:title', content: 'Nutrition and FSSAI dashboard | LabelSense' },
      { property: 'og:description', content: 'Trends across your scans: health scores, additive exposure and nutrition insights.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: DashboardPageRoute,
});

function DashboardPageRoute() {
  const s = useAppState();
  return (
    <DashboardPage history={s.history} profile={s.profile} />
  );
}
