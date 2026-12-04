import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
  details: string | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      details: null,
    };
  }

  static getDerivedStateFromError(error: Error): State {
    let parsedMessage = error?.message || 'An unexpected application error occurred.';
    let parsedDetails: string | null = null;

    if (parsedMessage.startsWith('{') && parsedMessage.includes('"operationType"')) {
      try {
        const info = JSON.parse(parsedMessage);
        parsedMessage = `Database access error during ${info.operationType || 'operation'} on ${info.path || 'record'}.`;
        parsedDetails = info.error || null;
      } catch {
        // Keep original message
      }
    }

    return {
      hasError: true,
      message: parsedMessage,
      details: parsedDetails,
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error('HeatGuard ErrorBoundary caught error:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, message: '', details: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[var(--hg-bg)] text-[var(--hg-text)] p-4">
          <div className="max-w-md w-full hg-card p-6 space-y-5 border-red-300 dark:border-red-800/70">
            <div className="flex items-center gap-3.5">
              <div className="h-12 w-12 rounded-2xl bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-300 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-6 h-6" strokeWidth={1.75} />
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-[var(--hg-text)]">
                  Something went wrong
                </h2>
                <p className="text-sm text-[var(--hg-text-muted)]">
                  Chennai Heat Guard hit a recoverable issue.
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800/60 p-4 text-sm text-red-950 dark:text-red-200 space-y-1">
              <p className="font-bold">{this.state.message}</p>
              {this.state.details && (
                <p className="text-xs opacity-85 break-words">{this.state.details}</p>
              )}
            </div>

            <button
              type="button"
              onClick={this.handleReset}
              className="w-full min-h-[48px] px-4 rounded-xl bg-[#1B2340] hover:bg-[#263159] dark:bg-amber-400 dark:text-[#1B2340] text-white text-sm font-extrabold flex items-center justify-center gap-2 transition cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" strokeWidth={2} />
              <span>Reload View</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
