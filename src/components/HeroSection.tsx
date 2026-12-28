import { useEffect, useState } from 'react';
import { ArrowDownRight, Calculator, Check, Megaphone, Pencil, Power, X } from 'lucide-react';
import {
  ANNOUNCEMENT_THEMES,
  DEFAULT_ANNOUNCEMENT_TEXT,
  getSiteImage,
} from '../lib/format';
import type { AnnouncementColor, ShopSettings, SiteImageMap } from '../types/store';
import { useThemeLanguage } from '../contexts/ThemeLanguageContext';
import { SafeImage } from './SafeImage';

interface HeroSectionProps {
  shopSettings: ShopSettings;
  siteImages: SiteImageMap;
  availableAccountCount: number;
  isAdmin: boolean;
  togglingStatus: boolean;
  savingAnnouncement?: boolean;
  onToggleShopOpen: () => void;
  onSaveAnnouncement?: (patch: {
    announcementText: string;
    announcementEnabled: boolean;
    announcementColor: AnnouncementColor;
  }) => Promise<void>;
  onExploreAccounts: () => void;
  onJumpToCalculator: () => void;
}

const COLOR_OPTIONS: AnnouncementColor[] = ['sunset', 'amber', 'emerald', 'ocean'];

export function HeroSection({
  shopSettings,
  siteImages,
  availableAccountCount,
  isAdmin,
  togglingStatus,
  savingAnnouncement = false,
  onToggleShopOpen,
  onSaveAnnouncement,
  onExploreAccounts,
  onJumpToCalculator,
}: HeroSectionProps) {
  const { t } = useThemeLanguage();
  const isOpen = shopSettings.isOpen;
  const announcementEnabled = shopSettings.announcementEnabled !== false;
  const announcementColor: AnnouncementColor =
    shopSettings.announcementColor && ANNOUNCEMENT_THEMES[shopSettings.announcementColor]
      ? shopSettings.announcementColor
      : 'sunset';
  const announcementText =
    (shopSettings.announcementText ?? '').trim() || DEFAULT_ANNOUNCEMENT_TEXT;
  const theme = ANNOUNCEMENT_THEMES[announcementColor];

  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState(announcementText);
  const [draftEnabled, setDraftEnabled] = useState(announcementEnabled);
  const [draftColor, setDraftColor] = useState<AnnouncementColor>(announcementColor);

  useEffect(() => {
    if (!editing) {
      setDraftText(announcementText);
      setDraftEnabled(announcementEnabled);
      setDraftColor(announcementColor);
    }
  }, [editing, announcementText, announcementEnabled, announcementColor]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveAnnouncement) return;
    await onSaveAnnouncement({
      announcementText: draftText.trim().slice(0, 300),
      announcementEnabled: draftEnabled,
      announcementColor: draftColor,
    });
    setEditing(false);
  };

  return (
    <section id="top" className="max-w-6xl mx-auto px-3 sm:px-6 pt-6 pb-10 sm:pt-12 sm:pb-16">
      <div className="rounded-3xl overflow-hidden bg-gradient-to-br from-[#FFFBEB] via-[#F2FBF5] to-[#ECFEFF] border border-[#E2E6DF] p-4 sm:p-8 shadow-[0_14px_40px_-28px_rgba(24,36,28,0.45)]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-between py-1 min-w-0">
            <div>
              {/* Prominent Shop Status & Operating Hours Strip */}
              <div
                className={`mb-5 rounded-xl border p-3.5 transition-colors shadow-xs ${
                  isOpen
                    ? 'bg-gradient-to-r from-[#DCFCE7] to-[#ECFDF5] border-[#16A34A]/30'
                    : 'bg-gradient-to-r from-[#FEE2E2] to-[#FFF1F2] border-[#DC2626]/25'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                        isOpen ? 'bg-[#16A34A] ring-4 ring-[#16A34A]/20' : 'bg-[#DC2626] ring-4 ring-[#DC2626]/20'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-bold leading-tight ${
                          isOpen ? 'text-[#14532D]' : 'text-[#991B1B]'
                        }`}
                      >
                        {isOpen
                          ? t('Đang hoạt động (ON)', 'Open now (ON)')
                          : t('Tạm nghỉ (OFF)', 'Closed (OFF)')}
                      </p>
                      <p className="text-xs font-medium text-[#18241C]/80 mt-0.5">
                        {t('Shop hoạt động từ', 'Support hours:')}{' '}
                        <span className="font-mono font-semibold">{shopSettings.hours}</span>
                      </p>
                    </div>
                  </div>

                  {isAdmin && (
                    <button
                      type="button"
                      disabled={togglingStatus}
                      onClick={onToggleShopOpen}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
                        isOpen
                          ? 'bg-white text-[#991B1B] border-[#DC2626]/30 hover:bg-[#FEE2E2]'
                          : 'bg-[#1E6B43] text-white border-[#1E6B43] hover:bg-[#175535]'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5 shrink-0" />
                      <span>{togglingStatus ? 'Đang lưu...' : isOpen ? 'Tắt (OFF)' : 'Bật (ON)'}</span>
                    </button>
                  )}
                </div>
              </div>

              <h1 className="font-display text-[clamp(1.75rem,2.9vw,2.5rem)] leading-[1.15] font-bold tracking-tight text-[#18241C] text-balance mb-4">
                {t(
                  'Shop Acc Kho Hayday (Acc Bot). Dịch Vụ Nâng Kho - Mở Đất. Vật Phẩm - Food - Nguyên Liệu',
                  'Hay Day Storage Accounts, Barn/Silo/Land Upgrades, Food & Materials Shop'
                )}
              </h1>

              {/* Colorful Admin-Editable Scrolling Announcement Marquee */}
              {editing && isAdmin ? (
                <form
                  onSubmit={handleSave}
                  className="mb-5 p-3.5 rounded-xl bg-white border-2 border-[#F59E0B]/50 shadow-sm space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#18241C] inline-flex items-center gap-1.5">
                      <Megaphone className="w-3.5 h-3.5 text-[#EA580C]" />
                      <span>Chỉnh sửa thông báo chữ chạy</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setDraftEnabled((prev) => !prev)}
                      className={`px-2.5 py-1 text-[11px] font-bold rounded-md border cursor-pointer transition-colors ${
                        draftEnabled
                          ? 'bg-[#DCFCE7] text-[#14532D] border-[#16A34A]/30'
                          : 'bg-[#F3F4F6] text-[#4B5563] border-[#D1D5DB]'
                      }`}
                    >
                      {draftEnabled ? 'Đang HIỆN' : 'Đang ẨN'}
                    </button>
                  </div>

                  <textarea
                    rows={2}
                    maxLength={300}
                    value={draftText}
                    onChange={(e) => setDraftText(e.target.value)}
                    placeholder="Nhập nội dung thông báo chạy ngang..."
                    className="w-full px-3 py-2 text-xs text-[#18241C] bg-[#F9FAFB] border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#EA580C] resize-none"
                  />

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-[#526056] mr-1">Màu sắc:</span>
                    {COLOR_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setDraftColor(opt)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold border cursor-pointer transition-all ${
                          draftColor === opt
                            ? 'border-[#18241C] bg-[#18241C] text-white'
                            : 'border-[#E2E6DF] bg-white text-[#18241C] hover:bg-[#F7F8F5]'
                        }`}
                      >
                        <span
                          className={`w-3 h-3 rounded-full ${ANNOUNCEMENT_THEMES[opt].swatchClass}`}
                          aria-hidden="true"
                        />
                        <span>{ANNOUNCEMENT_THEMES[opt].label}</span>
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[10px] font-mono text-[#526056]">{draftText.length}/300</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setEditing(false)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#526056] bg-[#EFF2EC] rounded-lg hover:bg-[#E2E6DF] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Huỷ</span>
                      </button>
                      <button
                        type="submit"
                        disabled={savingAnnouncement}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-gradient-to-r from-[#EA580C] to-[#E11D48] rounded-lg hover:opacity-95 disabled:opacity-60 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{savingAnnouncement ? 'Đang lưu...' : 'Lưu thông báo'}</span>
                      </button>
                    </div>
                  </div>
                </form>
              ) : announcementEnabled ? (
                <div
                  className={`marquee-wrapper mb-5 rounded-xl border p-2.5 flex items-center gap-2.5 overflow-hidden ${theme.barClass}`}
                >
                  <span
                    className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold tracking-wide uppercase ${theme.badgeClass}`}
                  >
                    <Megaphone className="w-3.5 h-3.5 shrink-0" />
                    <span>{t('Thông báo', 'Notice')}</span>
                  </span>

                  <div className="flex-1 min-w-0 overflow-hidden">
                    <div className="animate-marquee">
                      <span className={`text-xs sm:text-sm font-semibold whitespace-nowrap pr-12 ${theme.textClass}`}>
                        {announcementText}
                      </span>
                      <span
                        aria-hidden="true"
                        className={`text-xs sm:text-sm font-semibold whitespace-nowrap pr-12 ${theme.textClass}`}
                      >
                        {announcementText}
                      </span>
                    </div>
                  </div>

                  {isAdmin && onSaveAnnouncement && (
                    <button
                      type="button"
                      onClick={() => setEditing(true)}
                      aria-label="Sửa thông báo chữ chạy"
                      className={`shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-colors ${theme.editBtnClass}`}
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Sửa</span>
                    </button>
                  )}
                </div>
              ) : isAdmin && onSaveAnnouncement ? (
                <div className="mb-5 rounded-xl border border-dashed border-[#D97706]/50 bg-[#FFFBEB] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-[#92400E]">
                  <span className="font-medium inline-flex items-center gap-1.5">
                    <Megaphone className="w-3.5 h-3.5" />
                    <span>Thông báo chữ chạy đang tắt</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setEditing(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#D97706] text-white font-semibold hover:bg-[#B45309] cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" />
                    <span>Bật &amp; Sửa</span>
                  </button>
                </div>
              ) : null}

              <p className="font-['Be_Vietnam_Pro',system-ui,sans-serif] text-[15px] sm:text-[16px] font-medium leading-[1.7] tracking-[-0.01em] text-[#284233] max-w-[46ch] mb-6">
                Chuyên cung cấp tài khoản Hay Day và gói nâng kho Barn, Silo, mở rộng đất. Khách
                hàng liên hệ zalo để shop tư vấn nhanh nhất.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={onExploreAccounts}
                className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-gradient-to-r from-[#1E6B43] to-[#0D9488] rounded-xl hover:opacity-95 shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Xem {availableAccountCount} acc có sẵn</span>
                <ArrowDownRight className="w-4 h-4 shrink-0" />
              </button>
              <button
                type="button"
                onClick={onJumpToCalculator}
                className="inline-flex items-center gap-2 px-4 py-3 text-sm font-semibold text-[#92400E] bg-[#FEF3C7] border border-[#FCD34D] rounded-xl hover:bg-[#FDE68A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Calculator className="w-4 h-4 shrink-0" />
                <span>Tính vật liệu nâng kho</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="h-full rounded-2xl overflow-hidden border-2 border-white shadow-[0_12px_30px_-18px_rgba(24,36,28,0.4)] bg-white aspect-[16/10] lg:aspect-auto lg:min-h-[380px]">
              <SafeImage
                src={getSiteImage('hero', siteImages)}
                alt="Nông trại Hay Day xanh mát với kho đỏ, tháp chứa nông sản và cánh đồng lúa chín"
                fallbackLabel="Shop Khang Hayday — Tài khoản & Vật liệu Hay Day"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
