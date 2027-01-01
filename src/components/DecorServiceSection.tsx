import { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ImagePlus,
  MailCheck,
  MessageCircle,
  Pencil,
  Power,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { getSupabaseAccessToken } from '../lib/supabaseSdk';
import { uploadImageToSupabaseStorage } from '../lib/supabaseClient';
import { compressImageToDataUrl } from '../lib/image';
import { buildZaloHref, formatVND, SHOP_CONTACT } from '../lib/format';
import type { DecorServiceConfig, ShopSettings } from '../types/store';
import { SafeImage } from './SafeImage';

interface DecorServiceSectionProps {
  config: DecorServiceConfig;
  shopSettings: ShopSettings;
  isAdmin: boolean;
  onSaveConfig: (next: DecorServiceConfig) => Promise<void>;
}

export function DecorServiceSection({
  config,
  shopSettings,
  isAdmin,
  onSaveConfig,
}: DecorServiceSectionProps) {
  const [editOpen, setEditOpen] = useState(false);
  const [draft, setDraft] = useState<DecorServiceConfig>(config);
  const [priceDraft, setPriceDraft] = useState<string>(String(config.price));
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [linkDraft, setLinkDraft] = useState('');

  const openEditModal = () => {
    setDraft(config);
    setPriceDraft(config.price > 0 ? String(config.price) : '');
    setLinkDraft(config.imageUrl.startsWith('http') ? config.imageUrl : '');
    setError(null);
    setEditOpen(true);
  };

  const handleToggleEnabled = async () => {
    setToggling(true);
    try {
      await onSaveConfig({ ...config, enabled: !config.enabled });
    } finally {
      setToggling(false);
    }
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const dataUrl = await compressImageToDataUrl(file, {
        maxWidth: 1280,
        maxBytes: 450_000,
        preferWebP: true,
      });
      const idToken = await getSupabaseAccessToken();
      const { url, usedStorage, storageError } = await uploadImageToSupabaseStorage({
        firebaseIdToken: idToken,
        dataUrl,
        folder: 'site',
        fileNamePrefix: 'decor-2x1',
      });
      setDraft((prev) => ({ ...prev, imageUrl: url }));
      setLinkDraft(url.startsWith('http') ? url : '');
      if (!usedStorage && storageError) {
        setError(`Lưu ý: ảnh đang lưu tạm nội tuyến (${storageError.slice(0, 80)}).`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xử lý ảnh này.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const digits = priceDraft.replace(/\D/g, '');
    const parsedPrice = digits ? Number(digits) : 0;
    const cleanImg = draft.imageUrl.trim();
    try {
      await onSaveConfig({
        ...draft,
        imageUrl: cleanImg,
        price: parsedPrice,
        caption: draft.caption.trim() || 'Đồ decor sau khi lấy',
        timeText: draft.timeText.trim() || '5 - 10 phút',
        requirementText: draft.requirementText.trim() || 'gửi acc kèm gmail (không gửi mật khẩu)',
      });
      setEditOpen(false);
    } catch {
      setError('Không thể lưu cấu hình lúc này. Hãy thử lại.');
    } finally {
      setSaving(false);
    }
  };

  const zaloHref = buildZaloHref(shopSettings.zalo || SHOP_CONTACT.zalo);
  const facebookHref = SHOP_CONTACT.facebook;

  // Hidden completely for customers when OFF
  if (!config.enabled && !isAdmin) {
    return null;
  }

  return (
    <section
      id="decor-section"
      className="max-w-6xl mx-auto px-3.5 sm:px-6 pt-5 sm:pt-6"
    >
      {!config.enabled && isAdmin ? (
        <div className="rounded-2xl border border-dashed border-[#CBD5E1] dark:border-[#345B5F] bg-[#F8FAFC] dark:bg-[#162628] px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs sm:text-sm text-[#475569] dark:text-[#ADC2BC]">
            <Power className="w-4 h-4 text-[#94A3B8]" />
            <span>
              Mục <strong className="text-[#1A2820] dark:text-white">Lấy decor bên đường</strong> đang{' '}
              <strong className="text-[#DC2626]">TẮT (OFF)</strong> — khách hàng không thấy.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openEditModal}
              className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg text-xs font-bold border border-[#D8E5DA] dark:border-[#325054] bg-white dark:bg-[#1C2F32] text-[#1A2820] dark:text-[#EBF2EE] hover:bg-[#EDF6F0] cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Tải ảnh / Sửa</span>
            </button>
            <button
              type="button"
              disabled={toggling}
              onClick={() => void handleToggleEnabled()}
              className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg text-xs font-bold bg-[#16A34A] text-white hover:bg-[#15803D] cursor-pointer disabled:opacity-60"
            >
              <Power className="w-3.5 h-3.5" />
              <span>{toggling ? 'Đang bật...' : 'Bật (ON)'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border-[1.5px] border-[#86EFAC] dark:border-[#2F6B4E] bg-white dark:bg-[#162628] overflow-hidden shadow-[0_12px_30px_-16px_rgba(27,94,55,0.3)]">
          <div className="h-1.5 bg-gradient-to-r from-[#16A34A] via-[#22C55E] to-[#EAB308]" />

          <div className="p-4 sm:p-6">
            {/* Header row */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3.5">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-[#16A34A] to-[#15803D] text-white shadow-sm shrink-0">
                  <Sparkles className="w-4.5 h-4.5" />
                </span>
                <div>
                  <h2 className="font-display text-base sm:text-xl font-extrabold text-[#1A2820] dark:text-[#EBF2EE] leading-tight">
                    Lấy decor bên đường
                  </h2>
                  <p className="text-xs text-[#4F6357] dark:text-[#ADC2BC]">
                    Dịch vụ nhanh gọn, an toàn tuyệt đối
                  </p>
                </div>
              </div>

              {isAdmin && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={openEditModal}
                    className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg text-[11px] font-bold border border-[#D8E5DA] dark:border-[#325054] bg-[#FAF7EF] dark:bg-[#1C2F32] text-[#1A2820] dark:text-[#EBF2EE] hover:bg-[#EDF6F0] cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Tải ảnh / Sửa</span>
                  </button>
                  <button
                    type="button"
                    disabled={toggling}
                    onClick={() => void handleToggleEnabled()}
                    className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg text-[11px] font-bold bg-[#16A34A] text-white hover:bg-[#15803D] cursor-pointer disabled:opacity-60"
                  >
                    <Power className="w-3.5 h-3.5" />
                    <span>{toggling ? '...' : 'ON'}</span>
                  </button>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
              {/* 2:1 Image + Caption below */}
              <div className="lg:col-span-7">
                <div className="relative aspect-[2/1] w-full rounded-xl overflow-hidden border border-[#D8E5DA] dark:border-[#2F5256] bg-[#FAF7EF] dark:bg-[#1C2F32] flex items-center justify-center">
                  {config.imageUrl ? (
                    <SafeImage
                      src={config.imageUrl}
                      alt={config.caption || 'Đồ decor sau khi lấy'}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-center px-4 py-6">
                      <Sparkles className="w-8 h-8 text-[#16A34A] opacity-70 mb-2" />
                      <p className="text-xs sm:text-sm font-bold text-[#1B5E37] dark:text-[#6EE7B7]">
                        Ảnh minh họa tỉ lệ 2:1
                      </p>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={openEditModal}
                          className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#16A34A] text-white text-xs font-bold hover:bg-[#15803D] cursor-pointer"
                        >
                          <ImagePlus className="w-3.5 h-3.5" />
                          <span>Tải ảnh lên ngay</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
                <p className="mt-2 text-center text-xs sm:text-sm font-bold text-[#1B5E37] dark:text-[#6EE7B7]">
                  {config.caption || 'Đồ decor sau khi lấy'}
                </p>
              </div>

              {/* Service details & CTA */}
              <div className="lg:col-span-5 flex flex-col justify-between gap-3.5">
                <div className="rounded-xl border border-[#D8E5DA] dark:border-[#2F5256] bg-[#FAF7EF] dark:bg-[#1C2F32] p-3.5 sm:p-4 space-y-2.5">
                  <div className="flex items-baseline justify-between gap-2 pb-2.5 border-b border-[#E6DFD2] dark:border-[#2A4346]">
                    <span className="text-xs font-bold text-[#4F6357] dark:text-[#ADC2BC]">
                      Giá lấy tất cả
                    </span>
                    <span className="font-price text-xl sm:text-2xl font-extrabold text-[#DC2626] dark:text-[#F87171] tabular-nums">
                      {formatVND(config.price)}
                    </span>
                  </div>

                  <ul className="space-y-2 text-xs sm:text-sm text-[#1A2820] dark:text-[#EBF2EE]">
                    <li className="flex items-start gap-2">
                      <MailCheck className="w-4 h-4 text-[#1B5E37] dark:text-[#63CF92] shrink-0 mt-0.5" />
                      <span>
                        <strong>Yêu cầu:</strong> {config.requirementText}
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#16A34A] dark:text-[#4ADE80] shrink-0" />
                      <span className="font-semibold text-[#15803D] dark:text-[#4ADE80]">
                        Có video thoát acc
                      </span>
                    </li>
                    <li className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#D97706] dark:text-[#FBBF24] shrink-0" />
                      <span>
                        <strong>Thời gian:</strong> {config.timeText}
                      </span>
                    </li>
                  </ul>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={zaloHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 h-10 rounded-xl bg-[#0068FF] hover:bg-[#0056D6] text-white text-xs sm:text-sm font-bold shadow-xs transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>Đặt qua Zalo</span>
                  </a>
                  <a
                    href={facebookHref}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 h-10 rounded-xl bg-[#1B5E37] hover:bg-[#144B2B] text-white text-xs sm:text-sm font-bold shadow-xs transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>Đặt qua FB</span>
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Admin edit modal for 2:1 image, ON/OFF, price & copy */}
      {editOpen && isAdmin && (
        <div
          className="fixed inset-0 z-50 bg-[#0F1B1D]/60 backdrop-blur-[2px] flex items-center justify-center p-3"
          onClick={() => setEditOpen(false)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-[#D8E5DA] bg-white dark:bg-[#162628] dark:border-[#2F5256] p-4 sm:p-5 space-y-3.5 max-h-[90vh] overflow-y-auto shadow-xl text-xs"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E6DFD2] dark:border-[#2A4346]">
              <h3 className="text-sm font-extrabold text-[#1A2820] dark:text-[#EBF2EE]">
                Chỉnh sửa mục Lấy decor bên đường
              </h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="p-1 rounded-lg text-[#526056] hover:bg-[#EDF6F0] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {error && (
              <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-[#B91C1C]">
                {error}
              </div>
            )}

            <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#FAF7EF] dark:bg-[#1C2F32] border border-[#D8E5DA] dark:border-[#2F5256] cursor-pointer">
              <span className="font-bold text-[#1A2820] dark:text-[#EBF2EE]">
                Hiển thị mục này trên đầu trang (ON/OFF)
              </span>
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) => setDraft((prev) => ({ ...prev, enabled: e.target.checked }))}
                className="w-4 h-4 accent-[#16A34A]"
              />
            </label>

            <div className="space-y-2">
              <span className="block font-bold text-[#4F6357] dark:text-[#ADC2BC]">
                Ảnh tỉ lệ 2:1
              </span>
              <div className="aspect-[2/1] w-full rounded-xl overflow-hidden border border-[#D8E5DA] dark:border-[#2F5256] bg-[#FAF7EF] dark:bg-[#1C2F32] flex items-center justify-center">
                {draft.imageUrl ? (
                  <SafeImage
                    src={draft.imageUrl}
                    alt="Xem trước ảnh decor"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-[#526056]">Chưa có ảnh</span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#1B5E37] text-white font-bold cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>{uploading ? 'Đang tải ảnh...' : 'Tải ảnh 2:1 lên'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => void handleUploadImage(e)}
                    className="hidden"
                  />
                </label>
                {draft.imageUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setDraft((prev) => ({ ...prev, imageUrl: '' }));
                      setLinkDraft('');
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] font-bold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Xoá ảnh</span>
                  </button>
                )}
              </div>
              <input
                type="url"
                value={linkDraft}
                onChange={(e) => {
                  const val = e.target.value;
                  setLinkDraft(val);
                  if (!val.trim() || /^https?:\/\//i.test(val.trim())) {
                    setDraft((prev) => ({ ...prev, imageUrl: val.trim() }));
                  }
                }}
                placeholder="Hoặc dán link ảnh (https://...)"
                className="w-full px-3 py-2 rounded-lg border border-[#D8E5DA] dark:border-[#325054] bg-white dark:bg-[#1C2F32] text-[#1A2820] dark:text-[#EBF2EE]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="block font-bold text-[#4F6357] dark:text-[#ADC2BC] mb-1">
                  Giá (VNĐ)
                </span>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="10000"
                  value={priceDraft}
                  onChange={(e) => setPriceDraft(e.target.value.replace(/\D/g, ''))}
                  className="w-full px-3 h-9 rounded-lg border border-[#D8E5DA] dark:border-[#325054] bg-white dark:bg-[#1C2F32] font-price text-[#1A2820] dark:text-[#EBF2EE]"
                />
              </label>
              <label className="block">
                <span className="block font-bold text-[#4F6357] dark:text-[#ADC2BC] mb-1">
                  Thời gian
                </span>
                <input
                  type="text"
                  value={draft.timeText}
                  onChange={(e) => setDraft((prev) => ({ ...prev, timeText: e.target.value }))}
                  className="w-full px-3 h-9 rounded-lg border border-[#D8E5DA] dark:border-[#325054] bg-white dark:bg-[#1C2F32] text-[#1A2820] dark:text-[#EBF2EE]"
                />
              </label>
            </div>

            <label className="block">
              <span className="block font-bold text-[#4F6357] dark:text-[#ADC2BC] mb-1">
                Dòng chữ dưới ảnh
              </span>
              <input
                type="text"
                value={draft.caption}
                onChange={(e) => setDraft((prev) => ({ ...prev, caption: e.target.value }))}
                className="w-full px-3 h-9 rounded-lg border border-[#D8E5DA] dark:border-[#325054] bg-white dark:bg-[#1C2F32] text-[#1A2820] dark:text-[#EBF2EE]"
              />
            </label>

            <label className="block">
              <span className="block font-bold text-[#4F6357] dark:text-[#ADC2BC] mb-1">
                Yêu cầu
              </span>
              <input
                type="text"
                value={draft.requirementText}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, requirementText: e.target.value }))
                }
                className="w-full px-3 h-9 rounded-lg border border-[#D8E5DA] dark:border-[#325054] bg-white dark:bg-[#1C2F32] text-[#1A2820] dark:text-[#EBF2EE]"
              />
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="px-3.5 py-2 rounded-lg border border-[#D8E5DA] dark:border-[#325054] bg-white dark:bg-[#1C2F32] text-[#1A2820] dark:text-[#EBF2EE] font-semibold cursor-pointer"
              >
                Huỷ
              </button>
              <button
                type="submit"
                disabled={saving || uploading}
                className="px-4 py-2 rounded-lg bg-[#1B5E37] text-white font-bold hover:bg-[#144B2B] cursor-pointer disabled:opacity-60"
              >
                {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
