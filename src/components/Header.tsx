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
    <header className="sticky top-0 z-40 bg-[#FCFAF3]/95 backdrop-blur-md border-b border-[#D8E5DA] shadow-[0_2px_14px_-10px_rgba(27,94,55,0.22)]">
      <div className="h-[3px] w-full bg-gradient-to-r from-[#1B5E37] via-[#E5A922] via-55% to-[#2D8A52]" />
      <div className="max-w-6xl mx-auto px-3.5 sm:px-6 h-[60px] sm:h-16 flex items-center justify-between gap-2 sm:gap-6 min-w-0">
        {/* Zone 1: Brand wordmark */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => handleNav(() => onNavigateSection('top'))}
            className="inline-flex items-center gap-1.5 min-w-0 cursor-pointer hover:opacity-90 transition-opacity text-left py-1"
          >
            <Sparkles className="w-4 h-4 text-[#D49316] shrink-0 hidden sm:block" aria-hidden="true" />
            <span className="font-display text-[17px] sm:text-xl font-extrabold tracking-tight brand-shimmer truncate min-w-0">
              {brand}
            </span>
          </button>
        </div>

        {/* Zone 2: concise single-line text nav links */}
        <nav className="hidden md:flex items-center gap-5 text-sm font-medium text-[#4F6357]">
          <button
            type="button"
            onClick={onOpenOrders}
            className="hover:text-[#1B5E37] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t('Đơn hàng', 'My Orders')}
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="relative inline-flex items-center gap-1.5 text-[#1B5E37] font-semibold hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{t('Quản trị', 'Admin')}</span>
              {adminBadgeCount > 0 && (
                <span className="inline-flex min-w-[18px] h-[18px] items-center justify-center rounded-full bg-[#B42318] px-1 text-[10px] font-bold text-white shadow-xs tabular-nums">
                  {adminBadgeCount > 99 ? '99+' : adminBadgeCount}
                </span>
              )}
            </button>
          )}
        </nav>

        {/* Zone 3: theme/lang toggles + account trigger + primary cart action */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleThemeMode}
            title={themeMode === 'dark' ? t('Chuyển nền sáng', 'Switch to light mode') : t('Chuyển nền tối dịu', 'Switch to dark mode')}
            aria-label={themeMode === 'dark' ? 'Light mode' : 'Dark mode'}
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#D8E5DA] bg-white text-[#4F6357] hover:text-[#1B5E37] hover:bg-[#EDF6F0] transition-colors cursor-pointer shrink-0"
          >
            {themeMode === 'dark' ? (
              <Sun className="w-4 h-4 text-[#F3CE73]" />
            ) : (
              <Moon className="w-4 h-4" />
            )}
          </button>
          <button
            type="button"
            onClick={toggleLang}
            title={lang === 'vi' ? 'Switch to English' : 'Chuyển sang Tiếng Việt'}
            className="inline-flex items-center justify-center gap-1 px-2.5 h-9 rounded-xl border border-[#D8E5DA] bg-white text-xs font-bold text-[#1A2820] hover:bg-[#EDF6F0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="hidden sm:block w-3.5 h-3.5 text-[#1B5E37]" />
            <span>{lang === 'vi' ? 'VI' : 'EN'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenAccount}
            aria-label={isSignedIn ? t('Tài khoản', 'Account') : t('Đăng nhập', 'Sign in')}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 h-9 text-xs font-semibold text-[#1A2820] bg-[#EDF6F0] border border-[#BFD8C6] rounded-xl hover:bg-[#DCEEE2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <User className="w-4 h-4 text-[#1B5E37] shrink-0" />
            <span className="hidden sm:inline max-w-[110px] truncate">
              {isSignedIn ? (userLabel || t('Tài khoản', 'Account')) : t('Đăng nhập', 'Sign in')}
            </span>
          </button>
          <button
            type="button"
            data-cart-target="true"
            onClick={onOpenCart}
            aria-label={t('Giỏ hàng', 'Cart')}
            className={`relative inline-flex items-center justify-center gap-1.5 sm:gap-2 px-3 sm:px-4 h-9 text-sm font-semibold text-white bg-gradient-to-r from-[#1B5E37] to-[#267346] rounded-xl hover:from-[#14482A] hover:to-[#1B5E37] shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer ${
              cartBump ? 'animate-cart-pop' : ''
            }`}
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">{t('Giỏ hàng', 'Cart')}</span>
            {cartCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 inline-flex min-w-[20px] h-[20px] items-center justify-center rounded-full bg-[#E5A922] px-1 text-[10px] font-extrabold text-[#1A2820] ring-2 ring-white tabular-nums shadow-xs">
                {cartCount > 99 ? '99+' : cartCount}
              </span>
            )}
          </button>
          <button
            type="button"
            aria-label="Mở menu"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="relative md:hidden inline-flex items-center justify-center w-9 h-9 rounded-xl border border-[#D8E5DA] bg-white text-[#1A2820] hover:bg-[#EDF6F0] transition-colors cursor-pointer shrink-0"
          >
            {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            {isAdmin && adminBadgeCount > 0 && !mobileOpen && (
              <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-[#B42318] ring-2 ring-white" />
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
