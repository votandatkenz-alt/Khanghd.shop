import { AlertTriangle, BookOpen, CheckCircle2, Clock, X } from 'lucide-react';

export const UPGRADE_GUIDE_STORAGE_KEY = 'ntm_upgrade_guide_read_v1';

interface UpgradeGuideModalProps {
  open: boolean;
  onDismiss: () => void;
}

const STEPS = [
  {
    step: 'Bước 1',
    text: 'Chọn gói nâng kho bạn muốn mua.',
  },
  {
    step: 'Bước 2',
    text: 'Điền mã # trang trại.',
  },
  {
    step: 'Bước 3',
    text: 'Kiểm tra trạng thái đơn hàng. Shop cập nhật đơn hàng sau khi gửi yêu cầu kết bạn và thông báo level + ảnh của acc treo đồ ở mục trạng thái đơn hàng.',
  },
  {
    step: 'Bước 4',
    text: 'Bạn chấp nhận kết bạn và qua mua. Đồ có từ 7:00 sáng, mua trước 22:00 tối cùng ngày; sau 22h bạn không mua hôm sau sẽ không có đồ.',
  },
] as const;

export function UpgradeGuideModal({ open, onDismiss }: UpgradeGuideModalProps) {
  if (!open) return null;

  const handleMarkRead = () => {
    try {
      window.localStorage.setItem(UPGRADE_GUIDE_STORAGE_KEY, '1');
    } catch {
      // ignore storage errors
    }
    onDismiss();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upgrade-guide-title"
    >
      <div className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-[#DCE5DC] bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-[#14532D] to-[#1E6B43] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 id="upgrade-guide-title" className="font-display text-lg font-bold leading-snug">
                Hướng dẫn mua Nâng kho - Mở đất
              </h2>
              <p className="text-xs text-emerald-100">Vui lòng đọc kỹ 4 bước trước khi đặt gói</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleMarkRead}
            className="rounded-lg p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
            aria-label="Đóng hướng dẫn"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[70vh] space-y-3 overflow-y-auto px-5 py-4">
          {STEPS.map((item, idx) => (
            <div
              key={item.step}
              className="flex items-start gap-3 rounded-2xl border border-[#E2EBE2] bg-[#F7FAF7] p-3.5"
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1E6B43] font-price text-xs font-extrabold text-white">
                {idx + 1}
              </span>
              <div className="text-sm leading-relaxed text-[#18241C]">
                <span className="font-semibold text-[#1E6B43]">{item.step}:</span> {item.text}
              </div>
            </div>
          ))}

          <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950">
            <p className="flex items-center gap-1.5 font-semibold text-amber-900">
              <Clock className="h-4 w-4 shrink-0" />
              Reset giới hạn mua lúc 7:00 sáng mỗi ngày
            </p>
            <p className="mt-1.5 leading-relaxed text-amber-900">
              Mỗi ngày <strong>7:00 sáng</strong> game sẽ reset lại giới hạn mua.{' '}
              <strong>Barn / Silo / Land chỉ được chọn 1 loại.</strong> Hãy lưu ý trước khi mua.
              Tránh trường hợp mua nhiều gói cùng 1 mã/ngày.
            </p>
          </div>

          <div className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs leading-relaxed text-rose-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <div className="space-y-1">
              <p>
                <strong>Gói 15 ngày &amp; 30 ngày:</strong> Vui lòng mua trước <strong>22h tối</strong>,
                đồ được treo lại sau <strong>7:00 sáng</strong> mỗi ngày.{' '}
                <strong>Mua đồ sau 22:00 tối hôm sau sẽ không có đồ.</strong>
              </p>
              <p>
                <strong>Gói 1 ngày:</strong> Lưu ý mua trước <strong>22:00 tối</strong> cùng ngày.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#E6ECE6] bg-[#F9FBF9] px-5 py-3.5">
          <button
            type="button"
            onClick={handleMarkRead}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#1E6B43] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#175736] sm:w-auto"
          >
            <CheckCircle2 className="h-4 w-4" />
            Đã đọc (Bỏ qua)
          </button>
        </div>
      </div>
    </div>
  );
}
