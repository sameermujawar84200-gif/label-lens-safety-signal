import { ArrowRight, Globe, Leaf, Moon, Search, Settings, Sun } from 'lucide-react';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from '@tanstack/react-router';
import { setAppLanguage } from '../i18n';
import { SupportedLanguage, ThemeMode } from '../types/ingredient';
import { PWAInstallButton } from './PWAInstallButton';
import { VoiceCommandNavButton } from './VoiceCommandNavButton';

interface NavbarProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenCommandPalette?: () => void;
}

export function Navbar({ theme, onToggleTheme, onOpenCommandPalette }: NavbarProps) {
  const { t, i18n } = useTranslation();
  const location = useLocation();
  const currentLang = (i18n.language?.slice(0, 2) || 'en') as SupportedLanguage;

  const navLinks = [
    { to: '/scan', label: t('nav.scan') },
    { to: '/ask', label: t('nav.ask') },
    { to: '/compare', label: t('nav.compare') },
    { to: '/history', label: t('nav.history') },
    { to: '/dashboard', label: t('nav.dashboard') },
  ] as const;

  return (
    <header className="app-bar sticky top-0 z-40 border-b border-border pt-[env(safe-area-inset-top,0px)]">
      <div className="mx-auto flex h-14 max-w-[1200px] items-center justify-between gap-2 px-4 sm:h-16 sm:gap-4 sm:px-6">
        <Link
          to="/"
          className="flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-full pl-1 font-display text-base font-extrabold tracking-tight text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-lg"
        >
          <span className="bg-gradient-brand flex h-8 w-8 items-center justify-center rounded-[10px] text-primary-foreground sm:h-9 sm:w-9">
            <Leaf className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
          </span>
          <span>{t('brand')}</span>
        </Link>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 text-sm font-medium md:flex"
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
                    ? 'font-semibold text-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="navbar-pill-active"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 -z-10 rounded-full bg-primary/10"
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

          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label={t('elevation.commandOpenBtn')}
              title={t('elevation.commandOpenBtn')}
              data-testid="command-palette-trigger"
              className="flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-border bg-card/85 px-2.5 text-xs font-medium text-muted-foreground transition-all hover:bg-muted hover:text-foreground active:scale-95 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <Search className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
              <kbd className="hidden font-mono text-[10px] font-semibold lg:inline">⌘K</kbd>
            </button>
          )}

          <div className="hidden sm:block">
            <VoiceCommandNavButton />
          </div>

          <div className="relative flex items-center">
            <Globe
              className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted-foreground"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <select
              aria-label={t('nav.languageLabel')}
              value={currentLang}
              onChange={(e) => setAppLanguage(e.target.value as SupportedLanguage)}
              className="h-9 cursor-pointer appearance-none rounded-full border border-border bg-card/85 pl-8 pr-6 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
            >
              <option value="en">EN</option>
              <option value="hi">हिं</option>
              <option value="mr">मरा</option>
            </select>
          </div>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? t('nav.themeLight') : t('nav.themeDark')}
            className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-card/85 text-foreground transition-all hover:bg-muted active:scale-95 focus-visible:outline-2 focus-visible:outline-ring"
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
            className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full border border-border bg-card/85 text-muted-foreground transition-all hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring sm:flex"
          >
            <Settings className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
          </Link>

          <Link
            to="/scan"
            className="bg-gradient-brand hidden h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-5 text-sm font-semibold text-primary-foreground shadow-[var(--shadow-glow-primary)] transition-all active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:inline-flex"
          >
            <span>{t('nav.scanCta', 'Get started')}</span>
            <ArrowRight className="hidden h-3.5 w-3.5 sm:inline" strokeWidth={2.2} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </header>
  );
}
