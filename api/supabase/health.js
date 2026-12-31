import { sendJson } from '../sepay/_shared.js';
import {
  authenticateRequest,
  extractSafeErrorDetail,
  getSupabaseServerConfig,
  inspectSupabaseKeyKind,
  supabaseRestFetch,
} from './_shared.js';

const COUNT_TABLES = ['accounts', 'services', 'orders', 'user_accounts', 'active_farm_tags', 'chat_threads', 'profiles'];

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const authResult = await authenticateRequest(req);
  if (authResult.kind === 'none' || authResult.kind === 'invalid' || !authResult.user) {
    sendJson(res, 401, { error: 'Vui lòng đăng nhập quản trị để kiểm tra kết nối.' });
    return;
  }
  if (!authResult.isAdmin) {
    sendJson(res, 403, { error: 'Chỉ quản trị viên mới có quyền kiểm tra kết nối Supabase.' });
    return;
  }

  const cfg = getSupabaseServerConfig();
  if (!cfg.configured) {
    sendJson(res, 200, {
      configured: false,
      reachable: false,
      host: '',
      counts: {},
      message:
        'Chưa tìm thấy biến môi trường SUPABASE_URL / VITE_SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY trên máy chủ.',
    });
    return;
  }

  const keyKind = inspectSupabaseKeyKind(cfg.serviceKey);
  if (keyKind === 'publishable' || keyKind === 'anon') {
    sendJson(res, 200, {
      configured: true,
      reachable: false,
      host: cfg.host,
      counts: {},
      message:
        'Bạn đang dán nhầm khóa công khai (anon / sb_publishable_) vào SUPABASE_SERVICE_ROLE_KEY trên Vercel. Hãy copy khóa Secret (sb_secret_... hoặc service_role), cập nhật biến môi trường rồi Redeploy.',
    });
    return;
  }

  const counts = {};
  try {
    for (const table of COUNT_TABLES) {
      const resp = await supabaseRestFetch(`/${table}?select=*&limit=0`, {
        method: 'GET',
        headers: {
          Prefer: 'count=exact',
          Range: '0-0',
        },
      });
      if (!resp.ok) {
        const detail = extractSafeErrorDetail(await resp.text().catch(() => ''));
        const hint =
          resp.status === 403 && detail.includes('42501')
            ? ' Role service_role chưa được cấp quyền (GRANT) trên bảng. Hãy chạy đoạn GRANT trong SQL Editor Supabase (và kiểm tra lại khóa SUPABASE_SERVICE_ROLE_KEY đúng loại Secret).'
            : resp.status === 403
            ? ' Khóa SUPABASE_SERVICE_ROLE_KEY có thể không đúng loại Secret/service_role hoặc role chưa có quyền đọc bảng.'
            : resp.status === 404
            ? ' Hãy chạy lại file supabase/schema.sql mới nhất trên Supabase SQL Editor.'
            : '';
        sendJson(res, 200, {
          configured: true,
          reachable: false,
          host: cfg.host,
          counts: {},
          message: `Supabase phản hồi lỗi HTTP ${resp.status} ở bảng ${table}.${detail ? ` (${detail})` : ''}${hint}`,
        });
        return;
      }
      const rangeHeader = resp.headers.get('content-range') || '';
      const totalMatch = rangeHeader.match(/\/(\d+)$/);
      counts[table] = totalMatch ? Number(totalMatch[1]) : 0;
    }

    sendJson(res, 200, {
      configured: true,
      reachable: true,
      host: cfg.host,
      counts,
      message: 'Kết nối Supabase thành công!',
    });
  } catch {
    sendJson(res, 200, {
      configured: true,
      reachable: false,
      host: cfg.host,
      counts: {},
      message: 'Không thể kết nối tới Supabase lúc này. Vui lòng thử lại sau.',
    });
  }
}
