import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Home, MessageCircle, ShieldCheck, ShieldOff, ShoppingBag, X, ZoomIn } from 'lucide-react';
import type { HayDayAccount, ShopSettings, SiteImageMap } from '../types/store';
import {
  buildZaloHref,
  DEFAULT_FARM_INFO_LINES,
  formatDiamondsDisplay,
  formatNumber,
  formatShortCoins,
  formatVND,
  getAccountImages,
  getAccountStatusLabel,
  getDiscountedPrice,
  getEmptyBarnDepositAmount,
  getTierLabel,
  resolveAccountWarranty,
  SHOP_CONTACT,
} from '../lib/format';
import {
  HayDayBarnIcon,
  HayDayCoinIcon,
  HayDayDiamondIcon,
  HayDayLevelStar,
  HayDaySiloIcon,
} from './HayDayIcons';
import { SafeImage } from './SafeImage';

interface AccountDetailModalProps {
  account: HayDayAccount | null;
  siteImages: SiteImageMap;
  shopSettings?: ShopSettings;
  onClose: () => void;
  onAddToCart: (account: HayDayAccount) => void;
  onBackHome?: () => void;
}

export function AccountDetailModal({
  account,
  siteImages,
  shopSettings,
  onClose,
  onAddToCart,
  onBackHome,
}: AccountDetailModalProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    setActiveIdx(0);
    setLightboxOpen(false);
  }, [account?.id]);

  if (!account) return null;

  const images = getAccountImages(account.imageKey, account.imageUrl, account.imageUrls, siteImages);
  const safeIdx = activeIdx < images.length ? activeIdx : 0;
  const hasMultipleImages = images.length > 1;
  const stock = account.stockCount ?? 1;
  const isOutOfStock = account.status === 'sold' || stock <= 0;
  const isAvailable = account.status === 'available' && stock > 0;
  const statusLabel = isOutOfStock ? 'Hết hàng' : getAccountStatusLabel(account.status);
  const discountPct = Math.max(0, Math.min(90, Math.round(account.discountPercent ?? 0)));
  const finalPrice = getDiscountedPrice(account.price, discountPct);
  const warranty = resolveAccountWarranty(account);
  const farmInfoLines = account.farmInfo
    ? account.farmInfo.split('·').map((s) => s.trim()).filter(Boolean)
    : [...DEFAULT_FARM_INFO_LINES];
  const landDisplay =
    account.landNote?.trim() ||
    (account.landExpanded >= 100
      ? 'Đất cũ mở Full'
      : account.landExpanded === 0
      ? 'Đất chưa mở'
      : `Mở ${account.landExpanded}%`);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#18241C]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={account.title}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl bg-white rounded-2xl border border-[#E2E6DF] overflow-hidden max-h-[90vh] overflow-y-auto"
      >
        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Left media gallery column */}
          <div className="md:col-span-5 bg-[#EFF2EC] flex flex-col">
            <div className="relative flex-1 min-h-[220px] md:min-h-[320px] bg-[#F4F6F2] flex items-center justify-center overflow-hidden p-2.5 sm:p-3">
              <button
                type="button"
                aria-label="Xem ảnh kích thước gốc"
                onClick={() => setLightboxOpen(true)}
                className="w-full flex items-center justify-center cursor-zoom-in focus:outline-none"
              >
                <SafeImage
                  key={images[safeIdx]}
                  src={images[safeIdx]}
                  alt={`${account.title} - ảnh ${safeIdx + 1}`}
                  fallbackLabel={`${account.code} · Level ${account.level}`}
                  className="max-w-full max-h-[55vh] md:max-h-[65vh] w-auto h-auto object-contain rounded-lg"
                />
              </button>
              <button
                type="button"
                aria-label="Mở ảnh toàn màn hình"
                onClick={() => setLightboxOpen(true)}
                className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-[#18241C]/65 text-white flex items-center justify-center hover:bg-[#18241C]/85 transition-colors cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              {hasMultipleImages && (
                <>
                  <button
                    type="button"
                    aria-label="Ảnh trước"
                    onClick={() => setActiveIdx((prev) => (prev - 1 + images.length) % images.length)}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#18241C]/65 text-white flex items-center justify-center hover:bg-[#18241C]/85 transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Ảnh tiếp theo"
                    onClick={() => setActiveIdx((prev) => (prev + 1) % images.length)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-[#18241C]/65 text-white flex items-center justify-center hover:bg-[#18241C]/85 transition-colors cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-full bg-[#18241C]/75 text-white font-price text-[11px] font-semibold">
                    {safeIdx + 1}/{images.length}
                  </span>
                </>
              )}
            </div>
            {hasMultipleImages && (
              <div className="grid grid-cols-3 gap-2 p-2.5 bg-white border-t border-[#E2E6DF]">
                {images.map((src, idx) => (
                  <button
                    key={`${idx}-${src.slice(0, 20)}`}
                    type="button"
                    aria-label={`Xem ảnh ${idx + 1}`}
                    onClick={() => setActiveIdx(idx)}
                    className={`aspect-[4/3] rounded-lg overflow-hidden border-2 bg-[#F4F6F2] flex items-center justify-center transition-all cursor-pointer ${
                      idx === safeIdx
                        ? 'border-[#1E6B43] ring-1 ring-[#1E6B43]/30 opacity-100'
                        : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <SafeImage
                      src={src}
                      alt={`Ảnh thu nhỏ ${idx + 1}`}
                      className="max-w-full max-h-full w-auto h-auto object-contain"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right contiguous purchase module */}
          <div className="md:col-span-7 p-6 sm:p-8 flex flex-col">
            <div className="flex items-start justify-between gap-4 mb-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#526056]">
                <span className="font-mono font-semibold text-[#18241C]">{account.code}</span>
                <span aria-hidden="true">·</span>
                <span>{getTierLabel(account.tier)}</span>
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
                {isAvailable && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">Còn {stock} farm</span>
                  </>
                )}
              </div>
              <button
                type="button"
                aria-label="Đóng chi tiết"
                onClick={onClose}
                className="p-1.5 rounded-lg text-[#526056] hover:bg-[#EFF2EC] hover:text-[#18241C] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <h2 className="font-display text-2xl font-bold text-[#18241C] leading-tight mb-3">
              {account.title}
            </h2>

            <div className="flex items-baseline gap-3 mb-5">
              <p className="font-price text-3xl font-extrabold text-[#C2410C]">
                {formatVND(finalPrice)}
              </p>
              {discountPct > 0 && (
                <>
                  <span className="font-price text-sm font-medium text-[#78857C] line-through">
                    {formatVND(account.price)}
                  </span>
                  <span className="font-price text-xs font-bold text-[#B42318]">
                    Giảm {discountPct}%
                  </span>
                </>
              )}
            </div>

            <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 py-4 border-y border-[#E2E6DF] text-sm mb-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[#526056]">
                  <HayDayLevelStar level={account.level} className="w-6 h-6" />
                  <span>Level</span>
                </span>
                <span className="font-mono font-bold text-[#1D4ED8] tabular-nums">LV {account.level}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#526056]">Thị trấn</span>
                <span className="font-mono font-semibold text-[#18241C] tabular-nums">LV {account.townLevel || 1}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[#526056]">
                  <HayDayBarnIcon className="w-4 h-4" />
                  <span>Kho Barn</span>
                </span>
                <span className="font-mono font-semibold text-[#18241C] tabular-nums">{formatNumber(account.barn)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[#526056]">
                  <HayDaySiloIcon className="w-4 h-4" />
                  <span>Kho Silo</span>
                </span>
                <span className="font-mono font-semibold text-[#18241C] tabular-nums">{formatNumber(account.silo)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[#526056]">
                  <HayDayCoinIcon className="w-4 h-4" />
                  <span>Coin</span>
                </span>
                <span className="font-mono font-bold text-[#D97706] tabular-nums">{formatShortCoins(account.coins)}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[#526056]">
                  <HayDayDiamondIcon className="w-4 h-4" />
                  <span>Kim cương</span>
                </span>
                <span className="font-mono font-bold text-[#9333EA] tabular-nums">
                  {formatDiamondsDisplay(account.diamonds, account.diamondsRandom)}
                </span>
              </div>
              <div className="col-span-2 flex justify-between gap-2 pt-2 border-t border-[#EFF2EC]">
                <span className="text-[#526056]">Kho có</span>
                <span className="font-semibold text-[#18241C] text-right">
                  {account.warehouseContents || (account.tier === 'kho_trong' ? 'Kho trống sạch đồ' : 'Theo mô tả')}
                </span>
              </div>
              <div className="col-span-2 flex justify-between gap-2">
                <span className="text-[#526056]">Tình trạng đất</span>
                <span className="font-medium text-[#18241C] text-right">{landDisplay}</span>
              </div>
            </div>

            <div className="rounded-xl bg-[#F7F8F5] border border-[#E2E6DF] p-4 mb-4">
              <p className="text-xs font-bold text-[#18241C] mb-1.5">Thông tin Farm</p>
              <ul className="space-y-1 text-xs text-[#526056]">
                {farmInfoLines.map((line) => (
                  <li key={line}>• {line}</li>
                ))}
              </ul>
            </div>

            <p className="text-sm leading-relaxed text-[#526056] mb-3">{account.highlights}</p>

            <div className="flex items-start gap-2 text-xs text-[#1E6B43] mb-4">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{account.supercellStatus}</span>
            </div>

            <div
              className={`rounded-xl border p-4 mb-6 ${
                !warranty.hasWarranty
                  ? 'bg-[#FEF3F2]/70 border-[#FECDCA]'
                  : !warranty.hasAnyLockWarranty
                  ? 'bg-[#FEF6E7]/80 border-[#F5D08A]'
                  : 'bg-[#F7F8F5] border-[#E2E6DF]'
              }`}
            >
              {warranty.hasWarranty ? (
                <>
                  <p
                    className={`flex items-center gap-1.5 text-xs font-bold mb-2 ${
                      warranty.hasAnyLockWarranty ? 'text-[#18241C]' : 'text-[#9A660C]'
                    }`}
                  >
                    {warranty.hasAnyLockWarranty ? (
                      <ShieldCheck className="w-4 h-4 text-[#1E6B43] shrink-0" />
                    ) : (
                      <ShieldOff className="w-4 h-4 text-[#9A660C] shrink-0" />
                    )}
                    <span>
                      {warranty.hasAnyLockWarranty ? 'Có bảo hành khóa' : 'Không bảo hành khóa'} ·{' '}
                      {warranty.policyTitle}
                    </span>
                  </p>
                  <ul className="space-y-1 text-xs text-[#526056]">
                    {warranty.items.map((item) => (
                      <li key={item} className="leading-relaxed">
                        • {item}
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <>
                  <p className="flex items-center gap-1.5 text-xs font-bold text-[#B42318] mb-1">
                    <ShieldOff className="w-4 h-4 text-[#B42318] shrink-0" />
                    <span>Không bảo hành</span>
                  </p>
                  <p className="text-xs text-[#912018] leading-relaxed">
                    Tài khoản này bán giá tốt và không áp dụng chính sách bảo hành sau khi bàn giao.
                  </p>
                </>
              )}
              {account.tier === 'kho_trong' && (
                <p className="mt-2.5 pt-2.5 border-t border-[#E2E6DF] text-xs font-semibold text-[#9A660C]">
                  Acc order 2–3 ngày có acc · Cọc trước {formatVND(getEmptyBarnDepositAmount(account))} bằng ví số dư · Đã cọc không hoàn tiền.
                </p>
              )}
            </div>

            {account.tier === 'kho_trong' && (
              <div className="mb-4 rounded-xl border border-blue-200 bg-blue-50/70 p-3 space-y-2">
                <p className="text-xs font-bold text-[#1D4E89]">
                  Hoặc liên hệ Zalo / Facebook để mua trực tiếp (không cần lên đơn trên web)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={buildZaloHref(shopSettings?.zalo || SHOP_CONTACT.zalo)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0068FF] text-white text-xs font-bold hover:opacity-90 transition-opacity"
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Liên hệ Zalo</span>
                    <ExternalLink className="w-3 h-3 shrink-0 opacity-80" />
                  </a>
                  <a
                    href={SHOP_CONTACT.facebook}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1877F2] text-white text-xs font-bold hover:opacity-90 transition-opacity"
                  >
                    <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Liên hệ Facebook</span>
                    <ExternalLink className="w-3 h-3 shrink-0 opacity-80" />
                  </a>
                </div>
              </div>
            )}

            <div className="mt-auto flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!isAvailable}
                onClick={() => {
                  onAddToCart(account);
                  onClose();
                }}
                className={`flex-1 min-w-[120px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  isAvailable
                    ? account.tier === 'kho_trong'
                      ? 'bg-gradient-to-r from-[#D97706] to-[#EA580C] text-white hover:opacity-95 cursor-pointer'
                      : 'bg-[#1E6B43] text-white hover:bg-[#175535] cursor-pointer'
                    : 'bg-[#EFF2EC] text-[#78857C] cursor-not-allowed'
                }`}
              >
                <ShoppingBag className="w-4 h-4 shrink-0" />
                <span>
                  {isAvailable
                    ? account.tier === 'kho_trong'
                      ? `Đặt cọc ${formatVND(getEmptyBarnDepositAmount(account))}`
                      : 'Mua'
                    : statusLabel}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onBackHome) onBackHome();
                  else onClose();
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-3 text-sm font-semibold text-[#145333] bg-[#E8F3EC] border border-[#1E6B43]/25 rounded-lg hover:bg-[#d8ebdf] transition-colors whitespace-nowrap cursor-pointer"
              >
                <Home className="w-4 h-4 shrink-0" />
                <span>Quay lại trang chủ</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-3 text-sm font-semibold text-[#526056] border border-[#E2E6DF] rounded-lg hover:bg-[#EFF2EC] hover:text-[#18241C] transition-colors whitespace-nowrap cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      </div>

      {lightboxOpen && (
        <div
          className="fixed inset-0 z-[60] bg-black/90 flex items-center justify-center p-3 sm:p-6"
          onClick={(e) => {
            e.stopPropagation();
            setLightboxOpen(false);
          }}
        >
          <button
            type="button"
            aria-label="Đóng xem ảnh"
            onClick={(e) => {
              e.stopPropagation();
              setLightboxOpen(false);
            }}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          {hasMultipleImages && (
            <>
              <button
                type="button"
                aria-label="Ảnh trước"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIdx((prev) => (prev - 1 + images.length) % images.length);
                }}
                className="absolute left-3 sm:left-5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="Ảnh tiếp theo"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIdx((prev) => (prev + 1) % images.length);
                }}
                className="absolute right-3 sm:right-5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 transition-colors cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
              <span className="absolute bottom-4 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-black/60 text-white font-price text-xs font-semibold">
                {safeIdx + 1} / {images.length}
              </span>
            </>
          )}

          <SafeImage
            key={`lightbox-${images[safeIdx]}`}
            src={images[safeIdx]}
            alt={`${account.title} - ảnh gốc ${safeIdx + 1}`}
            className="max-w-[95vw] max-h-[88vh] w-auto h-auto object-contain rounded-lg"
          />
        </div>
      )}
    </div>
  );
}
