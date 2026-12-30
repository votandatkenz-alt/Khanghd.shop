import { ExternalLink, MessageCircle, X } from 'lucide-react';
import { SHOP_CONTACT } from '../lib/format';

interface FloatingContactProps {
  hours: string;
  open: boolean;
  onOpenChange: (next: boolean) => void;
}

export function FloatingContact({
  hours,
  open,
  onOpenChange,
}: FloatingContactProps) {
  const zaloPhone = SHOP_CONTACT.zalo.replace(/\D/g, '');
  const zaloUrl = `https://zalo.me/${zaloPhone}`;
  const facebookUrl = SHOP_CONTACT.facebook;

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {open && (
        <div
          role="dialog"
          aria-label="Liên hệ shop qua Zalo và Facebook"
          className="w-[min(92vw,340px)] bg-white border border-[#E2E6DF] rounded-2xl shadow-xl overflow-hidden flex flex-col"
        >
          {/* Header */}
          <div className="bg-[#18241C] text-white px-4 py-3 flex items-center justify-between shrink-0">
            <div>
              <p className="text-sm font-semibold leading-tight">Liên hệ Shop Khang</p>
              <p className="text-[11px] text-white/75 mt-0.5">{hours}</p>
            </div>
            <button
              type="button"
              aria-label="Đóng hộp thoại liên hệ"
              onClick={() => onOpenChange(false)}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-2.5">
            <a
              href={zaloUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 p-3 rounded-xl bg-[#F7F8F5] border border-[#E2E6DF] hover:border-[#0068FF]/45 hover:bg-[#EFF6FF]/60 transition-colors"
            >
              <span className="w-10 h-10 rounded-xl bg-[#0068FF] text-white flex items-center justify-center text-[11px] font-bold tracking-tight shrink-0">
                Zalo
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-[#18241C] leading-tight">Zalo</p>
                <p className="text-xs text-[#526056] mt-0.5">
                  Tư vấn &amp; chốt đơn nhanh qua Zalo
                </p>
              </div>
              <ExternalLink className="w-4 h-4 text-[#526056] shrink-0" />
            </a>

            <a
              href={facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-3 p-3 rounded-xl bg-[#F7F8F5] border border-[#E2E6DF] hover:border-[#1877F2]/45 hover:bg-[#EFF6FF]/60 transition-colors"
            >
              <span className="w-10 h-10 rounded-xl bg-[#1877F2] text-white flex items-center justify-center shrink-0">
                <svg viewBox="0 0 24 24" aria-hidden="true" className="w-5 h-5 fill-current">
                  <path d="M13.5 21v-8.1h2.7l.4-3.2h-3.1V7.6c0-.9.3-1.6 1.6-1.6h1.7V3.2c-.3 0-1.3-.1-2.5-.1-2.4 0-4.1 1.5-4.1 4.2v2.4H7.5v3.2h2.7V21h3.3z" />
                </svg>
              </span>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-[#18241C] leading-tight">Facebook</p>
                <p className="text-xs text-[#526056] truncate mt-0.5">
                  Nhắn tin trực tiếp qua fanpage
                </p>
              </div>
              <ExternalLink className="w-4 h-4 text-[#526056] shrink-0" />
            </a>

            <p className="text-xs text-[#526056] leading-relaxed pt-1">
              Website không hỗ trợ thanh toán trực tuyến. Vui lòng thêm sản phẩm vào giỏ hàng rồi ấn mua để gửi đơn qua Zalo hoặc Facebook chính thức của shop.
            </p>
          </div>
        </div>
      )}

      <div className="relative">
        {!open && (
          <>
            <span
              aria-hidden="true"
              className="chat-btn-ring pointer-events-none absolute inset-0 rounded-full bg-emerald-400/55"
            />
            <span
              aria-hidden="true"
              className="chat-btn-ring-delay pointer-events-none absolute inset-0 rounded-full bg-emerald-300/45"
            />
          </>
        )}
        <button
          type="button"
          aria-label={open ? 'Đóng liên hệ Zalo & Facebook' : 'Mở liên hệ Zalo và Facebook'}
          aria-expanded={open}
          onClick={() => onOpenChange(!open)}
          className={`relative w-14 h-14 rounded-full bg-gradient-to-br from-[#15803D] via-[#1E6B43] to-[#0D9488] hover:brightness-110 text-white shadow-lg border-2 border-white flex items-center justify-center transition-transform duration-200 hover:scale-105 cursor-pointer ${
            !open ? 'chat-btn-pulse' : ''
          }`}
        >
          {open ? <X className="w-6 h-6" /> : <MessageCircle className="w-6 h-6 animate-pulse" />}
        </button>
      </div>
    </div>
  );
}
