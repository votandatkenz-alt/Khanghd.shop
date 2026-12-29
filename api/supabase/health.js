import { isAdminToken, sendJson, verifyBearerToken } from '../sepay/_shared.js';
import { getSupabaseServerConfig, supabaseRestFetch } from './_shared.js';

const COUNT_TABLES = ['accounts', 'services', 'orders', 'wallets', 'topup_requests', 'chat_threads'];

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const authResult = await verifyBearerToken(req);
  if (!authResult.token) {
    sendJson(res, authResult.status ?? 401, { error: authResult.error ?? 'Unauthorized' });
    return;
  }
  if (!isAdminToken(authResult.token)) {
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
      message: 'Chưa tìm thấy biến môi trường SUPABASE_URL / VITE_SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY trên máy chủ.',
    });
    return;
  }

  const counts = {};
  try {
    for (const table of COUNT_TABLES) {
      const resp = await supabaseRestFetch(`/${table}?select=*&limit=0`, {
        method: 'HEAD',
        headers: {
          Prefer: 'count=exact',
          Range: '0-0',
        },
      });
      if (!resp.ok) {
        sendJson(res, 200, {
          configured: true,
          reachable: false,
          host: cfg.host,
          counts: {},
          message: `Supabase phản hồi lỗi HTTP ${resp.status} ở bảng ${table}. Hãy kiểm tra lại khóa SUPABASE_SERVICE_ROLE_KEY và đã chạy SQL tạo bảng chưa.`,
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
