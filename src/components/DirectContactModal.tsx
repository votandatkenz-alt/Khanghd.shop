import React, { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Lock, MessageCircle, ShieldCheck, X } from 'lucide-react';
import { buildZaloHref, formatVND, SHOP_CONTACT } from '../lib/format';
import type { ShopSettings } from '../types/store';

export interface DirectContactItem {
  title: string;
  code: string;
  categoryLabel: string;
  price: number;
  detailLine?: string;
  extraNote?: string;
}

interface DirectContactModalProps {
  open: boolean;
  item: DirectContactItem | null;
  settings: ShopSettings;
  shopOpen?: boolean;
  onClose: () => void;
}

export const DirectContactModal: React.FC<DirectContactModalProps> = ({
  open,
  item,
  settings,
  shopOpen,
  onClose,
}) => {
  const isShopOpen = shopOpen ?? settings.isOpen ?? true;
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [open, item]);

  if (!open || !item) return null;

  const messageLines = [
    `Chào shop, mình muốn mua: ${item.title} (${item.code})`,
    `Danh mục: ${item.categoryLabel}`,
    `Giá tham khảo: ${formatVND(item.price)}`,
    ...(item.detailLine ? [item.detailLine] : []),
    'Nhờ shop tư vấn và giao dịch giúp mình nhé!',
  ];
  const orderMessage = messageLines.join('\n');
  const zaloHref = buildZaloHref(settings.zalo || SHOP_CONTACT.zalo);
  const facebookHref = SHOP_CONTACT.facebook;

  const copyMessage = async () => {
    try {
      await navigator.clipboard.writeText(orderMessage);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      // Clipboard fallback not critical
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="direct-contact-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E6DFD2] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E6DFD2] bg-gradient-to-r from-[#2E6B3E] via-[#3F8146] to-[#1F4A2C] px-5 py-4 text-white">
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-[#FDE68A] uppercase">
              Mua trực tiếp · Không cần thanh toán trên web
            </p>
            <h3 id="direct-contact-title" className="mt-1 text-lg font-extrabold leading-snug">
              Chọn kênh liên hệ shop
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <div className="rounded-xl border border-[#E6DFD2] bg-[#FAF7F2] p-3.5">
            <div className="flex items-center justify-between gap-2 text-xs text-[#6B746C]">
              <span className="font-semibold text-[#2E6B3E]">{item.categoryLabel}</span>
              <span className="font-mono font-bold text-[#1F2420]">{item.code}</span>
            </div>
            <p className="mt-1 text-sm font-extrabold text-[#1F2420]">{item.title}</p>
            {item.detailLine && (
              <p className="mt-1 text-xs leading-relaxed text-[#576058]">{item.detailLine}</p>
            )}
            <div className="mt-2 flex items-center justify-between border-t border-[#E6DFD2] pt-2">
              <span className="text-xs text-[#6B746C]">Giá tham khảo</span>
              <span className="font-price text-xl font-extrabold text-[#C2410C]">{formatVND(item.price)}</span>
            </div>
          </div>

          <div className="rounded-xl border border-[#E6DFD2] bg-white p-3">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#1F2420]">Nội dung tin nhắn gửi shop</span>
              <button
                type="button"
                onClick={copyMessage}
                className="inline-flex items-center gap-1 rounded-lg border border-[#E6DFD2] bg-[#F5F1EA] px-2.5 py-1 text-[11px] font-bold text-[#2E6B3E] transition hover:bg-[#EAE3D5]"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Đã copy' : 'Copy tin nhắn'}
              </button>
            </div>
            <pre className="whitespace-pre-wrap break-words rounded-lg bg-[#FAF7F2] p-2.5 font-sans text-xs leading-relaxed text-[#38403A]">
              {orderMessage}
            </pre>
            <p className="mt-1.5 text-[11px] text-[#6B746C]">
              Khi bấm chọn <strong>Zalo</strong> hoặc <strong>Facebook</strong> bên dưới, tin nhắn sẽ
              được tự động copy để bạn dán gửi ngay cho shop.
            </p>
          </div>

          {!isShopOpen && (
            <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#991B1B]">
              Shop đang tạm nghỉ (OFF) — tạm khoá đặt hàng qua Zalo/Facebook.
            </div>
          )}

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {isShopOpen ? (
              <a
                href={zaloHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={copyMessage}
                className="flex items-center justify-center gap-2 rounded-xl bg-[#0068FF] px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#0057D6]"
              >
                <MessageCircle className="h-4 w-4 shrink-0" />
                <span>1. Zalo</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-80" />
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="flex items-center justify-center gap-2 rounded-xl bg-slate-300 px-4 py-3 text-sm font-extrabold text-slate-600 cursor-not-allowed"
              >
                <Lock className="h-4 w-4 shrink-0" />
                <span>1. Zalo (Đã khoá)</span>
              </button>
            )}

            {isShopOpen ? (
              <a
                href={facebookHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={copyMessage}
                className="flex items-center justify-center gap-2 rounded-xl bg-[#1877F2] px-4 py-3 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#1464CC]"
              >
                <svg
                  className="h-4 w-4 shrink-0"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path d="M22 12.06C22 6.5 17.52 2 12 2S2 6.5 2 12.06c0 5.02 3.66 9.18 8.44 9.94v-7.03H7.9v-2.9h2.54V9.85c0-2.52 1.5-3.91 3.79-3.91 1.1 0 2.25.2 2.25.2v2.47h-1.27c-1.25 0-1.64.78-1.64 1.58v1.89h2.79l-.45 2.9h-2.34V22c4.78-.76 8.44-4.92 8.44-9.94Z" />
                </svg>
                <span>2. Facebook</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0 opacity-80" />
              </a>
            ) : (
              <button
                type="button"
                disabled
                className="flex items-center justify-center gap-2 rounded-xl bg-slate-300 px-4 py-3 text-sm font-extrabold text-slate-600 cursor-not-allowed"
              >
                <Lock className="h-4 w-4 shrink-0" />
                <span>2. Facebook (Đã khoá)</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-[#EFF6F0] px-3 py-2 text-[11px] text-[#2E6B3E]">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>
              Không cần thanh toán trên web. Shop tư vấn trực tiếp và giao dịch an toàn qua Zalo /
              Facebook.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
