import { useMemo, useState } from 'react';
import { Heart, Minus, Plus, ShoppingBag, Zap } from 'lucide-react';
import type { ServicePackage, SiteImageMap } from '../types/store';
import {
  formatDiscountPercent,
  formatVND,
  getDiscountedPrice,
  getServiceImage,
  normalizeDiscountPercent,
  sortByDiscountFirst,
  stripAdminImageNote,
} from '../lib/format';
import { SafeImage } from './SafeImage';

interface FoodAndMaterialsSectionsProps {
  services: ServicePackage[];
  siteImages: SiteImageMap;
  loading: boolean;
  mode?: 'food' | 'tools';
  savedIds?: string[];
  onToggleSave?: (serviceId: string) => void;
  onAddService: (pkg: ServicePackage, quantity: number, sourceEl?: HTMLElement | null) => void;
  onBuyNowService: (pkg: ServicePackage, quantity: number, sourceEl?: HTMLElement | null) => void;
}

export function FoodAndMaterialsSections({
  services,
  siteImages,
  loading,
  mode = 'food',
  savedIds = [],
  onToggleSave,
  onAddService,
  onBuyNowService,
}: FoodAndMaterialsSectionsProps) {
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});
  const [showSavedOnly, setShowSavedOnly] = useState(false);

  const isToolsMode = mode === 'tools';
  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);

  const allModePackages = useMemo(
    () =>
      sortByDiscountFirst(
        services.filter((s) => {
          if (!s.active) return false;
          const isTool = s.code.toUpperCase().startsWith('TOOL-');
          return isToolsMode ? isTool : s.category === 'food' && !isTool;
        })
      ),
    [services, isToolsMode]
  );

  const savedCountInMode = useMemo(
    () => allModePackages.filter((pkg) => savedSet.has(pkg.id)).length,
    [allModePackages, savedSet]
  );

  const visiblePackages = useMemo(
    () => (showSavedOnly ? allModePackages.filter((pkg) => savedSet.has(pkg.id)) : allModePackages),
    [allModePackages, savedSet, showSavedOnly]
  );

  const getQty = (id: string) => qtyMap[id] ?? 1;
  const setQty = (id: string, next: number) => {
    setQtyMap((prev) => ({
      ...prev,
      [id]: Math.max(1, Math.min(20, next)),
    }));
  };

  return (
    <>
      {/* Dedicated Food Section */}
      <section
        id={isToolsMode ? 'tools-section' : 'food-section'}
        className="scroll-mt-28 max-w-6xl mx-auto px-3.5 sm:px-6 py-10 sm:py-16 border-t border-[#D8E5DA]"
      >
        <div className="mb-6 sm:mb-8 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#1B5E37] mb-1.5">
              {isToolsMode ? 'Dụng cụ nông trại' : 'Dịch vụ thực phẩm'}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1A2820]">
              {isToolsMode ? 'Dụng cụ' : 'Food'}
            </h2>
          </div>

          {onToggleSave && (
            <button
              type="button"
              onClick={() => setShowSavedOnly((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3.5 h-9 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                showSavedOnly
                  ? 'bg-[#FEE2E2] text-[#B91C1C] border-[#FCA5A5]'
                  : 'bg-white text-[#4F6357] border-[#D8E5DA] hover:bg-[#EDF6F0] hover:text-[#1B5E37]'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${showSavedOnly || savedCountInMode > 0 ? 'fill-[#DC2626] text-[#DC2626]' : ''}`} />
              <span>Đã lưu ({savedCountInMode})</span>
            </button>
          )}
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-6">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="bg-white border border-[#D8E5DA] rounded-2xl p-4 sm:p-6 animate-pulse space-y-3"
              >
                <div className="h-3 w-20 bg-[#EDF6F0] rounded" />
                <div className="h-5 w-2/3 bg-[#EDF6F0] rounded" />
              </div>
            ))}
          </div>
        ) : visiblePackages.length === 0 ? (
          <div className="bg-white border border-[#D8E5DA] rounded-2xl p-8 text-center text-sm text-[#4F6357]">
            {showSavedOnly
              ? isToolsMode
                ? 'Bạn chưa lưu dụng cụ nào.'
                : 'Bạn chưa lưu gói Food nào.'
              : isToolsMode
              ? 'Chưa có dụng cụ nào đang mở bán.'
              : 'Chưa có gói Food nào đang mở bán.'}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-6">
            {visiblePackages.map((pkg) => {
              const qty = getQty(pkg.id);
              const inStock = pkg.inStock !== false;
              const isSaved = savedSet.has(pkg.id);
              const discountPct = normalizeDiscountPercent(pkg.discountPercent);
              const finalPrice = getDiscountedPrice(pkg.price, discountPct, pkg.discountAmount);
              const isSmallCombo =
                isToolsMode ||
                pkg.code === 'FOOD-ICE-100' ||
                pkg.code === 'FOOD-RING-100' ||
                pkg.code.includes('ICE') ||
                pkg.code.includes('RING') ||
                pkg.code.toUpperCase().startsWith('TOOL-');
              const imgSrc = getServiceImage(pkg.category, siteImages, pkg);
              return (
                <article
                  key={pkg.id}
                  className="bg-white border border-[#D8E5DA] rounded-2xl overflow-hidden flex flex-col sm:flex-row hover:border-[#2D8A52]/60 hover:shadow-[0_12px_28px_-18px_rgba(27,94,55,0.3)] transition-all min-w-0"
                >
                  <div className="relative sm:w-48 md:w-52 aspect-square bg-[#FAF7EF] shrink-0 overflow-hidden flex items-center justify-center border-b sm:border-b-0 sm:border-r border-[#E6DFD2]">
                    <SafeImage
                      src={imgSrc}
                      alt={pkg.title}
                      fallbackLabel={pkg.title}
                      className={`w-full h-full ${isSmallCombo ? 'object-contain p-2.5 sm:p-3' : 'object-cover'}`}
                    />
                    {discountPct > 0 && (
                      <span className="absolute top-2 left-2 rounded-md bg-[#B91C1C] px-1.5 py-0.5 font-price text-[11px] font-bold text-white shadow-xs">
                        -{formatDiscountPercent(discountPct)}%
                      </span>
                    )}
                    {onToggleSave && (
                      <button
                        type="button"
                        aria-label={isSaved ? `Bỏ lưu ${pkg.title}` : `Lưu ${pkg.title}`}
                        onClick={() => onToggleSave(pkg.id)}
                        className={`absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center border shadow-xs transition-colors cursor-pointer ${
                          isSaved
                            ? 'bg-[#FEE2E2] border-[#FCA5A5] text-[#DC2626]'
                            : 'bg-white/90 border-[#D8E5DA] text-[#4F6357] hover:text-[#DC2626] hover:bg-white'
                        }`}
                      >
                        <Heart className={`w-4 h-4 ${isSaved ? 'fill-[#DC2626]' : ''}`} />
                      </button>
                    )}
                    {!inStock && (
                      <span className="absolute bottom-2 right-2 rounded-md bg-[#1A2820]/85 px-1.5 py-0.5 text-[11px] font-bold text-white">
                        Hết hàng
                      </span>
                    )}
                  </div>
                  <div className="p-3 sm:p-5 flex-1 flex flex-col min-w-0">
                    {!isToolsMode && (
                      <div className="flex flex-wrap items-center gap-1 sm:gap-2 text-[11px] sm:text-xs text-[#4F6357] mb-1">
                        <span className="text-[#7C5206] font-semibold">
                          {isSmallCombo ? pkg.unitLabel : 'LV 100+'}
                        </span>
                      </div>
                    )}
                    <h3 className="text-[13px] sm:text-base font-bold text-[#1A2820] leading-snug mb-1.5 line-clamp-2">
                      {pkg.title}
                    </h3>
                    <p className="hidden sm:block text-sm text-[#4F6357] leading-relaxed mb-3">
                      {pkg.description}
                    </p>
                    {stripAdminImageNote(pkg.materialsSummary) && (
                      <p className="hidden sm:block text-xs text-[#4F6357] mb-4">
                        {stripAdminImageNote(pkg.materialsSummary)}
                      </p>
                    )}

                    <div className="mt-auto space-y-2.5 sm:space-y-3 pt-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-1 sm:gap-2">
                        <div className="flex flex-wrap items-baseline gap-1 sm:gap-2">
                          <span className="font-price text-[15px] sm:text-xl font-extrabold text-[#DC2626] dark:text-[#F87171] tabular-nums">
                            {formatVND(finalPrice)}
                          </span>
                          {discountPct > 0 && (
                            <span className="font-price text-[11px] sm:text-xs text-[#78857C] line-through tabular-nums">
                              {formatVND(pkg.price)}
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] sm:text-xs text-[#4F6357] truncate">
                          / {pkg.unitLabel}
                        </span>
                      </div>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <div className="inline-flex items-center justify-between sm:justify-start border border-[#D8E5DA] rounded-xl bg-[#FAF7EF]">
                          <button
                            type="button"
                            disabled={!inStock}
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
                            disabled={!inStock}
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
                            disabled={!inStock}
                            onClick={(e) => onAddService(pkg, qty, e.currentTarget)}
                            className={`inline-flex items-center justify-center gap-1 px-2 h-9 text-[11px] sm:text-xs font-bold rounded-xl border transition-colors whitespace-nowrap ${
                              inStock
                                ? 'bg-[#EDF6F0] text-[#1B5E37] border-[#BFD8C6] hover:bg-[#E8F3EC] cursor-pointer'
                                : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                            }`}
                          >
                            <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                            <span>{inStock ? 'Thêm giỏ' : 'Hết'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={!inStock}
                            onClick={(e) => onBuyNowService(pkg, qty, e.currentTarget)}
                            className={`inline-flex items-center justify-center gap-1 px-2 h-9 text-[11px] sm:text-xs font-bold text-white rounded-xl transition-colors whitespace-nowrap ${
                              inStock
                                ? 'bg-[#1B5E37] hover:bg-[#14482a] shadow-xs cursor-pointer'
                                : 'bg-slate-400 cursor-not-allowed'
                            }`}
                          >
                            <Zap className="w-3.5 h-3.5 shrink-0 text-[#F3CE73]" />
                            <span>{inStock ? 'Mua ngay' : 'Hết'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
