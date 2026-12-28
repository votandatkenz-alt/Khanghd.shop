import {
  getStoredTransactions,
  isAdminToken,
  sendJson,
  syncFromSePayUserApi,
  verifyBearerToken,
} from './_shared.js';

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
    sendJson(res, 403, { error: 'Chỉ quản trị viên mới có quyền truy cập mục SePay.' });
    return;
  }

  let syncParam = Array.isArray(req.query?.sync) ? req.query?.sync[0] : req.query?.sync;
  if (syncParam === undefined && req.url) {
    try {
      syncParam = new URL(req.url, 'http://localhost').searchParams.get('sync') || undefined;
    } catch {
      syncParam = undefined;
    }
  }
  const shouldSync = syncParam === '1';
  let syncedCount = 0;
  if (shouldSync && (process.env.SEPAY_API_TOKEN || '').trim()) {
    const result = await syncFromSePayUserApi(true);
    syncedCount = result.synced;
  } else if ((process.env.SEPAY_API_TOKEN || '').trim()) {
    await syncFromSePayUserApi(false);
  }

  sendJson(res, 200, {
    webhookConfigured: Boolean((process.env.SEPAY_WEBHOOK_API_KEY || '').trim()),
    apiTokenConfigured: Boolean((process.env.SEPAY_API_TOKEN || '').trim()),
    syncedCount,
    transactions: getStoredTransactions(),
  });
}
