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
        className="scroll-mt-28 max-w-6xl mx-auto px-3.5 sm:px-6 py-10 sm:py-16 border-t border-[#D8E5DA]"
      >
        <div className="mb-6 sm:mb-8">
          <p className="text-xs font-semibold text-[#1B5E37] mb-1.5">Dịch vụ thực phẩm</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1A2820]">
            Food
          </h2>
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
        ) : foodPackages.length === 0 ? (
          <div className="bg-white border border-[#D8E5DA] rounded-2xl p-8 text-center text-sm text-[#4F6357]">
            Chưa có gói Food nào đang mở bán.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:gap-6">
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
                        -{discountPct}%
                      </span>
                    )}
                    {!inStock && (
                      <span className="absolute top-2 right-2 rounded-md bg-[#1A2820]/85 px-1.5 py-0.5 text-[11px] font-bold text-white">
                        Hết hàng
                      </span>
                    )}
                  </div>
                  <div className="p-3 sm:p-5 flex-1 flex flex-col min-w-0">
                    <div className="flex flex-wrap items-center gap-1 sm:gap-2 text-[11px] sm:text-xs text-[#4F6357] mb-1">
                      <span className="text-[#7C5206] font-semibold">
                        {isSmallCombo ? pkg.unitLabel : 'LV 100+'}
                      </span>
                    </div>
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
                          <span className="font-price text-[15px] sm:text-xl font-extrabold text-[#B45309] tabular-nums">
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

      {/* Dedicated Nguyên Liệu Section */}
      <section
        id="materials-section"
        className="scroll-mt-28 max-w-6xl mx-auto px-3.5 sm:px-6 py-10 sm:py-16 border-t border-[#D8E5DA]"
      >
        <div className="mb-6 sm:mb-8">
          <p className="text-xs font-semibold text-[#1B5E37] mb-1.5">Vật liệu nâng kho &amp; mở đất</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1A2820]">
            Nguyên Liệu
          </h2>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-6">
          {materialGroups.map((group) => {
            const matTheme =
              group.key === 'barn'
                ? {
                    frame: 'border-[#D8E5DA] hover:border-[#2D8A52]/60',
                    imgBg: 'from-[#FAF7EF] to-[#FBF3DC]',
                  }
                : group.key === 'silo'
                ? {
                    frame: 'border-[#EAD28F] hover:border-[#E5A922]',
                    imgBg: 'from-[#FBF3DC] to-[#FEF3C7]',
                  }
                : {
                    frame: 'border-[#BFD8C6] hover:border-[#2D8A52]',
                    imgBg: 'from-[#EDF6F0] to-[#DCFCE7]',
                  };
            return (
              <article
                key={group.key}
                className={`bg-white border rounded-2xl overflow-hidden flex flex-col hover:shadow-[0_12px_28px_-18px_rgba(27,94,55,0.3)] transition-all min-w-0 ${matTheme.frame}`}
              >
                <div className={`aspect-[16/10] sm:aspect-[16/9] bg-gradient-to-br border-b border-[#D8E5DA]/80 flex items-center justify-center p-2.5 sm:p-4 ${matTheme.imgBg}`}>
                  <SafeImage
                    src={group.image}
                    alt={group.title}
                    fallbackLabel={group.title}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="p-3 sm:p-5 flex-1 flex flex-col space-y-2.5 sm:space-y-3 min-w-0">
                  <div>
                    <h3 className="text-[13px] sm:text-base font-bold text-[#1A2820] leading-snug">
                      {group.title}
                    </h3>
                    <p className="text-[11px] sm:text-xs text-[#4F6357] mt-1 leading-snug">
                      {group.items}
                    </p>
                    <p className="text-[11px] sm:text-xs font-semibold text-[#7C5206] mt-1 leading-snug">
                      Mua ô 9 món trước, 80 sau
                    </p>
                    <p className="hidden sm:block text-xs font-medium text-[#1B5E37] mt-1 leading-snug">
                      {group.key === 'land'
                        ? 'Mở đất (shop sẽ gửi kết bạn Lv22 - 60) bạn hãy chấp nhận kết bạn và qua mua.'
                        : '(Shop sẽ gửi kết bạn Lv7 - 10) bạn hãy chấp nhận và qua mua.'}
                    </p>
                  </div>

                  <div className="rounded-xl overflow-hidden border border-[#D8E5DA] bg-[#FAF7EF]">
                    <SafeImage
                      src={group.demoImage}
                      alt={`Minh họa sạp hàng ${group.title}`}
                      fallbackLabel="Minh họa sạp 89 món"
                      className="w-full h-16 sm:h-24 object-cover"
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
                          className={`inline-flex items-center justify-center gap-1 px-2 h-9 text-[11px] sm:text-xs font-bold rounded-xl border transition-colors ${
                            matInStock
                              ? 'bg-[#EDF6F0] text-[#1B5E37] border-[#BFD8C6] hover:bg-[#E8F3EC] cursor-pointer'
                              : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                          }`}
                        >
                          <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">{matInStock ? 'Thêm giỏ' : 'Hết'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={!matInStock}
                          onClick={(e) => onBuyNowService(group.pkg!, 1, e.currentTarget)}
                          className={`inline-flex items-center justify-center gap-1 px-2 h-9 text-[11px] sm:text-xs font-bold text-white rounded-xl transition-colors ${
                            matInStock
                              ? 'bg-[#1B5E37] hover:bg-[#14482a] shadow-xs cursor-pointer'
                              : 'bg-slate-400 cursor-not-allowed'
                          }`}
                        >
                          <Zap className="w-3.5 h-3.5 shrink-0 text-[#F3CE73]" />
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
