import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  ExternalLink,
  ImagePlus,
  MessageCircle,
  RefreshCw,
  Send,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  ensureChatThread,
  markChatRead,
  sendChatMessage,
  submitDeliveryChoiceToChat,
  submitOrderBillToChat,
  subscribeChatMessages,
  subscribeMyChatThread,
} from '../lib/firestoreStore';
import { formatTimestamp, formatVND, SHOP_CONTACT } from '../lib/format';
import { compressImageToDataUrl, isSafeDataOrHttpImageUrl } from '../lib/image';
import { checkSePayPayment, type SePayCheckResult } from '../lib/sepay';
import type { ChatMessage, ChatThread } from '../types/store';
import { DepositReceiptCard } from './DepositReceiptCard';

interface FloatingContactProps {
  hours: string;
  open: boolean;
  initialTab?: 'chat' | 'links';
  onOpenChange: (next: boolean) => void;
}

export function FloatingContact({
  hours,
  open,
  initialTab = 'chat',
  onOpenChange,
}: FloatingContactProps) {
  const { user, authReady, signInWithGoogle, signingIn } = useAuth();
  const [activeTab, setActiveTab] = useState<'chat' | 'links'>(initialTab);


  const [thread, setThread] = useState<ChatThread | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatText, setChatText] = useState('');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);

  // Payment bill upload state
  const [billNote, setBillNote] = useState('');
  const [billImage, setBillImage] = useState('');
  const [compressingBill, setCompressingBill] = useState(false);
  const [submittingBill, setSubmittingBill] = useState(false);

  // Delivery choice state (unlocked after admin confirms payment)
  const [deliveryChoice, setDeliveryChoice] = useState<'token' | 'gmail'>('gmail');
  const [deliveryValue, setDeliveryValue] = useState('');
  const [submittingDelivery, setSubmittingDelivery] = useState(false);

  // SePay auto-verification state
  const [sepayCheck, setSepayCheck] = useState<SePayCheckResult | null>(null);
  const [checkingSepay, setCheckingSepay] = useState(false);
  const [sepayMessage, setSepayMessage] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const zaloPhone = SHOP_CONTACT.zalo.replace(/\D/g, '');
  const zaloUrl = `https://zalo.me/${zaloPhone}`;
  const facebookUrl = SHOP_CONTACT.facebook;

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
    }
  }, [open, initialTab]);

  // Lightweight single-doc listener for unread badge & stock-ready notification
  useEffect(() => {
    if (!authReady || !user) {
      setThread(null);
      return;
    }
    return subscribeMyChatThread(
      user.uid,
      (t) => setThread(t),
      () => {
        // Ignore silent badge error if thread not created yet
      }
    );
  }, [authReady, user]);

  // Only subscribe to messages list when chat panel is actually open
  useEffect(() => {
    if (!open || activeTab !== 'chat' || !authReady || !user) {
      return;
    }
    let active = true;
    const unsub = subscribeChatMessages(
      user.uid,
      (list) => {
        if (active) setMessages(list);
      },
      () => {
        if (active) setMessages([]);
      }
    );
    if (thread && thread.unreadForCustomer > 0) {
      void markChatRead(user.uid, 'customer');
    }
    return () => {
      active = false;
      unsub();
    };
  }, [open, activeTab, authReady, user, thread?.unreadForCustomer]);

  useEffect(() => {
    if (open && activeTab === 'chat') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages.length, open, activeTab]);

  useEffect(() => {
    setSepayCheck(null);
    setSepayMessage(null);
  }, [thread?.activeOrderCode]);

  const handleCheckSePay = async () => {
    if (!user || !thread?.activeOrderCode) return;
    setCheckingSepay(true);
    setSepayMessage(null);
    try {
      const idToken = await user.getIdToken();
      const res = await checkSePayPayment(thread.activeOrderCode, idToken);
      if (!res) {
        setSepayMessage('Chưa kiểm tra được SePay lúc này. Vui lòng thử lại sau ít giây.');
        return;
      }
      setSepayCheck(res);
      if (res.matched) {
        setSepayMessage(
          `Đã nhận ${formatVND(res.totalReceived)} qua SePay! Admin sẽ duyệt và mở mục nhận acc ngay.`
        );
      } else {
        setSepayMessage('Chưa thấy giao dịch mới khớp mã đơn. Nếu đã chuyển khoản, hãy thử lại sau 10-20 giây.');
      }
    } catch {
      setSepayMessage('Lỗi kết nối khi kiểm tra giao dịch SePay.');
    } finally {
      setCheckingSepay(false);
    }
  };

  const unreadCount = thread?.unreadForCustomer ?? 0;

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const trimmed = chatText.trim();
    if (!trimmed) return;
    setSendingMsg(true);
    setChatError(null);
    try {
      const t = thread ?? (await ensureChatThread());
      setThread(t);
      await sendChatMessage({
        threadId: t.id,
        senderRole: 'customer',
        text: trimmed,
      });
      setChatText('');
    } catch {
      setChatError('Không gửi được tin nhắn lúc này. Vui lòng thử lại.');
    } finally {
      setSendingMsg(false);
    }
  };

  const handleBillFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressingBill(true);
    setChatError(null);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setBillImage(dataUrl);
    } catch (err) {
      setChatError(err instanceof Error ? err.message : 'Không xử lý được ảnh bill.');
    } finally {
      setCompressingBill(false);
      e.target.value = '';
    }
  };

  const handleSubmitBill = async () => {
    if (!user) return;
    if (!billImage && !billNote.trim()) {
      setChatError('Hãy đính kèm ảnh bill chuyển khoản hoặc nhập nội dung chuyển khoản.');
      return;
    }
    setSubmittingBill(true);
    setChatError(null);
    try {
      const t = thread ?? (await ensureChatThread());
      setThread(t);
      await submitOrderBillToChat({
        threadId: t.id,
        orderCode: t.activeOrderCode,
        note: billNote,
        imageUrl: billImage,
      });
      setBillImage('');
      setBillNote('');
    } catch {
      setChatError('Không thể gửi bill xác nhận lúc này. Vui lòng thử lại.');
    } finally {
      setSubmittingBill(false);
    }
  };

  const handleSubmitDelivery = async () => {
    if (!user || !thread) return;
    setSubmittingDelivery(true);
    setChatError(null);
    try {
      await submitDeliveryChoiceToChat({
        threadId: thread.id,
        choice: deliveryChoice,
        value: deliveryValue,
        orderCode: thread.activeOrderCode,
      });
      setDeliveryValue('');
    } catch (err) {
      setChatError(
        err instanceof Error ? err.message : 'Không thể gửi lựa chọn nhận acc. Vui lòng thử lại.'
      );
    } finally {
      setSubmittingDelivery(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {open && (
        <div
          role="dialog"
          aria-label="Hỗ trợ và nhắn tin trực tiếp với shop"
          className="w-[min(92vw,360px)] h-[min(78vh,540px)] bg-white border border-[#E2E6DF] rounded-2xl shadow-xl overflow-hidden flex flex-col"
        >
          {/* Header */}
          <div className="bg-[#18241C] text-white px-4 py-3 flex items-center justify-between shrink-0">
            <div>
              <p className="text-sm font-semibold leading-tight">Nhắn trực tiếp Shop Khang</p>
              <p className="text-[11px] text-white/75 mt-0.5">{hours}</p>
            </div>
            <button
              type="button"
              aria-label="Đóng hộp thoại liên hệ"
              onClick={() => onOpenChange(false)}
              className="w-7 h-7 rounded-lg flex items-center justify-center text-white/75 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 p-1 bg-[#EFF2EC] border-b border-[#E2E6DF] shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('chat')}
              className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                activeTab === 'chat'
                  ? 'bg-white text-[#18241C] shadow-xs'
                  : 'text-[#526056] hover:text-[#18241C]'
              }`}
            >
              Nhắn trực tiếp{unreadCount > 0 ? ` (${unreadCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('links')}
              className={`py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                activeTab === 'links'
                  ? 'bg-white text-[#18241C] shadow-xs'
                  : 'text-[#526056] hover:text-[#18241C]'
              }`}
            >
              Zalo &amp; Facebook
            </button>
          </div>

          {activeTab === 'links' ? (
            <div className="p-4 space-y-2.5 flex-1 overflow-y-auto">
              <div className="flex items-center gap-2 p-3 rounded-xl bg-[#F7F8F5] border border-[#E2E6DF] hover:border-[#0068FF]/40 transition-colors">
                <a
                  href={zaloUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 flex-1 min-w-0"
                >
                  <span className="w-10 h-10 rounded-xl bg-[#0068FF] text-white flex items-center justify-center text-[11px] font-bold tracking-tight shrink-0">
                    Zalo
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#18241C] leading-tight">Chat Zalo</p>
                    <p className="text-xs text-[#526056] mt-0.5">
                      Nhắn trực tiếp với shop
                    </p>
                  </div>
                </a>
                <ExternalLink className="w-4 h-4 text-[#526056] shrink-0" />
              </div>

              <a
                href={facebookUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 p-3 rounded-xl bg-[#F7F8F5] border border-[#E2E6DF] hover:border-[#1877F2]/40 transition-colors"
              >
                <span className="w-10 h-10 rounded-xl bg-[#1877F2] text-white flex items-center justify-center shrink-0">
                  <svg viewBox="0 0 24 24" aria-hidden="true" className="w-5 h-5 fill-current">
                    <path d="M13.5 21v-8.1h2.7l.4-3.2h-3.1V7.6c0-.9.3-1.6 1.6-1.6h1.7V3.2c-.3 0-1.3-.1-2.5-.1-2.4 0-4.1 1.5-4.1 4.2v2.4H7.5v3.2h2.7V21h3.3z" />
                  </svg>
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[#18241C] leading-tight">Facebook</p>
                  <p className="text-xs text-[#526056] truncate mt-0.5">Nguyễn Khang</p>
                </div>
                <ExternalLink className="w-4 h-4 text-[#526056] shrink-0" />
              </a>

              <p className="text-xs text-[#526056] leading-relaxed pt-2">
                Đối với <span className="font-semibold text-[#18241C]">acc kho trống (order 2-3 ngày)</span>, sau khi đã cọc bạn nên nhắn Zalo với shop để nhận thông báo ngay khi có acc.
              </p>
            </div>
          ) : !user ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-6 space-y-3">
              <MessageCircle className="w-9 h-9 text-[#1E6B43]" />
              <p className="text-sm font-semibold text-[#18241C]">Đăng nhập để nhắn trực tiếp admin</p>
              <p className="text-xs text-[#526056] leading-relaxed">
                Gửi bill xác nhận thanh toán, chọn nhận acc bằng Token hoặc Gmail và nhận thông báo khi có acc ngay trên web.
              </p>
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void signInWithGoogle()}
                className="px-4 py-2.5 text-xs font-semibold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] transition-colors cursor-pointer"
              >
                {signingIn ? 'Đang kết nối Google...' : 'Đăng nhập bằng Google'}
              </button>
            </div>
          ) : (
            <>
              {/* Messages + Contextual Order Action Cards */}
              <div className="flex-1 overflow-y-auto p-3 space-y-2.5 bg-[#F7F8F5]">
                {/* Stock ready alert for kho_trong */}
                {thread?.stockReadyNotified && (
                  <div className="p-2.5 rounded-xl bg-[#E8F3EC] border border-[#1E6B43]/30 text-xs text-[#145333] flex items-start gap-2">
                    <Bell className="w-4 h-4 shrink-0 mt-0.5 text-[#1E6B43]" />
                    <div>
                      <p className="font-bold">Thông báo: Đã có acc kho trống!</p>
                      <p className="leading-snug mt-0.5">
                        Shop đã chuẩn bị xong acc bạn đặt. Hãy nhắn bên dưới hoặc{' '}
                        <a
                          href={zaloUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-bold underline"
                        >
                          mở Zalo shop
                        </a>
                        .
                      </p>
                    </div>
                  </div>
                )}

                {/* Order kho_trong Zalo reminder */}
                {thread?.orderKind === 'kho_trong' && !thread.stockReadyNotified && (
                  <div className="p-2.5 rounded-xl bg-[#FEF6E7] border border-[#F5D08A] text-[11px] text-[#7A4F01] space-y-1.5">
                    <p className="font-bold">Acc kho trống (Order 2-3 ngày)</p>
                    <p className="leading-snug font-medium">
                      Ưu tiên kết bạn Zalo với admin để nhận thông báo ngay khi có acc!
                    </p>
                    <a
                      href={zaloUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0068FF] text-white font-semibold hover:opacity-90"
                    >
                      <span>Kết bạn Zalo admin</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                )}

                {/* Step 1: Payment Bill confirmation */}
                {thread && thread.activeOrderCode && !thread.paymentConfirmed && (
                  <div className="p-3 rounded-xl bg-white border border-[#E2E6DF] space-y-2 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#18241C]">
                        Đơn #{thread.activeOrderCode}
                      </span>
                      <span
                        className={`font-semibold ${
                          thread.billSubmitted ? 'text-[#1E6B43]' : 'text-[#9A660C]'
                        }`}
                      >
                        {thread.billSubmitted ? 'Đã gửi bill · chờ duyệt' : 'Chờ xác nhận thanh toán'}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={checkingSepay}
                      onClick={() => void handleCheckSePay()}
                      className="w-full py-1.5 px-2.5 text-[11px] font-semibold text-[#1E6B43] bg-[#E8F3EC] border border-[#1E6B43]/25 rounded-md hover:bg-[#d8ebdf] inline-flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${checkingSepay ? 'animate-spin' : ''}`} />
                      <span>{checkingSepay ? 'Đang kiểm tra...' : 'Kiểm tra SePay tự động'}</span>
                    </button>

                    {sepayMessage && (
                      <p className="text-[11px] text-[#526056] leading-snug">{sepayMessage}</p>
                    )}

                    {sepayCheck?.matched && (
                      <DepositReceiptCard
                        compact
                        orderCode={thread.activeOrderCode}
                        amountReceived={sepayCheck.totalReceived}
                        isDeposit={thread.orderKind === 'kho_trong'}
                        gateway={sepayCheck.transactions[0]?.gateway}
                        referenceCode={sepayCheck.transactions[0]?.referenceCode}
                        transactionDate={sepayCheck.transactions[0]?.transactionDate}
                        confirmedBy="sepay"
                      />
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#EFF2EC] text-[#18241C] font-semibold cursor-pointer hover:bg-[#E2E6DF]">
                        <ImagePlus className="w-3.5 h-3.5 text-[#1E6B43]" />
                        <span>{compressingBill ? 'Đang nén ảnh...' : billImage ? 'Đổi ảnh bill' : 'Đính kèm ảnh bill'}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => void handleBillFileChange(e)}
                          className="hidden"
                        />
                      </label>
                      {billImage && (
                        <span className="text-[11px] font-medium text-[#1E6B43]">Đã chọn ảnh</span>
                      )}
                    </div>

                    {billImage && (
                      <div className="relative w-24 rounded-lg overflow-hidden border border-[#E2E6DF]">
                        <img src={billImage} alt="Xem trước ảnh bill" className="w-full h-20 object-cover" />
                        <button
                          type="button"
                          aria-label="Xoá ảnh bill"
                          onClick={() => setBillImage('')}
                          className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#18241C]/75 text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}

                    <input
                      type="text"
                      maxLength={200}
                      value={billNote}
                      onChange={(e) => setBillNote(e.target.value)}
                      placeholder="Ghi chú chuyển khoản (ví dụ: VietinBank / MoMo)..."
                      className="w-full px-2.5 py-1.5 text-xs bg-[#F7F8F5] border border-[#E2E6DF] rounded-md focus:outline-none focus:border-[#1E6B43]"
                    />
                    <button
                      type="button"
                      disabled={submittingBill || compressingBill}
                      onClick={() => void handleSubmitBill()}
                      className="w-full py-2 text-xs font-semibold text-white bg-[#1E6B43] rounded-md hover:bg-[#175535] disabled:opacity-60 cursor-pointer"
                    >
                      {submittingBill ? 'Đang gửi...' : 'Xác nhận đã thanh toán & gửi bill'}
                    </button>
                  </div>
                )}

                {/* Step 2: Unlocked ONLY after admin confirms payment */}
                {thread && thread.paymentConfirmed && (
                  <div className="p-3 rounded-xl bg-white border border-[#1E6B43]/30 space-y-2 text-xs">
                    {thread.activeOrderCode ? (
                      <DepositReceiptCard
                        compact
                        orderCode={thread.activeOrderCode}
                        amountReceived={sepayCheck?.matched ? sepayCheck.totalReceived : undefined}
                        isDeposit={thread.orderKind === 'kho_trong'}
                        gateway={sepayCheck?.transactions[0]?.gateway}
                        referenceCode={sepayCheck?.transactions[0]?.referenceCode}
                        transactionDate={sepayCheck?.transactions[0]?.transactionDate}
                        confirmedBy={sepayCheck?.matched ? 'sepay' : 'admin'}
                      />
                    ) : (
                      <p className="flex items-center gap-1.5 font-bold text-[#1E6B43]">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>Shop đã xác nhận thanh toán</span>
                      </p>
                    )}

                    {thread.deliveryChoice ? (
                      <div className="p-2 rounded-lg bg-[#E8F3EC]/70 text-[#18241C] text-[11px] space-y-0.5">
                        <p className="font-semibold">
                          Đã chọn: {thread.deliveryChoice === 'token' ? '1. Gửi Token' : '2. Gửi Gmail'}
                        </p>
                        <p className="font-mono break-all">{thread.deliveryValue}</p>
                      </div>
                    ) : (
                      <>
                        <p className="text-[11px] text-[#526056]">
                          Chọn 1 trong 2 cách nhận acc bên dưới:
                        </p>
                        <div className="grid grid-cols-2 gap-1.5">
                          <button
                            type="button"
                            onClick={() => setDeliveryChoice('token')}
                            className={`py-1.5 px-2 text-[11px] font-semibold rounded-md border cursor-pointer ${
                              deliveryChoice === 'token'
                                ? 'border-[#1E6B43] bg-[#E8F3EC] text-[#145333]'
                                : 'border-[#E2E6DF] bg-white text-[#526056]'
                            }`}
                          >
                            1. Gửi Token
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeliveryChoice('gmail')}
                            className={`py-1.5 px-2 text-[11px] font-semibold rounded-md border cursor-pointer ${
                              deliveryChoice === 'gmail'
                                ? 'border-[#1E6B43] bg-[#E8F3EC] text-[#145333]'
                                : 'border-[#E2E6DF] bg-white text-[#526056]'
                            }`}
                          >
                            2. Gửi Gmail
                          </button>
                        </div>
                        {deliveryChoice === 'gmail' && (
                          <p className="text-[11px] text-[#9A660C] leading-snug">
                            Không cần gửi mật khẩu. Lưu ý gửi Gmail chưa liên kết acc hoặc gắn chung Gmail.
                          </p>
                        )}
                        <input
                          type="text"
                          maxLength={200}
                          value={deliveryValue}
                          onChange={(e) => setDeliveryValue(e.target.value)}
                          placeholder={
                            deliveryChoice === 'token'
                              ? 'Nhập Token cần gửi shop...'
                              : 'example@gmail.com (không gửi mật khẩu)'
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-[#F7F8F5] border border-[#E2E6DF] rounded-md focus:outline-none focus:border-[#1E6B43]"
                        />
                        <button
                          type="button"
                          disabled={submittingDelivery}
                          onClick={() => void handleSubmitDelivery()}
                          className="w-full py-2 text-xs font-semibold text-white bg-[#1E6B43] rounded-md hover:bg-[#175535] disabled:opacity-60 cursor-pointer"
                        >
                          {submittingDelivery
                            ? 'Đang gửi...'
                            : deliveryChoice === 'token'
                            ? 'Gửi Token cho shop'
                            : 'Gửi Gmail cho shop'}
                        </button>
                      </>
                    )}
                  </div>
                )}

                {/* Chat message list */}
                {messages.length === 0 ? (
                  <p className="text-center text-xs text-[#526056] py-6">
                    Xin chào! Gửi tin nhắn nếu bạn cần tư vấn acc hoặc xác nhận đơn hàng.
                  </p>
                ) : (
                  messages.map((msg) => {
                    const isMine = msg.senderRole === 'customer';
                    const isStockReady = msg.type === 'stock_ready';
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <div
                          className={`max-w-[85%] rounded-xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap break-words ${
                            isStockReady
                              ? 'bg-[#E8F3EC] border border-[#1E6B43]/30 text-[#145333] font-medium'
                              : isMine
                              ? 'bg-[#1E6B43] text-white'
                              : 'bg-white border border-[#E2E6DF] text-[#18241C]'
                          }`}
                        >
                          {msg.imageUrl && isSafeDataOrHttpImageUrl(msg.imageUrl) && (
                            <img
                              src={msg.imageUrl}
                              alt="Bill thanh toán"
                              className="w-full max-w-[200px] rounded-lg mb-1.5 border border-black/10 object-cover"
                            />
                          )}
                          <p>{msg.text}</p>
                        </div>
                        <span className="text-[10px] text-[#78857C] mt-0.5 px-1">
                          {isMine ? 'Bạn' : 'Shop Khang'} · {formatTimestamp(msg.createdAt)}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {chatError && (
                <p className="px-3 py-1.5 text-[11px] font-medium text-[#B42318] bg-[#FEF3F2] border-t border-[#FECDCA] shrink-0">
                  {chatError}
                </p>
              )}

              {/* Message input */}
              <form
                onSubmit={(e) => void handleSendText(e)}
                className="p-2.5 bg-white border-t border-[#E2E6DF] flex items-center gap-2 shrink-0"
              >
                <input
                  type="text"
                  maxLength={1000}
                  value={chatText}
                  onChange={(e) => setChatText(e.target.value)}
                  placeholder="Nhập tin nhắn..."
                  className="flex-1 px-3 py-2 text-xs bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                />
                <button
                  type="submit"
                  aria-label="Gửi tin nhắn"
                  disabled={sendingMsg || !chatText.trim()}
                  className="w-9 h-9 rounded-lg bg-[#1E6B43] text-white flex items-center justify-center hover:bg-[#175535] disabled:opacity-50 shrink-0 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          )}
        </div>
      )}

      <button
        type="button"
        aria-label={open ? 'Đóng bong bóng chat' : 'Mở bong bóng chat trực tiếp, Zalo và Facebook'}
        aria-expanded={open}
        onClick={() => onOpenChange(!open)}
        className="relative w-14 h-14 rounded-full bg-[#1E6B43] hover:bg-[#175535] text-white shadow-lg border-2 border-white flex items-center justify-center transition-transform duration-200 hover:scale-105 cursor-pointer"
      >
        {open ? <X className="w-6 h-6" /> : <MessageCircle className="w-6 h-6" />}
        {!open && unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-[#B42318] text-white text-[10px] font-bold flex items-center justify-center border border-white tabular-nums">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>
    </div>
  );
}
