import { useMemo, useState } from 'react';
import { AlertTriangle, Coins, Minus, Power, ShoppingBag, Plus, Zap } from 'lucide-react';
import { TEMPLATE_SERVICES } from '../data/catalog';
import {
  COIN_TRADE_RULES,
  formatDiscountPercent,
  formatVND,
  getDiscountedPrice,
  getSiteImage,
  isCoinSelfWithdrawService,
  normalizeDiscountPercent,
  sortByDiscountFirst,
} from '../lib/format';
import type { ServicePackage, SiteImageMap } from '../types/store';
import { SafeImage } from './SafeImage';

interface CoinSectionProps {
  services: ServicePackage[];
  siteImages: SiteImageMap;
  coinEnabled: boolean;
  coinSelfWithdrawEnabled: boolean;
  isAdmin: boolean;
  togglingCoin: boolean;
  togglingCoinSelfWithdraw: boolean;
  onToggleCoinEnabled: () => void;
  onToggleCoinSelfWithdraw: () => void;
  onAddService: (pkg: ServicePackage, quantity: number, sourceEl?: HTMLElement | null) => void;
  onBuyNowService: (pkg: ServicePackage, quantity: number, sourceEl?: HTMLElement | null) => void;
}

export function CoinSection({
  services,
  siteImages,
  coinEnabled,
  coinSelfWithdrawEnabled,
  isAdmin,
  togglingCoin,
  togglingCoinSelfWithdraw,
  onToggleCoinEnabled,
  onToggleCoinSelfWithdraw,
  onAddService,
  onBuyNowService,
}: CoinSectionProps) {
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});

  const coinPackages = useMemo(() => {
    const live = services.filter((s) => s.active && s.category === 'coin');
    const source = live.length > 0 ? live : TEMPLATE_SERVICES.filter((s) => s.category === 'coin');
    const sorted = [...source].sort((a, b) => a.sortOrder - b.sortOrder);
    const seenCodes = new Set<string>();
    const deduped: ServicePackage[] = [];
    for (const pkg of sorted) {
      const key = (pkg.code || pkg.title).trim().toUpperCase();
      if (seenCodes.has(key)) continue;
      seenCodes.add(key);
      deduped.push(pkg);
    }
    return sortByDiscountFirst(deduped);
  }, [services]);

  const selfWithdrawPkgs = useMemo(() => {
    const liveSelf = coinPackages.filter((p) => isCoinSelfWithdrawService(p));
    if (liveSelf.length > 0) return liveSelf;
    return TEMPLATE_SERVICES.filter((s) => s.category === 'coin' && isCoinSelfWithdrawService(s));
  }, [coinPackages]);

  const regularCoinPkgs = useMemo(
    () => coinPackages.filter((p) => !isCoinSelfWithdrawService(p)),
    [coinPackages]
  );

  const lowLevelPkgs = useMemo(
    () =>
      regularCoinPkgs.filter(
        (p) => p.code.includes('40') || p.unitLabel.includes('40') || p.title.includes('40')
      ),
    [regularCoinPkgs]
  );

  const highLevelPkgs = useMemo(
    () =>
      regularCoinPkgs.filter(
        (p) => !lowLevelPkgs.some((low) => low.id === p.id)
      ),
    [regularCoinPkgs, lowLevelPkgs]
  );

  const getQty = (id: string) => qtyMap[id] ?? 1;
  const setQty = (id: string, next: number) => {
    setQtyMap((prev) => ({
      ...prev,
      [id]: Math.max(1, Math.min(20, next)),
    }));
  };

  const coinImage = getSiteImage('coin', siteImages);

  const renderGroup = (
    title: string,
    subtitle: string,
    badgeClass: string,
    borderClass: string,
    btnGradient: string,
    items: ServicePackage[]
  ) => {
    if (items.length === 0) return null;
    return (
      <div className={`rounded-2xl border bg-white overflow-hidden flex flex-col min-w-0 ${borderClass}`}>
        <div className={`px-3.5 py-3 sm:px-5 sm:py-4 border-b flex items-center justify-between gap-2 ${badgeClass}`}>
          <div className="min-w-0">
            <h3 className="font-display text-sm sm:text-lg font-bold text-[#1A2820] leading-tight">
              {title}
            </h3>
            <p className="hidden sm:block text-xs text-[#4F6357] mt-0.5">{subtitle}</p>
          </div>
          <Coins className="w-5 h-5 sm:w-6 sm:h-6 text-[#B45309] shrink-0" />
        </div>

        <div className="p-3 sm:p-5 flex-1 flex flex-col gap-3 sm:gap-4">
          {items.map((pkg) => {
            const qty = getQty(pkg.id);
            const isTenM = pkg.code.includes('10M') || pkg.title.includes('10.000.000');
            const pkgInStock = pkg.inStock !== false;
            const canBuy = coinEnabled && pkgInStock;
            const discountPct = normalizeDiscountPercent(pkg.discountPercent);
            const finalPrice = getDiscountedPrice(pkg.price, discountPct, pkg.discountAmount);
            return (
              <div
                key={pkg.id}
                className="p-3 sm:p-4 rounded-xl bg-[#FAF7EF] border border-[#EAD28F]/80 flex flex-col gap-2.5 sm:gap-3"
              >
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-start sm:justify-between gap-1 sm:gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] sm:text-xs text-[#4F6357] mb-0.5">
                      {isTenM && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[#FBF3DC] border border-[#EAD28F] text-[#7C5206] font-bold text-[10px] sm:text-[11px]">
                          TIẾT KIỆM
                        </span>
                      )}
                      {discountPct > 0 && (
                        <span className="px-1.5 py-0.5 rounded-md bg-[#B91C1C] text-white font-price font-bold text-[10px] sm:text-[11px]">
                          -{formatDiscountPercent(discountPct)}%
                        </span>
                      )}
                      {!pkgInStock && (
                        <span className="px-1.5 py-0.5 rounded-md bg-slate-200 text-slate-700 font-bold text-[10px] sm:text-[11px]">
                          Hết hàng
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-base font-bold text-[#1A2820] leading-snug">
                      {pkg.unitLabel}
                    </p>
                  </div>
                  <div className="sm:text-right">
                    <p className="font-price text-[15px] sm:text-xl font-extrabold text-[#DC2626] dark:text-[#F87171] tabular-nums">
                      {formatVND(finalPrice)}
                    </p>
                    {discountPct > 0 && (
                      <p className="font-price text-[11px] sm:text-xs text-[#78857C] line-through tabular-nums">
                        {formatVND(pkg.price)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="inline-flex items-center justify-between sm:justify-start border border-[#D8E5DA] rounded-xl bg-white">
                    <button
                      type="button"
                      disabled={!canBuy}
                      aria-label="Giảm số lượng"
                      onClick={() => setQty(pkg.id, qty - 1)}
                      className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center text-[#4F6357] hover:text-[#1A2820] disabled:opacity-40 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-7 text-center font-mono text-xs sm:text-sm font-semibold tabular-nums text-[#1A2820]">
                      {qty}
                    </span>
                    <button
                      type="button"
                      disabled={!canBuy}
                      aria-label="Tăng số lượng"
                      onClick={() => setQty(pkg.id, qty + 1)}
                      className="w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center text-[#4F6357] hover:text-[#1A2820] disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 flex-1">
                    <button
                      type="button"
                      disabled={!canBuy}
                      onClick={(e) => onAddService(pkg, qty, e.currentTarget)}
                      className={`inline-flex items-center justify-center gap-1 px-2 h-9 text-[11px] sm:text-xs font-bold rounded-xl border transition-colors whitespace-nowrap ${
                        canBuy
                          ? 'bg-[#FBF3DC] text-[#7C5206] border-[#EAD28F] hover:bg-[#FEF3C7] cursor-pointer'
                          : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                      }`}
                    >
                      <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                      <span>{!coinEnabled ? 'OFF' : !pkgInStock ? 'Hết' : 'Thêm giỏ'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!canBuy}
                      onClick={(e) => onBuyNowService(pkg, qty, e.currentTarget)}
                      className={`inline-flex items-center justify-center gap-1 px-2 h-9 text-[11px] sm:text-xs font-bold text-white rounded-xl transition-colors whitespace-nowrap ${
                        canBuy
                          ? `${btnGradient} shadow-xs cursor-pointer`
                          : 'bg-[#9CA3AF] cursor-not-allowed'
                      }`}
                    >
                      <Zap className="w-3.5 h-3.5 shrink-0 text-[#F3CE73]" />
                      <span className="font-price truncate">
                        {!coinEnabled ? 'OFF' : !pkgInStock ? 'Hết' : 'Mua ngay'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <section
      id="coin-section"
      className="scroll-mt-28 max-w-6xl mx-auto px-3.5 sm:px-6 py-10 sm:py-16 border-t border-[#D8E5DA]"
    >
      {/* Header + Admin ON/OFF Switch */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-semibold text-[#7C5206] mb-1.5">Dịch vụ bơm xu Hay Day</p>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1A2820]">
              Coin (Xu)
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border ${
                coinEnabled
                  ? 'bg-[#EDF6F0] text-[#1B5E37] border-[#BFD8C6]'
                  : 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  coinEnabled ? 'bg-[#2D8A52]' : 'bg-[#B42318]'
                }`}
                aria-hidden="true"
              />
              <span>{coinEnabled ? 'Đang mở (ON)' : 'Tạm nghỉ (OFF)'}</span>
            </span>
          </div>
        </div>

        {isAdmin && (
          <button
            type="button"
            disabled={togglingCoin}
            onClick={onToggleCoinEnabled}
            className={`inline-flex items-center gap-1.5 px-4 h-10 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
              coinEnabled
                ? 'bg-white text-[#991B1B] border-[#FECACA] hover:bg-[#FEE2E2]'
                : 'bg-[#1B5E37] text-white border-[#1B5E37] hover:bg-[#14482a]'
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            <span>
              {togglingCoin
                ? 'Đang lưu...'
                : coinEnabled
                ? 'Tắt mục Xu (OFF)'
                : 'Bật mục Xu (ON)'}
            </span>
          </button>
        )}
      </div>

      {!coinEnabled && (
        <div className="mb-6 p-4 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#991B1B] font-medium">
          Mục <strong>Coin (Xu)</strong> hiện đang tạm nghỉ (OFF). Khách hàng vui lòng quay lại sau hoặc liên hệ Zalo để được hỗ trợ khi mở lại.
        </div>
      )}

      {/* Visual + Transaction Rules Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 mb-6 sm:mb-8">
        <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-[#EAD28F] bg-gradient-to-br from-[#FBF3DC] to-[#FEF3C7] min-h-[180px] flex items-center justify-center">
          {coinImage ? (
            <SafeImage
              src={coinImage}
              alt="Dịch vụ bán Coin (Xu) Hay Day"
              fallbackLabel="Coin (Xu) Hay Day"
              className="w-full h-full object-cover aspect-[16/9]"
            />
          ) : (
            <div className="p-6 text-center space-y-2">
              <div className="w-16 h-16 mx-auto rounded-full bg-white ring-2 ring-[#E5A922]/60 shadow-sm overflow-hidden flex items-center justify-center">
                <img
                  src="/assets/aistudio/images_3977011b.jpg"
                  alt="Coin (Xu) Hay Day"
                  className="w-full h-full object-contain scale-105"
                />
              </div>
              <p className="font-display text-xl font-bold text-[#7C5206]">
                Bơm Coin (Xu) Nhanh
              </p>
              <p className="text-xs font-semibold text-[#B45309]">
                Hỗ trợ Level 40 trở lên · Giao liên tục không nghỉ
              </p>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 p-4 sm:p-5 rounded-2xl bg-[#FAF7EF] border border-[#EAD28F] flex flex-col justify-center gap-3 text-sm">
          <div className="flex items-start gap-2.5 text-[#7C5206]">
            <Coins className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
            <p className="font-bold">{COIN_TRADE_RULES.barnRequirement}</p>
          </div>
          <p className="text-[#1A2820] leading-relaxed">{COIN_TRADE_RULES.method}</p>
          <div className="flex items-start gap-2 p-3 rounded-xl bg-[#FEF2F2] border border-[#FCA5A5] text-[#991B1B] text-xs sm:text-sm font-bold">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{COIN_TRADE_RULES.strictWarning}</span>
          </div>
        </div>
      </div>

      {/* Pricing Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-6">
        {renderGroup(
          'Level 40 - 58',
          'Bảng giá xu cho nông trại từ Level 40 đến 58',
          'bg-gradient-to-r from-[#FBF3DC] to-[#FAF7EF] border-[#EAD28F]',
          'border-[#EAD28F]',
          'bg-[#1B5E37] hover:bg-[#14482a]',
          lowLevelPkgs
        )}
        {renderGroup(
          'Level 59 trở lên',
          'Giá ưu đãi hơn cho nông trại từ Level 59+',
          'bg-gradient-to-r from-[#EDF6F0] to-[#FBF3DC] border-[#BFD8C6]',
          'border-[#BFD8C6]',
          'bg-[#1B5E37] hover:bg-[#14482a]',
          highLevelPkgs
        )}
      </div>

      {/* Dedicated Self-Withdraw Coin Section with independent ON/OFF */}
      <div className="mt-8 rounded-2xl border-[1.5px] border-[#F59E0B]/70 dark:border-[#92621A] bg-white dark:bg-[#162628] overflow-hidden shadow-[0_12px_28px_-16px_rgba(180,83,9,0.28)]">
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 bg-gradient-to-r from-[#FEF3C7] via-[#FBF3DC] to-[#EDF6F0] dark:from-[#2B291C] dark:via-[#222B24] dark:to-[#1A352F] border-b border-[#EAD28F] dark:border-[#5C4E26] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="font-display text-lg sm:text-xl font-extrabold text-[#1A2820] dark:text-[#EBF2EE]">
                Coin – Khách tự rút
              </h3>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg text-[11px] font-bold border ${
                  coinSelfWithdrawEnabled
                    ? 'bg-[#EDF6F0] text-[#1B5E37] border-[#BFD8C6]'
                    : 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    coinSelfWithdrawEnabled ? 'bg-[#2D8A52]' : 'bg-[#B42318]'
                  }`}
                  aria-hidden="true"
                />
                <span>{coinSelfWithdrawEnabled ? 'Đang mở (ON)' : 'Tạm nghỉ (OFF)'}</span>
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[#4F6357] dark:text-[#C5D6D1] mt-1 leading-relaxed">
              Hình thức: Shop giao acc Lv59+ có sẵn xu. Khách tự rút xu về acc của mình trong thời hạn quy định. Sau khi rút đủ số xu đã mua, shop thu hồi acc.
            </p>
          </div>

          {isAdmin && (
            <button
              type="button"
              disabled={togglingCoinSelfWithdraw}
              onClick={onToggleCoinSelfWithdraw}
              className={`inline-flex items-center gap-1.5 px-3.5 h-9 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
                coinSelfWithdrawEnabled
                  ? 'bg-white text-[#991B1B] border-[#FECACA] hover:bg-[#FEE2E2]'
                  : 'bg-[#1B5E37] text-white border-[#1B5E37] hover:bg-[#14482a]'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              <span>
                {togglingCoinSelfWithdraw
                  ? 'Đang lưu...'
                  : coinSelfWithdrawEnabled
                  ? 'Tắt tự rút (OFF)'
                  : 'Bật tự rút (ON)'}
              </span>
            </button>
          )}
        </div>

        <div className="p-4 sm:p-5">
          {!coinSelfWithdrawEnabled && (
            <div className="mb-4 p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs sm:text-sm text-[#991B1B] font-medium">
              Danh mục <strong>Coin – Khách tự rút</strong> hiện đang tạm tắt (OFF). Khách hàng không thể đặt mua gói này cho đến khi shop mở lại.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-5">
            {selfWithdrawPkgs.map((pkg) => {
              const qty = getQty(pkg.id);
              const pkgInStock = pkg.inStock !== false;
              const canBuy = coinSelfWithdrawEnabled && pkgInStock;
              const discountPct = normalizeDiscountPercent(pkg.discountPercent);
              const finalPrice = getDiscountedPrice(pkg.price, discountPct, pkg.discountAmount);
              return (
                <div
                  key={pkg.id}
                  className="p-4 rounded-xl bg-[#FAF7EF] dark:bg-[#1C2F32] border border-[#EAD28F] dark:border-[#5C4E26] flex flex-col gap-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="px-2 py-0.5 rounded-md bg-[#FBF3DC] border border-[#EAD28F] text-[#7C5206] font-bold text-[10px] sm:text-[11px]">
                          Acc Lv59+ có sẵn xu
                        </span>
                        {discountPct > 0 && (
                          <span className="px-1.5 py-0.5 rounded-md bg-[#B91C1C] text-white font-price font-bold text-[10px] sm:text-[11px]">
                            -{formatDiscountPercent(discountPct)}%
                          </span>
                        )}
                        {!pkgInStock && (
                          <span className="px-1.5 py-0.5 rounded-md bg-slate-200 text-slate-700 font-bold text-[10px] sm:text-[11px]">
                            Hết hàng
                          </span>
                        )}
                      </div>
                      <p className="text-sm sm:text-base font-extrabold text-[#1A2820] dark:text-[#EBF2EE] leading-snug">
                        {pkg.title}
                      </p>
                      <p className="text-xs text-[#4F6357] dark:text-[#ADC2BC] mt-0.5">
                        Thời hạn rút: <strong className="text-[#1B5E37] dark:text-[#63CF92]">{pkg.unitLabel}</strong>
                      </p>
                    </div>
                    <div className="sm:text-right">
                      <p className="font-price text-lg sm:text-2xl font-extrabold text-[#DC2626] dark:text-[#F87171] tabular-nums">
                        {formatVND(finalPrice)}
                      </p>
                      {discountPct > 0 && (
                        <p className="font-price text-xs text-[#78857C] line-through tabular-nums">
                          {formatVND(pkg.price)}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 mt-auto">
                    <div className="inline-flex items-center justify-between sm:justify-start border border-[#D8E5DA] rounded-xl bg-white">
                      <button
                        type="button"
                        disabled={!canBuy}
                        aria-label="Giảm số lượng"
                        onClick={() => setQty(pkg.id, qty - 1)}
                        className="w-9 h-9 flex items-center justify-center text-[#4F6357] hover:text-[#1A2820] disabled:opacity-40 cursor-pointer"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-7 text-center font-mono text-xs sm:text-sm font-semibold tabular-nums text-[#1A2820]">
                        {qty}
                      </span>
                      <button
                        type="button"
                        disabled={!canBuy}
                        aria-label="Tăng số lượng"
                        onClick={() => setQty(pkg.id, qty + 1)}
                        className="w-9 h-9 flex items-center justify-center text-[#4F6357] hover:text-[#1A2820] disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 flex-1">
                      <button
                        type="button"
                        disabled={!canBuy}
                        onClick={(e) => onAddService(pkg, qty, e.currentTarget)}
                        className={`inline-flex items-center justify-center gap-1 px-2 h-9 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap ${
                          canBuy
                            ? 'bg-[#FBF3DC] text-[#7C5206] border-[#EAD28F] hover:bg-[#FEF3C7] cursor-pointer'
                            : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                        }`}
                      >
                        <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                        <span>{!coinSelfWithdrawEnabled ? 'OFF' : !pkgInStock ? 'Hết' : 'Thêm giỏ'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={!canBuy}
                        onClick={(e) => onBuyNowService(pkg, qty, e.currentTarget)}
                        className={`inline-flex items-center justify-center gap-1 px-2 h-9 text-xs font-bold text-white rounded-xl transition-colors whitespace-nowrap ${
                          canBuy
                            ? 'bg-[#1B5E37] hover:bg-[#14482a] shadow-xs cursor-pointer'
                            : 'bg-[#9CA3AF] cursor-not-allowed'
                        }`}
                      >
                        <Zap className="w-3.5 h-3.5 shrink-0 text-[#F3CE73]" />
                        <span>{!coinSelfWithdrawEnabled ? 'OFF' : !pkgInStock ? 'Hết' : 'Mua ngay'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
