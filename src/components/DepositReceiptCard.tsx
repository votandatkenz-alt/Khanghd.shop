import { CheckCircle2, ExternalLink } from 'lucide-react';
import { formatVND, SHOP_CONTACT } from '../lib/format';

interface DepositReceiptCardProps {
  orderCode: string;
  amountReceived?: number;
  fullTotal?: number;
  remainingAmount?: number;
  isDeposit: boolean;
  gateway?: string;
  referenceCode?: string;
  transactionDate?: string;
  confirmedBy?: 'sepay' | 'admin';
  compact?: boolean;
}

export function DepositReceiptCard({
  orderCode,
  amountReceived,
  fullTotal,
  remainingAmount,
  isDeposit,
  gateway,
  referenceCode,
  transactionDate,
  confirmedBy = 'sepay',
  compact = false,
}: DepositReceiptCardProps) {
  const zaloPhone = SHOP_CONTACT.zalo.replace(/\D/g, '');
  const zaloUrl = `https://zalo.me/${zaloPhone}`;

  return (
    <div
      className={`rounded-xl border-2 border-[#1E6B43]/35 bg-[#F4FAF6] overflow-hidden ${
        compact ? 'text-[11px]' : 'text-xs'
      }`}
    >
      <div className="bg-[#1E6B43] text-white px-3.5 py-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <p className="font-bold tracking-tight truncate">
            {isDeposit ? 'BILL ĐÃ NHẬN CỌC' : 'BILL ĐÃ THANH TOÁN'}
          </p>
        </div>
        <span className="font-mono font-semibold text-[10px] bg-white/15 px-2 py-0.5 rounded shrink-0">
          {confirmedBy === 'sepay' ? 'SePay Tự động' : 'Shop xác nhận'}
        </span>
      </div>

      <div className="p-3.5 space-y-1.5">
        <div className="flex justify-between gap-2">
          <span className="text-[#526056]">Mã đơn hàng</span>
          <span className="font-mono font-bold text-[#18241C]">#{orderCode}</span>
        </div>
        {typeof amountReceived === 'number' && (
          <div className="flex justify-between gap-2">
            <span className="text-[#526056]">
              {isDeposit ? 'Số tiền đã cọc' : 'Số tiền đã nhận'}
            </span>
            <span className="font-mono font-bold text-[#1E6B43] tabular-nums">
              {formatVND(amountReceived)}
            </span>
          </div>
        )}
        {isDeposit &&
          typeof amountReceived === 'number' &&
          typeof fullTotal === 'number' &&
          fullTotal > amountReceived && (
          <>
            <div className="flex justify-between gap-2">
              <span className="text-[#526056]">Tổng giá trị đơn</span>
              <span className="font-mono font-medium text-[#18241C] tabular-nums">
                {formatVND(fullTotal)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-[#526056]">Còn lại khi nhận acc</span>
              <span className="font-mono font-semibold text-[#18241C] tabular-nums">
                {formatVND(remainingAmount ?? Math.max(0, fullTotal - amountReceived))}
              </span>
            </div>
          </>
        )}
        {gateway && (
          <div className="flex justify-between gap-2">
            <span className="text-[#526056]">Ngân hàng</span>
            <span className="font-medium text-[#18241C]">{gateway}</span>
          </div>
        )}
        {referenceCode && (
          <div className="flex justify-between gap-2">
            <span className="text-[#526056]">Mã tham chiếu</span>
            <span className="font-mono font-medium text-[#18241C] break-all text-right">
              {referenceCode}
            </span>
          </div>
        )}
        {transactionDate && (
          <div className="flex justify-between gap-2">
            <span className="text-[#526056]">Thời gian</span>
            <span className="font-mono text-[#18241C] tabular-nums">{transactionDate}</span>
          </div>
        )}

        {isDeposit && (
          <div className="mt-2.5 pt-2.5 border-t border-[#1E6B43]/20 space-y-2">
            <p className="font-bold text-[#7A4F01] leading-snug">
              Ưu tiên kết bạn Zalo với admin để nhận thông báo ngay khi có acc!
            </p>
            <div className="flex items-center gap-1.5">
              <a
                href={zaloUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#0068FF] text-white font-semibold hover:opacity-90 transition-opacity"
              >
                <span>Kết bạn Zalo admin</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
