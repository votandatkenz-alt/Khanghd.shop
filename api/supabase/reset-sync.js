import { ADMIN_EMAIL, sendJson } from '../sepay/_shared.js';
import {
  authenticateRequest,
  extractSafeErrorDetail,
  getSupabaseServerConfig,
  readJsonBodyLarge,
  supabaseRestFetch,
} from './_shared.js';

const LEGACY_TABLES = ['wallet_transactions', 'topup_requests', 'wallets'];

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const auth = await authenticateRequest(req);
  if (auth.kind === 'none' || auth.kind === 'invalid' || !auth.isAdmin) {
    sendJson(res, 403, {
      error: 'Chỉ quản trị viên mới có quyền xóa tài khoản khách và thiết lập lại đồng bộ.',
    });
    return;
  }

  const cfg = getSupabaseServerConfig();
  if (!cfg.configured) {
    sendJson(res, 503, {
      error: 'Máy chủ chưa cấu hình Supabase (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY).',
    });
    return;
  }

  const body = await readJsonBodyLarge(req, 16 * 1024);
  if (!body || body.confirmText !== 'XAC NHAN') {
    sendJson(res, 400, {
      error: 'Vui lòng xác nhận đúng cụm từ "XAC NHAN" trước khi xóa tài khoản khách.',
    });
    return;
  }

  const adminEmailLower = ADMIN_EMAIL.toLowerCase();
  const report = {
    deletedCustomerAccounts: 0,
    clearedLegacyTables: {},
    adminPreserved: adminEmailLower,
  };

  try {
    // 1) Delete all non-admin customer accounts in Supabase public.user_accounts
    const delResp = await supabaseRestFetch(
      `/user_accounts?role=neq.admin&email=neq.${encodeURIComponent(adminEmailLower)}`,
      {
        method: 'DELETE',
        headers: { Prefer: 'return=representation' },
      }
    );
    if (!delResp.ok) {
      const detail = extractSafeErrorDetail(await delResp.text().catch(() => ''));
      sendJson(res, 502, {
        error: `Không xóa được tài khoản khách trên Supabase (HTTP ${delResp.status}). ${detail} Hãy kiểm tra đã chạy supabase/schema.sql mới nhất chưa.`,
      });
      return;
    }
    const deletedRows = await delResp.json().catch(() => []);
    report.deletedCustomerAccounts = Array.isArray(deletedRows) ? deletedRows.length : 0;

    // 2) Ensure the single admin role row exists (password_hash prevents password login)
    const nowIso = new Date().toISOString();
    await supabaseRestFetch('/user_accounts?on_conflict=email', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify({
        id: 'admin-votandatkenz',
        email: adminEmailLower,
        display_name: 'Admin',
        role: 'admin',
        password_hash: 'firebase_admin_only',
        created_at: nowIso,
        updated_at: nowIso,
      }),
    }).catch(() => {});

    // 3) Clear legacy wallet/topup tables if they still exist (ignore 404 when already dropped)
    for (const tbl of LEGACY_TABLES) {
      try {
        const keyCol = tbl === 'wallets' ? 'uid' : 'id';
        const clrResp = await supabaseRestFetch(`/${tbl}?${keyCol}=neq.__keep__`, {
          method: 'DELETE',
          headers: { Prefer: 'return=representation' },
        });
        if (clrResp.ok) {
          const clearedRows = await clrResp.json().catch(() => []);
          report.clearedLegacyTables[tbl] = Array.isArray(clearedRows) ? clearedRows.length : 0;
        }
      } catch {
        // Optional legacy cleanup
      }
    }

    sendJson(res, 200, {
      ok: true,
      ...report,
      message: `Đã xóa ${report.deletedCustomerAccounts} tài khoản khách và giữ nguyên vai trò Admin (${adminEmailLower}).`,
    });
  } catch {
    sendJson(res, 502, { error: 'Lỗi kết nối Supabase khi thiết lập lại dữ liệu.' });
  }
}
