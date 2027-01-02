import { useMemo, useState } from 'react';
import { Cog, Heart, Minus, Plus, ShoppingBag, Sparkles, Zap } from 'lucide-react';
import {
  DEFAULT_PRODUCTION_MACHINES,
  MACHINE_GROUP_META,
  MIXED_FOOD_MACHINE_ID,
  resolveServiceMachineId,
} from '../data/machines';
import type { ProductionMachine, ServicePackage, SiteImageMap } from '../types/store';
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
  machines?: ProductionMachine[];
  serviceMachineMap?: Record<string, string>;
  loading: boolean;
  mode?: 'food' | 'tools';
  savedIds?: string[];
  onToggleSave?: (serviceId: string) => void;
  onAddService: (pkg: ServicePackage, quantity: number, sourceEl?: HTMLElement | null) => void;
  onBuyNowService: (pkg: ServicePackage, quantity: number, sourceEl?: HTMLElement | null) => void;
}

function sortInStockFirst(list: ServicePackage[]): ServicePackage[] {
  const inStock = sortByDiscountFirst(list.filter((s) => s.inStock !== false));
  const outOfStock = sortByDiscountFirst(list.filter((s) => s.inStock === false));
  return [...inStock, ...outOfStock];
}

export function FoodAndMaterialsSections({
  services,
  siteImages,
  machines = DEFAULT_PRODUCTION_MACHINES,
  serviceMachineMap = {},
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

  const allModePackages = useMemo(() => {
    const filtered = services.filter((s) => {
      if (!s.active) return false;
      const isTool = s.code.toUpperCase().startsWith('TOOL-');
      return isToolsMode ? isTool : s.category === 'food' && !isTool;
    });
    return sortInStockFirst(filtered);
  }, [services, isToolsMode]);

  const savedCountInMode = useMemo(
    () => allModePackages.filter((pkg) => savedSet.has(pkg.id)).length,
    [allModePackages, savedSet]
  );

  const visiblePackages = useMemo(
    () => (showSavedOnly ? allModePackages.filter((pkg) => savedSet.has(pkg.id)) : allModePackages),
    [allModePackages, savedSet, showSavedOnly]
  );

  const foodGroups = useMemo(() => {
    if (isToolsMode) return null;
    const machineMap = new Map<string, ProductionMachine>();
    for (const m of machines) machineMap.set(m.id, m);

    const mixed: ServicePackage[] = [];
    const byMachine = new Map<string, ServicePackage[]>();
    const other: ServicePackage[] = [];

    for (const pkg of visiblePackages) {
      const mid = resolveServiceMachineId(pkg, serviceMachineMap);
      if (mid === MIXED_FOOD_MACHINE_ID) {
        mixed.push(pkg);
      } else if (mid && machineMap.has(mid)) {
        const list = byMachine.get(mid) ?? [];
        list.push(pkg);
        byMachine.set(mid, list);
      } else {
        other.push(pkg);
      }
    }

    // Only include machines that have at least 1 active shop product, sorted ascending by unlock level
    const machineSections: Array<{
      machine: ProductionMachine;
      packages: ServicePackage[];
    }> = [];
    for (const m of machines) {
      const list = byMachine.get(m.id);
      if (list && list.length > 0) {
        machineSections.push({
          machine: m,
          packages: sortInStockFirst(list),
        });
      }
    }
    machineSections.sort((a, b) => {
      const lvA = a.machine.unlockLevel ?? Number.MAX_SAFE_INTEGER;
      const lvB = b.machine.unlockLevel ?? Number.MAX_SAFE_INTEGER;
      if (lvA !== lvB) return lvA - lvB;
      return a.machine.nameVi.localeCompare(b.machine.nameVi, 'vi');
    });

    return {
      mixed: sortInStockFirst(mixed),
      machineSections,
      other: sortInStockFirst(other),
    };
  }, [isToolsMode, machines, serviceMachineMap, visiblePackages]);

  const getQty = (id: string) => qtyMap[id] ?? 1;
  const setQty = (id: string, next: number) => {
    setQtyMap((prev) => ({
      ...prev,
      [id]: Math.max(1, Math.min(20, next)),
    }));
  };

  const renderCardGrid = (packages: ServicePackage[]) => (
    <div
      className={
        isToolsMode
          ? 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4'
          : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3'
      }
    >
      {packages.map((pkg) => {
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
            className="bg-white border border-[#D8E5DA] rounded-2xl overflow-hidden flex flex-col hover:border-[#2D8A52]/60 hover:shadow-[0_10px_24px_-16px_rgba(27,94,55,0.3)] transition-all min-w-0"
          >
            <div className="relative w-full bg-[#FAF7EF] shrink-0 flex items-center justify-center border-b border-[#E6DFD2] p-2.5 sm:p-3">
              <div className="relative aspect-square w-full max-w-[120px] sm:max-w-[132px] rounded-xl overflow-hidden flex items-center justify-center">
                <SafeImage
                  src={imgSrc}
                  alt={pkg.title}
                  fallbackLabel={pkg.title}
                  className={`w-full h-full ${isSmallCombo ? 'object-contain p-1.5' : 'object-cover'} ${
                    !inStock ? 'grayscale brightness-75' : ''
                  }`}
                />
                {!inStock && (
                  <div className="pointer-events-none absolute inset-0 bg-[#1F2937]/50 backdrop-blur-[1px] flex items-center justify-center p-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-[#111827]/85 border border-white/40 text-white text-[10px] font-extrabold tracking-wide uppercase shadow-md text-center leading-tight">
                      ĐÃ BÁN HẾT
                    </span>
                  </div>
                )}
              </div>
              {discountPct > 0 && (
                <span className="absolute top-1.5 left-1.5 rounded-md bg-[#B91C1C] px-1.5 py-0.5 font-price text-[10px] font-bold text-white shadow-xs">
                  -{formatDiscountPercent(discountPct)}%
                </span>
              )}
              {onToggleSave && (
                <button
                  type="button"
                  aria-label={isSaved ? `Bỏ lưu ${pkg.title}` : `Lưu ${pkg.title}`}
                  onClick={() => onToggleSave(pkg.id)}
                  className={`absolute top-1.5 right-1.5 w-7 h-7 rounded-full flex items-center justify-center border shadow-xs transition-colors cursor-pointer ${
                    isSaved
                      ? 'bg-[#FEE2E2] border-[#FCA5A5] text-[#DC2626]'
                      : 'bg-white/90 border-[#D8E5DA] text-[#4F6357] hover:text-[#DC2626] hover:bg-white'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-[#DC2626]' : ''}`} />
                </button>
              )}
            </div>
            <div className={`${isToolsMode ? 'p-2.5 sm:p-3.5' : 'p-2 sm:p-2.5'} flex-1 flex flex-col min-w-0`}>
              <h3
                className={`${
                  isToolsMode ? 'text-[13px] sm:text-[15px]' : 'text-[12px] sm:text-[13px]'
                } font-bold text-[#1A2820] leading-snug mb-1 line-clamp-2`}
              >
                {pkg.title}
              </h3>
              {stripAdminImageNote(pkg.materialsSummary) && (
                <p
                  className={`hidden sm:block ${
                    isToolsMode ? 'text-[11px] mb-2' : 'text-[10px] mb-1.5'
                  } text-[#4F6357] line-clamp-1`}
                >
                  {stripAdminImageNote(pkg.materialsSummary)}
                </p>
              )}

              <div className={`mt-auto ${isToolsMode ? 'space-y-2 pt-1' : 'space-y-1.5 pt-0.5'}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-1">
                  <div className="flex flex-wrap items-baseline gap-1">
                    <span
                      className={`font-price ${
                        isToolsMode ? 'text-[15px] sm:text-lg' : 'text-[14px] sm:text-[15px]'
                      } font-extrabold text-[#DC2626] dark:text-[#F87171] tabular-nums`}
                    >
                      {formatVND(finalPrice)}
                    </span>
                    {discountPct > 0 && (
                      <span className="font-price text-[10px] text-[#78857C] line-through tabular-nums">
                        {formatVND(pkg.price)}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] text-[#4F6357] truncate">
                    / {pkg.unitLabel}
                  </span>
                </div>

                <div
                  className={`flex items-center justify-between border border-[#D8E5DA] rounded-lg bg-[#FAF7EF] ${
                    isToolsMode ? 'h-8' : 'h-7'
                  }`}
                >
                  <button
                    type="button"
                    disabled={!inStock}
                    aria-label="Giảm số lượng"
                    onClick={() => setQty(pkg.id, qty - 1)}
                    className={`${
                      isToolsMode ? 'w-8' : 'w-7'
                    } h-full flex items-center justify-center text-[#4F6357] hover:text-[#1A2820] disabled:opacity-40 cursor-pointer`}
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="text-center font-mono text-[11px] font-semibold tabular-nums text-[#1A2820]">
                    {qty}
                  </span>
                  <button
                    type="button"
                    disabled={!inStock}
                    aria-label="Tăng số lượng"
                    onClick={() => setQty(pkg.id, qty + 1)}
                    className={`${
                      isToolsMode ? 'w-8' : 'w-7'
                    } h-full flex items-center justify-center text-[#4F6357] hover:text-[#1A2820] disabled:opacity-40 cursor-pointer`}
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    disabled={!inStock}
                    onClick={(e) => onAddService(pkg, qty, e.currentTarget)}
                    className={`inline-flex items-center justify-center gap-1 px-1 ${
                      isToolsMode ? 'h-8 sm:h-9 text-[11px] sm:text-xs' : 'h-7 sm:h-8 text-[10px] sm:text-[11px]'
                    } font-bold rounded-lg border transition-colors whitespace-nowrap ${
                      inStock
                        ? 'bg-[#EDF6F0] text-[#1B5E37] border-[#BFD8C6] hover:bg-[#E8F3EC] cursor-pointer'
                        : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                    }`}
                  >
                    <ShoppingBag className="w-3 h-3 shrink-0" />
                    <span>{inStock ? 'Thêm giỏ' : 'Hết'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={!inStock}
                    onClick={(e) => onBuyNowService(pkg, qty, e.currentTarget)}
                    className={`inline-flex items-center justify-center gap-1 px-1 ${
                      isToolsMode ? 'h-8 sm:h-9 text-[11px] sm:text-xs' : 'h-7 sm:h-8 text-[10px] sm:text-[11px]'
                    } font-bold text-white rounded-lg transition-colors whitespace-nowrap ${
                      inStock
                        ? 'bg-[#1B5E37] hover:bg-[#14482a] shadow-xs cursor-pointer'
                        : 'bg-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <Zap className="w-3 h-3 shrink-0 text-[#F3CE73]" />
                    <span>{inStock ? 'Mua ngay' : 'Hết'}</span>
                  </button>
                </div>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );

  return (
    <section
      id={isToolsMode ? 'tools-section' : 'food-section'}
      className="scroll-mt-28 max-w-6xl mx-auto px-3.5 sm:px-6 py-10 sm:py-14 border-t border-[#D8E5DA]"
    >
      <div className="mb-5 sm:mb-7 flex flex-wrap items-end justify-between gap-3">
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
            <Heart
              className={`w-3.5 h-3.5 ${
                showSavedOnly || savedCountInMode > 0 ? 'fill-[#DC2626] text-[#DC2626]' : ''
              }`}
            />
            <span>Đã lưu ({savedCountInMode})</span>
          </button>
        )}
      </div>

      {loading ? (
        <div
          className={
            isToolsMode
              ? 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4'
              : 'grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3'
          }
        >
          {(isToolsMode ? [1, 2, 3, 4] : [1, 2, 3, 4, 5]).map((i) => (
            <div
              key={i}
              className="bg-white border border-[#D8E5DA] rounded-2xl p-3 sm:p-4 animate-pulse space-y-2.5"
            >
              <div className="aspect-square w-full max-w-[120px] sm:max-w-[132px] mx-auto bg-[#EDF6F0] rounded-xl" />
              <div className="h-4 w-2/3 bg-[#EDF6F0] rounded" />
              <div className="h-8 w-full bg-[#EDF6F0] rounded" />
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
      ) : isToolsMode || !foodGroups ? (
        renderCardGrid(visiblePackages)
      ) : (
        <div className="space-y-8">
          {/* 1. Food lộn xộn — ALWAYS FIRST at the top of Food page */}
          {foodGroups.mixed.length > 0 && (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#EAD28F]">
                <div className="flex items-center gap-2.5">
                  <span className="w-10 h-10 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] flex items-center justify-center shrink-0">
                    <Sparkles className="w-5 h-5 text-[#B45309]" />
                  </span>
                  <div>
                    <h3 className="text-base sm:text-lg font-extrabold text-[#1A2820] leading-tight">
                      Food lộn xộn
                    </h3>
                    <p className="text-[11px] sm:text-xs text-[#786135]">
                      Gói tổng hợp nhiều món chế biến sẵn
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-[#FEF3C7] text-[#92400E] border border-[#FDE68A] text-[11px] font-bold">
                  {foodGroups.mixed.length} gói
                </span>
              </div>
              {renderCardGrid(foodGroups.mixed)}
            </div>
          )}

          {/* 2. Grouped by Production Machine — ONLY machines with >= 1 active shop product */}
          {foodGroups.machineSections.map(({ machine, packages }) => {
            const meta = MACHINE_GROUP_META[machine.group];
            return (
              <div key={machine.id} className="space-y-3.5">
                <div className={`flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b ${meta.headerClass.replace(/bg-\S+/g, '').trim() || 'border-[#D8E5DA]'}`}>
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border border-[#D8E5DA] bg-[#FAF7EF] overflow-hidden shrink-0 flex items-center justify-center shadow-xs">
                      {machine.imageUrl ? (
                        <SafeImage
                          src={machine.imageUrl}
                          alt={machine.nameVi}
                          className="w-full h-full object-contain p-1.5"
                        />
                      ) : (
                        <Cog className={`w-7 h-7 sm:w-8 sm:h-8 ${meta.accentTextClass}`} />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="text-base sm:text-lg font-extrabold text-[#1A2820] leading-tight">
                          {machine.nameVi}
                        </h3>
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-bold ${meta.badgeClass}`}
                        >
                          {meta.shortLabel}
                        </span>
                      </div>
                      <p className="text-[11px] sm:text-xs text-[#4F6357] truncate">
                        {machine.nameEn}
                        {machine.unlockLevel ? ` · Mở khóa Lv ${machine.unlockLevel}` : ''}
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-white text-[#1A2820] border border-[#D8E5DA] text-[11px] font-bold shrink-0">
                    {packages.length} sản phẩm
                  </span>
                </div>
                {renderCardGrid(packages)}
              </div>
            );
          })}

          {/* 3. Unassigned fallback (only visible if any product isn't linked yet) */}
          {foodGroups.other.length > 0 && (
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#D8E5DA]">
                <h3 className="text-base sm:text-lg font-extrabold text-[#1A2820]">
                  Sản phẩm Food khác
                </h3>
                <span className="px-2.5 py-1 rounded-lg bg-white text-[#4F6357] border border-[#D8E5DA] text-[11px] font-bold">
                  {foodGroups.other.length} sản phẩm
                </span>
              </div>
              {renderCardGrid(foodGroups.other)}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
