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

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const raw = error instanceof Error ? error.message : String(error);
    let friendly = 'Something unexpected happened while rendering Hearthvale.';
    if (raw.includes('permission') || raw.includes('PERMISSION_DENIED')) {
      friendly = 'A Firestore permission check blocked that action. Please sign in again and retry.';
    }
    return { hasError: true, message: friendly };
  }

  componentDidCatch(error: unknown) {
    console.error('Hearthvale ErrorBoundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#121614] p-6 text-center text-[#f3f1ea]">
          <div className="max-w-sm rounded-2xl bg-[#1a201d] border border-[#f3f1ea]/14 p-6">
            <h2
              className="text-xl font-semibold text-[#f7f4ec] mb-2"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Hearthvale Paused
            </h2>
            <p className="text-sm text-[#c6c2b6] mb-4">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-xl bg-[#e5a94c] hover:bg-[#eeb863] text-[#171510] font-semibold text-sm cursor-pointer"
            >
              Reload World
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
