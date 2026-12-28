import crypto from 'node:crypto';

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function safeCompareSecret(provided, expected) {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function readJsonBody(req) {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }
  return new Promise((resolve) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > 128 * 1024) {
        resolve(null);
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(parsed && typeof parsed === 'object' ? parsed : null);
      } catch {
        resolve(null);
      }
    });
    req.on('error', () => resolve(null));
  });
}

export default async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    res.end();
    return;
  }

  if (req.method === 'GET' || req.method === 'HEAD') {
    sendJson(res, 200, {
      ok: true,
      endpoint: '/api/sepay/webhook',
      method: 'POST required',
      webhookConfigured: Boolean((process.env.SEPAY_WEBHOOK_API_KEY || '').trim()),
      apiTokenConfigured: Boolean((process.env.SEPAY_API_TOKEN || '').trim()),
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
      error: 'Chưa cấu hình SEPAY_WEBHOOK_API_KEY trên Vercel Environment Variables.',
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
    sendJson(res, 401, { success: false, error: 'Unauthorized: API Key không khớp.' });
    return;
  }

  const body = await readJsonBody(req);
  if (!body) {
    sendJson(res, 400, { success: false, error: 'Invalid JSON payload.' });
    return;
  }

  // Acknowledge immediately with HTTP 200 { success: true } as required by SePay.
  // Transactions are synced reliably via SEPAY_API_TOKEN in /api/sepay/transactions
  // so Vercel serverless cold starts never drop incoming payments.
  sendJson(res, 200, { success: true });
}
