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

              <div className="pt-5 space-y-4">
                <div>
                  <p className="text-xs text-[#526056] mb-1.5">
                    Bao gồm {formatNumber(result.perMaterial)} món mỗi loại: {materialNames}.
                  </p>
                  {recommendation && (
                    <div className="rounded-xl border border-[#1E6B43]/25 bg-[#F4FBF6] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#145333]">
                          Đề xuất tương đương cho mục tiêu này
                        </p>
                        <p className="text-sm sm:text-base font-extrabold text-[#18241C] mt-0.5">
                          Gói {recommendation.label}
                          <span className="ml-2 font-price text-[#C2410C] tabular-nums">
                            {formatVND(
                              getDiscountedPrice(
                                recommendation.pkg.price,
                                recommendation.pkg.discountPercent
                              ) * recommendation.qty
                            )}
                          </span>
                        </p>
                        <p className="text-[11px] text-[#526056] mt-0.5">
                          {recommendation.note} · Add cố định 1 acc - Úp tay
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onAddServiceSets(recommendation.pkg, recommendation.qty)}
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-bold text-white bg-[#1E6B43] rounded-xl hover:bg-[#175535] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <ShoppingBag className="w-4 h-4 shrink-0" />
                        <span>Thêm gói {recommendation.label}</span>
                      </button>
                    </div>
                  )}
                </div>

                {alternativePackages.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <span className="text-xs text-[#526056] mr-1">Chọn nhanh gói khác:</span>
                    {alternativePackages.map(({ pkg, days }) => {
                      const price = getDiscountedPrice(pkg.price, pkg.discountPercent);
                      const isRecommended = recommendation?.pkg.id === pkg.id && recommendation.qty === 1;
                      return (
                        <button
                          key={pkg.id}
                          type="button"
                          onClick={() => onAddServiceSets(pkg, 1)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                            isRecommended
                              ? 'border-[#1E6B43] bg-[#E8F3EC] text-[#145333]'
                              : 'border-[#E2E6DF] bg-[#F7F8F5] text-[#18241C] hover:bg-[#EFF2EC]'
                          }`}
                        >
                          <span>{days} ngày</span>
                          <span className="font-price font-bold text-[#C2410C] tabular-nums">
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
