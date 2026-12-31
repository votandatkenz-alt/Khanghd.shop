import { useCallback, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Database,
  Download,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react';
import { auth as fbAuth } from '../lib/firebase';
import {
  downloadBackupJson,
  readAllFirestoreDataForMigration,
} from '../lib/firestoreBackup';
import { ADMIN_EMAIL } from '../lib/format';
import { getSupabaseAccessToken } from '../lib/supabaseSdk';
import {
  adminDeleteSupabaseUser,
  adminFetchSupabaseUsers,
  adminResetSupabaseCustomers,
  type SupabaseCustomerUser,
} from '../lib/supabaseClient';

interface HealthResult {
  configured: boolean;
  reachable: boolean;
  host: string;
  counts: Record<string, number>;
  message: string;
}

const CHUNK_SIZE = 25;

async function getBestAdminToken(): Promise<string | null> {
  const sbToken = await getSupabaseAccessToken();
  if (sbToken) return sbToken;
  return (await fbAuth.currentUser?.getIdToken().catch(() => null)) ?? null;
}

async function postSyncBatch(token: string, table: string, rows: unknown[]): Promise<number> {
  if (rows.length === 0) return 0;
  let total = 0;
  for (let i = 0; i < rows.length; i += CHUNK_SIZE) {
    const chunk = rows.slice(i, i + CHUNK_SIZE);
    const resp = await fetch('/api/supabase/sync', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ table, rows: chunk }),
    });
    const data = (await resp.json().catch(() => ({}))) as { synced?: number; error?: string };
    if (!resp.ok) {
      throw new Error(data.error || `Đồng bộ bảng ${table} thất bại (HTTP ${resp.status})`);
    }
    total += data.synced ?? chunk.length;
  }
  return total;
}

export function AdminSupabaseCard() {
  const [checking, setChecking] = useState(false);
  const [backingUp, setBackingUp] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [health, setHealth] = useState<HealthResult | null>(null);
  const [sbUsers, setSbUsers] = useState<SupabaseCustomerUser[] | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const checkHealth = useCallback(async () => {
    const token = await getBestAdminToken();
    if (!token) {
      setErrorMsg('Vui lòng đăng nhập lại tài khoản quản trị.');
      return;
    }
    setChecking(true);
    setErrorMsg(null);
    try {
      const resp = await fetch('/api/supabase/health', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setHealth(null);
        setErrorMsg(
          'API kiểm tra Supabase chỉ chạy trên bản Vercel đã deploy (có biến môi trường Supabase).'
        );
        return;
      }
      const data = (await resp.json()) as HealthResult & { error?: string };
      if (!resp.ok) {
        setErrorMsg(data.error || 'Không thể kiểm tra kết nối Supabase.');
        return;
      }
      setHealth(data);
    } catch {
      setErrorMsg('Không thể gọi API kiểm tra Supabase lúc này.');
    } finally {
      setChecking(false);
    }
  }, []);

  const loadSupabaseUsers = useCallback(async () => {
    const token = await getBestAdminToken();
    if (!token) {
      setErrorMsg('Vui lòng đăng nhập lại tài khoản quản trị.');
      return;
    }
    setLoadingUsers(true);
    setErrorMsg(null);
    try {
      const res = await adminFetchSupabaseUsers(token);
      if (res.error) {
        setErrorMsg(res.error);
      } else {
        setSbUsers(res.accounts);
      }
    } finally {
      setLoadingUsers(false);
    }
  }, []);

  const handleDeleteUser = async (target: SupabaseCustomerUser) => {
    if (target.role === 'admin' || target.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
      setErrorMsg('Không thể xóa tài khoản quản trị viên (Admin).');
      return;
    }
    const token = await getBestAdminToken();
    if (!token) return;
    setErrorMsg(null);
    const res = await adminDeleteSupabaseUser(token, target.id);
    if (!res.ok) {
      setErrorMsg(res.error || 'Không xóa được tài khoản.');
      return;
    }
    setSbUsers((prev) => (prev ? prev.filter((u) => u.id !== target.id) : null));
    setStatusMsg(`Đã xóa tài khoản khách ${target.email}.`);
    await checkHealth();
  };

  const handleExportBackup = async () => {
    setBackingUp(true);
    setErrorMsg(null);
    setStatusMsg('Đang xuất toàn bộ dữ liệu Firestore để sao lưu an toàn...');
    try {
      const backup = await readAllFirestoreDataForMigration();
      downloadBackupJson(backup);
      const summary = Object.entries(backup.counts)
        .filter(([, n]) => n > 0)
        .map(([k, n]) => `${k}: ${n}`)
        .join(' · ');
      setStatusMsg(`Đã tải file sao lưu JSON! (${summary || '0 bản ghi'}). Dữ liệu Firestore vẫn được giữ nguyên.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Không thể sao lưu Firestore lúc này. Hãy đảm bảo bạn đang đăng nhập email quản trị.'
      );
    } finally {
      setBackingUp(false);
    }
  };

  const syncAllDataToSupabase = async (token: string): Promise<string[]> => {
    const backup = await readAllFirestoreDataForMigration();
    const steps: Array<[string, string, unknown[]]> = [
      ['accounts', 'Acc kho', backup.data.accounts],
      ['services', 'Gói dịch vụ', backup.data.services],
      ['shop_settings', 'Cài đặt shop', backup.data.shop_settings],
      ['site_images', 'Ảnh giao diện', backup.data.site_images],
      ['orders', 'Đơn hàng', backup.data.orders],
      ['active_farm_tags', 'Tag theo dõi', backup.data.active_farm_tags],
      ['chat_threads', 'Hội thoại tin nhắn', backup.data.chat_threads],
      ['chat_messages', 'Tin nhắn chi tiết', backup.data.chat_messages],
    ];

    const summaryParts: string[] = [];
    for (const [table, label, rows] of steps) {
      if (rows.length === 0) continue;
      setStatusMsg(`Đang chuyển ${label} (${rows.length}) sang Supabase...`);
      const synced = await postSyncBatch(token, table, rows);
      if (synced > 0) {
        summaryParts.push(`${label}: ${synced}`);
      }
    }
    return summaryParts;
  };

  const runFullSync = async () => {
    const token = await getBestAdminToken();
    if (!token) {
      setErrorMsg('Vui lòng đăng nhập lại tài khoản quản trị.');
      return;
    }
    setSyncing(true);
    setErrorMsg(null);
    setStatusMsg('Đang đọc dữ liệu từ Firestore (không xoá dữ liệu gốc)...');
    try {
      const summaryParts = await syncAllDataToSupabase(token);
      setStatusMsg(
        summaryParts.length > 0
          ? `Chuyển đổi hoàn tất! ${summaryParts.join(' · ')}. Dữ liệu Firestore gốc vẫn được giữ nguyên an toàn.`
          : 'Đồng bộ xong (chưa có dữ liệu mới).'
      );
      await checkHealth();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Đồng bộ sang Supabase chưa thành công.');
    } finally {
      setSyncing(false);
    }
  };

  const runResetCustomersAndResync = async () => {
    const token = await getBestAdminToken();
    if (!token) {
      setErrorMsg('Vui lòng đăng nhập lại tài khoản quản trị.');
      return;
    }
    if (confirmText.trim().toUpperCase() !== 'XAC NHAN') {
      setErrorMsg('Vui lòng nhập chính xác "XAC NHAN" để thực hiện.');
      return;
    }
    setResetting(true);
    setErrorMsg(null);
    setStatusMsg('Đang xóa tài khoản khách cũ trên Supabase (giữ nguyên Admin)...');
    try {
      const resetRes = await adminResetSupabaseCustomers(token, 'XAC NHAN');
      if (!resetRes.ok) {
        throw new Error(resetRes.error || 'Không thể đặt lại tài khoản trên Supabase.');
      }
      setStatusMsg('Đang đồng bộ lại toàn bộ dữ liệu sang Supabase...');
      const summaryParts = await syncAllDataToSupabase(token);
      setConfirmResetOpen(false);
      setConfirmText('');
      setStatusMsg(
        `Hoàn tất! Xóa ${resetRes.deletedCustomerAccounts ?? 0} tài khoản khách cũ (giữ Admin). Đồng bộ: ${summaryParts.join(' · ') || 'OK'}.`
      );
      await Promise.all([checkHealth(), loadSupabaseUsers()]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Đặt lại đồng bộ thất bại.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="mt-6 max-w-2xl rounded-xl border border-[#86EFAC] bg-[#F0FDF4]/60 p-4 sm:p-5 space-y-4">
      <div>
        <p className="text-sm font-bold text-[#14532D] inline-flex items-center gap-1.5">
          <Database className="w-4 h-4 text-[#16A34A]" />
          <span>Supabase: Sao lưu &amp; Chuyển dữ liệu từ Firestore</span>
        </p>
        <p className="text-xs text-[#526056] mt-0.5 leading-relaxed">
          Toàn bộ trang web đã chuyển sang chạy trên <strong>Supabase (Auth + Database + Storage + Realtime)</strong>.
          Dùng nút <strong>Sao lưu JSON</strong> trước khi chuyển dữ liệu; Firestore gốc luôn được giữ nguyên an toàn.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void handleExportBackup()}
          disabled={backingUp || syncing || resetting}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#1D4E89] bg-[#EFF6FF] border border-[#93C5FD] rounded-lg hover:bg-[#DBEAFE] disabled:opacity-60 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{backingUp ? 'Đang xuất...' : '1. Sao lưu Firestore (.json)'}</span>
        </button>

        <button
          type="button"
          onClick={() => void runFullSync()}
          disabled={syncing || backingUp || checking || resetting}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] disabled:opacity-60 cursor-pointer"
        >
          <CloudUpload className="w-3.5 h-3.5" />
          <span>{syncing ? 'Đang chuyển...' : '2. Chuyển toàn bộ sang Supabase'}</span>
        </button>

        <button
          type="button"
          onClick={() => void checkHealth()}
          disabled={checking || syncing || resetting}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#18241C] bg-white border border-[#E2E6DF] rounded-lg hover:bg-[#F7F8F5] disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
          <span>{checking ? 'Đang kiểm tra...' : 'Kiểm tra kết nối'}</span>
        </button>

        <button
          type="button"
          onClick={() => void loadSupabaseUsers()}
          disabled={loadingUsers || resetting}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1D4E89] bg-white border border-[#BFDBFE] rounded-lg hover:bg-[#EFF6FF] disabled:opacity-60 cursor-pointer"
        >
          <Users className="w-3.5 h-3.5" />
          <span>{loadingUsers ? 'Đang tải...' : 'Xem tài khoản khách'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setConfirmResetOpen((prev) => !prev);
            setConfirmText('');
            setErrorMsg(null);
          }}
          disabled={resetting || syncing}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#991B1B] bg-[#FEF2F2] border border-[#FCA5A5] rounded-lg hover:bg-[#FEE2E2] disabled:opacity-60 cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Dọn TK khách cũ &amp; Đồng bộ lại</span>
        </button>
      </div>

      {confirmResetOpen && (
        <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-3.5 space-y-2.5 text-xs">
          <p className="font-bold text-[#991B1B] flex items-start gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Thao tác này chỉ xóa tài khoản khách legacy trong bảng user_accounts của Supabase (giữ Admin {ADMIN_EMAIL}) và đồng bộ lại toàn bộ dữ liệu từ Firestore.
            </span>
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder='Nhập "XAC NHAN"'
              className="px-3 py-1.5 rounded-lg bg-white border border-[#FCA5A5] font-mono text-xs text-[#18241C] focus:outline-none focus:border-[#DC2626]"
            />
            <button
              type="button"
              disabled={resetting || confirmText.trim().toUpperCase() !== 'XAC NHAN'}
              onClick={() => void runResetCustomersAndResync()}
              className="px-4 py-1.5 rounded-lg bg-[#DC2626] text-white font-bold hover:bg-[#B91C1C] disabled:opacity-50 cursor-pointer"
            >
              {resetting ? 'Đang xử lý...' : 'Xác nhận'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmResetOpen(false)}
              className="px-3 py-1.5 rounded-lg bg-white border border-[#E2E6DF] text-[#526056] font-semibold cursor-pointer"
            >
              Hủy
            </button>
          </div>
        </div>
      )}

      {health && (
        <div
          className={`rounded-lg border px-3 py-2.5 text-xs space-y-1.5 ${
            health.reachable
              ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
              : 'border-amber-300 bg-amber-50 text-amber-950'
          }`}
        >
          <p className="font-bold flex items-center gap-1.5">
            {health.reachable ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            )}
            <span>{health.message}</span>
          </p>
          {health.host && (
            <p className="text-[11px] opacity-85 font-mono">Máy chủ: {health.host}</p>
          )}
          {health.reachable && (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 pt-1 text-[11px]">
              <span>Acc kho: <strong>{health.counts.accounts ?? 0}</strong></span>
              <span>Dịch vụ: <strong>{health.counts.services ?? 0}</strong></span>
              <span>Đơn hàng: <strong>{health.counts.orders ?? 0}</strong></span>
              <span>Hội thoại: <strong>{health.counts.chat_threads ?? 0}</strong></span>
              <span>Hồ sơ Auth: <strong>{health.counts.profiles ?? 0}</strong></span>
              <span>Tag theo dõi: <strong>{health.counts.active_farm_tags ?? 0}</strong></span>
            </div>
          )}
        </div>
      )}

      {sbUsers && (
        <div className="rounded-xl border border-[#DCE7DF] bg-white p-3 space-y-2 text-xs">
          <p className="font-bold text-[#18241C]">
            Danh sách tài khoản legacy ({sbUsers.length})
          </p>
          {sbUsers.length === 0 ? (
            <p className="text-[#526056]">Chưa có tài khoản nào.</p>
          ) : (
            <ul className="divide-y divide-[#EFF2EC] max-h-56 overflow-y-auto">
              {sbUsers.map((u) => (
                <li key={u.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#18241C] truncate">
                      {u.displayName || '(Chưa đặt tên)'}{' '}
                      <span
                        className={`ml-1 text-[10px] font-bold ${
                          u.role === 'admin' ? 'text-[#1E6B43]' : 'text-[#526056]'
                        }`}
                      >
                        {u.role === 'admin' ? '· ADMIN' : '· Khách'}
                      </span>
                    </p>
                    <p className="text-[11px] text-[#526056] truncate">{u.email}</p>
                  </div>
                  {u.role !== 'admin' && u.email.toLowerCase() !== ADMIN_EMAIL.toLowerCase() && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteUser(u)}
                      className="px-2.5 py-1 rounded-md border border-[#FCA5A5] text-[#B42318] text-[11px] font-semibold hover:bg-[#FEF2F2] shrink-0 cursor-pointer"
                    >
                      Xóa
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {statusMsg && (
        <p className="text-xs font-semibold text-[#14532D] bg-white border border-emerald-200 rounded-lg px-3 py-2">
          {statusMsg}
        </p>
      )}

      {errorMsg && (
        <p className="text-xs font-semibold text-[#991B1B] bg-[#FEF2F2] border border-[#FCA5A5] rounded-lg px-3 py-2">
          {errorMsg}
        </p>
      )}
    </div>
  );
}
