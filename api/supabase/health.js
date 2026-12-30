import { isAdminToken, sendJson, verifyBearerToken } from '../sepay/_shared.js';
import { getSupabaseServerConfig, inspectSupabaseKeyKind, supabaseRestFetch } from './_shared.js';

const COUNT_TABLES = ['accounts', 'services', 'orders', 'wallets', 'topup_requests', 'chat_threads'];

function extractSafeErrorDetail(rawText) {
  if (!rawText) return '';
  try {
    const parsed = JSON.parse(rawText);
    const code = typeof parsed?.code === 'string' ? parsed.code.slice(0, 20) : '';
    const msg = typeof parsed?.message === 'string' ? parsed.message.slice(0, 140) : '';
    const combined = [code, msg].filter(Boolean).join(': ');
    return combined.replace(/(sb_[a-z]+_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9._-]+)/g, '[redacted]');
  } catch {
    return rawText
      .replace(/\s+/g, ' ')
      .slice(0, 140)
      .replace(/(sb_[a-z]+_[A-Za-z0-9_-]+|eyJ[A-Za-z0-9._-]+)/g, '[redacted]');
  }
}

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

  const keyKind = inspectSupabaseKeyKind(cfg.serviceKey);
  if (keyKind === 'publishable' || keyKind === 'anon') {
    sendJson(res, 200, {
      configured: true,
      reachable: false,
      host: cfg.host,
      counts: {},
      message:
        'Bạn đang dán nhầm khóa công khai (anon / sb_publishable_) vào SUPABASE_SERVICE_ROLE_KEY trên Vercel. Hãy vào Supabase → Settings → API Keys, copy khóa Secret (sb_secret_... hoặc service_role), cập nhật lại biến SUPABASE_SERVICE_ROLE_KEY rồi Redeploy.',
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
          resp.status === 403
            ? ' Khóa SUPABASE_SERVICE_ROLE_KEY có thể không đúng loại Secret/service_role hoặc role chưa có quyền đọc bảng.'
            : resp.status === 404
            ? ' Hãy kiểm tra đã chạy file supabase/schema.sql trên Supabase SQL Editor chưa.'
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
