import { useState } from 'react';
import { Globe, Menu, Moon, ShoppingBag, Sparkles, Sun, User, X } from 'lucide-react';
import { useThemeLanguage } from '../contexts/ThemeLanguageContext';

export type ActiveSection = 'home' | 'accounts' | 'services' | 'orders' | 'admin';

interface HeaderProps {
  brand: string;
  cartCount: number;
  cartBump?: boolean;
  isAdmin: boolean;
  adminBadgeCount?: number;
  isSignedIn: boolean;
  userLabel?: string;
  onOpenCart: () => void;
  onOpenOrders: () => void;
  onOpenAccount: () => void;
  onOpenAdmin: () => void;
  onNavigateSection: (sectionId: string) => void;
}

export function Header({
  brand,
  cartCount,
  cartBump = false,
  isAdmin,
  adminBadgeCount = 0,
  isSignedIn,
  userLabel,
  onOpenCart,
  onOpenOrders,
  onOpenAccount,
  onOpenAdmin,
  onNavigateSection,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { themeMode, toggleThemeMode, lang, toggleLang, t } = useThemeLanguage();

  const handleNav = (action: () => void) => {
    setMobileOpen(false);
    action();
  };

  return (
    <header className="sticky top-0 z-40 bg-white/92 backdrop-blur-md border-b border-[#DCE7DF] shadow-[0_2px_14px_-10px_rgba(24,36,28,0.28)]">
      <div className="h-1 w-full bg-gradient-to-r from-[#EA580C] via-[#F59E0B] via-45% to-[#0D9488]" />
      <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-6 min-w-0">
        {/* Zone 1: Highlighted animated brand wordmark */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => handleNav(() => onNavigateSection('top'))}
            className="inline-flex items-center gap-1.5 min-w-0 cursor-pointer hover:scale-[1.02] transition-transform text-left"
          >
            <Sparkles className="w-4 h-4 text-[#D97706] shrink-0 hidden sm:block animate-pulse" aria-hidden="true" />
            <span className="font-display text-base sm:text-xl font-black tracking-tight brand-shimmer truncate min-w-0">
              {brand}
            </span>
          </button>
        </div>

        {/* Zone 2: concise single-line text nav links */}
        <nav className="hidden md:flex items-center gap-4 text-sm font-medium text-[#526056]">
          <button
            type="button"
            onClick={onOpenOrders}
            className="hover:text-[#18241C] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t('Đơn hàng', 'My Orders')}
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="relative inline-flex items-center gap-1.5 text-[#1E6B43] font-semibold hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{t('Quản trị', 'Admin')}</span>
              {adminBadgeCount > 0 && (
                <span className="inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-extrabold text-white shadow-sm tabular-nums animate-pulse">
                  {adminBadgeCount > 99 ? '99+' : adminBadgeCount}
                </span>
              )}
            </button>
          )}
        </nav>

        {/* Zone 3: theme/lang toggles + account trigger + primary cart action */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleThemeMode}
            title={themeMode === 'dark' ? t('Chuyển nền trắng', 'Switch to light mode') : t('Chuyển nền đen', 'Switch to dark mode')}
            aria-label={themeMode === 'dark' ? 'Light mode' : 'Dark mode'}
            className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-xl border border-[#E2E6DF] bg-white text-[#526056] hover:text-[#18241C] hover:bg-[#EFF2EC] transition-colors cursor-pointer shrink-0"
          >
            {themeMode === 'dark' ? (
              <Sun className="w-4 h-4 text-amber-400" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            onClick={toggleLang}
            title={lang === 'vi' ? 'Switch to English' : 'Chuyển sang Tiếng Việt'}
            className="inline-flex items-center justify-center gap-1 px-2 sm:px-2.5 h-8 sm:h-9 rounded-xl border border-[#E2E6DF] bg-white text-[11px] sm:text-xs font-bold text-[#18241C] hover:bg-[#EFF2EC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="hidden sm:block w-3.5 h-3.5 text-[#1E6B43]" />
            <span>{lang === 'vi' ? 'VI' : 'EN'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenAccount}
            aria-label={isSignedIn ? t('Tài khoản', 'Account') : t('Đăng nhập', 'Sign in')}
            className="inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 h-8 sm:h-9 text-xs font-semibold text-[#18241C] bg-[#F7F8F5] border border-[#DCE7DF] rounded-xl hover:bg-[#EFF2EC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <User className="w-4 h-4 text-[#1E6B43] shrink-0" />
            <span className="hidden sm:inline max-w-[110px] truncate">
              {isSignedIn ? (userLabel || t('Tài khoản', 'Account')) : t('Đăng nhập', 'Sign in')}
            </span>
          </button>
          <button
            type="button"
            data-cart-target="true"
            onClick={onOpenCart}
            aria-label={t('Giỏ hàng', 'Cart')}
            className={`relative inline-flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 h-8 sm:h-9 text-sm font-semibold text-white bg-gradient-to-r from-[#1E6B43] to-[#0D9488] rounded-xl hover:opacity-95 shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              cartBump ? 'animate-cart-pop' : ''
            }`}
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">{t('Giỏ hàng', 'Cart')}</span>
            {cartCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 inline-flex min-w-[19px] h-[19px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-extrabold text-white ring-2 ring-white tabular-nums shadow-sm">
                {cartCount > 99 ? '99+' : cartCount}
              </span>
            )}
          </button>
          <button
            type="button"
            aria-label="Mở menu"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="relative md:hidden inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#E2E6DF] bg-white text-[#18241C] hover:bg-[#EFF2EC] transition-colors cursor-pointer shrink-0"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            {isAdmin && adminBadgeCount > 0 && !mobileOpen && (
              <span className="absolute -top-1 -right-1 h-3 w-3 rounded-full bg-red-600 ring-2 ring-white" />
            )}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-[#E2E6DF] bg-white px-4 py-3 flex flex-col gap-1">
          <button
            type="button"
            onClick={() => handleNav(() => onNavigateSection('accounts'))}
            className="text-left py-2.5 px-2 text-sm font-medium text-[#18241C] hover:bg-[#EFF2EC] rounded-lg"
          >
            {t('Acc Hay Day', 'Accounts')}
          </button>
          <button
            type="button"
            onClick={() => handleNav(() => onNavigateSection('services'))}
            className="text-left py-2.5 px-2 text-sm font-medium text-[#18241C] hover:bg-[#EFF2EC] rounded-lg"
          >
            {t('Nâng Kho - Mở Đất', 'Upgrades & Land')}
          </button>
          <button
            type="button"
            onClick={() => handleNav(() => onNavigateSection('food-section'))}
            className="text-left py-2.5 px-2 text-sm font-medium text-[#18241C] hover:bg-[#EFF2EC] rounded-lg"
          >
            Food
          </button>
          <button
            type="button"
            onClick={() => handleNav(() => onNavigateSection('materials-section'))}
            className="text-left py-2.5 px-2 text-sm font-medium text-[#18241C] hover:bg-[#EFF2EC] rounded-lg"
          >
            {t('Nguyên Liệu', 'Materials')}
          </button>
          <button
            type="button"
            onClick={() => handleNav(onOpenAccount)}
            className="text-left py-2.5 px-2 text-sm font-semibold text-[#18241C] hover:bg-[#EFF2EC] rounded-lg"
          >
            {isSignedIn
              ? `${t('Tài khoản', 'Account')}${userLabel ? ` (${userLabel})` : ''}`
              : t('Đăng nhập / Đăng ký', 'Sign in / Register')}
          </button>
          <button
            type="button"
            onClick={() => handleNav(onOpenOrders)}
            className="text-left py-2.5 px-2 text-sm font-medium text-[#18241C] hover:bg-[#EFF2EC] rounded-lg"
          >
            {t('Đơn hàng của tôi', 'My Orders')}
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => handleNav(onOpenAdmin)}
              className="flex items-center justify-between text-left py-2.5 px-2 text-sm font-semibold text-[#1E6B43] hover:bg-[#E8F3EC] rounded-lg"
            >
              <span>{t('Quản trị cửa hàng', 'Admin Panel')}</span>
              {adminBadgeCount > 0 && (
                <span className="inline-flex min-w-[20px] h-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-extrabold text-white tabular-nums">
                  {adminBadgeCount > 99 ? '99+' : adminBadgeCount}
                </span>
              )}
            </button>
          )}
        </div>
      )}
    </header>
  );
}
