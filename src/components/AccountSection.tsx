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
        className="group bg-white border border-[#DCE7DF] rounded-xl sm:rounded-2xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-1 hover:border-[#10B981]/60 hover:shadow-[0_14px_30px_-20px_rgba(16,185,129,0.5)] min-w-0"
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#EFF2EC]">
          <button
            type="button"
            onClick={() => onViewDetail(acc)}
            className="w-full h-full block text-left cursor-pointer"
          >
            <SafeImage
              src={images[activeImgIdx]}
              alt={`${acc.title} - ảnh ${activeImgIdx + 1}`}
              fallbackLabel={`${acc.code} · LV ${acc.level}`}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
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
              <span className="pointer-events-none absolute top-1.5 right-1.5 sm:top-2 sm:right-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#18241C]/70 text-white font-price text-[9px] sm:text-[10px] font-semibold">
                <Images className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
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
          <div className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#F7F8F5] border-b border-[#E6EFE8] text-[11px] font-medium text-[#526056]">
            <ImageIcon className="w-3.5 h-3.5 text-[#1E6B43] shrink-0" />
            <span>Ảnh minh họa</span>
          </div>
        )}

        <div className="p-4 sm:p-5 flex-1 flex flex-col min-w-0">
          {/* Quiet unboxed metadata line */}
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-[#526056] mb-2">
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className="font-mono font-semibold text-[#18241C]">{acc.code}</span>
              <span aria-hidden="true">·</span>
              <span>{getWarehouseLabel(acc)}</span>
              <span aria-hidden="true">·</span>
              <span
                className={
                  isAvailable
                    ? 'text-[#1E6B43] font-semibold'
                    : isOutOfStock
                    ? 'text-[#B42318] font-semibold'
                    : 'text-[#9A660C] font-semibold'
                }
              >
                {statusLabel}
              </span>
            </div>
            {isAvailable && (
              <span className="font-mono text-[11px] font-medium text-[#526056] tabular-nums">
                Còn {stock}
              </span>
            )}
          </div>

          <h3 className="text-[15px] sm:text-base font-semibold text-[#18241C] leading-snug mb-3 line-clamp-2">
            <button
              type="button"
              onClick={() => onViewDetail(acc)}
              className="text-left hover:text-[#1E6B43] transition-colors cursor-pointer"
            >
              {acc.title}
            </button>
          </h3>

          {/* Individual mini spec cards in soft light cream */}
          <div className="grid grid-cols-2 gap-1.5 sm:gap-2 mb-2">
            <div className="rounded-lg bg-[#FAF7F2] border border-[#EAE3D5] px-2.5 py-1.5 sm:px-3 sm:py-2 min-w-0">
              <p className="text-[10px] sm:text-[11px] font-medium text-[#6B5E4A] leading-normal">
                Level
              </p>
              <p className="font-sans text-[11px] sm:text-xs font-bold text-[#18241C] tabular-nums leading-normal mt-0.5 break-words">
                LV {acc.level}
              </p>
            </div>
            <div className="rounded-lg bg-[#FAF7F2] border border-[#EAE3D5] px-2.5 py-1.5 sm:px-3 sm:py-2 min-w-0">
              <p className="text-[10px] sm:text-[11px] font-medium text-[#6B5E4A] leading-normal">
                Barn / Silo
              </p>
              <p className="font-sans text-[11px] sm:text-xs font-bold text-[#18241C] tabular-nums leading-normal mt-0.5 break-words">
                {formatNumber(acc.barn)}/{formatNumber(acc.silo)}
              </p>
            </div>
            <div className="rounded-lg bg-[#FAF7F2] border border-[#EAE3D5] px-2.5 py-1.5 sm:px-3 sm:py-2 min-w-0">
              <p className="text-[10px] sm:text-[11px] font-medium text-[#6B5E4A] leading-normal">
                Coin
              </p>
              <p className="font-sans text-[11px] sm:text-xs font-bold text-[#18241C] tabular-nums leading-normal mt-0.5 break-words">
                {formatShortCoins(acc.coins)}
              </p>
            </div>
            <div className="rounded-lg bg-[#FAF7F2] border border-[#EAE3D5] px-2.5 py-1.5 sm:px-3 sm:py-2 min-w-0">
              <p className="text-[10px] sm:text-[11px] font-medium text-[#6B5E4A] leading-normal">
                Kim cương
              </p>
              <p className="font-sans text-[11px] sm:text-xs font-bold text-[#18241C] tabular-nums leading-normal mt-0.5 break-words">
                {formatDiamondsDisplay(acc.diamonds, acc.diamondsRandom)}
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-[#F7F8F5] border border-[#E6EFE8] px-2 py-1.5 sm:px-2.5 sm:py-1.5 text-[10px] sm:text-[11px] space-y-1 mb-2">
            <div className="flex items-center justify-between gap-1.5">
              <span className="text-[#526056] shrink-0">Kho:</span>
              <span className="font-semibold text-[#18241C] text-right truncate">
                {acc.warehouseContents || (isEmptyWarehouse(acc) ? 'Kho trống' : 'Full đồ')}
              </span>
            </div>
            <div className="hidden sm:flex items-center justify-between gap-2 pt-1 border-t border-[#E6EFE8]">
              <span className="text-[#526056]">Đất:</span>
              <span className="font-medium text-[#18241C] text-right">{landDisplay}</span>
            </div>
          </div>

          {/* Collapsible Farm Info — hidden by default, compact toggle */}
          {(() => {
            const isFarmOpen = Boolean(expandedFarmInfoIds[acc.id]);
            return (
              <div className="rounded-lg border border-[#E2E6DF] bg-[#F7F8F5] mb-2 sm:mb-2.5 overflow-hidden">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedFarmInfoIds((prev) => ({ ...prev, [acc.id]: !prev[acc.id] }))
                  }
                  aria-expanded={isFarmOpen}
                  className="w-full flex items-center justify-between gap-1.5 px-2 py-1.5 sm:px-2.5 sm:py-1.5 text-[10px] sm:text-[11px] font-semibold text-[#18241C] hover:bg-[#EFF2EC] transition-colors cursor-pointer"
                >
                  <span className="truncate">Thông tin Farm</span>
                  <span className="inline-flex items-center gap-0.5 text-[9px] sm:text-[10px] font-medium text-[#526056] shrink-0">
                    <span>{isFarmOpen ? 'Ẩn' : 'Xem'}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        isFarmOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </span>
                </button>
                {isFarmOpen && (
                  <div className="px-2 pb-2 pt-1 sm:px-2.5 border-t border-[#E2E6DF] text-[10px] sm:text-[11px] text-[#526056] space-y-0.5">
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
                className={`rounded-lg border px-2 py-1.5 sm:px-3 sm:py-2 text-[10px] sm:text-[11px] space-y-0.5 mb-2.5 sm:mb-4 ${
                  !warranty.hasWarranty
                    ? 'bg-[#FEF3F2]/70 border-[#FECDCA] text-[#912018]'
                    : !warranty.hasAnyLockWarranty
                    ? 'bg-[#FEF6E7]/80 border-[#F5D08A] text-[#7A4F01]'
                    : 'bg-[#F7F8F5] border-[#E2E6DF] text-[#526056]'
                }`}
              >
                {warranty.hasWarranty ? (
                  <>
                    <p
                      className={`flex items-center gap-1 sm:gap-1.5 font-semibold leading-tight ${
                        warranty.hasAnyLockWarranty ? 'text-[#18241C]' : 'text-[#9A660C]'
                      }`}
                    >
                      {warranty.hasAnyLockWarranty ? (
                        <ShieldCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#1E6B43] shrink-0" />
                      ) : (
                        <ShieldOff className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#9A660C] shrink-0" />
                      )}
                      <span className="truncate">{warranty.lockLabel}</span>
                    </p>
                    <p className="flex items-start gap-1 sm:gap-1.5 text-[9px] sm:text-[11px] font-semibold leading-snug text-[#18241C]">
                      <ShieldCheck className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#1E6B43] shrink-0 mt-0.5" />
                      <span>{warranty.items[1]}</span>
                    </p>
                  </>
                ) : (
                  <>
                    <p className="flex items-center gap-1 sm:gap-1.5 font-semibold text-[#B42318] leading-tight">
                      <ShieldOff className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-[#B42318] shrink-0" />
                      <span className="truncate">Không bảo hành</span>
                    </p>
                    <p className="hidden sm:block leading-snug">
                      Farm này bán giá tốt và không áp dụng chính sách bảo hành.
                    </p>
                  </>
                )}
                {isEmptyWarehouse(acc) && (
                  <p className="leading-snug font-semibold text-[#9A660C] pt-1 border-t border-[#E2E6DF] text-[9px] sm:text-[11px]">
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
                    <span className="font-price font-bold text-[#B91C1C] bg-[#FEE2E2] px-1 py-0.5 rounded">
                      -{discountPct}%
                    </span>
                  </div>
                )}
                <p className="font-price text-lg sm:text-xl font-extrabold text-[#C2410C] leading-tight truncate">
                  {formatVND(finalPrice)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onViewDetail(acc)}
                className="px-3 py-1.5 text-xs font-semibold text-[#18241C] bg-[#F7F8F5] border border-[#DCE7DF] rounded-xl hover:bg-[#E8F3EC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Chi tiết
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!isAvailable}
                onClick={(e) => onAddToCart(acc, e.currentTarget)}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-bold rounded-xl border transition-all whitespace-nowrap ${
                  isAvailable
                    ? 'bg-[#E8F3EC] text-[#145333] border-[#1E6B43]/30 hover:bg-[#d8ebdf] cursor-pointer'
                    : 'bg-[#EFF2EC] text-[#78857C] border-[#E2E6DF] cursor-not-allowed'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                <span>{isAvailable ? 'Thêm giỏ hàng' : 'Hết hàng'}</span>
              </button>
              <button
                type="button"
                disabled={!isAvailable}
                onClick={(e) => onBuyNow(acc, e.currentTarget)}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                  isAvailable
                    ? 'bg-gradient-to-r from-[#1E6B43] to-[#0D9488] text-white hover:opacity-95 shadow-xs cursor-pointer'
                    : 'bg-[#EFF2EC] text-[#78857C] cursor-not-allowed'
                }`}
              >
                <Zap className="w-3.5 h-3.5 shrink-0" />
                <span>{isAvailable ? 'Mua ngay' : 'Hết'}</span>
              </button>
            </div>
          </div>
        </div>
      </article>
    );
  };

  return (
    <section id="accounts" className="scroll-mt-28 max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 border-t border-[#E2E6DF]">
      <div className="mb-8">
        <div>
          <p className="text-xs font-medium text-[#526056] mb-2">Danh mục tài khoản</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#18241C]">
            Acc Hay Day
          </h2>
        </div>
      </div>

      {/* Product Grids */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 lg:gap-6">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white border border-[#E2E6DF] rounded-xl overflow-hidden animate-pulse">
              <div className="aspect-[4/3] bg-[#EFF2EC]" />
              <div className="p-3 sm:p-5 space-y-2.5">
                <div className="h-3 w-20 bg-[#EFF2EC] rounded" />
                <div className="h-4 w-3/4 bg-[#EFF2EC] rounded" />
                <div className="h-8 w-full bg-[#EFF2EC] rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : sortedAccounts.length === 0 ? (
        <div className="bg-white border border-[#E2E6DF] rounded-xl p-10 text-center">
          <p className="text-base font-semibold text-[#18241C] mb-1">Chưa có tài khoản nào</p>
          <p className="text-sm text-[#526056]">
            Shop đang cập nhật thêm tài khoản mới. Bạn vui lòng quay lại sau nhé.
          </p>
        </div>
      ) : (
        <div className="space-y-12">
          {(sectionFilter === 'all' || sectionFilter === 'kho_co_do') &&
            stockedAccounts.length > 0 && (
              <div>
                <div className="flex items-center justify-between gap-4 pb-3 mb-6 border-b-2 border-[#FB923C]/40">
                  <div className="flex items-center gap-2.5">
                    <span className="w-2.5 h-6 rounded-full bg-gradient-to-b from-[#EA580C] to-[#E11D48]" aria-hidden="true" />
                    <h3 className="font-display text-xl font-bold text-[#9A3412]">Acc kho có đồ</h3>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#9A3412] bg-[#FFEDD5] px-2.5 py-1 rounded-lg tabular-nums">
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
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-5 sm:mb-6 border-b-2 border-[#F59E0B]/40">
                  <div className="flex items-start gap-2.5">
                    <span className="w-2.5 h-9 rounded-full bg-gradient-to-b from-[#D97706] to-[#F59E0B] mt-0.5" aria-hidden="true" />
                    <div>
                      <h3 className="font-display text-xl font-bold text-[#92400E]">Acc kho trống</h3>
                      <p className="text-xs font-semibold text-[#B45309] mt-0.5">
                        Acc order 2–3 ngày có acc · Mua &amp; tư vấn qua Zalo / Facebook
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#92400E] bg-[#FEF3C7] px-2.5 py-1 rounded-lg tabular-nums">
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
