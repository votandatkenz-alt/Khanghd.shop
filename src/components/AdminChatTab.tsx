import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCircle2, MessageCircle, Send } from 'lucide-react';
import {
  adminConfirmOrderPayment,
  adminNotifyStockReady,
  markChatRead,
  sendChatMessage,
  subscribeChatMessages,
} from '../lib/firestoreStore';
import { formatTimestamp } from '../lib/format';
import { isSafeDataOrHttpImageUrl } from '../lib/image';
import type { ChatMessage, ChatThread } from '../types/store';

interface AdminChatTabProps {
  threads: ChatThread[];
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function AdminChatTab({ threads, onNotice, onError }: AdminChatTabProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [confirmingPayment, setConfirmingPayment] = useState(false);
  const [notifyingStock, setNotifyingStock] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);

  const selectedThread = threads.find((t) => t.id === selectedId) ?? threads[0] ?? null;

  useEffect(() => {
    if (!selectedId && threads.length > 0) {
      setSelectedId(threads[0].id);
    }
  }, [selectedId, threads]);

  useEffect(() => {
    if (!selectedThread) {
      setMessages([]);
      return;
    }
    let active = true;
    const unsub = subscribeChatMessages(
      selectedThread.id,
      (list) => {
        if (active) setMessages(list);
      },
      () => {
        if (active) onError('Không thể tải tin nhắn của khách hàng.');
      }
    );
    if (selectedThread.unreadForAdmin > 0) {
      void markChatRead(selectedThread.id, 'admin');
    }
    return () => {
      active = false;
      unsub();
    };
  }, [selectedThread?.id, selectedThread?.unreadForAdmin]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedThread || !replyText.trim()) return;
    setSending(true);
    try {
      await sendChatMessage({
        threadId: selectedThread.id,
        senderRole: 'admin',
        text: replyText.trim(),
      });
      setReplyText('');
    } catch {
      onError('Không gửi được phản hồi.');
    } finally {
      setSending(false);
    }
  };

  const handleConfirmPayment = async () => {
    if (!selectedThread) return;
    setConfirmingPayment(true);
    try {
      await adminConfirmOrderPayment(selectedThread.id, selectedThread.activeOrderCode);
      onNotice('Đã xác nhận thanh toán và mở khóa 2 lựa chọn Gửi Token / Gửi Gmail cho khách.');
    } catch {
      onError('Không thể xác nhận thanh toán lúc này.');
    } finally {
      setConfirmingPayment(false);
    }
  };

  const handleNotifyStockReady = async () => {
    if (!selectedThread) return;
    setNotifyingStock(true);
    try {
      await adminNotifyStockReady(selectedThread.id, selectedThread.activeOrderCode);
      onNotice('Đã gửi thông báo "Đã có acc kho trống" tới tin nhắn của khách.');
    } catch {
      onError('Không thể gửi thông báo có acc.');
    } finally {
      setNotifyingStock(false);
    }
  };

  if (threads.length === 0) {
    return (
      <div className="py-12 text-center text-sm text-[#526056] space-y-2">
        <MessageCircle className="w-8 h-8 mx-auto text-[#78857C]" />
        <p>Chưa có cuộc trò chuyện nào từ khách hàng.</p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-12 border border-[#E2E6DF] rounded-xl overflow-hidden min-h-[480px] max-h-[62vh]">
      {/* Thread list */}
      <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-[#E2E6DF] bg-[#F7F8F5] overflow-y-auto">
        {threads.map((t) => {
          const isActive = selectedThread?.id === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSelectedId(t.id)}
              className={`w-full text-left px-4 py-3 border-b border-[#E2E6DF] transition-colors cursor-pointer ${
                isActive ? 'bg-white' : 'hover:bg-white/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#18241C] truncate">{t.customerName}</p>
                {t.unreadForAdmin > 0 && (
                  <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#B42318] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {t.unreadForAdmin}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#526056] truncate mt-0.5">{t.customerEmail}</p>
              {t.activeOrderCode && (
                <p className="text-[11px] font-mono text-[#1E6B43] font-semibold mt-1">
                  #{t.activeOrderCode}
                  {t.orderKind === 'kho_trong' ? ' · Kho trống' : t.orderKind === 'kho_co_do' ? ' · Kho có đồ' : ''}
                </p>
              )}
              <p className="text-[11px] text-[#6A756D] truncate mt-0.5">
                {t.lastMessage || 'Chưa có nội dung'}
              </p>
            </button>
          );
        })}
      </div>

      {/* Selected thread conversation */}
      <div className="md:col-span-8 flex flex-col bg-white min-h-0">
        {selectedThread && (
          <>
            <div className="px-4 py-3 border-b border-[#E2E6DF] flex flex-wrap items-center justify-between gap-2 bg-[#F7F8F5]/70">
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#18241C] truncate">
                  {selectedThread.customerName}{' '}
                  <span className="text-xs font-normal text-[#526056]">
                    ({selectedThread.customerEmail})
                  </span>
                </p>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#526056] mt-0.5">
                  {selectedThread.activeOrderCode && (
                    <span className="font-mono font-semibold text-[#18241C]">
                      Đơn #{selectedThread.activeOrderCode}
                    </span>
                  )}
                  <span className={selectedThread.paymentConfirmed ? 'text-[#1E6B43] font-semibold' : 'text-[#9A660C] font-semibold'}>
                    {selectedThread.paymentConfirmed
                      ? 'Đã xác nhận thanh toán'
                      : selectedThread.billSubmitted
                      ? 'Khách đã gửi bill · chờ xác nhận'
                      : 'Chưa xác nhận thanh toán'}
                  </span>
                  {selectedThread.deliveryChoice && (
                    <span className="font-mono font-semibold text-[#18241C]">
                      · {selectedThread.deliveryChoice === 'token' ? 'Token' : 'Gmail'}: {selectedThread.deliveryValue}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!selectedThread.paymentConfirmed && (
                  <button
                    type="button"
                    disabled={confirmingPayment}
                    onClick={() => void handleConfirmPayment()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{confirmingPayment ? 'Đang duyệt...' : 'Xác nhận đã thanh toán'}</span>
                  </button>
                )}
                {selectedThread.orderKind === 'kho_trong' && !selectedThread.stockReadyNotified && (
                  <button
                    type="button"
                    disabled={notifyingStock}
                    onClick={() => void handleNotifyStockReady()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#7A4F01] bg-[#FEF6E7] border border-[#F5D08A] rounded-lg hover:bg-[#fdeccb] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>{notifyingStock ? 'Đang gửi...' : 'Thông báo đã có acc'}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-[#F7F8F5]">
              {messages.map((msg) => {
                const isAdminMsg = msg.senderRole === 'admin';
                return (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${isAdminMsg ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[82%] rounded-xl px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap break-words ${
                        msg.type === 'stock_ready'
                          ? 'bg-[#E8F3EC] border border-[#1E6B43]/30 text-[#145333] font-medium'
                          : isAdminMsg
                          ? 'bg-[#18241C] text-white'
                          : msg.type === 'payment_bill'
                          ? 'bg-[#FEF6E7] border border-[#F5D08A] text-[#18241C]'
                          : 'bg-white border border-[#E2E6DF] text-[#18241C]'
                      }`}
                    >
                      {msg.imageUrl && isSafeDataOrHttpImageUrl(msg.imageUrl) && (
                        <img
                          src={msg.imageUrl}
                          alt="Bill thanh toán khách gửi"
                          className="w-full max-w-[260px] rounded-lg mb-1.5 border border-black/10 object-cover"
                        />
                      )}
                      <p>{msg.text}</p>
                    </div>
                    <span className="text-[10px] text-[#78857C] mt-0.5 px-1">
                      {isAdminMsg ? 'Shop Khang' : selectedThread.customerName} · {formatTimestamp(msg.createdAt)}
                    </span>
                  </div>
                );
              })}
              <div ref={endRef} />
            </div>

            <form
              onSubmit={(e) => void handleSendReply(e)}
              className="p-3 border-t border-[#E2E6DF] bg-white flex items-center gap-2"
            >
              <input
                type="text"
                maxLength={1000}
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="Trả lời khách hàng..."
                className="flex-1 px-3 py-2 text-xs bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
              />
              <button
                type="submit"
                disabled={sending || !replyText.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Gửi</span>
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
