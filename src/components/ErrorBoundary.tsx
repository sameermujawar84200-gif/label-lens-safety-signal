import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: null,
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  private handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      let friendly = 'Something went wrong while loading this view.';
      if (this.state.message?.includes('Missing or insufficient permissions')) {
        friendly = 'You do not have permission to access that record. Please sign in again.';
      }
      return (
        <div className="flex min-h-screen items-center justify-center bg-background px-4">
          <div className="w-full max-w-md rounded-[24px] border border-border bg-card p-6 text-center card-soft-shadow">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-caution-soft text-caution">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <h1 className="mt-4 font-display text-lg font-bold text-foreground">
              Unable to display this page
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">{friendly}</p>
            <button
              type="button"
              onClick={this.handleReload}
              className="bg-gradient-brand mt-5 inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-[12px] px-4 text-sm font-semibold text-white shadow-[0_6px_18px_-4px_hsl(160_84%_39%/0.4)] transition-all hover:opacity-95 active:scale-[0.98]"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>Reload App</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
