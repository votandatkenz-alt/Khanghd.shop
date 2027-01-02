import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  Check,
  Copy,
  ExternalLink,
  Lock,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  checkActiveFarmTag,
  createOrder,
  lookupOrderByCodeOrFarmTag,
} from '../lib/supabaseStore';
import { createSupabaseOrder } from '../lib/supabaseClient';
import {
  buildZaloHref,
  formatDateShort,
  formatVND,
  generateOrderCode,
  getAccountImage,
  getInclusiveEndDate,
  getPackageScheduleNotices,
  getServiceDurationDays,
  getServiceImage,
  getShortUpgradeProductName,
  isAfter22hOrBefore7hVN,
  isValidFarmTag,
  normalizeFarmTag,
  parseVietnamDateInput,
  SHOP_CONTACT,
  toFarmTagKey,
} from '../lib/format';
import type {
  ActiveFarmTagRecord,
  CartItem,
  ShopSettings,
  SiteImageMap,
} from '../types/store';
import { SafeImage } from './SafeImage';

interface CartDrawerProps {
  open: boolean;
  items: CartItem[];
  shopSettings: ShopSettings;
  siteImages: SiteImageMap;
  prefillFarmTag?: string;
  onClose: () => void;
  onUpdateQuantity: (id: string, nextQty: number) => void;
  onUpdateItemTag: (id: string, nextTag: string) => void;
  onRemoveItem: (id: string) => void;
  onClearCart: () => void;
  onAddAnotherTagPackage: () => void;
  onOrderCreated: (orderCode: string) => void;
  onOpenLookup: (orderCode: string) => void;
}

interface HandoffState {
  orderCode: string | null;
  savedOnWeb: boolean;
  totalPrice: number;
  planScheduleText: string | null;
  farmTag: string;
  zaloPhone: string;
  summaryMessage: string;
}

function buildCartSummaryMessage(params: {
  orderCode: string | null;
  items: CartItem[];
  totalPrice: number;
  customerName?: string;
  farmTag?: string;
  zaloPhone?: string;
  planScheduleText?: string | null;
  note?: string;
  defaultTag?: string;
}): string {
  const titlePart = params.orderCode
    ? `Đơn #${params.orderCode}`
    : 'Đơn Khang Hayday';
  const lines: string[] = [titlePart];

  if (params.farmTag) lines.push(`Tag: ${params.farmTag}`);
  if (params.zaloPhone) lines.push(`Zalo: ${params.zaloPhone}`);

  for (const item of params.items) {
    const itemTag = normalizeFarmTag(item.farmTag || '') || params.defaultTag || '';
    const tagPart =
      item.kind === 'service' && itemTag && params.farmTag?.includes(',')
        ? ` (${itemTag})`
        : '';
    const shortTitle =
      item.kind === 'service'
        ? getShortUpgradeProductName(item.code, item.title)
        : item.title;
    const qtyPart = item.kind === 'service' && item.quantity > 1 ? ` x${item.quantity}` : '';
    lines.push(`• ${item.code} ${shortTitle}${tagPart}${qtyPart} - ${formatVND(item.price * item.quantity)}`);
  }

  if (params.planScheduleText) lines.push(`Lịch: ${params.planScheduleText}`);
  lines.push(`Tổng: ${formatVND(params.totalPrice)}`);
  if (params.note?.trim()) lines.push(`Ghi chú: ${params.note.trim()}`);
  lines.push('Nhờ shop xác nhận giúp nhé!');
  return lines.join('\n');
}

export function CartDrawer({
  open,
  items,
  shopSettings,
  siteImages,
  prefillFarmTag,
  onClose,
  onUpdateQuantity,
  onUpdateItemTag: _onUpdateItemTag,
  onRemoveItem,
  onClearCart,
  onAddAnotherTagPackage: _onAddAnotherTagPackage,
  onOrderCreated,
  onOpenLookup,
}: CartDrawerProps) {
  const { customerUser, customerToken, isAdmin } = useAuth();

  const [step, setStep] = useState<'cart' | 'checkout' | 'handoff'>('cart');
  const [farmTag, setFarmTag] = useState('');
  const [zaloPhone, setZaloPhone] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [handoff, setHandoff] = useState<HandoffState | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [tagConflicts, setTagConflicts] = useState<Record<string, ActiveFarmTagRecord>>({});
  const [checkingTags, setCheckingTags] = useState(false);

  const resolvedCustomerName =
    customerUser?.displayName?.trim() ||
    customerUser?.email?.split('@')[0] ||
    '';

  useEffect(() => {
    if (prefillFarmTag && !farmTag) {
      setFarmTag(normalizeFarmTag(prefillFarmTag));
    }
  }, [prefillFarmTag, farmTag]);

  useEffect(() => {
    if (!open && step === 'handoff') {
      setStep('cart');
      setHandoff(null);
    }
  }, [open, step]);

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
  const upgradeItemsCount = items.filter(
    (i) =>
      i.kind === 'service' &&
      (i.serviceCategory === 'barn' ||
        i.serviceCategory === 'silo' ||
        i.serviceCategory === 'combo_kho' ||
        i.serviceCategory === 'land')
  ).length;
  const isLateHours = isAfter22hOrBefore7hVN();
  const conflictList = Object.values(tagConflicts);

  // Debounced auto-check of active #tags against Supabase active_farm_tags
  const candidateTagsKey = (() => {
    if (!open || step !== 'checkout' || !hasUpgradeOrLand) return '';
    const trimmed = farmTag.trim().toUpperCase();
    if (!isValidFarmTag(trimmed)) return '';
    return toFarmTagKey(trimmed);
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
    const rawTrimmed = farmTag.trim().toUpperCase();
    if (!hasUpgradeOrLand) {
      return { combined: rawTrimmed ? normalizeFarmTag(rawTrimmed) : '', invalidMsg: null };
    }
    if (!rawTrimmed.startsWith('#')) {
      return {
        combined: '',
        invalidMsg: 'Mã #tag trang trại phải bắt đầu bằng dấu # (ví dụ: #YUL86U0LJ).',
      };
    }
    if (!isValidFarmTag(rawTrimmed)) {
      return {
        combined: '',
        invalidMsg:
          'Mã #tag trang trại phải gồm đúng 7–10 ký tự (bắt đầu bằng # và chỉ chứa chữ/số, ví dụ: #YUL86U0LJ).',
      };
    }
    return { combined: rawTrimmed, invalidMsg: null };
  };

  const handleProceedToZalo = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!shopSettings.isOpen) {
      setFormError('Shop đang tạm nghỉ (OFF) — tạm ngừng nhận đơn mới.');
      return;
    }

    if (upgradeItemsCount > 1) {
      setFormError(
        'Mỗi đơn chỉ được chọn 1 gói Barn, Silo hoặc Land vì game giới hạn lượt mua 89 món/ngày. Vui lòng quay lại giỏ hàng để xoá bớt.'
      );
      return;
    }

    const { combined: combinedTags, invalidMsg } = resolveCombinedTags();
    if (invalidMsg) {
      setFormError(invalidMsg);
      return;
    }

    const cleanZaloPhone = zaloPhone.trim().replace(/\s+/g, '');
    if (hasUpgradeOrLand && !/^[0-9+]{8,15}$/.test(cleanZaloPhone)) {
      setFormError(
        'Vui lòng nhập số điện thoại Zalo đang dùng hợp lệ (8–15 chữ số) để shop liên hệ.'
      );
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
          // non-blocking
        }
      }
      if (Object.keys(checkedConflicts).length > 0) {
        setTagConflicts(checkedConflicts);
        const first = Object.values(checkedConflicts)[0];
        setFormError(
          `Mã ${first.farmTag || `#${first.tagKey}`} này hiện đang mua gói ${first.packageTitle}. Vui lòng chờ đến khi hết gói hoặc nhắn shop đổi gói (game chỉ cho mua 89 món/ngày).`
        );
        return;
      }
    }

    setSubmitting(true);
    let savedOrderCode: string | null = null;
    let savedOnWeb = false;

    const firstRawTag = combinedTags.split(',')[0]?.trim() || '';
    const cleanedTagCode = firstRawTag
      .toUpperCase()
      .replace(/^#+/, '')
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 18);

    // Create web order & order code ONLY for Upgrade / Land packages (Nâng Kho - Mở Đất)
    // All other items (accounts, food, materials, coin) are only summarized for Zalo/FB.
    if (hasUpgradeOrLand && customerUser) {
      let candidateCode = generateOrderCode();
      if (cleanedTagCode.length >= 4) {
        try {
          const existingLookup = await lookupOrderByCodeOrFarmTag(cleanedTagCode);
          if (!existingLookup) {
            candidateCode = cleanedTagCode;
          } else {
            const suffix = String(Math.floor(10 + Math.random() * 89));
            candidateCode = `${cleanedTagCode}-${suffix}`.slice(0, 24);
          }
        } catch {
          candidateCode = cleanedTagCode;
        }
      }

      const defaultTag = normalizeFarmTag(farmTag);
      const hasAccounts = items.some((i) => i.kind === 'account');
      const hasServices = items.some((i) => i.kind === 'service');
      const orderType =
        hasAccounts && hasServices ? 'mixed' : hasAccounts ? 'account' : 'service';

      const itemsSummary = items
        .map((i) => {
          const tag = normalizeFarmTag(i.farmTag || '') || defaultTag;
          const tagSuffix =
            i.kind === 'service' && tag && combinedTags.includes(',') ? ` [${tag}]` : '';
          if (i.kind === 'service') {
            const shortName = getShortUpgradeProductName(i.code, i.title);
            const days = i.durationDays ?? getServiceDurationDays(i.code, i.unitLabel);
            const durationText = days ? `${days} ngày` : i.unitLabel;
            return `${i.code} ${shortName} · ${durationText}${tagSuffix} x${i.quantity}`;
          }
          return `${i.code} ${i.title} x${i.quantity}`;
        })
        .join(' | ')
        .slice(0, 600);

      const orderNote = note.trim() || 'Đặt qua Zalo / Facebook từ giỏ hàng website';

      if (customerUser && customerToken) {
        const res = await createSupabaseOrder(customerToken, {
          orderCode: candidateCode,
          customerName: resolvedCustomerName || 'Khách hàng',
          contactPhone: cleanZaloPhone,
          zaloPhone: cleanZaloPhone,
          orderType,
          farmTag: combinedTags,
          itemsSummary,
          itemCount: Math.min(50, Math.max(1, totalCount)),
          totalPrice: fullTotal,
          paymentMethod: 'contact',
          note: orderNote.slice(0, 400),
          startDateText,
          endDateText,
          totalDays: primaryPlan?.totalDays ?? 0,
        });
        if (res.order) {
          savedOrderCode = res.order.orderCode;
          savedOnWeb = true;
          onOrderCreated(res.order.orderCode);
        }
      } else if (isAdmin && customerUser) {
        try {
          await createOrder({
            orderCode: candidateCode,
            customerName: resolvedCustomerName || 'Khách hàng',
            contactPhone: cleanZaloPhone,
            zaloPhone: cleanZaloPhone,
            orderType,
            farmTag: combinedTags,
            itemsSummary,
            itemCount: Math.min(50, Math.max(1, totalCount)),
            totalPrice: fullTotal,
            paymentMethod: 'contact',
            note: orderNote.slice(0, 400),
            startDateText,
            endDateText,
            totalDays: primaryPlan?.totalDays ?? 0,
          });
          savedOrderCode = candidateCode;
          savedOnWeb = true;
          onOrderCreated(candidateCode);
        } catch {
          // Never block sending the summarized order to Zalo/FB
        }
      }
    }

    const displayOrderCode = hasUpgradeOrLand
      ? savedOrderCode || (cleanedTagCode.length >= 6 ? cleanedTagCode : null)
      : null;
    const summaryMessage = buildCartSummaryMessage({
      orderCode: displayOrderCode,
      items,
      totalPrice: fullTotal,
      customerName: resolvedCustomerName || undefined,
      farmTag: hasUpgradeOrLand ? combinedTags || undefined : undefined,
      zaloPhone: cleanZaloPhone || undefined,
      planScheduleText: hasUpgradeOrLand ? planScheduleText : null,
      note: note.trim() || undefined,
      defaultTag: hasUpgradeOrLand ? normalizeFarmTag(farmTag) : undefined,
    });

    try {
      await navigator.clipboard.writeText(summaryMessage);
    } catch {
      // Non-blocking
    }

    setHandoff({
      orderCode: displayOrderCode,
      savedOnWeb,
      totalPrice: fullTotal,
      planScheduleText,
      farmTag: combinedTags,
      zaloPhone: cleanZaloPhone,
      summaryMessage,
    });
    onClearCart();
    setStep('handoff');
    setSubmitting(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#18241C]/45 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Giỏ hàng"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white h-full border-l border-[#E2E6DF] flex flex-col"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E2E6DF] flex items-center justify-between gap-2">
          <h2 className="font-display text-base sm:text-lg font-bold text-[#18241C] truncate">
            {step === 'cart'
              ? `Giỏ hàng (${totalCount})`
              : step === 'checkout'
              ? 'Xác nhận đơn gửi shop'
              : 'Gửi đơn qua Zalo / Facebook'}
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
          {step === 'handoff' && handoff ? (
            <div className="space-y-4">
              <div className="p-4 bg-[#E8F3EC] rounded-xl border border-[#1E6B43]/25 space-y-2">
                <p className="text-xs font-bold text-[#145333]">
                  {handoff.savedOnWeb && handoff.orderCode
                    ? `Đã lưu đơn #${handoff.orderCode} trên Supabase · Sẵn sàng gửi shop`
                    : 'Đã tóm tắt xong đơn (Chế độ khách)'}
                </p>
                <p className="text-xs text-[#18241C] leading-relaxed">
                  {handoff.savedOnWeb
                    ? 'Tin nhắn đã được tự động sao chép. Bấm Zalo hoặc Facebook bên dưới rồi dán gửi shop.'
                    : 'Tin nhắn đã được tự động sao chép. Sau khi gửi shop, admin sẽ tạo mã đơn / #tag để bạn tra cứu trên web.'}
                </p>
              </div>

              <div className="rounded-xl border border-[#E2E6DF] bg-[#F7F8F5] p-3.5 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold text-[#18241C]">Tóm tắt tin nhắn gửi shop</p>
                  <button
                    type="button"
                    onClick={() => void handleCopy(handoff.summaryMessage, 'order-msg')}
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
                <pre className="whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-[#18241C] bg-white border border-[#E2E6DF] rounded-lg p-3 max-h-56 overflow-y-auto">
                  {handoff.summaryMessage}
                </pre>

                {shopSettings.isOpen === false && (
                  <div className="rounded-lg border border-[#FCA5A5] bg-[#FEF2F2] px-3 py-2 text-xs font-semibold text-[#991B1B] flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    <span>Shop đang tạm nghỉ (OFF) — tạm ngừng nhận đơn qua Zalo/Facebook.</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  {shopSettings.isOpen !== false ? (
                    <a
                      href={zaloHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => void handleCopy(handoff.summaryMessage, 'zalo-msg')}
                      className="py-3 px-3 rounded-xl bg-[#0068FF] text-white font-bold inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity shadow-sm"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>1. Nhắn Zalo gửi đơn</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="py-3 px-3 rounded-xl bg-slate-300 text-slate-600 font-bold inline-flex items-center justify-center gap-1.5 cursor-not-allowed"
                    >
                      <Lock className="w-4 h-4 shrink-0" />
                      <span>1. Zalo (Đã khoá)</span>
                    </button>
                  )}
                  {shopSettings.isOpen !== false ? (
                    <a
                      href={facebookHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => void handleCopy(handoff.summaryMessage, 'fb-msg')}
                      className="py-3 px-3 rounded-xl bg-[#1877F2] text-white font-bold inline-flex items-center justify-center gap-1.5 hover:opacity-90 transition-opacity shadow-sm"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>2. Nhắn Facebook gửi đơn</span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="py-3 px-3 rounded-xl bg-slate-300 text-slate-600 font-bold inline-flex items-center justify-center gap-1.5 cursor-not-allowed"
                    >
                      <Lock className="w-4 h-4 shrink-0" />
                      <span>2. Facebook (Đã khoá)</span>
                    </button>
                  )}
                </div>
                {copiedField && (
                  <p className="text-[11px] font-semibold text-[#1E6B43] text-center">
                    Đã sao chép tin nhắn đơn hàng — bạn chỉ cần dán gửi cho shop!
                  </p>
                )}
              </div>

              {handoff.planScheduleText && (
                <div className="rounded-xl border border-[#F5D08A] bg-[#FEF6E7] px-3.5 py-2.5 text-[11px] text-[#7A4F01] space-y-1">
                  <p className="font-bold inline-flex items-center gap-1.5">
                    <CalendarDays className="w-3.5 h-3.5 shrink-0" />
                    <span>Lịch dự kiến: {handoff.planScheduleText}</span>
                  </p>
                  {handoff.farmTag && (
                    <p className="font-mono font-semibold inline-flex items-center gap-1.5 ml-0 sm:ml-2">
                      <Tag className="w-3.5 h-3.5 shrink-0" />
                      <span>{handoff.farmTag}</span>
                    </p>
                  )}
                </div>
              )}

              <div className="space-y-2 pt-1">
                {handoff.savedOnWeb && handoff.orderCode && (
                  <button
                    type="button"
                    onClick={() => {
                      const code = handoff.orderCode!;
                      onClose();
                      onOpenLookup(code);
                    }}
                    className="w-full py-2.5 text-sm font-bold text-[#1D4E89] bg-[#EFF6FF] border border-[#BFDBFE] rounded-xl hover:bg-[#DBEAFE] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Search className="w-4 h-4" />
                    <span>Tra cứu đơn #{handoff.orderCode}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full py-2.5 text-sm font-semibold text-[#526056] bg-white border border-[#E2E6DF] rounded-xl hover:bg-[#F7F8F5] transition-colors cursor-pointer"
                >
                  Đóng
                </button>
              </div>
            </div>
          ) : step === 'cart' ? (
            items.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12">
                <p className="text-base font-semibold text-[#18241C] mb-1">
                  Giỏ hàng đang trống
                </p>
                <p className="text-sm text-[#526056] mb-6 max-w-xs">
                  Chọn Acc Hay Day, Nâng kho Barn / Silo, Mở đất, Food hoặc Coin để thêm vào giỏ rồi bấm Mua gửi đơn qua Zalo / Facebook.
                </p>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-sm font-semibold text-[#1E6B43] bg-[#E8F3EC] rounded-lg hover:bg-[#d8ebdf] transition-colors cursor-pointer"
                >
                  Tiếp tục xem sản phẩm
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
                    const isUpgradeItem =
                      item.kind === 'service' &&
                      (item.serviceCategory === 'barn' ||
                        item.serviceCategory === 'silo' ||
                        item.serviceCategory === 'combo_kho' ||
                        item.serviceCategory === 'land');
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
                                <p className="text-xs text-[#526056]">
                                  {item.kind === 'account' && item.accountTier === 'kho_trong'
                                    ? 'Acc kho trống · Order 2–3 ngày'
                                    : item.unitLabel}
                                </p>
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
                              {item.kind === 'account' ? (
                                <span className="text-[11px] font-semibold text-[#526056] px-2 py-1 rounded bg-[#F7F8F5] border border-[#E2E6DF]">
                                  SL: 1
                                </span>
                              ) : (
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
                              )}
                              <span className="font-price text-sm font-bold text-[#C2410C] tabular-nums">
                                {formatVND(item.price * item.quantity)}
                              </span>
                            </div>
                          </div>
                        </div>

                        {isUpgradeItem && (
                          <p className="text-[11px] font-medium text-[#145333] pl-[78px]">
                            Chỉ chọn 1 gói Barn/Silo/Land vì giới hạn 89 món/ngày.
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )
          ) : (
            <form id="checkout-form" onSubmit={(e) => void handleProceedToZalo(e)} className="space-y-4">
              {/* Order Summary Card */}
              <div className="rounded-xl border border-[#1E6B43]/20 bg-[#F4FBF6] p-3.5 space-y-2 text-xs">
                <p className="font-extrabold text-[#18241C]">Tóm tắt đơn hàng</p>
                <div className="space-y-1 text-[#2E3A32]">
                  {items.map((item) => (
                    <div key={item.id} className="flex items-start justify-between gap-2">
                      <span className="font-semibold">
                        [{item.code}] {item.title} {item.kind === 'service' ? `x${item.quantity}` : ''}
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
                    Lịch dự kiến: {planScheduleText}
                  </p>
                )}
                {hasUpgradeOrLand &&
                  (() => {
                    const notices = getPackageScheduleNotices(primaryPlan?.totalDays);
                    return (
                      <>
                        <p className="text-[11px] font-bold text-[#7A4F01] bg-[#FEF6E7] border border-[#F5D08A] rounded-lg px-2.5 py-1.5">
                          {notices.primary}
                        </p>
                        {notices.late && isLateHours && (
                          <p className="flex items-start gap-1.5 text-[11px] font-semibold text-rose-900 bg-rose-50 border border-rose-300 rounded-lg px-2.5 py-2">
                            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" />
                            <span>{notices.late}</span>
                          </p>
                        )}
                      </>
                    );
                  })()}
              </div>

              {conflictList.length > 0 && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900 space-y-1.5">
                  <p className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                    Mã #tag đang có gói khác hoạt động
                  </p>
                  {conflictList.map((rec) => (
                    <p key={rec.tagKey} className="leading-relaxed">
                      Mã <strong className="font-mono">{rec.farmTag || `#${rec.tagKey}`}</strong> hiện đang mua gói{' '}
                      <strong>{rec.packageTitle}</strong>
                      {rec.endDateText ? ` (đến ${rec.endDateText})` : ''}. Vui lòng chờ đến khi hết gói hoặc nhắn shop đổi gói.
                    </p>
                  ))}
                </div>
              )}
              {checkingTags && (
                <p className="text-[11px] text-[#526056]">Đang kiểm tra mã #tag trang trại...</p>
              )}

              {hasUpgradeOrLand && (
                <div className="space-y-2">
                  <label className="block">
                    <span className="block text-xs font-semibold text-[#18241C] mb-1.5">
                      Mã #tag trang trại * (bắt đầu bằng #, 7–10 ký tự)
                    </span>
                    <input
                      type="text"
                      required
                      maxLength={12}
                      value={farmTag}
                      onChange={(e) => setFarmTag(e.target.value)}
                      placeholder="#YUL86U0LJ"
                      className={`w-full px-3 py-2.5 font-mono text-sm bg-[#F7F8F5] border rounded-lg focus:outline-none ${
                        farmTag.trim() && !isValidFarmTag(farmTag)
                          ? 'border-rose-400 focus:border-rose-500'
                          : 'border-[#E2E6DF] focus:border-[#1E6B43]'
                      }`}
                    />
                    {farmTag.trim() && !isValidFarmTag(farmTag) ? (
                      <span className="block text-[11px] font-semibold text-rose-600 mt-1">
                        {!farmTag.trim().startsWith('#')
                          ? 'Phải bắt đầu bằng dấu # (ví dụ: #YUL86U0LJ).'
                          : 'Độ dài phải từ 7 đến 10 ký tự gồm dấu # và chữ/số.'}
                      </span>
                    ) : farmTag.trim() ? (
                      <span className="block text-[11px] font-semibold text-[#1E6B43] mt-1">
                        Mã #tag hợp lệ ({farmTag.trim().length} ký tự).
                      </span>
                    ) : null}
                  </label>

                  <label className="block pt-1">
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-[#18241C] mb-1.5">
                      <Phone className="w-3.5 h-3.5 text-[#1E6B43] shrink-0" />
                      <span>Số điện thoại Zalo (để shop liên hệ) *</span>
                    </span>
                    <input
                      type="tel"
                      required
                      maxLength={15}
                      value={zaloPhone}
                      onChange={(e) => setZaloPhone(e.target.value)}
                      placeholder="Ví dụ: 0912345678"
                      className="w-full px-3 py-2.5 font-mono text-sm bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                    />
                  </label>
                </div>
              )}

              {!hasUpgradeOrLand && (
                <label className="block">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[#18241C] mb-1.5">
                    <Phone className="w-3.5 h-3.5 text-[#1E6B43] shrink-0" />
                    <span>Số điện thoại Zalo (tuỳ chọn)</span>
                  </span>
                  <input
                    type="tel"
                    maxLength={15}
                    value={zaloPhone}
                    onChange={(e) => setZaloPhone(e.target.value)}
                    placeholder="Ví dụ: 0912345678"
                    className="w-full px-3 py-2.5 font-mono text-sm bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                  />
                </label>
              )}

              <label className="block">
                <span className="block text-xs font-semibold text-[#18241C] mb-1.5">
                  Ghi chú thêm cho shop (tuỳ chọn)
                </span>
                <textarea
                  rows={2}
                  maxLength={250}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Ví dụ: Thời gian rảnh nhận hàng, yêu cầu thêm..."
                  className="w-full px-3 py-2 text-xs bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43] resize-none"
                />
              </label>

              <div className="rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] p-3 text-xs text-[#1D4E89] leading-relaxed">
                <strong>Mua trực tiếp qua Zalo / Facebook:</strong> Website không tích hợp thanh toán trực tuyến. Bấm xác nhận bên dưới để xem tin nhắn tóm tắt đơn và gửi qua Zalo / Facebook chính thức của shop.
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
        {step !== 'handoff' && items.length > 0 && (
          <div className="px-6 py-4 border-t border-[#E2E6DF] bg-[#F7F8F5] space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#526056]">Tổng cộng</span>
              <span className="font-price text-xl font-extrabold text-[#C2410C] tabular-nums">
                {formatVND(fullTotal)}
              </span>
            </div>

            {!shopSettings.isOpen && (
              <p className="text-xs font-semibold text-[#991B1B] bg-[#FEF2F2] border border-[#FCA5A5] rounded-lg px-3 py-2 text-center">
                Shop đang tạm nghỉ (OFF) — tạm ngừng nhận đơn mới.
              </p>
            )}

            {step === 'cart' ? (
              <button
                type="button"
                disabled={!shopSettings.isOpen}
                onClick={() => {
                  setFormError(null);
                  setStep('checkout');
                }}
                className="w-full py-3 text-sm font-bold text-white bg-gradient-to-r from-[#0068FF] to-[#1877F2] rounded-xl hover:opacity-95 disabled:opacity-60 disabled:cursor-not-allowed transition-opacity inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>{shopSettings.isOpen ? 'Mua qua Zalo / Facebook' : 'Shop đang tạm nghỉ (OFF)'}</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setStep('cart')}
                  className="px-4 py-3 text-sm font-semibold text-[#526056] bg-white border border-[#E2E6DF] rounded-xl hover:text-[#18241C] transition-colors cursor-pointer"
                >
                  Quay lại
                </button>
                <button
                  type="submit"
                  form="checkout-form"
                  disabled={!shopSettings.isOpen || submitting || conflictList.length > 0 || checkingTags}
                  className="flex-1 py-3 text-sm font-bold text-white bg-gradient-to-r from-[#0068FF] to-[#1877F2] rounded-xl hover:opacity-95 disabled:opacity-60 disabled:cursor-not-allowed transition-opacity cursor-pointer shadow-sm"
                >
                  {!shopSettings.isOpen
                    ? 'Shop đang tạm nghỉ (OFF)'
                    : submitting
                    ? 'Đang tạo tóm tắt đơn...'
                    : conflictList.length > 0
                    ? 'Mã #tag đang mua gói khác'
                    : 'Tạo đơn gửi Zalo / Facebook'}
                </button>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
