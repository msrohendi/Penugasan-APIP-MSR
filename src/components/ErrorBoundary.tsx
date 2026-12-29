import React from 'react';
import { AlertTriangle, RefreshCw, Trash2 } from 'lucide-react';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  confirmReset: boolean;
}

const STATE_STORAGE_KEY = 'apip_sumedang_state_v1';
const SESSION_STORAGE_KEY = 'apip_sumedang_session_v1';

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      confirmReset: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Terjadi gangguan saat memuat antarmuka aplikasi.',
      confirmReset: false,
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, errorInfo);
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  private handleResetCache = (): void => {
    if (!this.state.confirmReset) {
      this.setState({ confirmReset: true });
      return;
    }
    try {
      window.localStorage.removeItem(STATE_STORAGE_KEY);
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Abaikan bila akses localStorage dibatasi browser
    }
    window.location.reload();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-background text-on-background flex items-center justify-center p-6">
        <div className="w-full max-w-lg rounded-xl border border-outline bg-surface p-6 shadow-md space-y-5">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-danger-container text-on-danger-container flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" aria-hidden={true} />
            </div>
            <div className="space-y-1">
              <h1 className="font-display text-lg font-bold text-on-background">
                Aplikasi Perlu Dimuat Ulang
              </h1>
              <p className="font-body text-sm text-on-surface-variant">
                Terjadi kendala teknis sementara saat menampilkan halaman ini. Data
                Cloud Firebase Anda tetap aman.
              </p>
            </div>
          </div>

          {this.state.message && (
            <div className="rounded-lg border border-outline bg-surface-variant px-3.5 py-2.5 text-xs font-mono text-on-surface-variant break-words">
              {this.state.message}
            </div>
          )}

          {this.state.confirmReset && (
            <div className="rounded-lg border border-danger bg-danger-container px-3.5 py-2.5 text-xs font-body text-on-danger-container">
              Klik tombol reset sekali lagi untuk menghapus cache lokal di browser ini
              dan memuat ulang aplikasi. Data yang sudah tersinkron di Cloud tidak ikut
              terhapus.
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-on-primary hover:opacity-90 transition cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" aria-hidden={true} />
              Muat Ulang Halaman
            </button>
            <button
              type="button"
              onClick={this.handleResetCache}
              className="inline-flex items-center gap-2 rounded-lg border border-outline bg-surface px-4 py-2 text-sm font-medium text-on-background hover:bg-surface-variant transition cursor-pointer"
            >
              <Trash2 className="w-4 h-4" aria-hidden={true} />
              {this.state.confirmReset
                ? 'Konfirmasi Reset Cache'
                : 'Reset Cache Lokal'}
            </button>
          </div>
        </div>
      </div>
    );
  }
}
