import { useMemo, useState } from 'react';
import { Minus, Plus, ShoppingBag, Zap } from 'lucide-react';
import type { ServicePackage, SiteImageMap } from '../types/store';
import {
  formatVND,
  getDiscountedPrice,
  getServiceImage,
  getSiteImage,
  sortByDiscountFirst,
  stripAdminImageNote,
} from '../lib/format';
import { MaterialCalculator } from './MaterialCalculator';
import { SafeImage } from './SafeImage';

interface FoodAndMaterialsSectionsProps {
  services: ServicePackage[];
  siteImages: SiteImageMap;
  loading: boolean;
  onAddService: (pkg: ServicePackage, quantity: number, sourceEl?: HTMLElement | null) => void;
  onBuyNowService: (pkg: ServicePackage, quantity: number, sourceEl?: HTMLElement | null) => void;
}

export function FoodAndMaterialsSections({
  services,
  siteImages,
  loading,
  onAddService,
  onBuyNowService,
}: FoodAndMaterialsSectionsProps) {
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});

  const foodPackages = useMemo(
    () => sortByDiscountFirst(services.filter((s) => s.active && s.category === 'food')),
    [services]
  );

  const barnPackage = useMemo(
    () => services.find((s) => s.active && s.category === 'barn'),
    [services]
  );

  const siloPackage = useMemo(
    () => services.find((s) => s.active && s.category === 'silo'),
    [services]
  );

  const getQty = (id: string) => qtyMap[id] ?? 1;
  const setQty = (id: string, next: number) => {
    setQtyMap((prev) => ({
      ...prev,
      [id]: Math.max(1, Math.min(20, next)),
    }));
  };

  const landPackage = useMemo(
    () => services.find((s) => s.active && s.category === 'land'),
    [services]
  );

  const materialGroups = [
    {
      key: 'barn',
      title: 'Nguyên liệu Barn',
      items: barnPackage?.materialsSummary || '89 món gồm: Bu lông, Ván, Băng keo',
      image: getSiteImage('pkgBarn', siteImages),
      demoImage: getSiteImage('barnShopDemo', siteImages),
      pkg: barnPackage,
    },
    {
      key: 'silo',
      title: 'Nguyên liệu Silo',
      items: siloPackage?.materialsSummary || '89 món gồm: Đinh, Bảng gỗ, Ốc vít',
      image: getSiteImage('pkgSilo', siteImages),
      demoImage: getSiteImage('siloShopDemo', siteImages),
      pkg: siloPackage,
    },
    {
      key: 'land',
      title: 'Nguyên liệu Mở Đất (Land)',
      items: landPackage?.materialsSummary || '89 món gồm: Sổ đỏ, Búa gỗ, Cọc đất',
      image: getSiteImage('pkgLand', siteImages),
      demoImage: getSiteImage('landShopDemo', siteImages),
      pkg: landPackage,
    },
  ];

  return (
    <>
      {/* Dedicated Food Section */}
      <section
        id="food-section"
        className="scroll-mt-28 max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 border-t border-[#E2E6DF]"
      >
        <div className="mb-8">
          <p className="text-xs font-medium text-[#526056] mb-2">Dịch vụ thực phẩm</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#18241C]">
            Food
          </h2>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-6">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="bg-white border border-[#E2E6DF] rounded-xl p-3 sm:p-6 animate-pulse space-y-3"
              >
                <div className="h-3 w-20 bg-[#EFF2EC] rounded" />
                <div className="h-5 w-2/3 bg-[#EFF2EC] rounded" />
              </div>
            ))}
          </div>
        ) : foodPackages.length === 0 ? (
          <div className="bg-white border border-[#E2E6DF] rounded-xl p-8 text-center text-sm text-[#526056]">
            Chưa có gói Food nào đang mở bán.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:gap-6">
            {foodPackages.map((pkg) => {
              const qty = getQty(pkg.id);
              const inStock = pkg.inStock !== false;
              const discountPct = Math.max(0, Math.min(90, Math.round(pkg.discountPercent ?? 0)));
              const finalPrice = getDiscountedPrice(pkg.price, discountPct);
              const isSmallCombo =
                pkg.code === 'FOOD-ICE-100' ||
                pkg.code === 'FOOD-RING-100' ||
                pkg.code.includes('ICE') ||
                pkg.code.includes('RING');
              const imgSrc = getServiceImage(pkg.category, siteImages, pkg);
              return (
                <article
                  key={pkg.id}
                  className="bg-white border border-[#FED7AA] rounded-xl sm:rounded-2xl overflow-hidden flex flex-col sm:flex-row hover:border-[#F97316] hover:shadow-[0_12px_28px_-18px_rgba(234,88,12,0.4)] transition-all min-w-0"
                >
                  <div className="relative sm:w-48 md:w-52 aspect-square bg-[#FFFBEB] shrink-0 overflow-hidden flex items-center justify-center">
                    <SafeImage
                      src={imgSrc}
                      alt={pkg.title}
                      fallbackLabel={pkg.title}
                      className={`w-full h-full ${isSmallCombo ? 'object-contain p-2 sm:p-3' : 'object-cover'}`}
                    />
                    {discountPct > 0 && (
                      <span className="absolute top-1.5 left-1.5 sm:top-2.5 sm:left-2.5 rounded-md bg-rose-600 px-1.5 py-0.5 font-price text-[9px] sm:text-[11px] font-bold text-white shadow-xs">
                        -{discountPct}%
                      </span>
                    )}
                    {!inStock && (
                      <span className="absolute top-1.5 right-1.5 sm:top-2.5 sm:right-2.5 rounded-md bg-slate-800/85 px-1.5 py-0.5 text-[9px] sm:text-[11px] font-bold text-white">
                        Hết hàng
                      </span>
                    )}
                  </div>
                  <div className="p-2.5 sm:p-5 flex-1 flex flex-col min-w-0">
                    <div className="flex flex-wrap items-center gap-1 sm:gap-2 text-[10px] sm:text-xs text-[#526056] mb-1 sm:mb-1.5">
                      <span className="text-[#9A660C] font-semibold">
                        {isSmallCombo ? pkg.unitLabel : 'LV 100+'}
                      </span>
                    </div>
                    <h3 className="text-xs sm:text-base font-semibold text-[#18241C] leading-snug mb-1 sm:mb-1.5 line-clamp-2">
                      {pkg.title}
                    </h3>
                    <p className="hidden sm:block text-sm text-[#526056] leading-relaxed mb-3">
                      {pkg.description}
                    </p>
                    {stripAdminImageNote(pkg.materialsSummary) && (
                      <p className="hidden sm:block text-xs text-[#526056] mb-4">
                        {stripAdminImageNote(pkg.materialsSummary)}
                      </p>
                    )}

                    <div className="mt-auto space-y-2 sm:space-y-3 pt-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-1 sm:gap-2">
                        <div className="flex flex-wrap items-baseline gap-1 sm:gap-2">
                          <span className="font-price text-sm sm:text-xl font-extrabold text-[#C2410C] tabular-nums">
                            {formatVND(finalPrice)}
                          </span>
                          {discountPct > 0 && (
                            <span className="font-price text-[10px] sm:text-xs text-[#78857C] line-through tabular-nums">
                              {formatVND(pkg.price)}
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] sm:text-xs text-[#526056] truncate">
                          / {pkg.unitLabel}
                        </span>
                      </div>
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 sm:gap-2">
                        <div className="inline-flex items-center justify-between sm:justify-start border border-[#E2E6DF] rounded-lg bg-[#F7F8F5]">
                          <button
                            type="button"
                            disabled={!inStock}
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
                            disabled={!inStock}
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
                            disabled={!inStock}
                            onClick={(e) => onAddService(pkg, qty, e.currentTarget)}
                            className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold rounded-lg sm:rounded-xl border transition-all whitespace-nowrap ${
                              inStock
                                ? 'bg-[#FFF7ED] text-[#C2410C] border-[#FB923C]/50 hover:bg-[#FFEDD5] cursor-pointer'
                                : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                            }`}
                          >
                            <ShoppingBag className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                            <span>{inStock ? 'Thêm giỏ' : 'Hết'}</span>
                          </button>
                          <button
                            type="button"
                            disabled={!inStock}
                            onClick={(e) => onBuyNowService(pkg, qty, e.currentTarget)}
                            className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 sm:py-2 text-[11px] sm:text-xs font-bold text-white rounded-lg sm:rounded-xl transition-all whitespace-nowrap ${
                              inStock
                                ? 'bg-gradient-to-r from-[#EA580C] to-[#F59E0B] hover:opacity-95 shadow-xs cursor-pointer'
                                : 'bg-slate-400 cursor-not-allowed'
                            }`}
                          >
                            <Zap className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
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

      {/* Dedicated Nguyên Liệu Section */}
      <section
        id="materials-section"
        className="scroll-mt-28 max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 border-t border-[#E2E6DF]"
      >
        <div className="mb-8">
          <p className="text-xs font-medium text-[#526056] mb-2">Vật liệu nâng kho &amp; mở đất</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#18241C]">
            Nguyên Liệu
          </h2>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-6">
          {materialGroups.map((group) => {
            const matTheme =
              group.key === 'barn'
                ? {
                    frame: 'border-[#FED7AA]',
                    imgBg: 'from-[#FFEDD5] to-[#FEE2E2]',
                    btn: 'from-[#EA580C] to-[#E11D48]',
                  }
                : group.key === 'silo'
                ? {
                    frame: 'border-[#FDE68A]',
                    imgBg: 'from-[#FEF3C7] to-[#FEF9C3]',
                    btn: 'from-[#D97706] to-[#EA580C]',
                  }
                : {
                    frame: 'border-[#BAE6FD]',
                    imgBg: 'from-[#DCFCE7] to-[#E0F2FE]',
                    btn: 'from-[#0284C7] to-[#0D9488]',
                  };
            return (
              <article
                key={group.key}
                className={`bg-white border rounded-xl sm:rounded-2xl overflow-hidden flex flex-col hover:shadow-[0_12px_28px_-18px_rgba(24,36,28,0.35)] transition-all min-w-0 ${matTheme.frame}`}
              >
                <div className={`aspect-[16/10] sm:aspect-[16/9] bg-gradient-to-br border-b border-[#E2E6DF]/70 flex items-center justify-center p-2 sm:p-4 ${matTheme.imgBg}`}>
                  <SafeImage
                    src={group.image}
                    alt={group.title}
                    fallbackLabel={group.title}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="p-2.5 sm:p-5 flex-1 flex flex-col space-y-2 sm:space-y-3 min-w-0">
                  <div>
                    <h3 className="text-xs sm:text-base font-semibold text-[#18241C] leading-snug">
                      {group.title}
                    </h3>
                    <p className="text-[10px] sm:text-xs text-[#526056] mt-0.5 sm:mt-1 leading-snug">
                      {group.items}
                    </p>
                    <p className="text-[10px] sm:text-xs font-semibold text-[#9A660C] mt-0.5 sm:mt-1 leading-snug">
                      Mua ô 9 món trước, 80 sau
                    </p>
                    <p className="hidden sm:block text-[11px] font-medium text-[#145333] mt-1 leading-snug">
                      {group.key === 'land'
                        ? 'Mở đất (shop sẽ gửi kết bạn Lv22 - 60) bạn hãy chấp nhận kết bạn và qua mua.'
                        : '(Shop sẽ gửi kết bạn Lv7 - 10) bạn hãy chấp nhận và qua mua.'}
                    </p>
                  </div>

                  <div className="rounded-lg overflow-hidden border border-[#E2E6DF] bg-[#F7F8F5]">
                    <SafeImage
                      src={group.demoImage}
                      alt={`Minh họa sạp hàng ${group.title}`}
                      fallbackLabel="Minh họa sạp 89 món"
                      className="w-full h-14 sm:h-24 object-cover"
                    />
                  </div>

                  {group.pkg && (() => {
                    const matInStock = group.pkg.inStock !== false;
                    const matPct = Math.max(0, Math.min(90, Math.round(group.pkg.discountPercent ?? 0)));
                    const matPrice = getDiscountedPrice(group.pkg.price, matPct);
                    return (
                      <div className="mt-auto grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          disabled={!matInStock}
                          onClick={(e) => onAddService(group.pkg!, 1, e.currentTarget)}
                          className={`inline-flex items-center justify-center gap-1 px-2 py-2 text-[10px] sm:text-xs font-bold rounded-lg sm:rounded-xl border transition-all ${
                            matInStock
                              ? 'bg-[#F7F8F5] text-[#18241C] border-[#DCE7DF] hover:bg-[#EFF2EC] cursor-pointer'
                              : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                          }`}
                        >
                          <ShoppingBag className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                          <span className="truncate">{matInStock ? 'Thêm giỏ' : 'Hết'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={!matInStock}
                          onClick={(e) => onBuyNowService(group.pkg!, 1, e.currentTarget)}
                          className={`inline-flex items-center justify-center gap-1 px-2 py-2 text-[10px] sm:text-xs font-bold text-white rounded-lg sm:rounded-xl transition-all ${
                            matInStock
                              ? `bg-gradient-to-r hover:opacity-95 shadow-xs cursor-pointer ${matTheme.btn}`
                              : 'bg-slate-400 cursor-not-allowed'
                          }`}
                        >
                          <Zap className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" />
                          <span className="font-price truncate">
                            {matInStock ? formatVND(matPrice) : 'Hết'}
                          </span>
                        </button>
                      </div>
                    );
                  })()}
                </div>
              </article>
            );
          })}
        </div>

        <MaterialCalculator
          services={services}
          onAddServiceSets={onAddService}
        />
      </section>
    </>
  );
}
