import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RotateCcw } from 'lucide-react';
import { reportClientError } from '../lib/telemetry.ts';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'An unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Aether ErrorBoundary caught:', error, info);
    reportClientError('react.error_boundary', error);
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  public render() {
    if (this.state.hasError) {
      let friendly = 'Something went wrong while rendering this view.';
      if (this.state.message.toLowerCase().includes('quota exceeded')) {
        friendly = 'Daily database quota has been reached. Quota resets daily at midnight Pacific.';
      } else if (this.state.message.toLowerCase().includes('insufficient permissions')) {
        friendly = 'Your session does not have permission to access this resource. Please sign in again.';
      }

      return (
        <div className="flex min-h-screen items-center justify-center bg-white px-6 dark:bg-[#0B0D10]">
          <div className="w-full max-w-md rounded-xl border border-zinc-200 bg-white p-8 dark:border-zinc-800 dark:bg-[#12151B]">
            <h1 className="text-lg font-semibold text-zinc-950 dark:text-zinc-100">
              Unable to load view
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
              {friendly}
            </p>
            <button
              type="button"
              onClick={this.handleReset}
              className="mt-6 inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-950 dark:hover:bg-zinc-200"
            >
              <RotateCcw className="h-4 w-4" />
              Try again
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
