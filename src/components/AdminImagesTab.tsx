import { useState } from 'react';
import { ImagePlus, RotateCcw, Save } from 'lucide-react';
import { getSupabaseAccessToken } from '../lib/supabaseSdk';
import { resetSiteImage, saveSiteImage } from '../lib/supabaseStore';
import { getSiteImage, IMAGE_PATHS, SITE_IMAGE_SLOTS } from '../lib/format';
import { compressImageToDataUrl } from '../lib/image';
import { uploadImageToSupabaseStorage } from '../lib/supabaseClient';
import type { SiteImageKey, SiteImageMap } from '../types/store';
import { SafeImage } from './SafeImage';

interface AdminImagesTabProps {
  siteImages: SiteImageMap;
  onImagesChanged: (next: SiteImageMap) => void;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function AdminImagesTab({
  siteImages,
  onImagesChanged,
  onNotice,
  onError,
}: AdminImagesTabProps) {
  const [urlDrafts, setUrlDrafts] = useState<Partial<Record<SiteImageKey, string>>>({});
  const [busyKey, setBusyKey] = useState<SiteImageKey | null>(null);

  const handleUpload = async (key: SiteImageKey, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyKey(key);
    try {
      const dataUrl = await compressImageToDataUrl(file, {
        maxWidth: key.startsWith('item') ? 720 : 1280,
        maxBytes: 450_000,
        preferWebP: true,
      });
      const idToken = await getSupabaseAccessToken();
      const { url: finalUrl, usedStorage } = await uploadImageToSupabaseStorage({
        firebaseIdToken: idToken,
        dataUrl,
        folder: 'site',
        fileNamePrefix: key,
      });
      await saveSiteImage(key, finalUrl);
      onImagesChanged({ ...siteImages, [key]: finalUrl });
      setUrlDrafts((prev) => ({ ...prev, [key]: '' }));
      onNotice(
        usedStorage
          ? 'Đã nén WebP & tải ảnh lên Supabase Storage (siêu nhẹ!).'
          : 'Đã cập nhật ảnh WebP lên cửa hàng.'
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Không thể tải ảnh lên.');
    } finally {
      setBusyKey(null);
      e.target.value = '';
    }
  };

  const handleSaveUrl = async (key: SiteImageKey) => {
    const raw = (urlDrafts[key] ?? '').trim();
    if (!raw || !(raw.startsWith('https://') || raw.startsWith('http://'))) {
      onError('Vui lòng dán đường dẫn ảnh hợp lệ bắt đầu bằng https:// hoặc http://.');
      return;
    }
    setBusyKey(key);
    try {
      await saveSiteImage(key, raw);
      onImagesChanged({ ...siteImages, [key]: raw });
      setUrlDrafts((prev) => ({ ...prev, [key]: '' }));
      onNotice('Đã lưu đường dẫn ảnh mới.');
    } catch {
      onError('Không thể lưu ảnh lúc này. Hãy thử lại.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleReset = async (key: SiteImageKey) => {
    setBusyKey(key);
    try {
      await resetSiteImage(key);
      const next = { ...siteImages };
      delete next[key];
      onImagesChanged(next);
      setUrlDrafts((prev) => ({ ...prev, [key]: '' }));
      onNotice('Đã khôi phục về ảnh mặc định.');
    } catch {
      onError('Không thể khôi phục ảnh mặc định.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-xs text-[#526056] leading-relaxed">
        Tự tải ảnh từ thiết bị (hệ thống tự nén gọn) hoặc dán link ảnh (<span className="font-mono">https://...</span>) để thay đổi hình ảnh hiển thị trực tiếp trên toàn trang web.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {SITE_IMAGE_SLOTS.map((slot) => {
          const isCustom = Boolean(siteImages[slot.key]?.trim());
          const previewSrc = getSiteImage(slot.key, siteImages);
          const isBusy = busyKey === slot.key;
          const draft = urlDrafts[slot.key] ?? '';

          return (
            <div
              key={slot.key}
              className="p-4 rounded-xl border border-[#E2E6DF] bg-[#F7F8F5] flex flex-col gap-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#18241C] truncate">{slot.label}</p>
                  <p className="text-[11px] text-[#526056]">{slot.location}</p>
                </div>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-bold ${
                    isCustom
                      ? 'bg-[#DCFCE7] text-[#14532D]'
                      : 'bg-[#EFF2EC] text-[#526056]'
                  }`}
                >
                  {isCustom ? 'Ảnh riêng' : 'Mặc định'}
                </span>
              </div>

              <div
                className={`${
                  slot.key.startsWith('item')
                    ? 'aspect-square max-w-[200px] mx-auto w-full'
                    : 'aspect-[16/9]'
                } rounded-lg overflow-hidden border border-[#E2E6DF] bg-white flex items-center justify-center`}
              >
                {previewSrc ? (
                  <SafeImage
                    src={previewSrc}
                    alt={slot.label}
                    fallbackLabel={slot.label}
                    className={`w-full h-full ${
                      slot.key.startsWith('pkg') || slot.key.startsWith('item')
                        ? 'object-contain p-3'
                        : 'object-cover'
                    }`}
                  />
                ) : (
                  <span className="text-xs text-[#526056] px-3 text-center">
                    Chưa đặt ảnh riêng (đang hiển thị biểu tượng vàng Coin mặc định)
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>{isBusy ? 'Đang xử lý...' : 'Tải ảnh từ máy'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={isBusy}
                    onChange={(e) => void handleUpload(slot.key, e)}
                    className="hidden"
                  />
                </label>

                {isCustom && (
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleReset(slot.key)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#991B1B] bg-white border border-[#FECACA] rounded-lg hover:bg-[#FEE2E2] cursor-pointer disabled:opacity-60"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{IMAGE_PATHS[slot.key] ? 'Về mặc định' : 'Xoá ảnh'}</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="url"
                  value={draft}
                  disabled={isBusy}
                  onChange={(e) =>
                    setUrlDrafts((prev) => ({ ...prev, [slot.key]: e.target.value }))
                  }
                  placeholder="Hoặc dán link ảnh (https://...)"
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                />
                <button
                  type="button"
                  disabled={isBusy || !draft.trim()}
                  onClick={() => void handleSaveUrl(slot.key)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#18241C] rounded-lg hover:bg-[#1E6B43] disabled:opacity-40 cursor-pointer shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Lưu link</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
