import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

/** يلتقط أي خطأ أثناء العرض ويعرض رسالة لطيفة بدل شاشة بيضاء */
export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg px-4" role="alert">
        <div className="card max-w-md p-8 text-center">
          <span className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300">
            <AlertTriangle className="h-7 w-7" aria-hidden />
          </span>
          <h1 className="text-xl font-extrabold">حدث خطأ غير متوقع</h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            نعتذر عن هذا الخلل. اضغط على الزر بالأسفل لإعادة تحميل الصفحة، ولو تكرر الأمر تواصل مع إدارة المنصة.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-fg transition-colors hover:bg-navy-700"
          >
            <RefreshCw className="h-4 w-4" aria-hidden />
            إعادة تحميل الصفحة
          </button>
        </div>
      </div>
    );
  }
}
