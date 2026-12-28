import {
  getStoredTransactions,
  normalizePayCode,
  sendJson,
  syncFromSePayUserApi,
  verifyBearerToken,
} from '../_shared.js';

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

  let rawParam = Array.isArray(req.query?.code) ? req.query?.code[0] : req.query?.code;
  if (!rawParam && req.url) {
    try {
      const pathname = new URL(req.url, 'http://localhost').pathname;
      const parts = pathname.split('/').filter(Boolean);
      rawParam = decodeURIComponent(parts[parts.length - 1] || '');
    } catch {
      rawParam = '';
    }
  }
  const rawCode = String(rawParam || '').trim().toUpperCase();
  if (!/^[A-Z0-9-]{4,28}$/.test(rawCode)) {
    sendJson(res, 400, { error: 'Mã đơn không hợp lệ.' });
    return;
  }
  const normCode = normalizePayCode(rawCode);

  if ((process.env.SEPAY_API_TOKEN || '').trim()) {
    await syncFromSePayUserApi(false);
  }

  const matched = getStoredTransactions().filter(
    (tx) =>
      tx.normalizedCodes.includes(normCode) || normalizePayCode(tx.content).includes(normCode)
  );

  sendJson(res, 200, {
    code: rawCode,
    normalizedCode: normCode,
    matched: matched.length > 0,
    totalReceived: matched.reduce((sum, tx) => sum + tx.transferAmount, 0),
    transactions: matched.map((tx) => ({
      id: tx.id,
      gateway: tx.gateway,
      transactionDate: tx.transactionDate,
      transferAmount: tx.transferAmount,
      referenceCode: tx.referenceCode,
      matchedCode: normCode,
      source: tx.source,
    })),
  });
}
