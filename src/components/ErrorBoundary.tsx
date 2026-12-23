import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[Safar ErrorBoundary]', error, info.componentStack);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleResetData = () => {
    try {
      localStorage.removeItem('safar.workspace.v1');
      localStorage.removeItem('daystack.workspace.v1');
    } catch {
      // ignore storage errors
    }
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          className="min-h-screen w-screen flex items-center justify-center p-6"
          style={{ backgroundColor: 'var(--canvas)', color: 'var(--ink)' }}
        >
          <div
            className="max-w-md w-full rounded-xl p-6 space-y-4 border"
            style={{
              backgroundColor: 'var(--surface)',
              borderColor: 'var(--hairline-strong)',
            }}
          >
            <h1
              className="font-display text-lg font-semibold"
              style={{ color: 'var(--ink-strong)' }}
            >
              Something went wrong in Safar
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
              {this.state.message}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={this.handleReload}
                className="px-3.5 py-2 rounded-md text-sm font-medium text-white"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                Reload page
              </button>
              <button
                type="button"
                onClick={this.handleResetData}
                className="px-3.5 py-2 rounded-md text-sm font-medium border"
                style={{
                  borderColor: 'var(--hairline-strong)',
                  color: 'var(--ink-secondary)',
                }}
              >
                Reset local data
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
