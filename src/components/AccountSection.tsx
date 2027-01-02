import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Bookmark,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Heart,
  Image as ImageIcon,
  Images,
  Package,
  PackageOpen,
  Search,
  ShieldCheck,
  ShieldOff,
  ShoppingBag,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import type { HayDayAccount, ShopSettings, SiteImageMap } from '../types/store';
import {
  formatDiamondsDisplay,
  formatDiscountPercent,
  formatNumber,
  formatShortCoins,
  formatVND,
  getAccountImages,
  getAccountStatusLabel,
  getDiscountedPrice,
  getEmptyBarnDepositAmount,
  normalizeDiscountPercent,
  parseFarmInfoLines,
  resolveAccountWarranty,
  sortByDiscountFirst,
} from '../lib/format';
import { SafeImage } from './SafeImage';

interface AccountSectionProps {
  accounts: HayDayAccount[];
  siteImages: SiteImageMap;
  shopSettings?: ShopSettings;
  showIllustrationLabel?: boolean;
  loading: boolean;
  sectionFilter?: 'all' | 'kho_co_do' | 'kho_trong';
  savedIds?: string[];
  recentlyViewedIds?: string[];
  onToggleSave?: (accountId: string) => void;
  onViewDetail: (account: HayDayAccount) => void;
  onAddToCart: (account: HayDayAccount, sourceEl?: HTMLElement | null) => void;
  onBuyNow: (account: HayDayAccount, sourceEl?: HTMLElement | null) => void;
}

type SortKey =
  | 'default'
  | 'price_asc'
  | 'price_desc'
  | 'level_asc'
  | 'level_desc'
  | 'barn_asc'
  | 'barn_desc';

type ViewFilterMode = 'all' | 'saved' | 'recent';

const SORT_OPTIONS: Array<{ key: SortKey; label: string; shortLabel: string }> = [
  { key: 'default', label: 'Mặc định (Ưu tiên giảm giá)', shortLabel: 'Mặc định' },
  { key: 'price_asc', label: 'Giá: Thấp → Cao', shortLabel: 'Giá ↑' },
  { key: 'price_desc', label: 'Giá: Cao → Thấp', shortLabel: 'Giá ↓' },
  { key: 'level_asc', label: 'Level: Thấp → Cao', shortLabel: 'Level ↑' },
  { key: 'level_desc', label: 'Level: Cao → Thấp', shortLabel: 'Level ↓' },
  { key: 'barn_asc', label: 'Kho Barn: Thấp → Cao', shortLabel: 'Barn ↑' },
  { key: 'barn_desc', label: 'Kho Barn: Cao → Thấp', shortLabel: 'Barn ↓' },
];

function isEmptyWarehouse(acc: HayDayAccount): boolean {
  return acc.tier === 'kho_trong';
}

function getWarehouseLabel(acc: HayDayAccount): string {
  return isEmptyWarehouse(acc) ? 'Acc kho trống' : 'Acc kho có đồ';
}

function isAccountOutOfStock(acc: HayDayAccount): boolean {
  return acc.status === 'sold' || (acc.stockCount ?? 1) <= 0;
}

function applySort(list: HayDayAccount[], sortKey: SortKey): HayDayAccount[] {
  const sortGroup = (items: HayDayAccount[]): HayDayAccount[] => {
    if (sortKey === 'default') {
      return sortByDiscountFirst([...items].sort((a, b) => a.level - b.level));
    }
    const copy = [...items];
    switch (sortKey) {
      case 'price_asc':
        return copy.sort(
          (a, b) =>
            getDiscountedPrice(a.price, a.discountPercent, a.discountAmount) -
            getDiscountedPrice(b.price, b.discountPercent, b.discountAmount)
        );
      case 'price_desc':
        return copy.sort(
          (a, b) =>
            getDiscountedPrice(b.price, b.discountPercent, b.discountAmount) -
            getDiscountedPrice(a.price, a.discountPercent, a.discountAmount)
        );
      case 'level_asc':
        return copy.sort((a, b) => a.level - b.level);
      case 'level_desc':
        return copy.sort((a, b) => b.level - a.level);
      case 'barn_asc':
        return copy.sort((a, b) => a.barn - b.barn);
      case 'barn_desc':
        return copy.sort((a, b) => b.barn - a.barn);
      default:
        return copy;
    }
  };
  const inStockList = list.filter((a) => !isAccountOutOfStock(a));
  const outOfStockList = list.filter((a) => isAccountOutOfStock(a));
  return [...sortGroup(inStockList), ...sortGroup(outOfStockList)];
}

export function AccountSection({
  accounts,
  siteImages,
  shopSettings: _shopSettings,
  showIllustrationLabel = true,
  loading,
  sectionFilter = 'all',
  savedIds = [],
  recentlyViewedIds = [],
  onToggleSave,
  onViewDetail,
  onAddToCart,
  onBuyNow,
}: AccountSectionProps) {
  const [cardImgIdxMap, setCardImgIdxMap] = useState<Record<string, number>>({});
  const [expandedFarmInfoIds, setExpandedFarmInfoIds] = useState<Record<string, boolean>>({});
  const [levelQuery, setLevelQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('default');
  const [sortOpen, setSortOpen] = useState(false);
  const [viewMode, setViewMode] = useState<ViewFilterMode>('all');
  const sortRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!sortOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (sortRef.current && !sortRef.current.contains(e.target as Node)) {
        setSortOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [sortOpen]);

  const savedSet = useMemo(() => new Set(savedIds), [savedIds]);
  const recentOrderMap = useMemo(() => {
    const map = new Map<string, number>();
    recentlyViewedIds.forEach((id, idx) => map.set(id, idx));
    return map;
  }, [recentlyViewedIds]);

  const targetLevel = useMemo(() => {
    const digits = levelQuery.replace(/\D/g, '');
    if (!digits) return null;
    const num = Number(digits);
    return Number.isFinite(num) && num > 0 ? num : null;
  }, [levelQuery]);

  const baseAccounts = useMemo(() => {
    if (viewMode === 'saved') {
      return accounts.filter((a) => savedSet.has(a.id));
    }
    if (viewMode === 'recent') {
      return accounts
        .filter((a) => recentOrderMap.has(a.id))
        .sort((a, b) => (recentOrderMap.get(a.id) ?? 999) - (recentOrderMap.get(b.id) ?? 999));
    }
    return accounts;
  }, [accounts, viewMode, savedSet, recentOrderMap]);

  const levelFiltered = useMemo(() => {
    if (targetLevel === null) {
      return {
        exact: baseAccounts,
        suggestions: [] as HayDayAccount[],
      };
    }
    const pool =
      sectionFilter === 'all'
        ? baseAccounts
        : sectionFilter === 'kho_co_do'
        ? baseAccounts.filter((a) => !isEmptyWarehouse(a))
        : baseAccounts.filter((a) => isEmptyWarehouse(a));

    const exact = pool.filter((a) => a.level === targetLevel);
    const exactIds = new Set(exact.map((a) => a.id));
    const suggestions =
      exact.length < 3
        ? [...pool]
            .filter((a) => !exactIds.has(a.id))
            .sort((a, b) => {
              const distA = Math.abs(a.level - targetLevel);
              const distB = Math.abs(b.level - targetLevel);
              if (distA !== distB) return distA - distB;
              return a.level - b.level;
            })
            .slice(0, 6)
        : [];
    return { exact, suggestions };
  }, [baseAccounts, targetLevel, sectionFilter]);

  const sortedAccounts = useMemo(
    () =>
      viewMode === 'recent' && sortKey === 'default'
        ? [
            ...levelFiltered.exact.filter((a) => !isAccountOutOfStock(a)),
            ...levelFiltered.exact.filter((a) => isAccountOutOfStock(a)),
          ]
        : applySort(levelFiltered.exact, sortKey),
    [levelFiltered.exact, sortKey, viewMode]
  );

  const sortedSuggestions = useMemo(
    () =>
      sortKey === 'default'
        ? [
            ...levelFiltered.suggestions.filter((a) => !isAccountOutOfStock(a)),
            ...levelFiltered.suggestions.filter((a) => isAccountOutOfStock(a)),
          ]
        : applySort(levelFiltered.suggestions, sortKey),
    [levelFiltered.suggestions, sortKey]
  );

  const stockedAccounts = useMemo(
    () => sortedAccounts.filter((acc) => !isEmptyWarehouse(acc)),
    [sortedAccounts]
  );

  const emptyAccounts = useMemo(
    () => sortedAccounts.filter((acc) => isEmptyWarehouse(acc)),
    [sortedAccounts]
  );

  const savedCount = useMemo(
    () => accounts.filter((a) => savedSet.has(a.id)).length,
    [accounts, savedSet]
  );
  const recentCount = useMemo(
    () => accounts.filter((a) => recentOrderMap.has(a.id)).length,
    [accounts, recentOrderMap]
  );

  const activeSortMeta = SORT_OPTIONS.find((o) => o.key === sortKey) ?? SORT_OPTIONS[0];

  const renderCard = (acc: HayDayAccount) => {
    const stock = acc.stockCount ?? 1;
    const isOutOfStock = acc.status === 'sold' || stock <= 0;
    const isAvailable = acc.status === 'available' && stock > 0;
    const discountPct = normalizeDiscountPercent(acc.discountPercent);
    const finalPrice = getDiscountedPrice(acc.price, discountPct, acc.discountAmount);
    const statusLabel = isOutOfStock ? 'Hết hàng' : getAccountStatusLabel(acc.status);
    const isSaved = savedSet.has(acc.id);
    const empty = isEmptyWarehouse(acc);
    const farmInfoLines = parseFarmInfoLines(acc.farmInfo);
    const landDisplay =
      acc.landNote?.trim() ||
      (acc.landExpanded >= 100
        ? 'Đất cũ mở Full'
        : acc.landExpanded === 0
        ? 'Đất chưa mở'
        : `Mở ${acc.landExpanded}%`);

    const images = getAccountImages(acc.imageKey, acc.imageUrl, acc.imageUrls, siteImages);
    const hasMultipleImages = images.length > 1;
    const rawIdx = cardImgIdxMap[acc.id] ?? 0;
    const activeImgIdx = rawIdx < images.length ? rawIdx : 0;
    const levelDiff = targetLevel !== null ? acc.level - targetLevel : null;

    return (
      <article
        key={acc.id}
        className={`group bg-white dark:bg-[#162628] border-[1.5px] rounded-2xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 min-w-0 ${
          empty
            ? 'border-[#E0C070] dark:border-[#6A5A2E] hover:border-[#D49316] dark:hover:border-[#E5A922] shadow-[0_8px_24px_-14px_rgba(180,83,9,0.28)] dark:shadow-[0_10px_28px_-14px_rgba(0,0,0,0.48)]'
            : 'border-[#AFCFB9] dark:border-[#345B5F] hover:border-[#2D8A52] dark:hover:border-[#5CC88A] shadow-[0_8px_24px_-14px_rgba(27,94,55,0.28)] dark:shadow-[0_10px_28px_-14px_rgba(0,0,0,0.48)]'
        }`}
      >
        {/* Top subtle accent stripe differentiating stocked vs empty */}
        <div
          className={`h-1 w-full ${
            empty
              ? 'bg-gradient-to-r from-[#D49316] via-[#E5A922] to-[#F3CE73]'
              : 'bg-gradient-to-r from-[#1B5E37] via-[#2D8A52] to-[#5CC88A]'
          }`}
        />

        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#FAF7EF] dark:bg-[#1C2F32]">
          <button
            type="button"
            onClick={() => onViewDetail(acc)}
            className="w-full h-full block text-left cursor-pointer"
          >
            <SafeImage
              src={images[activeImgIdx]}
              fallbackSrc={getAccountImages(acc.imageKey, undefined, undefined, siteImages)[0]}
              alt={`${acc.title} - ảnh ${activeImgIdx + 1}`}
              fallbackLabel={`LV ${acc.level}`}
              className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03] ${
                isOutOfStock ? 'grayscale brightness-75' : ''
              }`}
            />
          </button>

          {isOutOfStock && (
            <div className="pointer-events-none absolute inset-0 bg-[#1F2937]/50 backdrop-blur-[1px] flex items-center justify-center p-2">
              <span className="px-3 py-1 rounded-lg bg-[#111827]/85 border border-white/40 text-white text-xs sm:text-sm font-extrabold tracking-wide uppercase shadow-lg text-center">
                ĐÃ BÁN HẾT
              </span>
            </div>
          )}

          {levelDiff !== null && levelDiff !== 0 && (
            <span className="pointer-events-none absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-[#1B5E37]/90 text-white text-[10px] font-bold shadow-xs">
              {levelDiff > 0 ? `+${levelDiff}` : levelDiff} LV so với tìm
            </span>
          )}

          {hasMultipleImages && (
            <>
              <button
                type="button"
                aria-label="Ảnh trước"
                onClick={(e) => {
                  e.stopPropagation();
                  setCardImgIdxMap((prev) => ({
                    ...prev,
                    [acc.id]: (activeImgIdx - 1 + images.length) % images.length,
                  }));
                }}
                className="absolute left-1 sm:left-2 top-1/2 -translate-y-1/2 w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#18241C]/60 text-white flex items-center justify-center hover:bg-[#18241C]/85 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label="Ảnh sau"
                onClick={(e) => {
                  e.stopPropagation();
                  setCardImgIdxMap((prev) => ({
                    ...prev,
                    [acc.id]: (activeImgIdx + 1) % images.length,
                  }));
                }}
                className="absolute right-1 sm:right-2 top-1/2 -translate-y-1/2 w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-[#18241C]/60 text-white flex items-center justify-center hover:bg-[#18241C]/85 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <span className="pointer-events-none absolute top-2 right-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#1A2820]/75 text-white font-price text-[11px] font-semibold">
                <Images className="w-3 h-3" />
                {activeImgIdx + 1}/{images.length}
              </span>
              <div className="absolute bottom-1.5 inset-x-0 flex items-center justify-center gap-1 pointer-events-none">
                {images.map((_, dotIdx) => (
                  <span
                    key={dotIdx}
                    className={`h-1 sm:h-1.5 rounded-full transition-all ${
                      dotIdx === activeImgIdx ? 'w-3 sm:w-4 bg-white' : 'w-1 sm:w-1.5 bg-white/55'
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>

        {(showIllustrationLabel || onToggleSave) && (
          <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[#FAF7EF] dark:bg-[#1C2F32] border-b border-[#E6DFD2] dark:border-[#2A4346]">
            {showIllustrationLabel ? (
              <div className="flex items-center gap-1.5 text-[10px] font-medium text-[#4F6357] dark:text-[#ADC2BC] min-w-0">
                <ImageIcon className="w-3 h-3 text-[#1B5E37] dark:text-[#63CF92] shrink-0" />
                <span className="truncate">Ảnh minh họa</span>
              </div>
            ) : (
              <span />
            )}
            {onToggleSave && (
              <button
                type="button"
                aria-label={isSaved ? 'Bỏ lưu acc' : 'Lưu acc này'}
                aria-pressed={isSaved}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleSave(acc.id);
                }}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-bold transition-all cursor-pointer shrink-0 ${
                  isSaved
                    ? 'bg-[#E11D48] text-white border-[#E11D48]'
                    : 'bg-white dark:bg-[#162628] text-[#4F6357] dark:text-[#ADC2BC] border-[#D8E5DA] dark:border-[#325054] hover:border-[#E11D48] hover:text-[#E11D48]'
                }`}
              >
                <Heart className={`w-3 h-3 ${isSaved ? 'fill-current' : ''}`} />
                <span>{isSaved ? 'Đã thích' : 'Thích'}</span>
              </button>
            )}
          </div>
        )}

        <div className="p-3 sm:p-4 flex-1 flex flex-col min-w-0">
          {/* Metadata row with distinct symbol badge (icon + label) */}
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-[#4F6357] dark:text-[#ADC2BC] mb-1.5">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-semibold ${
                  empty
                    ? 'bg-[#FBF3DC] dark:bg-[#2B291C] text-[#7C5206] dark:text-[#F3CE73] border border-[#EAD28F]/80 dark:border-[#5C4E26]'
                    : 'bg-[#EDF6F0] dark:bg-[#1A352F] text-[#1B5E37] dark:text-[#63CF92] border border-[#BFD8C6] dark:border-[#2B5247]'
                }`}
              >
                {empty ? (
                  <PackageOpen className="w-3 h-3 shrink-0" />
                ) : (
                  <Package className="w-3 h-3 shrink-0" />
                )}
                <span>{getWarehouseLabel(acc)}</span>
              </span>
              <span
                className={
                  isAvailable
                    ? 'text-[#1B5E37] dark:text-[#63CF92] font-semibold'
                    : isOutOfStock
                    ? 'text-[#B42318] dark:text-[#F6A49C] font-semibold'
                    : 'text-[#7C5206] dark:text-[#F3CE73] font-semibold'
                }
              >
                • {statusLabel}
              </span>
            </div>
            {isAvailable && (
              <span className="font-mono text-[10px] font-semibold text-[#4F6357] dark:text-[#ADC2BC] tabular-nums">
                Còn {stock}
              </span>
            )}
          </div>

          <h3 className="text-[14px] sm:text-[15px] font-bold text-[#1A2820] dark:text-[#EBF2EE] leading-snug mb-2 line-clamp-2">
            <button
              type="button"
              onClick={() => onViewDetail(acc)}
              className="text-left hover:text-[#1B5E37] dark:hover:text-[#63CF92] transition-colors cursor-pointer"
            >
              {acc.title}
            </button>
          </h3>

          {/* Compact mini spec cards with crisp dark mode colors */}
          <div className="grid grid-cols-2 gap-1.5 mb-2">
            <div className="rounded-lg bg-[#FAF7EF] dark:bg-[#1C2F32] border border-[#EAD28F]/75 dark:border-[#2F4B4F] px-2.5 py-1.5 min-w-0">
              <p className="text-[10px] font-medium text-[#6B5E4A] dark:text-[#9BB5AE] leading-tight">
                Level
              </p>
              <p className="font-sans text-xs font-bold text-[#1A2820] dark:text-[#EBF2EE] tabular-nums leading-tight mt-0.5 break-words">
                LV {acc.level}
              </p>
            </div>
            <div className="rounded-lg bg-[#FAF7EF] dark:bg-[#1C2F32] border border-[#EAD28F]/75 dark:border-[#2F4B4F] px-2.5 py-1.5 min-w-0">
              <p className="text-[10px] font-medium text-[#6B5E4A] dark:text-[#9BB5AE] leading-tight">
                Barn / Silo
              </p>
              <p className="font-sans text-xs font-bold text-[#1A2820] dark:text-[#EBF2EE] tabular-nums leading-tight mt-0.5 break-words">
                {formatNumber(acc.barn)}/{formatNumber(acc.silo)}
              </p>
            </div>
            <div className="rounded-lg bg-[#FAF7EF] dark:bg-[#1C2F32] border border-[#EAD28F]/75 dark:border-[#2F4B4F] px-2.5 py-1.5 min-w-0">
              <p className="text-[10px] font-medium text-[#6B5E4A] dark:text-[#9BB5AE] leading-tight">
                Coin
              </p>
              <p className="font-sans text-xs font-bold text-[#1A2820] dark:text-[#EBF2EE] tabular-nums leading-tight mt-0.5 break-words">
                {formatShortCoins(acc.coins)}
              </p>
            </div>
            <div className="rounded-lg bg-[#FAF7EF] dark:bg-[#1C2F32] border border-[#EAD28F]/75 dark:border-[#2F4B4F] px-2.5 py-1.5 min-w-0">
              <p className="text-[10px] font-medium text-[#6B5E4A] dark:text-[#9BB5AE] leading-tight">
                Kim cương
              </p>
              <p className="font-sans text-xs font-bold text-[#1A2820] dark:text-[#EBF2EE] tabular-nums leading-tight mt-0.5 break-words">
                {formatDiamondsDisplay(acc.diamonds, acc.diamondsRandom)}
              </p>
            </div>
          </div>

          {/* Warehouse & Land status — Land is now visible on mobile too */}
          <div className="rounded-lg bg-[#EDF6F0]/70 dark:bg-[#1A352F] border border-[#D8E5DA] dark:border-[#2A4346] px-2.5 py-1.5 text-[11px] space-y-1 mb-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#4F6357] dark:text-[#ADC2BC] shrink-0">Kho:</span>
              <span className="font-semibold text-[#1A2820] dark:text-[#EBF2EE] text-right truncate">
                {acc.warehouseContents || (empty ? 'Kho trống' : 'Full đồ')}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#D8E5DA] dark:border-[#2A4346]">
              <span className="text-[#4F6357] dark:text-[#ADC2BC] shrink-0">Đất:</span>
              <span className="font-medium text-[#1A2820] dark:text-[#EBF2EE] text-right">
                {landDisplay}
              </span>
            </div>
          </div>

          {/* Collapsible Farm Info — compact */}
          {(() => {
            const isFarmOpen = Boolean(expandedFarmInfoIds[acc.id]);
            return (
              <div className="rounded-lg border border-[#D8E5DA] dark:border-[#2A4346] bg-[#FAF7EF] dark:bg-[#1C2F32] mb-2 overflow-hidden">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedFarmInfoIds((prev) => ({ ...prev, [acc.id]: !prev[acc.id] }))
                  }
                  aria-expanded={isFarmOpen}
                  className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-[11px] font-semibold text-[#1A2820] dark:text-[#EBF2EE] hover:bg-[#EDF6F0] dark:hover:bg-[#22383B] transition-colors cursor-pointer"
                >
                  <span className="truncate">Thông tin Farm</span>
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-[#4F6357] dark:text-[#ADC2BC] shrink-0">
                    <span>{isFarmOpen ? 'Ẩn' : 'Xem'}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        isFarmOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>
                {isFarmOpen && (
                  <div className="px-2.5 pb-2 pt-1 border-t border-[#D8E5DA] dark:border-[#2A4346] text-[11px] text-[#4F6357] dark:text-[#C5D6D1] space-y-0.5">
                    {farmInfoLines.map((line, idx) => (
                      <p key={`${idx}-${line}`} className="leading-snug whitespace-pre-wrap">
                        • {line}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Compact Warranty policy box */}
          {(() => {
            const warranty = resolveAccountWarranty(acc);
            return (
              <div
                className={`rounded-lg border px-2.5 py-1.5 text-[10.5px] sm:text-[11px] space-y-1 mb-2.5 ${
                  !warranty.hasWarranty
                    ? 'bg-[#FEF3F2]/80 dark:bg-[#311F21] border-[#FECACA] dark:border-[#603437] text-[#912018] dark:text-[#F6A49C]'
                    : !warranty.hasAnyLockWarranty
                    ? 'bg-[#FBF3DC] dark:bg-[#2B291C] border-[#EAD28F] dark:border-[#5C4E26] text-[#7C5206] dark:text-[#F3CE73]'
                    : 'bg-[#EDF6F0]/65 dark:bg-[#1A352F] border-[#D8E5DA] dark:border-[#2A4346] text-[#4F6357] dark:text-[#C5D6D1]'
                }`}
              >
                {warranty.hasWarranty ? (
                  <>
                    <p
                      className={`flex items-center gap-1.5 font-semibold leading-snug ${
                        warranty.hasAnyLockWarranty
                          ? 'text-[#1A2820] dark:text-[#EBF2EE]'
                          : 'text-[#7C5206] dark:text-[#F3CE73]'
                      }`}
                    >
                      {warranty.hasAnyLockWarranty ? (
                        <ShieldCheck className="w-3.5 h-3.5 text-[#1B5E37] dark:text-[#63CF92] shrink-0" />
                      ) : (
                        <ShieldOff className="w-3.5 h-3.5 text-[#B45309] dark:text-[#F3CE73] shrink-0" />
                      )}
                      <span className="truncate">{warranty.lockLabel}</span>
                    </p>
                    <p className="flex items-start gap-1.5 font-semibold leading-snug text-[#1A2820] dark:text-[#EBF2EE]">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#1B5E37] dark:text-[#63CF92] shrink-0 mt-0.5" />
                      <span>{warranty.items[1]}</span>
                    </p>
                  </>
                ) : (
                  <p className="flex items-center gap-1.5 font-semibold text-[#B42318] dark:text-[#F6A49C] leading-snug">
                    <ShieldOff className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Không bảo hành</span>
                  </p>
                )}
                {empty && (
                  <p className="leading-snug font-semibold text-[#7C5206] dark:text-[#F3CE73] pt-1 border-t border-[#EAD28F]/70 dark:border-[#5C4E26] text-[10.5px]">
                    Order 2–3 ngày có cọc: {formatVND(getEmptyBarnDepositAmount(acc))}
                  </p>
                )}
              </div>
            );
          })()}

          {/* Highlighted Price strip + actions */}
          <div className="mt-auto space-y-2">
            <div className="flex items-center justify-between gap-2 rounded-xl bg-[#FBF3DC]/80 dark:bg-[#2B291C] border border-[#EAD28F] dark:border-[#635124] px-3 py-2">
              <div className="min-w-0">
                {discountPct > 0 && (
                  <div className="flex items-center gap-1.5 text-[10.5px] leading-none mb-0.5">
                    <span className="font-price text-[#78857C] dark:text-[#9BB5AE] line-through font-medium">
                      {formatVND(acc.price)}
                    </span>
                    <span className="font-price font-extrabold text-[#B91C1C] dark:text-[#F6A49C] bg-[#FEE2E2] dark:bg-[#492528] px-1.5 py-0.5 rounded">
                      -{formatDiscountPercent(discountPct)}%
                    </span>
                  </div>
                )}
                <p className="font-price text-xl sm:text-[22px] font-black text-[#DC2626] dark:text-[#F87171] leading-tight tracking-tight truncate">
                  {formatVND(finalPrice)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onViewDetail(acc)}
                className="px-3 h-8 text-[11px] font-semibold text-[#1A2820] dark:text-[#EBF2EE] bg-white dark:bg-[#1C2F32] border border-[#D8E5DA] dark:border-[#325054] rounded-lg hover:bg-[#EDF6F0] dark:hover:bg-[#22383B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Chi tiết
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={!isAvailable}
                onClick={(e) => onAddToCart(acc, e.currentTarget)}
                className={`inline-flex items-center justify-center gap-1 px-2 h-9 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap ${
                  isAvailable
                    ? 'bg-[#EDF6F0] dark:bg-[#1A352F] text-[#1B5E37] dark:text-[#63CF92] border-[#BFD8C6] dark:border-[#2E554B] hover:bg-[#E8F3EC] dark:hover:bg-[#22453C] cursor-pointer'
                    : 'bg-[#EFF2EC] dark:bg-[#1C2F32] text-[#78857C] dark:text-[#89A39C] border-[#D8E5DA] dark:border-[#2A4346] cursor-not-allowed'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                <span>{isAvailable ? 'Thêm giỏ hàng' : 'Hết hàng'}</span>
              </button>
              <button
                type="button"
                disabled={!isAvailable}
                onClick={(e) => onBuyNow(acc, e.currentTarget)}
                className={`inline-flex items-center justify-center gap-1 px-2 h-9 text-xs font-bold rounded-xl transition-colors whitespace-nowrap ${
                  isAvailable
                    ? 'bg-[#1B5E37] text-white hover:bg-[#14482a] shadow-xs cursor-pointer'
                    : 'bg-[#EFF2EC] dark:bg-[#1C2F32] text-[#78857C] dark:text-[#89A39C] cursor-not-allowed'
                }`}
              >
                <Zap className="w-3.5 h-3.5 shrink-0 text-[#F3CE73]" />
                <span>{isAvailable ? 'Mua ngay' : 'Hết'}</span>
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  };

  return (
    <section
      id="accounts"
      className="scroll-mt-28 max-w-6xl mx-auto px-3.5 sm:px-6 py-10 sm:py-16 border-t border-[#D8E5DA] dark:border-[#263D40]"
    >
      <div className="mb-5 sm:mb-6 flex flex-col gap-3.5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-[#1B5E37] dark:text-[#63CF92] mb-1">
              Danh mục tài khoản
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1A2820] dark:text-[#EBF2EE]">
              Acc Hay Day
            </h2>
          </div>

          {/* Saved / Recently viewed filter pills */}
          <div className="inline-flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setViewMode('all')}
              className={`inline-flex items-center gap-1.5 px-3 h-8 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'all'
                  ? 'bg-[#1B5E37] text-white border-[#1B5E37]'
                  : 'bg-white dark:bg-[#162628] text-[#4F6357] dark:text-[#ADC2BC] border-[#D8E5DA] dark:border-[#2A4346] hover:bg-[#EDF6F0] dark:hover:bg-[#1C2F32]'
              }`}
            >
              <span>Tất cả</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('saved')}
              className={`inline-flex items-center gap-1.5 px-3 h-8 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'saved'
                  ? 'bg-[#E11D48] text-white border-[#E11D48]'
                  : 'bg-white dark:bg-[#162628] text-[#4F6357] dark:text-[#ADC2BC] border-[#D8E5DA] dark:border-[#2A4346] hover:bg-[#FEF3F2] dark:hover:bg-[#311F21]'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5 shrink-0" />
              <span>Đã lưu ({savedCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('recent')}
              className={`inline-flex items-center gap-1.5 px-3 h-8 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'recent'
                  ? 'bg-[#D49316] text-white border-[#D49316]'
                  : 'bg-white dark:bg-[#162628] text-[#4F6357] dark:text-[#ADC2BC] border-[#D8E5DA] dark:border-[#2A4346] hover:bg-[#FBF3DC] dark:hover:bg-[#2B291C]'
              }`}
            >
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span>Vừa xem ({recentCount})</span>
            </button>
          </div>
        </div>

        {/* Search by Level + Sort Dropdown bar */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          {/* Level search */}
          <div className="relative flex-1 min-w-0 max-w-md">
            <Search className="w-4 h-4 text-[#4F6357] dark:text-[#9BB5AE] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              inputMode="numeric"
              value={levelQuery}
              onChange={(e) => setLevelQuery(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="Tìm acc theo Level (vd: 50, 75, 100)..."
              aria-label="Tìm acc theo Level"
              className="w-full h-10 pl-9 pr-9 rounded-xl bg-white dark:bg-[#1C2F32] border border-[#CFE0D4] dark:border-[#325054] text-sm text-[#1A2820] dark:text-[#EBF2EE] placeholder:text-[#78857C] dark:placeholder:text-[#89A39C] focus:outline-none focus:border-[#1B5E37] dark:focus:border-[#63CF92] transition-colors"
            />
            {levelQuery && (
              <button
                type="button"
                aria-label="Xóa tìm level"
                onClick={() => setLevelQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center text-[#4F6357] dark:text-[#ADC2BC] hover:bg-[#EDF6F0] dark:hover:bg-[#22383B] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Sort Dropdown */}
          <div ref={sortRef} className="relative sm:ml-auto w-full sm:w-auto">
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={sortOpen}
              onClick={() => setSortOpen((prev) => !prev)}
              className="w-full sm:w-auto inline-flex items-center justify-between gap-2 px-3.5 h-10 rounded-xl bg-white dark:bg-[#1C2F32] border border-[#CFE0D4] dark:border-[#325054] text-xs sm:text-sm font-semibold text-[#1A2820] dark:text-[#EBF2EE] hover:border-[#1B5E37] dark:hover:border-[#63CF92] transition-colors cursor-pointer"
            >
              <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
                <ArrowUpDown className="w-3.5 h-3.5 text-[#1B5E37] dark:text-[#63CF92] shrink-0" />
                <span className="text-[#4F6357] dark:text-[#ADC2BC] font-medium">Sắp xếp:</span>
                <span className="truncate">{activeSortMeta.shortLabel}</span>
              </span>
              <ChevronDown
                className={`w-4 h-4 text-[#4F6357] dark:text-[#ADC2BC] shrink-0 transition-transform duration-200 ${
                  sortOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            <div
              role="listbox"
              aria-label="Chọn kiểu sắp xếp acc"
              className={`absolute right-0 sm:right-0 left-0 sm:left-auto mt-1.5 w-full sm:w-64 max-w-[calc(100vw-28px)] rounded-2xl bg-white dark:bg-[#162628] border border-[#CFE0D4] dark:border-[#325054] shadow-xl z-30 overflow-hidden origin-top transition-all duration-200 ${
                sortOpen
                  ? 'opacity-100 scale-100 translate-y-0 pointer-events-auto'
                  : 'opacity-0 scale-95 -translate-y-1 pointer-events-none'
              }`}
            >
              <div className="p-1.5 space-y-0.5">
                {SORT_OPTIONS.map((opt) => {
                  const selected = sortKey === opt.key;
                  return (
                    <button
                      key={opt.key}
                      role="option"
                      aria-selected={selected}
                      type="button"
                      onClick={() => {
                        setSortKey(opt.key);
                        setSortOpen(false);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-left text-xs sm:text-[13px] font-medium transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#EDF6F0] dark:bg-[#1A352F] text-[#1B5E37] dark:text-[#63CF92] font-bold'
                          : 'text-[#1A2820] dark:text-[#EBF2EE] hover:bg-[#FAF7EF] dark:hover:bg-[#1C2F32]'
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      {selected && (
                        <Check className="w-4 h-4 text-[#1B5E37] dark:text-[#63CF92] shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Product Grids */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="bg-white dark:bg-[#162628] border border-[#D8E5DA] dark:border-[#2A4346] rounded-2xl overflow-hidden animate-pulse"
            >
              <div className="aspect-[4/3] bg-[#FAF7EF] dark:bg-[#1C2F32]" />
              <div className="p-4 space-y-2.5">
                <div className="h-3 w-20 bg-[#EDF6F0] dark:bg-[#1A352F] rounded" />
                <div className="h-4 w-3/4 bg-[#EDF6F0] dark:bg-[#1A352F] rounded" />
                <div className="h-8 w-full bg-[#EDF6F0] dark:bg-[#1A352F] rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : targetLevel !== null ? (
        <div className="space-y-8">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-4 border-b border-[#D8E5DA] dark:border-[#2A4346]">
              <h3 className="font-display text-lg font-bold text-[#1A2820] dark:text-[#EBF2EE]">
                Kết quả tìm đúng LV {targetLevel}
              </h3>
              <span className="text-xs font-mono font-semibold text-[#1B5E37] dark:text-[#63CF92]">
                {sortedAccounts.length} acc
              </span>
            </div>
            {sortedAccounts.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
                {sortedAccounts.map(renderCard)}
              </div>
            ) : (
              <div className="rounded-2xl bg-[#FAF7EF] dark:bg-[#1C2F32] border border-[#EAD28F] dark:border-[#5C4E26] px-4 py-5 text-center text-sm text-[#6B5E4A] dark:text-[#ADC2BC]">
                Hiện chưa có acc đúng <strong className="text-[#1A2820] dark:text-[#EBF2EE]">LV {targetLevel}</strong>. Bạn xem các acc level gần nhất shop đề xuất bên dưới nhé!
              </div>
            )}
          </div>

          {sortedSuggestions.length > 0 && (
            <div>
              <div className="flex items-center justify-between gap-2 pb-2.5 mb-4 border-b-2 border-[#EAD28F] dark:border-[#5C4E26]">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#D49316] dark:text-[#F3CE73] shrink-0" />
                  <h3 className="font-display text-lg font-bold text-[#7C5206] dark:text-[#F3CE73]">
                    Đề xuất level gần LV {targetLevel} nhất
                  </h3>
                </div>
                <span className="text-xs font-mono font-semibold text-[#7C5206] dark:text-[#F3CE73]">
                  {sortedSuggestions.length} acc
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
                {sortedSuggestions.map(renderCard)}
              </div>
            </div>
          )}
        </div>
      ) : sortedAccounts.length === 0 ? (
        <div className="bg-white dark:bg-[#162628] border border-[#D8E5DA] dark:border-[#2A4346] rounded-2xl p-10 text-center space-y-1.5">
          <p className="text-base font-semibold text-[#1A2820] dark:text-[#EBF2EE]">
            {viewMode === 'saved'
              ? 'Bạn chưa lưu acc nào'
              : viewMode === 'recent'
              ? 'Bạn chưa xem chi tiết acc nào gần đây'
              : 'Chưa có tài khoản nào'}
          </p>
          <p className="text-sm text-[#4F6357] dark:text-[#ADC2BC]">
            {viewMode === 'saved'
              ? 'Nhấn biểu tượng trái tim trên mỗi acc để lưu lại và so sánh sau.'
              : viewMode === 'recent'
              ? 'Hãy bấm xem chi tiết một vài acc, danh sách sẽ tự lưu tại đây.'
              : 'Shop đang cập nhật thêm tài khoản mới. Bạn vui lòng quay lại sau nhé.'}
          </p>
          {viewMode !== 'all' && (
            <button
              type="button"
              onClick={() => setViewMode('all')}
              className="mt-3 inline-flex items-center px-4 h-9 rounded-xl bg-[#1B5E37] text-white text-xs font-bold cursor-pointer hover:bg-[#14482a]"
            >
              Xem tất cả acc
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-10 sm:space-y-12">
          {(sectionFilter === 'all' || sectionFilter === 'kho_co_do') &&
            stockedAccounts.length > 0 && (
              <div>
                <div className="flex items-center justify-between gap-4 pb-3 mb-5 sm:mb-6 border-b-2 border-[#BFD8C6] dark:border-[#2E554B]">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2 h-6 rounded-full bg-[#1B5E37]" aria-hidden="true" />
                    <h3 className="font-display text-xl font-bold text-[#1B5E37] dark:text-[#63CF92]">
                      Acc kho có đồ
                    </h3>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#1B5E37] dark:text-[#63CF92] bg-[#EDF6F0] dark:bg-[#1A352F] border border-[#BFD8C6] dark:border-[#2E554B] px-2.5 py-1 rounded-lg tabular-nums">
                    {stockedAccounts.length} acc
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
                  {stockedAccounts.map(renderCard)}
                </div>
              </div>
            )}

          {(sectionFilter === 'all' || sectionFilter === 'kho_trong') &&
            emptyAccounts.length > 0 && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-5 sm:mb-6 border-b-2 border-[#EAD28F] dark:border-[#5C4E26]">
                  <div className="flex items-start gap-2.5">
                    <span className="w-2 h-9 rounded-full bg-[#E5A922] mt-0.5" aria-hidden="true" />
                    <div>
                      <h3 className="font-display text-xl font-bold text-[#7C5206] dark:text-[#F3CE73]">
                        Acc kho trống
                      </h3>
                      <p className="text-xs font-semibold text-[#B45309] dark:text-[#F5CC65] mt-0.5">
                        Acc order 2–3 ngày có acc · Mua &amp; tư vấn qua Zalo / Facebook
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#7C5206] dark:text-[#F3CE73] bg-[#FBF3DC] dark:bg-[#2B291C] border border-[#EAD28F] dark:border-[#5C4E26] px-2.5 py-1 rounded-lg tabular-nums">
                    {emptyAccounts.length} acc
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
                  {emptyAccounts.map(renderCard)}
                </div>
              </div>
            )}
        </div>
      )}
    </section>
  );
}
