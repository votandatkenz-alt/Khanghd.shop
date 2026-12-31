import { Component, type ErrorInfo, type ReactNode } from 'react';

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
      message: error.message || 'Đã xảy ra lỗi không mong muốn.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('ErrorBoundary caught error:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F7F8F5] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E2E6DF] rounded-xl p-8 text-center">
            <h1 className="text-xl font-bold text-[#18241C] mb-2">Có sự cố khi tải trang</h1>
            <p className="text-sm text-[#526056] mb-4 leading-relaxed">
              Không thể hiển thị nội dung lúc này. Bạn hãy thử tải lại trang hoặc kiểm tra kết nối mạng.
            </p>
            {this.state.message && (
              <p className="text-[11px] font-mono text-[#912018] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3 py-2 mb-5 break-words text-left">
                {this.state.message}
              </p>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] transition-colors whitespace-nowrap"
            >
              Tải lại trang
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
