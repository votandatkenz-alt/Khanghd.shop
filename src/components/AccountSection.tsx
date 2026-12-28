import { useMemo } from 'react';
import { ShieldCheck, ShieldOff, ShoppingBag } from 'lucide-react';
import type { HayDayAccount, SiteImageMap } from '../types/store';
import {
  DEFAULT_FARM_INFO_LINES,
  formatDiamondsDisplay,
  formatNumber,
  formatShortCoins,
  formatVND,
  getAccountImage,
  getAccountStatusLabel,
  getDiscountedPrice,
  resolveAccountWarranty,
} from '../lib/format';
import { SafeImage } from './SafeImage';

interface AccountSectionProps {
  accounts: HayDayAccount[];
  siteImages: SiteImageMap;
  loading: boolean;
  sectionFilter?: 'all' | 'kho_co_do' | 'kho_trong';
  onViewDetail: (account: HayDayAccount) => void;
  onAddToCart: (account: HayDayAccount) => void;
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
  loading,
  sectionFilter = 'all',
  onViewDetail,
  onAddToCart,
}: AccountSectionProps) {
  const sortedAccounts = useMemo(
    () => [...accounts].sort((a, b) => a.level - b.level),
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

    return (
      <article
        key={acc.id}
        className="group bg-white border border-[#DCE7DF] rounded-2xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-1 hover:border-[#10B981]/60 hover:shadow-[0_14px_30px_-20px_rgba(16,185,129,0.5)]"
      >
        <button
          type="button"
          onClick={() => onViewDetail(acc)}
          className="aspect-[4/3] w-full overflow-hidden bg-[#EFF2EC] text-left cursor-pointer"
        >
          <SafeImage
            src={getAccountImage(acc.imageKey, acc.imageUrl, siteImages)}
            alt={acc.title}
            fallbackLabel={`${acc.code} · LV ${acc.level}`}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        </button>

        <div className="p-5 flex-1 flex flex-col">
          {/* Quiet unboxed metadata line */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#526056] mb-2">
            <div className="flex items-center gap-1.5">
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
                Còn {stock} farm
              </span>
            )}
          </div>

          <h3 className="text-base font-semibold text-[#18241C] leading-snug mb-3">
            <button
              type="button"
              onClick={() => onViewDetail(acc)}
              className="text-left hover:text-[#1E6B43] transition-colors cursor-pointer"
            >
              {acc.title}
            </button>
          </h3>

          {/* Compact tabular specs row */}
          <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 p-3 rounded-xl bg-gradient-to-br from-[#F7FBF8] to-[#FFFDF5] border border-[#E6EFE8] text-xs mb-3">
            <div>
              <p className="text-[#526056] mb-0.5">Level</p>
              <p className="font-mono font-bold text-[#15803D] tabular-nums">{acc.level}</p>
            </div>
            <div>
              <p className="text-[#526056] mb-0.5">Barn / Silo</p>
              <p className="font-mono font-semibold text-[#18241C] tabular-nums">
                {formatNumber(acc.barn)} / {formatNumber(acc.silo)}
              </p>
            </div>
            <div>
              <p className="text-[#526056] mb-0.5">Coin</p>
              <p className="font-mono font-bold text-[#D97706] tabular-nums">
                {formatShortCoins(acc.coins)}
              </p>
            </div>
            <div>
              <p className="text-[#526056] mb-0.5">Kim cương</p>
              <p className="font-mono font-bold text-[#0284C7] tabular-nums">
                {formatDiamondsDisplay(acc.diamonds, acc.diamondsRandom)}
              </p>
            </div>
            <div className="col-span-2 flex items-center justify-between gap-2 pt-1.5 border-t border-[#EFF2EC]">
              <span className="text-[#526056]">Kho có:</span>
              <span className="font-semibold text-[#18241C] text-right">
                {acc.warehouseContents || (isEmptyWarehouse(acc) ? 'Kho trống sạch đồ' : 'Full đồ theo mô tả')}
              </span>
            </div>
            <div className="col-span-2 flex items-center justify-between gap-2">
              <span className="text-[#526056]">Đất:</span>
              <span className="font-medium text-[#18241C] text-right">{landDisplay}</span>
            </div>
          </div>

          {/* Thông tin Farm */}
          <div className="text-[11px] text-[#526056] space-y-0.5 mb-3">
            <p className="font-semibold text-[#18241C]">Thông tin Farm</p>
            {farmInfoLines.map((line) => (
              <p key={line} className="leading-snug">
                • {line}
              </p>
            ))}
          </div>

          {/* Account warranty policy */}
          {(() => {
            const warranty = resolveAccountWarranty(acc);
            return (
              <div
                className={`rounded-lg border px-3 py-2 text-[11px] space-y-0.5 mb-4 ${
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
                      className={`flex items-center gap-1.5 font-semibold ${
                        warranty.hasAnyLockWarranty ? 'text-[#18241C]' : 'text-[#9A660C]'
                      }`}
                    >
                      {warranty.hasAnyLockWarranty ? (
                        <ShieldCheck className="w-3.5 h-3.5 text-[#1E6B43] shrink-0" />
                      ) : (
                        <ShieldOff className="w-3.5 h-3.5 text-[#9A660C] shrink-0" />
                      )}
                      <span>{warranty.lockLabel}</span>
                    </p>
                    <p className="leading-snug text-[#526056]">{warranty.items[1]}</p>
                  </>
                ) : (
                  <>
                    <p className="flex items-center gap-1.5 font-semibold text-[#B42318]">
                      <ShieldOff className="w-3.5 h-3.5 text-[#B42318] shrink-0" />
                      <span>Không bảo hành</span>
                    </p>
                    <p className="leading-snug">
                      Farm này bán giá tốt và không áp dụng chính sách bảo hành.
                    </p>
                  </>
                )}
                {isEmptyWarehouse(acc) && (
                  <p className="leading-snug font-semibold text-[#9A660C] pt-1 border-t border-[#E2E6DF]">
                    Order 2-3 ngày có acc · Cọc trước 100.000đ
                  </p>
                )}
              </div>
            );
          })()}

          <div className="mt-auto flex items-center justify-between gap-3">
            <div>
              {discountPct > 0 && (
                <div className="flex items-center gap-1.5 text-[11px]">
                  <span className="font-price text-[#78857C] line-through font-medium">
                    {formatVND(acc.price)}
                  </span>
                  <span className="font-price font-bold text-[#B91C1C] bg-[#FEE2E2] px-1.5 py-0.5 rounded">
                    -{discountPct}%
                  </span>
                </div>
              )}
              <p className="font-price text-xl font-extrabold text-[#C2410C] leading-tight">
                {formatVND(finalPrice)}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onViewDetail(acc)}
                className="px-3 py-2 text-xs font-semibold text-[#18241C] bg-[#F7F8F5] border border-[#DCE7DF] rounded-xl hover:bg-[#E8F3EC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Chi tiết
              </button>
              <button
                type="button"
                disabled={!isAvailable}
                onClick={() => onAddToCart(acc)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl transition-all whitespace-nowrap shrink-0 ${
                  isAvailable
                    ? isEmptyWarehouse(acc)
                      ? 'bg-gradient-to-r from-[#D97706] to-[#EA580C] text-white hover:opacity-95 shadow-xs cursor-pointer'
                      : 'bg-gradient-to-r from-[#1E6B43] to-[#0D9488] text-white hover:opacity-95 shadow-xs cursor-pointer'
                    : 'bg-[#EFF2EC] text-[#78857C] cursor-not-allowed'
                }`}
              >
                <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
                <span>{isAvailable ? 'Mua' : statusLabel}</span>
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
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="bg-white border border-[#E2E6DF] rounded-xl overflow-hidden animate-pulse">
              <div className="aspect-[4/3] bg-[#EFF2EC]" />
              <div className="p-5 space-y-3">
                <div className="h-3 w-28 bg-[#EFF2EC] rounded" />
                <div className="h-5 w-3/4 bg-[#EFF2EC] rounded" />
                <div className="h-10 w-full bg-[#EFF2EC] rounded" />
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
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {stockedAccounts.map(renderCard)}
                </div>
              </div>
            )}

          {(sectionFilter === 'all' || sectionFilter === 'kho_trong') &&
            emptyAccounts.length > 0 && (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-6 border-b-2 border-[#F59E0B]/40">
                  <div className="flex items-start gap-2.5">
                    <span className="w-2.5 h-9 rounded-full bg-gradient-to-b from-[#D97706] to-[#F59E0B] mt-0.5" aria-hidden="true" />
                    <div>
                      <h3 className="font-display text-xl font-bold text-[#92400E]">Acc kho trống</h3>
                      <p className="text-xs font-semibold text-[#B45309] mt-0.5">
                        Acc order 2-3 ngày có acc · Cọc trước 100.000đ khi đặt hàng
                      </p>
                    </div>
                  </div>
                  <span className="text-xs font-mono font-bold text-[#92400E] bg-[#FEF3C7] px-2.5 py-1 rounded-lg tabular-nums">
                    {emptyAccounts.length} acc
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {emptyAccounts.map(renderCard)}
                </div>
              </div>
            )}
        </div>
      )}
    </section>
  );
}
