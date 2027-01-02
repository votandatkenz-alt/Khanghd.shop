import { useMemo, useState } from 'react';
import { ImagePlus, RotateCcw, Save, Search, Trash2 } from 'lucide-react';
import { getSupabaseAccessToken } from '../lib/supabaseSdk';
import {
  resetSiteImage,
  saveSiteAvatar,
  saveSiteImage,
  updateAccountQuickFields,
  updateServiceQuickFields,
} from '../lib/supabaseStore';
import {
  DEFAULT_BRAND_AVATAR_URL,
  getServiceCategoryLabel,
  getSiteImage,
  getTierLabel,
  IMAGE_PATHS,
  SITE_IMAGE_SLOTS,
} from '../lib/format';
import { compressImageToDataUrl } from '../lib/image';
import { uploadImageToSupabaseStorage } from '../lib/supabaseClient';
import type {
  DecorServiceConfig,
  HayDayAccount,
  ServicePackage,
  SiteImageKey,
  SiteImageMap,
} from '../types/store';
import { SafeImage } from './SafeImage';

type ImageSection = 'site' | 'accounts' | 'services' | 'decor';

interface AdminImagesTabProps {
  siteImages: SiteImageMap;
  siteAvatarUrl?: string;
  decorConfig?: DecorServiceConfig;
  accounts: HayDayAccount[];
  services: ServicePackage[];
  onImagesChanged: (next: SiteImageMap) => void;
  onSiteAvatarChanged?: (url: string) => void;
  onSaveDecorConfig?: (next: DecorServiceConfig) => Promise<void>;
  onRefreshCatalog: () => Promise<void>;
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
}

export function AdminImagesTab({
  siteImages,
  siteAvatarUrl,
  decorConfig,
  accounts,
  services,
  onImagesChanged,
  onSiteAvatarChanged,
  onSaveDecorConfig,
  onRefreshCatalog,
  onNotice,
  onError,
}: AdminImagesTabProps) {
  const [section, setSection] = useState<ImageSection>('accounts');
  const [searchQuery, setSearchQuery] = useState('');
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [urlDrafts, setUrlDrafts] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const stats = useMemo(() => {
    const customSiteCount = SITE_IMAGE_SLOTS.filter((s) => Boolean(siteImages[s.key]?.trim())).length;
    const accWithImg = accounts.filter(
      (a) => Boolean(a.imageUrl?.trim()) || (Array.isArray(a.imageUrls) && a.imageUrls.some((u) => u.trim()))
    ).length;
    const svcWithImg = services.filter((s) => Boolean(s.imageUrl?.trim())).length;
    return {
      siteDone: customSiteCount,
      siteTotal: SITE_IMAGE_SLOTS.length,
      accDone: accWithImg,
      accTotal: accounts.length,
      svcDone: svcWithImg,
      svcTotal: services.length,
    };
  }, [siteImages, accounts, services]);

  const filteredAccounts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return accounts.filter((a) => {
      const hasImg =
        Boolean(a.imageUrl?.trim()) ||
        (Array.isArray(a.imageUrls) && a.imageUrls.some((u) => u.trim()));
      if (onlyMissing && hasImg) return false;
      if (!q) return true;
      return `${a.code} ${a.title} ${getTierLabel(a.tier)}`.toLowerCase().includes(q);
    });
  }, [accounts, searchQuery, onlyMissing]);

  const filteredServices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return services.filter((s) => {
      const hasImg = Boolean(s.imageUrl?.trim());
      if (onlyMissing && hasImg) return false;
      if (!q) return true;
      return `${s.code} ${s.title} ${getServiceCategoryLabel(s.category)}`.toLowerCase().includes(q);
    });
  }, [services, searchQuery, onlyMissing]);

  // --- Site image handlers ---
  const handleSiteUpload = async (key: SiteImageKey, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyId(`site:${key}`);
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
      setUrlDrafts((prev) => ({ ...prev, [`site:${key}`]: '' }));
      onNotice(
        usedStorage
          ? 'Đã nén WebP & tải ảnh lên Supabase Storage (siêu nhẹ!).'
          : 'Đã cập nhật ảnh WebP lên cửa hàng.'
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Không thể tải ảnh lên.');
    } finally {
      setBusyId(null);
      e.target.value = '';
    }
  };

  const handleSiteSaveUrl = async (key: SiteImageKey) => {
    const draftKey = `site:${key}`;
    const raw = (urlDrafts[draftKey] ?? '').trim();
    if (!raw || !(raw.startsWith('https://') || raw.startsWith('http://'))) {
      onError('Vui lòng dán đường dẫn ảnh hợp lệ bắt đầu bằng https:// hoặc http://.');
      return;
    }
    setBusyId(draftKey);
    try {
      await saveSiteImage(key, raw);
      onImagesChanged({ ...siteImages, [key]: raw });
      setUrlDrafts((prev) => ({ ...prev, [draftKey]: '' }));
      onNotice('Đã lưu đường dẫn ảnh mới.');
    } catch {
      onError('Không thể lưu ảnh lúc này. Hãy thử lại.');
    } finally {
      setBusyId(null);
    }
  };

  const handleSiteReset = async (key: SiteImageKey) => {
    setBusyId(`site:${key}`);
    try {
      await resetSiteImage(key);
      const next = { ...siteImages };
      delete next[key];
      onImagesChanged(next);
      setUrlDrafts((prev) => ({ ...prev, [`site:${key}`]: '' }));
      onNotice('Đã khôi phục về ảnh mặc định.');
    } catch {
      onError('Không thể khôi phục ảnh mặc định.');
    } finally {
      setBusyId(null);
    }
  };

  // --- Site avatar / favicon handlers ---
  const currentAvatarUrl = siteAvatarUrl?.trim() || DEFAULT_BRAND_AVATAR_URL;
  const isCustomAvatar = currentAvatarUrl !== DEFAULT_BRAND_AVATAR_URL;

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyId('site:avatar');
    try {
      const dataUrl = await compressImageToDataUrl(file, {
        maxWidth: 512,
        maxBytes: 260_000,
        preferWebP: true,
      });
      const idToken = await getSupabaseAccessToken();
      const { url: finalUrl, usedStorage } = await uploadImageToSupabaseStorage({
        firebaseIdToken: idToken,
        dataUrl,
        folder: 'site',
        fileNamePrefix: `avatar-${Date.now()}`,
      });
      const saved = await saveSiteAvatar(finalUrl);
      onSiteAvatarChanged?.(saved);
      setUrlDrafts((prev) => ({ ...prev, 'site:avatar': '' }));
      onNotice(
        usedStorage
          ? 'Đã cập nhật ảnh đại diện web (Favicon & Logo cạnh tên shop)!'
          : 'Đã lưu ảnh đại diện web mới.'
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Không thể tải ảnh đại diện lên.');
    } finally {
      setBusyId(null);
      e.target.value = '';
    }
  };

  const handleAvatarSaveUrl = async () => {
    const raw = (urlDrafts['site:avatar'] ?? '').trim();
    if (!raw || !(raw.startsWith('https://') || raw.startsWith('http://'))) {
      onError('Vui lòng dán đường dẫn ảnh hợp lệ bắt đầu bằng https:// hoặc http://.');
      return;
    }
    setBusyId('site:avatar');
    try {
      const saved = await saveSiteAvatar(raw);
      onSiteAvatarChanged?.(saved);
      setUrlDrafts((prev) => ({ ...prev, 'site:avatar': '' }));
      onNotice('Đã lưu đường dẫn ảnh đại diện web.');
    } catch {
      onError('Không thể lưu ảnh đại diện lúc này.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAvatarReset = async () => {
    setBusyId('site:avatar');
    try {
      const saved = await saveSiteAvatar(DEFAULT_BRAND_AVATAR_URL);
      onSiteAvatarChanged?.(saved);
      setUrlDrafts((prev) => ({ ...prev, 'site:avatar': '' }));
      onNotice('Đã khôi phục về ảnh Tom mặc định.');
    } catch {
      onError('Không thể khôi phục ảnh Tom mặc định.');
    } finally {
      setBusyId(null);
    }
  };

  // --- Account image handlers (up to 3 images per account) ---
  const getAccountCustomUrls = (acc: HayDayAccount): string[] => {
    const raw = Array.isArray(acc.imageUrls)
      ? acc.imageUrls.filter((u) => typeof u === 'string' && u.trim())
      : [];
    if (raw.length > 0) return raw.slice(0, 3);
    if (acc.imageUrl?.trim()) return [acc.imageUrl.trim()];
    return [];
  };

  const handleAccountUpload = async (
    acc: HayDayAccount,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    const currentUrls = getAccountCustomUrls(acc);
    const remainingSlots = Math.max(0, 3 - currentUrls.length);
    if (remainingSlots === 0) {
      onError(`Acc ${acc.code} đã đủ 3 ảnh. Hãy xóa bớt ảnh cũ trước khi thêm.`);
      e.target.value = '';
      return;
    }
    const picked = files.slice(0, remainingSlots);
    setBusyId(`acc:${acc.id}`);
    try {
      const idToken = await getSupabaseAccessToken();
      let usedAnyStorage = false;
      let lastStorageError: string | undefined;
      const uploaded: string[] = [];
      for (let i = 0; i < picked.length; i++) {
        const dataUrl = await compressImageToDataUrl(picked[i], {
          maxWidth: 1200,
          maxBytes: 450_000,
          preferWebP: true,
        });
        const { url, usedStorage, storageError } = await uploadImageToSupabaseStorage({
          firebaseIdToken: idToken,
          dataUrl,
          folder: 'accounts',
          fileNamePrefix: `${acc.code.toLowerCase()}-${Date.now()}-${i + 1}`,
        });
        if (usedStorage) usedAnyStorage = true;
        else if (storageError) lastStorageError = storageError;
        uploaded.push(url);
      }
      const nextUrls = [...currentUrls, ...uploaded].slice(0, 3);
      await updateAccountQuickFields(acc.id, {
        imageUrl: nextUrls[0] ?? null,
        imageUrls: nextUrls,
      });
      await onRefreshCatalog();
      onNotice(
        usedAnyStorage
          ? `Đã tải ${uploaded.length} ảnh WebP cho acc ${acc.code} lên Supabase Storage.`
          : `Đã lưu tạm ${uploaded.length} ảnh nén nội tuyến cho ${acc.code} (chưa lên được Supabase Storage${lastStorageError ? `: ${lastStorageError.slice(0, 80)}` : ''}).`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : `Không thể tải ảnh cho acc ${acc.code}.`);
    } finally {
      setBusyId(null);
      e.target.value = '';
    }
  };

  const handleAccountAddUrl = async (acc: HayDayAccount) => {
    const draftKey = `acc:${acc.id}`;
    const raw = (urlDrafts[draftKey] ?? '').trim();
    if (!raw || !(raw.startsWith('https://') || raw.startsWith('http://'))) {
      onError('Vui lòng dán đường dẫn ảnh hợp lệ bắt đầu bằng https:// hoặc http://.');
      return;
    }
    const currentUrls = getAccountCustomUrls(acc);
    if (currentUrls.length >= 3) {
      onError(`Acc ${acc.code} đã đủ 3 ảnh. Hãy xóa bớt trước khi thêm link mới.`);
      return;
    }
    setBusyId(draftKey);
    try {
      const nextUrls = [...currentUrls, raw].slice(0, 3);
      await updateAccountQuickFields(acc.id, {
        imageUrl: nextUrls[0] ?? null,
        imageUrls: nextUrls,
      });
      setUrlDrafts((prev) => ({ ...prev, [draftKey]: '' }));
      await onRefreshCatalog();
      onNotice(`Đã thêm link ảnh cho acc ${acc.code}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Không thể lưu link ảnh acc.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAccountRemoveImage = async (acc: HayDayAccount, index: number) => {
    const currentUrls = getAccountCustomUrls(acc);
    const nextUrls = currentUrls.filter((_, i) => i !== index);
    setBusyId(`acc:${acc.id}`);
    try {
      await updateAccountQuickFields(acc.id, {
        imageUrl: nextUrls[0] ?? null,
        imageUrls: nextUrls,
      });
      await onRefreshCatalog();
      onNotice(`Đã xóa ảnh của acc ${acc.code}.`);
    } catch {
      onError('Không thể xóa ảnh acc lúc này.');
    } finally {
      setBusyId(null);
    }
  };

  // --- Service image handlers ---
  const handleServiceUpload = async (
    svc: ServicePackage,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyId(`svc:${svc.id}`);
    try {
      const dataUrl = await compressImageToDataUrl(file, {
        maxWidth: 900,
        maxBytes: 420_000,
        preferWebP: true,
      });
      const idToken = await getSupabaseAccessToken();
      const { url, usedStorage } = await uploadImageToSupabaseStorage({
        firebaseIdToken: idToken,
        dataUrl,
        folder: 'services',
        fileNamePrefix: `${svc.code.toLowerCase()}-${Date.now()}`,
      });
      await updateServiceQuickFields(svc.id, { imageUrl: url });
      await onRefreshCatalog();
      setUrlDrafts((prev) => ({ ...prev, [`svc:${svc.id}`]: '' }));
      onNotice(
        usedStorage
          ? `Đã tải ảnh WebP cho gói ${svc.category === 'food' ? svc.title : svc.code} lên Supabase Storage.`
          : `Đã cập nhật ảnh cho gói ${svc.category === 'food' ? svc.title : svc.code}.`
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : `Không thể tải ảnh cho gói ${svc.category === 'food' ? svc.title : svc.code}.`);
    } finally {
      setBusyId(null);
      e.target.value = '';
    }
  };

  const handleServiceSaveUrl = async (svc: ServicePackage) => {
    const draftKey = `svc:${svc.id}`;
    const raw = (urlDrafts[draftKey] ?? '').trim();
    if (!raw || !(raw.startsWith('https://') || raw.startsWith('http://'))) {
      onError('Vui lòng dán đường dẫn ảnh hợp lệ bắt đầu bằng https:// hoặc http://.');
      return;
    }
    setBusyId(draftKey);
    try {
      await updateServiceQuickFields(svc.id, { imageUrl: raw });
      setUrlDrafts((prev) => ({ ...prev, [draftKey]: '' }));
      await onRefreshCatalog();
      onNotice(`Đã lưu link ảnh cho gói ${svc.category === 'food' ? svc.title : svc.code}.`);
    } catch {
      onError('Không thể lưu link ảnh gói lúc này.');
    } finally {
      setBusyId(null);
    }
  };

  const handleServiceClearImage = async (svc: ServicePackage) => {
    setBusyId(`svc:${svc.id}`);
    try {
      await updateServiceQuickFields(svc.id, { imageUrl: null });
      await onRefreshCatalog();
      onNotice(`Đã xóa ảnh riêng của gói ${svc.category === 'food' ? svc.title : svc.code}.`);
    } catch {
      onError('Không thể xóa ảnh gói lúc này.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDecorUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !decorConfig || !onSaveDecorConfig) return;
    setBusyId('decor:main');
    try {
      const dataUrl = await compressImageToDataUrl(file, {
        maxWidth: 1280,
        maxBytes: 450_000,
        preferWebP: true,
      });
      const idToken = await getSupabaseAccessToken();
      const { url: finalUrl, usedStorage, storageError } = await uploadImageToSupabaseStorage({
        firebaseIdToken: idToken,
        dataUrl,
        folder: 'site',
        fileNamePrefix: 'decor-2x1',
      });
      await onSaveDecorConfig({ ...decorConfig, imageUrl: finalUrl });
      setUrlDrafts((prev) => ({ ...prev, 'decor:main': '' }));
      onNotice(
        usedStorage
          ? 'Đã tải ảnh Decor (2:1) lên Supabase Storage (nén WebP nhẹ, tải nhanh).'
          : storageError
          ? `Đã lưu ảnh Decor tạm nội tuyến (${storageError.slice(0, 60)}).`
          : 'Đã cập nhật ảnh Decor bên đường.'
      );
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Không thể xử lý ảnh Decor.');
    } finally {
      setBusyId(null);
      e.target.value = '';
    }
  };

  const handleDecorSaveUrl = async () => {
    if (!decorConfig || !onSaveDecorConfig) return;
    const raw = (urlDrafts['decor:main'] ?? '').trim();
    if (!raw || !/^https?:\/\//i.test(raw)) {
      onError('Vui lòng dán link ảnh bắt đầu bằng https:// hoặc http://');
      return;
    }
    setBusyId('decor:main');
    try {
      await onSaveDecorConfig({ ...decorConfig, imageUrl: raw });
      setUrlDrafts((prev) => ({ ...prev, 'decor:main': '' }));
      onNotice('Đã lưu link ảnh Decor bên đường.');
    } catch {
      onError('Không thể lưu link ảnh Decor lúc này.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDecorRemove = async () => {
    if (!decorConfig || !onSaveDecorConfig) return;
    setBusyId('decor:main');
    try {
      await onSaveDecorConfig({ ...decorConfig, imageUrl: '' });
      setUrlDrafts((prev) => ({ ...prev, 'decor:main': '' }));
      onNotice('Đã xoá ảnh Decor bên đường.');
    } catch {
      onError('Không thể xoá ảnh Decor lúc này.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-xl border border-[#DCE7DF] bg-[#F4FBF6] p-3.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-[#14532D] font-bold">
            Quản lý tập trung toàn bộ ảnh (tự nén WebP 300–450KB lên Supabase Storage)
          </p>
          <p className="text-[11px] font-semibold text-[#526056]">
            {stats.accDone}/{stats.accTotal} acc có ảnh · {stats.svcDone}/{stats.svcTotal} gói có ảnh · {stats.siteDone}/{stats.siteTotal} biểu tượng gói · {decorConfig?.imageUrl?.trim() ? '1/1' : '0/1'} Decor
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex flex-wrap p-1 bg-white rounded-lg border border-[#DCE7DF] gap-1">
            {(
              [
                { id: 'accounts', label: `Ảnh Acc kho (${stats.accDone}/${stats.accTotal})` },
                { id: 'decor', label: `Ảnh Decor (${decorConfig?.imageUrl?.trim() ? '1/1' : '0/1'})` },
                { id: 'services', label: `Ảnh Gói dịch vụ (${stats.svcDone}/${stats.svcTotal})` },
                { id: 'site', label: `Giao diện & Avatar (${stats.siteDone}/${stats.siteTotal})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSection(t.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  section === t.id
                    ? 'bg-[#1E6B43] text-white'
                    : 'text-[#526056] hover:bg-[#EFF2EC] hover:text-[#18241C]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {section !== 'site' && section !== 'decor' && (
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#DCE7DF] cursor-pointer select-none font-semibold text-[#18241C]">
                <input
                  type="checkbox"
                  checked={onlyMissing}
                  onChange={(e) => setOnlyMissing(e.target.checked)}
                  className="accent-[#1E6B43]"
                />
                <span>Chỉ hiện chưa có ảnh</span>
              </label>
              <div className="relative w-52">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#78857C]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm mã hoặc tên..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-[#DCE7DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* SECTION 1: ACCOUNTS */}
      {section === 'accounts' && (
        filteredAccounts.length === 0 ? (
          <p className="py-10 text-center text-xs text-[#526056]">
            {onlyMissing ? 'Tất cả acc kho đều đã có ảnh!' : 'Không tìm thấy acc nào phù hợp.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredAccounts.map((acc) => {
              const customUrls = getAccountCustomUrls(acc);
              const isBusy = busyId === `acc:${acc.id}`;
              const draftKey = `acc:${acc.id}`;
              const draft = urlDrafts[draftKey] ?? '';
              return (
                <div
                  key={acc.id}
                  className="p-4 rounded-xl border border-[#E2E6DF] bg-[#F7F8F5] flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#18241C] truncate">
                        <span className="font-mono text-[#1E6B43] mr-1.5">{acc.code}</span>
                        {acc.title}
                      </p>
                      <p className="text-[11px] text-[#526056]">
                        {getTierLabel(acc.tier)} · Lv {acc.level} · {customUrls.length}/3 ảnh
                      </p>
                    </div>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-bold ${
                        customUrls.length > 0
                          ? 'bg-[#DCFCE7] text-[#14532D]'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {customUrls.length > 0 ? `${customUrls.length} ảnh` : 'Chưa có ảnh'}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {[0, 1, 2].map((slotIdx) => {
                      const imgUrl = customUrls[slotIdx];
                      return (
                        <div
                          key={slotIdx}
                          className="relative aspect-[4/3] rounded-lg overflow-hidden border border-[#E2E6DF] bg-white flex items-center justify-center"
                        >
                          {imgUrl ? (
                            <>
                              <SafeImage
                                src={imgUrl}
                                alt={`${acc.code} ảnh ${slotIdx + 1}`}
                                fallbackLabel={acc.code}
                                className="w-full h-full object-cover"
                              />
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleAccountRemoveImage(acc, slotIdx)}
                                aria-label={`Xóa ảnh ${slotIdx + 1}`}
                                className="absolute top-1 right-1 p-1 rounded-md bg-black/65 text-white hover:bg-red-600 cursor-pointer disabled:opacity-50"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </>
                          ) : (
                            <span className="text-[10px] text-[#8E958E] font-medium">
                              Ô {slotIdx + 1}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white rounded-lg ${
                        customUrls.length >= 3
                          ? 'bg-[#94A39B] cursor-not-allowed'
                          : 'bg-[#1E6B43] hover:bg-[#175535] cursor-pointer'
                      }`}
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>
                        {isBusy
                          ? 'Đang tải...'
                          : customUrls.length >= 3
                          ? 'Đã đủ 3 ảnh'
                          : 'Tải ảnh (tối đa 3)'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={isBusy || customUrls.length >= 3}
                        onChange={(e) => void handleAccountUpload(acc, e)}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="url"
                      value={draft}
                      disabled={isBusy || customUrls.length >= 3}
                      onChange={(e) =>
                        setUrlDrafts((prev) => ({ ...prev, [draftKey]: e.target.value }))
                      }
                      placeholder="Hoặc dán link ảnh (https://...)"
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                    />
                    <button
                      type="button"
                      disabled={isBusy || !draft.trim() || customUrls.length >= 3}
                      onClick={() => void handleAccountAddUrl(acc)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#18241C] rounded-lg hover:bg-[#1E6B43] disabled:opacity-40 cursor-pointer shrink-0"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Thêm</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* SECTION 2: SERVICES */}
      {section === 'services' && (
        filteredServices.length === 0 ? (
          <p className="py-10 text-center text-xs text-[#526056]">
            {onlyMissing ? 'Tất cả gói dịch vụ đều đã có ảnh!' : 'Không tìm thấy gói nào phù hợp.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredServices.map((svc) => {
              const hasImg = Boolean(svc.imageUrl?.trim());
              const isBusy = busyId === `svc:${svc.id}`;
              const draftKey = `svc:${svc.id}`;
              const draft = urlDrafts[draftKey] ?? '';
              return (
                <div
                  key={svc.id}
                  className="p-4 rounded-xl border border-[#E2E6DF] bg-[#F7F8F5] flex flex-col gap-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#18241C] truncate">
                        {svc.category !== 'food' && (
                          <span className="font-mono text-[#1E6B43] mr-1.5">{svc.code}</span>
                        )}
                        {svc.title}
                      </p>
                      <p className="text-[11px] text-[#526056]">
                        {getServiceCategoryLabel(svc.category, svc.code)} · {svc.unitLabel}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-bold ${
                        hasImg ? 'bg-[#DCFCE7] text-[#14532D]' : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {hasImg ? 'Đã có ảnh' : 'Chưa có ảnh'}
                    </span>
                  </div>

                  <div className="aspect-square max-w-[160px] mx-auto w-full rounded-lg overflow-hidden border border-[#E2E6DF] bg-white flex items-center justify-center">
                    {hasImg && svc.imageUrl ? (
                      <SafeImage
                        src={svc.imageUrl}
                        alt={svc.title}
                        fallbackLabel={svc.category === 'food' ? svc.title : svc.code}
                        className="w-full h-full object-contain p-2"
                      />
                    ) : (
                      <span className="text-xs text-[#8E958E] px-3 text-center">
                        Chưa có ảnh riêng
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] cursor-pointer">
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>{isBusy ? 'Đang tải...' : 'Tải ảnh từ máy'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={isBusy}
                        onChange={(e) => void handleServiceUpload(svc, e)}
                        className="hidden"
                      />
                    </label>
                    {hasImg && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleServiceClearImage(svc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#991B1B] bg-white border border-[#FECACA] rounded-lg hover:bg-[#FEE2E2] cursor-pointer disabled:opacity-60"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Xóa ảnh</span>
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <input
                      type="url"
                      value={draft}
                      disabled={isBusy}
                      onChange={(e) =>
                        setUrlDrafts((prev) => ({ ...prev, [draftKey]: e.target.value }))
                      }
                      placeholder="Hoặc dán link ảnh (https://...)"
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                    />
                    <button
                      type="button"
                      disabled={isBusy || !draft.trim()}
                      onClick={() => void handleServiceSaveUrl(svc)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#18241C] rounded-lg hover:bg-[#1E6B43] disabled:opacity-40 cursor-pointer shrink-0"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Lưu</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      )}

      {/* SECTION 3: SITE IMAGES */}
      {section === 'site' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl border border-[#BFD8C6] bg-white flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="w-20 h-20 rounded-xl border border-[#E2E6DF] bg-[#FCFAF3] flex items-center justify-center shrink-0 overflow-hidden p-2">
              <SafeImage
                src={currentAvatarUrl}
                fallbackSrc={DEFAULT_BRAND_AVATAR_URL}
                alt="Ảnh đại diện web"
                fallbackLabel="Tom"
                className="w-full h-full object-contain animate-tom-sway"
              />
            </div>
            <div className="flex-1 min-w-0 space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-[#18241C]">
                    Ảnh đại diện web (Favicon &amp; Logo cạnh tên shop)
                  </p>
                  <p className="text-[11px] text-[#526056] leading-relaxed">
                    Cập nhật ngay icon tab trình duyệt và hình động đung đưa kế chữ Tom Shop. Riêng ảnh thumbnail khi chia sẻ link Zalo/Facebook cần cập nhật trong thẻ og:image tĩnh.
                  </p>
                </div>
                <span
                  className={`shrink-0 px-2 py-0.5 rounded text-[10px] font-bold ${
                    isCustomAvatar
                      ? 'bg-[#DCFCE7] text-[#14532D]'
                      : 'bg-[#EFF2EC] text-[#526056]'
                  }`}
                >
                  {isCustomAvatar ? 'Ảnh riêng' : 'Tom mặc định'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>{busyId === 'site:avatar' ? 'Đang tải...' : 'Tải ảnh đại diện mới'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={busyId === 'site:avatar'}
                    onChange={(e) => void handleAvatarUpload(e)}
                    className="hidden"
                  />
                </label>
                {isCustomAvatar && (
                  <button
                    type="button"
                    disabled={busyId === 'site:avatar'}
                    onClick={() => void handleAvatarReset()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#991B1B] bg-white border border-[#FECACA] rounded-lg hover:bg-[#FEE2E2] cursor-pointer disabled:opacity-60"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Khôi phục ảnh Tom mặc định</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="url"
                  value={urlDrafts['site:avatar'] ?? ''}
                  disabled={busyId === 'site:avatar'}
                  onChange={(e) =>
                    setUrlDrafts((prev) => ({ ...prev, 'site:avatar': e.target.value }))
                  }
                  placeholder="Hoặc dán link ảnh (https://...)"
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                />
                <button
                  type="button"
                  disabled={busyId === 'site:avatar' || !(urlDrafts['site:avatar'] ?? '').trim()}
                  onClick={() => void handleAvatarSaveUrl()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#18241C] rounded-lg hover:bg-[#1E6B43] disabled:opacity-40 cursor-pointer shrink-0"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Lưu link</span>
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {SITE_IMAGE_SLOTS.map((slot) => {
            const isCustom = Boolean(siteImages[slot.key]?.trim());
            const previewSrc = getSiteImage(slot.key, siteImages);
            const draftKey = `site:${slot.key}`;
            const isBusy = busyId === draftKey;
            const draft = urlDrafts[draftKey] ?? '';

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
                      Chưa đặt ảnh riêng (đang hiển thị biểu tượng mặc định)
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
                      onChange={(e) => void handleSiteUpload(slot.key, e)}
                      className="hidden"
                    />
                  </label>

                  {isCustom && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSiteReset(slot.key)}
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
                      setUrlDrafts((prev) => ({ ...prev, [draftKey]: e.target.value }))
                    }
                    placeholder="Hoặc dán link ảnh (https://...)"
                    className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-white border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                  />
                  <button
                    type="button"
                    disabled={isBusy || !draft.trim()}
                    onClick={() => void handleSiteSaveUrl(slot.key)}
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
      )}
      {/* SECTION 4: DECOR 2:1 IMAGE */}
      {section === 'decor' && (
        <div className="max-w-2xl rounded-xl border border-[#DCE7DF] bg-[#F7F8F5] p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-extrabold text-[#18241C]">
                Ảnh Decor bên đường (Tỉ lệ 2:1)
              </p>
              <p className="text-[11px] text-[#526056] mt-0.5">
                Tự nén WebP nhẹ và lưu trên Supabase Storage giống ảnh Acc kho để khách mở web thấy nhanh, ổn định.
              </p>
            </div>
            <span
              className={`px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                decorConfig?.imageUrl?.trim()
                  ? 'bg-[#E8F3EC] text-[#1E6B43] border-[#BFD8C6]'
                  : 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]'
              }`}
            >
              {decorConfig?.imageUrl?.trim() ? 'Đã có ảnh' : 'Chưa có ảnh'}
            </span>
          </div>

          <div className="aspect-[2/1] w-full rounded-xl overflow-hidden border border-[#E2E6DF] bg-white flex items-center justify-center">
            {decorConfig?.imageUrl?.trim() ? (
              <SafeImage
                src={decorConfig.imageUrl}
                alt={decorConfig.caption || 'Ảnh Decor bên đường'}
                loading="eager"
                fetchPriority="high"
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-xs text-[#526056] px-4 text-center">
                Chưa có ảnh Decor (hãy tải ảnh tỉ lệ 2:1 lên hoặc dán link bên dưới).
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] cursor-pointer">
              <ImagePlus className="w-3.5 h-3.5" />
              <span>{busyId === 'decor:main' ? 'Đang tải & nén WebP...' : 'Tải ảnh Decor 2:1 từ máy'}</span>
              <input
                type="file"
                accept="image/*"
                disabled={busyId === 'decor:main' || !onSaveDecorConfig}
                onChange={(e) => void handleDecorUpload(e)}
                className="hidden"
              />
            </label>

            {decorConfig?.imageUrl?.trim() && (
              <button
                type="button"
                disabled={busyId === 'decor:main' || !onSaveDecorConfig}
                onClick={() => void handleDecorRemove()}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-bold text-[#991B1B] bg-white border border-[#FECACA] rounded-lg hover:bg-[#FEE2E2] cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xoá ảnh</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <input
              type="url"
              value={urlDrafts['decor:main'] ?? ''}
              disabled={busyId === 'decor:main' || !onSaveDecorConfig}
              onChange={(e) =>
                setUrlDrafts((prev) => ({ ...prev, 'decor:main': e.target.value }))
              }
              placeholder="Hoặc dán link ảnh (https://...)"
              className="flex-1 min-w-0 px-3 py-2 text-xs bg-white border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
            />
            <button
              type="button"
              disabled={busyId === 'decor:main' || !(urlDrafts['decor:main'] ?? '').trim() || !onSaveDecorConfig}
              onClick={() => void handleDecorSaveUrl()}
              className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-bold text-white bg-[#18241C] rounded-lg hover:bg-[#1E6B43] disabled:opacity-40 cursor-pointer shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Lưu link</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
