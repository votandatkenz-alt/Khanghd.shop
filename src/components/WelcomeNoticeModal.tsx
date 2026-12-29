import { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Info, X } from 'lucide-react';

const STORAGE_KEY = 'ntm_welcome_notice_v1';

interface WelcomeNoticeModalProps {
  brandName?: string;
}

export function WelcomeNoticeModal({ brandName = 'Shop Khang Hayday' }: WelcomeNoticeModalProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      const dismissed = window.localStorage.getItem(STORAGE_KEY);
      if (!dismissed) {
        const timer = window.setTimeout(() => setOpen(true), 250);
        return () => window.clearTimeout(timer);
      }
    } catch {
      setOpen(true);
    }
    return undefined;
  }, []);

  const handleClose = (dontShowAgain: boolean) => {
    setOpen(false);
    if (dontShowAgain) {
      try {
        window.localStorage.setItem(STORAGE_KEY, '1');
      } catch {
        // Ignore storage quota errors
      }
    }
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-notice-title"
      className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-[#0B150E]/55 backdrop-blur-xs"
      onClick={() => handleClose(false)}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-white border border-[#DCE7DF] shadow-[0_28px_60px_-20px_rgba(11,21,14,0.45)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-[#14532D] via-[#1E6B43] to-[#0D9488] px-5 py-4 flex items-center justify-between gap-3 text-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-white/20 border border-white/25 flex items-center justify-center shrink-0">
              <Bell className="w-4.5 h-4.5" />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
                Thông báo quan trọng
              </p>
              <h2
                id="welcome-notice-title"
                className="font-display font-extrabold text-base leading-tight truncate"
              >
                {brandName}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleClose(false)}
            aria-label="Đóng thông báo"
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-2xl bg-[#F4FBF6] border border-[#CDE0D3] p-4 flex items-start gap-3">
            <Info className="w-5 h-5 text-[#1E6B43] shrink-0 mt-0.5" />
            <p className="text-sm text-[#18241C] font-medium leading-relaxed">
              Web hỗ trợ khách hàng order acc kho trống và thanh toán và theo dõi đơn nâng kho - mở
              đất trực tiếp ở web. Các dịch vụ còn lại khách tham khảo và chọn mua qua Zalo/Facebook
              để tiện lợi trong giao dịch.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => handleClose(true)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1E6B43] hover:bg-[#165334] text-white text-sm font-bold px-4 py-2.5 transition-colors cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              Đã hiểu (không hiện lại)
            </button>
            <button
              type="button"
              onClick={() => handleClose(false)}
              className="rounded-full bg-[#EFF2EC] hover:bg-[#E2E6DF] text-[#18241C] text-sm font-semibold px-4 py-2.5 transition-colors cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
