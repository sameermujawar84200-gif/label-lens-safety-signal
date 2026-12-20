import { useLocation } from '@tanstack/react-router';
import { MotionConfig, motion } from 'motion/react';
import { ReactNode, useEffect, useState } from 'react';
import { AppStateProvider, useAppState } from '../context/AppStateContext';
import { AssistantProvider } from '../context/AssistantContext';
import '../i18n';
import { registerAppServiceWorker } from '../lib/pwa-register';
import { ChatAssistant } from './ChatAssistant';
import { CommandPalette } from './CommandPalette';
import { ErrorBoundary } from './ErrorBoundary';
import { Layout } from './Layout';
import { OnboardingTour } from './OnboardingTour';
import { Toaster, TooltipProvider } from './ui';

function ShellInner({ children }: { children: ReactNode }) {
  const pathname = useLocation({ select: (l) => l.pathname });
  const s = useAppState();
  const [commandOpen, setCommandOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    registerAppServiceWorker();
  }, []);

  const hideFloatingChat = pathname === '/ask';

  return (
    <TooltipProvider delayDuration={200}>
      <Layout
        theme={s.theme}
        onToggleTheme={s.toggleTheme}
        onOpenCommandPalette={() => setCommandOpen(true)}
      >
        <motion.div
          key={pathname}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        >
          {children}
        </motion.div>

        {!hideFloatingChat && <ChatAssistant history={s.history} profile={s.profile} />}

        <CommandPalette
          open={commandOpen}
          onOpenChange={setCommandOpen}
          theme={s.theme}
          onToggleTheme={s.toggleTheme}
          largeText={s.largeText}
          onToggleLargeText={s.toggleLargeText}
          highContrast={s.highContrast}
          onToggleHighContrast={s.toggleHighContrast}
        />

        <OnboardingTour open={s.tourOpen} onClose={s.closeTour} onLoadDemoMode={s.loadDemoSuite} />
        <Toaster theme={s.theme} />
      </Layout>
    </TooltipProvider>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        <AssistantProvider>
          <AppStateProvider>
            <ShellInner>{children}</ShellInner>
          </AppStateProvider>
        </AssistantProvider>
      </MotionConfig>
    </ErrorBoundary>
  );
}
