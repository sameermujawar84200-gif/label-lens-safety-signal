import { createContext, ReactNode, useCallback, useContext, useMemo, useState } from 'react';
import {
  AllergenAlertItem,
  ExplainableScoreResult,
  ProductAnalysis,
} from '../types/ingredient';

export interface ActivePageAssistantState {
  pageType: 'result' | 'compare' | 'general';
  product?: ProductAnalysis | null;
  scoreResult?: ExplainableScoreResult | null;
  alerts?: AllergenAlertItem[];
  comparedProducts?: ProductAnalysis[];
}

interface AssistantContextValue {
  pageState: ActivePageAssistantState;
  setPageState: (next: ActivePageAssistantState) => void;
  clearPageState: () => void;
}

const DEFAULT_STATE: ActivePageAssistantState = { pageType: 'general' };

const AssistantContext = createContext<AssistantContextValue>({
  pageState: DEFAULT_STATE,
  setPageState: () => {},
  clearPageState: () => {},
});

export function AssistantProvider({ children }: { children: ReactNode }) {
  const [pageState, setPageState] = useState<ActivePageAssistantState>(DEFAULT_STATE);

  const clearPageState = useCallback(() => {
    setPageState(DEFAULT_STATE);
  }, []);

  const value = useMemo(
    () => ({ pageState, setPageState, clearPageState }),
    [pageState, clearPageState]
  );

  return <AssistantContext.Provider value={value}>{children}</AssistantContext.Provider>;
}

export function useAssistantContext() {
  return useContext(AssistantContext);
}
