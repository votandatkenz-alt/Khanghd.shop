import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, CheckCircle2, Copy, RefreshCw, Zap } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  adminConfirmOrderPayment,
  adminUpdateOrder,
  approveTopupRequest,
} from '../lib/firestoreStore';
import { formatVND, getOrderStatusLabel, getTopupStatusLabel } from '../lib/format';
import {
  buildAutoDepositReceiptText,
  fetchSePayAdminTransactions,
  normalizePayCode,
  type SePayAdminTx,
} from '../lib/sepay';
import type { ChatThread, OrderRecord, TopupRequest } from '../types/store';

interface AdminSePayTabProps {
  orders: OrderRecord[];
  topups: TopupRequest[];
  chatThreads: ChatThread[];
  onRefreshAll: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function AdminSePayTab({
  orders,
  topups,
  chatThreads,
  onRefreshAll,
  onNotice,
  onError,
}: AdminSePayTabProps) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [approvingKey, setApprovingKey] = useState<string | null>(null);
  const [batchApproving, setBatchApproving] = useState(false);
  const [webhookConfigured, setWebhookConfigured] = useState(false);
  const [apiTokenConfigured, setApiTokenConfigured] = useState(false);
  const [txs, setTxs] = useState<SePayAdminTx[]>([]);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [autoApproveEnabled, setAutoApproveEnabled] = useState(true);
  const autoProcessedRef = useRef<Set<string>>(new Set());
  const autoRunningRef = useRef(false);

  const isPreviewHost =
    typeof window !== 'undefined' &&
    (window.location.hostname.includes('ais-dev-') ||
      window.location.hostname.includes('ais-pre-'));
  const webhookUrl = isPreviewHost
    ? 'https://shopkhanghd.vercel.app/api/sepay/webhook'
    : typeof window !== 'undefined'
    ? `${window.location.origin}/api/sepay/webhook`
    : 'https://shopkhanghd.vercel.app/api/sepay/webhook';

  const loadTransactions = useCallback(
    async (sync = false, silent = false) => {
      if (!user) return;
      if (!silent) {
        if (sync) setSyncing(true);
        else setLoading(true);
      }
      try {
        const idToken = await user.getIdToken();
        const data = await fetchSePayAdminTransactions(idToken, sync);
        setWebhookConfigured(data.webhookConfigured);
        setApiTokenConfigured(data.apiTokenConfigured);
        setTxs(data.transactions);
        if (sync && !silent) {
          onNotice(
            data.syncedCount > 0
              ? `Đã đồng bộ thêm ${data.syncedCount} giao dịch mới từ SePay.`
              : data.apiTokenConfigured
              ? 'Đã kiểm tra SePay — chưa có giao dịch mới.'
              : 'Đã làm mới danh sách giao dịch từ Webhook.'
          );
        }
      } catch (err) {
        if (!silent) {
          onError(
            err instanceof Error
              ? err.message
              : 'Không thể kết nối máy chủ SePay lúc này.'
          );
        }
      } finally {
        if (!silent) {
          setLoading(false);
          setSyncing(false);
        }
      }
    },
    [user, onNotice, onError]
  );

  useEffect(() => {
    void loadTransactions(false);
  }, [loadTransactions]);

  useEffect(() => {
    if (!autoApproveEnabled || !user) return;
    const timer = window.setInterval(() => {
      if (batchApproving || syncing || loading || autoRunningRef.current) return;
      void loadTransactions(true, true);
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [autoApproveEnabled, user, batchApproving, syncing, loading, loadTransactions]);

  const enrichedTxs = useMemo(() => {
    return txs.map((tx) => {
      const normContent = normalizePayCode(tx.content);
      const matchedOrder =
        orders.find((o) => {
          const codeNorm = normalizePayCode(o.orderCode);
          return (
            tx.normalizedCodes.includes(codeNorm) || normContent.includes(codeNorm)
          );
        }) ?? null;
      const matchedTopup =
        topups.find((t) => {
          const codeNorm = normalizePayCode(t.topupCode);
          return (
            tx.normalizedCodes.includes(codeNorm) || normContent.includes(codeNorm)
          );
        }) ?? null;

      const orderAmountOk =
        matchedOrder !== null && tx.transferAmount >= matchedOrder.totalPrice;
      const topupAmountOk =
        matchedTopup !== null && tx.transferAmount >= matchedTopup.amount;

      const canAutoConfirmOrder =
        matchedOrder !== null &&
        matchedOrder.status === 'pending' &&
        orderAmountOk;
      const canAutoApproveTopup =
        matchedTopup !== null &&
        matchedTopup.status === 'pending' &&
        topupAmountOk;

      return {
        tx,
        matchedOrder,
        matchedTopup,
        orderAmountOk,
        topupAmountOk,
        canAutoConfirmOrder,
        canAutoApproveTopup,
      };
    });
  }, [txs, orders, topups]);

  const readyToApprove = useMemo(
    () => enrichedTxs.filter((e) => e.canAutoConfirmOrder || e.canAutoApproveTopup),
    [enrichedTxs]
  );

  const handleConfirmOrder = useCallback(
    async (tx: SePayAdminTx, order: OrderRecord) => {
      const key = `ord-${order.id}`;
      setApprovingKey(key);
      try {
        const isDeposit = order.note.includes('Cọc acc kho trống');
        const adminNote = `SePay đã nhận ${formatVND(tx.transferAmount)} (${tx.gateway}${
          tx.referenceCode ? ` · Ref: ${tx.referenceCode}` : ''
        })${tx.transactionDate ? ` lúc ${tx.transactionDate}` : ''}`;
        await adminUpdateOrder(order.id, 'processing', adminNote);

        const thread =
          chatThreads.find((t) => t.id === order.userId) ??
          chatThreads.find(
            (t) => normalizePayCode(t.activeOrderCode) === normalizePayCode(order.orderCode)
          );
        if (thread) {
          const receiptText = buildAutoDepositReceiptText({
            orderCode: order.orderCode,
            amount: tx.transferAmount,
            referenceCode: tx.referenceCode,
            gateway: tx.gateway,
            transactionDate: tx.transactionDate,
            isDeposit,
          });
          await adminConfirmOrderPayment(thread.id, order.orderCode, receiptText);
        }

        await onRefreshAll();
        onNotice(
          `Đã tự xác nhận đơn #${order.orderCode} và lên bill ${
            isDeposit ? 'đã nhận cọc' : 'đã thanh toán'
          } cho khách.`
        );
      } catch {
        onError(`Không thể duyệt đơn #${order.orderCode}.`);
      } finally {
        setApprovingKey(null);
      }
    },
    [chatThreads, onRefreshAll, onNotice, onError]
  );

  const handleApproveTopup = useCallback(
    async (tx: SePayAdminTx, topup: TopupRequest) => {
      const key = `top-${topup.id}`;
      setApprovingKey(key);
      try {
        const adminNote = `Tự khớp SePay ${formatVND(tx.transferAmount)} (${tx.gateway}${
          tx.referenceCode ? ` · Ref: ${tx.referenceCode}` : ''
        })`;
        await approveTopupRequest(topup.id, adminNote);
        await onRefreshAll();
        onNotice(`Đã duyệt nạp tự động +${formatVND(topup.amount)} cho ${topup.customerEmail}.`);
      } catch (err) {
        onError(err instanceof Error ? err.message : 'Không thể duyệt lệnh nạp.');
      } finally {
        setApprovingKey(null);
      }
    },
    [onRefreshAll, onNotice, onError]
  );

  const handleBatchAutoApprove = async () => {
    if (readyToApprove.length === 0) return;
    setBatchApproving(true);
    let count = 0;
    try {
      for (const item of readyToApprove) {
        if (item.canAutoConfirmOrder && item.matchedOrder) {
          await handleConfirmOrder(item.tx, item.matchedOrder);
          count += 1;
        } else if (item.canAutoApproveTopup && item.matchedTopup) {
          await handleApproveTopup(item.tx, item.matchedTopup);
          count += 1;
        }
      }
      onNotice(`Đã tự động duyệt & lên bill cho ${count} giao dịch SePay khớp.`);
    } finally {
      setBatchApproving(false);
    }
  };

  useEffect(() => {
    if (!autoApproveEnabled || batchApproving || autoRunningRef.current) return;
    const pendingItems = readyToApprove.filter((item) => {
      const key =
        item.canAutoConfirmOrder && item.matchedOrder
          ? `ord-${item.tx.id}-${item.matchedOrder.id}`
          : item.canAutoApproveTopup && item.matchedTopup
          ? `top-${item.tx.id}-${item.matchedTopup.id}`
          : '';
      return key && !autoProcessedRef.current.has(key);
    });
    if (pendingItems.length === 0) return;

    autoRunningRef.current = true;
    setBatchApproving(true);
    void (async () => {
      try {
        for (const item of pendingItems) {
          if (item.canAutoConfirmOrder && item.matchedOrder) {
            const key = `ord-${item.tx.id}-${item.matchedOrder.id}`;
            autoProcessedRef.current.add(key);
            await handleConfirmOrder(item.tx, item.matchedOrder);
          } else if (item.canAutoApproveTopup && item.matchedTopup) {
            const key = `top-${item.tx.id}-${item.matchedTopup.id}`;
            autoProcessedRef.current.add(key);
            await handleApproveTopup(item.tx, item.matchedTopup);
          }
        }
      } finally {
        autoRunningRef.current = false;
        setBatchApproving(false);
      }
    })();
  }, [
    autoApproveEnabled,
    batchApproving,
    readyToApprove,
    handleConfirmOrder,
    handleApproveTopup,
  ]);

  const handleCopyWebhook = async () => {
    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopiedWebhook(true);
      window.setTimeout(() => setCopiedWebhook(false), 1800);
    } catch {
      // Clipboard may be unavailable inside iframe
    }
  };

  return (
    <div className="space-y-5">
      {/* Status & Webhook setup box */}
      <div className="p-4 rounded-xl bg-[#F7F8F5] border border-[#E2E6DF] space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#18241C] flex items-center gap-1.5">
              <Zap className="w-4 h-4 text-[#1E6B43]" />
              <span>Tích hợp SePay (Tự xác nhận cọc &amp; Lên bill)</span>
            </h3>
            <p className="text-[#526056] mt-0.5">
              Tự động nhận biến động số dư VietinBank (109889172856 - NGUYEN VI KHANG) qua Webhook / API SePay, đối chiếu mã đơn và lên bill đã cọc ngay trong tin nhắn khách.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded-md font-semibold border ${
                webhookConfigured
                  ? 'bg-[#E8F3EC] text-[#145333] border-[#1E6B43]/30'
                  : 'bg-[#FEF6E7] text-[#7A4F01] border-[#F5D08A]'
              }`}
            >
              Webhook: {webhookConfigured ? 'Đã kết nối' : 'Chưa đặt SEPAY_WEBHOOK_API_KEY'}
            </span>
            <span
              className={`px-2.5 py-1 rounded-md font-semibold border ${
                apiTokenConfigured
                  ? 'bg-[#E8F3EC] text-[#145333] border-[#1E6B43]/30'
                  : 'bg-white text-[#526056] border-[#E2E6DF]'
              }`}
            >
              API Token: {apiTokenConfigured ? 'Đã bật đồng bộ' : 'Tuỳ chọn'}
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2 border-t border-[#E2E6DF]">
          <span className="font-semibold text-[#18241C] whitespace-nowrap">Webhook URL:</span>
          <code className="flex-1 px-2.5 py-1.5 rounded-md bg-white border border-[#E2E6DF] font-mono text-[11px] text-[#18241C] break-all">
            {webhookUrl}
          </code>
          <button
            type="button"
            onClick={() => void handleCopyWebhook()}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md bg-white border border-[#E2E6DF] font-semibold text-[#18241C] hover:bg-[#EFF2EC] cursor-pointer whitespace-nowrap"
          >
            {copiedWebhook ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#1E6B43]" />
                <span>Đã sao chép</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Sao chép URL</span>
              </>
            )}
          </button>
        </div>

        {typeof window !== 'undefined' &&
          (window.location.hostname.includes('ais-dev-') ||
            window.location.hostname.includes('ais-pre-')) && (
            <div className="p-3 rounded-lg bg-[#FEF6E7] border border-[#F5D08A] text-[11px] text-[#7A4F01] leading-relaxed space-y-1">
              <p className="font-bold">
                Vì sao SePay "Gửi thử" báo lỗi HTTP 302?
              </p>
              <p>
                Đường dẫn hiện tại (<span className="font-mono">{window.location.hostname}</span>) là link xem trước có khoá đăng nhập, nên máy chủ SePay gọi vào sẽ bị chuyển hướng (HTTP 302) về trang đăng nhập và không tới được máy chủ của shop.
              </p>
              <p>
                <span className="font-semibold">Cách khắc phục:</span> (1) Dùng <span className="font-mono font-semibold">SEPAY_API_TOKEN</span> để shop tự đồng bộ trực tiếp không cần Webhook; hoặc (2) Bấm <span className="font-semibold">Publish (Xuất bản)</span> ứng dụng lên địa chỉ công khai không khoá đăng nhập rồi dán URL công khai đó vào SePay.
              </p>
            </div>
          )}

        <p className="text-[11px] text-[#526056] leading-relaxed">
          Trong trang <span className="font-semibold text-[#18241C]">my.sepay.vn → Webhooks</span>, tạo Webhook trỏ tới URL công khai trên, chọn xác thực{' '}
          <span className="font-mono font-semibold text-[#18241C]">API Key</span> và lưu cùng giá trị vào biến môi trường{' '}
          <span className="font-mono font-semibold text-[#18241C]">SEPAY_WEBHOOK_API_KEY</span> trên{' '}
          <span className="font-semibold text-[#18241C]">Vercel → Settings → Environment Variables</span> rồi bấm{' '}
          <span className="font-semibold text-[#18241C]">Redeploy</span>. Bạn đã có thể dùng thêm{' '}
          <span className="font-mono font-semibold text-[#18241C]">SEPAY_API_TOKEN</span> để chủ động đồng bộ lịch sử giao dịch.
        </p>
      </div>

      {/* Action bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[#526056]">
          Hiển thị {enrichedTxs.length} giao dịch tiền vào ·{' '}
          <span className="font-semibold text-[#1E6B43]">{readyToApprove.length}</span> giao dịch khớp sẵn sàng duyệt tự động.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoApproveEnabled((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
              autoApproveEnabled
                ? 'bg-[#E8F3EC] text-[#145333] border-[#1E6B43]/35 hover:bg-[#d8ebdf]'
                : 'bg-white text-[#526056] border-[#E2E6DF] hover:bg-[#EFF2EC]'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Tự động xác nhận CK: {autoApproveEnabled ? 'BẬT' : 'TẮT'}</span>
          </button>
          <button
            type="button"
            disabled={syncing || loading}
            onClick={() => void loadTransactions(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#18241C] bg-white border border-[#E2E6DF] rounded-lg hover:bg-[#EFF2EC] disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Đang đồng bộ...' : 'Đồng bộ từ SePay'}</span>
          </button>
          {readyToApprove.length > 0 && (
            <button
              type="button"
              disabled={batchApproving}
              onClick={() => void handleBatchAutoApprove()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] disabled:opacity-60 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>
                {batchApproving
                  ? 'Đang duyệt & lên bill...'
                  : `Tự động duyệt ${readyToApprove.length} đơn khớp`}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Transactions table */}
      {loading ? (
        <div className="h-32 rounded-xl bg-[#EFF2EC] animate-pulse" />
      ) : enrichedTxs.length === 0 ? (
        <div className="py-10 px-4 rounded-xl border border-[#E2E6DF] bg-white text-center text-xs text-[#526056] space-y-1.5">
          <p className="font-semibold text-[#18241C] text-sm">Chưa ghi nhận giao dịch SePay nào</p>
          <p>
            Khi khách chuyển khoản qua QR SePay với đúng mã đơn (ví dụ <span className="font-mono">NTM12274821</span>), giao dịch sẽ tự xuất hiện tại đây.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto border border-[#E2E6DF] rounded-xl">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#F7F8F5] text-[#526056] border-b border-[#E2E6DF]">
              <tr>
                <th className="py-3 px-4 font-semibold">Giao dịch</th>
                <th className="py-3 px-4 font-semibold">Nội dung CK</th>
                <th className="py-3 px-4 font-semibold">Số tiền</th>
                <th className="py-3 px-4 font-semibold">Đối chiếu đơn / nạp</th>
                <th className="py-3 px-4 font-semibold text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFF2EC] bg-white">
              {enrichedTxs.map(
                ({
                  tx,
                  matchedOrder,
                  matchedTopup,
                  orderAmountOk,
                  topupAmountOk,
                  canAutoConfirmOrder,
                  canAutoApproveTopup,
                }) => (
                  <tr key={tx.id}>
                    <td className="py-3 px-4 align-top">
                      <p className="font-mono font-semibold text-[#18241C]">#{tx.id}</p>
                      <p className="text-[11px] text-[#526056]">{tx.gateway}</p>
                      {tx.transactionDate && (
                        <p className="font-mono text-[10px] text-[#78857C]">
                          {tx.transactionDate}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top max-w-[220px]">
                      <p className="font-mono text-[#18241C] break-words">{tx.content}</p>
                      {tx.referenceCode && (
                        <p className="text-[10px] text-[#78857C] mt-0.5">
                          Ref: {tx.referenceCode}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top font-mono font-bold text-[#1E6B43] tabular-nums whitespace-nowrap">
                      +{formatVND(tx.transferAmount)}
                    </td>
                    <td className="py-3 px-4 align-top">
                      {matchedOrder ? (
                        <div className="space-y-0.5">
                          <p className="font-mono font-semibold text-[#18241C]">
                            Đơn #{matchedOrder.orderCode}
                          </p>
                          <p className="text-[11px] text-[#526056]">
                            Cần thu: {formatVND(matchedOrder.totalPrice)} ·{' '}
                            {getOrderStatusLabel(matchedOrder.status)}
                          </p>
                          {!orderAmountOk && (
                            <p className="text-[11px] font-semibold text-[#B42318]">
                              Số tiền chưa đủ
                            </p>
                          )}
                        </div>
                      ) : matchedTopup ? (
                        <div className="space-y-0.5">
                          <p className="font-mono font-semibold text-[#18241C]">
                            Nạp #{matchedTopup.topupCode}
                          </p>
                          <p className="text-[11px] text-[#526056]">
                            Cần: {formatVND(matchedTopup.amount)} ·{' '}
                            {getTopupStatusLabel(matchedTopup.status)}
                          </p>
                          {!topupAmountOk && (
                            <p className="text-[11px] font-semibold text-[#B42318]">
                              Số tiền chưa đủ
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="text-[#78857C]">Chưa khớp mã đơn</span>
                      )}
                    </td>
                    <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                      {canAutoConfirmOrder && matchedOrder ? (
                        <button
                          type="button"
                          disabled={approvingKey === `ord-${matchedOrder.id}`}
                          onClick={() => void handleConfirmOrder(tx, matchedOrder)}
                          className="px-3 py-1.5 rounded-md bg-[#1E6B43] text-white font-semibold hover:bg-[#175535] disabled:opacity-60 cursor-pointer"
                        >
                          {approvingKey === `ord-${matchedOrder.id}`
                            ? 'Đang duyệt...'
                            : 'Xác nhận & Lên bill'}
                        </button>
                      ) : canAutoApproveTopup && matchedTopup ? (
                        <button
                          type="button"
                          disabled={approvingKey === `top-${matchedTopup.id}`}
                          onClick={() => void handleApproveTopup(tx, matchedTopup)}
                          className="px-3 py-1.5 rounded-md bg-[#1E6B43] text-white font-semibold hover:bg-[#175535] disabled:opacity-60 cursor-pointer"
                        >
                          {approvingKey === `top-${matchedTopup.id}`
                            ? 'Đang cộng ví...'
                            : 'Duyệt cộng ví'}
                        </button>
                      ) : matchedOrder || matchedTopup ? (
                        <span className="text-[#1E6B43] font-semibold">Đã xử lý</span>
                      ) : (
                        <span className="text-[#78857C]">—</span>
                      )}
                    </td>
                  </tr>
                )
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
