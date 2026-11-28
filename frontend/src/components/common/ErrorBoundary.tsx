import React, { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw, Home } from 'lucide-react';
import { FlowCareLogo } from './FlowCareLogo';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('FlowCare caught an unhandled application error:', error, errorInfo);
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleReset = () => {
    try {
      localStorage.removeItem('flowcare_auth_token');
      localStorage.removeItem('flowcare_auth_user');
      localStorage.removeItem('flowcare_default_baseline_set');
    } catch {
      // ignore
    }
    window.location.href = '/';
  };

  public render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="min-h-screen bg-clinical-ice flex flex-col items-center justify-center p-6 text-center font-sans">
          <div className="max-w-md w-full bg-clinical-white border border-clinical-border rounded-2xl shadow-card p-8">
            <div className="flex justify-center mb-4">
              <FlowCareLogo size="md" />
            </div>

            <div className="w-12 h-12 bg-amber-50 text-clinical-warning rounded-full flex items-center justify-center mx-auto mb-4 border border-amber-200">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <h2 className="text-lg font-bold text-clinical-navy mb-2">
              Operational Interface Interrupted
            </h2>
            <p className="text-xs text-clinical-secondary mb-6 leading-relaxed">
              An unexpected render interruption occurred while loading this clinical workstation view.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                onClick={this.handleReload}
                className="flex items-center justify-center gap-2 px-4 py-2.5 bg-clinical-blue hover:bg-clinical-dark text-white rounded-lg text-xs font-semibold shadow-sm transition-all"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Reload Page</span>
              </button>

              <button
                onClick={this.handleReset}
                className="flex items-center justify-center gap-2 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition-all"
              >
                <Home className="w-4 h-4" />
                <span>Return to Portal</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
