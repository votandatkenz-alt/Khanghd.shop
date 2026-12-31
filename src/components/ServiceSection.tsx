import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  RefreshCw,
  ShoppingBag,
  Zap,
} from 'lucide-react';
import type { ServiceCategory, ServicePackage, SiteImageMap } from '../types/store';
import { TEMPLATE_SERVICES } from '../data/catalog';
import {
  formatDateShort,
  formatVND,
  getDiscountedPrice,
  getInclusiveEndDate,
  getServiceCategoryLabel,
  getServiceDurationDays,
  getServiceImage,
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
  selectedUpgradeCategory?: 'barn' | 'silo' | 'land' | 'combo_kho' | null;
  onCategoryChange?: (category: 'all' | ServiceCategory) => void;
  onAddService: (pkg: ServicePackage, quantity: number, sourceEl?: HTMLElement | null) => void;
  onBuyNowService: (pkg: ServicePackage, quantity: number, sourceEl?: HTMLElement | null) => void;
  onOpenRenewals?: () => void;
  onOpenUpgradeGuide?: () => void;
}

const CORE_TRACKS: Array<{
  category: 'barn' | 'silo' | 'land';
  title: string;
  materialsList: string;
  friendLine: string;
}> = [
  {
    category: 'barn',
    title: 'Barn (Nâng kho vật phẩm)',
    materialsList: 'Bu lông, Ván, Băng keo',
    friendLine: 'Shop sẽ gửi kết bạn Lv7 - 10 để qua mua.',
  },
  {
    category: 'silo',
    title: 'Silo (Nâng kho nông sản)',
    materialsList: 'Đinh, Bảng gỗ, Ốc vít',
    friendLine: 'Shop sẽ gửi kết bạn Lv7 - 10 để qua mua.',
  },
  {
    category: 'land',
    title: 'Land (Mở đất)',
    materialsList: 'Sổ đỏ, Búa gỗ, Cọc đất',
    friendLine: 'Shop sẽ gửi kết bạn Lv22 - 60 để qua mua.',
  },
];

const DURATION_OPTIONS = [1, 15, 30] as const;
type DurationOption = (typeof DURATION_OPTIONS)[number];

export function ServiceSection({
  services,
  siteImages,
  loading,
  activeCategory,
  selectedUpgradeCategory,
  onCategoryChange,
  onAddService,
  onBuyNowService,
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

  const catFilter = activeCategory ?? internalCatFilter;
  const setCatFilter = (next: 'all' | ServiceCategory) => {
    setInternalCatFilter(next);
    onCategoryChange?.(next);
  };

  const today = useMemo(() => getVietnamToday(), []);
  const isLateHours = useMemo(() => isAfter22hOrBefore7hVN(), []);

  const visibleTracks = useMemo(() => {
    const filtered =
      catFilter === 'all' || catFilter === 'food' || catFilter === 'combo_kho'
        ? CORE_TRACKS
        : CORE_TRACKS.filter((track) => track.category === catFilter);
    return [...filtered].sort((a, b) => {
      const maxDiscA = Math.max(
        0,
        ...services
          .filter((s) => s.active && s.category === a.category)
          .map((s) => Math.round(s.discountPercent ?? 0))
      );
      const maxDiscB = Math.max(
        0,
        ...services
          .filter((s) => s.active && s.category === b.category)
          .map((s) => Math.round(s.discountPercent ?? 0))
      );
      if ((maxDiscA > 0) !== (maxDiscB > 0)) return maxDiscB > 0 ? 1 : -1;
      return maxDiscB - maxDiscA;
    });
  }, [catFilter, services]);

  const resolvePackage = (
    category: 'barn' | 'silo' | 'land',
    days: DurationOption
  ): ServicePackage => {
    const liveMatch = services.find(
      (s) =>
        s.active &&
        s.category === category &&
        getServiceDurationDays(s.code, s.unitLabel, s.title) === days
    );
    if (liveMatch) return liveMatch;

    const templateMatch = TEMPLATE_SERVICES.find(
      (s) =>
        s.category === category &&
        getServiceDurationDays(s.code, s.unitLabel, s.title) === days
    );
    if (templateMatch) return templateMatch;

    const codePrefix = category.toUpperCase();
    return {
      id: `svc-${category}-${days}d`,
      code: `${codePrefix}-${days}D`,
      category,
      title: `${getServiceCategoryLabel(category)} · ${days} ngày`,
      description: '',
      unitLabel: `${days} ngày`,
      price:
        days === 1
          ? 3000
          : category === 'land'
          ? days === 15
            ? 40000
            : 75000
          : days === 15
          ? 30000
          : 50000,
      etaText: '7:00 - 22:00 mỗi ngày',
      materialsSummary: '',
      active: true,
      sortOrder: 0,
      source: 'template',
    };
  };

  return (
    <section
      id="services"
      className="scroll-mt-28 max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 border-t border-[#E2E6DF]"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-medium text-[#526056] mb-1.5">Dịch vụ nâng kho &amp; mở đất</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#18241C]">
            Nâng Kho - Mở Đất
          </h2>
        </div>
      </div>

      {/* Policy + Schedule & Renewal notice bar */}
      <div className="mb-6 px-4 sm:px-5 py-4 bg-[#E8F3EC]/70 border border-[#1E6B43]/20 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-sm text-[#18241C]">
          <CalendarClock className="w-4 h-4 text-[#1E6B43] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-[#145333] leading-relaxed">{UPGRADE_SERVICE_NOTICE}</p>
            <p className="text-xs text-[#9A660C] font-semibold mt-1">
              Barn, Silo, Land chỉ được chọn 1 gói vì game giới hạn lượt mua 89 món/ngày.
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
        <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs sm:text-sm font-medium text-rose-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <p>
            Quy định: Vui lòng mua từ 7:00 giờ sáng đến 22:00 giờ tối cùng ngày, đồ được làm mới sau 23:00 giờ tối cùng ngày.
          </p>
        </div>
      )}

      {/* Category Filter Tabs */}
      <div className="flex items-center justify-between flex-wrap gap-3 mb-5">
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
      </div>

      {/* 3 Compact Unified Service Cards */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white border border-[#E2E6DF] rounded-2xl p-5 animate-pulse space-y-3">
              <div className="h-24 w-24 mx-auto bg-[#EFF2EC] rounded-xl" />
              <div className="h-4 w-2/3 mx-auto bg-[#EFF2EC] rounded" />
              <div className="h-10 w-full bg-[#EFF2EC] rounded" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5">
          {visibleTracks.map((track) => {
            const selectedDays = selectedDurationMap[track.category];
            const selectedPkg = resolvePackage(track.category, selectedDays);
            const inStock = selectedPkg.inStock !== false;
            const discountPct = Math.max(0, Math.min(90, Math.round(selectedPkg.discountPercent ?? 0)));
            const unitPrice = getDiscountedPrice(selectedPkg.price, discountPct);
            const endPreview = getInclusiveEndDate(today, selectedDays);
            const isOtherUpgradeInCart =
              Boolean(selectedUpgradeCategory) && selectedUpgradeCategory !== track.category;

            const cardTheme =
              track.category === 'barn'
                ? {
                    frame: 'border-[#FED7AA] hover:border-[#F97316]',
                    imgBg: 'from-[#FFEDD5] via-[#FFF7ED] to-[#FEE2E2]',
                    tag: 'text-[#C2410C]',
                    btn: 'from-[#EA580C] to-[#E11D48]',
                    outlineBtn: 'border-[#FB923C]/50 text-[#C2410C] bg-[#FFF7ED] hover:bg-[#FFEDD5]',
                    activeTab: 'border-[#FB923C] text-[#C2410C]',
                  }
                : track.category === 'silo'
                ? {
                    frame: 'border-[#FDE68A] hover:border-[#F59E0B]',
                    imgBg: 'from-[#FEF3C7] via-[#FFFBEB] to-[#FEF9C3]',
                    tag: 'text-[#B45309]',
                    btn: 'from-[#D97706] to-[#EA580C]',
                    outlineBtn: 'border-[#F59E0B]/50 text-[#B45309] bg-[#FFFBEB] hover:bg-[#FEF3C7]',
                    activeTab: 'border-[#F59E0B] text-[#B45309]',
                  }
                : {
                    frame: 'border-[#BAE6FD] hover:border-[#0EA5E9]',
                    imgBg: 'from-[#DCFCE7] via-[#F0FDF4] to-[#E0F2FE]',
                    tag: 'text-[#0369A1]',
                    btn: 'from-[#0284C7] to-[#0D9488]',
                    outlineBtn: 'border-[#38BDF8]/50 text-[#0369A1] bg-[#F0F9FF] hover:bg-[#E0F2FE]',
                    activeTab: 'border-[#38BDF8] text-[#0369A1]',
                  };

            return (
              <article
                key={track.category}
                className={`group bg-white border rounded-2xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-18px_rgba(24,36,28,0.35)] min-w-0 ${cardTheme.frame}`}
              >
                {/* Compact Header with Smaller Barn/Silo/Land Illustration */}
                <div className={`px-4 py-3.5 border-b border-[#E2E6DF]/70 flex items-center gap-3.5 bg-gradient-to-br ${cardTheme.imgBg}`}>
                  <div className="w-16 h-16 sm:w-20 sm:h-20 shrink-0 rounded-xl bg-white/80 border border-white flex items-center justify-center p-1.5 shadow-xs">
                    <SafeImage
                      src={getServiceImage(track.category, siteImages)}
                      alt={track.title}
                      fallbackLabel={getServiceCategoryLabel(track.category)}
                      className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span className={`text-[11px] font-bold ${cardTheme.tag}`}>
                        {selectedDays} ngày
                      </span>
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
                    </div>
                    <h3 className="text-base font-bold text-[#18241C] leading-snug">
                      {track.title}
                    </h3>
                    <p className="text-[11px] text-[#526056] mt-0.5 truncate">
                      {track.materialsList}
                    </p>
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col gap-3 min-w-0">
                  {/* Duration selector: 1 ngày | 15 ngày | 30 ngày */}
                  <div>
                    <p className="text-xs font-semibold text-[#526056] mb-1.5">
                      Chọn thời hạn
                    </p>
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
                            className={`py-2 px-1 rounded-lg text-center transition-all cursor-pointer ${
                              active
                                ? `bg-white text-[#18241C] shadow-xs border ${cardTheme.activeTab}`
                                : 'text-[#526056] hover:text-[#18241C]'
                            }`}
                          >
                            <span className="block text-xs font-semibold leading-tight">
                              {days} ngày
                            </span>
                            <span
                              className={`block font-price text-[11px] mt-0.5 tabular-nums ${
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

                  {/* Compact Validity + Rule + Note Box */}
                  <div className="px-3 py-2.5 rounded-xl bg-[#F7F8F5] border border-[#E2E6DF] text-xs space-y-1.5">
                    <p className="font-semibold text-[#18241C] leading-snug">
                      Hiệu lực: <span className="text-[#1E6B43]">{selectedDays} ngày</span>{' '}
                      <span className="font-normal text-[#526056]">
                        (Lịch: {formatDateShort(today)} → {formatDateShort(endPreview)})
                      </span>
                    </p>
                    <p className="text-[11px] text-[#526056] leading-relaxed">
                      <span className="font-semibold text-[#18241C]">Quy định:</span>{' '}
                      Vui lòng mua từ 7:00 giờ sáng đến 22:00 giờ tối cùng ngày, đồ được làm mới sau 23:00 giờ tối cùng ngày.
                    </p>
                    <p className="text-[11px] font-semibold text-[#9A660C] leading-snug">
                      Lưu ý: mua 9 trước rồi mua 80 món sau.
                    </p>
                    <p className="text-[11px] font-medium text-[#145333] leading-snug">
                      {track.friendLine}
                    </p>
                  </div>

                  {isOtherUpgradeInCart && (
                    <p className="text-[11px] font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                      Trong giỏ đã chọn gói khác (giới hạn 1 gói/lượt vì 89 món/ngày).
                    </p>
                  )}

                  {/* Price & Two Action Buttons */}
                  <div className="mt-auto pt-1 space-y-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-2">
                        <span className="font-price text-xl font-extrabold text-[#C2410C] tabular-nums">
                          {formatVND(unitPrice)}
                        </span>
                        {discountPct > 0 && (
                          <span className="font-price text-xs text-[#78857C] line-through tabular-nums">
                            {formatVND(selectedPkg.price)}
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-[#526056]">/{selectedDays} ngày</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={!inStock}
                        onClick={(e) => onAddService(selectedPkg, 1, e.currentTarget)}
                        className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2.5 text-xs font-bold rounded-xl border transition-all whitespace-nowrap cursor-pointer ${
                          inStock
                            ? cardTheme.outlineBtn
                            : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                        }`}
                      >
                        <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                        <span>{inStock ? 'Thêm giỏ hàng' : 'Hết hàng'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={!inStock}
                        onClick={(e) => onBuyNowService(selectedPkg, 1, e.currentTarget)}
                        className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2.5 text-xs font-bold text-white rounded-xl transition-all whitespace-nowrap ${
                          inStock
                            ? `bg-gradient-to-r hover:opacity-95 shadow-xs cursor-pointer ${cardTheme.btn}`
                            : 'bg-slate-400 cursor-not-allowed'
                        }`}
                      >
                        <Zap className="w-3.5 h-3.5 shrink-0" />
                        <span>{inStock ? 'Mua ngay' : 'Hết hàng'}</span>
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
