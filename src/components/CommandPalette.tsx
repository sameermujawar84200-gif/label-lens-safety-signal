import {
  BarChart3,
  BookOpen,
  Contrast,
  GitCompare,
  Globe,
  HelpCircle,
  History,
  Home,
  Info,
  Mail,
  MessageSquareText,
  Moon,
  ScanLine,
  Search,
  Settings,
  Shield,
  Sun,
  Type,
  User,
} from 'lucide-react';
import { KeyboardEvent, ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from '@tanstack/react-router';
import { MOCK_PRODUCTS } from '../data/mockProducts';
import { setAppLanguage } from '../i18n';
import { SupportedLanguage, ThemeMode } from '../types/ingredient';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/Dialog';

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  largeText: boolean;
  onToggleLargeText: () => void;
  highContrast: boolean;
  onToggleHighContrast: () => void;
}

interface CommandItem {
  id: string;
  group: 'pages' | 'products' | 'preferences';
  label: string;
  hint?: string;
  keywords: string;
  icon: ReactNode;
  action: () => void;
}

export function CommandPalette({
  open,
  onOpenChange,
  theme,
  onToggleTheme,
  largeText,
  onToggleLargeText,
  highContrast,
  onToggleHighContrast,
}: CommandPaletteProps) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const currentLang = (i18n.language?.slice(0, 2) || 'en') as SupportedLanguage;
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const closeAnd = (fn: () => void) => () => {
      onOpenChange(false);
      fn();
    };

    const pageItems: CommandItem[] = [
      { id: 'pg-home', group: 'pages', label: t('nav.home', 'Home'), keywords: 'home landing start main', icon: <Home className="h-4 w-4" aria-hidden="true" />, action: closeAnd(() => navigate({ to: '/' })) },
      { id: 'pg-scan', group: 'pages', label: t('nav.scan'), keywords: 'scan camera barcode upload photo ocr', icon: <ScanLine className="h-4 w-4" aria-hidden="true" />, action: closeAnd(() => navigate({ to: '/scan' })) },
      { id: 'pg-ask', group: 'pages', label: t('nav.ask'), keywords: 'ask ai chat assistant question', icon: <MessageSquareText className="h-4 w-4" aria-hidden="true" />, action: closeAnd(() => navigate({ to: '/ask' })) },
      { id: 'pg-compare', group: 'pages', label: t('nav.compare'), keywords: 'compare versus side by side', icon: <GitCompare className="h-4 w-4" aria-hidden="true" />, action: closeAnd(() => navigate({ to: '/compare' })) },
      { id: 'pg-history', group: 'pages', label: t('nav.history'), keywords: 'history saved past scans', icon: <History className="h-4 w-4" aria-hidden="true" />, action: closeAnd(() => navigate({ to: '/history' })) },
      { id: 'pg-dash', group: 'pages', label: t('nav.dashboard'), keywords: 'dashboard analytics fssai charts intake', icon: <BarChart3 className="h-4 w-4" aria-hidden="true" />, action: closeAnd(() => navigate({ to: '/dashboard' })) },
      { id: 'pg-profile', group: 'pages', label: t('nav.profile'), keywords: 'profile allergy diet family goal', icon: <User className="h-4 w-4" aria-hidden="true" />, action: closeAnd(() => navigate({ to: '/profile' })) },
      { id: 'pg-settings', group: 'pages', label: t('nav.settings'), keywords: 'settings preferences pwa demo reset', icon: <Settings className="h-4 w-4" aria-hidden="true" />, action: closeAnd(() => navigate({ to: '/settings' })) },
      { id: 'pg-about', group: 'pages', label: t('footer.about'), keywords: 'about mission scoring fssai', icon: <Info className="h-4 w-4" aria-hidden="true" />, action: closeAnd(() => navigate({ to: '/about' })) },
      { id: 'pg-faq', group: 'pages', label: t('footer.faq'), keywords: 'faq help questions', icon: <HelpCircle className="h-4 w-4" aria-hidden="true" />, action: closeAnd(() => navigate({ to: '/faq' })) },
      { id: 'pg-contact', group: 'pages', label: t('footer.contact'), keywords: 'contact feedback support', icon: <Mail className="h-4 w-4" aria-hidden="true" />, action: closeAnd(() => navigate({ to: '/contact' })) },
      { id: 'pg-privacy', group: 'pages', label: t('footer.privacy'), keywords: 'privacy disclaimer local storage data', icon: <Shield className="h-4 w-4" aria-hidden="true" />, action: closeAnd(() => navigate({ to: '/privacy' })) },
    ];

    const productItems: CommandItem[] = MOCK_PRODUCTS.slice(0, 5).map((p) => ({
      id: `prod-${p.id}`,
      group: 'products',
      label: p.name,
      hint: `${p.healthScore}/100`,
      keywords: `${p.brand} ${p.category} ${p.barcode || ''} sample demo`,
      icon: <BookOpen className="h-4 w-4" aria-hidden="true" />,
      action: closeAnd(() => navigate({ to: '/result/{-$id}', params: { id: p.id } })),
    }));

    const prefItems: CommandItem[] = [
      {
        id: 'pref-theme',
        group: 'preferences',
        label: theme === 'dark' ? t('nav.themeLight') : t('nav.themeDark'),
        hint: theme === 'dark' ? 'Dark' : 'Light',
        keywords: 'theme dark light appearance mode',
        icon: theme === 'dark' ? <Sun className="h-4 w-4" aria-hidden="true" /> : <Moon className="h-4 w-4" aria-hidden="true" />,
        action: closeAnd(onToggleTheme),
      },
      {
        id: 'pref-large-text',
        group: 'preferences',
        label: t('elevation.a11yLargeText'),
        hint: largeText ? t('elevation.a11yOn') : t('elevation.a11yOff'),
        keywords: 'accessibility large text font size bigger zoom',
        icon: <Type className="h-4 w-4" aria-hidden="true" />,
        action: closeAnd(onToggleLargeText),
      },
      {
        id: 'pref-contrast',
        group: 'preferences',
        label: t('elevation.a11yHighContrast'),
        hint: highContrast ? t('elevation.a11yOn') : t('elevation.a11yOff'),
        keywords: 'accessibility high contrast border focus',
        icon: <Contrast className="h-4 w-4" aria-hidden="true" />,
        action: closeAnd(onToggleHighContrast),
      },
      ...(['en', 'hi', 'mr'] as SupportedLanguage[]).map((langCode) => ({
        id: `pref-lang-${langCode}`,
        group: 'preferences' as const,
        label:
          langCode === 'en'
            ? 'Switch language to English'
            : langCode === 'hi'
              ? 'भाषा हिन्दी में बदलें'
              : 'भाषा मराठीमध्ये बदला',
        hint: currentLang === langCode ? 'Active' : langCode.toUpperCase(),
        keywords: `language ${langCode} english hindi marathi`,
        icon: <Globe className="h-4 w-4" aria-hidden="true" />,
        action: closeAnd(() => setAppLanguage(langCode)),
      })),
    ];

    return [...pageItems, ...productItems, ...prefItems];
  }, [
    currentLang,
    highContrast,
    largeText,
    navigate,
    onOpenChange,
    onToggleHighContrast,
    onToggleLargeText,
    onToggleTheme,
    t,
    theme,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q) ||
        (item.hint && item.hint.toLowerCase().includes(q))
    );
  }, [items, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === 'Enter' && filtered[activeIndex]) {
      e.preventDefault();
      filtered[activeIndex].action();
    }
  };

  const groups: Array<{ key: CommandItem['group']; title: string }> = [
    { key: 'pages', title: t('elevation.commandGroups.pages') },
    { key: 'products', title: t('elevation.commandGroups.products') },
    { key: 'preferences', title: t('elevation.commandGroups.preferences') },
  ];

  let flatCounter = -1;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl overflow-hidden p-0">
        <DialogTitle className="sr-only">{t('elevation.commandHint')}</DialogTitle>
        <DialogDescription className="sr-only">
          {t('elevation.commandPlaceholder')}
        </DialogDescription>

        <div className="flex items-center gap-3 border-b border-border px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-primary" strokeWidth={2} aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={t('elevation.commandPlaceholder')}
            aria-label={t('elevation.commandPlaceholder')}
            data-testid="command-palette-input"
            className="w-full bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <kbd className="hidden shrink-0 rounded-md border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground sm:inline-block">
            ESC
          </kbd>
        </div>

        <div
          role="listbox"
          aria-label={t('elevation.commandHint')}
          className="max-h-[380px] overflow-y-auto p-2"
        >
          {filtered.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-muted-foreground">
              {t('elevation.commandEmpty')}
            </p>
          ) : (
            groups.map((grp) => {
              const groupItems = filtered.filter((i) => i.group === grp.key);
              if (groupItems.length === 0) return null;
              return (
                <div key={grp.key} className="mb-2 last:mb-0">
                  <p className="px-3 py-1.5 text-[11px] font-semibold text-muted-foreground">
                    {grp.title}
                  </p>
                  {groupItems.map((item) => {
                    flatCounter += 1;
                    const idx = flatCounter;
                    const active = idx === activeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={active}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={item.action}
                        className={`flex min-h-[42px] w-full cursor-pointer items-center justify-between gap-3 rounded-[12px] px-3 py-2 text-left text-sm transition-colors ${
                          active
                            ? 'bg-primary/10 text-foreground'
                            : 'text-foreground hover:bg-muted/70'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          <span className={active ? 'text-primary' : 'text-muted-foreground'}>
                            {item.icon}
                          </span>
                          <span className="truncate font-medium">{item.label}</span>
                        </span>
                        {item.hint && (
                          <span className="shrink-0 font-mono text-[11px] font-medium text-muted-foreground tabular-nums">
                            {item.hint}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
