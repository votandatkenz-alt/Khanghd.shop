import crypto from 'node:crypto';

export const ADMIN_EMAIL = 'votandatkenz@gmail.com';
const DEFAULT_FIREBASE_PROJECT_ID = 'pragmatic-operative-v4cnq';
const GOOGLE_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedCerts = null;
let cachedCertsExpiresAt = 0;
let lastCertsFetchAt = 0;

export const SEPAY_BANK_CODE = (process.env.SEPAY_BANK_CODE || 'ICB').trim().slice(0, 20);
export const SEPAY_ACCOUNT_NUMBER = (process.env.SEPAY_ACCOUNT_NUMBER || '109889172856')
  .replace(/\D/g, '')
  .slice(0, 30);
export const SEPAY_ACCOUNT_HOLDER = (process.env.SEPAY_ACCOUNT_HOLDER || 'NGUYEN VI KHANG')
  .trim()
  .slice(0, 80);

const MAX_STORED_TXS = 200;
const txStore = [];
const txById = new Map();
let lastApiSyncAt = 0;

function getFirebaseProjectId() {
  return (process.env.FIREBASE_PROJECT_ID || DEFAULT_FIREBASE_PROJECT_ID).trim();
}

function decodeBase64Url(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

async function fetchGooglePublicCerts(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && now < cachedCertsExpiresAt) {
    return cachedCerts;
  }
  if (forceRefresh && cachedCerts && now - lastCertsFetchAt < 60_000) {
    return cachedCerts;
  }
  lastCertsFetchAt = now;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const resp = await fetch(GOOGLE_CERTS_URL, { signal: controller.signal });
    if (!resp.ok) {
      throw new Error('Failed to fetch Firebase public certificates.');
    }
    const certs = await resp.json();
    const cacheControl = resp.headers.get('cache-control') || '';
    const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
    const maxAgeSec = maxAgeMatch ? Math.min(Math.max(Number(maxAgeMatch[1]), 300), 86400) : 3600;
    cachedCerts = certs;
    cachedCertsExpiresAt = now + maxAgeSec * 1000;
    return certs;
  } finally {
    clearTimeout(timer);
  }
}

async function verifyFirebaseIdToken(idToken) {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed JWT.');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(decodeBase64Url(headerB64).toString('utf8'));
  const payload = JSON.parse(decodeBase64Url(payloadB64).toString('utf8'));

  if (!header || header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Invalid JWT header.');
  }

  let certs = await fetchGooglePublicCerts(false);
  let cert = certs && typeof certs === 'object' ? certs[header.kid] : undefined;
  if (!cert) {
    certs = await fetchGooglePublicCerts(true);
    cert = certs && typeof certs === 'object' ? certs[header.kid] : undefined;
  }
  if (typeof cert !== 'string' || !cert.includes('BEGIN CERTIFICATE')) {
    throw new Error('Unknown JWT signing key.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const isValidSig = verifier.verify(cert, decodeBase64Url(sigB64));
  if (!isValidSig) {
    throw new Error('Invalid JWT signature.');
  }

  const projectId = getFirebaseProjectId();
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    !payload ||
    payload.aud !== projectId ||
    payload.iss !== `https://securetoken.google.com/${projectId}` ||
    typeof payload.sub !== 'string' ||
    payload.sub.length === 0 ||
    payload.sub.length > 128 ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 300 ||
    typeof payload.auth_time !== 'number' ||
    payload.auth_time > nowSec + 300
  ) {
    throw new Error('Invalid JWT claims.');
  }

  return {
    ...payload,
    uid: payload.sub,
  };
}

export function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

export function normalizePayCode(raw) {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function extractCandidateCodes(fields) {
  const found = new Set();
  const pattern = /(?:NTM|NAP)[-\s]?[0-9]{4}[-\s]?[0-9]{4}/gi;
  for (const field of fields) {
    if (!field || typeof field !== 'string') continue;
    const matches = field.match(pattern);
    if (matches) {
      for (const m of matches) {
        const norm = normalizePayCode(m);
        if (norm.length >= 7 && norm.length <= 24) {
          found.add(norm);
        }
      }
    }
  }
  return Array.from(found);
}

export function upsertTransaction(record) {
  if (txById.has(record.id)) return false;
  txById.set(record.id, record);
  txStore.unshift(record);
  if (txStore.length > MAX_STORED_TXS) {
    const removed = txStore.pop();
    if (removed) txById.delete(removed.id);
  }
  return true;
}

export function getStoredTransactions() {
  return txStore.slice(0, 100);
}

export function safeCompareSecret(provided, expected) {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function parseSePayWebhookBody(raw, source) {
  const rawId = Number(raw.id);
  if (!Number.isFinite(rawId) || rawId <= 0) return null;

  const transferType =
    typeof raw.transferType === 'string'
      ? raw.transferType.toLowerCase()
      : source === 'api' && Number(raw.amount_in ?? 0) > 0
      ? 'in'
      : '';
  if (transferType !== 'in') return null;

  const amountVal =
    typeof raw.transferAmount === 'number'
      ? raw.transferAmount
      : Number(raw.transferAmount ?? raw.amount_in ?? 0);
  if (!Number.isFinite(amountVal) || amountVal <= 0) return null;

  const gateway = String(raw.gateway ?? raw.bank_brand_name ?? 'VietinBank').slice(0, 60);
  const transactionDate = String(raw.transactionDate ?? raw.transaction_date ?? '').slice(0, 40);
  const accountNumber = String(raw.accountNumber ?? raw.account_number ?? '').slice(0, 40);
  const content = String(raw.content ?? raw.transaction_content ?? '').slice(0, 400);
  const description = String(raw.description ?? '').slice(0, 400);
  const code = typeof raw.code === 'string' ? raw.code.slice(0, 60) : '';
  const referenceCode = String(raw.referenceCode ?? raw.reference_number ?? '').slice(0, 80);

  const normalizedCodes = extractCandidateCodes([code, content, description]);
  if (code) {
    const cleanCode = normalizePayCode(code);
    if (cleanCode.length >= 4 && cleanCode.length <= 28 && !normalizedCodes.includes(cleanCode)) {
      normalizedCodes.push(cleanCode);
    }
  }

  return {
    id: Math.trunc(rawId),
    gateway,
    transactionDate,
    accountNumber,
    transferAmount: Math.round(amountVal),
    content,
    description,
    code,
    normalizedCodes,
    referenceCode,
    receivedAt: new Date().toISOString(),
    source,
  };
}

export async function syncFromSePayUserApi(force) {
  const apiToken = (process.env.SEPAY_API_TOKEN || '').trim();
  if (!apiToken) return { synced: 0, skipped: true };

  const now = Date.now();
  if (!force && now - lastApiSyncAt < 8_000) {
    return { synced: 0, skipped: true };
  }
  lastApiSyncAt = now;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const resp = await fetch('https://my.sepay.vn/userapi/transactions/list?limit=30', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${apiToken}`,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    if (!resp.ok) return { synced: 0, skipped: false };
    const data = await resp.json();
    if (!data || !Array.isArray(data.transactions)) return { synced: 0, skipped: false };

    let synced = 0;
    for (const item of data.transactions) {
      if (!item || typeof item !== 'object') continue;
      const parsed = parseSePayWebhookBody(item, 'api');
      if (parsed && upsertTransaction(parsed)) {
        synced += 1;
      }
    }
    return { synced, skipped: false };
  } catch {
    return { synced: 0, skipped: false };
  } finally {
    clearTimeout(timer);
  }
}

export async function verifyBearerToken(req) {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) {
    return { error: 'Vui lòng đăng nhập để tiếp tục.', status: 401 };
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    return { error: 'Phiên đăng nhập không hợp lệ.', status: 401 };
  }
  try {
    const decoded = await verifyFirebaseIdToken(idToken);
    return { token: decoded };
  } catch {
    return { error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', status: 401 };
  }
}

export function isAdminToken(token) {
  return Boolean(
    token &&
      token.email_verified &&
      token.email &&
      token.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );
}

export async function readJsonBody(req) {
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
        resolve(null);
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
