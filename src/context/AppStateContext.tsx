import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import { useAccessibility } from '../hooks/useAccessibility';
import { useProfile } from '../hooks/useProfile';
import { useScanHistory } from '../hooks/useScanHistory';
import { useTheme } from '../hooks/useTheme';

function useAppStateValue() {
  const profileState = useProfile();
  const historyState = useScanHistory();
  const { theme, toggleTheme } = useTheme();
  const a11y = useAccessibility();
  const [tourOpen, setTourOpen] = useState(false);

  const openTour = useCallback(() => setTourOpen(true), []);
  const closeTour = useCallback(() => {
    window.localStorage.setItem('labelsense_tour_seen', '1');
    setTourOpen(false);
  }, []);

  return useMemo(
    () => ({
      ...profileState,
      ...historyState,
      theme,
      toggleTheme,
      ...a11y,
      tourOpen,
      openTour,
      closeTour,
    }),
    [profileState, historyState, theme, toggleTheme, a11y, tourOpen, openTour, closeTour]
  );
}

type AppState = ReturnType<typeof useAppStateValue>;

const AppStateContext = createContext<AppState | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const value = useAppStateValue();
  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState(): AppState {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used inside AppStateProvider');
  }
  return ctx;
}
