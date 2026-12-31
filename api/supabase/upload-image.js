import crypto from 'node:crypto';
import { sendJson } from '../sepay/_shared.js';
import {
  authenticateRequest,
  extractSafeErrorDetail,
  getSupabaseServerConfig,
  inspectSupabaseKeyKind,
  readJsonBodyLarge,
} from './_shared.js';

const BUCKET_NAME = 'shop-images';
const ALLOWED_FOLDERS = new Set(['accounts', 'services', 'site', 'orders']);
const MAX_DECODED_BYTES = 1_500_000; // 1.5 MB max

const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

function buildStorageHeaders(cfg, extra = {}) {
  const keyKind = inspectSupabaseKeyKind(cfg.serviceKey);
  const headers = {
    apikey: cfg.serviceKey,
    ...extra,
  };
  if (keyKind !== 'secret' && keyKind !== 'publishable') {
    headers.Authorization = `Bearer ${cfg.serviceKey}`;
  }
  return headers;
}

async function ensurePublicBucket(cfg) {
  const resp = await fetch(`${cfg.baseUrl}/storage/v1/bucket`, {
    method: 'POST',
    headers: buildStorageHeaders(cfg, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      id: BUCKET_NAME,
      name: BUCKET_NAME,
      public: true,
      file_size_limit: 2 * 1024 * 1024,
      allowed_mime_types: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
    }),
  });
  // 200/201 created, or 409 already exists
  return resp.ok || resp.status === 409;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const authResult = await authenticateRequest(req);
  if (authResult.kind === 'none' || authResult.kind === 'invalid' || !authResult.user) {
    sendJson(res, 401, { error: 'Vui lòng đăng nhập quản trị để tải ảnh lên.' });
    return;
  }
  if (!authResult.isAdmin) {
    sendJson(res, 403, { error: 'Chỉ quản trị viên mới có quyền tải ảnh lên kho lưu trữ.' });
    return;
  }

  const cfg = getSupabaseServerConfig();
  if (!cfg.configured) {
    sendJson(res, 503, {
      error: 'Máy chủ chưa cấu hình Supabase để tải ảnh.',
    });
    return;
  }

  const body = await readJsonBodyLarge(req, 2_500_000);
  if (!body || typeof body.dataUrl !== 'string') {
    sendJson(res, 400, { error: 'Thiếu dữ liệu ảnh hợp lệ.' });
    return;
  }

  const folder = typeof body.folder === 'string' && ALLOWED_FOLDERS.has(body.folder)
    ? body.folder
    : 'site';

  const match = body.dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    sendJson(res, 400, { error: 'Định dạng ảnh không được hỗ trợ (chỉ nhận JPG, PNG, WebP, GIF).' });
    return;
  }

  const mime = match[1].toLowerCase();
  const normalizedMime = mime === 'image/jpg' ? 'image/jpeg' : mime;
  const ext = MIME_TO_EXT[mime] || 'jpg';
  const buffer = Buffer.from(match[2], 'base64');

  if (buffer.length === 0 || buffer.length > MAX_DECODED_BYTES) {
    sendJson(res, 400, { error: 'Dung lượng ảnh vượt quá giới hạn 1.5 MB.' });
    return;
  }

  const safePrefix =
    typeof body.fileNamePrefix === 'string'
      ? body.fileNamePrefix.toLowerCase().replace(/[^a-z0-9-_]/g, '').slice(0, 32)
      : '';
  const uniqueId = `${Date.now()}-${crypto.randomBytes(5).toString('hex')}`;
  const objectPath = `${folder}/${safePrefix ? `${safePrefix}-` : ''}${uniqueId}.${ext}`;
  const uploadUrl = `${cfg.baseUrl}/storage/v1/object/${BUCKET_NAME}/${objectPath}`;

  const doUpload = async () =>
    fetch(uploadUrl, {
      method: 'POST',
      headers: buildStorageHeaders(cfg, {
        'Content-Type': normalizedMime,
        'cache-control': '31536000',
        'x-upsert': 'true',
      }),
      body: buffer,
    });

  try {
    let resp = await doUpload();
    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      const bucketMissing =
        resp.status === 404 || /bucket\s*not\s*found/i.test(errText);
      if (bucketMissing) {
        const created = await ensurePublicBucket(cfg);
        if (created) {
          resp = await doUpload();
        }
      }
      if (!resp.ok) {
        const finalDetail = extractSafeErrorDetail(
          resp.bodyUsed ? errText : await resp.text().catch(() => errText)
        );
        sendJson(res, 502, {
          error: `Tải ảnh lên Supabase Storage thất bại (HTTP ${resp.status}). ${finalDetail}`,
        });
        return;
      }
    }

    const publicUrl = `${cfg.baseUrl}/storage/v1/object/public/${BUCKET_NAME}/${objectPath}`;
    sendJson(res, 200, {
      url: publicUrl,
      path: objectPath,
      sizeBytes: buffer.length,
    });
  } catch {
    sendJson(res, 502, { error: 'Không thể kết nối kho ảnh Supabase Storage.' });
  }
}
