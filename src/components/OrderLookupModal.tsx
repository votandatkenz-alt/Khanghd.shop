import React, { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  ExternalLink,
  Image as ImageIcon,
  MessageCircle,
  PackageCheck,
  Search,
  Tag,
  UserCheck,
  X,
} from 'lucide-react';
import {
  buildZaloHref,
  formatVND,
  getFriendRequestStatusText,
  getOrderStatusLabel,
  getPackageScheduleNotices,
  getPaymentMethodLabel,
  getServiceListingStatusText,
  isAfter22hOrBefore7hVN,
  isOrderExpiringSoon,
  isUpgradeOrderPaymentConfirmed,
  parseDateShort,
  getVietnamToday,
  SHOP_CONTACT,
  type OrderScheduleInfo,
} from '../lib/format';
import {
  lookupOrderByCodeOrFarmTag,
  reportFriendRequestMissing,
  reportItemMissing,
} from '../lib/firestoreStore';
import type { OrderLookupRecord, ShopSettings } from '../types/store';
import { SafeImage } from './SafeImage';

interface OrderLookupModalProps {
  open: boolean;
  initialCode?: string;
  user: User | null;
  customerUserId?: string | null;
  settings: ShopSettings;
  onClose: () => void;
  onRequireSignIn?: () => void;
  onGoRenew?: () => void;
}

function buildLookupSchedule(record: OrderLookupRecord): OrderScheduleInfo | null {
  if (!record.startDateText || !record.endDateText || record.totalDays <= 0) return null;
  const startDate = parseDateShort(record.startDateText);
  const endDate = parseDateShort(record.endDateText);
  if (!startDate || !endDate) return null;
  const today = getVietnamToday();
  const msPerDay = 86_400_000;
  const diffToEnd = Math.round((endDate.getTime() - today.getTime()) / msPerDay);
  const isExpired = diffToEnd < 0;
  const isLastDay = diffToEnd === 0;
  const daysSinceExpired = isExpired ? Math.abs(diffToEnd) : 0;
  const remainingDays = isExpired ? 0 : diffToEnd + 1;
  const spanDays = Math.max(1, Math.round((endDate.getTime() - startDate.getTime()) / msPerDay) + 1);
  const elapsedDays = Math.max(
    0,
    Math.min(spanDays, Math.round((today.getTime() - startDate.getTime()) / msPerDay) + 1)
  );
  return {
    totalDays: record.totalDays,
    startDate,
    endDate,
    remainingDays,
    daysSinceExpired,
    isLastDay,
    elapsedPercent: Math.round((elapsedDays / spanDays) * 100),
    isExpired,
    renewalOf: null,
    serviceCodes: [],
  };
}

export const OrderLookupModal: React.FC<OrderLookupModalProps> = ({
  open,
  initialCode = '',
  user,
  customerUserId = null,
  settings,
  onClose,
  onRequireSignIn,
  onGoRenew,
}) => {
  const [codeInput, setCodeInput] = useState(initialCode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<OrderLookupRecord | null>(null);
  const [reporting, setReporting] = useState(false);
  const [reportingItem, setReportingItem] = useState(false);
  const [reportFeedback, setReportFeedback] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);

  const runSearch = async (raw: string) => {
    const cleaned = raw.trim().toUpperCase().replace(/^#+/, '').replace(/[^A-Z0-9-]/g, '');
    if (cleaned.length < 4) {
      setError('Vui lòng nhập mã #tag trang trại (ví dụ: #YUL86U0LJ) hoặc mã đơn hàng hợp lệ.');
      setResult(null);
      return;
    }
    setLoading(true);
    setError(null);
    setReportFeedback(null);
    try {
      const found = await lookupOrderByCodeOrFarmTag(raw);
      if (!found) {
        setResult(null);
        setError(`Không tìm thấy đơn hàng với mã #tag / mã đơn "${raw.trim().toUpperCase()}". Vui lòng kiểm tra lại.`);
      } else {
        setResult(found);
      }
    } catch {
      setResult(null);
      setError('Không thể tra cứu lúc này. Vui lòng thử lại sau ít phút.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const trimmed = initialCode.trim();
    if (trimmed) {
      setCodeInput(trimmed);
      void runSearch(trimmed);
    } else {
      setError(null);
      setReportFeedback(null);
    }
  }, [open, initialCode]);

  if (!open) return null;

  const schedule = result ? buildLookupSchedule(result) : null;
  const expiringSoon = isOrderExpiringSoon(schedule);
  const isOwner = Boolean(
    result &&
      ((user && user.uid === result.userId) || (customerUserId && customerUserId === result.userId))
  );
  const isLateHours = isAfter22hOrBefore7hVN();
  const zaloHref = buildZaloHref(settings.zalo || SHOP_CONTACT.zalo);

  const handleReportMissing = async () => {
    if (!result) return;
    if (!user) {
      setReportFeedback('Vui lòng đăng nhập bằng email đã đặt đơn để gửi báo lỗi trực tiếp, hoặc nhắn Zalo bên dưới.');
      if (onRequireSignIn) onRequireSignIn();
      return;
    }
    if (!isOwner) {
      setReportFeedback('Bạn cần đăng nhập đúng tài khoản đã đặt đơn này để gửi báo lỗi trên hệ thống, hoặc liên hệ Zalo shop ngay.');
      return;
    }
    setReporting(true);
    setReportFeedback(null);
    try {
      await reportFriendRequestMissing({
        orderCode: result.orderCode,
        note: 'Chưa thấy gửi kết bạn',
      });
      setResult({
        ...result,
        friendMissingReported: true,
        friendMissingNote: 'Chưa thấy gửi kết bạn',
      });
      setReportFeedback('Đã gửi báo lỗi cho shop! Quản trị viên sẽ kiểm tra và gửi lại kết bạn sớm nhất.');
    } catch {
      setReportFeedback('Gửi báo lỗi chưa thành công. Bạn hãy nhắn Zalo để shop hỗ trợ ngay nhé.');
    } finally {
      setReporting(false);
    }
  };

  const handleReportMissingItem = async () => {
    if (!result) return;
    if (!user) {
      setReportFeedback('Vui lòng đăng nhập bằng email đã đặt đơn để gửi báo lỗi trực tiếp, hoặc nhắn Zalo bên dưới.');
      if (onRequireSignIn) onRequireSignIn();
      return;
    }
    if (!isOwner) {
      setReportFeedback('Bạn cần đăng nhập đúng tài khoản đã đặt đơn này để gửi báo lỗi trên hệ thống, hoặc liên hệ Zalo shop ngay.');
      return;
    }
    setReportingItem(true);
    setReportFeedback(null);
    try {
      await reportItemMissing({
        orderCode: result.orderCode,
        note: 'Chưa thấy treo đồ',
      });
      setResult({
        ...result,
        itemMissingReported: true,
        itemMissingNote: 'Chưa thấy treo đồ',
      });
      setReportFeedback('Đã gửi báo lỗi chưa thấy treo đồ! Quản trị viên sẽ kiểm tra và treo lại ngay.');
    } catch {
      setReportFeedback('Gửi báo lỗi chưa thành công. Bạn hãy nhắn Zalo để shop hỗ trợ ngay nhé.');
    } finally {
      setReportingItem(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-lookup-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[#E6DFD2] bg-[#FAF7F2] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E6DFD2] bg-gradient-to-r from-[#1D4E89] via-[#2563EB] to-[#2E6B3E] px-5 py-4 text-white">
          <div>
            <p className="text-[11px] font-semibold tracking-wider text-amber-200 uppercase">
              Kiểm tra đơn Nâng kho · Mở đất
            </p>
            <h3 id="order-lookup-title" className="mt-0.5 text-lg font-extrabold">
              Tra cứu trạng thái đơn hàng
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
            aria-label="Đóng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runSearch(codeInput);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#6B746C]" />
              <input
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                placeholder="Nhập mã #tag trang trại (VD: #YUL86U0LJ) hoặc mã đơn"
                className="w-full rounded-xl border border-[#D8CFC0] bg-white py-2.5 pr-3 pl-10 font-mono text-sm font-bold text-[#1F2420] placeholder:font-sans placeholder:font-normal placeholder:text-[#8E958E] focus:border-[#2E6B3E] focus:outline-none focus:ring-2 focus:ring-[#2E6B3E]/15"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="shrink-0 rounded-xl bg-[#2E6B3E] px-5 py-2.5 text-sm font-extrabold text-white transition hover:bg-[#245632] disabled:opacity-60"
            >
              {loading ? 'Đang tìm...' : 'Tra cứu'}
            </button>
          </form>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {result && (() => {
            const isEmptyBarnLookup = Boolean(
              result.isEmptyBarnOrder ||
                result.itemsSummary?.startsWith('[ORDER ACC KHO TRỐNG]')
            );
            const isUpgradeLookup =
              !isEmptyBarnLookup &&
              (result.totalDays > 0 ||
                Boolean(result.startDateText) ||
                Boolean(result.farmTag) ||
                Boolean(result.listingPhotoUrl));
            return (
            <div className="space-y-3.5 rounded-2xl border border-[#E6DFD2] bg-white p-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEAE0] pb-3">
                <div>
                  <span className="text-[11px] font-semibold text-[#6B746C]">Mã đơn hàng</span>
                  <p className="font-mono text-lg font-black text-[#1F2420]">#{result.orderCode}</p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-extrabold ${
                    result.status === 'completed'
                      ? 'bg-emerald-100 text-emerald-800'
                      : result.status === 'cancelled'
                      ? 'bg-red-100 text-red-700'
                      : isUpgradeLookup && result.friendRequestSent
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {isEmptyBarnLookup
                    ? result.status === 'cancelled'
                      ? 'Đã hủy'
                      : result.status === 'completed' || result.emptyBarnStage === 'delivered'
                      ? 'Đã giao acc'
                      : result.emptyBarnStage === 'account_ready'
                      ? 'Đã có acc'
                      : 'Đang chờ có acc'
                    : isUpgradeLookup &&
                      result.friendRequestSent &&
                      result.status !== 'completed' &&
                      result.status !== 'cancelled'
                    ? getFriendRequestStatusText(result)
                    : getOrderStatusLabel(result.status)}
                </span>
              </div>

              {/* Expiring soon alert (<= 2 days) */}
              {expiringSoon && schedule && (
                <div className="flex flex-col gap-2 rounded-xl border border-orange-300 bg-gradient-to-r from-orange-50 to-amber-50 p-3 text-orange-900 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
                    <div className="text-xs">
                      <p className="font-extrabold">
                        {schedule.isLastDay
                          ? 'Gói sắp hết hạn hôm nay!'
                          : `Sắp hết gói — còn ${schedule.remainingDays} ngày`}
                      </p>
                      <p className="text-orange-800">
                        Hết gói vào ngày <strong>{result.endDateText}</strong>. Vui lòng gia hạn
                        sớm để không bị gián đoạn.
                      </p>
                    </div>
                  </div>
                  {onGoRenew && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onGoRenew();
                      }}
                      className="shrink-0 rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-extrabold text-white transition hover:bg-orange-700"
                    >
                      Gia hạn ngay
                    </button>
                  )}
                </div>
              )}

              {/* Dedicated Empty Barn Deposit Order Tracking View */}
              {isEmptyBarnLookup && (
                <div className="space-y-3 rounded-xl border-2 border-[#F59E0B]/45 bg-[#FFFDF8] p-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-extrabold text-[#92400E] uppercase">
                      Order Acc Kho Trống
                    </span>
                    <span className="font-bold text-[#92400E]">
                      {result.status === 'cancelled'
                        ? 'Đã hủy'
                        : result.status === 'completed' || result.emptyBarnStage === 'delivered'
                        ? 'Đã giao acc'
                        : result.emptyBarnStage === 'account_ready'
                        ? 'Đã có acc — liên hệ Zalo/FB nhận acc'
                        : 'Đang chờ có acc (2–3 ngày)'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#FEF9EC] border border-[#F5D08A] p-2.5">
                    <div>
                      <p className="text-[#7A4F01]">Đã cọc</p>
                      <p className="font-price font-extrabold text-[#1E6B43]">
                        {formatVND(result.depositAmount ?? result.totalPrice)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#7A4F01]">Còn lại khi nhận</p>
                      <p className="font-price font-extrabold text-[#C2410C]">
                        {formatVND(result.remainingAmount ?? 0)}
                      </p>
                    </div>
                  </div>
                  {result.status !== 'cancelled' && (
                    result.status === 'completed' || result.emptyBarnStage === 'delivered' ? (
                      <p className="rounded-lg bg-emerald-50 border border-emerald-300 px-3 py-2 font-bold text-emerald-900">
                        Đã giao acc thành công!
                      </p>
                    ) : result.emptyBarnStage === 'account_ready' ? (
                      <div className="space-y-1.5 rounded-lg bg-emerald-50 border border-emerald-400 px-3 py-2.5 text-emerald-950">
                        <p className="font-extrabold">
                          Đã có acc — liên hệ Zalo / Facebook nhận acc!
                        </p>
                        <p className="font-semibold text-amber-900">
                          Lưu ý: Chuẩn bị sẵn Gmail để liên kết acc.
                        </p>
                      </div>
                    ) : (
                      <p className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 font-medium text-amber-950 leading-relaxed">
                        Đã nhận đơn order acc kho trống. Thời gian có acc dự kiến 2–3 ngày hoặc sớm hơn. Vui lòng kiểm tra trạng thái đơn hàng để nhận acc.
                      </p>
                    )
                  )}
                </div>
              )}

              {/* Visual Timeline (Upgrade / Land orders only) */}
              {isUpgradeLookup && result.status !== 'cancelled' && (
                <div className="grid grid-cols-1 gap-2 rounded-xl bg-[#FAF7F2] p-3 sm:grid-cols-3">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <div className="text-xs">
                      <p className="font-bold text-[#1F2420]">Đã tiếp nhận đơn</p>
                      <p className="text-[11px] text-[#6B746C]">Đã ghi nhận mã đơn</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    {result.friendRequestSent ? (
                      <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                    ) : (
                      <Clock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    )}
                    <div className="text-xs">
                      <p className="font-bold text-[#1F2420]">
                        {result.friendRequestSent
                          ? getFriendRequestStatusText({
                              status: 'processing',
                              friendRequestSent: true,
                              friendRequestLevel: result.friendRequestLevel,
                            })
                          : 'Chờ gửi kết bạn'}
                      </p>
                      <p className="text-[11px] text-[#6B746C]">
                        {result.friendRequestSent
                          ? 'Vui lòng chấp nhận kết bạn & qua mua'
                          : 'Shop gửi kết bạn trong ngày'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <PackageCheck
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        result.status === 'completed' ? 'text-emerald-600' : 'text-[#A0A7A1]'
                      }`}
                    />
                    <div className="text-xs">
                      <p
                        className={`font-bold ${
                          result.status === 'completed' ? 'text-[#1F2420]' : 'text-[#7A827B]'
                        }`}
                      >
                        Hoàn thành
                      </p>
                      <p className="text-[11px] text-[#6B746C]">
                        {result.status === 'completed' ? 'Đã hoàn tất gói' : 'Đang thực hiện'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Payment confirmation gate for contact / VietQR upgrade orders */}
              {isUpgradeLookup && result.status !== 'cancelled' && !isUpgradeOrderPaymentConfirmed(result) && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-950">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <p>Chờ admin xác nhận đã thanh toán</p>
                    <p className="mt-0.5 text-[11px] font-medium text-amber-800">
                      Đơn sẽ được kích hoạt ngay sau khi quản trị viên xác nhận đã nhận thanh toán.
                    </p>
                  </div>
                </div>
              )}

              {/* New friend request notification shown ONLY when admin updates an existing level */}
              {isUpgradeLookup &&
                result.status !== 'cancelled' &&
                result.status !== 'completed' &&
                isUpgradeOrderPaymentConfirmed(result) &&
                result.friendRequestUpdated && (
                <div className="flex items-start gap-2 rounded-xl border border-blue-300 bg-blue-100/80 px-3.5 py-2.5 text-xs font-bold text-blue-950">
                  <UserCheck className="mt-0.5 h-4 w-4 shrink-0 text-blue-700" />
                  <span>
                    Shop gửi kết bạn mới
                    {result.friendRequestLevel ? ` (Level ${result.friendRequestLevel})` : ''}!
                    Bạn hãy chấp nhận lời mời mới trong game nhé.
                  </span>
                </div>
              )}

              {/* Highlighted Status Banner (Upgrade / Land orders only) */}
              {isUpgradeLookup && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold ${
                    result.status === 'cancelled'
                      ? 'border-red-200 bg-red-50 text-red-700'
                      : result.status === 'completed'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : !isUpgradeOrderPaymentConfirmed(result)
                      ? 'border-amber-300 bg-amber-50 text-amber-900'
                      : result.friendRequestSent
                      ? 'border-blue-200 bg-blue-50 text-blue-900'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                >
                  Tình trạng hiện tại:{' '}
                  {result.status !== 'cancelled' && !isUpgradeOrderPaymentConfirmed(result)
                    ? 'Chờ admin xác nhận đã thanh toán'
                    : getFriendRequestStatusText(result)}
                </div>
              )}

              {/* Order Details */}
              <div className="space-y-2 text-xs text-[#38403A]">
                <div className="flex items-start justify-between gap-3">
                  <span className="shrink-0 text-[#6B746C]">Gói mua</span>
                  <span className="text-right font-bold text-[#1F2420]">{result.itemsSummary}</span>
                </div>
                {result.farmTag && (
                  <div className="flex items-start justify-between gap-3">
                    <span className="inline-flex shrink-0 items-center gap-1 text-[#6B746C]">
                      <Tag className="h-3.5 w-3.5" />
                      Tag trang trại
                    </span>
                    <span className="text-right font-mono font-extrabold text-[#2E6B3E]">
                      {result.farmTag}
                    </span>
                  </div>
                )}
                {result.startDateText && result.endDateText && (
                  <div className="flex items-start justify-between gap-3">
                    <span className="inline-flex shrink-0 items-center gap-1 text-[#6B746C]">
                      <CalendarDays className="h-3.5 w-3.5" />
                      Lịch gói
                    </span>
                    <span className="text-right font-bold text-[#1F2420]">
                      {result.startDateText} → {result.endDateText} ({result.totalDays} ngày)
                    </span>
                  </div>
                )}
                <div className="flex items-start justify-between gap-3">
                  <span className="shrink-0 text-[#6B746C]">Thanh toán</span>
                  <span className="text-right font-semibold text-[#1F2420]">
                    {getPaymentMethodLabel(result.paymentMethod)} ·{' '}
                    <span className="font-price font-extrabold text-[#C2410C]">
                      {formatVND(result.totalPrice)}
                    </span>
                  </span>
                </div>
              </div>

              {/* Listing account photo & daily listing status (Upgrade/Land only) */}
              {isUpgradeLookup &&
                result.status !== 'cancelled' && (
                  <div
                    className={`rounded-xl border p-3 text-xs space-y-2 ${
                      result.itemsListed
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-[#E6DFD2] bg-[#FAF7F2] text-[#576058]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <PackageCheck className="h-4 w-4 shrink-0" />
                        <span>{getServiceListingStatusText(result)}</span>
                      </span>
                      {result.listingPhotoUrl && (
                        <button
                          type="button"
                          onClick={() => setLightboxPhoto(result.listingPhotoUrl || null)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2E6B3E] hover:underline cursor-pointer"
                        >
                          <ImageIcon className="h-3.5 w-3.5" />
                          Phóng to ảnh
                        </button>
                      )}
                    </div>
                    {result.listingPhotoUrl && (
                      <div className="space-y-1">
                        <p className="text-[11px] font-medium opacity-85">
                          Ảnh acc treo đồ của đơn #{result.orderCode}:
                        </p>
                        <button
                          type="button"
                          onClick={() => setLightboxPhoto(result.listingPhotoUrl || null)}
                          className="block w-full overflow-hidden rounded-lg border border-[#E6DFD2] bg-white cursor-pointer"
                        >
                          <SafeImage
                            src={result.listingPhotoUrl}
                            alt={`Ảnh acc treo đồ đơn #${result.orderCode}`}
                            fallbackLabel="Ảnh acc treo đồ"
                            className="h-48 w-full object-cover"
                          />
                        </button>
                      </div>
                    )}
                  </div>
                )}

              {isUpgradeLookup && (() => {
                const notices = getPackageScheduleNotices(schedule?.totalDays ?? result.totalDays);
                return (
                  <>
                    <p className="rounded-lg bg-[#F5F1EA] px-3 py-2 text-[11px] font-semibold text-[#6B4A16]">
                      {notices.primary}
                    </p>
                    {isLateHours &&
                      notices.late &&
                      result.status !== 'cancelled' &&
                      result.status !== 'completed' && (
                        <p className="flex items-start gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-900">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                          <span>{notices.late}</span>
                        </p>
                      )}
                  </>
                );
              })()}

              {/* Support actions: Upgrade/Land gets report buttons + Zalo; Account orders get Zalo only */}
              {result.status !== 'cancelled' && result.status !== 'completed' && (
                <div className="space-y-2 border-t border-[#EFEAE0] pt-3">
                  {isUpgradeLookup && (
                    <>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {result.friendMissingReported ? (
                          <div className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
                            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                            <span>Đã báo: Chưa thấy gửi kết bạn</span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={handleReportMissing}
                            disabled={reporting}
                            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-60 cursor-pointer"
                          >
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            {reporting ? 'Đang gửi...' : 'Chưa thấy gửi kết bạn'}
                          </button>
                        )}

                        {result.itemMissingReported ? (
                          <div className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">
                            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                            <span>Đã báo: Chưa thấy treo đồ</span>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={handleReportMissingItem}
                            disabled={reportingItem}
                            className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2.5 text-xs font-semibold text-orange-800 transition hover:bg-orange-100 disabled:opacity-60 cursor-pointer"
                          >
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            {reportingItem ? 'Đang gửi...' : 'Chưa thấy treo đồ'}
                          </button>
                        )}
                      </div>

                      {reportFeedback && (
                        <p className="text-center text-[11px] font-semibold text-[#2E6B3E]">
                          {reportFeedback}
                        </p>
                      )}
                    </>
                  )}

                  <a
                    href={zaloHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0068FF] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#0057D6]"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    Nhắn Zalo shop hỗ trợ nhanh
                    <ExternalLink className="h-3 w-3 opacity-80" />
                  </a>
                </div>
              )}
            </div>
            );
          })()}

          {!result && !error && !loading && (
            <div className="rounded-xl border border-dashed border-[#D8CFC0] bg-white/70 px-4 py-6 text-center text-xs text-[#6B746C]">
              Nhập mã <strong className="font-mono text-[#1F2420]">#tag trang trại</strong> (ví dụ <strong className="font-mono text-[#1F2420]">#YUL86U0LJ</strong>) hoặc mã đơn hàng
              để xem ngay tình trạng gửi kết bạn, lịch gói và báo lỗi nếu chưa nhận được lời mời kết bạn.
            </div>
          )}
        </div>
      </div>

      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div className="relative max-w-2xl w-full" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setLightboxPhoto(null)}
              className="absolute -top-10 right-0 rounded-lg bg-white/15 p-1.5 text-white hover:bg-white/25 cursor-pointer"
              aria-label="Đóng ảnh"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={lightboxPhoto}
              alt="Ảnh acc treo đồ phóng to"
              className="max-h-[80vh] w-full rounded-xl object-contain bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
};
