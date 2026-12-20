import type { ProductAnalysis } from './ingredient';

declare module '@tanstack/history' {
  interface HistoryState {
    result?: ProductAnalysis;
  }
}
