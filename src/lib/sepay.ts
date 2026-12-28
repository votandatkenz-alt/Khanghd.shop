import { SHOP_CONTACT } from './format';

export interface SePayPublicConfig {
  bankCode: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  webhookConfigured: boolean;
  apiTokenConfigured: boolean;
}

export interface SePayMatchedTx {
  id: number;
  gateway: string;
  transactionDate: string;
  transferAmount: number;
  referenceCode: string;
  matchedCode: string;
  source: 'webhook' | 'api';
}

export interface SePayCheckResult {
  code: string;
  normalizedCode: string;
  matched: boolean;
  totalReceived: number;
  transactions: SePayMatchedTx[];
}

export interface SePayAdminTx {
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

export interface SePayAdminListResult {
  webhookConfigured: boolean;
  apiTokenConfigured: boolean;
  syncedCount: number;
  transactions: SePayAdminTx[];
}

export function normalizePayCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Generates an official SePay VietQR image URL (https://qr.sepay.vn/img).
 * Always strips hyphens from `memo` so Vietnamese banking apps keep the payment code intact.
 */
export function buildSePayQrUrl(params: {
  bankCode?: string;
  accountNumber?: string;
  amount: number;
  memo: string;
  accountHolder?: string;
}): string {
  const bank = (params.bankCode || 'ICB').trim() || 'ICB';
  const acc = (params.accountNumber || SHOP_CONTACT.bankAccount).replace(/\D/g, '') || '109889172856';
  const cleanAmount = Math.max(0, Math.round(params.amount));
  const cleanMemo = normalizePayCode(params.memo).slice(0, 40);
  const holder = (params.accountHolder || SHOP_CONTACT.bankHolder).trim().slice(0, 80);

  const query = new URLSearchParams({
    acc,
    bank,
    amount: String(cleanAmount),
    des: cleanMemo,
    template: 'compact',
    holder,
  });
  return `https://qr.sepay.vn/img?${query.toString()}`;
}

export async function fetchSePayPublicConfig(): Promise<SePayPublicConfig | null> {
  try {
    const resp = await fetch('/api/sepay/config');
    if (!resp.ok) return null;
    return (await resp.json()) as SePayPublicConfig;
  } catch {
    return null;
  }
}

export async function checkSePayPayment(
  code: string,
  idToken: string
): Promise<SePayCheckResult | null> {
  const cleanCode = encodeURIComponent(code.trim().toUpperCase());
  const resp = await fetch(`/api/sepay/check/${cleanCode}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  if (!resp.ok) return null;
  return (await resp.json()) as SePayCheckResult;
}

export async function fetchSePayAdminTransactions(
  idToken: string,
  sync = false
): Promise<SePayAdminListResult> {
  const url = sync ? '/api/sepay/transactions?sync=1' : '/api/sepay/transactions';
  const resp = await fetch(url, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  if (!resp.ok) {
    throw new Error('Không thể tải danh sách giao dịch SePay.');
  }
  return (await resp.json()) as SePayAdminListResult;
}

export function buildAutoDepositReceiptText(params: {
  orderCode: string;
  amount: number;
  referenceCode?: string;
  gateway?: string;
  transactionDate?: string;
  isDeposit: boolean;
}): string {
  const header = params.isDeposit
    ? `BILL XÁC NHẬN ĐÃ NHẬN CỌC #${params.orderCode}`
    : `BILL XÁC NHẬN ĐÃ THANH TOÁN #${params.orderCode}`;
  const lines = [
    header,
    `Số tiền đã nhận: ${Math.round(params.amount).toLocaleString('vi-VN')}đ`,
    `Kênh xác nhận: SePay${params.gateway ? ` (${params.gateway})` : ' tự động'}`,
  ];
  if (params.referenceCode) lines.push(`Mã tham chiếu NH: ${params.referenceCode}`);
  if (params.transactionDate) lines.push(`Thời gian: ${params.transactionDate}`);
  if (params.isDeposit) {
    lines.push(
      'Nhận thông báo khi có acc: Ưu tiên kết bạn Zalo với admin để shop báo ngay khi có acc!'
    );
  }
  lines.push(
    'Bạn vui lòng chọn 1 trong 2 hình thức nhận acc ngay bên dưới: (1) Gửi Token hoặc (2) Gửi Gmail (không cần gửi mật khẩu).'
  );
  return lines.join('\n');
}
