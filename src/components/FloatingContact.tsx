import { Lock, MessageCircle, ShoppingBag, X } from 'lucide-react';
import { SHOP_CONTACT } from '../lib/format';

interface FloatingContactProps {
  hours?: string;
  shopOpen?: boolean;
  open: boolean;
  cartCount: number;
  cartBump?: boolean;
  onOpenChange: (next: boolean) => void;
  onOpenCart: () => void;
}

export function FloatingContact({
  shopOpen = true,
  open,
  cartCount,
  cartBump = false,
  onOpenChange,
  onOpenCart,
}: FloatingContactProps) {
  const zaloPhone = SHOP_CONTACT.zalo.replace(/\D/g, '');
  const zaloUrl = `https://zalo.me/${zaloPhone}`;
  const facebookUrl = SHOP_CONTACT.facebook;

  return (
    <div className="fixed bottom-5 right-4 sm:right-5 z-40 flex flex-col items-end gap-3">
      {/* Two floating circular chat bubbles (Zalo & Facebook) */}
      {open && (
        <div className="flex flex-col items-end gap-2.5">
          {!shopOpen && (
            <div className="rounded-full bg-[#991B1B]/95 border border-[#FCA5A5] px-3 py-1 text-[11px] font-bold text-white shadow-md">
              Shop tạm nghỉ (OFF)
            </div>
          )}
          {shopOpen ? (
            <a
              href={zaloUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Chat qua Zalo"
              className="animate-bubble-pop group flex items-center gap-2 focus:outline-none"
              style={{ animationDelay: '0ms' }}
            >
              <span className="rounded-full bg-[#18241C]/90 px-3 py-1 text-xs font-bold text-white shadow-md backdrop-blur-xs">
                Zalo
              </span>
              <span className="w-12 h-12 rounded-full bg-[#0068FF] text-white border-2 border-white shadow-lg flex items-center justify-center text-xs font-extrabold tracking-tight transition-transform duration-200 group-hover:scale-110">
                Zalo
              </span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              aria-label="Zalo tạm khoá do shop OFF"
              className="animate-bubble-pop flex items-center gap-2 opacity-65 cursor-not-allowed"
              style={{ animationDelay: '0ms' }}
            >
              <span className="rounded-full bg-[#18241C]/80 px-3 py-1 text-xs font-bold text-white shadow-md inline-flex items-center gap-1">
                <Lock className="w-3 h-3" />
                <span>Zalo (Đã khoá)</span>
              </span>
              <span className="w-12 h-12 rounded-full bg-[#64748B] text-white border-2 border-white shadow-lg flex items-center justify-center">
                <Lock className="w-4 h-4" />
              </span>
            </button>
          )}

          {shopOpen ? (
            <a
              href={facebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Chat qua Facebook"
              className="animate-bubble-pop group flex items-center gap-2 focus:outline-none"
              style={{ animationDelay: '60ms' }}
            >
              <span className="rounded-full bg-[#18241C]/90 px-3 py-1 text-xs font-bold text-white shadow-md backdrop-blur-xs">
                Facebook
              </span>
              <span className="w-12 h-12 rounded-full bg-[#1877F2] text-white border-2 border-white shadow-lg flex items-center justify-center transition-transform duration-200 group-hover:scale-110">
                <svg viewBox="0 0 24 24" aria-hidden="true" className="w-6 h-6 fill-current">
                  <path d="M13.5 21v-8.1h2.7l.4-3.2h-3.1V7.6c0-.9.3-1.6 1.6-1.6h1.7V3.2c-.3 0-1.3-.1-2.5-.1-2.4 0-4.1 1.5-4.1 4.2v2.4H7.5v3.2h2.7V21h3.3z" />
                </svg>
              </span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              aria-label="Facebook tạm khoá do shop OFF"
              className="animate-bubble-pop flex items-center gap-2 opacity-65 cursor-not-allowed"
              style={{ animationDelay: '60ms' }}
            >
              <span className="rounded-full bg-[#18241C]/80 px-3 py-1 text-xs font-bold text-white shadow-md inline-flex items-center gap-1">
                <Lock className="w-3 h-3" />
                <span>Facebook (Đã khoá)</span>
              </span>
              <span className="w-12 h-12 rounded-full bg-[#64748B] text-white border-2 border-white shadow-lg flex items-center justify-center">
                <Lock className="w-4 h-4" />
              </span>
            </button>
          )}
        </div>
      )}

      {/* Bottom Row: Floating Cart Button + Main Chat Bubble */}
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          data-cart-target="true"
          onClick={onOpenCart}
          aria-label="Mở giỏ hàng"
          className={`relative w-12 h-12 rounded-full bg-white text-[#1E6B43] border-2 border-[#1E6B43]/30 shadow-lg flex items-center justify-center transition-transform duration-200 hover:scale-105 hover:bg-[#E8F3EC] cursor-pointer ${
            cartBump ? 'animate-cart-pop' : ''
          }`}
        >
          <ShoppingBag className="w-5 h-5" />
          {cartCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 inline-flex min-w-[20px] h-[20px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-extrabold text-white ring-2 ring-white tabular-nums shadow-sm">
              {cartCount > 99 ? '99+' : cartCount}
            </span>
          )}
        </button>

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
            aria-label={open ? 'Đóng bong bóng chat' : 'Mở chat Zalo và Facebook'}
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
    </div>
  );
}
