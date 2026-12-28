import { useMemo, useState } from 'react';
import { AlertTriangle, BookOpen, CalendarClock, Minus, Plus, RefreshCw, ShoppingBag } from 'lucide-react';
import type { ServiceCategory, ServicePackage, SiteImageMap } from '../types/store';
import { TEMPLATE_SERVICES } from '../data/catalog';
import {
  AFTER_22H_NOTICE,
  formatDateShort,
  formatVND,
  getDaysInVietnamMonth,
  getDiscountedPrice,
  getInclusiveEndDate,
  getServiceCategoryLabel,
  getServiceDurationDays,
  getServiceImage,
  getSiteImage,
  getVietnamToday,
  isAfter22hOrBefore7hVN,
  UPGRADE_SERVICE_NOTICE,
} from '../lib/format';
import { SafeImage } from './SafeImage';

interface ServiceSectionProps {
  services: ServicePackage[];
  siteImages: SiteImageMap;
  loading: boolean;
  activeCategory?: 'all' | ServiceCategory;
  onCategoryChange?: (category: 'all' | ServiceCategory) => void;
  onAddService: (pkg: ServicePackage, quantity: number) => void;
  onOpenRenewals?: () => void;
  onOpenUpgradeGuide?: () => void;
}

const CORE_TRACKS: Array<{
  category: 'barn' | 'silo' | 'land';
  title: string;
  description: string;
  materialsList: string;
  demoImageKey: 'barnShopDemo' | 'siloShopDemo' | 'landShopDemo';
}> = [
  {
    category: 'barn',
    title: 'Barn (Nâng kho vật phẩm)',
    description: 'Nâng sức chứa kho vật phẩm Barn. Hàng add cố định 1acc - Úp tay.',
    materialsList: 'Bu lông, Ván, Băng keo',
    demoImageKey: 'barnShopDemo',
  },
  {
    category: 'silo',
    title: 'Silo (Nâng kho nông sản)',
    description: 'Nâng sức chứa kho nông sản Silo. Hàng add cố định 1acc - Úp tay.',
    materialsList: 'Đinh, Bảng gỗ, Ốc vít',
    demoImageKey: 'siloShopDemo',
  },
  {
    category: 'land',
    title: 'Land (Mở đất)',
    description: 'Mở rộng đất nông trại & khu câu cá. Hàng add cố định 1acc - Úp tay.',
    materialsList: 'Sổ đỏ, Búa gỗ, Cọc đất',
    demoImageKey: 'landShopDemo',
  },
];

const DURATION_OPTIONS = [1, 15, 30] as const;
type DurationOption = (typeof DURATION_OPTIONS)[number];

export function ServiceSection({
  services,
  siteImages,
  loading,
  activeCategory,
  onCategoryChange,
  onAddService,
  onOpenRenewals,
  onOpenUpgradeGuide,
}: ServiceSectionProps) {
  const [internalCatFilter, setInternalCatFilter] = useState<'all' | ServiceCategory>('all');
  const [selectedDurationMap, setSelectedDurationMap] = useState<
    Record<'barn' | 'silo' | 'land', DurationOption>
  >({
    barn: 15,
    silo: 15,
    land: 15,
  });
  const [qtyMap, setQtyMap] = useState<Record<string, number>>({});

  const catFilter = activeCategory ?? internalCatFilter;
  const setCatFilter = (next: 'all' | ServiceCategory) => {
    setInternalCatFilter(next);
    onCategoryChange?.(next);
  };

  const today = useMemo(() => getVietnamToday(), []);
  const isLateHours = useMemo(() => isAfter22hOrBefore7hVN(), []);

  const visibleTracks = useMemo(() => {
    if (catFilter === 'all' || catFilter === 'food' || catFilter === 'combo_kho') {
      return CORE_TRACKS;
    }
    return CORE_TRACKS.filter((track) => track.category === catFilter);
  }, [catFilter]);

  const resolvePackage = (
    category: 'barn' | 'silo' | 'land',
    days: DurationOption
  ): ServicePackage => {
    const liveMatch = services.find(
      (s) =>
        s.active &&
        s.category === category &&
        getServiceDurationDays(s.code, s.unitLabel) === days
    );
    if (liveMatch) return liveMatch;

    const templateMatch = TEMPLATE_SERVICES.find(
      (s) =>
        s.category === category &&
        getServiceDurationDays(s.code, s.unitLabel) === days
    );
    if (templateMatch) return templateMatch;

    const codePrefix = category.toUpperCase();
    return {
      id: `svc-${category}-${days}d`,
      code: `${codePrefix}-${days}D`,
      category,
      title: `${getServiceCategoryLabel(category)} · ${days} ngày`,
      description: 'Hàng add cố định 1acc - Úp tay.',
      unitLabel: `${days} ngày`,
      price: days === 1 ? 3000 : category === 'land' ? (days === 15 ? 40000 : 75000) : days === 15 ? 30000 : 50000,
      etaText: 'Mua từ 7h sáng đến 22h tối cùng ngày',
      materialsSummary: '',
      active: true,
      sortOrder: 0,
      source: 'template',
    };
  };

  const getQty = (category: 'barn' | 'silo' | 'land') => qtyMap[category] ?? 1;
  const setQty = (category: 'barn' | 'silo' | 'land', next: number) => {
    setQtyMap((prev) => ({
      ...prev,
      [category]: Math.max(1, Math.min(20, next)),
    }));
  };

  return (
    <section
      id="services"
      className="scroll-mt-28 max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 border-t border-[#E2E6DF]"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-medium text-[#526056] mb-2">Dịch vụ nâng kho &amp; mở đất</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#18241C]">
            Nâng Kho - Mở Đất
          </h2>
        </div>
        <p className="text-sm text-[#526056] max-w-md">
          {UPGRADE_SERVICE_NOTICE}. Chọn trực tiếp gói 1 ngày, 15 ngày hoặc 30 ngày trên từng thẻ kèm ngày hết hạn tự động.
        </p>
      </div>

      {/* Two visual highlight banners for the core service tracks */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        <button
          type="button"
          onClick={() => setCatFilter(catFilter === 'barn' ? 'all' : 'barn')}
          className="group relative rounded-2xl overflow-hidden border border-[#E2E6DF] aspect-[16/9] text-left cursor-pointer"
        >
          <SafeImage
            src={getSiteImage('barnSilo', siteImages)}
            alt="Vật liệu nâng kho Barn và Silo gồm bu-lông, ván gỗ, băng keo, đinh và ốc vít"
            fallbackLabel="Dịch vụ nâng kho Barn & Silo"
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#18241C]/85 via-[#18241C]/35 to-transparent flex flex-col justify-end p-6">
            <p className="text-xs text-white/85 mb-1">Barn (vật phẩm) · Silo (nông sản)</p>
            <h3 className="font-display text-xl font-bold text-white">Nâng kho Barn &amp; Silo</h3>
            <p className="text-sm text-white/90 mt-1 font-mono tabular-nums">
              1 ngày 3.000đ · 15 ngày 30.000đ · 30 ngày 50.000đ
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setCatFilter(catFilter === 'land' ? 'all' : 'land')}
          className="group relative rounded-2xl overflow-hidden border border-[#E2E6DF] aspect-[16/9] text-left cursor-pointer"
        >
          <SafeImage
            src={getSiteImage('land', siteImages)}
            alt="Vật liệu mở đất Hay Day gồm sổ đỏ, búa gỗ và cọc đất"
            fallbackLabel="Dịch vụ mở rộng đất nông trại"
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#18241C]/85 via-[#18241C]/35 to-transparent flex flex-col justify-end p-6">
            <p className="text-xs text-white/85 mb-1">Land (mở đất nông trại)</p>
            <h3 className="font-display text-xl font-bold text-white">Mở rộng đất &amp; khu câu cá</h3>
            <p className="text-sm text-white/90 mt-1 font-mono tabular-nums">
              1 ngày 3.000đ · 15 ngày 40.000đ · 30 ngày 75.000đ
            </p>
          </div>
        </button>
      </div>

      {/* Policy + Schedule & Renewal notice bar */}
      <div className="mb-8 px-5 py-4 bg-[#E8F3EC]/70 border border-[#1E6B43]/20 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-sm text-[#18241C]">
          <CalendarClock className="w-4 h-4 text-[#1E6B43] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-[#145333]">{UPGRADE_SERVICE_NOTICE}</p>
            <p className="text-xs text-[#526056] mt-0.5">
              Hệ thống tự động tính lịch theo dương lịch Việt Nam (GMT+7), đúng từng tháng 28/29/30/31 ngày để theo dõi và gia hạn chính xác.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenUpgradeGuide && (
            <button
              type="button"
              onClick={onOpenUpgradeGuide}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#18241C] bg-white border border-[#E2E6DF] rounded-lg hover:bg-[#F7F8F5] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#1E6B43]" />
              <span>Hướng dẫn mua</span>
            </button>
          )}
          {onOpenRenewals && (
            <button
              type="button"
              onClick={onOpenRenewals}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#1E6B43] bg-white border border-[#1E6B43]/30 rounded-lg hover:bg-[#E8F3EC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Xem lịch &amp; Gia hạn</span>
            </button>
          )}
        </div>
      </div>

      {isLateHours && (
        <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{AFTER_22H_NOTICE}</span>
        </div>
      )}

      {/* Category Filter Tabs */}
      <div className="flex items-center justify-between flex-wrap gap-3 mb-6">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#EFF2EC] rounded-lg">
          {(
            [
              { value: 'all', label: 'Tất cả (3 gói)' },
              { value: 'barn', label: 'Barn (Vật phẩm)' },
              { value: 'silo', label: 'Silo (Nông sản)' },
              { value: 'land', label: 'Land (Mở đất)' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setCatFilter(tab.value)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                catFilter === tab.value
                  ? 'bg-white text-[#18241C] shadow-xs'
                  : 'text-[#526056] hover:text-[#18241C]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-[#526056]">
          Add cố định 1acc · Úp tay 7h–22h.
        </p>
      </div>

      {/* 3 Unified Service Cards */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white border border-[#E2E6DF] rounded-xl p-6 animate-pulse space-y-3">
              <div className="h-3 w-32 bg-[#EFF2EC] rounded" />
              <div className="h-5 w-4/5 bg-[#EFF2EC] rounded" />
              <div className="h-12 w-full bg-[#EFF2EC] rounded" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {visibleTracks.map((track) => {
            const selectedDays = selectedDurationMap[track.category];
            const selectedPkg = resolvePackage(track.category, selectedDays);
            const inStock = selectedPkg.inStock !== false;
            const discountPct = Math.max(0, Math.min(90, Math.round(selectedPkg.discountPercent ?? 0)));
            const unitPrice = getDiscountedPrice(selectedPkg.price, discountPct);
            const qty = getQty(track.category);
            const totalDurationDays = selectedDays * qty;
            const endPreview = getInclusiveEndDate(today, totalDurationDays);

            const cardTheme =
              track.category === 'barn'
                ? {
                    frame: 'border-[#FED7AA] hover:border-[#F97316]',
                    imgBg: 'from-[#FFEDD5] via-[#FFF7ED] to-[#FEE2E2]',
                    tag: 'text-[#C2410C]',
                    btn: 'from-[#EA580C] to-[#E11D48]',
                    activeTab: 'border-[#FB923C] text-[#C2410C]',
                  }
                : track.category === 'silo'
                ? {
                    frame: 'border-[#FDE68A] hover:border-[#F59E0B]',
                    imgBg: 'from-[#FEF3C7] via-[#FFFBEB] to-[#FEF9C3]',
                    tag: 'text-[#B45309]',
                    btn: 'from-[#D97706] to-[#EA580C]',
                    activeTab: 'border-[#F59E0B] text-[#B45309]',
                  }
                : {
                    frame: 'border-[#BAE6FD] hover:border-[#0EA5E9]',
                    imgBg: 'from-[#DCFCE7] via-[#F0FDF4] to-[#E0F2FE]',
                    tag: 'text-[#0369A1]',
                    btn: 'from-[#0284C7] to-[#0D9488]',
                    activeTab: 'border-[#38BDF8] text-[#0369A1]',
                  };

            return (
              <article
                key={track.category}
                className={`group bg-white border rounded-2xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_14px_30px_-20px_rgba(24,36,28,0.4)] ${cardTheme.frame}`}
              >
                <div className={`aspect-[16/9] w-full overflow-hidden border-b border-[#E2E6DF]/70 flex items-center justify-center bg-gradient-to-br p-4 ${cardTheme.imgBg}`}>
                  <SafeImage
                    src={getServiceImage(track.category, siteImages)}
                    alt={`Hình minh họa gói ${track.title}`}
                    fallbackLabel={getServiceCategoryLabel(track.category)}
                    className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-[1.05]"
                  />
                </div>

                <div className="p-5 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2 text-xs text-[#526056] mb-2">
                    <span className="font-mono font-bold text-[#18241C]">{selectedPkg.code}</span>
                    <div className="flex items-center gap-1.5">
                      {discountPct > 0 && (
                        <span className="rounded bg-rose-600 px-1.5 py-0.5 font-price text-[10px] font-bold text-white">
                          -{discountPct}%
                        </span>
                      )}
                      {!inStock && (
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                          Hết hàng
                        </span>
                      )}
                      <span className={`font-mono font-bold ${cardTheme.tag}`}>
                        {selectedDays} ngày
                      </span>
                    </div>
                  </div>

                  <h3 className="text-base font-semibold text-[#18241C] mb-1.5">{track.title}</h3>
                  <p className="text-sm text-[#526056] leading-relaxed mb-4">{track.description}</p>

                  {/* Duration selector: 1 ngày | 15 ngày | 30 ngày */}
                  <div className="mb-4">
                    <p className="text-[11px] font-semibold text-[#526056] mb-1.5">Chọn thời hạn gói</p>
                    <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#EFF2EC] rounded-lg">
                      {DURATION_OPTIONS.map((days) => {
                        const optPkg = resolvePackage(track.category, days);
                        const optPct = Math.max(0, Math.min(90, Math.round(optPkg.discountPercent ?? 0)));
                        const optPrice = getDiscountedPrice(optPkg.price, optPct);
                        const active = selectedDays === days;
                        return (
                          <button
                            key={days}
                            type="button"
                            onClick={() =>
                              setSelectedDurationMap((prev) => ({
                                ...prev,
                                [track.category]: days,
                              }))
                            }
                            className={`py-2 px-1.5 rounded-lg text-center transition-all cursor-pointer ${
                              active
                                ? `bg-white text-[#18241C] shadow-xs border ${cardTheme.activeTab}`
                                : 'text-[#526056] hover:text-[#18241C]'
                            }`}
                          >
                            <span className="block text-xs font-semibold leading-tight">
                              {days} ngày
                            </span>
                            <span
                              className={`block font-price text-[10px] mt-0.5 tabular-nums ${
                                active ? 'font-bold text-[#C2410C]' : 'text-[#526056]'
                              }`}
                            >
                              {formatVND(optPrice)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="text-xs text-[#526056] space-y-1.5 py-3 border-y border-[#EFF2EC] mb-4">
                    <p>
                      <span className="text-[#18241C] font-medium">89 món gồm:</span>{' '}
                      {track.materialsList}
                    </p>
                    <p className="text-[#9A660C] font-semibold">
                      Lưu ý: mua ô 9 món trước và 80 món sau
                    </p>
                    <p className="text-[#145333] font-medium">
                      {track.category === 'land'
                        ? 'Mở đất (shop sẽ gửi kết bạn Lv22 - 60) bạn hãy chấp nhận kết bạn và qua mua.'
                        : '(Shop sẽ gửi kết bạn Lv7 - 10) bạn hãy chấp nhận và qua mua.'}
                    </p>
                    <p>
                      <span className="text-[#18241C] font-medium">Khung giờ:</span>{' '}
                      {selectedPkg.etaText}
                    </p>
                  </div>

                  <figure className="mb-4">
                    <div className="rounded-lg overflow-hidden border border-[#E2E6DF] bg-[#F7F8F5]">
                      <SafeImage
                        src={getSiteImage(track.demoImageKey, siteImages)}
                        alt={`Ảnh minh họa sạp hàng gói ${getServiceCategoryLabel(track.category)} gồm 89 món (mua ô 9 món trước và 80 món sau)`}
                        fallbackLabel="Minh họa sạp 89 món"
                        className="w-full h-24 object-cover"
                      />
                    </div>
                    <figcaption className="text-[11px] text-[#526056] mt-1">
                      Minh họa sạp 89 món: mua ô 9 món trước, 80 món sau
                    </figcaption>
                  </figure>

                  {/* Dynamic end date preview */}
                  <div className="mb-4 px-3 py-2.5 rounded-lg bg-[#F7F8F5] border border-[#E2E6DF] text-xs space-y-1">
                    <p className="font-semibold text-[#18241C] flex items-center gap-1.5">
                      <CalendarClock className="w-3.5 h-3.5 text-[#1E6B43] shrink-0" />
                      <span>Ngày hết gói ({totalDurationDays} ngày · giờ VN)</span>
                    </p>
                    <p className="font-mono text-[#526056] tabular-nums">
                      {formatDateShort(today)} →{' '}
                      <span className="font-semibold text-[#18241C]">
                        {formatDateShort(endPreview)}
                      </span>
                    </p>
                    <p className="text-[11px] text-[#526056]">
                      Tính cả ngày đặt · Dương lịch VN (T{today.getUTCMonth() + 1} có{' '}
                      {getDaysInVietnamMonth(today)} ngày)
                    </p>
                  </div>

                  <div className="mt-auto">
                    <div className="flex items-baseline justify-between gap-2 mb-4">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="font-price text-xl font-extrabold text-[#C2410C] tabular-nums">
                          {formatVND(unitPrice * qty)}
                        </span>
                        {discountPct > 0 && (
                          <span className="font-price text-xs text-[#78857C] line-through tabular-nums">
                            {formatVND(selectedPkg.price * qty)}
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-[#526056]">
                        {qty > 1
                          ? `${qty} × ${formatVND(unitPrice)}`
                          : `/ ${selectedDays} ngày`}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="inline-flex items-center border border-[#E2E6DF] rounded-lg bg-[#F7F8F5]">
                        <button
                          type="button"
                          disabled={!inStock}
                          aria-label="Giảm số lượng"
                          onClick={() => setQty(track.category, qty - 1)}
                          className="w-9 h-9 flex items-center justify-center text-[#526056] hover:text-[#18241C] disabled:opacity-40 cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-7 text-center font-mono text-sm font-semibold tabular-nums text-[#18241C]">
                          {qty}
                        </span>
                        <button
                          type="button"
                          disabled={!inStock}
                          aria-label="Tăng số lượng"
                          onClick={() => setQty(track.category, qty + 1)}
                          className="w-9 h-9 flex items-center justify-center text-[#526056] hover:text-[#18241C] disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={!inStock}
                        onClick={() => onAddService(selectedPkg, qty)}
                        className={`flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold text-white rounded-xl transition-all whitespace-nowrap shrink-0 ${
                          inStock
                            ? `bg-gradient-to-r hover:opacity-95 shadow-xs cursor-pointer ${cardTheme.btn}`
                            : 'bg-slate-400 cursor-not-allowed'
                        }`}
                      >
                        <ShoppingBag className="w-4 h-4 shrink-0" />
                        <span>{inStock ? 'Thêm gói' : 'Hết hàng'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
