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
      className="scroll-mt-28 max-w-6xl mx-auto px-3.5 sm:px-6 py-10 sm:py-16 border-t border-[#D8E5DA]"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-5 sm:mb-6">
        <div>
          <p className="text-xs font-semibold text-[#1B5E37] mb-1.5">Dịch vụ nâng kho &amp; mở đất</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1A2820]">
            Nâng Kho - Mở Đất
          </h2>
        </div>
      </div>

      {/* Policy + Schedule & Renewal notice bar */}
      <div className="mb-5 sm:mb-6 px-4 sm:px-5 py-4 bg-[#EDF6F0] border border-[#BFD8C6] rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-sm text-[#1A2820]">
          <CalendarClock className="w-4 h-4 text-[#1B5E37] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-[#1B5E37] leading-relaxed">{UPGRADE_SERVICE_NOTICE}</p>
            <p className="text-xs text-[#7C5206] font-semibold mt-1">
              Barn, Silo, Land chỉ được chọn 1 gói vì game giới hạn lượt mua 89 món/ngày.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenUpgradeGuide && (
            <button
              type="button"
              onClick={onOpenUpgradeGuide}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 h-9 text-xs font-semibold text-[#1A2820] bg-white border border-[#D8E5DA] rounded-xl hover:bg-[#FAF7EF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#1B5E37]" />
              <span>Hướng dẫn mua</span>
            </button>
          )}
          {onOpenRenewals && (
            <button
              type="button"
              onClick={onOpenRenewals}
              className="inline-flex items-center justify-center gap-1.5 px-4 h-9 text-xs font-semibold text-[#1B5E37] bg-white border border-[#BFD8C6] rounded-xl hover:bg-[#E8F3EC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Xem lịch &amp; Gia hạn</span>
            </button>
          )}
        </div>
      </div>

      {isLateHours && (
        <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-xs sm:text-sm font-medium text-[#991B1B]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B42318]" />
          <p>
            Quy định: Vui lòng mua từ 7:00 giờ sáng đến 22:00 giờ tối cùng ngày, đồ được làm mới sau 23:00 giờ tối cùng ngày.
          </p>
        </div>
      )}

      {/* Category Filter Tabs */}
      <div className="flex items-center justify-between flex-wrap gap-3 mb-5">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#EDF6F0] border border-[#D8E5DA] rounded-xl">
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
              className={`px-3 h-8 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                catFilter === tab.value
                  ? 'bg-white text-[#1B5E37] shadow-xs'
                  : 'text-[#4F6357] hover:text-[#1A2820]'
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
            <div key={i} className="bg-white border border-[#D8E5DA] rounded-2xl p-5 animate-pulse space-y-3">
              <div className="h-24 w-24 mx-auto bg-[#FAF7EF] rounded-xl" />
              <div className="h-4 w-2/3 mx-auto bg-[#EDF6F0] rounded" />
              <div className="h-10 w-full bg-[#EDF6F0] rounded" />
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
                    frame: 'border-[#D8E5DA] hover:border-[#2D8A52]/60',
                    imgBg: 'from-[#FAF7EF] to-[#FBF3DC]',
                    tag: 'text-[#7C5206]',
                    activeTab: 'border-[#EAD28F] text-[#7C5206]',
                    outlineBtn: 'border-[#BFD8C6] text-[#1B5E37] bg-[#EDF6F0] hover:bg-[#E8F3EC]',
                  }
                : track.category === 'silo'
                ? {
                    frame: 'border-[#EAD28F] hover:border-[#E5A922]',
                    imgBg: 'from-[#FBF3DC] to-[#FEF3C7]',
                    tag: 'text-[#B45309]',
                    activeTab: 'border-[#EAD28F] text-[#7C5206]',
                    outlineBtn: 'border-[#EAD28F] text-[#7C5206] bg-[#FBF3DC] hover:bg-[#FEF3C7]',
                  }
                : {
                    frame: 'border-[#BFD8C6] hover:border-[#2D8A52]',
                    imgBg: 'from-[#EDF6F0] to-[#DCFCE7]',
                    tag: 'text-[#1B5E37]',
                    activeTab: 'border-[#BFD8C6] text-[#1B5E37]',
                    outlineBtn: 'border-[#BFD8C6] text-[#1B5E37] bg-[#EDF6F0] hover:bg-[#E8F3EC]',
                  };

            return (
              <article
                key={track.category}
                className={`group bg-white border rounded-2xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-18px_rgba(27,94,55,0.3)] min-w-0 ${cardTheme.frame}`}
              >
                {/* Compact Header with Barn/Silo/Land Illustration */}
                <div className={`px-4 py-3.5 border-b border-[#D8E5DA]/80 flex items-center gap-3.5 bg-gradient-to-br ${cardTheme.imgBg}`}>
                  <div className="w-[72px] h-[72px] sm:w-20 sm:h-20 shrink-0 rounded-xl bg-white border border-[#D8E5DA]/70 flex items-center justify-center p-1.5 shadow-xs">
                    <SafeImage
                      src={getServiceImage(track.category, siteImages)}
                      alt={track.title}
                      fallbackLabel={getServiceCategoryLabel(track.category)}
                      className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span className={`text-xs font-bold ${cardTheme.tag}`}>
                        {selectedDays} ngày
                      </span>
                      {discountPct > 0 && (
                        <span className="rounded-md bg-[#B91C1C] px-1.5 py-0.5 font-price text-[11px] font-bold text-white">
                          -{discountPct}%
                        </span>
                      )}
                      {!inStock && (
                        <span className="rounded-md bg-slate-200 px-1.5 py-0.5 text-[11px] font-bold text-slate-700">
                          Hết hàng
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-[#1A2820] leading-snug">
                      {track.title}
                    </h3>
                    <p className="text-xs text-[#4F6357] mt-0.5 truncate">
                      {track.materialsList}
                    </p>
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col gap-3 min-w-0">
                  {/* Duration selector: 1 ngày | 15 ngày | 30 ngày */}
                  <div>
                    <p className="text-xs font-semibold text-[#4F6357] mb-1.5">
                      Chọn thời hạn
                    </p>
                    <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#FAF7EF] border border-[#E6DFD2] rounded-xl">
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
                                ? `bg-white text-[#1A2820] shadow-xs border ${cardTheme.activeTab}`
                                : 'text-[#4F6357] hover:text-[#1A2820] border border-transparent'
                            }`}
                          >
                            <span className="block text-xs font-semibold leading-tight">
                              {days} ngày
                            </span>
                            <span
                              className={`block font-price text-[11px] mt-0.5 tabular-nums ${
                                active ? 'font-bold text-[#B45309]' : 'text-[#4F6357]'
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
                  <div className="px-3.5 py-2.5 rounded-xl bg-[#FAF7EF] border border-[#E6DFD2] text-xs space-y-1.5">
                    <p className="font-semibold text-[#1A2820] leading-snug">
                      Hiệu lực: <span className="text-[#1B5E37]">{selectedDays} ngày</span>{' '}
                      <span className="font-normal text-[#4F6357]">
                        (Lịch: {formatDateShort(today)} → {formatDateShort(endPreview)})
                      </span>
                    </p>
                    <p className="text-[11px] sm:text-xs text-[#4F6357] leading-relaxed">
                      <span className="font-semibold text-[#1A2820]">Quy định:</span>{' '}
                      Vui lòng mua từ 7:00 giờ sáng đến 22:00 giờ tối cùng ngày, đồ được làm mới sau 23:00 giờ tối cùng ngày.
                    </p>
                    <p className="text-[11px] sm:text-xs font-semibold text-[#7C5206] leading-snug">
                      Lưu ý: mua 9 trước rồi mua 80 món sau.
                    </p>
                    <p className="text-[11px] sm:text-xs font-medium text-[#1B5E37] leading-snug">
                      {track.friendLine}
                    </p>
                  </div>

                  {isOtherUpgradeInCart && (
                    <p className="text-xs font-semibold text-[#7C5206] bg-[#FBF3DC] border border-[#EAD28F] rounded-xl px-3 py-2">
                      Trong giỏ đã chọn gói khác (giới hạn 1 gói/lượt vì 89 món/ngày).
                    </p>
                  )}

                  {/* Price & Two Action Buttons */}
                  <div className="mt-auto pt-1 space-y-2.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="flex items-baseline gap-2">
                        <span className="font-price text-xl font-extrabold text-[#B45309] tabular-nums">
                          {formatVND(unitPrice)}
                        </span>
                        {discountPct > 0 && (
                          <span className="font-price text-xs text-[#78857C] line-through tabular-nums">
                            {formatVND(selectedPkg.price)}
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-[#4F6357]">/{selectedDays} ngày</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={!inStock}
                        onClick={(e) => onAddService(selectedPkg, 1, e.currentTarget)}
                        className={`inline-flex items-center justify-center gap-1.5 px-2.5 h-10 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap cursor-pointer ${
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
                        className={`inline-flex items-center justify-center gap-1.5 px-2.5 h-10 text-xs font-bold text-white rounded-xl transition-colors whitespace-nowrap ${
                          inStock
                            ? 'bg-[#1B5E37] hover:bg-[#14482a] shadow-xs cursor-pointer'
                            : 'bg-slate-400 cursor-not-allowed'
                        }`}
                      >
                        <Zap className="w-3.5 h-3.5 shrink-0 text-[#F3CE73]" />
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
