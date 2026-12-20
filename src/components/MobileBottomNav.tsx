import { Link, useLocation } from '@tanstack/react-router';
import {
  BarChart3,
  Camera,
  GitCompare,
  HelpCircle,
  History,
  Home,
  Info,
  Mail,
  Menu,
  MessageSquareText,
  Settings,
  Shield,
  User,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from './ui';

const tabClass =
  'relative flex h-full min-h-[56px] flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-ring';

function ActivePill() {
  return (
    <motion.span
      layoutId="bottom-nav-active"
      transition={{ type: 'spring', stiffness: 460, damping: 34 }}
      className="absolute top-1.5 h-8 w-14 rounded-full bg-primary/12"
      aria-hidden="true"
    />
  );
}

export function MobileBottomNav() {
  const { t } = useTranslation();
  const pathname = useLocation({ select: (l) => l.pathname });
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  const leftItems = [
    { to: '/', label: t('nav.home'), icon: Home, active: pathname === '/' },
    {
      to: '/history',
      label: t('nav.history'),
      icon: History,
      active: pathname.startsWith('/history'),
    },
  ] as const;

  const moreItems = [
    { to: '/compare', label: t('nav.compare'), icon: GitCompare },
    { to: '/dashboard', label: t('nav.dashboard'), icon: BarChart3 },
    { to: '/profile', label: t('nav.profile'), icon: User },
    { to: '/settings', label: t('nav.settings'), icon: Settings },
    { to: '/about', label: t('footer.about'), icon: Info },
    { to: '/faq', label: t('footer.faq'), icon: HelpCircle },
    { to: '/contact', label: t('footer.contact'), icon: Mail },
    { to: '/privacy', label: t('footer.privacy'), icon: Shield },
  ] as const;

  const isScanActive = pathname.startsWith('/scan') || pathname.startsWith('/result');
  const isAskActive = pathname.startsWith('/ask');
  const isMoreActive = moreOpen || moreItems.some((item) => pathname.startsWith(item.to));

  return (
    <>
      <nav
        aria-label="Mobile bottom navigation"
        className="bottom-nav fixed inset-x-0 bottom-0 z-40 border-t border-border md:hidden"
      >
        <div className="mx-auto grid h-16 max-w-lg grid-cols-5 items-stretch px-1">
          {leftItems.map(({ to, label, icon: Icon, active }) => (
            <Link
              key={to}
              to={to}
              aria-current={active ? 'page' : undefined}
              className={`${tabClass} ${active ? 'font-semibold text-primary' : 'text-muted-foreground'}`}
            >
              {active && <ActivePill />}
              <Icon className="relative h-5 w-5 shrink-0" strokeWidth={active ? 2.2 : 1.8} aria-hidden="true" />
              <span className="relative max-w-full truncate px-1">{label}</span>
            </Link>
          ))}

          <div className="flex items-start justify-center">
            <Link
              to="/scan"
              aria-label={t('nav.scan')}
              aria-current={isScanActive ? 'page' : undefined}
              className="-mt-5 flex flex-col items-center gap-0.5 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <motion.span
                whileTap={{ scale: 0.92 }}
                className={`scan-fab flex h-14 w-14 items-center justify-center rounded-full border-4 border-background text-primary-foreground ${
                  isScanActive ? 'ring-2 ring-primary/40' : ''
                }`}
              >
                <Camera className="h-6 w-6" strokeWidth={2} aria-hidden="true" />
              </motion.span>
              <span
                className={`text-[11px] ${isScanActive ? 'font-semibold text-primary' : 'font-medium text-muted-foreground'}`}
              >
                {t('nav.scan')}
              </span>
            </Link>
          </div>

          <Link
            to="/ask"
            aria-current={isAskActive ? 'page' : undefined}
            className={`${tabClass} ${isAskActive ? 'font-semibold text-primary' : 'text-muted-foreground'}`}
          >
            {isAskActive && <ActivePill />}
            <MessageSquareText
              className="relative h-5 w-5 shrink-0"
              strokeWidth={isAskActive ? 2.2 : 1.8}
              aria-hidden="true"
            />
            <span className="relative max-w-full truncate px-1">{t('nav.ask')}</span>
          </Link>

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={moreOpen}
            className={`${tabClass} cursor-pointer ${isMoreActive ? 'font-semibold text-primary' : 'text-muted-foreground'}`}
          >
            {isMoreActive && <ActivePill />}
            <Menu className="relative h-5 w-5 shrink-0" strokeWidth={isMoreActive ? 2.2 : 1.8} aria-hidden="true" />
            <span className="relative max-w-full truncate px-1">{t('nav.more', 'More')}</span>
          </button>
        </div>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent side="bottom" className="pb-[calc(1.5rem+env(safe-area-inset-bottom,0px))] md:hidden">
          <SheetHeader>
            <SheetTitle>{t('nav.more', 'More')}</SheetTitle>
            <SheetDescription className="sr-only">
              {t('nav.moreDescription', 'More pages and settings')}
            </SheetDescription>
          </SheetHeader>
          <div className="grid grid-cols-4 gap-2">
            {moreItems.map(({ to, label, icon: Icon }) => {
              const active = pathname.startsWith(to);
              return (
                <Link
                  key={to}
                  to={to}
                  onClick={() => setMoreOpen(false)}
                  className={`flex min-h-[84px] flex-col items-center justify-center gap-2 rounded-2xl border px-1 py-3 text-center text-[11px] font-medium leading-tight transition-all active:scale-95 ${
                    active
                      ? 'border-primary/30 bg-primary/10 text-primary'
                      : 'border-border bg-muted/50 text-foreground'
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" strokeWidth={1.9} aria-hidden="true" />
                  <span className="line-clamp-2">{label}</span>
                </Link>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
