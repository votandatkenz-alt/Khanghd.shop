import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

export const ADMIN_EMAIL = 'votandatkenz@gmail.com';

export const SEPAY_BANK_CODE = (process.env.SEPAY_BANK_CODE || 'ICB').trim().slice(0, 20);
export const SEPAY_ACCOUNT_NUMBER = (process.env.SEPAY_ACCOUNT_NUMBER || '109889172856')
  .replace(/\D/g, '')
  .slice(0, 30);
export const SEPAY_ACCOUNT_HOLDER = (process.env.SEPAY_ACCOUNT_HOLDER || 'NGUYEN VI KHANG')
  .trim()
  .slice(0, 80);

export interface SePayTransactionRecord {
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

export interface ApiResponse extends ServerResponse {
  status?: (code: number) => ApiResponse;
  json?: (body: unknown) => void;
}

export interface ApiRequest extends IncomingMessage {
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
}

const MAX_STORED_TXS = 200;
const txStore: SePayTransactionRecord[] = [];
const txById = new Map<number, SePayTransactionRecord>();
let lastApiSyncAt = 0;

function getFirebaseProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID) return process.env.FIREBASE_PROJECT_ID;
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { projectId: string };
  return parsed.projectId;
}

function getAdminAuth() {
  const app =
    getApps().length > 0 ? getApp() : initializeApp({ projectId: getFirebaseProjectId() });
  return getAuth(app);
}

export function sendJson(res: ApiResponse, statusCode: number, payload: unknown): void {
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

export function normalizePayCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function extractCandidateCodes(fields: Array<string | null | undefined>): string[] {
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

export function upsertTransaction(record: SePayTransactionRecord): boolean {
  if (txById.has(record.id)) return false;
  txById.set(record.id, record);
  txStore.unshift(record);
  if (txStore.length > MAX_STORED_TXS) {
    const removed = txStore.pop();
    if (removed) txById.delete(removed.id);
  }
  return true;
}

export function getStoredTransactions(): SePayTransactionRecord[] {
  return txStore.slice(0, 100);
}

export function safeCompareSecret(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function parseSePayWebhookBody(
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

export async function syncFromSePayUserApi(
  force: boolean
): Promise<{ synced: number; skipped: boolean }> {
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

export async function verifyBearerToken(
  req: ApiRequest
): Promise<{ token?: DecodedIdToken; error?: string; status?: number }> {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) {
    return { error: 'Vui lòng đăng nhập để tiếp tục.', status: 401 };
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    return { error: 'Phiên đăng nhập không hợp lệ.', status: 401 };
  }
  try {
    const decoded = await getAdminAuth().verifyIdToken(idToken);
    return { token: decoded };
  } catch {
    return { error: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', status: 401 };
  }
}

export function isAdminToken(token: DecodedIdToken | undefined): boolean {
  return Boolean(
    token &&
      token.email_verified &&
      token.email &&
      token.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );
}

export async function readJsonBody(req: ApiRequest): Promise<Record<string, unknown> | null> {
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
        resolve(null);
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
