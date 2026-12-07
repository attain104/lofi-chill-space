import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('ChillSpace render error:', error, info.componentStack);
  }

  render(): ReactNode {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-[#23201d] text-[#dfd7cb] flex items-center justify-center p-6 font-sans">
          <div className="max-w-md rounded-2xl border border-[#3e3833] bg-[#2c2824] p-6 space-y-2">
            <h1 className="text-base font-medium">空间渲染遇到异常</h1>
            <p className="text-xs text-[#968d80] break-all">{this.state.error.message}</p>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
