import {
  SEPAY_ACCOUNT_HOLDER,
  SEPAY_ACCOUNT_NUMBER,
  SEPAY_BANK_CODE,
  sendJson,
  type ApiRequest,
  type ApiResponse,
} from './_shared.js';

export default function handler(req: ApiRequest, res: ApiResponse): void {
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }
  sendJson(res, 200, {
    bankCode: SEPAY_BANK_CODE,
    bankName: 'VietinBank',
    accountNumber: SEPAY_ACCOUNT_NUMBER,
    accountHolder: SEPAY_ACCOUNT_HOLDER,
    webhookConfigured: Boolean((process.env.SEPAY_WEBHOOK_API_KEY || '').trim()),
    apiTokenConfigured: Boolean((process.env.SEPAY_API_TOKEN || '').trim()),
  });
}
