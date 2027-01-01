import { useMemo, useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import type { ServicePackage } from '../types/store';
import {
  calculateUpgradeMaterials,
  formatNumber,
  formatVND,
  getDiscountedPrice,
  getServiceDurationDays,
} from '../lib/format';

interface MaterialCalculatorProps {
  services: ServicePackage[];
  onAddServiceSets: (pkg: ServicePackage, sets: number) => void;
}

export function MaterialCalculator({
  services,
  onAddServiceSets,
}: MaterialCalculatorProps) {
  const [kind, setKind] = useState<'barn' | 'silo'>('barn');
  const [currentInput, setCurrentInput] = useState('500');
  const [targetInput, setTargetInput] = useState('1000');

  const kindPackages = useMemo(() => {
    const matching = services.filter(
      (s) => s.active && s.category === kind && s.inStock !== false
    );
    return matching
      .map((pkg) => ({
        pkg,
        days: getServiceDurationDays(pkg.code, pkg.unitLabel, pkg.title) ?? 0,
      }))
      .sort((a, b) => a.days - b.days);
  }, [services, kind]);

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

  // Pick equivalent package duration:
  // 1 set -> 1 ngày, 2..15 sets -> 15 ngày, >15 sets -> 30 ngày (scaled qty if >30 sets)
  const recommendation = useMemo(() => {
    if (result.setsOf89 <= 0 || kindPackages.length === 0) return null;

    const pkg1 = kindPackages.find((p) => p.days === 1)?.pkg;
    const pkg15 = kindPackages.find((p) => p.days === 15)?.pkg;
    const pkg30 = kindPackages.find((p) => p.days === 30)?.pkg;

    if (result.setsOf89 <= 1 && pkg1) {
      return {
        pkg: pkg1,
        qty: 1,
        days: 1,
        label: '1 ngày',
        note: 'Nhu cầu nhỏ (1 bộ 89 món)',
      };
    }

    if (result.setsOf89 <= 15 && pkg15) {
      return {
        pkg: pkg15,
        qty: 1,
        days: 15,
        label: '15 ngày',
        note: `Vừa đủ cho ${result.setsOf89} bộ 89 món`,
      };
    }

    if (pkg30) {
      const qty = Math.max(1, Math.ceil(result.setsOf89 / 30));
      return {
        pkg: pkg30,
        qty,
        days: 30 * qty,
        label: qty > 1 ? `30 ngày × ${qty}` : '30 ngày',
        note:
          qty > 1
            ? `Đủ cho ${result.setsOf89} bộ 89 món (${qty} chu kỳ 30 ngày)`
            : `Tiết kiệm nhất cho ${result.setsOf89} bộ 89 món`,
      };
    }

    if (pkg15) {
      const qty = Math.max(1, Math.ceil(result.setsOf89 / 15));
      return {
        pkg: pkg15,
        qty,
        days: 15 * qty,
        label: qty > 1 ? `15 ngày × ${qty}` : '15 ngày',
        note: `Đủ cho ${result.setsOf89} bộ 89 món`,
      };
    }

    const fallback = kindPackages[kindPackages.length - 1];
    return {
      pkg: fallback.pkg,
      qty: 1,
      days: fallback.days || 1,
      label: fallback.days ? `${fallback.days} ngày` : fallback.pkg.unitLabel,
      note: `Gói phù hợp cho ${result.setsOf89} bộ 89 món`,
    };
  }, [kindPackages, result.setsOf89]);

  const alternativePackages = useMemo(() => {
    const pkg15 = kindPackages.find((p) => p.days === 15)?.pkg;
    const pkg30 = kindPackages.find((p) => p.days === 30)?.pkg;
    return [
      pkg15 ? { pkg: pkg15, days: 15 } : null,
      pkg30 ? { pkg: pkg30, days: 30 } : null,
    ].filter((x): x is { pkg: ServicePackage; days: number } => x !== null);
  }, [kindPackages]);

  const handleNumericChange = (raw: string, setter: (v: string) => void) => {
    const cleaned = raw.replace(/\D/g, '').slice(0, 5);
    setter(cleaned);
  };

  const materialNames =
    kind === 'barn' ? 'bu-lông, ván gỗ và băng keo' : 'đinh, bảng gỗ và ốc vít';

  return (
    <div id="calculator" className="mt-10 sm:mt-12 bg-white border border-[#D8E5DA] rounded-2xl p-5 sm:p-8 shadow-[0_10px_28px_-20px_rgba(27,94,55,0.2)]">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
        <div className="lg:col-span-5">
          <p className="text-xs font-semibold text-[#1B5E37] mb-1.5">Công cụ ước tính nhanh</p>
          <h3 className="font-display text-xl sm:text-2xl font-bold text-[#1A2820] mb-2.5 sm:mb-3">
            Tính vật liệu nâng kho Barn / Silo
          </h3>
          <p className="text-sm text-[#4F6357] leading-relaxed mb-5 sm:mb-6">
            Nhập sức chứa hiện tại và mục tiêu để xem số lần nâng, lượng vật phẩm từng loại và số bộ 89
            món cần đặt theo chuẩn Hay Day.
          </p>

          <div className="inline-flex p-1 bg-[#EDF6F0] border border-[#D8E5DA] rounded-xl mb-5">
            <button
              type="button"
              onClick={() => setKind('barn')}
              className={`px-4 h-9 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                kind === 'barn' ? 'bg-white text-[#1B5E37] shadow-xs' : 'text-[#4F6357] hover:text-[#1A2820]'
              }`}
            >
              Kho Barn
            </button>
            <button
              type="button"
              onClick={() => setKind('silo')}
              className={`px-4 h-9 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                kind === 'silo' ? 'bg-white text-[#1B5E37] shadow-xs' : 'text-[#4F6357] hover:text-[#1A2820]'
              }`}
            >
              Kho Silo
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3.5 sm:gap-4">
            <label className="block">
              <span className="block text-xs font-semibold text-[#4F6357] mb-1.5">Hiện tại</span>
              <input
                type="text"
                inputMode="numeric"
                placeholder="Ví dụ: 500"
                value={currentInput}
                onChange={(e) => handleNumericChange(e.target.value, setCurrentInput)}
                className="w-full px-3 h-11 font-mono text-sm font-semibold tabular-nums bg-[#FAF7EF] border border-[#D8E5DA] rounded-xl text-[#1A2820] focus:outline-none focus:border-[#1B5E37]"
              />
            </label>
            <label className="block">
              <span className="block text-xs font-semibold text-[#4F6357] mb-1.5">Mục tiêu</span>
              <input
                type="text"
                inputMode="numeric"
                placeholder="Ví dụ: 2000"
                value={targetInput}
                onChange={(e) => handleNumericChange(e.target.value, setTargetInput)}
                className="w-full px-3 h-11 font-mono text-sm font-semibold tabular-nums bg-[#FAF7EF] border border-[#D8E5DA] rounded-xl text-[#1A2820] focus:outline-none focus:border-[#1B5E37]"
              />
            </label>
          </div>
        </div>

        <div className="lg:col-span-7 lg:pl-8 lg:border-l border-[#D8E5DA]">
          {isInvalid ? (
            <div className="py-10 text-center text-sm text-[#4F6357]">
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
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 sm:gap-5 pb-5 sm:pb-6 border-b border-[#D8E5DA]">
                <div>
                  <p className="text-xs text-[#4F6357] mb-1">Số lần nâng</p>
                  <p className="font-mono text-2xl font-bold text-[#1A2820] tabular-nums">
                    {formatNumber(result.steps)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#4F6357] mb-1">Mỗi loại vật liệu</p>
                  <p className="font-mono text-2xl font-bold text-[#1A2820] tabular-nums">
                    {formatNumber(result.perMaterial)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#4F6357] mb-1">Tổng vật phẩm</p>
                  <p className="font-mono text-2xl font-bold text-[#1A2820] tabular-nums">
                    {formatNumber(result.totalItems)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#4F6357] mb-1">Số bộ 89 món</p>
                  <p className="font-mono text-2xl font-bold text-[#1B5E37] tabular-nums">
                    {formatNumber(result.setsOf89)} bộ
                  </p>
                </div>
              </div>

              <div className="pt-5 space-y-4">
                <div>
                  <p className="text-xs text-[#4F6357] mb-2">
                    Bao gồm {formatNumber(result.perMaterial)} món mỗi loại: {materialNames}.
                  </p>
                  {recommendation && (
                    <div className="rounded-xl border border-[#BFD8C6] bg-[#EDF6F0] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#1B5E37]">
                          Đề xuất tương đương cho mục tiêu này
                        </p>
                        <p className="text-sm sm:text-base font-extrabold text-[#1A2820] mt-0.5">
                          Gói {recommendation.label}
                          <span className="ml-2 font-price text-[#DC2626] dark:text-[#F87171] tabular-nums">
                            {formatVND(
                              getDiscountedPrice(
                                recommendation.pkg.price,
                                recommendation.pkg.discountPercent,
                                recommendation.pkg.discountAmount
                              ) * recommendation.qty
                            )}
                          </span>
                        </p>
                        <p className="text-xs text-[#4F6357] mt-0.5">
                          {recommendation.note} · Add cố định 1 acc - Úp tay
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAddServiceSets(recommendation.pkg, recommendation.qty)}
                        className="inline-flex items-center justify-center gap-2 px-5 h-10 text-sm font-bold text-white bg-[#1B5E37] rounded-xl hover:bg-[#14482a] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <ShoppingBag className="w-4 h-4 shrink-0" />
                        <span>Thêm gói {recommendation.label}</span>
                      </button>
                    </div>
                  )}
                </div>

                {alternativePackages.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-xs text-[#4F6357] mr-1">Chọn nhanh gói khác:</span>
                    {alternativePackages.map(({ pkg, days }) => {
                      const price = getDiscountedPrice(
                        pkg.price,
                        pkg.discountPercent,
                        pkg.discountAmount
                      );
                      const isRecommended = recommendation?.pkg.id === pkg.id && recommendation.qty === 1;
                      return (
                        <button
                          key={pkg.id}
                          type="button"
                          onClick={() => onAddServiceSets(pkg, 1)}
                          className={`inline-flex items-center gap-1.5 px-3.5 h-9 text-xs font-semibold rounded-xl border transition-colors cursor-pointer ${
                            isRecommended
                              ? 'border-[#BFD8C6] bg-[#EDF6F0] text-[#1B5E37]'
                              : 'border-[#D8E5DA] bg-[#FAF7EF] text-[#1A2820] hover:bg-[#EDF6F0]'
                          }`}
                        >
                          <span>{days} ngày</span>
                          <span className="font-price font-bold text-[#DC2626] dark:text-[#F87171] tabular-nums">
                            {formatVND(price)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
