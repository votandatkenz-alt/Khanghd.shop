import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Home,
  MessageCircle,
  Phone,
  Search,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { createEmptyBarnDepositOrderWithWallet } from '../lib/firestoreStore';
import {
  buildZaloHref,
  formatNumber,
  formatVND,
  generateOrderCode,
  getAccountImage,
  getDiscountedPrice,
  getEmptyBarnDepositAmount,
  SHOP_CONTACT,
} from '../lib/format';
import type { HayDayAccount, ShopSettings, SiteImageMap } from '../types/store';
import { HayDayBarnIcon, HayDayLevelStar, HayDaySiloIcon } from './HayDayIcons';
import { SafeImage } from './SafeImage';

interface EmptyBarnDepositModalProps {
  account: HayDayAccount | null;
  siteImages: SiteImageMap;
  shopSettings: ShopSettings;
  walletBalance: number;
  walletDisplayName: string;
  onClose: () => void;
  onRequireSignIn: () => void;
  onOpenWallet: () => void;
  onWalletBalanceUpdated: (nextBalance: number) => void;
  onOrderCreated: (orderCode: string) => void;
  onOpenOrders: () => void;
  onOpenLookup: (code: string) => void;
  onBackHome: () => void;
}

export function EmptyBarnDepositModal({
  account,
  siteImages,
  shopSettings,
  walletBalance,
  walletDisplayName,
  onClose,
  onRequireSignIn,
  onOpenWallet,
  onWalletBalanceUpdated,
  onOrderCreated,
  onOpenOrders,
  onOpenLookup,
  onBackHome,
}: EmptyBarnDepositModalProps) {
  const { user } = useAuth();
  const [zaloPhone, setZaloPhone] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedOrderCode, setConfirmedOrderCode] = useState<string | null>(null);

  useEffect(() => {
    setError(null);
    setConfirmedOrderCode(null);
    setNote('');
  }, [account?.id]);

  if (!account) return null;

  const fullPrice = getDiscountedPrice(account.price, account.discountPercent);
  const depositAmount = getEmptyBarnDepositAmount(account);
  const remainingAmount = Math.max(0, fullPrice - depositAmount);
  const hasEnoughBalance = Boolean(user && walletBalance >= depositAmount);
  const walletEnabled = shopSettings.walletPaymentEnabled !== false;
  const imgSrc = getAccountImage(account.imageKey, account.imageUrl, siteImages);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified) {
      onRequireSignIn();
      return;
    }
    const cleanPhone = zaloPhone.trim().replace(/\s+/g, '');
    if (!/^[0-9+]{8,15}$/.test(cleanPhone)) {
      setError('Vui lòng nhập số điện thoại Zalo hợp lệ (8–15 chữ số) để shop liên hệ khi có acc.');
      return;
    }
    if (!walletEnabled) {
      setError('Thanh toán bằng ví số dư hiện đang tạm tắt. Vui lòng liên hệ Zalo/Facebook.');
      return;
    }
    if (walletBalance < depositAmount) {
      setError('Số dư ví chưa đủ để thanh toán tiền cọc. Vui lòng nạp thêm vào ví trước.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const code = generateOrderCode();
      const result = await createEmptyBarnDepositOrderWithWallet({
        orderCode: code,
        accountCode: account.code,
        accountTitle: account.title,
        fullPrice,
        depositAmount,
        zaloPhone: cleanPhone,
        customerName: walletDisplayName || user.displayName || 'Khách hàng',
        note,
      });
      onWalletBalanceUpdated(result.newBalance);
      setConfirmedOrderCode(result.orderCode);
      onOrderCreated(result.orderCode);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Không thể tạo đơn đặt cọc lúc này. Vui lòng thử lại.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#18241C]/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Đặt cọc order acc kho trống"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl bg-[#FFFDF8] border-2 border-[#F59E0B]/45 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
      >
        {/* Warm amber header unique to empty-barn orders */}
        <div className="bg-gradient-to-r from-[#B45309] via-[#D97706] to-[#EA580C] px-5 py-4 text-white flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-100">
              Order Acc Kho Trống
            </p>
            <h2 className="font-price text-lg sm:text-xl font-extrabold leading-snug tracking-tight">
              {confirmedOrderCode ? 'Đã nhận đơn đặt cọc!' : 'Xác nhận đặt cọc bằng ví'}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Đóng"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {confirmedOrderCode ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-1.5 text-sm">
                  <p className="font-bold text-emerald-950">
                    Đã nhận đơn order acc kho trống #{confirmedOrderCode}
                  </p>
                  <p className="text-xs text-emerald-900 leading-relaxed">
                    Thời gian có acc dự kiến <strong>2–3 ngày hoặc sớm hơn</strong>. Vui lòng kiểm
                    tra trạng thái đơn hàng để nhận acc.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-[#F5D08A] bg-[#FEF9EC] p-3.5 text-xs space-y-1.5 text-[#7A4F01]">
                <div className="flex justify-between gap-2">
                  <span>Tiền cọc đã thanh toán:</span>
                  <span className="font-price font-extrabold text-[#1E6B43]">
                    {formatVND(depositAmount)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Còn lại thanh toán khi nhận acc:</span>
                  <span className="font-price font-extrabold text-[#C2410C]">
                    {formatVND(remainingAmount)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Số điện thoại Zalo:</span>
                  <span className="font-mono font-bold text-[#18241C]">{zaloPhone}</span>
                </div>
              </div>

              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-900 leading-relaxed">
                Lưu ý: Khi có acc, admin sẽ cập nhật thông báo ở trạng thái đơn hàng và liên hệ qua
                Zalo của bạn. Hãy chuẩn bị sẵn Gmail để liên kết acc.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenOrders();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#D97706] text-white text-xs font-bold hover:bg-[#B45309] cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Xem đơn hàng của tôi</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const c = confirmedOrderCode;
                    onClose();
                    onOpenLookup(c);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] text-[#1D4E89] text-xs font-bold hover:bg-[#DBEAFE] cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>Tra cứu mã đơn</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onBackHome}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#E8F3EC] border border-[#1E6B43]/25 text-[#145333] text-xs font-bold hover:bg-[#d8ebdf] cursor-pointer"
              >
                <Home className="w-4 h-4" />
                <span>Quay lại trang chủ</span>
              </button>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
              {/* Account summary card */}
              <div className="flex gap-3 p-3 rounded-xl bg-white border border-[#F5D08A]">
                <SafeImage
                  src={imgSrc}
                  alt={account.title}
                  className="w-20 h-20 rounded-lg object-cover shrink-0 bg-[#EFF2EC]"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] text-[#7A4F01]">
                    <span className="font-mono font-bold">{account.code}</span>
                    <span>·</span>
                    <span>Order 2–3 ngày</span>
                  </div>
                  <p className="text-sm font-bold text-[#18241C] line-clamp-2 leading-snug">
                    {account.title}
                  </p>
                  <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-[#526056]">
                    <span className="inline-flex items-center gap-1">
                      <HayDayLevelStar level={account.level} className="w-4 h-4" />
                      <strong className="text-[#1D4ED8]">LV {account.level}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono">
                      <HayDayBarnIcon className="w-3.5 h-3.5" />
                      {formatNumber(account.barn)}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono">
                      <HayDaySiloIcon className="w-3.5 h-3.5" />
                      {formatNumber(account.silo)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Deposit breakdown */}
              <div className="rounded-xl bg-[#FEF9EC] border border-[#F5D08A] p-3.5 space-y-2 text-xs">
                <div className="flex justify-between gap-2 text-[#526056]">
                  <span>Tổng giá acc</span>
                  <span className="font-price font-bold text-[#18241C]">{formatVND(fullPrice)}</span>
                </div>
                <div className="flex justify-between gap-2 pt-2 border-t border-[#F5D08A]/70 text-sm">
                  <span className="font-bold text-[#92400E]">Tiền cọc thanh toán ngay</span>
                  <span className="font-price font-extrabold text-[#C2410C]">
                    {formatVND(depositAmount)}
                  </span>
                </div>
                <div className="flex justify-between gap-2 text-[#526056]">
                  <span>Phần còn lại khi nhận acc</span>
                  <span className="font-price font-bold text-[#18241C]">
                    {formatVND(remainingAmount)}
                  </span>
                </div>
              </div>

              {/* Non-refundable warning */}
              <div className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-3 flex items-start gap-2.5 text-xs text-rose-950">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  <strong>Lưu ý:</strong> Khi đã cọc sẽ <strong>không được hoàn tiền</strong>. Khi
                  có acc admin sẽ thông báo, bạn liên hệ Zalo / Facebook để nhận và thanh toán phần
                  còn lại để nhận acc.
                </p>
              </div>

              {/* Zalo phone field */}
              <label className="block space-y-1">
                <span className="text-xs font-bold text-[#18241C] flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-[#D97706]" />
                  <span>Số điện thoại Zalo (bắt buộc)</span>
                </span>
                <input
                  type="tel"
                  required
                  maxLength={15}
                  value={zaloPhone}
                  onChange={(e) => setZaloPhone(e.target.value)}
                  placeholder="Nhập SĐT Zalo để shop liên hệ khi có acc"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E2E6DF] text-sm font-mono focus:outline-none focus:border-[#D97706]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[#526056]">Ghi chú thêm (không bắt buộc)</span>
                <input
                  type="text"
                  maxLength={200}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ví dụ: ưu tiên liên hệ buổi tối..."
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#E2E6DF] text-xs focus:outline-none focus:border-[#D97706]"
                />
              </label>

              {/* Wallet balance strip */}
              <div className="rounded-xl border border-[#DCE7DF] bg-white px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <Wallet className="w-4 h-4 text-[#1E6B43] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-[#526056]">Số dư ví hiện tại</p>
                    <p className="font-price font-extrabold text-[#18241C] tabular-nums">
                      {user ? formatVND(walletBalance) : 'Chưa đăng nhập'}
                    </p>
                  </div>
                </div>
                {user && !hasEnoughBalance ? (
                  <button
                    type="button"
                    onClick={onOpenWallet}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-[#1E6B43] text-white font-bold hover:bg-[#175535] cursor-pointer"
                  >
                    Nạp thêm
                  </button>
                ) : !user ? (
                  <button
                    type="button"
                    onClick={onRequireSignIn}
                    className="shrink-0 px-3 py-1.5 rounded-lg bg-[#1E6B43] text-white font-bold hover:bg-[#175535] cursor-pointer"
                  >
                    Đăng nhập
                  </button>
                ) : (
                  <span className="text-[11px] font-bold text-[#1E6B43]">Đủ số dư cọc</span>
                )}
              </div>

              {error && (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">
                  {error}
                </p>
              )}

              <div className="space-y-2 pt-1">
                <button
                  type="submit"
                  disabled={submitting || !walletEnabled || (Boolean(user) && !hasEnoughBalance)}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-[#D97706] to-[#EA580C] text-white text-sm font-bold hover:opacity-95 disabled:opacity-55 cursor-pointer"
                >
                  <Wallet className="w-4 h-4" />
                  <span>
                    {submitting
                      ? 'Đang xử lý đặt cọc...'
                      : `Thanh toán cọc ${formatVND(depositAmount)} bằng ví`}
                  </span>
                </button>
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-2.5 space-y-2">
                  <p className="text-[11px] font-semibold text-[#1D4E89] text-center">
                    Hoặc liên hệ Zalo / Facebook để mua trực tiếp (không cần lên đơn trên web)
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={buildZaloHref(shopSettings.zalo || SHOP_CONTACT.zalo)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0068FF] text-white text-xs font-bold hover:opacity-90 transition-opacity"
                    >
                      <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Zalo</span>
                      <ExternalLink className="w-3 h-3 shrink-0 opacity-80" />
                    </a>
                    <a
                      href={SHOP_CONTACT.facebook}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#1877F2] text-white text-xs font-bold hover:opacity-90 transition-opacity"
                    >
                      <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Facebook</span>
                      <ExternalLink className="w-3 h-3 shrink-0 opacity-80" />
                    </a>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onBackHome}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#E8F3EC] border border-[#1E6B43]/25 text-[#145333] text-xs font-bold hover:bg-[#d8ebdf] cursor-pointer"
                  >
                    <Home className="w-3.5 h-3.5" />
                    <span>Quay lại trang chủ</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3 py-2 rounded-xl border border-[#E2E6DF] bg-white text-xs font-semibold text-[#526056] hover:bg-[#F7F8F5] cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
