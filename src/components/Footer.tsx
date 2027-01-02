import { DEFAULT_BRAND_AVATAR_URL, SHOP_CONTACT } from '../lib/format';
import type { ShopSettings } from '../types/store';

interface FooterProps {
  shopSettings: ShopSettings;
  avatarUrl?: string;
  isAdmin: boolean;
  onNavigateSection: (id: string) => void;
  onOpenOrders: () => void;
  onAdminAccess: () => void;
}

export function Footer({
  shopSettings,
  avatarUrl,
  isAdmin,
  onNavigateSection,
  onOpenOrders,
  onAdminAccess,
}: FooterProps) {
  return (
    <footer className="bg-gradient-to-b from-[#FCFAF3] to-[#EDF6F0] mt-8 border-t border-[#D8E5DA]">
      <div className="h-[3px] w-full bg-gradient-to-r from-[#1B5E37] via-[#E5A922] via-55% to-[#2D8A52]" />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-[#D8E5DA]">
          <div className="md:col-span-5">
            <div className="inline-flex items-center gap-0.5 mb-2">
              <p className="font-display text-2xl font-extrabold tracking-tight leading-normal py-0.5 brand-shimmer inline-block">{shopSettings.brand}</p>
              <img
                src={avatarUrl || DEFAULT_BRAND_AVATAR_URL}
                alt={shopSettings.brand}
                className="w-10 h-10 -ml-0.5 object-contain animate-tom-sway shrink-0 select-none pointer-events-none"
              />
            </div>
            <p className="text-sm text-[#526056] leading-relaxed max-w-sm">
              Cung cấp tài khoản Hay Day sạch liên kết Supercell ID và dịch vụ nâng kho Barn, Silo, mở
              đất nông trại giao nhanh mỗi ngày.
            </p>
          </div>

          <div className="md:col-span-3 space-y-2.5 text-sm">
            <p className="font-semibold text-[#18241C]">Điều hướng</p>
            <ul className="space-y-2 text-[#526056]">
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateSection('accounts')}
                  className="hover:text-[#18241C] cursor-pointer"
                >
                  Kho tài khoản Hay Day
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateSection('services')}
                  className="hover:text-[#18241C] cursor-pointer"
                >
                  Dịch vụ nâng kho - mở đất
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => onNavigateSection('calculator')}
                  className="hover:text-[#18241C] cursor-pointer"
                >
                  Công cụ tính vật liệu
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={onOpenOrders}
                  className="hover:text-[#18241C] cursor-pointer"
                >
                  Tra cứu đơn hàng
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-2.5 text-sm">
            <p className="font-semibold text-[#18241C]">Liên hệ &amp; Giao dịch</p>
            <div className="space-y-1.5 text-[#526056]">
              <p>
                Zalo hỗ trợ:{' '}
                <a
                  href={`https://zalo.me/${SHOP_CONTACT.zalo.replace(/\D/g, '')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-semibold text-[#18241C] hover:text-[#1E6B43] underline-offset-4 hover:underline"
                >
                  Nhắn Zalo shop
                </a>
              </p>
              <p>
                Facebook:{' '}
                <a
                  href={SHOP_CONTACT.facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-[#18241C] hover:text-[#1E6B43] underline-offset-4 hover:underline"
                >
                  Nhắn Facebook shop
                </a>
              </p>
              <p>Khung giờ làm việc: {shopSettings.hours}</p>
              <p>
                Thanh toán: {shopSettings.bankName} (Quét mã VietQR) · MoMo
              </p>
            </div>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#526056]">
          <p>© {new Date().getFullYear()} {shopSettings.brand}. Giao dịch an toàn, minh bạch.</p>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onAdminAccess}
              className="hover:text-[#1E6B43] underline-offset-4 hover:underline cursor-pointer"
            >
              {isAdmin ? 'Mở trang Quản trị' : 'Đăng nhập quản trị'}
            </button>
            <span aria-hidden="true">·</span>
            <span>Không trực thuộc Supercell.</span>
          </div>
        </div>
      </div>
    </footer>
  );
}
