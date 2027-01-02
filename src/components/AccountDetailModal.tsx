import { useEffect, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Heart, Image as ImageIcon, Mail, ShieldCheck, ShieldOff, ShoppingBag, X, Zap, ZoomIn } from 'lucide-react';
import type { GmailStatus, HayDayAccount, ShopSettings, SiteImageMap } from '../types/store';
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
  getGmailStatusBadgeClass,
  getTierLabel,
  GMAIL_STATUS_OPTIONS,
  normalizeBulletText,
  normalizeDiscountPercent,
  normalizeGmailStatus,
  parseFarmInfoLines,
  resolveAccountWarranty,
} from '../lib/format';
import { SafeImage } from './SafeImage';

interface AccountDetailModalProps {
  account: HayDayAccount | null;
  siteImages: SiteImageMap;
  shopSettings?: ShopSettings;
  showIllustrationLabel?: boolean;
  isAdmin?: boolean;
  isSaved?: boolean;
  onToggleSave?: (accountId: string) => void;
  onUpdateGmailStatus?: (accountId: string, nextStatus: GmailStatus) => Promise<void>;
  onClose: () => void;
  onAddToCart: (account: HayDayAccount, sourceEl?: HTMLElement | null) => void;
  onBuyNow: (account: HayDayAccount, sourceEl?: HTMLElement | null) => void;
}

export function AccountDetailModal({
  account,
  siteImages,
  shopSettings: _shopSettings,
  showIllustrationLabel = true,
  isAdmin = false,
  isSaved = false,
  onToggleSave,
  onUpdateGmailStatus,
  onClose,
  onAddToCart,
  onBuyNow,
}: AccountDetailModalProps) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [farmInfoOpen, setFarmInfoOpen] = useState(false);
  const [savingGmail, setSavingGmail] = useState(false);
  const [gmailError, setGmailError] = useState<string | null>(null);

  useEffect(() => {
    setActiveIdx(0);
    setFarmInfoOpen(false);
    setLightboxOpen(false);
    setSavingGmail(false);
    setGmailError(null);
  }, [account?.id]);

  if (!account) return null;

  const images = getAccountImages(account.imageKey, account.imageUrl, account.imageUrls, siteImages);
  const safeIdx = activeIdx < images.length ? activeIdx : 0;
  const hasMultipleImages = images.length > 1;
  const stock = account.stockCount ?? 1;
  const isOutOfStock = account.status === 'sold' || stock <= 0;
  const isAvailable = account.status === 'available' && stock > 0;
  const statusLabel = isOutOfStock ? 'Hết hàng' : getAccountStatusLabel(account.status);
  const discountPct = normalizeDiscountPercent(account.discountPercent);
  const finalPrice = getDiscountedPrice(account.price, discountPct, account.discountAmount);
  const warranty = resolveAccountWarranty(account);
  const farmInfoLines = parseFarmInfoLines(account.farmInfo);
  const gmailStatus = normalizeGmailStatus(account.gmailStatus);
  const formattedHighlights = normalizeBulletText(account.highlights);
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
        className="w-full max-w-4xl bg-white dark:bg-[#162628] rounded-2xl border border-[#E2E6DF] dark:border-[#2A4346] overflow-hidden max-h-[90vh] overflow-y-auto"
      >
        <div className="grid grid-cols-1 md:grid-cols-12">
          {/* Left media gallery column */}
          <div className="md:col-span-5 bg-[#EFF2EC] dark:bg-[#1C2F32] flex flex-col">
            <div className="relative aspect-[4/3] w-full bg-[#F4F6F2] dark:bg-[#152426] flex items-center justify-center overflow-hidden">
              <button
                type="button"
                aria-label="Xem ảnh kích thước gốc"
                onClick={() => setLightboxOpen(true)}
                className="w-full h-full flex items-center justify-center cursor-zoom-in focus:outline-none"
              >
                <SafeImage
                  key={images[safeIdx]}
                  src={images[safeIdx]}
                  fallbackSrc={getAccountImages(account.imageKey, undefined, undefined, siteImages)[0]}
                  alt={`${account.title} - ảnh ${safeIdx + 1}`}
                  fallbackLabel={`${account.code} · Level ${account.level}`}
                  className={`w-full h-full object-cover ${
                    isOutOfStock ? 'grayscale brightness-75' : ''
                  }`}
                />
              </button>
              {isOutOfStock && (
                <div className="pointer-events-none absolute inset-0 bg-[#1F2937]/50 backdrop-blur-[1px] flex items-center justify-center p-3">
                  <span className="px-4 py-1.5 rounded-lg bg-[#111827]/85 border border-white/40 text-white text-sm sm:text-base font-extrabold tracking-wide uppercase shadow-lg">
                    ĐÃ BÁN HẾT
                  </span>
                </div>
              )}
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
            {showIllustrationLabel && (
              <div className="flex items-center justify-center gap-1.5 px-3 py-1.5 bg-[#F7F8F5] border-t border-[#E2E6DF] text-[11px] font-medium text-[#526056]">
                <ImageIcon className="w-3.5 h-3.5 text-[#1E6B43] shrink-0" />
                <span>Ảnh minh họa</span>
              </div>
            )}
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
              <div className="flex items-center gap-1 shrink-0">
                {onToggleSave && (
                  <button
                    type="button"
                    aria-label={isSaved ? 'Bỏ lưu acc' : 'Lưu acc này'}
                    aria-pressed={isSaved}
                    onClick={() => onToggleSave(account.id)}
                    className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                      isSaved
                        ? 'bg-[#E11D48] text-white border-[#E11D48]'
                        : 'text-[#526056] dark:text-[#ADC2BC] border-[#D8E5DA] dark:border-[#325054] hover:bg-[#FEF3F2] dark:hover:bg-[#311F21]'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isSaved ? 'fill-current' : ''}`} />
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Đóng chi tiết"
                  onClick={onClose}
                  className="p-1.5 rounded-lg text-[#526056] dark:text-[#ADC2BC] hover:bg-[#EFF2EC] dark:hover:bg-[#22383B] hover:text-[#18241C] dark:hover:text-[#EBF2EE] transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <h2 className="font-display text-2xl font-bold text-[#18241C] leading-tight mb-3">
              {account.title}
            </h2>

            <div className="flex items-baseline gap-3 mb-5">
              <p className="font-price text-3xl font-extrabold text-[#DC2626] dark:text-[#F87171]">
                {formatVND(finalPrice)}
              </p>
              {discountPct > 0 && (
                <>
                  <span className="font-price text-sm font-medium text-[#78857C] line-through">
                    {formatVND(account.price)}
                  </span>
                  <span className="font-price text-xs font-bold text-[#B42318]">
                    Giảm {formatDiscountPercent(discountPct)}%
                  </span>
                </>
              )}
            </div>

            {/* Individual mini spec cards in soft light cream / calm dark slate */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-3">
              <div className="rounded-xl bg-[#FAF7F2] dark:bg-[#1C2F32] border border-[#EAE3D5] dark:border-[#2F4B4F] px-3 py-2 min-w-0">
                <p className="text-[11px] font-medium text-[#6B5E4A] dark:text-[#9BB5AE] leading-normal">Level</p>
                <p className="font-sans text-sm font-bold text-[#18241C] dark:text-[#EBF2EE] tabular-nums leading-normal mt-0.5">
                  LV {account.level}
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF7F2] dark:bg-[#1C2F32] border border-[#EAE3D5] dark:border-[#2F4B4F] px-3 py-2 min-w-0">
                <p className="text-[11px] font-medium text-[#6B5E4A] dark:text-[#9BB5AE] leading-normal">Barn / Silo</p>
                <p className="font-sans text-sm font-bold text-[#18241C] dark:text-[#EBF2EE] tabular-nums leading-normal mt-0.5 break-words">
                  {formatNumber(account.barn)}/{formatNumber(account.silo)}
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF7F2] dark:bg-[#1C2F32] border border-[#EAE3D5] dark:border-[#2F4B4F] px-3 py-2 min-w-0">
                <p className="text-[11px] font-medium text-[#6B5E4A] dark:text-[#9BB5AE] leading-normal">Coin</p>
                <p className="font-sans text-sm font-bold text-[#18241C] dark:text-[#EBF2EE] tabular-nums leading-normal mt-0.5 break-words">
                  {formatShortCoins(account.coins)}
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF7F2] dark:bg-[#1C2F32] border border-[#EAE3D5] dark:border-[#2F4B4F] px-3 py-2 min-w-0">
                <p className="text-[11px] font-medium text-[#6B5E4A] dark:text-[#9BB5AE] leading-normal">Kim cương</p>
                <p className="font-sans text-sm font-bold text-[#18241C] dark:text-[#EBF2EE] tabular-nums leading-normal mt-0.5 break-words">
                  {formatDiamondsDisplay(account.diamonds, account.diamondsRandom)}
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF7F2] dark:bg-[#1C2F32] border border-[#EAE3D5] dark:border-[#2F4B4F] px-3 py-2 min-w-0">
                <p className="text-[11px] font-medium text-[#6B5E4A] dark:text-[#9BB5AE] leading-normal">Thị trấn</p>
                <p className="font-sans text-sm font-bold text-[#18241C] dark:text-[#EBF2EE] tabular-nums leading-normal mt-0.5">
                  LV {account.townLevel || 1}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#F7F8F5] dark:bg-[#1A352F] border border-[#E2E6DF] dark:border-[#2A4346] px-3.5 py-2.5 text-xs space-y-1.5 mb-3">
              <div className="flex justify-between gap-2">
                <span className="text-[#526056] dark:text-[#ADC2BC]">Kho có</span>
                <span className="font-semibold text-[#18241C] dark:text-[#EBF2EE] text-right">
                  {account.warehouseContents || (account.tier === 'kho_trong' ? 'Kho trống sạch đồ' : 'Theo mô tả')}
                </span>
              </div>
              <div className="flex justify-between gap-2 pt-1.5 border-t border-[#E2E6DF] dark:border-[#2A4346]">
                <span className="text-[#526056] dark:text-[#ADC2BC]">Tình trạng đất</span>
                <span className="font-medium text-[#18241C] dark:text-[#EBF2EE] text-right">{landDisplay}</span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-[#E2E6DF] dark:border-[#2A4346]">
                <span className="inline-flex items-center gap-1.5 text-[#526056] dark:text-[#ADC2BC]">
                  <Mail className="w-3.5 h-3.5 text-[#1E6B43] shrink-0" />
                  <span>Tình trạng Gmail</span>
                </span>
                {isAdmin && onUpdateGmailStatus ? (
                  <div className="flex flex-col items-end gap-1">
                    <select
                      aria-label="Chọn tình trạng Gmail"
                      disabled={savingGmail}
                      value={gmailStatus}
                      onChange={async (e) => {
                        const nextVal = normalizeGmailStatus(e.target.value);
                        setSavingGmail(true);
                        setGmailError(null);
                        try {
                          await onUpdateGmailStatus(account.id, nextVal);
                        } catch {
                          setGmailError('Không lưu được trạng thái Gmail.');
                        } finally {
                          setSavingGmail(false);
                        }
                      }}
                      className={`px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#1E6B43]/30 disabled:opacity-60 ${getGmailStatusBadgeClass(gmailStatus)}`}
                    >
                      {GMAIL_STATUS_OPTIONS.map((opt) => (
                        <option key={opt} value={opt} className="bg-white text-[#18241C]">
                          {opt}
                        </option>
                      ))}
                    </select>
                    {savingGmail && (
                      <span className="text-[10px] font-medium text-[#526056]">Đang lưu...</span>
                    )}
                    {gmailError && (
                      <span className="text-[10px] font-semibold text-[#B42318]">{gmailError}</span>
                    )}
                  </div>
                ) : (
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-xs font-bold ${getGmailStatusBadgeClass(gmailStatus)}`}
                  >
                    {gmailStatus}
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-xl bg-[#F7F8F5] dark:bg-[#1C2F32] border border-[#E2E6DF] dark:border-[#2A4346] mb-4 overflow-hidden">
              <button
                type="button"
                onClick={() => setFarmInfoOpen((prev) => !prev)}
                aria-expanded={farmInfoOpen}
                className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs font-bold text-[#18241C] dark:text-[#EBF2EE] hover:bg-[#EFF2EC] dark:hover:bg-[#22383B] transition-colors cursor-pointer"
              >
                <span>Thông tin Farm</span>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#526056] dark:text-[#ADC2BC]">
                  <span>{farmInfoOpen ? 'Ẩn' : 'Xem'}</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform duration-200 ${
                      farmInfoOpen ? 'rotate-180' : ''
                    }`}
                  />
                </span>
              </button>
              {farmInfoOpen && (
                <ul className="px-3.5 pb-3 pt-2 border-t border-[#E2E6DF] dark:border-[#2A4346] space-y-1 text-xs text-[#526056] dark:text-[#C5D6D1]">
                  {farmInfoLines.map((line, idx) => (
                    <li key={`${idx}-${line}`} className="leading-relaxed whitespace-pre-wrap">
                      • {line}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {formattedHighlights && (
              <p className="text-sm leading-relaxed text-[#526056] dark:text-[#C5D6D1] whitespace-pre-line mb-3">
                {formattedHighlights}
              </p>
            )}

            <div className="flex items-start gap-2 text-xs text-[#1E6B43] mb-4">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{account.supercellStatus}</span>
            </div>

            <div
              className={`rounded-xl border p-4 mb-6 ${
                !warranty.hasWarranty
                  ? 'bg-[#FEF3F2]/70 dark:bg-[#311F21] border-[#FECDCA] dark:border-[#603437]'
                  : !warranty.hasAnyLockWarranty
                  ? 'bg-[#FEF6E7]/80 dark:bg-[#2B291C] border-[#F5D08A] dark:border-[#5C4E26]'
                  : 'bg-[#F7F8F5] dark:bg-[#1A352F] border-[#E2E6DF] dark:border-[#2A4346]'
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
                  <ul className="space-y-1.5 text-xs text-[#18241C]">
                    {warranty.items.map((item) => (
                      <li key={item} className="flex items-start gap-1.5 leading-relaxed font-semibold">
                        <ShieldCheck className="w-3.5 h-3.5 text-[#1E6B43] shrink-0 mt-0.5" />
                        <span>{item}</span>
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
                  Order 2–3 ngày có cọc: {formatVND(getEmptyBarnDepositAmount(account))}
                </p>
              )}
            </div>

            <div className="mt-auto grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!isAvailable}
                onClick={(e) => {
                  onAddToCart(account, e.currentTarget);
                }}
                className={`sm:flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-3 text-xs sm:text-sm font-bold rounded-xl border transition-colors whitespace-nowrap ${
                  isAvailable
                    ? 'bg-[#E8F3EC] text-[#145333] border-[#1E6B43]/30 hover:bg-[#d8ebdf] cursor-pointer'
                    : 'bg-[#EFF2EC] text-[#78857C] border-[#E2E6DF] cursor-not-allowed'
                }`}
              >
                <ShoppingBag className="w-4 h-4 shrink-0" />
                <span>{isAvailable ? 'Thêm giỏ hàng' : statusLabel}</span>
              </button>
              <button
                type="button"
                disabled={!isAvailable}
                onClick={(e) => {
                  onBuyNow(account, e.currentTarget);
                  onClose();
                }}
                className={`sm:flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-3 text-xs sm:text-sm font-bold rounded-xl transition-colors whitespace-nowrap ${
                  isAvailable
                    ? 'bg-gradient-to-r from-[#1E6B43] to-[#0D9488] text-white hover:opacity-95 cursor-pointer'
                    : 'bg-[#EFF2EC] text-[#78857C] cursor-not-allowed'
                }`}
              >
                <Zap className="w-4 h-4 shrink-0" />
                <span>{isAvailable ? 'Mua ngay' : statusLabel}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="col-span-2 sm:col-span-1 px-4 py-3 text-sm font-semibold text-[#526056] border border-[#E2E6DF] rounded-xl hover:bg-[#EFF2EC] hover:text-[#18241C] transition-colors whitespace-nowrap cursor-pointer"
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
