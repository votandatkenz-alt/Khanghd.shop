import { useEffect, useState } from 'react';
import { ArrowDownRight, Calculator, Check, Heart, Megaphone, Pencil, Power, Search, X } from 'lucide-react';
import {
  ANNOUNCEMENT_THEMES,
  DEFAULT_ANNOUNCEMENT_TEXT,
  DEFAULT_HERO_SUBTITLE,
} from '../lib/format';
import type { AnnouncementColor, ShopSettings } from '../types/store';
import { useThemeLanguage } from '../contexts/ThemeLanguageContext';

interface HeroSectionProps {
  shopSettings: ShopSettings;
  heroSubtitle?: string;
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
  onSaveHeroSubtitle?: (next: string) => Promise<void>;
  onExploreAccounts: () => void;
  onJumpToCalculator: () => void;
  onOpenLookup: () => void;
}

const COLOR_OPTIONS: AnnouncementColor[] = ['sunset', 'amber', 'emerald', 'ocean'];

export function HeroSection({
  shopSettings,
  heroSubtitle,
  availableAccountCount,
  isAdmin,
  togglingStatus,
  savingAnnouncement = false,
  onToggleShopOpen,
  onSaveAnnouncement,
  onSaveHeroSubtitle,
  onExploreAccounts,
  onJumpToCalculator,
  onOpenLookup,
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

  const effectiveSubtitle = (heroSubtitle ?? '').trim() || DEFAULT_HERO_SUBTITLE;

  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState(announcementText);
  const [draftEnabled, setDraftEnabled] = useState(announcementEnabled);
  const [draftColor, setDraftColor] = useState<AnnouncementColor>(announcementColor);

  const [editingSubtitle, setEditingSubtitle] = useState(false);
  const [draftSubtitle, setDraftSubtitle] = useState(effectiveSubtitle);
  const [savingSubtitle, setSavingSubtitle] = useState(false);
  const [subtitleError, setSubtitleError] = useState<string | null>(null);

  useEffect(() => {
    if (!editing) {
      setDraftText(announcementText);
      setDraftEnabled(announcementEnabled);
      setDraftColor(announcementColor);
    }
  }, [editing, announcementText, announcementEnabled, announcementColor]);

  useEffect(() => {
    if (!editingSubtitle) {
      setDraftSubtitle(effectiveSubtitle);
    }
  }, [editingSubtitle, effectiveSubtitle]);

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

  const handleSaveSubtitle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveHeroSubtitle) return;
    setSavingSubtitle(true);
    setSubtitleError(null);
    try {
      await onSaveHeroSubtitle(draftSubtitle.trim().slice(0, 500) || DEFAULT_HERO_SUBTITLE);
      setEditingSubtitle(false);
    } catch {
      setSubtitleError('Không thể lưu nội dung lúc này. Vui lòng thử lại.');
    } finally {
      setSavingSubtitle(false);
    }
  };

  return (
    <section id="top" className="max-w-6xl mx-auto px-3.5 sm:px-6 pt-5 pb-8 sm:pt-10 sm:pb-12">
      <div className="rounded-2xl sm:rounded-3xl overflow-hidden bg-gradient-to-br from-[#FCFAF3] via-[#F2F8F3] to-[#FAF4E3] border border-[#D8E5DA] p-4 sm:p-7 shadow-[0_12px_32px_-24px_rgba(27,94,55,0.3)]">
        <div className="flex flex-col">
          <div className="flex flex-col justify-between py-1 min-w-0">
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
                    className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold tracking-wide uppercase ${theme.badgeClass}`}
                  >
                    <Megaphone className="w-2.5 h-2.5 shrink-0" />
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

              {editingSubtitle && isAdmin ? (
                <form
                  onSubmit={(e) => void handleSaveSubtitle(e)}
                  className="mb-5 sm:mb-6 p-3.5 rounded-xl bg-white border-2 border-[#1B5E37]/35 shadow-sm space-y-2.5 max-w-[60ch]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#18241C] inline-flex items-center gap-1.5">
                      <Heart className="w-3.5 h-3.5 text-[#E11D48] fill-[#E11D48]" />
                      <span>Chỉnh sửa dòng giới thiệu shop</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setDraftSubtitle(DEFAULT_HERO_SUBTITLE)}
                      className="text-[11px] font-semibold text-[#1B5E37] hover:underline cursor-pointer"
                    >
                      Khôi phục mẫu
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={draftSubtitle}
                    onChange={(e) => setDraftSubtitle(e.target.value)}
                    placeholder="Nhập lời giới thiệu hiển thị trên đầu trang..."
                    className="w-full px-3 py-2 text-xs sm:text-sm text-[#18241C] bg-[#F9FAFB] border border-[#D1D5DB] rounded-lg focus:outline-none focus:border-[#1B5E37] resize-none leading-relaxed"
                  />
                  {subtitleError && (
                    <p className="text-[11px] font-semibold text-[#B42318]">{subtitleError}</p>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono text-[#526056]">
                      {draftSubtitle.length}/500
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingSubtitle(false);
                          setSubtitleError(null);
                        }}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#526056] bg-[#EFF2EC] rounded-lg hover:bg-[#E2E6DF] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Huỷ</span>
                      </button>
                      <button
                        type="submit"
                        disabled={savingSubtitle}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#1B5E37] rounded-lg hover:bg-[#14482A] disabled:opacity-60 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{savingSubtitle ? 'Đang lưu...' : 'Lưu nội dung'}</span>
                      </button>
                    </div>
                  </div>
                </form>
              ) : (
                <div className="mb-5 sm:mb-6 flex flex-col sm:flex-row sm:items-start gap-2 max-w-[60ch]">
                  <p className="font-sans text-[15px] sm:text-base font-medium leading-[1.65] text-[#284233] flex-1">
                    {effectiveSubtitle}
                    <Heart
                      className="inline-block w-4 h-4 text-[#E11D48] fill-[#E11D48] ml-1.5 -mt-0.5 align-middle"
                      aria-hidden="true"
                    />
                  </p>
                  {isAdmin && onSaveHeroSubtitle && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraftSubtitle(effectiveSubtitle);
                        setSubtitleError(null);
                        setEditingSubtitle(true);
                      }}
                      aria-label="Sửa dòng giới thiệu shop"
                      className="self-start shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#EDF6F0] text-[#1B5E37] border border-[#BFD8C6] text-[11px] font-semibold hover:bg-[#DCEEE2] cursor-pointer transition-colors"
                    >
                      <Pencil className="w-3 h-3" />
                      <span>Sửa</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={onOpenLookup}
                className="inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 sm:py-3 min-h-[42px] text-sm font-bold text-white bg-gradient-to-r from-[#1B5E37] to-[#267346] rounded-xl hover:from-[#14482A] hover:to-[#1B5E37] shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Search className="w-4 h-4 shrink-0" />
                <span>{t('Tra đơn hàng', 'Track Order')}</span>
              </button>
              <button
                type="button"
                onClick={onExploreAccounts}
                className="inline-flex items-center justify-center gap-1.5 px-4 sm:px-5 py-2.5 sm:py-3 min-h-[42px] text-sm font-semibold text-[#1B5E37] bg-[#EDF6F0] border border-[#BFD8C6] rounded-xl hover:bg-[#DCEEE2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Xem {availableAccountCount} acc có sẵn</span>
                <ArrowDownRight className="w-4 h-4 shrink-0" />
              </button>
              <button
                type="button"
                onClick={onJumpToCalculator}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 sm:py-3 min-h-[42px] text-sm font-semibold text-[#7C5206] bg-[#FBF3DC] border border-[#EAD28F] rounded-xl hover:bg-[#F5E6B8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Calculator className="w-4 h-4 shrink-0" />
                <span>Tính vật liệu nâng kho</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
