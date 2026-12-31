import { useMemo, useState } from 'react';
import { AlertTriangle, Coins, Minus, Power, ShoppingBag, Plus, Zap } from 'lucide-react';
import { TEMPLATE_SERVICES } from '../data/catalog';
import { COIN_TRADE_RULES, formatVND, getDiscountedPrice, getSiteImage, sortByDiscountFirst } from '../lib/format';
import type { ServicePackage, SiteImageMap } from '../types/store';
import { SafeImage } from './SafeImage';

interface CoinSectionProps {
  services: ServicePackage[];
  siteImages: SiteImageMap;
  coinEnabled: boolean;
  isAdmin: boolean;
  togglingCoin: boolean;
  onToggleCoinEnabled: () => void;
  onAddService: (pkg: ServicePackage, quantity: number, sourceEl?: HTMLElement | null) => void;
  onBuyNowService: (pkg: ServicePackage, quantity: number, sourceEl?: HTMLElement | null) => void;
}

export function CoinSection({
  services,
  siteImages,
  coinEnabled,
  isAdmin,
  togglingCoin,
  onToggleCoinEnabled,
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

  const lowLevelPkgs = useMemo(
    () =>
      coinPackages.filter(
        (p) => p.code.includes('40') || p.unitLabel.includes('40') || p.title.includes('40')
      ),
    [coinPackages]
  );

  const highLevelPkgs = useMemo(
    () =>
      coinPackages.filter(
        (p) => !lowLevelPkgs.some((low) => low.id === p.id)
      ),
    [coinPackages, lowLevelPkgs]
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
      <div className={`rounded-xl sm:rounded-2xl border bg-white overflow-hidden flex flex-col min-w-0 ${borderClass}`}>
        <div className={`px-3 py-2.5 sm:px-5 sm:py-4 border-b flex items-center justify-between gap-2 ${badgeClass}`}>
          <div className="min-w-0">
            <h3 className="font-display text-sm sm:text-lg font-bold text-[#18241C] leading-tight">
              {title}
            </h3>
            <p className="hidden sm:block text-xs text-[#526056] mt-0.5">{subtitle}</p>
          </div>
          <Coins className="w-4 h-4 sm:w-6 sm:h-6 text-[#D97706] shrink-0" />
        </div>

        <div className="p-2.5 sm:p-5 flex-1 flex flex-col gap-2.5 sm:gap-4">
          {items.map((pkg) => {
            const qty = getQty(pkg.id);
            const isTenM = pkg.code.includes('10M') || pkg.title.includes('10.000.000');
            const pkgInStock = pkg.inStock !== false;
            const canBuy = coinEnabled && pkgInStock;
            const discountPct = Math.max(0, Math.min(90, Math.round(pkg.discountPercent ?? 0)));
            const finalPrice = getDiscountedPrice(pkg.price, discountPct);
            return (
              <div
                key={pkg.id}
                className="p-2.5 sm:p-4 rounded-lg sm:rounded-xl bg-[#FFFDF5] border border-[#FDE68A]/80 flex flex-col gap-2 sm:gap-3"
              >
                <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-start sm:justify-between gap-1 sm:gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1 text-[10px] sm:text-xs text-[#526056] mb-0.5">
                      {isTenM && (
                        <span className="px-1 py-0.5 rounded bg-[#FEF3C7] text-[#B45309] font-bold text-[8px] sm:text-[10px]">
                          TIẾT KIỆM
                        </span>
                      )}
                      {discountPct > 0 && (
                        <span className="px-1 py-0.5 rounded bg-rose-600 text-white font-price font-bold text-[8px] sm:text-[10px]">
                          -{discountPct}%
                        </span>
                      )}
                      {!pkgInStock && (
                        <span className="px-1 py-0.5 rounded bg-slate-200 text-slate-700 font-bold text-[8px] sm:text-[10px]">
                          Hết hàng
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] sm:text-base font-semibold text-[#18241C] leading-snug">
                      {pkg.unitLabel}
                    </p>
                  </div>
                  <div className="sm:text-right">
                    <p className="font-price text-sm sm:text-xl font-extrabold text-[#C2410C] tabular-nums">
                      {formatVND(finalPrice)}
                    </p>
                    {discountPct > 0 && (
                      <p className="font-price text-[10px] sm:text-xs text-[#78857C] line-through tabular-nums">
                        {formatVND(pkg.price)}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 sm:gap-2">
                  <div className="inline-flex items-center justify-between sm:justify-start border border-[#E2E6DF] rounded-lg bg-white">
                    <button
                      type="button"
                      disabled={!canBuy}
                      aria-label="Giảm số lượng"
                      onClick={() => setQty(pkg.id, qty - 1)}
                      className="w-8 h-7 sm:w-9 sm:h-9 flex items-center justify-center text-[#526056] hover:text-[#18241C] disabled:opacity-40 cursor-pointer"
                    >
                      <Minus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    </button>
                    <span className="w-6 sm:w-7 text-center font-mono text-xs sm:text-sm font-semibold tabular-nums text-[#18241C]">
                      {qty}
                    </span>
                    <button
                      type="button"
                      disabled={!canBuy}
                      aria-label="Tăng số lượng"
                      onClick={() => setQty(pkg.id, qty + 1)}
                      className="w-8 h-7 sm:w-9 sm:h-9 flex items-center justify-center text-[#526056] hover:text-[#18241C] disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 flex-1">
                    <button
                      type="button"
                      disabled={!canBuy}
                      onClick={(e) => onAddService(pkg, qty, e.currentTarget)}
                      className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 sm:py-2 text-[10px] sm:text-xs font-bold rounded-lg sm:rounded-xl border transition-all whitespace-nowrap ${
                        canBuy
                          ? 'bg-[#FFFBEB] text-[#92400E] border-[#F59E0B]/50 hover:bg-[#FEF3C7] cursor-pointer'
                          : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                      }`}
                    >
                      <ShoppingBag className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                      <span>{!coinEnabled ? 'OFF' : !pkgInStock ? 'Hết' : 'Thêm giỏ'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={!canBuy}
                      onClick={(e) => onBuyNowService(pkg, qty, e.currentTarget)}
                      className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 sm:py-2 text-[10px] sm:text-xs font-bold text-white rounded-lg sm:rounded-xl transition-all whitespace-nowrap ${
                        canBuy
                          ? `bg-gradient-to-r ${btnGradient} hover:opacity-95 shadow-xs cursor-pointer`
                          : 'bg-[#9CA3AF] cursor-not-allowed'
                      }`}
                    >
                      <Zap className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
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
      className="scroll-mt-28 max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 border-t border-[#E2E6DF]"
    >
      {/* Header + Admin ON/OFF Switch */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-semibold text-[#B45309] mb-2">Dịch vụ bơm xu Hay Day</p>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#18241C]">
              Coin (Xu)
            </h2>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border ${
                coinEnabled
                  ? 'bg-[#DCFCE7] text-[#14532D] border-[#16A34A]/30'
                  : 'bg-[#FEE2E2] text-[#991B1B] border-[#DC2626]/25'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  coinEnabled ? 'bg-[#16A34A]' : 'bg-[#DC2626]'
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
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
              coinEnabled
                ? 'bg-white text-[#991B1B] border-[#DC2626]/30 hover:bg-[#FEE2E2]'
                : 'bg-[#1E6B43] text-white border-[#1E6B43] hover:bg-[#175535]'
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
        <div className="mb-6 p-4 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-sm text-[#991B1B] font-medium">
          Mục <strong>Coin (Xu)</strong> hiện đang tạm nghỉ (OFF). Khách hàng vui lòng quay lại sau hoặc liên hệ Zalo để được hỗ trợ khi mở lại.
        </div>
      )}

      {/* Visual + Transaction Rules Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-8">
        <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-[#FDE68A] bg-gradient-to-br from-[#FEF3C7] via-[#FDE68A]/70 to-[#FDBA74]/60 min-h-[180px] flex items-center justify-center">
          {coinImage ? (
            <SafeImage
              src={coinImage}
              alt="Dịch vụ bán Coin (Xu) Hay Day"
              fallbackLabel="Coin (Xu) Hay Day"
              className="w-full h-full object-cover aspect-[16/9]"
            />
          ) : (
            <div className="p-6 text-center space-y-2">
              <div className="w-16 h-16 mx-auto rounded-full bg-white ring-2 ring-amber-300 shadow-md overflow-hidden flex items-center justify-center">
                <img
                  src="/assets/aistudio/images_3977011b.jpg"
                  alt="Coin (Xu) Hay Day"
                  className="w-full h-full object-contain scale-105"
                />
              </div>
              <p className="font-display text-xl font-bold text-[#78350F]">
                Bơm Coin (Xu) Nhanh
              </p>
              <p className="text-xs font-semibold text-[#92400E]">
                Hỗ trợ Level 40 trở lên · Giao liên tục không nghỉ
              </p>
            </div>
          )}
        </div>

        <div className="lg:col-span-7 p-5 rounded-2xl bg-gradient-to-br from-[#FFFBEB] to-[#FFF7ED] border border-[#FCD34D]/80 flex flex-col justify-center gap-3 text-sm">
          <div className="flex items-start gap-2.5 text-[#78350F]">
            <Coins className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5" />
            <p className="font-bold">{COIN_TRADE_RULES.barnRequirement}</p>
          </div>
          <p className="text-[#451A03] leading-relaxed">{COIN_TRADE_RULES.method}</p>
          <div className="flex items-start gap-2 p-3 rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] text-[#991B1B] text-xs sm:text-sm font-bold">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{COIN_TRADE_RULES.strictWarning}</span>
          </div>
        </div>
      </div>

      {/* Pricing Cards */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-6">
        {renderGroup(
          'Level 40 - 58',
          'Bảng giá xu cho nông trại từ Level 40 đến 58',
          'bg-gradient-to-r from-[#FEF3C7] to-[#FFEDD5] border-[#FDE68A]',
          'border-[#FDE68A]',
          'from-[#D97706] to-[#EA580C]',
          lowLevelPkgs
        )}
        {renderGroup(
          'Level 59 trở lên',
          'Giá ưu đãi hơn cho nông trại từ Level 59+',
          'bg-gradient-to-r from-[#DCFCE7] to-[#FEF3C7] border-[#BBF7D0]',
          'border-[#BBF7D0]',
          'from-[#16A34A] to-[#0D9488]',
          highLevelPkgs
        )}
      </div>
    </section>
  );
}
