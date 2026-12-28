import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

interface ApiRequest extends IncomingMessage {
  body?: unknown;
}

function sendJson(res: ServerResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

function safeCompareSecret(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

async function readJsonBody(req: ApiRequest): Promise<Record<string, unknown> | null> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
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
        resolve(parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null);
      } catch {
        resolve(null);
      }
    });
    req.on('error', () => resolve(null));
  });
}

export default async function handler(req: ApiRequest, res: ServerResponse): Promise<void> {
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
