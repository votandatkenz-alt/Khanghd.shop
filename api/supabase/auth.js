import crypto from 'node:crypto';
import { ADMIN_EMAIL, sendJson } from '../sepay/_shared.js';
import {
  authenticateRequest,
  extractSafeErrorDetail,
  getSupabaseServerConfig,
  hashPassword,
  readJsonBodyLarge,
  signCustomerSessionToken,
  supabaseRestFetch,
  verifyPassword,
} from './_shared.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export default async function handler(req, res) {
  const cfg = getSupabaseServerConfig();
  if (!cfg.configured) {
    sendJson(res, 503, {
      error:
        'Máy chủ chưa cấu hình Supabase (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY). Chức năng tài khoản Supabase hoạt động trên bản Vercel đã cấu hình.',
    });
    return;
  }

  // GET: verify session token OR list all user_accounts for Admin
  if (req.method === 'GET') {
    const urlObj = new URL(req.url || '/', 'http://localhost');
    if (urlObj.searchParams.get('adminList') === '1') {
      const auth = await authenticateRequest(req);
      if (auth.kind === 'none' || auth.kind === 'invalid' || !auth.isAdmin) {
        sendJson(res, 403, { error: 'Chỉ quản trị viên mới xem được danh sách tài khoản.' });
        return;
      }
      try {
        const resp = await supabaseRestFetch(
          '/user_accounts?select=id,email,display_name,role,created_at,updated_at&order=created_at.desc&limit=500',
          { method: 'GET' }
        );
        if (!resp.ok) {
          const detail = extractSafeErrorDetail(await resp.text().catch(() => ''));
          sendJson(res, 502, {
            error: `Không đọc được bảng user_accounts (HTTP ${resp.status}). ${detail}`,
          });
          return;
        }
        const rows = await resp.json();
        sendJson(res, 200, {
          accounts: Array.isArray(rows)
            ? rows.map((r) => ({
                id: r.id,
                email: r.email,
                displayName: r.display_name || '',
                role: r.role === 'admin' ? 'admin' : 'customer',
                createdAt: r.created_at || null,
              }))
            : [],
        });
      } catch {
        sendJson(res, 502, { error: 'Không thể tải danh sách tài khoản từ Supabase.' });
      }
      return;
    }

    const auth = await authenticateRequest(req);
    if (auth.kind === 'customer' && auth.user) {
      sendJson(res, 200, { user: auth.user });
      return;
    }
    sendJson(res, 401, { error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
    return;
  }

  // DELETE: Admin-only delete a single customer account (never deletes admin role)
  if (req.method === 'DELETE') {
    const auth = await authenticateRequest(req);
    if (auth.kind === 'none' || auth.kind === 'invalid' || !auth.isAdmin) {
      sendJson(res, 403, { error: 'Chỉ quản trị viên mới có quyền xóa tài khoản khách.' });
      return;
    }
    const urlObj = new URL(req.url || '/', 'http://localhost');
    const targetId = String(urlObj.searchParams.get('id') || '').trim();
    if (!targetId || targetId.length > 140) {
      sendJson(res, 400, { error: 'ID tài khoản không hợp lệ.' });
      return;
    }
    try {
      const resp = await supabaseRestFetch(
        `/user_accounts?id=eq.${encodeURIComponent(targetId)}&role=neq.admin&email=neq.${encodeURIComponent(
          ADMIN_EMAIL.toLowerCase()
        )}`,
        {
          method: 'DELETE',
          headers: { Prefer: 'return=representation' },
        }
      );
      if (!resp.ok) {
        sendJson(res, 502, { error: `Xóa tài khoản thất bại (HTTP ${resp.status}).` });
        return;
      }
      const deleted = await resp.json().catch(() => []);
      sendJson(res, 200, { deletedCount: Array.isArray(deleted) ? deleted.length : 0 });
    } catch {
      sendJson(res, 502, { error: 'Không thể xóa tài khoản trên Supabase lúc này.' });
    }
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const body = await readJsonBodyLarge(req, 32 * 1024);
  if (!body) {
    sendJson(res, 400, { error: 'Dữ liệu gửi lên không hợp lệ.' });
    return;
  }

  const action = typeof body.action === 'string' ? body.action.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 160) : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!EMAIL_RE.test(email)) {
    sendJson(res, 400, { error: 'Địa chỉ email không hợp lệ.' });
    return;
  }
  if (password.length < 6 || password.length > 128) {
    sendJson(res, 400, { error: 'Mật khẩu cần từ 6 đến 128 ký tự.' });
    return;
  }

  if (action === 'register') {
    if (email === ADMIN_EMAIL.toLowerCase()) {
      sendJson(res, 403, { error: 'Email quản trị viên không thể đăng ký như tài khoản khách.' });
      return;
    }
    const displayName =
      typeof body.displayName === 'string' ? body.displayName.trim().slice(0, 80) : '';
    if (displayName.length < 2) {
      sendJson(res, 400, { error: 'Tên hiển thị cần ít nhất 2 ký tự.' });
      return;
    }

    try {
      const checkResp = await supabaseRestFetch(
        `/user_accounts?email=eq.${encodeURIComponent(email)}&select=id&limit=1`,
        { method: 'GET' }
      );
      if (!checkResp.ok) {
        const detail = extractSafeErrorDetail(await checkResp.text().catch(() => ''));
        sendJson(res, 502, {
          error: `Chưa kiểm tra được tài khoản trên Supabase (HTTP ${checkResp.status}). ${detail}`,
        });
        return;
      }
      const existing = await checkResp.json();
      if (Array.isArray(existing) && existing.length > 0) {
        sendJson(res, 409, {
          error: 'Email này đã được đăng ký. Vui lòng chuyển sang tab Đăng nhập.',
        });
        return;
      }

      const id = `cust_${crypto.randomBytes(12).toString('hex')}`;
      const passwordHash = hashPassword(password);
      const nowIso = new Date().toISOString();

      const insertResp = await supabaseRestFetch('/user_accounts', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          id,
          email,
          display_name: displayName,
          role: 'customer',
          password_hash: passwordHash,
          created_at: nowIso,
          updated_at: nowIso,
        }),
      });
      if (!insertResp.ok) {
        const detail = extractSafeErrorDetail(await insertResp.text().catch(() => ''));
        sendJson(res, 502, {
          error: `Không tạo được tài khoản trên Supabase (HTTP ${insertResp.status}). ${detail}`,
        });
        return;
      }

      const user = { id, email, displayName, role: 'customer' };
      const token = signCustomerSessionToken(user);
      sendJson(res, 201, { user, token });
    } catch {
      sendJson(res, 502, { error: 'Không thể kết nối Supabase để tạo tài khoản lúc này.' });
    }
    return;
  }

  if (action === 'login') {
    if (email === ADMIN_EMAIL.toLowerCase()) {
      sendJson(res, 403, {
        error: 'Tài khoản quản trị viên vui lòng đăng nhập ở mục "Quản trị viên (Admin)".',
      });
      return;
    }

    try {
      const resp = await supabaseRestFetch(
        `/user_accounts?email=eq.${encodeURIComponent(email)}&select=id,email,display_name,role,password_hash&limit=1`,
        { method: 'GET' }
      );
      if (!resp.ok) {
        const detail = extractSafeErrorDetail(await resp.text().catch(() => ''));
        sendJson(res, 502, {
          error: `Lỗi truy vấn tài khoản Supabase (HTTP ${resp.status}). ${detail}`,
        });
        return;
      }
      const rows = await resp.json();
      if (!Array.isArray(rows) || rows.length === 0) {
        sendJson(res, 401, { error: 'Email hoặc mật khẩu không đúng.' });
        return;
      }
      const row = rows[0];
      if (!verifyPassword(password, row.password_hash)) {
        sendJson(res, 401, { error: 'Email hoặc mật khẩu không đúng.' });
        return;
      }
      const user = {
        id: row.id,
        email: row.email,
        displayName: row.display_name || '',
        role: row.role === 'admin' ? 'admin' : 'customer',
      };
      const token = signCustomerSessionToken(user);
      sendJson(res, 200, { user, token });
    } catch {
      sendJson(res, 502, { error: 'Không thể đăng nhập lúc này. Vui lòng thử lại.' });
    }
    return;
  }

  sendJson(res, 400, { error: 'Hành động không hợp lệ.' });
}
