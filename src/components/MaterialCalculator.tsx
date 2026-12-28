import { useMemo, useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import type { ServicePackage } from '../types/store';
import { calculateUpgradeMaterials, formatNumber, formatVND } from '../lib/format';

interface MaterialCalculatorProps {
  barnPackage: ServicePackage | undefined;
  siloPackage: ServicePackage | undefined;
  onAddServiceSets: (pkg: ServicePackage, sets: number) => void;
}

export function MaterialCalculator({
  barnPackage,
  siloPackage,
  onAddServiceSets,
}: MaterialCalculatorProps) {
  const [kind, setKind] = useState<'barn' | 'silo'>('barn');
  const [currentInput, setCurrentInput] = useState('500');
  const [targetInput, setTargetInput] = useState('1000');

  const selectedPkg = kind === 'barn' ? barnPackage : siloPackage;

  const parsedCurrent = currentInput.trim() === '' ? NaN : Number(currentInput);
  const parsedTarget = targetInput.trim() === '' ? NaN : Number(targetInput);
  const isInvalid =
    Number.isNaN(parsedCurrent) ||
    Number.isNaN(parsedTarget) ||
    parsedCurrent < 50 ||
    parsedTarget > 25000 ||
    parsedTarget <= parsedCurrent;

  const result = useMemo(
    () =>
      isInvalid
        ? { steps: 0, perMaterial: 0, totalItems: 0, setsOf89: 0 }
        : calculateUpgradeMaterials(parsedCurrent, parsedTarget),
    [isInvalid, parsedCurrent, parsedTarget]
  );

  const handleNumericChange = (raw: string, setter: (v: string) => void) => {
    const cleaned = raw.replace(/\D/g, '').slice(0, 5);
    setter(cleaned);
  };

  const materialNames =
    kind === 'barn' ? 'bu-lông, ván gỗ và băng keo' : 'đinh, bảng gỗ và ốc vít';

  return (
    <div id="calculator" className="mt-12 bg-white border border-[#E2E6DF] rounded-2xl p-6 sm:p-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5">
          <p className="text-xs font-medium text-[#526056] mb-2">Công cụ ước tính nhanh</p>
          <h3 className="font-display text-xl sm:text-2xl font-bold text-[#18241C] mb-3">
            Tính vật liệu nâng kho Barn / Silo
          </h3>
          <p className="text-sm text-[#526056] leading-relaxed mb-6">
            Nhập sức chứa hiện tại và mục tiêu để xem số lần nâng, lượng vật phẩm từng loại và số bộ 89
            món cần đặt theo chuẩn Hay Day.
          </p>

          <div className="inline-flex p-1 bg-[#EFF2EC] rounded-lg mb-5">
            <button
              type="button"
              onClick={() => setKind('barn')}
              className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                kind === 'barn' ? 'bg-white text-[#18241C] shadow-xs' : 'text-[#526056] hover:text-[#18241C]'
              }`}
            >
              Kho Barn
            </button>
            <button
              type="button"
              onClick={() => setKind('silo')}
              className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                kind === 'silo' ? 'bg-white text-[#18241C] shadow-xs' : 'text-[#526056] hover:text-[#18241C]'
              }`}
            >
              Kho Silo
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <label className="block">
              <span className="block text-xs font-medium text-[#526056] mb-1.5">Hiện tại</span>
              <input
                type="text"
                inputMode="numeric"
                placeholder="Ví dụ: 500"
                value={currentInput}
                onChange={(e) => handleNumericChange(e.target.value, setCurrentInput)}
                className="w-full px-3 py-2.5 font-mono text-sm font-semibold tabular-nums bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg text-[#18241C] focus:outline-none focus:border-[#1E6B43]"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-medium text-[#526056] mb-1.5">Mục tiêu</span>
              <input
                type="text"
                inputMode="numeric"
                placeholder="Ví dụ: 2000"
                value={targetInput}
                onChange={(e) => handleNumericChange(e.target.value, setTargetInput)}
                className="w-full px-3 py-2.5 font-mono text-sm font-semibold tabular-nums bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg text-[#18241C] focus:outline-none focus:border-[#1E6B43]"
              />
            </label>
          </div>
        </div>

        <div className="lg:col-span-7 lg:pl-8 lg:border-l border-[#E2E6DF]">
          {isInvalid ? (
            <div className="py-10 text-center text-sm text-[#526056]">
              {currentInput.trim() === '' || targetInput.trim() === ''
                ? 'Hãy nhập sức chứa hiện tại (tối thiểu 50) và mục tiêu (tối đa 25.000).'
                : parsedCurrent < 50
                ? 'Sức chứa hiện tại tối thiểu trong Hay Day là 50.'
                : parsedTarget > 25000
                ? 'Sức chứa mục tiêu tối đa hỗ trợ là 25.000.'
                : 'Mục tiêu sức chứa phải lớn hơn mức hiện tại để tính số vật liệu cần nâng.'}
            </div>
          ) : (
            <div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-5 pb-6 border-b border-[#E2E6DF]">
                <div>
                  <p className="text-xs text-[#526056] mb-1">Số lần nâng</p>
                  <p className="font-mono text-2xl font-semibold text-[#18241C] tabular-nums">
                    {formatNumber(result.steps)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#526056] mb-1">Mỗi loại vật liệu</p>
                  <p className="font-mono text-2xl font-semibold text-[#18241C] tabular-nums">
                    {formatNumber(result.perMaterial)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#526056] mb-1">Tổng vật phẩm</p>
                  <p className="font-mono text-2xl font-semibold text-[#18241C] tabular-nums">
                    {formatNumber(result.totalItems)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#526056] mb-1">Số bộ 89 món</p>
                  <p className="font-mono text-2xl font-semibold text-[#1E6B43] tabular-nums">
                    {formatNumber(result.setsOf89)} bộ
                  </p>
                </div>
              </div>

              <div className="pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-[#526056] mb-1">
                    Bao gồm {formatNumber(result.perMaterial)} món mỗi loại: {materialNames}.
                  </p>
                  <p className="text-sm text-[#18241C]">
                    Gói đề xuất:{' '}
                    <span className="font-mono font-semibold text-[#1E6B43] tabular-nums">
                      15 ngày 30.000đ · 30 ngày 50.000đ
                    </span>
                    <span className="text-xs text-[#526056] block sm:inline sm:ml-2">
                      (Add cố định 1acc - Úp tay)
                    </span>
                  </p>
                </div>

                {selectedPkg && (
                  <button
                    type="button"
                    onClick={() => onAddServiceSets(selectedPkg, 1)}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ShoppingBag className="w-4 h-4 shrink-0" />
                    <span>Chọn gói {selectedPkg.unitLabel} ({formatVND(selectedPkg.price)})</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
