import { useEffect, useState } from 'react';
import { AuthPanel } from './AuthModal';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
  Minus,
  Plus,
  Search,
  Tag,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  checkActiveFarmTag,
  createOrder,
  createOrderWithWallet,
  linkOrderToChat,
} from '../lib/firestoreStore';
import {
  AFTER_22H_NOTICE,
  BEFORE_22H_NOTICE,
  buildFormattedOrderMessage,
  buildZaloHref,
  formatDateShort,
  formatVND,
  generateOrderCode,
  getAccountImage,
  getInclusiveEndDate,
  getPaymentMethodLabel,
  getServiceDurationDays,
  getServiceImage,
  getUpgradeFriendNotice,
  isAfter22hOrBefore7hVN,
  normalizeFarmTag,
  ORDER_WAITING_FRIEND_TEXT,
  parseVietnamDateInput,
  SHOP_CONTACT,
  toFarmTagKey,
} from '../lib/format';
import type {
  ActiveFarmTagRecord,
  CartItem,
  PaymentMethod,
  ShopSettings,
  SiteImageMap,
} from '../types/store';
import { SafeImage } from './SafeImage';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  shopSettings: ShopSettings;
  siteImages: SiteImageMap;
  walletBalance: number;
  walletDisplayName?: string;
  prefillFarmTag?: string;
  onClose: () => void;
  onUpdateQuantity: (id: string, nextQty: number) => void;
  onUpdateItemTag: (id: string, nextTag: string) => void;
  onRemoveItem: (id: string) => void;
  onClearCart: () => void;
  onAddAnotherTagPackage: () => void;
  onOpenWallet: () => void;
  onWalletBalanceUpdated: (nextBalance: number) => void;
  onOrderCreated: (orderCode: string) => void;
  onOpenLookup: (orderCode: string) => void;
  onOpenChatAfterOrder?: (orderCode: string, orderKind: 'kho_co_do' | 'kho_trong' | 'service') => void;
}

interface ReceiptState {
  orderCode: string;
  totalPrice: number;
  planScheduleText: string | null;
  planRenewalOf: string | null;
  paymentMethod: PaymentMethod;
  itemsSummary: string;
  farmTag: string;
  formattedMessage: string;
  friendNotice: string | null;
}

export function CartDrawer({
  open,
  items,
  shopSettings,
  siteImages,
  walletBalance,
  walletDisplayName,
  prefillFarmTag,
  onClose,
  onUpdateQuantity,
  onUpdateItemTag,
  onRemoveItem,
  onClearCart,
  onAddAnotherTagPackage,
  onOpenWallet,
  onWalletBalanceUpdated,
  onOrderCreated,
  onOpenLookup,
  onOpenChatAfterOrder,
}: CartDrawerProps) {
  const { user } = useAuth();

  const [step, setStep] = useState<'cart' | 'checkout' | 'receipt'>('cart');
  const [farmTag, setFarmTag] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'wallet' | 'contact'>('contact');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<ReceiptState | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [tagConflicts, setTagConflicts] = useState<Record<string, ActiveFarmTagRecord>>({});
  const [checkingTags, setCheckingTags] = useState(false);

  const resolvedCustomerName =
    walletDisplayName?.trim() ||
    user?.displayName?.trim() ||
    user?.email?.split('@')[0] ||
    'Khách hàng';

  useEffect(() => {
    if (prefillFarmTag && !farmTag) {
      setFarmTag(normalizeFarmTag(prefillFarmTag));
    }
  }, [prefillFarmTag, farmTag]);

  useEffect(() => {
    if (!open && step === 'receipt') {
      setStep('cart');
      setReceipt(null);
    }
  }, [open, step]);

  // Debounced auto-check of active #tags against Firestore activeFarmTags
  const candidateTagsKey = (() => {
    if (!open || step !== 'checkout') return '';
    const defaultTag = normalizeFarmTag(farmTag);
    const set = new Set<string>();
    for (const item of items) {
      const t = normalizeFarmTag(item.farmTag || '') || defaultTag;
      if (/^#[A-Z0-9]{5,15}$/.test(t)) set.add(toFarmTagKey(t));
    }
    if (set.size === 0 && /^#[A-Z0-9]{5,15}$/.test(defaultTag)) {
      set.add(toFarmTagKey(defaultTag));
    }
    return Array.from(set).sort().join(',');
  })();

  useEffect(() => {
    if (!candidateTagsKey) {
      setTagConflicts({});
      setCheckingTags(false);
      return;
    }
    let cancelled = false;
    setCheckingTags(true);
    const timer = window.setTimeout(() => {
      void (async () => {
        const keys = candidateTagsKey.split(',').filter(Boolean);
        const found: Record<string, ActiveFarmTagRecord> = {};
        for (const key of keys) {
          try {
            const rec = await checkActiveFarmTag(key);
            if (rec && rec.active) {
              found[key] = rec;
            }
          } catch {
            // Non-blocking check fallback
          }
        }
        if (!cancelled) {
          setTagConflicts(found);
          setCheckingTags(false);
        }
      })();
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [candidateTagsKey]);

  if (!open) return null;

  const hasBarnOrSilo = items.some(
    (i) =>
      i.kind === 'service' &&
      (i.serviceCategory === 'barn' ||
        i.serviceCategory === 'silo' ||
        i.serviceCategory === 'combo_kho')
  );
  const hasLand = items.some(
    (i) => i.kind === 'service' && i.serviceCategory === 'land'
  );
  const hasUpgradeOrLand = hasBarnOrSilo || hasLand;
  const isLateHours = isAfter22hOrBefore7hVN();
  const conflictList = Object.values(tagConflicts);

  const fullTotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const totalCount = items.reduce((sum, i) => sum + i.quantity, 0);

  const timedItems = items
    .map((item) => {
      if (item.kind !== 'service') return null;
      const days = item.durationDays ?? getServiceDurationDays(item.code, item.unitLabel);
      if (!days) return null;
      const start = parseVietnamDateInput(item.startDateIso);
      const totalDays = days * item.quantity;
      const end = getInclusiveEndDate(start, totalDays);
      return { item, totalDays, start, end };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const primaryPlan =
    timedItems.length > 0
      ? timedItems.reduce((best, cur) => (cur.totalDays > best.totalDays ? cur : best))
      : null;
  const planRenewalOf =
    timedItems.find((t) => t.item.renewalFromOrderCode)?.item.renewalFromOrderCode ?? null;

  const startDateText = primaryPlan ? formatDateShort(primaryPlan.start) : '';
  const endDateText = primaryPlan ? formatDateShort(primaryPlan.end) : '';
  const planScheduleText = primaryPlan
    ? `${startDateText} - ${endDateText} (${primaryPlan.totalDays} ngày)`
    : null;

  const zaloHref = buildZaloHref(shopSettings.zalo || SHOP_CONTACT.zalo);
  const facebookHref = SHOP_CONTACT.facebook;

  const handleCopy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(key);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      // Clipboard may be unavailable inside restricted iframes
    }
  };

  const resolveCombinedTags = (): { combined: string; invalidMsg: string | null } => {
    const defaultTag = normalizeFarmTag(farmTag);
    const uniqueTags: string[] = [];
    for (const item of items) {
      const itemTag = normalizeFarmTag(item.farmTag || '') || defaultTag;
      if (hasUpgradeOrLand && !/^#[A-Z0-9]{5,15}$/.test(itemTag)) {
        return {
          combined: '',
          invalidMsg:
            'Vui lòng nhập đúng mã #tag trang trại cho gói nâng kho / mở đất (ví dụ: #YUL86U0LJ).',
        };
      }
      if (itemTag && !uniqueTags.includes(itemTag)) {
        uniqueTags.push(itemTag);
      }
    }
    if (uniqueTags.length === 0 && defaultTag) {
      uniqueTags.push(defaultTag);
    }
    return { combined: uniqueTags.join(', ').slice(0, 120), invalidMsg: null };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!shopSettings.isOpen) {
      setFormError('Shop đang tạm nghỉ (OFF) — tạm ngừng đặt đơn mới. Bạn vẫn xem được các đơn đã mua.');
      return;
    }

    if (!user || !user.emailVerified) {
      setFormError('Vui lòng đăng nhập và xác minh email trước khi tạo mã đơn.');
      return;
    }

    const { combined: combinedTags, invalidMsg } = resolveCombinedTags();
    if (invalidMsg) {
      setFormError(invalidMsg);
      return;
    }

    if (hasUpgradeOrLand && combinedTags) {
      const tagParts = combinedTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const checkedConflicts: Record<string, ActiveFarmTagRecord> = {};
      for (const part of tagParts) {
        const key = toFarmTagKey(part);
        if (!key) continue;
        try {
          const rec = await checkActiveFarmTag(key);
          if (rec && rec.active) {
            checkedConflicts[key] = rec;
          }
        } catch {
          // ignore network hiccup on check
        }
      }
      if (Object.keys(checkedConflicts).length > 0) {
        setTagConflicts(checkedConflicts);
        const first = Object.values(checkedConflicts)[0];
        setFormError(
          `Mã ${first.farmTag || `#${first.tagKey}`} này hiện đang mua gói ${first.packageTitle}. Vui lòng chờ đến khi hết gói hoặc nhờ admin đổi gói (game chỉ cho mua 89 món/ngày).`
        );
        return;
      }
    }

    if (paymentMethod === 'wallet' && walletBalance < fullTotal) {
      setFormError(
        `Số dư ví chưa đủ (${formatVND(walletBalance)}). Bạn cần nạp thêm ${formatVND(
          fullTotal - walletBalance
        )} hoặc chọn Liên hệ Zalo / Facebook để mua.`
      );
      return;
    }

    const orderCode = generateOrderCode();
    const defaultTag = normalizeFarmTag(farmTag);
    const itemsSummary = items
      .map((i) => {
        const tag = normalizeFarmTag(i.farmTag || '') || defaultTag;
        const tagSuffix = tag && combinedTags.includes(',') ? ` [${tag}]` : '';
        return `${i.code} ${i.title}${tagSuffix} x${i.quantity}`;
      })
      .join(' | ')
      .slice(0, 600);

    const activeTagEntries = hasUpgradeOrLand
      ? items
          .map((i) => {
            const t = normalizeFarmTag(i.farmTag || '') || defaultTag;
            if (!/^#[A-Z0-9]{5,15}$/.test(t)) return null;
            const days = i.durationDays ?? getServiceDurationDays(i.code, i.unitLabel);
            const start = parseVietnamDateInput(i.startDateIso);
            const itemEnd = days ? formatDateShort(getInclusiveEndDate(start, days * i.quantity)) : endDateText;
            return {
              farmTag: t,
              packageTitle: `${i.title} x${i.quantity}`.slice(0, 120),
              endDateText: itemEnd,
            };
          })
          .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
      : [];

    const autoScheduleNote = primaryPlan
      ? `[Lịch: ${primaryPlan.totalDays} ngày | ${startDateText} → ${endDateText}${
          planRenewalOf ? ` | Gia hạn #${planRenewalOf}` : ''
        }] ${BEFORE_22H_NOTICE}`
      : BEFORE_22H_NOTICE;

    setSubmitting(true);
    try {
      const orderPayload = {
        orderCode,
        customerName: resolvedCustomerName,
        contactPhone: '',
        orderType: 'service' as const,
        farmTag: combinedTags,
        itemsSummary,
        itemCount: Math.min(50, Math.max(1, totalCount)),
        totalPrice: fullTotal,
        note: autoScheduleNote.slice(0, 400),
        startDateText,
        endDateText,
        totalDays: primaryPlan?.totalDays ?? 0,
        activeTagEntries,
      };

      if (paymentMethod === 'wallet') {
        const res = await createOrderWithWallet(orderPayload);
        onWalletBalanceUpdated(res.newBalance);
      } else {
        await createOrder({
          ...orderPayload,
          paymentMethod: 'contact',
        });
      }

      const friendNotice = getUpgradeFriendNotice({ hasBarnOrSilo, hasLand });
      const formattedMessage = buildFormattedOrderMessage({
        orderCode,
        orderLabel: 'ĐƠN NÂNG KHO - MỞ ĐẤT',
        customerName: resolvedCustomerName,
        contactPhone: '',
        itemsSummary,
        amountDueNow: fullTotal,
        fullTotal,
        hasDeposit: false,
        paymentMethodLabel: getPaymentMethodLabel(paymentMethod),
        farmTag: combinedTags || undefined,
        planScheduleText,
        friendNotice: `${ORDER_WAITING_FRIEND_TEXT}${friendNotice ? ` · ${friendNotice}` : ''}`,
      });

      try {
        await linkOrderToChat({
          orderCode,
          orderKind: 'service',
          itemsSummary,
          amountDueNow: fullTotal,
          fullTotal,
          hasDeposit: false,
          paymentMethodLabel: getPaymentMethodLabel(paymentMethod),
          customMessage: formattedMessage,
          previewText: `Đơn nâng kho/mở đất #${orderCode}${combinedTags ? ` · ${combinedTags}` : ''}`,
        });
      } catch {
        // Non-blocking
      }

      if (paymentMethod === 'contact') {
        try {
          await navigator.clipboard.writeText(formattedMessage);
        } catch {
          // Non-blocking
        }
      }

      setReceipt({
        orderCode,
        totalPrice: fullTotal,
        planScheduleText,
        planRenewalOf,
        paymentMethod,
        itemsSummary,
        farmTag: combinedTags,
        formattedMessage,
        friendNotice,
      });
      onClearCart();
      setStep('receipt');
      onOrderCreated(orderCode);
    } catch (err) {
      setFormError(
        err instanceof Error &&
          (err.message.includes('Số dư ví') || err.message.includes('kích hoạt ví'))
          ? err.message
          : 'Không thể gửi đơn lúc này. Bạn hãy thử đăng nhập lại hoặc kiểm tra kết nối mạng.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#18241C]/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Giỏ hàng Nâng kho - Mở đất"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white h-full border-l border-[#E2E6DF] flex flex-col"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E2E6DF] flex items-center justify-between gap-4">
          <h2 className="font-display text-lg font-bold text-[#18241C]">
            {step === 'cart'
              ? `Gói Nâng kho - Mở đất (${totalCount})`
              : step === 'checkout'
              ? 'Xác nhận mã đơn hàng'
              : 'Đã tạo mã đơn hàng'}
          </h2>
          <button
            type="button"
            aria-label="Đóng giỏ hàng"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#526056] hover:bg-[#EFF2EC] hover:text-[#18241C] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {step === 'receipt' && receipt ? (
            <div className="space-y-4">
              <div className="p-5 bg-[#E8F3EC] rounded-xl border border-[#1E6B43]/20 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#1E6B43]">Mã đơn hàng của bạn</p>
                  <button
                    type="button"
                    onClick={() => void handleCopy(receipt.orderCode, 'order-code')}
                    className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-[#1E6B43] border border-[#1E6B43]/20 cursor-pointer"
                  >
                    {copiedField === 'order-code' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Đã copy</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy mã</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="font-mono text-2xl font-black text-[#18241C] tracking-tight tabular-nums">
                  #{receipt.orderCode}
                </p>
                <div className="rounded-lg bg-white/80 border border-[#1E6B43]/15 px-3 py-2 text-xs font-bold text-[#145333]">
                  Tình trạng: {ORDER_WAITING_FRIEND_TEXT}
                </div>
                {receipt.friendNotice && (
                  <p className="text-xs text-[#145333] leading-relaxed">{receipt.friendNotice}</p>
                )}
              </div>

              <div className="rounded-xl border border-[#E2E6DF] bg-[#FAF7F2] p-4 space-y-2.5 text-xs">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[#526056] shrink-0">Gói mua</span>
                  <span className="text-right font-bold text-[#18241C]">{receipt.itemsSummary}</span>
                </div>
                {receipt.planScheduleText && (
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-[#526056] shrink-0 inline-flex items-center gap-1">
                      <CalendarDays className="w-3.5 h-3.5" />
                      Ngày bắt đầu - hết gói
                    </span>
                    <span className="text-right font-mono font-bold text-[#1E6B43]">
                      {receipt.planScheduleText}
                    </span>
                  </div>
                )}
                {receipt.farmTag && (
                  <div className="flex items-start justify-between gap-3">
                    <span className="text-[#526056] shrink-0 inline-flex items-center gap-1">
                      <Tag className="w-3.5 h-3.5" />
                      Tag trang trại
                    </span>
                    <span className="text-right font-mono font-bold text-[#18241C]">
                      {receipt.farmTag}
                    </span>
                  </div>
                )}
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[#526056] shrink-0">Thanh toán</span>
                  <span className="text-right font-semibold text-[#18241C]">
                    {getPaymentMethodLabel(receipt.paymentMethod)} ·{' '}
                    <span className="font-price font-bold text-[#C2410C]">
                      {formatVND(receipt.totalPrice)}
                    </span>
                  </span>
                </div>
                <p className="rounded-lg bg-[#FEF6E7] border border-[#F5D08A] px-3 py-2 text-[11px] font-bold text-[#7A4F01]">
                  {BEFORE_22H_NOTICE}.
                </p>
                {isLateHours && (
                  <p className="flex items-start gap-1.5 rounded-lg bg-rose-50 border border-rose-300 px-3 py-2 text-[11px] font-semibold text-rose-900">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                    <span>{AFTER_22H_NOTICE}</span>
                  </p>
                )}
              </div>

              {receipt.paymentMethod === 'wallet' ? (
                <div className="p-3.5 bg-[#E8F3EC]/70 border border-[#1E6B43]/20 rounded-xl text-xs text-[#18241C] leading-relaxed">
                  Đã trừ <span className="font-mono font-bold">{formatVND(receipt.totalPrice)}</span>{' '}
                  từ số dư ví tài khoản. Shop sẽ gửi kết bạn trong ngày để bạn qua mua vật liệu.
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-[#F7F8F5] border border-[#E2E6DF] space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-[#18241C]">Gửi mã đơn qua Zalo hoặc Facebook</p>
                    <button
                      type="button"
                      onClick={() => void handleCopy(receipt.formattedMessage, 'order-msg')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-[#E2E6DF] font-semibold text-[#18241C] hover:bg-[#EFF2EC] cursor-pointer"
                    >
                      {copiedField === 'order-msg' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#1E6B43]" />
                          <span>Đã copy</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy đơn</span>
                        </>
                      )}
                    </button>
                  </div>
                  <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-[#18241C] bg-white border border-[#E2E6DF] rounded-lg p-3 max-h-40 overflow-y-auto">
                    {receipt.formattedMessage}
                  </pre>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <a
                      href={zaloHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => void handleCopy(receipt.formattedMessage, 'zalo-msg')}
                      className="py-2.5 px-3 rounded-xl bg-[#0068FF] text-white font-bold inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>1. Zalo</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                    <a
                      href={facebookHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => void handleCopy(receipt.formattedMessage, 'fb-msg')}
                      className="py-2.5 px-3 rounded-xl bg-[#1877F2] text-white font-bold inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity"
                    >
                      <span>2. Facebook</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  </div>
                </div>
              )}

              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const code = receipt.orderCode;
                    onClose();
                    onOpenLookup(code);
                  }}
                  className="w-full py-2.5 text-sm font-bold text-[#1D4E89] bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl hover:bg-[#DBEAFE] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  <span>Tra cứu trạng thái đơn #{receipt.orderCode}</span>
                </button>
                {onOpenChatAfterOrder && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenChatAfterOrder(receipt.orderCode, 'service');
                    }}
                    className="w-full py-2.5 text-sm font-semibold text-white bg-[#1E6B43] rounded-xl hover:bg-[#175535] transition-colors cursor-pointer"
                  >
                    Nhắn trực tiếp admin trên web
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-2.5 text-sm font-semibold text-[#18241C] bg-[#EFF2EC] rounded-xl hover:bg-[#E2E6DF] transition-colors cursor-pointer"
                >
                  Tiếp tục xem cửa hàng
                </button>
              </div>
            </div>
          ) : step === 'cart' ? (
            items.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12">
                <p className="text-base font-semibold text-[#18241C] mb-1">Chưa có gói nào trong giỏ</p>
                <p className="text-sm text-[#526056] mb-6 max-w-xs">
                  Chọn gói Nâng kho Barn, Silo hoặc Mở rộng đất để tạo mã đơn hàng. Acc, Food và Coin
                  được mua trực tiếp qua Zalo / Facebook.
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-semibold text-[#1E6B43] bg-[#E8F3EC] rounded-lg hover:bg-[#d8ebdf] transition-colors cursor-pointer"
                >
                  Chọn gói Nâng kho - Mở đất
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <ul className="divide-y divide-[#EFF2EC]">
                  {items.map((item) => {
                    const imgSrc =
                      item.kind === 'account'
                        ? getAccountImage(item.imageKey ?? 'starter', item.imageUrl, siteImages)
                        : getServiceImage(item.serviceCategory ?? 'barn', siteImages);
                    const days =
                      item.kind === 'service'
                        ? item.durationDays ?? getServiceDurationDays(item.code, item.unitLabel)
                        : null;
                    const validStart = days ? parseVietnamDateInput(item.startDateIso) : null;
                    const end =
                      days && validStart ? getInclusiveEndDate(validStart, days * item.quantity) : null;
                    return (
                      <li key={item.id} className="py-4 space-y-2.5">
                        <div className="flex gap-3.5">
                          <div className="w-16 h-16 rounded-lg overflow-hidden border border-[#E2E6DF] shrink-0 flex items-center justify-center bg-gradient-to-b from-[#EDF3E8] to-[#F7F8F5] p-1.5">
                            <SafeImage
                              src={imgSrc}
                              alt={item.title}
                              className="w-full h-full object-contain"
                            />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-mono text-[11px] text-[#526056]">{item.code}</p>
                                <p className="text-sm font-semibold text-[#18241C] truncate">
                                  {item.title}
                                </p>
                                <p className="text-xs text-[#526056]">{item.unitLabel}</p>
                                {validStart && end && (
                                  <p className="text-[11px] font-mono text-[#1E6B43] mt-1">
                                    {item.renewalFromOrderCode
                                      ? `Gia hạn #${item.renewalFromOrderCode}: `
                                      : 'Lịch: '}
                                    {formatDateShort(validStart)} - {formatDateShort(end)}
                                  </p>
                                )}
                              </div>
                              <button
                                type="button"
                                aria-label={`Xoá ${item.title}`}
                                onClick={() => onRemoveItem(item.id)}
                                className="p-1 text-[#78857C] hover:text-[#B42318] transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="mt-2.5 flex items-center justify-between gap-2">
                              <div className="inline-flex items-center border border-[#E2E6DF] rounded-md bg-[#F7F8F5]">
                                <button
                                  type="button"
                                  aria-label="Giảm số lượng"
                                  onClick={() => onUpdateQuantity(item.id, item.quantity - 1)}
                                  className="w-7 h-7 flex items-center justify-center text-[#526056] hover:text-[#18241C] cursor-pointer"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="w-6 text-center font-mono text-xs font-semibold tabular-nums">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  aria-label="Tăng số lượng"
                                  onClick={() => onUpdateQuantity(item.id, item.quantity + 1)}
                                  className="w-7 h-7 flex items-center justify-center text-[#526056] hover:text-[#18241C] cursor-pointer"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                              <span className="font-price text-sm font-bold text-[#C2410C] tabular-nums">
                                {formatVND(item.price * item.quantity)}
                              </span>
                            </div>
                          </div>
                        </div>

                        {items.length > 1 && (
                          <div className="flex items-center gap-2 pl-[78px]">
                            <span className="text-[11px] font-semibold text-[#526056] shrink-0">
                              #Tag gói này:
                            </span>
                            <input
                              type="text"
                              maxLength={20}
                              value={item.farmTag ?? ''}
                              onChange={(e) => onUpdateItemTag(item.id, normalizeFarmTag(e.target.value))}
                              placeholder={farmTag || '#YUL86U0LJ'}
                              className="w-full px-2.5 py-1 font-mono text-xs bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                            />
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAddAnotherTagPackage();
                  }}
                  className="w-full py-2.5 px-3 rounded-xl border border-dashed border-[#1E6B43]/50 bg-[#E8F3EC]/50 text-xs font-bold text-[#1E6B43] hover:bg-[#E8F3EC] transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Mua thêm gói cho mã tag khác</span>
                </button>
              </div>
            )
          ) : (
            <form id="checkout-form" onSubmit={handleSubmit} className="space-y-4">
              {(!user || !user.emailVerified) && (
                <div className="p-4 bg-[#F7F8F5] border border-[#E2E6DF] rounded-xl">
                  <AuthPanel compact />
                </div>
              )}

              {user && (
                <div className="rounded-xl border border-[#E2E6DF] bg-[#F7F8F5] px-3.5 py-2.5 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#526056]">Tên hiển thị:</span>
                    <span className="font-semibold text-[#18241C] truncate max-w-[200px]">
                      {resolvedCustomerName}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#526056]">Gmail đặt đơn:</span>
                    <span className="font-medium text-[#18241C] truncate max-w-[200px]">
                      {user.email}
                    </span>
                  </div>
                </div>
              )}

              {/* Order Summary Card inside checkout */}
              <div className="rounded-xl border border-[#1E6B43]/20 bg-[#F4FBF6] p-3.5 space-y-2 text-xs">
                <p className="font-extrabold text-[#18241C]">Tóm tắt mã đơn sắp tạo</p>
                <div className="space-y-1 text-[#2E3A32]">
                  {items.map((item) => (
                    <div key={item.id} className="flex items-start justify-between gap-2">
                      <span className="font-semibold">
                        {item.title} x{item.quantity}
                        {item.farmTag ? (
                          <span className="ml-1 font-mono text-[#1E6B43]">({item.farmTag})</span>
                        ) : null}
                      </span>
                      <span className="font-price font-bold text-[#C2410C] shrink-0">
                        {formatVND(item.price * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>
                {planScheduleText && (
                  <p className="text-[11px] font-mono font-bold text-[#1E6B43] pt-1 border-t border-[#1E6B43]/15">
                    Lịch: {planScheduleText}
                  </p>
                )}
                <p className="text-[11px] font-bold text-[#7A4F01] bg-[#FEF6E7] border border-[#F5D08A] rounded-lg px-2.5 py-1.5">
                  {BEFORE_22H_NOTICE}.
                </p>
                {hasUpgradeOrLand && isLateHours && (
                  <p className="flex items-start gap-1.5 text-[11px] font-semibold text-rose-900 bg-rose-50 border border-rose-300 rounded-lg px-2.5 py-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                    <span>{AFTER_22H_NOTICE}</span>
                  </p>
                )}
              </div>

              {conflictList.length > 0 && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900 space-y-1.5">
                  <p className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                    Không thể mua thêm gói cho mã #tag đang chạy
                  </p>
                  {conflictList.map((rec) => (
                    <p key={rec.tagKey} className="leading-relaxed">
                      Mã <strong className="font-mono">{rec.farmTag || `#${rec.tagKey}`}</strong> này hiện đang mua gói{' '}
                      <strong>{rec.packageTitle}</strong>
                      {rec.endDateText ? ` (đến ${rec.endDateText})` : ''}. Vui lòng chờ đến khi hết
                      gói hoặc nhờ admin đổi gói (game chỉ cho mua 89 món/ngày).
                    </p>
                  ))}
                </div>
              )}
              {checkingTags && (
                <p className="text-[11px] text-[#526056]">Đang đối chiếu mã #tag trang trại...</p>
              )}

              <div className="space-y-2">
                <label className="block">
                  <span className="block text-xs font-semibold text-[#18241C] mb-1.5">
                    Tag trang trại * (ví dụ: #YUL86U0LJ)
                  </span>
                  <input
                    type="text"
                    required={hasUpgradeOrLand}
                    maxLength={20}
                    value={farmTag}
                    onChange={(e) => setFarmTag(normalizeFarmTag(e.target.value))}
                    placeholder="#YUL86U0LJ"
                    className="w-full px-3 py-2.5 font-mono text-sm bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                  />
                </label>

                {items.length > 1 && (
                  <div className="rounded-lg border border-[#E2E6DF] bg-[#FAF7F2] p-2.5 space-y-2">
                    <p className="text-[11px] font-semibold text-[#526056]">
                      Nếu mua cho nhiều acc khác nhau, nhập riêng #tag cho từng gói:
                    </p>
                    {items.map((item) => (
                      <div key={item.id} className="flex items-center gap-2 text-xs">
                        <span className="truncate flex-1 font-medium text-[#18241C]">
                          {item.code} ({item.quantity}×)
                        </span>
                        <input
                          type="text"
                          maxLength={20}
                          value={item.farmTag ?? ''}
                          onChange={(e) => onUpdateItemTag(item.id, normalizeFarmTag(e.target.value))}
                          placeholder={farmTag || '#YUL86U0LJ'}
                          className="w-32 px-2 py-1 font-mono text-xs bg-white border border-[#D8CFC0] rounded-md focus:outline-none focus:border-[#1E6B43]"
                        />
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAddAnotherTagPackage();
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#1E6B43] hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Mua thêm gói cho mã tag khác</span>
                </button>
              </div>

              <div>
                <span className="block text-xs font-semibold text-[#18241C] mb-2">
                  Phương thức thanh toán
                </span>
                <div className="space-y-2">
                  <label
                    className={`flex items-start gap-2.5 px-3.5 py-3 rounded-xl border text-sm transition-colors cursor-pointer ${
                      paymentMethod === 'wallet'
                        ? 'border-[#1E6B43] bg-[#E8F3EC]/65 text-[#18241C] font-semibold'
                        : 'border-[#E2E6DF] bg-white text-[#526056]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="wallet"
                      checked={paymentMethod === 'wallet'}
                      onChange={() => setPaymentMethod('wallet')}
                      className="accent-[#1E6B43] mt-0.5"
                    />
                    <div className="flex-1 min-w-0">
                      <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm">
                        <Wallet className="w-4 h-4 text-[#1E6B43]" />
                        <span>Trừ số dư ví tài khoản ({formatVND(walletBalance)})</span>
                      </span>
                      {paymentMethod === 'wallet' && (
                        <div className="mt-1.5 text-[11px] font-medium">
                          {walletBalance >= fullTotal ? (
                            <span className="text-[#145333]">
                              Đủ số dư! Còn lại sau đơn:{' '}
                              <strong className="font-mono">{formatVND(walletBalance - fullTotal)}</strong>
                            </span>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2 text-[#B42318]">
                              <span>
                                Thiếu{' '}
                                <strong className="font-mono">
                                  {formatVND(fullTotal - walletBalance)}
                                </strong>
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  onClose();
                                  onOpenWallet();
                                }}
                                className="font-bold text-[#1E6B43] underline cursor-pointer"
                              >
                                Nạp thêm ví
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </label>

                  <label
                    className={`flex items-start gap-2.5 px-3.5 py-3 rounded-xl border text-sm transition-colors cursor-pointer ${
                      paymentMethod === 'contact'
                        ? 'border-[#0068FF] bg-[#EFF6FF] text-[#18241C] font-semibold'
                        : 'border-[#E2E6DF] bg-white text-[#526056]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="contact"
                      checked={paymentMethod === 'contact'}
                      onChange={() => setPaymentMethod('contact')}
                      className="accent-[#0068FF] mt-0.5"
                    />
                    <div className="flex-1 min-w-0">
                      <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm">
                        <MessageCircle className="w-4 h-4 text-[#0068FF]" />
                        <span>Liên hệ Zalo / Facebook để mua</span>
                      </span>
                      <p className="text-[11px] font-normal text-[#526056] mt-0.5">
                        Hệ thống tạo mã đơn hàng và mở lựa chọn Zalo / Facebook để bạn gửi shop.
                      </p>
                    </div>
                  </label>
                </div>
              </div>

              {formError && (
                <p className="text-xs font-medium text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3 py-2">
                  {formError}
                </p>
              )}
            </form>
          )}
        </div>

        {/* Footer */}
        {step !== 'receipt' && items.length > 0 && (
          <div className="px-6 py-4 border-t border-[#E2E6DF] bg-[#F7F8F5] space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#526056]">Tổng cộng</span>
              <span className="font-price text-xl font-extrabold text-[#C2410C] tabular-nums">
                {formatVND(fullTotal)}
              </span>
            </div>

            {!shopSettings.isOpen && (
              <p className="text-xs font-semibold text-[#991B1B] bg-[#FEF2F2] border border-[#FCA5A5] rounded-lg px-3 py-2 text-center">
                Shop đang tạm nghỉ (OFF) — tạm ngừng mua hàng và nạp tiền mới.
              </p>
            )}

            {step === 'cart' ? (
              <button
                type="button"
                disabled={!shopSettings.isOpen}
                onClick={() => setStep('checkout')}
                className="w-full py-3 text-sm font-semibold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                {shopSettings.isOpen ? 'Tiến hành tạo mã đơn' : 'Shop đang tạm nghỉ (OFF)'}
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStep('cart')}
                  className="px-4 py-3 text-sm font-semibold text-[#526056] bg-white border border-[#E2E6DF] rounded-lg hover:text-[#18241C] transition-colors cursor-pointer"
                >
                  Quay lại
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={!shopSettings.isOpen || submitting || conflictList.length > 0 || checkingTags}
                  className="flex-1 py-3 text-sm font-semibold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {!shopSettings.isOpen
                    ? 'Shop đang tạm nghỉ (OFF)'
                    : submitting
                    ? 'Đang tạo mã đơn...'
                    : conflictList.length > 0
                    ? 'Mã #tag đang mua gói khác'
                    : 'Xác nhận tạo mã đơn'}
                </button>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
