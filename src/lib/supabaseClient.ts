import type { OrderLookupRecord, OrderRecord } from '../types/store';

export interface SupabaseCustomerUser {
  id: string;
  email: string;
  displayName: string;
  role: 'customer' | 'admin';
  createdAt?: string | null;
}

export interface SupabaseAuthResponse {
  user: SupabaseCustomerUser;
  token: string;
}

const PREVIEW_NOT_CONFIGURED_MSG =
  'Tính năng tài khoản Supabase chạy trên bản Vercel đã cấu hình biến môi trường Supabase (SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY). Bạn vẫn có thể chọn Chế độ khách để xem dịch vụ và tra mã đơn do admin tạo.';

async function parseJsonSafe<T>(resp: Response): Promise<{ ok: boolean; data: T | null; error?: string }> {
  const ct = resp.headers.get('content-type') || '';
  if (!ct.includes('application/json')) {
    return { ok: false, data: null, error: PREVIEW_NOT_CONFIGURED_MSG };
  }
  const payload = (await resp.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!resp.ok) {
    return {
      ok: false,
      data: null,
      error: payload?.error || `Máy chủ phản hồi lỗi (HTTP ${resp.status}).`,
    };
  }
  return { ok: true, data: payload };
}

export async function supabaseRegisterCustomer(params: {
  displayName: string;
  email: string;
  password: string;
}): Promise<{ data: SupabaseAuthResponse | null; error: string | null }> {
  try {
    const resp = await fetch('/api/supabase/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'register',
        displayName: params.displayName.trim(),
        email: params.email.trim().toLowerCase(),
        password: params.password,
      }),
    });
    const parsed = await parseJsonSafe<SupabaseAuthResponse>(resp);
    if (!parsed.ok || !parsed.data?.token) {
      return { data: null, error: parsed.error || 'Không thể tạo tài khoản lúc này.' };
    }
    return { data: parsed.data, error: null };
  } catch {
    return { data: null, error: PREVIEW_NOT_CONFIGURED_MSG };
  }
}

export async function supabaseLoginCustomer(params: {
  email: string;
  password: string;
}): Promise<{ data: SupabaseAuthResponse | null; error: string | null }> {
  try {
    const resp = await fetch('/api/supabase/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'login',
        email: params.email.trim().toLowerCase(),
        password: params.password,
      }),
    });
    const parsed = await parseJsonSafe<SupabaseAuthResponse>(resp);
    if (!parsed.ok || !parsed.data?.token) {
      return { data: null, error: parsed.error || 'Không thể đăng nhập lúc này.' };
    }
    return { data: parsed.data, error: null };
  } catch {
    return { data: null, error: PREVIEW_NOT_CONFIGURED_MSG };
  }
}

export async function fetchSupabaseCustomerOrders(token: string): Promise<OrderRecord[]> {
  try {
    const resp = await fetch('/api/supabase/orders', {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` },
    });
    const parsed = await parseJsonSafe<{ orders?: OrderRecord[] }>(resp);
    if (!parsed.ok || !Array.isArray(parsed.data?.orders)) {
      return [];
    }
    return parsed.data.orders;
  } catch {
    return [];
  }
}

export async function createSupabaseOrder(
  token: string,
  payload: Record<string, unknown>
): Promise<{ order: OrderRecord | null; error: string | null }> {
  try {
    const resp = await fetch('/api/supabase/orders', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const parsed = await parseJsonSafe<{ order?: OrderRecord }>(resp);
    if (!parsed.ok || !parsed.data?.order) {
      return { order: null, error: parsed.error || 'Không thể lưu đơn lên Supabase.' };
    }
    return { order: parsed.data.order, error: null };
  } catch {
    return { order: null, error: PREVIEW_NOT_CONFIGURED_MSG };
  }
}

export async function updateSupabaseOrder(
  token: string,
  payload: Record<string, unknown>
): Promise<{ order: OrderRecord | null; error: string | null }> {
  try {
    const resp = await fetch('/api/supabase/orders', {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const parsed = await parseJsonSafe<{ order?: OrderRecord }>(resp);
    if (!parsed.ok) {
      return { order: null, error: parsed.error || 'Không thể cập nhật đơn hàng.' };
    }
    return { order: parsed.data?.order ?? null, error: null };
  } catch {
    return { order: null, error: PREVIEW_NOT_CONFIGURED_MSG };
  }
}

export async function lookupOrderOnSupabase(rawQuery: string): Promise<OrderLookupRecord | null> {
  const q = rawQuery.trim();
  if (q.length < 4) return null;
  try {
    const resp = await fetch(`/api/supabase/lookup?q=${encodeURIComponent(q)}`, {
      method: 'GET',
    });
    const parsed = await parseJsonSafe<{ order?: OrderLookupRecord | null }>(resp);
    if (!parsed.ok) return null;
    return parsed.data?.order ?? null;
  } catch {
    return null;
  }
}

export async function adminFetchSupabaseUsers(
  firebaseIdToken: string
): Promise<{ accounts: SupabaseCustomerUser[]; error: string | null }> {
  try {
    const resp = await fetch('/api/supabase/auth?adminList=1', {
      method: 'GET',
      headers: { Authorization: `Bearer ${firebaseIdToken}` },
    });
    const parsed = await parseJsonSafe<{ accounts?: SupabaseCustomerUser[] }>(resp);
    if (!parsed.ok) {
      return { accounts: [], error: parsed.error || 'Không thể tải danh sách tài khoản.' };
    }
    return { accounts: Array.isArray(parsed.data?.accounts) ? parsed.data.accounts : [], error: null };
  } catch {
    return { accounts: [], error: PREVIEW_NOT_CONFIGURED_MSG };
  }
}

export async function adminDeleteSupabaseUser(
  firebaseIdToken: string,
  userId: string
): Promise<{ ok: boolean; error: string | null }> {
  try {
    const resp = await fetch(`/api/supabase/auth?id=${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${firebaseIdToken}` },
    });
    const parsed = await parseJsonSafe<{ deletedCount?: number }>(resp);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error || 'Không thể xóa tài khoản khách.' };
    }
    return { ok: true, error: null };
  } catch {
    return { ok: false, error: PREVIEW_NOT_CONFIGURED_MSG };
  }
}

export async function adminResetSupabaseCustomers(
  firebaseIdToken: string,
  confirmText: string
): Promise<{
  ok: boolean;
  deletedCustomerAccounts?: number;
  clearedLegacyTables?: Record<string, number>;
  message?: string;
  error?: string;
}> {
  try {
    const resp = await fetch('/api/supabase/reset-sync', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${firebaseIdToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ confirmText }),
    });
    const parsed = await parseJsonSafe<{
      ok?: boolean;
      deletedCustomerAccounts?: number;
      clearedLegacyTables?: Record<string, number>;
      message?: string;
    }>(resp);
    if (!parsed.ok || !parsed.data?.ok) {
      return { ok: false, error: parsed.error || 'Không thể đặt lại tài khoản trên Supabase.' };
    }
    return {
      ok: true,
      deletedCustomerAccounts: parsed.data.deletedCustomerAccounts ?? 0,
      clearedLegacyTables: parsed.data.clearedLegacyTables ?? {},
      message: parsed.data.message,
    };
  } catch {
    return { ok: false, error: PREVIEW_NOT_CONFIGURED_MSG };
  }
}

export async function uploadImageToSupabaseStorage(params: {
  firebaseIdToken: string | null | undefined;
  dataUrl: string;
  folder: 'accounts' | 'services' | 'site' | 'orders';
  fileNamePrefix?: string;
}): Promise<{ url: string; usedStorage: boolean; storageError?: string }> {
  let storageError: string | undefined;
  // 1) Prefer direct Supabase Storage upload via active Supabase Auth Admin session
  try {
    const { uploadImageDirectToSupabaseStorage } = await import('./supabaseSdk');
    const direct = await uploadImageDirectToSupabaseStorage({
      dataUrl: params.dataUrl,
      folder: params.folder,
      fileNamePrefix: params.fileNamePrefix,
    });
    if (direct?.url) {
      return { url: direct.url, usedStorage: true };
    }
    if (direct?.error) {
      storageError = direct.error;
    }
  } catch (err) {
    storageError = err instanceof Error ? err.message : undefined;
  }

  // 2) Fallback: server-side upload endpoint using Bearer token
  if (!params.firebaseIdToken) {
    return { url: params.dataUrl, usedStorage: false, storageError };
  }
  try {
    const resp = await fetch('/api/supabase/upload-image', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.firebaseIdToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        dataUrl: params.dataUrl,
        folder: params.folder,
        fileNamePrefix: params.fileNamePrefix,
      }),
    });
    const parsed = await parseJsonSafe<{ url?: string }>(resp);
    if (parsed.ok && parsed.data?.url && /^https:\/\//i.test(parsed.data.url)) {
      return { url: parsed.data.url, usedStorage: true };
    }
    return {
      url: params.dataUrl,
      usedStorage: false,
      storageError: parsed.error || storageError,
    };
  } catch {
    return { url: params.dataUrl, usedStorage: false, storageError };
  }
}

