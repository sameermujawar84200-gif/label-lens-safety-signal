import {
  ArrowRight,
  BarChart3,
  GitCompare,
  HelpCircle,
  Info,
  Leaf,
  Mail,
  Menu,
  MessageSquareText,
  Moon,
  Search,
  Settings,
  Shield,
  Sun,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from '@tanstack/react-router';
import { setAppLanguage } from '../i18n';
import { SupportedLanguage, ThemeMode } from '../types/ingredient';
import { PWAInstallButton } from './PWAInstallButton';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from './ui';
import { VoiceCommandNavButton } from './VoiceCommandNavButton';

interface NavbarProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenCommandPalette?: () => void;
}

const LANGUAGES: Array<{ code: SupportedLanguage; short: string; name: string }> = [
  { code: 'en', short: 'EN', name: 'English' },
  { code: 'hi', short: 'HI', name: 'हिन्दी' },
  { code: 'mr', short: 'MR', name: 'मराठी' },
];

const iconButtonClass =
  'flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-card/80 text-foreground transition-all hover:border-primary/40 hover:bg-mint hover:text-primary active:scale-95 focus-visible:outline-2 focus-visible:outline-ring';

function LanguagePill() {
  const { t, i18n } = useTranslation();
  const currentLang = (i18n.language?.slice(0, 2) || 'en') as SupportedLanguage;

  return (
    <div
      role="radiogroup"
      aria-label={t('nav.languageLabel')}
      data-testid="language-pill"
      className="flex h-9 shrink-0 items-center rounded-full border border-border bg-card/80 p-0.5"
    >
      {LANGUAGES.map((lang) => {
        const active = currentLang === lang.code;
        return (
          <button
            key={lang.code}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={lang.name}
            title={lang.name}
            onClick={() => setAppLanguage(lang.code)}
            className={`relative flex h-full min-w-8 cursor-pointer items-center justify-center rounded-full px-2 text-[11px] font-bold tracking-wide transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
              active ? 'text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {active && (
              <motion.span
                layoutId="language-pill-active"
                transition={{ type: 'spring', stiffness: 480, damping: 36 }}
                className="absolute inset-0 rounded-full bg-primary"
                aria-hidden="true"
              />
            )}
            <span className="relative">{lang.short}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Navbar({ theme, onToggleTheme, onOpenCommandPalette }: NavbarProps) {
  const { t } = useTranslation();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  const navLinks = [
    { to: '/scan', label: t('nav.scan') },
    { to: '/ask', label: t('nav.ask') },
    { to: '/compare', label: t('nav.compare') },
    { to: '/history', label: t('nav.history') },
    { to: '/dashboard', label: t('nav.dashboard') },
  ] as const;

  const menuItems = [
    { to: '/ask', label: t('nav.ask'), icon: MessageSquareText },
    { to: '/compare', label: t('nav.compare'), icon: GitCompare },
    { to: '/dashboard', label: t('nav.dashboard'), icon: BarChart3 },
    { to: '/settings', label: t('nav.settings'), icon: Settings },
    { to: '/about', label: t('footer.about'), icon: Info },
    { to: '/faq', label: t('footer.faq'), icon: HelpCircle },
    { to: '/contact', label: t('footer.contact'), icon: Mail },
    { to: '/privacy', label: t('footer.privacy'), icon: Shield },
  ] as const;

  return (
    <header className="app-bar sticky top-0 z-40 border-b border-border pt-[env(safe-area-inset-top,0px)]">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-2 px-4 sm:h-16 sm:gap-4 sm:px-6">
        <Link
          to="/"
          className="flex min-w-0 items-center gap-2.5 whitespace-nowrap rounded-full font-display text-base font-extrabold tracking-tight text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-lg"
        >
          <span className="bg-gradient-brand flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-primary-foreground shadow-[var(--shadow-glow-primary)] sm:h-9 sm:w-9">
            <Leaf className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
          </span>
          <span className="truncate max-[359px]:hidden">{t('brand')}</span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 text-sm font-medium lg:flex"
        >
          {navLinks.map((item) => {
            const active =
              location.pathname === item.to ||
              (item.to === '/scan' && location.pathname.startsWith('/result'));
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`relative flex h-9 shrink-0 items-center whitespace-nowrap rounded-full px-3.5 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-ring ${
                  active
                    ? 'font-semibold text-mint-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="navbar-pill-active"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 -z-10 rounded-full bg-mint-strong"
                  />
                )}
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <div className="hidden xl:block">
            <PWAInstallButton />
          </div>

          <LanguagePill />

          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label={t('elevation.commandOpenBtn')}
              title={t('elevation.commandOpenBtn')}
              data-testid="command-palette-trigger"
              className={`${iconButtonClass} hidden sm:flex`}
            >
              <Search className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
            </button>
          )}

          <div className="hidden sm:block">
            <VoiceCommandNavButton />
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? t('nav.themeLight') : t('nav.themeDark')}
            className={iconButtonClass}
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>

          <Link
            to="/settings"
            aria-label={t('nav.settings')}
            className={`${iconButtonClass} hidden lg:flex`}
          >
            <Settings className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </Link>

          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label={t('nav.menu')}
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            className={`${iconButtonClass} lg:hidden`}
          >
            <Menu className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
          </button>

          <Link
            to="/scan"
            className="bg-gradient-brand hidden h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-5 text-sm font-semibold text-primary-foreground shadow-[var(--shadow-glow-primary)] transition-all hover:-translate-y-0.5 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:inline-flex"
          >
            <span>{t('nav.scanCta', 'Get started')}</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
          </Link>
        </div>
      </div>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent
          side="bottom"
          className="pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] lg:hidden"
        >
          <SheetHeader>
            <SheetTitle>{t('nav.menu')}</SheetTitle>
            <SheetDescription className="sr-only">{t('nav.moreDescription')}</SheetDescription>
          </SheetHeader>
          <div className="grid grid-cols-4 gap-2">
            {menuItems.map(({ to, label, icon: Icon }) => {
              const active = location.pathname.startsWith(to);
              return (
                <Link
                  key={to}
                  to={to}
                  onClick={() => setMenuOpen(false)}
                  className={`flex min-h-[84px] flex-col items-center justify-center gap-2 rounded-[18px] border px-1 py-3 text-center text-[11px] font-semibold leading-tight transition-all active:scale-95 ${
                    active
                      ? 'border-primary/30 bg-mint text-mint-foreground'
                      : 'border-border bg-card text-foreground hover:bg-mint'
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0 text-primary" strokeWidth={1.9} aria-hidden="true" />
                  <span className="line-clamp-2">{label}</span>
                </Link>
              );
            })}
          </div>
          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={() => {
                setMenuOpen(false);
                onOpenCommandPalette();
              }}
              className="flex h-11 cursor-pointer items-center gap-2.5 rounded-[14px] border border-border bg-muted px-4 text-sm font-medium text-muted-foreground"
            >
              <Search className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
              <span>{t('elevation.commandOpenBtn')}</span>
            </button>
          )}
        </SheetContent>
      </Sheet>
    </header>
  );
}
