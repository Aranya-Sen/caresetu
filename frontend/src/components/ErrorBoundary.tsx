import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: "" };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || "An unexpected error occurred.",
    };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Intentionally avoid logging sensitive patient payloads.
  }

  handleReload = (): void => {
    this.setState({ hasError: false, message: "" });
    window.location.href = "/";
  };

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--cs-bg)] p-4 text-[var(--cs-text)]">
          <div className="w-full max-w-md space-y-4 rounded-xl border border-slate-200 bg-white p-6 text-center shadow-xs dark:border-[#233047] dark:bg-[#151E2E]">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-[#DC2626] dark:bg-rose-950/50">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="font-heading text-lg font-bold">Something went wrong</h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">{this.state.message}</p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#0D9488] px-4 py-2 text-sm font-medium text-white hover:bg-[#115E59]"
            >
              <RotateCcw className="h-4 w-4" />
              Return to CareSetu
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

