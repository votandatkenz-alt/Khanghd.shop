import { useCallback, useState } from 'react';
import { collection, getDocs, limit, query } from 'firebase/firestore';
import { CheckCircle2, CloudUpload, Database, RefreshCw, AlertTriangle } from 'lucide-react';
import { auth, db } from '../lib/firebase';
import {
  fetchAccounts,
  fetchAllOrdersForAdmin,
  fetchAllTopupsForAdmin,
  fetchAllWalletsForAdmin,
  fetchServicePackages,
  fetchShopSettings,
  fetchSiteImages,
} from '../lib/firestoreStore';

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
  const [health, setHealth] = useState<HealthResult | null>(null);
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
    setStatusMsg(null);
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

  const runFullSync = async () => {
    const user = auth.currentUser;
    if (!user) {
      setErrorMsg('Vui lòng đăng nhập lại tài khoản quản trị.');
      return;
    }
    setSyncing(true);
    setErrorMsg(null);
    setStatusMsg('Đang đọc dữ liệu từ Firestore...');
    try {
      const token = await user.getIdToken();

      const [
        accounts,
        services,
        settings,
        siteImages,
        orders,
        wallets,
        topups,
        lookupsSnap,
        txSnap,
        tagsSnap,
        threadsSnap,
      ] = await Promise.all([
        fetchAccounts(),
        fetchServicePackages(),
        fetchShopSettings(),
        fetchSiteImages(),
        fetchAllOrdersForAdmin(),
        fetchAllWalletsForAdmin(),
        fetchAllTopupsForAdmin(),
        getDocs(query(collection(db, 'orderLookups'), limit(500))),
        getDocs(query(collection(db, 'walletTransactions'), limit(500))),
        getDocs(query(collection(db, 'activeFarmTags'), limit(500))),
        getDocs(query(collection(db, 'chatThreads'), limit(200))),
      ]);

      const lookupByCode = new Map<string, Record<string, unknown>>();
      for (const d of lookupsSnap.docs) {
        const data = d.data();
        const code = String(data.orderCode || d.id).toUpperCase();
        lookupByCode.set(code, data);
      }

      const mergedOrders = orders.map((o) => {
        const lk = lookupByCode.get(o.orderCode.toUpperCase());
        return {
          ...o,
          startDateText: typeof lk?.startDateText === 'string' ? lk.startDateText : '',
          endDateText: typeof lk?.endDateText === 'string' ? lk.endDateText : '',
          totalDays: typeof lk?.totalDays === 'number' ? lk.totalDays : 0,
        };
      });

      const siteImageRows = Object.entries(siteImages)
        .filter(([, url]) => typeof url === 'string' && url.trim().length > 0)
        .map(([imageKey, imageUrl]) => ({ imageKey, imageUrl }));

      const txRows = txSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
      const tagRows = tagsSnap.docs.map((d) => ({ tagKey: d.id, ...d.data() }));
      const threadRows = threadsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

      const messageRows: Array<Record<string, unknown>> = [];
      for (const th of threadsSnap.docs) {
        const msgSnap = await getDocs(
          query(collection(db, 'chatThreads', th.id, 'messages'), limit(200))
        );
        for (const m of msgSnap.docs) {
          messageRows.push({ id: m.id, threadId: th.id, ...m.data() });
        }
      }

      const steps: Array<[string, string, unknown[]]> = [
        ['accounts', 'Tài khoản Hay Day', accounts],
        ['services', 'Gói dịch vụ', services],
        ['shop_settings', 'Cấu hình cửa hàng', settings ? [settings] : []],
        ['site_images', 'Ảnh giao diện', siteImageRows],
        ['orders', 'Đơn hàng', mergedOrders],
        ['wallets', 'Ví khách hàng', wallets],
        ['topup_requests', 'Yêu cầu nạp tiền', topups],
        ['wallet_transactions', 'Lịch sử giao dịch ví', txRows],
        ['active_farm_tags', 'Tag đang hoạt động', tagRows],
        ['chat_threads', 'Hội thoại hỗ trợ', threadRows],
        ['chat_messages', 'Tin nhắn hỗ trợ', messageRows],
      ];

      const summaryParts: string[] = [];
      for (const [table, label, rows] of steps) {
        setStatusMsg(`Đang đồng bộ ${label} (${rows.length})...`);
        const synced = await postSyncBatch(token, table, rows);
        if (synced > 0) {
          summaryParts.push(`${label}: ${synced}`);
        }
      }

      setStatusMsg(
        summaryParts.length > 0
          ? `Đồng bộ xong! ${summaryParts.join(' · ')}`
          : 'Đồng bộ xong (chưa có dữ liệu mới để ghi).'
      );
      await checkHealth();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Đồng bộ sang Supabase chưa thành công.'
      );
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="mt-6 max-w-2xl rounded-xl border border-[#86EFAC] bg-[#F0FDF4]/60 p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-[#14532D] inline-flex items-center gap-1.5">
            <Database className="w-4 h-4 text-[#16A34A]" />
            <span>Đồng bộ dữ liệu sang Supabase</span>
          </p>
          <p className="text-xs text-[#526056] mt-0.5 leading-relaxed">
            Sao lưu và đồng bộ an toàn toàn bộ acc, gói dịch vụ, đơn hàng, ví và tin nhắn từ
            Firestore sang Supabase PostgreSQL (giữ nguyên đăng nhập Firebase Auth và không làm
            mất dữ liệu cũ).
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => void checkHealth()}
          disabled={checking || syncing}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#18241C] bg-white border border-[#E2E6DF] rounded-lg hover:bg-[#F7F8F5] disabled:opacity-60 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
          <span>{checking ? 'Đang kiểm tra...' : 'Kiểm tra kết nối'}</span>
        </button>

        <button
          type="button"
          onClick={() => void runFullSync()}
          disabled={syncing || checking}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] disabled:opacity-60 cursor-pointer"
        >
          <CloudUpload className="w-3.5 h-3.5" />
          <span>{syncing ? 'Đang đồng bộ...' : 'Đồng bộ toàn bộ sang Supabase'}</span>
        </button>
      </div>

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
              <span>Acc: <strong>{health.counts.accounts ?? 0}</strong></span>
              <span>Dịch vụ: <strong>{health.counts.services ?? 0}</strong></span>
              <span>Đơn hàng: <strong>{health.counts.orders ?? 0}</strong></span>
              <span>Ví: <strong>{health.counts.wallets ?? 0}</strong></span>
              <span>Nạp tiền: <strong>{health.counts.topup_requests ?? 0}</strong></span>
              <span>Hội thoại: <strong>{health.counts.chat_threads ?? 0}</strong></span>
            </div>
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
