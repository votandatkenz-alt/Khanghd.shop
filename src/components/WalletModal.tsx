import { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Home,
  Lock,
  LogOut,
  Pencil,
  QrCode,
  RefreshCw,
  Wallet,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  createTopupRequest,
  ensureWallet,
  fetchMyTopups,
  fetchMyWalletTransactions,
  updateWalletDisplayName,
} from '../lib/firestoreStore';
import {
  buildVietQrUrl,
  formatTimestamp,
  formatVND,
  generateTopupCode,
  getTopupStatusLabel,
  getWalletTxTypeLabel,
  SHOP_CONTACT,
} from '../lib/format';
import type { ShopSettings, TopupRequest, WalletProfile, WalletTransaction } from '../types/store';
import { AuthPanel } from './AuthModal';
import { SafeImage } from './SafeImage';

interface WalletModalProps {
  open: boolean;
  shopSettings: ShopSettings;
  wallet: WalletProfile | null;
  onWalletChange: (wallet: WalletProfile | null) => void;
  onClose: () => void;
  onNotice?: (message: string) => void;
  onBackHome?: () => void;
}

const PRESET_AMOUNTS = [50_000, 100_000, 200_000, 500_000, 1_000_000];

export function WalletModal({
  open,
  shopSettings,
  wallet,
  onWalletChange,
  onClose,
  onNotice,
  onBackHome,
}: WalletModalProps) {
  const { user, authReady, logout } = useAuth();
  const [tab, setTab] = useState<'deposit' | 'topups' | 'history'>('deposit');
  const [amount, setAmount] = useState<number>(100_000);
  const [activeTopup, setActiveTopup] = useState<TopupRequest | null>(null);
  const [topups, setTopups] = useState<TopupRequest[]>([]);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [savingName, setSavingName] = useState(false);

  const loadWalletData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const profile = await ensureWallet();
      onWalletChange(profile);
      setNameDraft(profile.displayName);
      const [myTopups, myTxs] = await Promise.all([
        fetchMyTopups(user.uid),
        fetchMyWalletTransactions(user.uid),
      ]);
      setTopups(myTopups);
      setTransactions(myTxs);
    } catch {
      setError('Không thể tải thông tin ví lúc này. Vui lòng thử làm mới.');
    } finally {
      setLoading(false);
    }
  }, [user, onWalletChange]);

  useEffect(() => {
    if (open && authReady && user && user.emailVerified) {
      void loadWalletData();
    }
  }, [open, authReady, user, loadWalletData]);

  if (!open) return null;

  const bankAccount = shopSettings.bankAccount.trim() || SHOP_CONTACT.bankAccount;
  const bankName = shopSettings.bankName.trim() || SHOP_CONTACT.bankName;
  const bankHolder = shopSettings.bankHolder.trim() || SHOP_CONTACT.bankHolder;

  const copyText = async (value: string, key: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard may be restricted in iframe
    }
  };

  const handleCreateTopup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!shopSettings.isOpen) {
      setError('Shop đang tạm nghỉ (OFF) — tạm ngừng nạp tiền mới. Bạn vẫn xem được số dư và đơn đã mua.');
      return;
    }
    const minTopupAmount = Math.max(1000, Math.round(shopSettings.minTopupAmount ?? 2000));
    const cleanAmount = Math.round(amount);
    if (Number.isNaN(cleanAmount) || cleanAmount < minTopupAmount) {
      setError(`Số tiền nạp tối thiểu là ${formatVND(minTopupAmount)}.`);
      return;
    }
    if (cleanAmount > 50_000_000) {
      setError('Số tiền nạp mỗi lần tối đa 50.000.000đ.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const topup = await createTopupRequest({
        topupCode: generateTopupCode(),
        amount: cleanAmount,
        customerName: wallet?.displayName || user.displayName || 'Khách hàng',
      });
      setActiveTopup(topup);
      setTopups((prev) => [topup, ...prev]);
      onNotice?.(`Đã tạo lệnh nạp ${formatVND(cleanAmount)} (${topup.transferContent})`);
    } catch {
      setError('Không thể tạo lệnh nạp tiền lúc này. Hãy thử lại sau.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveName = async () => {
    if (!user || !wallet) return;
    if (wallet.displayNameLocked) {
      setError('Tên hiển thị đã được cố định và chỉ được đổi 1 lần duy nhất.');
      setEditingName(false);
      return;
    }
    const trimmed = nameDraft.trim();
    if (trimmed.length < 2) {
      setError('Tên hiển thị cần ít nhất 2 ký tự.');
      return;
    }
    setSavingName(true);
    setError(null);
    try {
      await updateWalletDisplayName(user.uid, trimmed);
      onWalletChange({ ...wallet, displayName: trimmed, displayNameLocked: true });
      setEditingName(false);
      onNotice?.('Đã cập nhật tên hiển thị (đã cố định).');
    } catch {
      setError('Không thể cập nhật tên hiển thị. Lưu ý chỉ được đổi 1 lần duy nhất.');
    } finally {
      setSavingName(false);
    }
  };

  const handleSignOut = async () => {
    setActiveTopup(null);
    setTopups([]);
    setTransactions([]);
    onWalletChange(null);
    await logout();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#18241C]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Tài khoản và ví số dư"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white rounded-2xl border border-[#E2E6DF] max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[#E2E6DF] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#E8F3EC] text-[#1E6B43] flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-bold text-[#18241C] leading-tight">
                Tài khoản &amp; Ví số dư
              </h2>
              {user && <p className="text-xs text-[#526056] truncate">{user.email}</p>}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (onBackHome) onBackHome();
                else onClose();
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#145333] bg-[#E8F3EC] border border-[#1E6B43]/25 rounded-lg hover:bg-[#d8ebdf] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Home className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Trang chủ</span>
            </button>
            {user && (
              <>
                <button
                  type="button"
                  onClick={() => void loadWalletData()}
                  aria-label="Làm mới số dư"
                  className="p-2 text-[#526056] hover:bg-[#EFF2EC] hover:text-[#18241C] rounded-lg cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#526056] border border-[#E2E6DF] rounded-lg hover:text-[#18241C] cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Đăng xuất</span>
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

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {!user || !user.emailVerified ? (
            <div className="py-4 px-2">
              <AuthPanel onSuccess={() => void loadWalletData()} />
            </div>
          ) : (
            <>
              {/* Wallet Balance Card */}
              <div className="bg-[#18241C] text-white rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-white/70 mb-1">Số dư khả dụng</p>
                  <p className="font-price text-3xl font-extrabold tabular-nums tracking-tight">
                    {formatVND(wallet?.balance ?? 0)}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-white/80">
                    {editingName && !wallet?.displayNameLocked ? (
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            maxLength={80}
                            value={nameDraft}
                            onChange={(e) => setNameDraft(e.target.value)}
                            className="px-2 py-1 text-xs rounded bg-white/15 border border-white/25 text-white focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={savingName}
                            onClick={() => void handleSaveName()}
                            className="px-2 py-1 text-xs font-semibold rounded bg-[#1E6B43] text-white cursor-pointer"
                          >
                            Lưu
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingName(false);
                              setNameDraft(wallet?.displayName ?? '');
                            }}
                            className="px-2 py-1 text-xs text-white/75 hover:text-white cursor-pointer"
                          >
                            Huỷ
                          </button>
                        </div>
                        <p className="text-[11px] text-amber-300">
                          Lưu ý: Chỉ được đổi tên hiển thị 1 lần duy nhất.
                        </p>
                      </div>
                    ) : (
                      <>
                        <span>Khách hàng: {wallet?.displayName || user.displayName || 'Bạn'}</span>
                        {wallet?.displayNameLocked ? (
                          <span className="inline-flex items-center gap-1 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-white/75">
                            <Lock className="w-2.5 h-2.5" />
                            Đã cố định
                          </span>
                        ) : (
                          <button
                            type="button"
                            aria-label="Sửa tên hiển thị (1 lần duy nhất)"
                            onClick={() => {
                              setNameDraft(wallet?.displayName ?? user.displayName ?? '');
                              setEditingName(true);
                            }}
                            className="inline-flex items-center gap-1 rounded bg-white/15 px-1.5 py-0.5 text-[10px] text-amber-200 hover:bg-white/25 cursor-pointer"
                          >
                            <Pencil className="w-2.5 h-2.5" />
                            Đổi (1 lần)
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4 sm:border-l sm:border-white/15 sm:pl-5 text-xs">
                  <div>
                    <p className="text-white/65 mb-0.5">Tổng đã nạp</p>
                    <p className="font-mono text-sm font-semibold tabular-nums">
                      {formatVND(wallet?.totalDeposited ?? 0)}
                    </p>
                  </div>
                  <div>
                    <p className="text-white/65 mb-0.5">Đã chi tiêu</p>
                    <p className="font-mono text-sm font-semibold tabular-nums">
                      {formatVND(wallet?.totalSpent ?? 0)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Tabs */}
              <div className="inline-flex flex-wrap p-1 bg-[#EFF2EC] rounded-lg">
                {(
                  [
                    { value: 'deposit', label: `Nạp tiền (${bankName})` },
                    { value: 'topups', label: `Lệnh nạp (${topups.length})` },
                    { value: 'history', label: `Biến động (${transactions.length})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setTab(t.value)}
                    className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      tab === t.value
                        ? 'bg-white text-[#18241C] shadow-xs'
                        : 'text-[#526056] hover:text-[#18241C]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {error && (
                <p className="text-xs font-medium text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg px-3 py-2">
                  {error}
                </p>
              )}

              {loading && !wallet ? (
                <div className="h-40 rounded-xl bg-[#EFF2EC] animate-pulse" />
              ) : tab === 'deposit' ? (
                !shopSettings.isOpen ? (
                  <div className="rounded-2xl border border-[#FCA5A5] bg-[#FEF2F2] p-5 text-center space-y-2">
                    <p className="text-sm font-extrabold text-[#991B1B]">
                      Shop đang tạm nghỉ (OFF)
                    </p>
                    <p className="text-xs text-[#912018] leading-relaxed">
                      Hiện tại tạm ngừng tạo lệnh nạp tiền mới. Bạn vẫn có thể xem số dư, lịch sử biến động ví và các đơn hàng đã mua.
                    </p>
                  </div>
                ) : activeTopup ? (
                  <div className="border border-[#E2E6DF] rounded-2xl p-5 bg-[#F7F8F5] space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#1E6B43]">
                          Lệnh nạp đã tạo · {getTopupStatusLabel(activeTopup.status)}
                        </p>
                        <p className="font-mono text-base font-bold text-[#18241C]">
                          #{activeTopup.topupCode}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTopup(null)}
                        className="px-3 py-1.5 text-xs font-semibold text-[#526056] bg-white border border-[#E2E6DF] rounded-lg hover:text-[#18241C] cursor-pointer"
                      >
                        Tạo lệnh mới
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
                      <div className="sm:col-span-5 qr-keep-white bg-white p-3 rounded-xl border border-[#E2E6DF] flex items-center justify-center">
                        <SafeImage
                          src={buildVietQrUrl({
                            bankAccount,
                            amount: activeTopup.amount,
                            addInfo: activeTopup.transferContent,
                            accountName: bankHolder,
                          })}
                          alt={`Mã QR VietQR nạp tiền ${bankName}`}
                          fallbackLabel="Không tải được QR"
                          className="w-full max-w-[210px] aspect-square object-contain"
                        />
                      </div>

                      <div className="sm:col-span-7 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2 py-2 border-b border-[#E2E6DF]">
                          <span className="text-[#526056]">Ngân hàng</span>
                          <span className="font-semibold text-[#18241C]">{bankName} (Quét mã QR)</span>
                        </div>
                        <div className="flex items-center justify-between gap-2 py-2 border-b border-[#E2E6DF]">
                          <span className="text-[#526056]">Chủ tài khoản</span>
                          <span className="font-semibold text-[#18241C]">{bankHolder}</span>
                        </div>
                        <div className="flex items-center justify-between gap-2 py-2 border-b border-[#E2E6DF]">
                          <span className="text-[#526056]">Số tiền</span>
                          <button
                            type="button"
                            onClick={() => void copyText(String(activeTopup.amount), 'amt')}
                            className="inline-flex items-center gap-1.5 font-mono font-bold text-[#18241C] hover:text-[#1E6B43] cursor-pointer"
                          >
                            <span>{formatVND(activeTopup.amount)}</span>
                            {copiedKey === 'amt' ? (
                              <Check className="w-3.5 h-3.5 text-[#1E6B43]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                        <div className="flex items-center justify-between gap-2 py-2 border-b border-[#E2E6DF]">
                          <span className="text-[#526056]">Nội dung CK</span>
                          <button
                            type="button"
                            onClick={() => void copyText(activeTopup.transferContent, 'memo')}
                            className="inline-flex items-center gap-1.5 font-mono font-bold text-[#1E6B43] cursor-pointer"
                          >
                            <span>{activeTopup.transferContent}</span>
                            {copiedKey === 'memo' ? (
                              <Check className="w-3.5 h-3.5 text-[#1E6B43]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    <p className="text-xs text-[#526056] leading-relaxed bg-white border border-[#E2E6DF] rounded-xl px-4 py-3">
                      Vui lòng chuyển khoản đúng số tiền và nội dung{' '}
                      <span className="font-mono font-semibold text-[#18241C]">
                        {activeTopup.transferContent}
                      </span>
                      . Shop sẽ xác nhận và cộng tiền vào ví trong giờ làm việc ({shopSettings.hours}
                      ). Hỗ trợ nhanh qua Zalo hoặc Facebook của shop.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleCreateTopup} className="space-y-4">
                    <div>
                      <p className="text-xs font-semibold text-[#18241C] mb-2">
                        Chọn nhanh mức nạp
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {PRESET_AMOUNTS.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setAmount(preset)}
                            className={`px-3.5 py-2 font-mono text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                              amount === preset
                                ? 'bg-[#E8F3EC] border-[#1E6B43] text-[#1E6B43]'
                                : 'bg-[#F7F8F5] border-[#E2E6DF] text-[#18241C] hover:border-[#1E6B43]/50'
                            }`}
                          >
                            {formatVND(preset)}
                          </button>
                        ))}
                      </div>
                    </div>

                    <label className="block">
                      <span className="block text-xs font-semibold text-[#18241C] mb-1.5">
                        Số tiền muốn nạp (VNĐ)
                      </span>
                      <input
                        type="number"
                        min={Math.max(1000, Math.round(shopSettings.minTopupAmount ?? 2000))}
                        max={50000000}
                        step={1000}
                        value={amount}
                        onChange={(e) => setAmount(Number(e.target.value) || 0)}
                        className="w-full px-3.5 py-2.5 font-mono text-base font-semibold tabular-nums bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                      />
                      <span className="block text-[11px] text-[#526056] mt-1">
                        Tối thiểu {formatVND(Math.max(1000, Math.round(shopSettings.minTopupAmount ?? 2000)))} · Hệ thống sẽ tạo mã QR {bankName} để bạn quét chuyển khoản nhanh.
                      </span>
                    </label>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full inline-flex items-center justify-center gap-2 py-3 text-sm font-semibold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <QrCode className="w-4 h-4" />
                      <span>
                        {submitting
                          ? 'Đang tạo mã nạp...'
                          : `Tạo mã QR nạp ${formatVND(Math.max(0, amount))}`}
                      </span>
                    </button>
                  </form>
                )
              ) : tab === 'topups' ? (
                topups.length === 0 ? (
                  <p className="py-8 text-center text-sm text-[#526056]">
                    Bạn chưa tạo lệnh nạp tiền nào.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {topups.map((t) => (
                      <li
                        key={t.id}
                        className="p-4 rounded-xl border border-[#E2E6DF] bg-[#F7F8F5]/60 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div>
                          <div className="flex items-center gap-2 text-xs text-[#526056]">
                            <span className="font-mono font-semibold text-[#18241C]">
                              #{t.topupCode}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{formatTimestamp(t.createdAt)}</span>
                          </div>
                          <p className="text-xs text-[#526056] mt-1">
                            Nội dung CK:{' '}
                            <span className="font-mono font-semibold text-[#18241C]">
                              {t.transferContent}
                            </span>
                          </p>
                          {t.adminNote && (
                            <p className="text-xs text-[#1E6B43] mt-1">Ghi chú: {t.adminNote}</p>
                          )}
                        </div>
                        <div className="text-right">
                          <p className="font-mono text-sm font-bold text-[#18241C] tabular-nums">
                            +{formatVND(t.amount)}
                          </p>
                          <p
                            className={`text-xs font-semibold mt-0.5 ${
                              t.status === 'approved'
                                ? 'text-[#1E6B43]'
                                : t.status === 'rejected'
                                ? 'text-[#B42318]'
                                : 'text-[#9A660C]'
                            }`}
                          >
                            {getTopupStatusLabel(t.status)}
                          </p>
                          {t.status === 'pending' && (
                            <button
                              type="button"
                              onClick={() => {
                                setActiveTopup(t);
                                setTab('deposit');
                              }}
                              className="mt-1 text-[11px] font-semibold text-[#1E6B43] hover:underline cursor-pointer"
                            >
                              Xem lại QR
                            </button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )
              ) : transactions.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#526056]">
                  Chưa có biến động số dư nào.
                </p>
              ) : (
                <ul className="divide-y divide-[#EFF2EC] border border-[#E2E6DF] rounded-xl overflow-hidden">
                  {transactions.map((tx) => {
                    const isCredit = tx.type === 'deposit' || tx.type === 'refund';
                    return (
                      <li key={tx.id} className="p-4 flex items-center justify-between gap-3 bg-white">
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#18241C] truncate">{tx.note}</p>
                          <p className="text-xs text-[#526056] mt-0.5">
                            {getWalletTxTypeLabel(tx.type)} · {formatTimestamp(tx.createdAt)}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p
                            className={`font-mono text-sm font-bold tabular-nums ${
                              isCredit ? 'text-[#1E6B43]' : 'text-[#18241C]'
                            }`}
                          >
                            {isCredit ? '+' : '-'}
                            {formatVND(tx.amount)}
                          </p>
                          <p className="font-mono text-[11px] text-[#526056] tabular-nums">
                            Còn {formatVND(tx.balanceAfter)}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
