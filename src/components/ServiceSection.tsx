import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronDown,
  RefreshCw,
  ShoppingBag,
  Zap,
} from 'lucide-react';
import type { ServiceCategory, ServicePackage, SiteImageMap } from '../types/store';
import { TEMPLATE_SERVICES } from '../data/catalog';
import {
  formatDateShort,
  formatDiscountPercent,
  formatVND,
  getDiscountedPrice,
  getInclusiveEndDate,
  getServiceCategoryLabel,
  getServiceDurationDays,
  getServiceImage,
  getVietnamToday,
  isAfter22hOrBefore7hVN,
  normalizeDiscountPercent,
  UPGRADE_SERVICE_NOTICE,
} from '../lib/format';
import { MaterialCalculator } from './MaterialCalculator';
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
}> = [
  {
    category: 'barn',
    title: 'Barn (Nâng kho vật phẩm)',
    materialsList: 'Bu lông, Ván, Băng keo',
  },
  {
    category: 'silo',
    title: 'Silo (Nâng kho nông sản)',
    materialsList: 'Đinh, Bảng gỗ, Ốc vít',
  },
  {
    category: 'land',
    title: 'Land (Mở đất)',
    materialsList: 'Sổ đỏ, Búa gỗ, Cọc đất',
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
  const [openDropdown, setOpenDropdown] = useState<'barn' | 'silo' | 'land' | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!openDropdown) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target || !target.closest('[data-duration-dropdown="true"]')) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [openDropdown]);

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
          .map((s) => normalizeDiscountPercent(s.discountPercent))
      );
      const maxDiscB = Math.max(
        0,
        ...services
          .filter((s) => s.active && s.category === b.category)
          .map((s) => normalizeDiscountPercent(s.discountPercent))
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
      ref={sectionRef}
      id="services"
      className="scroll-mt-28 max-w-6xl mx-auto px-3.5 sm:px-6 py-10 sm:py-16 border-t border-[#D8E5DA] dark:border-[#263D40]"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-5 sm:mb-6">
        <div>
          <p className="text-xs font-semibold text-[#1B5E37] dark:text-[#63CF92] mb-1.5">
            Dịch vụ nâng kho &amp; mở đất
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1A2820] dark:text-[#EBF2EE]">
            Nâng Kho - Mở Đất
          </h2>
        </div>
      </div>

      {/* Policy + Schedule & Renewal notice bar */}
      <div className="mb-5 sm:mb-6 px-4 sm:px-5 py-4 bg-[#EDF6F0] dark:bg-[#1A352F] border border-[#BFD8C6] dark:border-[#2E554B] rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-sm text-[#1A2820] dark:text-[#EBF2EE]">
          <CalendarClock className="w-4 h-4 text-[#1B5E37] dark:text-[#63CF92] shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-[#1B5E37] dark:text-[#63CF92] leading-relaxed">
              {UPGRADE_SERVICE_NOTICE}
            </p>
            <p className="text-xs text-[#7C5206] dark:text-[#F3CE73] font-semibold mt-1">
              Barn, Silo, Land chỉ được chọn 1 gói vì game giới hạn lượt mua 89 món/ngày.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenUpgradeGuide && (
            <button
              type="button"
              onClick={onOpenUpgradeGuide}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 h-9 text-xs font-semibold text-[#1A2820] dark:text-[#EBF2EE] bg-white dark:bg-[#162628] border border-[#D8E5DA] dark:border-[#325054] rounded-xl hover:bg-[#FAF7EF] dark:hover:bg-[#1C2F32] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#1B5E37] dark:text-[#63CF92]" />
              <span>Hướng dẫn mua</span>
            </button>
          )}
          {onOpenRenewals && (
            <button
              type="button"
              onClick={onOpenRenewals}
              className="inline-flex items-center justify-center gap-1.5 px-4 h-9 text-xs font-semibold text-[#1B5E37] dark:text-[#63CF92] bg-white dark:bg-[#162628] border border-[#BFD8C6] dark:border-[#2E554B] rounded-xl hover:bg-[#E8F3EC] dark:hover:bg-[#22383B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Xem lịch &amp; Gia hạn</span>
            </button>
          )}
        </div>
      </div>

      {isLateHours && (
        <div className="mb-5 flex items-start gap-2.5 rounded-2xl border border-[#FCA5A5] dark:border-[#603437] bg-[#FEF2F2] dark:bg-[#311F21] px-4 py-3 text-xs sm:text-sm font-medium text-[#991B1B] dark:text-[#F6A49C]">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B42318] dark:text-[#F6A49C]" />
          <p>
            Quy định: Mua từ 7:00 giờ sáng đến 22:00 giờ tối , đồ được làm mới sau 23:00 giờ tối cùng ngày
          </p>
        </div>
      )}

      {/* Category Filter Tabs */}
      <div className="flex items-center justify-between flex-wrap gap-3 mb-5">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#EDF6F0] dark:bg-[#1C2F32] border border-[#D8E5DA] dark:border-[#2A4346] rounded-xl">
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
                  ? 'bg-white dark:bg-[#1A352F] text-[#1B5E37] dark:text-[#63CF92] shadow-xs'
                  : 'text-[#4F6357] dark:text-[#ADC2BC] hover:text-[#1A2820] dark:hover:text-[#EBF2EE]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3 Compact Unified Service Cards */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <div
              key={i}
              className="bg-white dark:bg-[#162628] border border-[#D8E5DA] dark:border-[#2A4346] rounded-2xl p-5 animate-pulse space-y-3"
            >
              <div className="h-24 w-24 mx-auto bg-[#FAF7EF] dark:bg-[#1C2F32] rounded-xl" />
              <div className="h-4 w-2/3 mx-auto bg-[#EDF6F0] dark:bg-[#1A352F] rounded" />
              <div className="h-10 w-full bg-[#EDF6F0] dark:bg-[#1A352F] rounded" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {visibleTracks.map((track) => {
            const selectedDays = selectedDurationMap[track.category];
            const selectedPkg = resolvePackage(track.category, selectedDays);
            const inStock = selectedPkg.inStock !== false;
            const discountPct = normalizeDiscountPercent(selectedPkg.discountPercent);
            const unitPrice = getDiscountedPrice(
              selectedPkg.price,
              discountPct,
              selectedPkg.discountAmount
            );
            const endPreview = getInclusiveEndDate(today, selectedDays);
            const isOtherUpgradeInCart =
              Boolean(selectedUpgradeCategory) && selectedUpgradeCategory !== track.category;
            const dropdownOpen = openDropdown === track.category;

            const cardTheme =
              track.category === 'barn'
                ? {
                    frame: 'border-[#B7D5C1] dark:border-[#325054] hover:border-[#2D8A52]',
                    imgBg: 'from-[#FAF7EF] to-[#FBF3DC]',
                    tag: 'text-[#7C5206] dark:text-[#F3CE73]',
                    outlineBtn: 'border-[#BFD8C6] dark:border-[#2E554B] text-[#1B5E37] dark:text-[#63CF92] bg-[#EDF6F0] dark:bg-[#1A352F] hover:bg-[#E8F3EC]',
                  }
                : track.category === 'silo'
                ? {
                    frame: 'border-[#E0C070] dark:border-[#5C4E26] hover:border-[#E5A922]',
                    imgBg: 'from-[#FBF3DC] to-[#FEF3C7]',
                    tag: 'text-[#B45309] dark:text-[#F5CC65]',
                    outlineBtn: 'border-[#EAD28F] dark:border-[#5C4E26] text-[#7C5206] dark:text-[#F3CE73] bg-[#FBF3DC] dark:bg-[#2B291C] hover:bg-[#FEF3C7]',
                  }
                : {
                    frame: 'border-[#AFCFB9] dark:border-[#2E554B] hover:border-[#2D8A52]',
                    imgBg: 'from-[#EDF6F0] to-[#DCFCE7]',
                    tag: 'text-[#1B5E37] dark:text-[#63CF92]',
                    outlineBtn: 'border-[#BFD8C6] dark:border-[#2E554B] text-[#1B5E37] dark:text-[#63CF92] bg-[#EDF6F0] dark:bg-[#1A352F] hover:bg-[#E8F3EC]',
                  };

            return (
              <article
                key={track.category}
                className={`group bg-white dark:bg-[#162628] border-[1.5px] rounded-2xl overflow-visible flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_12px_28px_-18px_rgba(27,94,55,0.3)] min-w-0 ${cardTheme.frame}`}
              >
                {/* Compact Header with Barn/Silo/Land Illustration */}
                <div
                  className={`px-4 py-3.5 rounded-t-[14px] border-b border-[#D8E5DA]/80 dark:border-[#2A4346] flex items-center gap-3.5 bg-gradient-to-br ${cardTheme.imgBg}`}
                >
                  <div className="w-[70px] h-[70px] sm:w-20 sm:h-20 shrink-0 rounded-xl bg-white dark:bg-[#1C2F32] border border-[#D8E5DA]/70 dark:border-[#2F4B4F] flex items-center justify-center p-1.5 shadow-xs">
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
                          -{formatDiscountPercent(discountPct)}%
                        </span>
                      )}
                      {!inStock && (
                        <span className="rounded-md bg-slate-200 dark:bg-[#213437] px-1.5 py-0.5 text-[11px] font-bold text-slate-700 dark:text-[#ADC2BC]">
                          Hết hàng
                        </span>
                      )}
                    </div>
                    <h3 className="text-base font-bold text-[#1A2820] dark:text-[#EBF2EE] leading-snug">
                      {track.title}
                    </h3>
                    {(selectedPkg.materialsSummary ?? '').trim() && (
                      <p className="text-xs text-[#4F6357] dark:text-[#ADC2BC] mt-0.5 truncate">
                        {(selectedPkg.materialsSummary ?? '').trim()}
                      </p>
                    )}
                  </div>
                </div>

                <div className="p-4 flex-1 flex flex-col gap-3 min-w-0">
                  {/* Duration Selector Dropdown */}
                  <div data-duration-dropdown="true" className="relative">
                    <p className="text-xs font-semibold text-[#4F6357] dark:text-[#ADC2BC] mb-1.5">
                      Chọn thời hạn
                    </p>
                    <button
                      type="button"
                      aria-haspopup="listbox"
                      aria-expanded={dropdownOpen}
                      onClick={() =>
                        setOpenDropdown((prev) =>
                          prev === track.category ? null : track.category
                        )
                      }
                      className="w-full flex items-center justify-between gap-2 px-3.5 h-11 rounded-xl bg-[#FAF7EF] dark:bg-[#1C2F32] border border-[#CFE0D4] dark:border-[#325054] text-left hover:border-[#1B5E37] dark:hover:border-[#63CF92] transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <span className="text-sm font-bold text-[#1A2820] dark:text-[#EBF2EE]">
                          {selectedDays} ngày
                        </span>
                        <span className="text-[#78857C]">•</span>
                        <span className="font-price text-sm font-extrabold text-[#DC2626] dark:text-[#F87171] tabular-nums">
                          {formatVND(unitPrice)}
                        </span>
                        {discountPct > 0 && (
                          <span className="rounded bg-[#FEE2E2] dark:bg-[#492528] text-[#B91C1C] dark:text-[#F6A49C] text-[10px] font-bold px-1.5 py-0.5">
                            -{formatDiscountPercent(discountPct)}%
                          </span>
                        )}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-[#4F6357] dark:text-[#ADC2BC] shrink-0 transition-transform duration-200 ${
                          dropdownOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    <div
                      role="listbox"
                      aria-label={`Chọn thời hạn ${track.title}`}
                      className={`absolute left-0 right-0 mt-1.5 rounded-xl bg-white dark:bg-[#162628] border border-[#CFE0D4] dark:border-[#325054] shadow-xl z-20 overflow-hidden origin-top transition-all duration-200 ${
                        dropdownOpen
                          ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
                          : 'opacity-0 scale-95 -translate-y-1 pointer-events-none'
                      }`}
                    >
                      <div className="p-1.5 space-y-0.5">
                        {DURATION_OPTIONS.map((days) => {
                          const optPkg = resolvePackage(track.category, days);
                          const optPct = normalizeDiscountPercent(optPkg.discountPercent);
                          const optPrice = getDiscountedPrice(
                            optPkg.price,
                            optPct,
                            optPkg.discountAmount
                          );
                          const active = selectedDays === days;
                          return (
                            <button
                              key={days}
                              role="option"
                              aria-selected={active}
                              type="button"
                              onClick={() => {
                                setSelectedDurationMap((prev) => ({
                                  ...prev,
                                  [track.category]: days,
                                }));
                                setOpenDropdown(null);
                              }}
                              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-left transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#EDF6F0] dark:bg-[#1A352F] text-[#1B5E37] dark:text-[#63CF92]'
                                  : 'text-[#1A2820] dark:text-[#EBF2EE] hover:bg-[#FAF7EF] dark:hover:bg-[#1C2F32]'
                              }`}
                            >
                              <span className="flex items-center gap-2 min-w-0">
                                <span className="text-xs sm:text-sm font-bold">{days} ngày</span>
                                <span className="font-price text-xs font-bold text-[#DC2626] dark:text-[#F87171] tabular-nums">
                                  {formatVND(optPrice)}
                                </span>
                                {optPct > 0 && (
                                  <span className="text-[10px] font-bold text-[#B91C1C] dark:text-[#F6A49C]">
                                    (-{formatDiscountPercent(optPct)}%)
                                  </span>
                                )}
                              </span>
                              {active && (
                                <Check className="w-4 h-4 text-[#1B5E37] dark:text-[#63CF92] shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Highlighted Schedule + Format + Rule + Note Box */}
                  <div className="px-3.5 py-2.5 rounded-xl bg-[#FAF7EF] dark:bg-[#1C2F32] border border-[#E6DFD2] dark:border-[#2A4346] text-xs space-y-2">
                    <div className="flex items-center gap-2 rounded-lg bg-[#EDF6F0] dark:bg-[#1A352F] border border-[#BFD8C6] dark:border-[#2E554B] px-2.5 py-2">
                      <CalendarDays className="w-4 h-4 text-[#1B5E37] dark:text-[#63CF92] shrink-0" />
                      <p className="text-xs font-extrabold text-[#1B5E37] dark:text-[#63CF92] leading-snug tabular-nums">
                        {formatDateShort(today)} → {formatDateShort(endPreview)}{' '}
                        <span className="font-semibold text-[#1A2820] dark:text-[#EBF2EE]">
                          ({selectedDays} ngày)
                        </span>
                      </p>
                    </div>

                    <p className="text-[11px] sm:text-xs font-bold text-[#1A2820] dark:text-[#EBF2EE] leading-snug">
                      Hình thức: <span className="text-[#1B5E37] dark:text-[#63CF92]">Treo cố định 1acc</span>
                    </p>

                    <p className="text-[11px] sm:text-xs text-[#4F6357] dark:text-[#C5D6D1] leading-relaxed">
                      <span className="font-semibold text-[#1A2820] dark:text-[#EBF2EE]">
                        Quy định:
                      </span>{' '}
                      Mua từ 7:00 giờ sáng đến 22:00 giờ tối , đồ được làm mới sau 23:00 giờ tối cùng ngày
                    </p>

                    <p className="text-[11px] sm:text-xs font-semibold text-[#7C5206] dark:text-[#F3CE73] leading-snug">
                      Lưu ý: mua 9 trước rồi mua 80 món sau.
                    </p>
                  </div>

                  {isOtherUpgradeInCart && (
                    <p className="text-xs font-semibold text-[#7C5206] dark:text-[#F3CE73] bg-[#FBF3DC] dark:bg-[#2B291C] border border-[#EAD28F] dark:border-[#5C4E26] rounded-xl px-3 py-2">
                      Trong giỏ đã chọn gói khác (giới hạn 1 gói/lượt vì 89 món/ngày).
                    </p>
                  )}

                  {/* Price & Two Action Buttons */}
                  <div className="mt-auto pt-1 space-y-2.5">
                    <div className="flex items-baseline justify-between gap-2 rounded-xl bg-[#FBF3DC]/80 dark:bg-[#2B291C] border border-[#EAD28F] dark:border-[#635124] px-3 py-2">
                      <div className="flex items-baseline gap-2">
                        <span className="font-price text-xl font-black text-[#DC2626] dark:text-[#F87171] tabular-nums">
                          {formatVND(unitPrice)}
                        </span>
                        {discountPct > 0 && (
                          <span className="font-price text-xs text-[#78857C] dark:text-[#9BB5AE] line-through tabular-nums">
                            {formatVND(selectedPkg.price)}
                          </span>
                        )}
                      </div>
                      <span className="text-xs font-medium text-[#6B5E4A] dark:text-[#ADC2BC]">
                        /{selectedDays} ngày
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={!inStock}
                        onClick={(e) => onAddService(selectedPkg, 1, e.currentTarget)}
                        className={`inline-flex items-center justify-center gap-1.5 px-2.5 h-10 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap cursor-pointer ${
                          inStock
                            ? cardTheme.outlineBtn
                            : 'bg-slate-100 dark:bg-[#1C2F32] text-slate-400 border-slate-200 dark:border-[#2A4346] cursor-not-allowed'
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

      <MaterialCalculator
        services={services}
        onAddServiceSets={onAddService}
      />
    </section>
  );
}
