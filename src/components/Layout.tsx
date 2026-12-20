import { ReactNode } from 'react';
import { ThemeMode } from '../types/ingredient';
import { Footer } from './Footer';
import { MobileBottomNav } from './MobileBottomNav';
import { Navbar } from './Navbar';
import { OfflineIndicator } from './OfflineIndicator';
import { PWAInstallBanner } from './PWAInstallBanner';

interface LayoutProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenCommandPalette?: () => void;
  children: ReactNode;
}

export function Layout({ theme, onToggleTheme, onOpenCommandPalette, children }: LayoutProps) {
  return (
    <div className="isolate relative flex min-h-dvh flex-col overflow-x-clip bg-background text-foreground transition-colors duration-200">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[12px] focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary-foreground"
      >
        Skip to content
      </a>

      <Navbar
        theme={theme}
        onToggleTheme={onToggleTheme}
        onOpenCommandPalette={onOpenCommandPalette}
      />
      <main id="main-content" className="flex-1 pb-28 md:pb-12">
        {children}
      </main>
      <Footer />

      <PWAInstallBanner />
      <OfflineIndicator />
      <MobileBottomNav />
    </div>
  );
}
