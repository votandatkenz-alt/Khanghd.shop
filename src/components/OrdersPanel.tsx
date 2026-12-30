import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Image as ImageIcon,
  LogOut,
  PackageCheck,
  RefreshCw,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { AuthPanel } from './AuthModal';
import {
  cancelMyOrder,
  fetchMyOrders,
  lookupOrderByCodeOrFarmTag,
  reportFriendRequestMissing,
  reportItemMissing,
} from '../lib/firestoreStore';
import {
  fetchSupabaseCustomerOrders,
  updateSupabaseOrder,
} from '../lib/supabaseClient';
import {
  extractOrderSchedule,
  formatDateShort,
  formatTimestamp,
  formatVND,
  getEmptyBarnStageLabel,
  getFriendRequestStatusText,
  getOrderStatusLabel,
  getPackageScheduleNotices,
  getPaymentMethodLabel,
  getServiceListingStatusText,
  isAfter22hOrBefore7hVN,
  isOrderExpiringSoon,
  isUpgradeOrderPaymentConfirmed,
  SHOP_CONTACT,
} from '../lib/format';
import type { OrderLookupRecord, OrderRecord } from '../types/store';
import { SafeImage } from './SafeImage';

interface OrdersPanelProps {
  open: boolean;
  initialTab?: 'all' | 'renewals';
  onClose: () => void;
  onOpenAdmin?: () => void;
  onRenewOrder?: (order: OrderRecord) => void;
  onOpenLookup?: (orderCode: string) => void;
}

export function OrdersPanel({
  open,
  initialTab = 'all',
  onClose,
  onOpenAdmin,
  onRenewOrder,
  onOpenLookup,
}: OrdersPanelProps) {
  const { user, customerUser, customerToken, authReady, isAdmin, logout } = useAuth();
  const activeSignedIn = Boolean((isAdmin && user) || (customerUser && customerToken));
  const activeEmail = isAdmin ? user?.email : customerUser?.email;
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [activeTab, setActiveTab] = useState<'all' | 'renewals'>(initialTab);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportingItemId, setReportingItemId] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<string | null>(null);
  const [tagQuery, setTagQuery] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<OrderLookupRecord | null>(null);
  const isLateHours = isAfter22hOrBefore7hVN();

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  const loadOrders = useCallback(async () => {
    if (customerUser && customerToken) {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchSupabaseCustomerOrders(customerToken);
        setOrders(data);
      } catch {
        setError('Không thể tải danh sách đơn hàng từ Supabase. Bạn hãy thử làm mới.');
      } finally {
        setLoading(false);
      }
      return;
    }
    if (!user || !isAdmin) return;
    setLoading(true);
    setError(null);
    try {
      const data = await fetchMyOrders(user.uid);
      setOrders(data);
    } catch {
      setError('Không thể tải danh sách đơn hàng. Bạn hãy thử làm mới.');
    } finally {
      setLoading(false);
    }
  }, [user, customerUser, customerToken, isAdmin]);

  useEffect(() => {
    if (open && authReady && activeSignedIn) {
      void loadOrders();
    } else if (!activeSignedIn) {
      setOrders([]);
    }
  }, [open, authReady, activeSignedIn, loadOrders]);

  const renewalOrders = useMemo(
    () =>
      orders.filter((order) => {
        if (order.status === 'cancelled') return false;
        return extractOrderSchedule(order) !== null;
      }),
    [orders]
  );

  const normalizedQuery = tagQuery
    .trim()
    .toUpperCase()
    .replace(/^#+/, '')
    .replace(/[^A-Z0-9-]/g, '');

  const handleTagLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    setLookupResult(null);
    if (normalizedQuery.length < 4) {
      setLookupError('Vui lòng nhập mã #tag trang trại hoặc mã đơn (tối thiểu 4 ký tự).');
      return;
    }
    setLookupLoading(true);
    try {
      const found = await lookupOrderByCodeOrFarmTag(normalizedQuery);
      if (!found) {
        setLookupError(`Không tìm thấy đơn hàng công khai cho mã #${normalizedQuery}.`);
      } else {
        setLookupResult(found);
      }
    } catch {
      setLookupError('Không thể tra cứu lúc này. Vui lòng thử lại.');
    } finally {
      setLookupLoading(false);
    }
  };

  if (!open) return null;

  const baseOrders = activeTab === 'renewals' ? renewalOrders : orders;
  const visibleOrders = normalizedQuery
    ? baseOrders.filter((o) => {
        const cleanOrderCode = (o.orderCode || '').toUpperCase().replace(/[^A-Z0-9-]/g, '');
        const cleanTag = (o.farmTag || '').toUpperCase().replace(/[^A-Z0-9-]/g, '');
        return cleanOrderCode.includes(normalizedQuery) || cleanTag.includes(normalizedQuery);
      })
    : baseOrders;

  const handleCancel = async (order: OrderRecord) => {
    setCancellingId(order.id);
    try {
      if (customerToken) {
        const res = await updateSupabaseOrder(customerToken, {
          orderCode: order.orderCode,
          status: 'cancelled',
        });
        if (res.error) throw new Error(res.error);
      } else {
        await cancelMyOrder(order.id, order.orderCode, order.farmTag);
      }
      setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, status: 'cancelled' } : o)));
    } catch {
      setError('Không thể huỷ đơn lúc này.');
    } finally {
      setCancellingId(null);
    }
  };

  const handleReportMissingFriend = async (order: OrderRecord) => {
    setReportingId(order.id);
    setError(null);
    try {
      if (customerToken) {
        const res = await updateSupabaseOrder(customerToken, {
          orderCode: order.orderCode,
          friendMissingReported: true,
          friendMissingNote: 'Chưa thấy gửi kết bạn',
        });
        if (res.error) throw new Error(res.error);
      } else {
        await reportFriendRequestMissing({
          orderCode: order.orderCode,
          orderId: order.id,
          note: 'Chưa thấy gửi kết bạn',
        });
      }
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                friendMissingReported: true,
                friendMissingNote: 'Chưa thấy gửi kết bạn',
              }
            : o
        )
      );
    } catch {
      setError('Không thể gửi báo lỗi lúc này.');
    } finally {
      setReportingId(null);
    }
  };

  const handleReportMissingItem = async (order: OrderRecord) => {
    setReportingItemId(order.id);
    setError(null);
    try {
      if (customerToken) {
        const res = await updateSupabaseOrder(customerToken, {
          orderCode: order.orderCode,
          itemMissingReported: true,
          itemMissingNote: 'Chưa thấy treo đồ',
        });
        if (res.error) throw new Error(res.error);
      } else {
        await reportItemMissing({
          orderCode: order.orderCode,
          orderId: order.id,
          note: 'Chưa thấy treo đồ',
        });
      }
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                itemMissingReported: true,
                itemMissingNote: 'Chưa thấy treo đồ',
              }
            : o
        )
      );
    } catch {
      setError('Không thể gửi báo lỗi chưa thấy treo đồ lúc này.');
    } finally {
      setReportingItemId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#18241C]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Đơn hàng của tôi"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white rounded-2xl border border-[#E2E6DF] max-h-[85vh] flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[#E2E6DF] flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#18241C]">
              Đơn hàng &amp; Gia hạn gói
            </h2>
            {activeSignedIn && <p className="text-xs text-[#526056]">{activeEmail}</p>}
          </div>
          <div className="flex items-center gap-2">
            {isAdmin && onOpenAdmin && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenAdmin();
                }}
                className="px-3 py-1.5 text-xs font-semibold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] cursor-pointer whitespace-nowrap"
              >
                Quản trị
              </button>
            )}
            {activeSignedIn && (
              <>
                <button
                  type="button"
                  onClick={() => void loadOrders()}
                  className="p-2 text-[#526056] hover:bg-[#EFF2EC] hover:text-[#18241C] rounded-lg cursor-pointer"
                  aria-label="Làm mới đơn hàng"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#526056] border border-[#E2E6DF] rounded-lg hover:text-[#18241C] cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Đăng xuất</span>
                </button>
              </>
            )}
            <button
              type="button"
              aria-label="Đóng"
              onClick={onClose}
              className="p-1.5 text-[#526056] hover:bg-[#EFF2EC] rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {activeSignedIn && (
          <div className="px-6 py-2.5 border-b border-[#E2E6DF] bg-[#F7F8F5] flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                activeTab === 'all'
                  ? 'bg-white text-[#18241C] border border-[#E2E6DF]'
                  : 'text-[#526056] hover:text-[#18241C]'
              }`}
            >
              Tất cả đơn ({orders.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('renewals')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                activeTab === 'renewals'
                  ? 'bg-white text-[#1E6B43] border border-[#1E6B43]/30'
                  : 'text-[#526056] hover:text-[#18241C]'
              }`}
            >
              <CalendarClock className="w-3.5 h-3.5" />
              <span>Lịch &amp; Gia hạn ({renewalOrders.length})</span>
            </button>
          </div>
        )}

        {/* Integrated #tag farm tag lookup bar */}
        <div className="px-6 py-3 border-b border-[#E2E6DF] bg-[#F4FBF6]">
          <form onSubmit={(e) => void handleTagLookup(e)} className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[#1E6B43] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                maxLength={28}
                value={tagQuery}
                onChange={(e) => {
                  setTagQuery(e.target.value);
                  if (!e.target.value.trim()) {
                    setLookupResult(null);
                    setLookupError(null);
                  }
                }}
                placeholder="Tra cứu đơn bằng mã #tag trang trại (ví dụ: #YUL86U0LJ)"
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-[#CDE0D3] text-xs sm:text-sm font-mono focus:outline-none focus:border-[#1E6B43]"
              />
            </div>
            <button
              type="submit"
              disabled={lookupLoading}
              className="px-4 py-2 rounded-xl bg-[#1E6B43] hover:bg-[#175535] text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {lookupLoading ? 'Đang tìm...' : 'Tra cứu #tag'}
            </button>
          </form>

          {lookupError && (
            <p className="mt-2 text-xs font-semibold text-[#B42318]">{lookupError}</p>
          )}

          {lookupResult && (
            <div className="mt-2.5 rounded-xl bg-white border border-[#1E6B43]/30 p-3 text-xs space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono font-bold text-[#18241C]">
                  #{lookupResult.orderCode}
                  {lookupResult.farmTag ? ` · ${lookupResult.farmTag}` : ''}
                </span>
                <span className="rounded-full bg-[#E8F3EC] px-2.5 py-0.5 text-[11px] font-bold text-[#145333]">
                  {getOrderStatusLabel(lookupResult.status)}
                </span>
              </div>
              <p className="text-[#18241C] font-medium leading-snug">{lookupResult.itemsSummary}</p>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#526056]">
                <span>
                  {lookupResult.startDateText && lookupResult.endDateText
                    ? `Lịch: ${lookupResult.startDateText} → ${lookupResult.endDateText}`
                    : getPaymentMethodLabel(lookupResult.paymentMethod)}
                </span>
                <div className="flex items-center gap-2">
                  <span className="font-price font-bold text-[#C2410C]">
                    {formatVND(lookupResult.totalPrice)}
                  </span>
                  {onOpenLookup && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenLookup(lookupResult.orderCode);
                      }}
                      className="text-[#1D4E89] font-bold hover:underline cursor-pointer"
                    >
                      Xem chi tiết
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {!activeSignedIn ? (
            <div className="py-4">
              <AuthPanel compact />
            </div>
          ) : loading ? (
            <div className="space-y-4">
              {[1, 2].map((i) => (
                <div key={i} className="h-28 bg-[#EFF2EC] rounded-xl animate-pulse" />
              ))}
            </div>
          ) : error ? (
            <div className="text-center py-8 text-sm text-[#B42318]">{error}</div>
          ) : visibleOrders.length === 0 ? (
            <div className="text-center py-10">
              <p className="text-base font-semibold text-[#18241C] mb-1">
                {activeTab === 'renewals'
                  ? 'Chưa có gói nâng kho / mở đất theo ngày'
                  : 'Chưa có đơn hàng nào'}
              </p>
              <p className="text-sm text-[#526056]">
                {activeTab === 'renewals'
                  ? 'Khi bạn đặt gói Barn, Silo hoặc Land 15/30 ngày, lịch sử dụng và nút gia hạn sẽ hiển thị tại đây.'
                  : 'Khi bạn đặt mua acc hoặc gói nâng kho, trạng thái đơn sẽ hiển thị tại đây.'}
              </p>
            </div>
          ) : (
            <ul className="space-y-4">
              {visibleOrders.map((order) => {
                const schedule =
                  order.status !== 'cancelled' ? extractOrderSchedule(order) : null;
                const expiringSoon = isOrderExpiringSoon(schedule);
                const statusColor = schedule?.isExpired
                  ? 'text-[#B42318]'
                  : expiringSoon
                  ? 'text-orange-700'
                  : 'text-[#1E6B43]';
                const barColor = schedule?.isExpired
                  ? 'bg-[#B42318]'
                  : expiringSoon
                  ? 'bg-orange-500'
                  : 'bg-[#1E6B43]';
                const isEmptyBarn = Boolean(
                  order.isEmptyBarnOrder ||
                    order.itemsSummary.startsWith('[ORDER ACC KHO TRỐNG]')
                );
                const isUpgradeOrder =
                  !isEmptyBarn && (order.orderType === 'service' || order.orderType === 'mixed');
                const awaitingPaymentConfirm =
                  isUpgradeOrder &&
                  order.status !== 'cancelled' &&
                  !isUpgradeOrderPaymentConfirmed(order);
                const friendStatusText = getFriendRequestStatusText(order);

                if (isEmptyBarn) {
                  const stage = order.status === 'completed' ? 'delivered' : order.emptyBarnStage ?? 'ordered';
                  const zaloLink = `https://zalo.me/${SHOP_CONTACT.zalo.replace(/\D/g, '')}`;
                  return (
                    <li
                      key={order.id}
                      className="border-2 border-[#F59E0B]/40 rounded-xl p-5 bg-[#FFFDF8]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#7A4F01]">
                          <span className="rounded bg-[#FEF3C7] px-2 py-0.5 text-[10px] font-extrabold text-[#92400E] uppercase">
                            Order Kho Trống
                          </span>
                          <span className="font-mono font-semibold text-[#18241C]">#{order.orderCode}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatTimestamp(order.createdAt)}</span>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            order.status === 'completed' || stage === 'delivered'
                              ? 'bg-emerald-100 text-emerald-800'
                              : stage === 'account_ready'
                              ? 'bg-amber-200 text-amber-950'
                              : order.status === 'cancelled'
                              ? 'bg-gray-100 text-gray-600'
                              : 'bg-blue-100 text-blue-900'
                          }`}
                        >
                          {getEmptyBarnStageLabel(stage, order.status)}
                        </span>
                      </div>

                      <p className="text-sm font-bold text-[#18241C] mb-2 leading-relaxed">
                        {order.itemsSummary}
                      </p>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 rounded-xl bg-[#FEF9EC] border border-[#F5D08A] p-3 text-xs mb-3">
                        <div>
                          <p className="text-[#7A4F01]">Đã cọc</p>
                          <p className="font-price font-extrabold text-[#1E6B43]">
                            {formatVND(order.depositAmount ?? order.totalPrice)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#7A4F01]">Còn lại khi nhận acc</p>
                          <p className="font-price font-extrabold text-[#C2410C]">
                            {formatVND(order.remainingAmount ?? 0)}
                          </p>
                        </div>
                        {(order.zaloPhone || order.contactPhone) && (
                          <div className="col-span-2 sm:col-span-1">
                            <p className="text-[#7A4F01]">SĐT Zalo</p>
                            <p className="font-mono font-bold text-[#18241C]">
                              {order.zaloPhone || order.contactPhone}
                            </p>
                          </div>
                        )}
                      </div>

                      {order.status !== 'cancelled' && (
                        <>
                          {stage === 'account_ready' ? (
                            <div className="mb-3 rounded-xl border-2 border-emerald-400 bg-emerald-50 p-3.5 text-xs space-y-2">
                              <p className="font-extrabold text-emerald-950 text-sm">
                                Đã có acc — liên hệ Zalo / Facebook nhận acc!
                              </p>
                              <p className="font-semibold text-amber-900 bg-amber-100/80 border border-amber-200 rounded-lg px-2.5 py-1.5">
                                Lưu ý: Chuẩn bị sẵn Gmail để liên kết acc.
                              </p>
                              <div className="flex flex-wrap gap-2 pt-0.5">
                                <a
                                  href={zaloLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-3 py-1.5 rounded-lg bg-[#0068FF] text-white font-bold hover:opacity-90"
                                >
                                  Nhắn Zalo nhận acc
                                </a>
                                <a
                                  href={SHOP_CONTACT.facebook}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-3 py-1.5 rounded-lg bg-[#1877F2] text-white font-bold hover:opacity-90"
                                >
                                  Nhắn Facebook
                                </a>
                              </div>
                            </div>
                          ) : stage === 'delivered' ? (
                            <div className="mb-3 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-900">
                              Đã giao acc thành công. Cảm ơn bạn đã ủng hộ shop!
                            </div>
                          ) : (
                            <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-950 space-y-1">
                              <p className="font-bold">
                                Đã nhận đơn order acc kho trống. Thời gian có acc dự kiến 2–3 ngày hoặc sớm hơn.
                              </p>
                              <p>
                                Vui lòng kiểm tra trạng thái đơn hàng để nhận acc. Khi có acc, shop sẽ thông báo tại đây và liên hệ qua Zalo của bạn.
                              </p>
                            </div>
                          )}
                        </>
                      )}

                      {order.adminNote && (
                        <p className="text-xs text-[#1E6B43] bg-[#E8F3EC] rounded-lg px-3 py-2 mb-3">
                          Phản hồi từ shop: {order.adminNote}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#F5D08A]/70">
                        <span className="text-[11px] font-semibold text-rose-700">
                          Đã cọc không hoàn tiền
                        </span>
                        {onOpenLookup && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenLookup(order.orderCode);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#1D4E89] bg-[#EFF6FF] border border-[#BFDBFE] rounded-lg hover:bg-[#DBEAFE] transition-colors cursor-pointer"
                          >
                            <Search className="w-3.5 h-3.5" />
                            <span>Tra cứu</span>
                          </button>
                        )}
                      </div>
                    </li>
                  );
                }

                return (
                  <li key={order.id} className="border border-[#E2E6DF] rounded-xl p-5 bg-[#F7F8F5]/50">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2 text-xs text-[#526056]">
                        <span className="font-mono font-semibold text-[#18241C]">#{order.orderCode}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatTimestamp(order.createdAt)}</span>
                      </div>
                      <span
                        className={`text-xs font-semibold ${
                          order.status === 'completed'
                            ? 'text-[#1E6B43]'
                            : order.status === 'processing'
                            ? 'text-[#9A660C]'
                            : order.status === 'cancelled'
                            ? 'text-[#6A756D]'
                            : 'text-[#18241C]'
                        }`}
                      >
                        {getOrderStatusLabel(order.status)}
                      </span>
                    </div>

                    <p className="text-sm font-medium text-[#18241C] mb-2 leading-relaxed">
                      {order.itemsSummary}
                    </p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#526056] mb-3">
                      <span>{getPaymentMethodLabel(order.paymentMethod)}</span>
                      {order.farmTag && (
                        <span className="font-mono font-semibold text-[#18241C]">
                          Tag: {order.farmTag}
                        </span>
                      )}
                      {(order.zaloPhone || order.contactPhone) && (
                        <span>Zalo: {order.zaloPhone || order.contactPhone}</span>
                      )}
                    </div>

                    {schedule && (
                      <div className="mb-3 p-3.5 bg-white border border-[#E2E6DF] rounded-xl space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-[#18241C] inline-flex items-center gap-1.5">
                            <CalendarClock className="w-3.5 h-3.5 text-[#1E6B43]" />
                            <span>
                              Lịch gói {schedule.totalDays} ngày
                              {schedule.renewalOf ? ` (Gia hạn #${schedule.renewalOf})` : ''}
                            </span>
                          </span>
                          <span className={`font-semibold ${statusColor}`}>
                            {schedule.isExpired
                              ? `Đã hết hạn ${schedule.daysSinceExpired} ngày trước`
                              : schedule.isLastDay
                              ? 'Hết hạn hôm nay (ngày cuối)'
                              : `Còn ${schedule.remainingDays} ngày`}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-3 text-xs">
                          <div>
                            <p className="text-[#526056]">Ngày đặt / bắt đầu</p>
                            <p className="font-mono font-semibold text-[#18241C] tabular-nums">
                              {formatDateShort(schedule.startDate)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-[#526056]">Ngày hết hạn</p>
                            <p className="font-mono font-semibold text-[#18241C] tabular-nums">
                              {formatDateShort(schedule.endDate)}
                            </p>
                          </div>
                        </div>

                        <div className="h-1.5 w-full bg-[#EFF2EC] rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${barColor}`}
                            style={{ width: `${Math.min(100, Math.max(4, schedule.elapsedPercent))}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {expiringSoon && schedule && (
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-orange-300 bg-orange-50 px-3.5 py-2.5 text-xs text-orange-900">
                        <span className="inline-flex items-center gap-1.5 font-bold">
                          <AlertTriangle className="h-4 w-4 shrink-0 text-orange-600" />
                          {schedule.isLastDay
                            ? 'Gói sắp hết hạn hôm nay! Hãy gia hạn để không gián đoạn.'
                            : `Sắp hết gói (còn ${schedule.remainingDays} ngày) — gia hạn sớm ngay nhé!`}
                        </span>
                        {onRenewOrder && (
                          <button
                            type="button"
                            onClick={() => onRenewOrder(order)}
                            className="rounded-lg bg-orange-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-orange-700 cursor-pointer"
                          >
                            Gia hạn ngay
                          </button>
                        )}
                      </div>
                    )}

                    {awaitingPaymentConfirm && (
                      <div className="mb-3 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-950 flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <p>Chờ admin xác nhận đã thanh toán</p>
                          <p className="text-[11px] font-medium text-amber-800 mt-0.5">
                            Đơn Nâng kho - Mở đất chỉ chính thức kích hoạt sau khi admin xác nhận thanh toán.
                          </p>
                        </div>
                      </div>
                    )}

                    {isUpgradeOrder &&
                      order.status !== 'cancelled' &&
                      order.status !== 'completed' &&
                      !awaitingPaymentConfirm && (
                      <div className="mb-3 space-y-2.5">
                        {order.friendRequestUpdated && (
                          <div className="rounded-xl border border-blue-300 bg-blue-100/80 px-3 py-2 text-xs font-bold text-blue-950 flex items-start gap-2">
                            <UserCheck className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
                            <span>
                              Shop gửi kết bạn mới
                              {order.friendRequestLevel
                                ? ` (Level ${order.friendRequestLevel})`
                                : ''}
                              ! Bạn hãy vào game chấp nhận kết bạn mới để qua mua nhé.
                            </span>
                          </div>
                        )}
                        <div
                          className={`text-xs rounded-lg px-3 py-2 leading-relaxed border flex items-start gap-2 ${
                            order.friendRequestSent
                              ? 'bg-blue-50 border-blue-200 text-blue-900'
                              : 'bg-amber-50 border-amber-200 text-amber-900'
                          }`}
                        >
                          <UserCheck className="w-4 h-4 shrink-0 mt-0.5" />
                          <div className="flex-1 min-w-0">
                            <span className="font-bold">{friendStatusText}</span>
                            {order.friendRequestSent && (
                              <p className="text-[11px] mt-0.5 opacity-90">
                                Bạn hãy chấp nhận kết bạn và qua mua vật liệu nhé.
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Daily listing status & fixed acc photo (Upgrade/Land only) */}
                        {(order.orderType === 'service' || order.orderType === 'mixed') && (
                          <div
                            className={`rounded-xl border p-3 text-xs space-y-2 ${
                              order.itemsListed
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                                : 'border-[#E2E6DF] bg-white text-[#526056]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 font-semibold">
                                <PackageCheck className="w-4 h-4 shrink-0" />
                                <span>{getServiceListingStatusText(order)}</span>
                              </span>
                              {order.listingPhotoUrl && (
                                <button
                                  type="button"
                                  onClick={() => setLightboxPhoto(order.listingPhotoUrl || null)}
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1E6B43] hover:underline cursor-pointer"
                                >
                                  <ImageIcon className="w-3.5 h-3.5" />
                                  Phóng to ảnh
                                </button>
                              )}
                            </div>
                            {order.listingPhotoUrl && (
                              <div className="space-y-1">
                                <p className="text-[11px] font-medium opacity-85">
                                  Ảnh acc treo đồ của đơn #{order.orderCode}:
                                </p>
                                <button
                                  type="button"
                                  onClick={() => setLightboxPhoto(order.listingPhotoUrl || null)}
                                  className="block w-full overflow-hidden rounded-lg border border-[#E2E6DF] bg-[#F7F8F5] cursor-pointer"
                                >
                                  <SafeImage
                                    src={order.listingPhotoUrl}
                                    alt={`Ảnh acc treo đồ đơn #${order.orderCode}`}
                                    fallbackLabel="Ảnh acc treo đồ"
                                    className="h-44 w-full object-cover"
                                  />
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        {(() => {
                          const notices = getPackageScheduleNotices(schedule?.totalDays);
                          return (
                            <>
                              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-900">
                                {notices.primary}
                              </p>
                              {isLateHours && notices.late && (
                                <div className="flex items-start gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-[11px] font-semibold text-rose-900">
                                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                                  <span>{notices.late}</span>
                                </div>
                              )}
                            </>
                          );
                        })()}

                        {/* Two error report buttons */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {order.friendMissingReported ? (
                            <p className="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 inline-flex items-center gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              Đã báo: Chưa thấy gửi kết bạn
                            </p>
                          ) : (
                            <button
                              type="button"
                              disabled={reportingId === order.id}
                              onClick={() => void handleReportMissingFriend(order)}
                              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer disabled:opacity-60"
                            >
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {reportingId === order.id
                                  ? 'Đang gửi...'
                                  : 'Chưa thấy gửi kết bạn'}
                              </span>
                            </button>
                          )}

                          {order.itemMissingReported ? (
                            <p className="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 inline-flex items-center gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              Đã báo: Chưa thấy treo đồ
                            </p>
                          ) : (
                            <button
                              type="button"
                              disabled={reportingItemId === order.id}
                              onClick={() => void handleReportMissingItem(order)}
                              className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-orange-800 bg-orange-50 border border-orange-200 rounded-lg hover:bg-orange-100 cursor-pointer disabled:opacity-60"
                            >
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {reportingItemId === order.id
                                  ? 'Đang gửi...'
                                  : 'Chưa thấy treo đồ'}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    {order.adminNote && (
                      <p className="text-xs text-[#1E6B43] bg-[#E8F3EC] rounded-lg px-3 py-2 mb-3">
                        Phản hồi từ shop: {order.adminNote}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#E2E6DF]">
                      <span className="font-price text-base font-extrabold text-[#C2410C] tabular-nums">
                        {formatVND(order.totalPrice)}
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        {onOpenLookup && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenLookup(order.orderCode);
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#1D4E89] bg-[#EFF6FF] border border-[#BFDBFE] rounded-lg hover:bg-[#DBEAFE] transition-colors cursor-pointer"
                          >
                            <Search className="w-3.5 h-3.5" />
                            <span>Tra cứu</span>
                          </button>
                        )}
                        {schedule && onRenewOrder && (
                          <button
                            type="button"
                            onClick={() => onRenewOrder(order)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] transition-colors cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Gia hạn</span>
                          </button>
                        )}
                        {order.status === 'pending' && (
                          <button
                            type="button"
                            disabled={cancellingId === order.id}
                            onClick={() => void handleCancel(order)}
                            className="px-3 py-1.5 text-xs font-semibold text-[#B42318] border border-[#FECDCA] bg-white rounded-lg hover:bg-[#FEF3F2] transition-colors cursor-pointer"
                          >
                            {cancellingId === order.id ? 'Đang huỷ...' : 'Huỷ đơn'}
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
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
}
