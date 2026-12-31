import { useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Image as ImageIcon, Images, ShieldCheck, ShieldOff, ShoppingBag, Zap } from 'lucide-react';
import type { HayDayAccount, ShopSettings, SiteImageMap } from '../types/store';
import {
  DEFAULT_FARM_INFO_LINES,
  formatDiamondsDisplay,
  formatNumber,
  formatShortCoins,
  formatVND,
  getAccountImages,
  getAccountStatusLabel,
  getDiscountedPrice,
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
  onViewDetail: (account: HayDayAccount) => void;
  onAddToCart: (account: HayDayAccount, sourceEl?: HTMLElement | null) => void;
  onBuyNow: (account: HayDayAccount, sourceEl?: HTMLElement | null) => void;
}

function isEmptyWarehouse(acc: HayDayAccount): boolean {
  return acc.tier === 'kho_trong';
}

function getWarehouseLabel(acc: HayDayAccount): string {
  return isEmptyWarehouse(acc) ? 'Acc kho trống' : 'Acc kho có đồ';
}

export function AccountSection({
  accounts,
  siteImages,
  shopSettings: _shopSettings,
  showIllustrationLabel = true,
  loading,
  sectionFilter = 'all',
  onViewDetail,
  onAddToCart,
  onBuyNow,
}: AccountSectionProps) {
  const [cardImgIdxMap, setCardImgIdxMap] = useState<Record<string, number>>({});
  const [expandedFarmInfoIds, setExpandedFarmInfoIds] = useState<Record<string, boolean>>({});

  const sortedAccounts = useMemo(
    () => sortByDiscountFirst([...accounts].sort((a, b) => a.level - b.level)),
    [accounts]
  );

  const stockedAccounts = useMemo(
    () => sortedAccounts.filter((acc) => !isEmptyWarehouse(acc)),
    [sortedAccounts]
  );

  const emptyAccounts = useMemo(
    () => sortedAccounts.filter((acc) => isEmptyWarehouse(acc)),
    [sortedAccounts]
  );

  const renderCard = (acc: HayDayAccount) => {
    const stock = acc.stockCount ?? 1;
    const isOutOfStock = acc.status === 'sold' || stock <= 0;
    const isAvailable = acc.status === 'available' && stock > 0;
    const discountPct = Math.max(0, Math.min(90, Math.round(acc.discountPercent ?? 0)));
    const finalPrice = getDiscountedPrice(acc.price, discountPct);
    const statusLabel = isOutOfStock ? 'Hết hàng' : getAccountStatusLabel(acc.status);
    const farmInfoLines = acc.farmInfo
      ? acc.farmInfo.split('·').map((s) => s.trim()).filter(Boolean)
      : [...DEFAULT_FARM_INFO_LINES];
    const landDisplay = acc.landNote?.trim() || (acc.landExpanded >= 100 ? 'Đất cũ mở Full' : acc.landExpanded === 0 ? 'Đất chưa mở' : `Mở ${acc.landExpanded}%`);

    const images = getAccountImages(acc.imageKey, acc.imageUrl, acc.imageUrls, siteImages);
    const hasMultipleImages = images.length > 1;
    const rawIdx = cardImgIdxMap[acc.id] ?? 0;
    const activeImgIdx = rawIdx < images.length ? rawIdx : 0;

    return (
      <article
        key={acc.id}
        className="group bg-white border border-[#D8E5DA] rounded-2xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:border-[#2D8A52]/60 hover:shadow-[0_12px_28px_-18px_rgba(27,94,55,0.32)] min-w-0"
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#FAF7EF]">
          <button
            type="button"
            onClick={() => onViewDetail(acc)}
            className="w-full h-full block text-left cursor-pointer"
          >
            <SafeImage
              src={images[activeImgIdx]}
              alt={`${acc.title} - ảnh ${activeImgIdx + 1}`}
              fallbackLabel={`${acc.code} · LV ${acc.level}`}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          </button>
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
        {showIllustrationLabel && (
          <div className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#FAF7EF] border-b border-[#E6DFD2] text-[11px] font-medium text-[#4F6357]">
            <ImageIcon className="w-3.5 h-3.5 text-[#1B5E37] shrink-0" />
            <span>Ảnh minh họa</span>
          </div>
        )}

        <div className="p-4 sm:p-5 flex-1 flex flex-col min-w-0">
          {/* Quiet unboxed metadata line */}
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-[#4F6357] mb-2">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className="font-mono font-bold text-[#1A2820]">{acc.code}</span>
              <span aria-hidden="true">·</span>
              <span>{getWarehouseLabel(acc)}</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  isAvailable
                    ? 'text-[#1B5E37] font-semibold'
                    : isOutOfStock
                    ? 'text-[#B42318] font-semibold'
                    : 'text-[#7C5206] font-semibold'
                }
              >
                {statusLabel}
              </span>
            </div>
            {isAvailable && (
              <span className="font-mono text-[11px] font-semibold text-[#4F6357] tabular-nums">
                Còn {stock}
              </span>
            )}
          </div>

          <h3 className="text-[15px] sm:text-base font-bold text-[#1A2820] leading-snug mb-3 line-clamp-2">
            <button
              type="button"
              onClick={() => onViewDetail(acc)}
              className="text-left hover:text-[#1B5E37] transition-colors cursor-pointer"
            >
              {acc.title}
            </button>
          </h3>

          {/* Individual mini spec cards in soft Hay Day cream */}
          <div className="grid grid-cols-2 gap-2 mb-2.5">
            <div className="rounded-xl bg-[#FAF7EF] border border-[#EAD28F]/70 px-3 py-2 min-w-0">
              <p className="text-[11px] font-medium text-[#6B5E4A] leading-normal">
                Level
              </p>
              <p className="font-sans text-xs sm:text-[13px] font-bold text-[#1A2820] tabular-nums leading-normal mt-0.5 break-words">
                LV {acc.level}
              </p>
            </div>
            <div className="rounded-xl bg-[#FAF7EF] border border-[#EAD28F]/70 px-3 py-2 min-w-0">
              <p className="text-[11px] font-medium text-[#6B5E4A] leading-normal">
                Barn / Silo
              </p>
              <p className="font-sans text-xs sm:text-[13px] font-bold text-[#1A2820] tabular-nums leading-normal mt-0.5 break-words">
                {formatNumber(acc.barn)}/{formatNumber(acc.silo)}
              </p>
            </div>
            <div className="rounded-xl bg-[#FAF7EF] border border-[#EAD28F]/70 px-3 py-2 min-w-0">
              <p className="text-[11px] font-medium text-[#6B5E4A] leading-normal">
                Coin
              </p>
              <p className="font-sans text-xs sm:text-[13px] font-bold text-[#1A2820] tabular-nums leading-normal mt-0.5 break-words">
                {formatShortCoins(acc.coins)}
              </p>
            </div>
            <div className="rounded-xl bg-[#FAF7EF] border border-[#EAD28F]/70 px-3 py-2 min-w-0">
              <p className="text-[11px] font-medium text-[#6B5E4A] leading-normal">
                Kim cương
              </p>
              <p className="font-sans text-xs sm:text-[13px] font-bold text-[#1A2820] tabular-nums leading-normal mt-0.5 break-words">
                {formatDiamondsDisplay(acc.diamonds, acc.diamondsRandom)}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-[#EDF6F0]/70 border border-[#D8E5DA] px-3 py-2 text-xs space-y-1 mb-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#4F6357] shrink-0">Kho:</span>
              <span className="font-semibold text-[#1A2820] text-right truncate">
                {acc.warehouseContents || (isEmptyWarehouse(acc) ? 'Kho trống' : 'Full đồ')}
              </span>
            </div>
            <div className="hidden sm:flex items-center justify-between gap-2 pt-1 border-t border-[#D8E5DA]">
              <span className="text-[#4F6357]">Đất:</span>
              <span className="font-medium text-[#1A2820] text-right">{landDisplay}</span>
            </div>
          </div>

          {/* Collapsible Farm Info — hidden by default, compact toggle */}
          {(() => {
            const isFarmOpen = Boolean(expandedFarmInfoIds[acc.id]);
            return (
              <div className="rounded-xl border border-[#D8E5DA] bg-[#FAF7EF] mb-2.5 overflow-hidden">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedFarmInfoIds((prev) => ({ ...prev, [acc.id]: !prev[acc.id] }))
                  }
                  aria-expanded={isFarmOpen}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-semibold text-[#1A2820] hover:bg-[#EDF6F0] transition-colors cursor-pointer"
                >
                  <span className="truncate">Thông tin Farm</span>
                  <span className="inline-flex items-center gap-0.5 text-[11px] font-medium text-[#4F6357] shrink-0">
                    <span>{isFarmOpen ? 'Ẩn' : 'Xem'}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        isFarmOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>
                {isFarmOpen && (
                  <div className="px-3 pb-2.5 pt-1.5 border-t border-[#D8E5DA] text-xs text-[#4F6357] space-y-1">
                    {farmInfoLines.map((line) => (
                      <p key={line} className="leading-snug">
                        • {line}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Account warranty policy */}
          {(() => {
            const warranty = resolveAccountWarranty(acc);
            return (
              <div
                className={`rounded-xl border px-3 py-2 text-[11px] sm:text-xs space-y-1 mb-3.5 ${
                  !warranty.hasWarranty
                    ? 'bg-[#FEF3F2]/80 border-[#FECACA] text-[#912018]'
                    : !warranty.hasAnyLockWarranty
                    ? 'bg-[#FBF3DC] border-[#EAD28F] text-[#7C5206]'
                    : 'bg-[#EDF6F0]/65 border-[#D8E5DA] text-[#4F6357]'
                }`}
              >
                {warranty.hasWarranty ? (
                  <>
                    <p
                      className={`flex items-center gap-1.5 font-semibold leading-tight ${
                        warranty.hasAnyLockWarranty ? 'text-[#1A2820]' : 'text-[#7C5206]'
                      }`}
                    >
                      {warranty.hasAnyLockWarranty ? (
                        <ShieldCheck className="w-3.5 h-3.5 text-[#1B5E37] shrink-0" />
                      ) : (
                        <ShieldOff className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                      )}
                      <span className="truncate">{warranty.lockLabel}</span>
                    </p>
                    <p className="flex items-start gap-1.5 text-[11px] font-semibold leading-snug text-[#1A2820]">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#1B5E37] shrink-0 mt-0.5" />
                      <span>{warranty.items[1]}</span>
                    </p>
                  </>
                ) : (
                  <>
                    <p className="flex items-center gap-1.5 font-semibold text-[#B42318] leading-tight">
                      <ShieldOff className="w-3.5 h-3.5 text-[#B42318] shrink-0" />
                      <span className="truncate">Không bảo hành</span>
                    </p>
                    <p className="hidden sm:block leading-snug">
                      Farm này bán giá tốt và không áp dụng chính sách bảo hành.
                    </p>
                  </>
                )}
                {isEmptyWarehouse(acc) && (
                  <p className="leading-snug font-semibold text-[#7C5206] pt-1.5 border-t border-[#EAD28F]/70 text-[11px]">
                    Order 2–3 ngày · Mua qua Zalo / Facebook
                  </p>
                )}
              </div>
            );
          })()}

          <div className="mt-auto space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                {discountPct > 0 && (
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <span className="font-price text-[#78857C] line-through font-medium">
                      {formatVND(acc.price)}
                    </span>
                    <span className="font-price font-bold text-[#B91C1C] bg-[#FEE2E2] px-1.5 py-0.5 rounded-md">
                      -{discountPct}%
                    </span>
                  </div>
                )}
                <p className="font-price text-lg sm:text-xl font-extrabold text-[#B45309] leading-tight truncate">
                  {formatVND(finalPrice)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onViewDetail(acc)}
                className="px-3.5 h-9 text-xs font-semibold text-[#1A2820] bg-[#FAF7EF] border border-[#D8E5DA] rounded-xl hover:bg-[#EDF6F0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Chi tiết
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!isAvailable}
                onClick={(e) => onAddToCart(acc, e.currentTarget)}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 h-10 text-xs font-bold rounded-xl border transition-colors whitespace-nowrap ${
                  isAvailable
                    ? 'bg-[#EDF6F0] text-[#1B5E37] border-[#BFD8C6] hover:bg-[#E8F3EC] cursor-pointer'
                    : 'bg-[#EFF2EC] text-[#78857C] border-[#D8E5DA] cursor-not-allowed'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                <span>{isAvailable ? 'Thêm giỏ hàng' : 'Hết hàng'}</span>
              </button>
              <button
                type="button"
                disabled={!isAvailable}
                onClick={(e) => onBuyNow(acc, e.currentTarget)}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 h-10 text-xs font-bold rounded-xl transition-colors whitespace-nowrap ${
                  isAvailable
                    ? 'bg-[#1B5E37] text-white hover:bg-[#14482a] shadow-xs cursor-pointer'
                    : 'bg-[#EFF2EC] text-[#78857C] cursor-not-allowed'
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
    <section id="accounts" className="scroll-mt-28 max-w-6xl mx-auto px-3.5 sm:px-6 py-10 sm:py-16 border-t border-[#D8E5DA]">
      <div className="mb-6 sm:mb-8">
        <div>
          <p className="text-xs font-semibold text-[#1B5E37] mb-1.5">Danh mục tài khoản</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#1A2820]">
            Acc Hay Day
          </h2>
        </div>
      </div>

      {/* Product Grids */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 lg:gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white border border-[#D8E5DA] rounded-2xl overflow-hidden animate-pulse">
              <div className="aspect-[4/3] bg-[#FAF7EF]" />
              <div className="p-4 sm:p-5 space-y-2.5">
                <div className="h-3 w-20 bg-[#EDF6F0] rounded" />
                <div className="h-4 w-3/4 bg-[#EDF6F0] rounded" />
                <div className="h-8 w-full bg-[#EDF6F0] rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : sortedAccounts.length === 0 ? (
        <div className="bg-white border border-[#D8E5DA] rounded-2xl p-10 text-center">
          <p className="text-base font-semibold text-[#1A2820] mb-1">Chưa có tài khoản nào</p>
          <p className="text-sm text-[#4F6357]">
            Shop đang cập nhật thêm tài khoản mới. Bạn vui lòng quay lại sau nhé.
          </p>
        </div>
      ) : (
        <div className="space-y-10 sm:space-y-12">
          {(sectionFilter === 'all' || sectionFilter === 'kho_co_do') &&
            stockedAccounts.length > 0 && (
              <div>
                <div className="flex items-center justify-between gap-4 pb-3 mb-5 sm:mb-6 border-b-2 border-[#BFD8C6]">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2 h-6 rounded-full bg-[#1B5E37]" aria-hidden="true" />
                    <h3 className="font-display text-xl font-bold text-[#1B5E37]">Acc kho có đồ</h3>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#1B5E37] bg-[#EDF6F0] border border-[#BFD8C6] px-2.5 py-1 rounded-lg tabular-nums">
                    {stockedAccounts.length} acc
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 lg:gap-6">
                  {stockedAccounts.map(renderCard)}
                </div>
              </div>
            )}

          {(sectionFilter === 'all' || sectionFilter === 'kho_trong') &&
            emptyAccounts.length > 0 && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-5 sm:mb-6 border-b-2 border-[#EAD28F]">
                  <div className="flex items-start gap-2.5">
                    <span className="w-2 h-9 rounded-full bg-[#E5A922] mt-0.5" aria-hidden="true" />
                    <div>
                      <h3 className="font-display text-xl font-bold text-[#7C5206]">Acc kho trống</h3>
                      <p className="text-xs font-semibold text-[#B45309] mt-0.5">
                        Acc order 2–3 ngày có acc · Mua &amp; tư vấn qua Zalo / Facebook
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#7C5206] bg-[#FBF3DC] border border-[#EAD28F] px-2.5 py-1 rounded-lg tabular-nums">
                    {emptyAccounts.length} acc
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 lg:gap-6">
                  {emptyAccounts.map(renderCard)}
                </div>
              </div>
            )}
        </div>
      )}
    </section>
  );
}
