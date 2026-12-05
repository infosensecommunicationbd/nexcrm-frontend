import { Component } from 'react';
import i18n from '../i18n';

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ErrorBoundary caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      // Optional localized fallback: contains the error inline instead of taking over the
      // whole page. `fallback` may be a node, or a function (error, reset) => node so the
      // fallback can offer a retry without a full reload. No fallback => the full-page UI.
      const { fallback } = this.props;
      if (fallback) {
        const reset = () => this.setState({ hasError: false, error: null });
        return typeof fallback === 'function' ? fallback(this.state.error, reset) : fallback;
      }
      return (
        <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
          <div className="max-w-md text-center">
            <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-red-100">
              <svg className="h-8 w-8 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
              </svg>
            </div>
            <h1 className="text-2xl font-bold text-slate-900">{i18n.t('common:errors.boundaryTitle')}</h1>
            <p className="mt-2 text-sm text-slate-600">
              {i18n.t('common:errors.boundaryBody')}
            </p>
            <button
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex items-center rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:ring-offset-2"
            >
              {i18n.t('common:errors.boundaryRefresh')}
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
