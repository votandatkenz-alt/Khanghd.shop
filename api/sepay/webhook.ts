import {
  parseSePayWebhookBody,
  readJsonBody,
  safeCompareSecret,
  sendJson,
  upsertTransaction,
  type ApiRequest,
  type ApiResponse,
} from './_shared';

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  if (req.method === 'GET' || req.method === 'HEAD') {
    sendJson(res, 200, {
      ok: true,
      endpoint: '/api/sepay/webhook',
      method: 'POST required',
      webhookConfigured: Boolean((process.env.SEPAY_WEBHOOK_API_KEY || '').trim()),
    });
    return;
  }

  if (req.method !== 'POST') {
    sendJson(res, 405, { success: false, error: 'Method not allowed' });
    return;
  }

  const expectedKey = (process.env.SEPAY_WEBHOOK_API_KEY || '').trim();
  if (!expectedKey) {
    sendJson(res, 503, {
      success: false,
      error: 'Chưa cấu hình SEPAY_WEBHOOK_API_KEY trên máy chủ.',
    });
    return;
  }

  const authHeader = String(req.headers.authorization || '').trim();
  const xApiKey = String(req.headers['x-api-key'] || '').trim();
  let providedKey = '';
  if (authHeader.toLowerCase().startsWith('apikey ')) {
    providedKey = authHeader.slice(7).trim();
  } else if (authHeader.toLowerCase().startsWith('bearer ')) {
    providedKey = authHeader.slice(7).trim();
  } else if (xApiKey) {
    providedKey = xApiKey;
  }

  if (!providedKey || !safeCompareSecret(providedKey, expectedKey)) {
    sendJson(res, 401, { success: false, error: 'Unauthorized webhook request.' });
    return;
  }

  const body = await readJsonBody(req);
  if (!body) {
    sendJson(res, 400, { success: false, error: 'Invalid JSON payload.' });
    return;
  }

  const parsed = parseSePayWebhookBody(body, 'webhook');
  if (parsed) {
    upsertTransaction(parsed);
  }

  sendJson(res, 200, { success: true });
}
