import { createFileRoute } from '@tanstack/react-router';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Camera,
  CheckCircle2,
  Cpu,
  Database,
  FileDown,
  GitCompare,
  Globe,
  Languages,
  Lock,
  ScanLine,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from '@tanstack/react-router';
import { HeroPhoneMockup } from '../components/HeroPhoneMockup';
import { ProductImage } from '../components/ProductImage';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Badge,
  Card,
  CountUpNumber,
  FadeUp,
  Progress,
  StaggerContainer,
  StaggerItem,
} from '../components/ui';
import { DEFAULT_DEMO_PRODUCT_ID, MOCK_PRODUCTS } from '../data/mockProducts';
import { calculateExplainableScore } from '../utils/score';

function LandingPage() {
  const { t } = useTranslation();
  const faqItems = t('faq.items', { returnObjects: true }) as Array<{ q: string; a: string }>;
  const [selectedDemoId, setSelectedDemoId] = useState<string>(
    MOCK_PRODUCTS[0]?.id || DEFAULT_DEMO_PRODUCT_ID
  );

  const activeDemo =
    MOCK_PRODUCTS.find((p) => p.id === selectedDemoId) ?? MOCK_PRODUCTS[0];
  const activeScore = calculateExplainableScore(
    activeDemo.ingredients,
    activeDemo.nutrition,
    activeDemo.claims ?? [],
    'balanced'
  );
  const demoSafeCount = activeDemo.ingredients.filter((i) => i.safetyLevel === 'safe').length;
  const demoCautionCount = activeDemo.ingredients.filter((i) => i.safetyLevel === 'caution').length;
  const demoHarmfulCount = activeDemo.ingredients.filter((i) => i.safetyLevel === 'harmful').length;

  const featureCards = [
    {
      icon: ScanLine,
      tint: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
      title: t('landing.features.scanTitle'),
      desc: t('landing.features.scanDesc'),
      span: 'md:col-span-2',
      visual: (
        <div className="mt-6 grid grid-cols-3 gap-2.5">
          {['Camera OCR', 'Barcode 890*', 'Upload Label'].map((step, i) => (
            <div
              key={step}
              className="rounded-[14px] border border-border bg-muted/50 px-3 py-2.5 text-xs font-medium text-foreground"
            >
              <span className="font-mono text-[10px] text-primary">0{i + 1}</span>
              <p className="mt-0.5 truncate">{step}</p>
            </div>
          ))}
        </div>
      ),
    },
    {
      icon: Database,
      tint: 'bg-teal-500/12 text-teal-600 dark:text-teal-400',
      title: t('landing.features.fssaiTitle'),
      desc: t('landing.features.fssaiDesc'),
      span: '',
      visual: (
        <div className="mt-6 flex flex-wrap gap-1.5">
          <Badge tone="safe">INS 322</Badge>
          <Badge tone="caution">INS 211</Badge>
          <Badge tone="harmful">INS 110</Badge>
          <Badge tone="neutral">INS 330</Badge>
        </div>
      ),
    },
    {
      icon: AlertOctagon,
      tint: 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
      title: t('landing.features.allergyTitle'),
      desc: t('landing.features.allergyDesc'),
      span: '',
      visual: (
        <div className="mt-6 rounded-[14px] border border-harmful/25 bg-harmful-soft px-3.5 py-2.5 text-xs font-medium text-harmful-foreground">
          Casein, whey, and milk solids flagged separately from score.
        </div>
      ),
    },
    {
      icon: GitCompare,
      tint: 'bg-cyan-500/12 text-cyan-700 dark:text-cyan-400',
      title: t('landing.features.compareTitle'),
      desc: t('landing.features.compareDesc'),
      span: 'md:col-span-2',
      visual: (
        <div className="mt-6 space-y-2.5">
          <div className="space-y-1">
            <div className="flex justify-between text-xs font-medium text-muted-foreground">
              <span>Oat Digestive (per 100 g sugar)</span>
              <span className="font-mono text-safe tabular-nums">12 g</span>
            </div>
            <Progress value={24} indicatorClassName="bg-safe" className="h-2" />
          </div>
          <div className="space-y-1">
            <div className="flex justify-between text-xs font-medium text-muted-foreground">
              <span>Cream Biscuits (per 100 g sugar)</span>
              <span className="font-mono text-harmful tabular-nums">34 g</span>
            </div>
            <Progress value={68} indicatorClassName="bg-harmful" className="h-2" />
          </div>
        </div>
      ),
    },
    {
      icon: Languages,
      tint: 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-400',
      title: 'English, Hindi & Marathi',
      desc: 'Switch the entire report, ingredient explanations, and voice read-aloud between three Indian languages anytime.',
      span: '',
      visual: (
        <div className="mt-6 flex items-center gap-2 text-xs font-semibold text-foreground">
          <span className="rounded-full border border-border bg-muted px-3 py-1">EN</span>
          <span className="rounded-full border border-border bg-muted px-3 py-1">हिन्दी</span>
          <span className="rounded-full border border-border bg-muted px-3 py-1">मराठी</span>
        </div>
      ),
    },
    {
      icon: FileDown,
      tint: 'bg-teal-500/12 text-teal-700 dark:text-teal-400',
      title: 'Source-Backed PDF Reports',
      desc: 'Export complete ingredient lists, allergens, normalized per-100 g tables, source references, and honest disclaimers.',
      span: 'md:col-span-2',
      visual: (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-border bg-muted/50 px-4 py-3 text-xs">
          <span className="font-medium text-foreground">
            LabelSense_Report_FSSAI_Verified.pdf
          </span>
          <Badge tone="emerald">FSSAI · WHO · EFSA</Badge>
        </div>
      ),
    },
  ];

  const howSteps = [
    { key: 'step1', icon: Camera, num: '01' },
    { key: 'step2', icon: Cpu, num: '02' },
    { key: 'step3', icon: ShieldCheck, num: '03' },
  ] as const;

  const trustItems = [
    { icon: ShieldCheck, label: 'Based on FSSAI data' },
    { icon: WifiOff, label: 'Works offline' },
    { icon: Globe, label: '3 languages' },
    { icon: CheckCircle2, label: 'Free' },
  ];

  return (
    <div className="overflow-x-clip">
      {/* 1. Hero with dotted grid, blurred radial glow blobs, gradient keyword & tilted browser mockup */}
      <section className="relative dotted-grid-bg border-b border-border pb-14 pt-12 sm:pb-20 sm:pt-16 lg:pb-24 lg:pt-20">
        <div
          aria-hidden="true"
          className="radial-glow-emerald pointer-events-none absolute -left-24 top-0 h-[420px] w-[420px] rounded-full blur-3xl"
        />
        <div
          aria-hidden="true"
          className="radial-glow-teal pointer-events-none absolute -right-20 top-10 h-[380px] w-[380px] rounded-full blur-3xl"
        />

        <div className="relative mx-auto max-w-[1200px] px-4 sm:px-6">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12 lg:gap-12">
            <div className="lg:col-span-6">
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
              >
                <Badge tone="emerald" className="px-3.5 py-1 text-xs">
                  {t('landing.heroKicker')}
                </Badge>
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
                className="mt-5 font-display text-[38px] font-extrabold leading-[1.06] tracking-[-0.035em] text-foreground sm:text-[52px] lg:text-[64px]"
              >
                Know what&apos;s{' '}
                <span className="gradient-text-brand">really inside</span>{' '}
                your packaged food.
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
                className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg"
              >
                {t('landing.heroSubtitle')}
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="mt-8 flex flex-wrap items-center gap-3.5"
              >
                <Link
                  to="/scan"
                  className="bg-gradient-brand inline-flex h-12 shrink-0 items-center gap-2 whitespace-nowrap rounded-[12px] px-6 text-sm font-semibold text-white shadow-[0_10px_28px_-8px_hsl(160_84%_39%/0.6)] transition-all hover:shadow-[0_14px_32px_-8px_hsl(160_84%_39%/0.72)] active:scale-[0.97]"
                >
                  <span>Scan a product</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                </Link>
                <a
                  href="#interactive-demo"
                  className="inline-flex h-12 shrink-0 items-center gap-2 whitespace-nowrap rounded-[12px] border border-border bg-card px-6 text-sm font-semibold text-foreground card-soft-shadow transition-all hover:border-primary/40 hover:bg-muted/60 active:scale-[0.97]"
                >
                  <span>Try demo</span>
                </a>
              </motion.div>
            </div>

            <div className="lg:col-span-6">
              <HeroPhoneMockup />
            </div>
          </div>

          {/* 2. Trust Strip */}
          <div className="mt-14 grid grid-cols-2 gap-3 rounded-[24px] border border-border bg-card/85 p-4 card-soft-shadow backdrop-blur-sm sm:grid-cols-4 sm:gap-4 sm:p-5 lg:mt-16">
            {trustItems.map(({ icon: Icon, label }) => (
              <div
                key={label}
                className="flex items-center justify-center gap-2.5 rounded-[14px] px-3 py-2 text-xs font-semibold text-foreground sm:text-sm"
              >
                <Icon className="h-4 w-4 shrink-0 text-primary" strokeWidth={2} aria-hidden="true" />
                <span className="whitespace-nowrap">{label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Bento Grid of 6 Feature Cards */}
      <section className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 lg:py-24">
        <FadeUp className="max-w-2xl">
          <p className="text-xs font-semibold text-primary">Capabilities</p>
          <h2 className="mt-2 font-display text-[30px] font-extrabold leading-tight tracking-[-0.03em] text-foreground sm:text-[40px]">
            {t('landing.featuresTitle')}
          </h2>
          <p className="mt-3 text-base leading-relaxed text-muted-foreground">
            {t('landing.featuresSubtitle')}
          </p>
        </FadeUp>

        <StaggerContainer className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
          {featureCards.map((item) => {
            const Icon = item.icon;
            return (
              <StaggerItem key={item.title} className={item.span}>
                <Card interactive className="flex h-full flex-col justify-between p-7">
                  <div>
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-[14px] ${item.tint}`}
                    >
                      <Icon className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
                    </div>
                    <h3 className="mt-5 font-display text-xl font-bold tracking-tight text-foreground">
                      {item.title}
                    </h3>
                    <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
                      {item.desc}
                    </p>
                  </div>
                  {item.visual}
                </Card>
              </StaggerItem>
            );
          })}
        </StaggerContainer>
      </section>

      {/* 4. How It Works: 3 numbered steps with connecting line */}
      <section className="border-y border-border bg-muted/40 py-14 dark:bg-muted/20 lg:py-24">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <FadeUp className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold text-primary">Simple workflow</p>
            <h2 className="mt-2 font-display text-[30px] font-extrabold tracking-[-0.03em] text-foreground sm:text-[40px]">
              {t('landing.howTitle')}
            </h2>
          </FadeUp>

          <div className="relative mt-12 grid grid-cols-1 gap-6 md:grid-cols-3">
            {/* Connecting dashed line on desktop */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute left-[16%] right-[16%] top-12 hidden border-t-2 border-dashed border-primary/25 md:block"
            />
            {howSteps.map(({ key, icon: Icon, num }, idx) => (
              <FadeUp key={key} delay={idx * 0.08} className="relative">
                <Card className="relative flex h-full flex-col items-center p-8 text-center">
                  <div className="relative z-10 flex h-14 w-14 items-center justify-center rounded-[18px] bg-gradient-brand text-white shadow-[0_10px_24px_-6px_hsl(160_84%_39%/0.5)]">
                    <Icon className="h-6 w-6" strokeWidth={1.9} aria-hidden="true" />
                  </div>
                  <span className="mt-4 font-mono text-xs font-bold text-primary tabular-nums">
                    Step {num}
                  </span>
                  <h3 className="mt-2 font-display text-lg font-bold text-foreground">
                    {t(`landing.steps.${key}Title`)}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                    {t(`landing.steps.${key}Desc`)}
                  </p>
                </Card>
              </FadeUp>
            ))}
          </div>
        </div>
      </section>

      {/* 5. Interactive Demo */}
      <section
        id="interactive-demo"
        className="mx-auto max-w-[1200px] scroll-mt-24 px-4 py-14 sm:px-6 lg:py-24"
      >
        <FadeUp className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-primary">Interactive preview</p>
            <h2 className="mt-2 font-display text-[30px] font-extrabold tracking-[-0.03em] text-foreground sm:text-[40px]">
              Click a sample pack to inspect it instantly
            </h2>
          </div>
          <Link
            to="/result/{-$id}" params={{ id: activeDemo.id }}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap text-sm font-semibold text-primary hover:underline"
          >
            <span>Open full report</span>
            <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </Link>
        </FadeUp>

        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            {MOCK_PRODUCTS.slice(0, 4).map((product) => {
              const selected = product.id === activeDemo.id;
              const pScore = calculateExplainableScore(
                product.ingredients,
                product.nutrition,
                product.claims ?? [],
                'balanced'
              ).score;
              return (
                <button
                  key={product.id}
                  type="button"
                  onClick={() => setSelectedDemoId(product.id)}
                  className={`flex w-full cursor-pointer items-center gap-3.5 rounded-[20px] border p-3.5 text-left transition-all ${
                    selected
                      ? 'border-primary/45 bg-card ring-2 ring-primary/15 card-soft-shadow'
                      : 'border-border bg-card/60 hover:border-primary/25 hover:bg-card'
                  }`}
                >
                  <div className="h-14 w-14 shrink-0 overflow-hidden rounded-[14px] border border-border">
                    <ProductImage
                      src={product.imageUrl}
                      alt={product.name}
                      category={product.category}
                      brand={product.brand}
                      imageSource={product.imageSource}
                      className="h-full w-full"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-muted-foreground">
                      {product.brand}
                    </p>
                    <p className="truncate font-display text-sm font-bold text-foreground">
                      {product.name}
                    </p>
                  </div>
                  <Badge
                    tone={pScore >= 70 ? 'safe' : pScore >= 50 ? 'caution' : 'harmful'}
                    className="tabular-nums"
                  >
                    {pScore}/100
                  </Badge>
                </button>
              );
            })}
          </div>

          <Card className="p-6 sm:p-8 lg:col-span-7">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
              <div>
                <p className="text-xs font-medium text-muted-foreground">{activeDemo.brand}</p>
                <h3 className="mt-1 font-display text-2xl font-bold text-foreground">
                  {activeDemo.name}
                </h3>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <Badge tone="safe" className="tabular-nums">{demoSafeCount} Safe</Badge>
                  <Badge tone="caution" className="tabular-nums">{demoCautionCount} Caution</Badge>
                  {demoHarmfulCount > 0 && (
                    <Badge tone="harmful" className="tabular-nums">{demoHarmfulCount} Harmful</Badge>
                  )}
                </div>
              </div>
              <div className="flex flex-col items-end">
                <span className="font-display text-4xl font-extrabold text-foreground tabular-nums">
                  {activeScore.score}
                  <span className="text-lg font-semibold text-muted-foreground">/100</span>
                </span>
                <span className="text-xs text-muted-foreground">Estimate score</span>
              </div>
            </div>

            {activeDemo.allergensPresent.length > 0 && (
              <div className="mt-5 flex items-center gap-2.5 rounded-[14px] border border-harmful/25 bg-harmful-soft px-4 py-3 text-xs font-medium text-harmful-foreground">
                <ShieldAlert className="h-4 w-4 shrink-0 text-harmful" strokeWidth={2} aria-hidden="true" />
                <span>
                  Detected allergens: {activeDemo.allergensPresent.join(', ')}
                </span>
              </div>
            )}

            <p className="mt-5 text-sm leading-relaxed text-muted-foreground">
              {activeDemo.summary}
            </p>

            <div className="mt-5 flex flex-wrap gap-2">
              {activeDemo.ingredients.slice(0, 7).map((ing) => (
                <Badge
                  key={ing.id}
                  tone={
                    ing.safetyLevel === 'harmful'
                      ? 'harmful'
                      : ing.safetyLevel === 'caution'
                        ? 'caution'
                        : ing.safetyLevel === 'unverified'
                          ? 'unverified'
                          : 'safe'
                  }
                >
                  {ing.name}
                  {ing.insNumber ? ` (${ing.insNumber})` : ''}
                </Badge>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
              <span className="text-xs text-muted-foreground tabular-nums">
                Serving size: {activeDemo.servingSize} · FSSAI {activeDemo.fssaiLicense}
              </span>
              <Link
                to="/result/{-$id}" params={{ id: activeDemo.id }}
                className="bg-gradient-brand inline-flex h-10 items-center gap-1.5 rounded-[12px] px-4 text-xs font-semibold text-white transition-all active:scale-[0.97]"
              >
                <span>View full analysis</span>
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              </Link>
            </div>
          </Card>
        </div>
      </section>

      {/* 6. Problem, Solution & Impact with Animated Stat Cards */}
      <section className="border-y border-border bg-muted/40 py-14 dark:bg-muted/20 lg:py-24">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <FadeUp className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold text-primary">
              {t('elevation.psiKicker', 'Why we built this')}
            </p>
            <h2 className="mt-2 font-display text-[30px] font-extrabold tracking-[-0.03em] text-foreground sm:text-[40px]">
              {t('elevation.psiTitle', 'Problem, Solution & Impact')}
            </h2>
          </FadeUp>

          <StaggerContainer className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
            {[
              {
                key: 'problem',
                icon: AlertTriangle,
                tint: 'bg-rose-500/12 text-rose-600 dark:text-rose-400',
                title: t('elevation.psiProblemTitle', 'The Problem'),
                body: t('elevation.psiProblemBody'),
                stat: 15,
                suffix: '+',
                statLabel: t('elevation.psiProblemStatLabel'),
              },
              {
                key: 'solution',
                icon: Sparkles,
                tint: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400',
                title: t('elevation.psiSolutionTitle', 'Our Solution'),
                body: t('elevation.psiSolutionBody'),
                stat: 202,
                suffix: '',
                statLabel: t('elevation.psiSolutionStatLabel'),
              },
              {
                key: 'impact',
                icon: ShieldCheck,
                tint: 'bg-teal-500/12 text-teal-600 dark:text-teal-400',
                title: t('elevation.psiImpactTitle', 'Real Impact'),
                body: t('elevation.psiImpactBody'),
                stat: 3,
                suffix: '',
                statLabel: t('elevation.psiImpactStatLabel'),
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <StaggerItem key={item.key}>
                  <Card interactive className="flex h-full flex-col justify-between p-7">
                    <div>
                      <div className={`flex h-11 w-11 items-center justify-center rounded-[14px] ${item.tint}`}>
                        <Icon className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
                      </div>
                      <h3 className="mt-5 font-display text-xl font-bold text-foreground">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        {item.body}
                      </p>
                    </div>
                    <div className="mt-6 border-t border-border pt-4">
                      <p className="font-display text-3xl font-extrabold text-foreground tabular-nums">
                        <CountUpNumber target={item.stat} suffix={item.suffix} />
                      </p>
                      <p className="mt-1 text-xs font-medium text-muted-foreground">
                        {item.statLabel}
                      </p>
                    </div>
                  </Card>
                </StaggerItem>
              );
            })}
          </StaggerContainer>
        </div>
      </section>

      {/* 7. Before / After Comparison Visual */}
      <section className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6 lg:py-24">
        <FadeUp className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-semibold text-primary">
            {t('elevation.baKicker', 'Before vs after')}
          </p>
          <h2 className="mt-2 font-display text-[30px] font-extrabold tracking-[-0.03em] text-foreground sm:text-[40px]">
            {t('elevation.baTitle', 'From confusing fine print to clear answers')}
          </h2>
        </FadeUp>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Before Card */}
          <FadeUp>
            <Card className="h-full border-border bg-muted/45 p-7">
              <div className="flex items-center justify-between gap-2">
                <Badge tone="neutral">{t('elevation.baBeforeLabel', 'Before · Typical back label')}</Badge>
                <span className="font-mono text-[11px] text-muted-foreground">4pt font</span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {t('elevation.baBeforeSub', 'Dense chemical codes with no context')}
              </p>
              <div className="mt-5 rounded-[16px] border border-dashed border-border bg-card p-5 font-mono text-[11px] leading-relaxed text-muted-foreground">
                INGREDIENTS: Refined Wheat Flour (Maida), Palm Oil, Invert Sugar Syrup, Raising Agents (503(ii), 500(ii)), Emulsifiers (322(i), 471), Flavour Enhancer (627, 631, 635), Acidity Regulator (330), Antioxidant (319), Artificial Colour (110), Nature Identical &amp; Artificial Flavouring Substances. CONTAINS WHEAT, SOY. MAY CONTAIN MILK, NUTS.
              </div>
              <p className="mt-4 text-xs text-muted-foreground">
                Hard to spot hidden milk aliases, palmolein, or INS 319 while standing in a grocery aisle.
              </p>
            </Card>
          </FadeUp>

          {/* After Card */}
          <FadeUp delay={0.08}>
            <Card tone="emerald" className="h-full p-7">
              <div className="flex items-center justify-between gap-2">
                <Badge tone="emerald">{t('elevation.baAfterLabel', 'After · LabelSense report')}</Badge>
                <span className="font-mono text-[11px] font-semibold text-primary">~3 sec</span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">
                {t('elevation.baAfterSub', 'Score, source tags, allergens & swaps in 3 seconds')}
              </p>
              <div className="mt-5 space-y-3 rounded-[16px] border border-border bg-card p-5 card-soft-shadow">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-display text-base font-bold text-foreground">Masala Instant Noodles</p>
                    <p className="text-xs font-semibold text-harmful">{t('elevation.verdictAvoid', 'Better avoid')}</p>
                  </div>
                  <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-harmful bg-harmful-soft font-display text-lg font-extrabold text-harmful tabular-nums">
                    39
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone="harmful">INS 319 · TBHQ</Badge>
                  <Badge tone="harmful">INS 110 · Dye</Badge>
                  <Badge tone="caution">Palm Oil</Badge>
                  <Badge tone="safe">Whole Spices</Badge>
                </div>
                <div className="flex items-center gap-2 rounded-[12px] border border-harmful/30 bg-harmful-soft px-3 py-2 text-xs font-medium text-harmful-foreground">
                  <ShieldAlert className="h-4 w-4 shrink-0 text-harmful" strokeWidth={2} aria-hidden="true" />
                  <span>Allergens flagged separately: Wheat (Gluten), Soy</span>
                </div>
              </div>
            </Card>
          </FadeUp>
        </div>
      </section>

      {/* 8. Why It Matters for India */}
      <section className="border-y border-border bg-muted/40 py-14 dark:bg-muted/20 lg:py-24">
        <div className="mx-auto max-w-[1200px] px-4 sm:px-6">
          <FadeUp className="max-w-2xl">
            <p className="text-xs font-semibold text-primary">
              {t('elevation.indiaKicker', 'Built for India')}
            </p>
            <h2 className="mt-2 font-display text-[30px] font-extrabold tracking-[-0.03em] text-foreground sm:text-[40px]">
              {t('elevation.indiaTitle', 'Why it matters for Indian kitchens')}
            </h2>
            <p className="mt-3 text-base leading-relaxed text-muted-foreground">
              {t('elevation.indiaSubtitle')}
            </p>
          </FadeUp>

          <StaggerContainer className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
            {[
              {
                icon: Database,
                title: t('elevation.indiaCards.fssaiTitle'),
                body: t('elevation.indiaCards.fssaiBody'),
                tag: '890* · FSSAI',
              },
              {
                icon: Languages,
                title: t('elevation.indiaCards.langTitle'),
                body: t('elevation.indiaCards.langBody'),
                tag: 'EN · HI · MR',
              },
              {
                icon: AlertOctagon,
                title: t('elevation.indiaCards.dietTitle'),
                body: t('elevation.indiaCards.dietBody'),
                tag: 'Veg · Vegan · Jain',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <StaggerItem key={item.tag}>
                  <Card interactive className="flex h-full flex-col justify-between p-7">
                    <div>
                      <div className="flex h-11 w-11 items-center justify-center rounded-[14px] bg-primary/10 text-primary">
                        <Icon className="h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
                      </div>
                      <h3 className="mt-5 font-display text-lg font-bold text-foreground">
                        {item.title}
                      </h3>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                        {item.body}
                      </p>
                    </div>
                    <div className="mt-5 pt-2">
                      <Badge tone="emerald">{item.tag}</Badge>
                    </div>
                  </Card>
                </StaggerItem>
              );
            })}
          </StaggerContainer>
        </div>
      </section>

      {/* 9. Built With Strip */}
      <section className="mx-auto max-w-[1200px] px-4 py-12 sm:px-6 lg:py-16">
        <p className="text-center text-xs font-semibold text-muted-foreground">
          {t('elevation.builtWithTitle', 'Built with trusted technology & open data')}
        </p>
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[
            { icon: Cpu, name: 'React & TypeScript', sub: 'Offline-first PWA' },
            { icon: Sparkles, name: 'Gemini Vision AI', sub: 'OCR & plain explanations' },
            { icon: ShieldCheck, name: 'FSSAI Reference', sub: '202 INS additives' },
            { icon: Globe, name: 'Open Food Facts', sub: '890* barcode lookup' },
          ].map(({ icon: Icon, name, sub }) => (
            <div
              key={name}
              className="flex items-center gap-3 rounded-[18px] border border-border bg-card px-4 py-3.5 card-soft-shadow"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-primary/10 text-primary">
                <Icon className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate font-display text-sm font-bold text-foreground">{name}</p>
                <p className="truncate text-[11px] text-muted-foreground">{sub}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 11. Animated Stat Counters */}
      <section className="mx-auto max-w-[1200px] px-4 pb-14 sm:px-6 lg:pb-24">
        <StaggerContainer className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[
            { target: 202, suffix: '', label: 'FSSAI INS additives indexed', detail: 'With WHO & EFSA citations' },
            { target: 3, suffix: '', label: 'Indian languages', detail: 'English, Hindi & Marathi' },
            { target: 100, suffix: '%', label: 'Offline-ready PWA', detail: 'Local history & fast lookups' },
            { target: 15, suffix: '+', label: 'Hidden sugar aliases', detail: 'Detected automatically' },
          ].map((stat) => (
            <StaggerItem key={stat.label}>
              <Card interactive className="flex h-full flex-col justify-between p-6 text-center sm:p-7">
                <p className="gradient-text-brand font-display text-4xl font-extrabold tracking-tight tabular-nums sm:text-5xl">
                  <CountUpNumber target={stat.target} suffix={stat.suffix} />
                </p>
                <div className="mt-3">
                  <p className="font-display text-sm font-bold text-foreground">{stat.label}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{stat.detail}</p>
                </div>
              </Card>
            </StaggerItem>
          ))}
        </StaggerContainer>
      </section>

      {/* 12. FAQ Accordion (Radix) */}
      <section className="mx-auto max-w-[900px] px-4 pb-14 sm:px-6 lg:pb-24">
        <FadeUp className="flex flex-wrap items-baseline justify-between gap-4">
          <h2 className="font-display text-[28px] font-extrabold tracking-[-0.03em] text-foreground sm:text-[36px]">
            {t('landing.faqPreviewTitle')}
          </h2>
          <Link to="/faq" className="text-sm font-semibold text-primary hover:underline">
            {t('landing.faqPreviewLink')}
          </Link>
        </FadeUp>

        <Card className="mt-6 overflow-hidden">
          <Accordion type="single" collapsible defaultValue="faq-0">
            {faqItems.slice(0, 4).map((item, idx) => (
              <AccordionItem key={item.q} value={`faq-${idx}`}>
                <AccordionTrigger>{item.q}</AccordionTrigger>
                <AccordionContent>{item.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </Card>
      </section>

      {/* 12. Gradient CTA Banner with radial glow */}
      <section className="mx-auto max-w-[1200px] px-4 pb-16 sm:px-6 lg:pb-24">
        <FadeUp>
          <div className="bg-gradient-brand relative overflow-hidden rounded-[28px] p-8 text-white shadow-[0_24px_56px_-18px_hsl(160_84%_35%/0.55)] sm:p-12 lg:p-14">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-white/15 blur-3xl"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -bottom-24 left-10 h-64 w-64 rounded-full bg-teal-200/20 blur-3xl"
            />
            <div className="relative flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
              <div className="max-w-2xl">
                <h2 className="font-display text-2xl font-extrabold tracking-tight sm:text-4xl">
                  {t('landing.demoBannerTitle')}
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-white/90 sm:text-base">
                  {t('landing.demoBannerDesc')}
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Link
                  to="/scan"
                  className="inline-flex h-12 shrink-0 items-center gap-2 whitespace-nowrap rounded-[12px] bg-white px-6 text-sm font-bold text-emerald-900 shadow-lg transition-transform hover:-translate-y-0.5 active:scale-[0.97]"
                >
                  <span>Scan a product</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </FadeUp>

        {/* Quiet Trust & Privacy Note */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-center text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-primary" strokeWidth={2} aria-hidden="true" />
            <span>{t('elevation.trustPrivacyNote')}</span>
          </span>
          <span aria-hidden="true" className="hidden sm:inline">
            ·
          </span>
          <span>{t('elevation.trustDisclaimerShort')}</span>
        </div>
      </section>
    </div>
  );
}

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: 'LabelSense — Scan food labels, decode ingredients' },
      { name: 'description', content: 'Scan packaged food labels to check FSSAI additives, hidden sugars, nutrition and allergens in English, Hindi and Marathi.' },
      { property: 'og:title', content: 'LabelSense — Scan food labels, decode ingredients' },
      { property: 'og:description', content: 'Scan packaged food labels to check FSSAI additives, hidden sugars, nutrition and allergens in English, Hindi and Marathi.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: LandingPageRoute,
});

function LandingPageRoute() {

  return (
    <LandingPage />
  );
}
