import { sendJson } from '../sepay/_shared.js';
import {
  ALLOWED_TABLES,
  authenticateRequest,
  getSupabaseServerConfig,
  readJsonBodyLarge,
  sanitizeRowForTable,
  supabaseRestFetch,
} from './_shared.js';

const MAX_ROWS_PER_BATCH = 500;

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const authResult = await authenticateRequest(req);
  if (authResult.kind === 'none' || authResult.kind === 'invalid' || !authResult.user) {
    sendJson(res, 401, { error: 'Vui lòng đăng nhập quản trị để đồng bộ dữ liệu.' });
    return;
  }
  if (!authResult.isAdmin) {
    sendJson(res, 403, { error: 'Chỉ quản trị viên mới có quyền đồng bộ dữ liệu sang Supabase.' });
    return;
  }

  const cfg = getSupabaseServerConfig();
  if (!cfg.configured) {
    sendJson(res, 503, {
      error: 'Máy chủ chưa cấu hình biến môi trường Supabase (VITE_SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY).',
    });
    return;
  }

  const body = await readJsonBodyLarge(req);
  if (!body) {
    sendJson(res, 400, { error: 'Dữ liệu gửi lên không hợp lệ hoặc vượt quá giới hạn.' });
    return;
  }

  const table = typeof body.table === 'string' ? body.table.trim() : '';
  const conflictCol = ALLOWED_TABLES[table];
  if (!conflictCol) {
    sendJson(res, 400, { error: 'Tên bảng không nằm trong danh sách cho phép.' });
    return;
  }

  if (!Array.isArray(body.rows)) {
    sendJson(res, 400, { error: 'Danh sách rows phải là mảng.' });
    return;
  }
  if (body.rows.length > MAX_ROWS_PER_BATCH) {
    sendJson(res, 400, { error: `Mỗi lượt đồng bộ tối đa ${MAX_ROWS_PER_BATCH} dòng.` });
    return;
  }

  const sanitized = [];
  for (const row of body.rows) {
    const clean = sanitizeRowForTable(table, row);
    if (clean) sanitized.push(clean);
  }

  if (sanitized.length === 0) {
    sendJson(res, 200, { table, synced: 0 });
    return;
  }

  try {
    const resp = await supabaseRestFetch(
      `/${table}?on_conflict=${encodeURIComponent(conflictCol)}`,
      {
        method: 'POST',
        headers: {
          Prefer: 'resolution=merge-duplicates,return=minimal',
        },
        body: JSON.stringify(sanitized),
      }
    );

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      sendJson(res, 502, {
        error: `Supabase từ chối ghi bảng ${table} (HTTP ${resp.status}). ${errText.slice(0, 180)}`,
      });
      return;
    }

    sendJson(res, 200, { table, synced: sanitized.length });
  } catch {
    sendJson(res, 502, { error: `Không thể ghi bảng ${table} lên Supabase.` });
  }
}
