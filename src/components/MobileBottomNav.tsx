import { Link, useLocation } from '@tanstack/react-router';
import { History, Home, ScanLine, User } from 'lucide-react';
import { motion } from 'motion/react';
import { useTranslation } from 'react-i18next';

/** Floating dock shown on phones and tablets: Home, Scan, History, Profile. */
export function MobileBottomNav() {
  const { t } = useTranslation();
  const pathname = useLocation({ select: (l) => l.pathname });

  const items = [
    { to: '/', label: t('nav.home'), icon: Home, active: pathname === '/' },
    {
      to: '/scan',
      label: t('nav.scan'),
      icon: ScanLine,
      active: pathname.startsWith('/scan') || pathname.startsWith('/result'),
    },
    {
      to: '/history',
      label: t('nav.history'),
      icon: History,
      active: pathname.startsWith('/history'),
    },
    {
      to: '/profile',
      label: t('nav.profile'),
      icon: User,
      active: pathname.startsWith('/profile'),
    },
  ] as const;

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] lg:hidden"
    >
      <div className="bottom-nav pointer-events-auto mx-auto grid h-16 max-w-sm grid-cols-4 items-stretch rounded-full p-1.5">
        {items.map(({ to, label, icon: Icon, active }) => (
          <Link
            key={to}
            to={to}
            aria-current={active ? 'page' : undefined}
            className={`relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-full text-[11px] transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-ring ${
              active ? 'font-bold text-primary-foreground' : 'font-medium text-muted-foreground'
            }`}
          >
            {active && (
              <motion.span
                layoutId="bottom-dock-active"
                transition={{ type: 'spring', stiffness: 460, damping: 36 }}
                className="bg-gradient-brand absolute inset-0 rounded-full shadow-[var(--shadow-glow-primary)]"
                aria-hidden="true"
              />
            )}
            <Icon className="relative h-5 w-5 shrink-0" strokeWidth={active ? 2.2 : 1.8} aria-hidden="true" />
            <span className="relative max-w-full truncate px-1">{label}</span>
          </Link>
        ))}
      </div>
    </nav>
  );
}
