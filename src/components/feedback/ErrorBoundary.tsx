import { Component, type ErrorInfo, type ReactNode } from 'react';
import { UI } from '../../constants';
import { AppIcon } from '../common/AppIcon';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = { hasError: false };

  public static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('ErrorBoundary caught an error:', error, errorInfo);
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-slate-50 px-4">
          <div className="max-w-md w-full rounded-2xl bg-white border border-slate-200 p-8 text-center shadow-sm">
            <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-4">
              <AppIcon name="alertTriangle" className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-bold text-slate-900">{UI.common.errorBoundaryTitle}</h1>
            <p className="text-sm text-slate-600 mt-2">{UI.common.errorBoundaryMessage}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
            >
              <AppIcon name="refresh" className="w-4 h-4" />
              <span>{UI.common.reloadPage}</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
