import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ADMIN_EMAIL = 'votandatkenz@gmail.com';
const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Load public Firebase projectId (no IAM required for verifyIdToken)
const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf8')) as {
  projectId: string;
};

const adminApp =
  getApps().length > 0 ? getApp() : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

const SEPAY_BANK_CODE = (process.env.SEPAY_BANK_CODE || 'ICB').trim().slice(0, 20);
const SEPAY_ACCOUNT_NUMBER = (process.env.SEPAY_ACCOUNT_NUMBER || '109889172856')
  .replace(/\D/g, '')
  .slice(0, 30);
const SEPAY_ACCOUNT_HOLDER = (process.env.SEPAY_ACCOUNT_HOLDER || 'NGUYEN VI KHANG')
  .trim()
  .slice(0, 80);

interface SePayTransactionRecord {
  id: number;
  gateway: string;
  transactionDate: string;
  accountNumber: string;
  transferAmount: number;
  content: string;
  description: string;
  code: string;
  normalizedCodes: string[];
  referenceCode: string;
  receivedAt: string;
  source: 'webhook' | 'api';
}

const MAX_STORED_TXS = 200;
const txStore: SePayTransactionRecord[] = [];
const txById = new Map<number, SePayTransactionRecord>();
let lastApiSyncAt = 0;

function normalizePayCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function extractCandidateCodes(fields: Array<string | null | undefined>): string[] {
  const found = new Set<string>();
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

function upsertTransaction(record: SePayTransactionRecord): boolean {
  if (txById.has(record.id)) return false;
  txById.set(record.id, record);
  txStore.unshift(record);
  if (txStore.length > MAX_STORED_TXS) {
    const removed = txStore.pop();
    if (removed) txById.delete(removed.id);
  }
  return true;
}

function safeCompareSecret(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function parseSePayWebhookBody(
  raw: Record<string, unknown>,
  source: 'webhook' | 'api'
): SePayTransactionRecord | null {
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

async function syncFromSePayUserApi(force: boolean): Promise<{ synced: number; skipped: boolean }> {
  const apiToken = (process.env.SEPAY_API_TOKEN || '').trim();
  if (!apiToken) return { synced: 0, skipped: true };

  const now = Date.now();
  if (!force && now - lastApiSyncAt < 10_000) {
    return { synced: 0, skipped: true };
  }
  lastApiSyncAt = now;

  // Hardcoded allowlisted SePay endpoint to prevent SSRF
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
    const data = (await resp.json()) as { transactions?: unknown };
    if (!Array.isArray(data.transactions)) return { synced: 0, skipped: false };

    let synced = 0;
    for (const item of data.transactions) {
      if (!item || typeof item !== 'object') continue;
      const parsed = parseSePayWebhookBody(item as Record<string, unknown>, 'api');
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

interface AuthedRequest extends Request {
  decodedToken?: DecodedIdToken;
}

async function requireFirebaseAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Vui lòng đăng nhập Google để tiếp tục.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ.' });
    return;
  }
  try {
    req.decodedToken = await adminAuth.verifyIdToken(token);
    next();
  } catch {
    res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.' });
  }
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const token = req.decodedToken;
  if (
    !token ||
    !token.email_verified ||
    !token.email ||
    token.email.toLowerCase() !== ADMIN_EMAIL.toLowerCase()
  ) {
    res.status(403).json({ error: 'Chỉ quản trị viên mới có quyền truy cập mục SePay.' });
    return;
  }
  next();
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '128kb' }));

  // Public non-secret SePay configuration
  app.get('/api/sepay/config', (_req: Request, res: Response) => {
    res.json({
      bankCode: SEPAY_BANK_CODE,
      bankName: 'VietinBank',
      accountNumber: SEPAY_ACCOUNT_NUMBER,
      accountHolder: SEPAY_ACCOUNT_HOLDER,
      webhookConfigured: Boolean((process.env.SEPAY_WEBHOOK_API_KEY || '').trim()),
      apiTokenConfigured: Boolean((process.env.SEPAY_API_TOKEN || '').trim()),
    });
  });

  // SePay Webhook health probe (returns 200 JSON instead of SPA fallback)
  app.get(['/api/sepay/webhook', '/api/sepay/webhook/'], (_req: Request, res: Response) => {
    res.status(200).json({
      ok: true,
      endpoint: '/api/sepay/webhook',
      method: 'POST required',
      webhookConfigured: Boolean((process.env.SEPAY_WEBHOOK_API_KEY || '').trim()),
    });
  });

  // SePay Webhook endpoint (https://my.sepay.vn -> Webhooks)
  app.post(['/api/sepay/webhook', '/api/sepay/webhook/'], (req: Request, res: Response) => {
    const expectedKey = (process.env.SEPAY_WEBHOOK_API_KEY || '').trim();
    if (!expectedKey) {
      res.status(503).json({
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
      res.status(401).json({ success: false, error: 'Unauthorized webhook request.' });
      return;
    }

    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ success: false, error: 'Invalid JSON payload.' });
      return;
    }

    const parsed = parseSePayWebhookBody(body, 'webhook');
    if (parsed) {
      upsertTransaction(parsed);
    }

    // SePay requires HTTP 200 with { "success": true } within 30 seconds
    res.status(200).json({ success: true });
  });

  // Authenticated customer endpoint: check whether a specific order/topup code has received payment
  app.get(
    '/api/sepay/check/:code',
    requireFirebaseAuth,
    async (req: AuthedRequest, res: Response) => {
      const rawCode = String(req.params.code || '').trim().toUpperCase();
      if (!/^[A-Z0-9-]{4,28}$/.test(rawCode)) {
        res.status(400).json({ error: 'Mã đơn không hợp lệ.' });
        return;
      }
      const normCode = normalizePayCode(rawCode);

      if ((process.env.SEPAY_API_TOKEN || '').trim()) {
        await syncFromSePayUserApi(false);
      }

      const matched = txStore.filter(
        (tx) =>
          tx.normalizedCodes.includes(normCode) ||
          normalizePayCode(tx.content).includes(normCode)
      );

      res.json({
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
  );

  // Admin-only endpoint: view all recent SePay incoming transactions & optionally sync from SePay API
  app.get(
    '/api/sepay/transactions',
    requireFirebaseAuth,
    requireAdmin,
    async (req: AuthedRequest, res: Response) => {
      const shouldSync = req.query.sync === '1';
      let syncedCount = 0;
      if (shouldSync && (process.env.SEPAY_API_TOKEN || '').trim()) {
        const result = await syncFromSePayUserApi(true);
        syncedCount = result.synced;
      }

      res.json({
        webhookConfigured: Boolean((process.env.SEPAY_WEBHOOK_API_KEY || '').trim()),
        apiTokenConfigured: Boolean((process.env.SEPAY_API_TOKEN || '').trim()),
        syncedCount,
        transactions: txStore.slice(0, 100),
      });
    }
  );

  // Frontend middleware / static serving
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'Not found' });
        return;
      }
      const indexFile = path.resolve(distDir, 'index.html');
      if (indexFile.startsWith(distDir + path.sep) && fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Shop Khang Hayday server listening on http://localhost:${PORT}`);
  });
}

void startServer();
