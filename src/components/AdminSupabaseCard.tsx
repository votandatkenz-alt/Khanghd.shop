import { useCallback, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Database,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react';
import { auth, db } from '../lib/firebase';
import { ADMIN_EMAIL, toFarmTagKey } from '../lib/format';
import {
  fetchAccounts,
  fetchAllOrdersForAdmin,
  fetchServicePackages,
  fetchShopSettings,
  fetchSiteImages,
} from '../lib/firestoreStore';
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
    const user = auth.currentUser;
    if (!user) {
      setErrorMsg('Vui lòng đăng nhập lại tài khoản quản trị.');
      return;
    }
    setChecking(true);
    setErrorMsg(null);
    try {
      const token = await user.getIdToken();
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
    const user = auth.currentUser;
    if (!user) {
      setErrorMsg('Vui lòng đăng nhập lại tài khoản quản trị.');
      return;
    }
    setLoadingUsers(true);
    setErrorMsg(null);
    try {
      const token = await user.getIdToken();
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
    const user = auth.currentUser;
    if (!user) return;
    setErrorMsg(null);
    const token = await user.getIdToken();
    const res = await adminDeleteSupabaseUser(token, target.id);
    if (!res.ok) {
      setErrorMsg(res.error || 'Không xóa được tài khoản.');
      return;
    }
    setSbUsers((prev) => (prev ? prev.filter((u) => u.id !== target.id) : null));
    setStatusMsg(`Đã xóa tài khoản khách ${target.email}.`);
    await checkHealth();
  };

  const syncCleanDataToSupabase = async (token: string): Promise<string[]> => {
    const [accounts, services, settings, siteImages, orders] = await Promise.all([
      fetchAccounts(),
      fetchServicePackages(),
      fetchShopSettings(),
      fetchSiteImages(),
      fetchAllOrdersForAdmin(),
    ]);

    // orderLookups & activeFarmTags forbid collection list queries (allow list: if false)
    // in firestore.rules, so fetch individual docs by key using allowed getDoc calls.
    const lookupByCode = new Map<string, Record<string, unknown>>();
    const uniqueOrderCodes = Array.from(
      new Set(
        orders
          .map((o) => String(o.orderCode || '').trim().toUpperCase().replace(/^#+/, ''))
          .filter((code) => /^[A-Za-z0-9_-]{1,128}$/.test(code))
      )
    );
    for (let i = 0; i < uniqueOrderCodes.length; i += 20) {
      const slice = uniqueOrderCodes.slice(i, i + 20);
      await Promise.all(
        slice.map(async (code) => {
          try {
            const snap = await getDoc(doc(db, 'orderLookups', code));
            if (snap.exists()) {
              lookupByCode.set(code, snap.data() as Record<string, unknown>);
            }
          } catch {
            // Skip unreadable lookup doc without aborting sync
          }
        })
      );
    }

    const mergedOrders = orders.map((o) => {
      const cleanCode = String(o.orderCode || '').trim().toUpperCase().replace(/^#+/, '');
      const lk = lookupByCode.get(cleanCode);
      return {
        ...o,
        sourceType: o.note?.includes('bên ngoài') ? 'guest_external' : 'registered',
        createdByAdmin: Boolean(o.note?.includes('bên ngoài')),
        startDateText: typeof lk?.startDateText === 'string' ? lk.startDateText : '',
        endDateText: typeof lk?.endDateText === 'string' ? lk.endDateText : '',
        totalDays: typeof lk?.totalDays === 'number' ? lk.totalDays : 0,
      };
    });

    const uniqueTagKeys = Array.from(
      new Set(
        orders
          .flatMap((o) => String(o.farmTag || '').split(/[,;\s]+/))
          .map((part) => toFarmTagKey(part))
          .filter((k) => /^[A-Z0-9]{3,24}$/.test(k))
      )
    );
    const tagRows: Array<Record<string, unknown>> = [];
    for (let i = 0; i < uniqueTagKeys.length; i += 20) {
      const slice = uniqueTagKeys.slice(i, i + 20);
      await Promise.all(
        slice.map(async (tagKey) => {
          try {
            const snap = await getDoc(doc(db, 'activeFarmTags', tagKey));
            if (snap.exists()) {
              tagRows.push({ tagKey: snap.id, ...snap.data() });
            }
          } catch {
            // Skip unreadable tag doc without aborting sync
          }
        })
      );
    }

    const siteImageRows = Object.entries(siteImages)
      .filter(([, url]) => typeof url === 'string' && url.trim().length > 0)
      .map(([imageKey, imageUrl]) => ({ imageKey, imageUrl }));

    const steps: Array<[string, string, unknown[]]> = [
      ['accounts', 'Acc kho', accounts],
      ['services', 'Gói dịch vụ', services],
      ['shop_settings', 'Cài đặt shop', settings ? [{ ...settings, walletPaymentEnabled: false }] : []],
      ['site_images', 'Ảnh giao diện', siteImageRows],
      ['orders', 'Đơn hàng', mergedOrders],
      ['active_farm_tags', 'Tag theo dõi', tagRows],
    ];

    const summaryParts: string[] = [];
    for (const [table, label, rows] of steps) {
      setStatusMsg(`Đang đồng bộ ${label} (${rows.length})...`);
      const synced = await postSyncBatch(token, table, rows);
      if (synced > 0) {
        summaryParts.push(`${label}: ${synced}`);
      }
    }
    return summaryParts;
  };

  const runFullSync = async () => {
    const user = auth.currentUser;
    if (!user) {
      setErrorMsg('Vui lòng đăng nhập lại tài khoản quản trị.');
      return;
    }
    setSyncing(true);
    setErrorMsg(null);
    setStatusMsg('Đang đọc dữ liệu sạch từ Firestore...');
    try {
      const token = await user.getIdToken();
      const summaryParts = await syncCleanDataToSupabase(token);
      setStatusMsg(
        summaryParts.length > 0
          ? `Đồng bộ hoàn tất! ${summaryParts.join(' · ')}`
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
    const user = auth.currentUser;
    if (!user) {
      setErrorMsg('Vui lòng đăng nhập lại tài khoản quản trị.');
      return;
    }
    if (confirmText.trim().toUpperCase() !== 'XAC NHAN') {
      setErrorMsg('Vui lòng nhập chính xác "XAC NHAN" để thực hiện xóa tài khoản khách.');
      return;
    }
    setResetting(true);
    setErrorMsg(null);
    setStatusMsg('Đang xóa tài khoản khách trên Supabase (giữ nguyên Admin)...');
    try {
      const token = await user.getIdToken();

      // 1) Reset customer accounts & legacy wallet/topup tables on Supabase
      const resetRes = await adminResetSupabaseCustomers(token, 'XAC NHAN');
      if (!resetRes.ok) {
        throw new Error(resetRes.error || 'Không thể đặt lại tài khoản trên Supabase.');
      }

      // 2) Re-sync clean catalog & orders to Supabase (legacy Firestore wallet/topup
      // collections are immutable per firestore.rules so client SDK cannot delete them)
      setStatusMsg('Đang đồng bộ lại Acc kho, Dịch vụ & Đơn hàng sang Supabase...');
      const summaryParts = await syncCleanDataToSupabase(token);
      setConfirmResetOpen(false);
      setConfirmText('');
      setStatusMsg(
        `Đã đặt lại xong! Xóa ${resetRes.deletedCustomerAccounts ?? 0} tài khoản khách Supabase (giữ nguyên Admin). Đồng bộ: ${summaryParts.join(' · ') || 'OK'}.`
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
          <span>Supabase: Tài khoản &amp; Đơn hàng</span>
        </p>
        <p className="text-xs text-[#526056] mt-0.5 leading-relaxed">
          Hệ thống đã bỏ tích hợp nạp tiền/ví. Tài khoản khách và đơn hàng mới được lưu trên
          Supabase PostgreSQL; tài khoản Quản trị viên (<strong>{ADMIN_EMAIL}</strong>) luôn được
          giữ nguyên.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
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
          onClick={() => void runFullSync()}
          disabled={syncing || checking || resetting}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] disabled:opacity-60 cursor-pointer"
        >
          <CloudUpload className="w-3.5 h-3.5" />
          <span>{syncing ? 'Đang đồng bộ...' : 'Đồng bộ Acc, Dịch vụ & Đơn'}</span>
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
          <span>Xóa TK khách (giữ Admin) &amp; Đồng bộ lại</span>
        </button>
      </div>

      {confirmResetOpen && (
        <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] p-3.5 space-y-2.5 text-xs">
          <p className="font-bold text-[#991B1B] flex items-start gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Thao tác này sẽ xóa toàn bộ tài khoản khách trên Supabase (chỉ giữ vai trò Admin{' '}
              {ADMIN_EMAIL}), dọn dữ liệu ví/nạp tiền cũ và đồng bộ lại Acc, Dịch vụ &amp; Đơn hàng.
            </span>
          </p>
          <p className="text-[#7F1D1D] leading-relaxed">
            Lưu ý: Nếu muốn xóa luôn user khách cũ trong Firebase Auth, bạn vào{' '}
            <strong>Firebase Console → Authentication → Users</strong> rồi xóa thủ công (chừa{' '}
            {ADMIN_EMAIL}).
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
              {resetting ? 'Đang xử lý...' : 'Xác nhận xóa & đồng bộ lại'}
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
              <span>Tài khoản: <strong>{health.counts.user_accounts ?? 0}</strong></span>
              <span>Tag theo dõi: <strong>{health.counts.active_farm_tags ?? 0}</strong></span>
            </div>
          )}
        </div>
      )}

      {sbUsers && (
        <div className="rounded-xl border border-[#DCE7DF] bg-white p-3 space-y-2 text-xs">
          <p className="font-bold text-[#18241C]">
            Danh sách tài khoản trên Supabase ({sbUsers.length})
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
