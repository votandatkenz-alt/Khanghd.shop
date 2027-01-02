import type {
  AccountImageKey,
  AccountStatus,
  AccountTier,
  AnnouncementColor,
  OrderStatus,
  PaymentMethod,
  SeasonTheme,
  ServiceCategory,
  SiteImageKey,
  SiteImageMap,
  TopupStatus,
  WalletTxType,
} from '../types/store';
import heroHaydayFarmImg from '../assets/images/hero_hayday_farm_1798317661459.jpg';
import accTierStarterImg from '../assets/images/acc_tier_starter_1798317662285.jpg';
import accTierProImg from '../assets/images/acc_tier_pro_1798317663988.jpg';
import accTierVipImg from '../assets/images/acc_tier_vip_1798317661865.jpg';
import serviceBarnSiloImg from '../assets/images/service_barn_silo_1798317661713.jpg';
import serviceLandExpansionImg from '../assets/images/service_land_expansion_1798317664273.jpg';

export const ADMIN_EMAIL = 'votandatkenz@gmail.com';
export const EMPTY_WAREHOUSE_DEPOSIT = 100_000;
export const VIETNAM_TIMEZONE = 'Asia/Ho_Chi_Minh';
export const UPGRADE_SERVICE_NOTICE =
  'Treo cố định 1acc - mỗi ngày qua mua - Shop treo thủ công, không sử dụng bot/auto nếu có sai sót liên hệ qua Zalo / Facebook để được hỗ trợ.';
export const BEFORE_22H_NOTICE =
  'Quy định: Mua từ 7:00 giờ sáng đến 22:00 giờ tối , đồ được làm mới sau 23:00 giờ tối cùng ngày';
export const AFTER_22H_NOTICE = 'Mua đồ sau 22:00 tối hôm sau sẽ không có đồ';
export const ONE_DAY_BEFORE_22H_NOTICE =
  'Quy định: Mua từ 7:00 giờ sáng đến 22:00 giờ tối , đồ được làm mới sau 23:00 giờ tối cùng ngày';
export const ORDER_WAITING_FRIEND_TEXT = 'Chờ giao hàng - shop gửi kết bạn trong ngày';
export const ORDER_WAITING_STATUS_LEVEL_TEXT =
  'Shop sẽ thông báo thông tin Level + tên acc treo đồ ở mục trạng thái đơn hàng.';
export const EXPIRING_SOON_DAYS = 3;

export function getPackageScheduleNotices(totalDays?: number | null): {
  primary: string;
  late: string | null;
} {
  if (totalDays === 1) {
    return {
      primary: ONE_DAY_BEFORE_22H_NOTICE,
      late: null,
    };
  }
  return {
    primary: BEFORE_22H_NOTICE,
    late: AFTER_22H_NOTICE,
  };
}

export function getShortUpgradeProductName(code: string, title?: string): string {
  const c = (code ?? '').toUpperCase();
  const t = (title ?? '').toLowerCase();
  if (c.includes('COMBO') || (t.includes('barn') && t.includes('silo'))) return 'Barn & Silo';
  if (c.includes('BARN') || t.includes('barn')) return 'Barn';
  if (c.includes('SILO') || t.includes('silo')) return 'Silo';
  if (c.includes('LAND') || c.includes('DAT') || t.includes('mở đất') || t.includes('mở rộng đất')) {
    return 'Land';
  }
  return (title ?? code).trim() || code;
}

export function isUpgradeOrderPaymentConfirmed(order: {
  paymentMethod?: PaymentMethod;
  paymentConfirmedByAdmin?: boolean;
}): boolean {
  return order.paymentMethod === 'wallet' || Boolean(order.paymentConfirmedByAdmin);
}

export function getEmptyBarnDepositAmount(acc: {
  price: number;
  discountPercent?: number;
  discountAmount?: number;
  depositAmount?: number;
}): number {
  const finalPrice = getDiscountedPrice(acc.price, acc.discountPercent, acc.discountAmount);
  const raw = Math.round(Number(acc.depositAmount ?? 0));
  if (raw >= 1000) {
    return Math.min(finalPrice, raw);
  }
  return Math.min(finalPrice, EMPTY_WAREHOUSE_DEPOSIT);
}

export function getEmptyBarnStageLabel(
  stage?: 'ordered' | 'account_ready' | 'delivered',
  status?: OrderStatus
): string {
  if (status === 'cancelled') return 'Đã hủy';
  if (status === 'completed' || stage === 'delivered') return 'Đã giao acc';
  if (stage === 'account_ready') return 'Đã có acc — liên hệ Zalo/FB nhận acc';
  return 'Đã nhận đơn order acc kho trống (2–3 ngày)';
}

export function normalizeDiscountPercent(discountPercent?: number): number {
  const raw = Number(discountPercent ?? 0);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  return Math.max(0, Math.min(95, raw));
}

export function formatDiscountPercent(discountPercent?: number): string {
  const pct = normalizeDiscountPercent(discountPercent);
  if (pct <= 0) return '0';
  return pct.toFixed(2).replace(/\.?0+$/, '') || '0';
}

export function calcExactDiscountPercent(price: number, amount: number): number {
  if (price <= 0 || amount <= 0) return 0;
  const maxDiscount = price > 1000 ? price - 1000 : price;
  const clamped = Math.min(maxDiscount, amount);
  if (clamped <= 0) return 0;
  return Math.max(0, Math.min(95, Math.round((clamped / price) * 1_000_000) / 10_000));
}

export function isToolService(svc: { code?: string }): boolean {
  return (svc.code ?? '').trim().toUpperCase().startsWith('TOOL-');
}

export function sortByDiscountFirst<T extends { discountPercent?: number }>(list: T[]): T[] {
  return [...list].sort((a, b) => {
    const da = normalizeDiscountPercent(a.discountPercent);
    const db = normalizeDiscountPercent(b.discountPercent);
    if ((da > 0) !== (db > 0)) return db > 0 ? 1 : -1;
    if (da > 0 && db > 0 && db !== da) return db - da;
    return 0;
  });
}

export const SEASON_THEMES: Record<
  SeasonTheme,
  { label: string; emoji: string; badgeClass: string; swatchClass: string }
> = {
  default: {
    label: 'Mặc định',
    emoji: '🌿',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
    swatchClass: 'bg-gradient-to-br from-[#F1FAF3] to-[#D1FAE5] border-emerald-300',
  },
  winter: {
    label: 'Mùa đông',
    emoji: '❄️',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
    swatchClass: 'bg-gradient-to-br from-[#E0F2FE] via-[#BAE6FD] to-[#FFFFFF] border-sky-300',
  },
  spring: {
    label: 'Mùa xuân',
    emoji: '🌸',
    badgeClass: 'bg-pink-100 text-pink-800 border-pink-200',
    swatchClass: 'bg-gradient-to-br from-[#FCE7F3] via-[#FBCFE8] to-[#ECFDF5] border-pink-300',
  },
  summer: {
    label: 'Mùa hạ',
    emoji: '☀️',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-200',
    swatchClass: 'bg-gradient-to-br from-[#FEF3C7] via-[#FDE68A] to-[#BAE6FD] border-amber-300',
  },
  autumn: {
    label: 'Mùa thu',
    emoji: '🍂',
    badgeClass: 'bg-orange-100 text-orange-900 border-orange-200',
    swatchClass: 'bg-gradient-to-br from-[#FFEDD5] via-[#FDBA74] to-[#FEF3C7] border-orange-300',
  },
};

export const DEFAULT_FARM_INFO_LINES = [
  'Có ít đồ trang trí',
  'Ô máy sản xuất mặc định - Máy mua đủ theo level',
  'Thị trấn Lv1 - Ao cá mặc định 2 ao',
] as const;

export const DEFAULT_FARM_INFO = DEFAULT_FARM_INFO_LINES.map((l) => `• ${l}`).join('\n');

export const GMAIL_STATUS_OPTIONS = [
  'Chưa có',
  'Giao Gmail',
  'Đổi Gmail',
  'Đăng nhập 15 ngày đổi Gmail',
] as const;

export const DEFAULT_GMAIL_STATUS: (typeof GMAIL_STATUS_OPTIONS)[number] = 'Chưa có';

export function normalizeGmailStatus(value: unknown): (typeof GMAIL_STATUS_OPTIONS)[number] {
  const s = typeof value === 'string' ? value.trim() : '';
  if ((GMAIL_STATUS_OPTIONS as readonly string[]).includes(s)) {
    return s as (typeof GMAIL_STATUS_OPTIONS)[number];
  }
  return DEFAULT_GMAIL_STATUS;
}

export function getGmailStatusBadgeClass(status: (typeof GMAIL_STATUS_OPTIONS)[number]): string {
  switch (status) {
    case 'Giao Gmail':
      return 'bg-[#DCFCE7] text-[#14532D] border-[#86EFAC] dark:bg-[#173A2B] dark:text-[#86EFAC] dark:border-[#245940]';
    case 'Đổi Gmail':
      return 'bg-[#DBEAFE] text-[#1E3A8A] border-[#93C5FD] dark:bg-[#172B47] dark:text-[#93C5FD] dark:border-[#264673]';
    case 'Đăng nhập 15 ngày đổi Gmail':
      return 'bg-[#FEF3C7] text-[#92400E] border-[#FCD34D] dark:bg-[#3A2E14] dark:text-[#FCD34D] dark:border-[#634E1E]';
    case 'Chưa có':
    default:
      return 'bg-[#F3F4F6] text-[#4B5563] border-[#D1D5DB] dark:bg-[#233235] dark:text-[#B6C7C2] dark:border-[#364D52]';
  }
}

export function stripLeadingBullet(line: string): string {
  return line.replace(/^(?:[•]\s*)+/, '').trim();
}

export function parseFarmInfoLines(raw?: string | null): string[] {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return [...DEFAULT_FARM_INFO_LINES];
  const parts = text.includes('\n') ? text.split(/\r?\n/) : text.split('·');
  const cleaned = parts.map((p) => stripLeadingBullet(p)).filter(Boolean);
  return cleaned.length > 0 ? cleaned : [...DEFAULT_FARM_INFO_LINES];
}

export function formatFarmInfoForEdit(raw?: string | null): string {
  const lines = parseFarmInfoLines(raw);
  return lines.map((line) => `• ${line}`).join('\n');
}

export function normalizeBulletText(raw?: string | null): string {
  const text = typeof raw === 'string' ? raw : '';
  if (!text.trim()) return '';
  return text
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return '';
      if (/^•/.test(trimmed)) {
        return `• ${stripLeadingBullet(trimmed)}`;
      }
      return trimmed;
    })
    .join('\n')
    .trim();
}

export function handleBulletTextareaEnter(
  e: {
    key: string;
    shiftKey?: boolean;
    nativeEvent?: { isComposing?: boolean };
    preventDefault: () => void;
    currentTarget: HTMLTextAreaElement;
  },
  currentValue: string,
  onChange: (nextValue: string) => void
): void {
  if (e.key !== 'Enter' || e.nativeEvent?.isComposing) return;
  e.preventDefault();
  const el = e.currentTarget;
  const start = el.selectionStart ?? currentValue.length;
  const end = el.selectionEnd ?? currentValue.length;
  const before = currentValue.slice(0, start);
  const after = currentValue.slice(end);
  const nextLineAlreadyBulleted = /^\s*•\s*/.test(after);
  const insertion = nextLineAlreadyBulleted ? '\n' : '\n• ';
  const nextValue = `${before}${insertion}${after}`;
  const nextCursor = start + insertion.length;
  onChange(nextValue);
  window.requestAnimationFrame(() => {
    el.selectionStart = nextCursor;
    el.selectionEnd = nextCursor;
  });
}

export const DEFAULT_BRAND_AVATAR_URL = '/assets/aistudio/Tom_50282cf1.webp';
export const DEFAULT_SITE_AVATAR_URL = '/assets/aistudio/5089A67E-1CD4-4A10-9A66-1A33FD40EA58_d1bb1e3f.png';
export const DEFAULT_HERO_SUBTITLE =
  'Shop giao hàng thủ công không có Bot/Auto. Đơn hàng xử lý chậm nếu có sai sót, thắc mắc vui lòng liên hệ qua Zalo/ Facebook để được hỗ trợ sớm nhất nhennn...';

export function isCoinSelfWithdrawService(pkg: { code?: string; title?: string }): boolean {
  const code = (pkg.code ?? '').trim().toUpperCase();
  if (code.startsWith('COIN-SELF-')) return true;
  const title = (pkg.title ?? '').toLowerCase();
  return title.includes('tự rút');
}

export const DEFAULT_ANNOUNCEMENT_TEXT =
  'Chào mừng bạn đến với Tom Shop! Hỗ trợ nhanh qua Zalo & Facebook · Nâng kho Barn, Silo & Mở đất từ 7h sáng đến 22h tối mỗi ngày!';

export const ANNOUNCEMENT_THEMES: Record<
  AnnouncementColor,
  {
    label: string;
    barClass: string;
    badgeClass: string;
    swatchClass: string;
    textClass: string;
    editBtnClass: string;
  }
> = {
  sunset: {
    label: 'Cam Đỏ',
    barClass:
      'bg-gradient-to-r from-[#EA580C] via-[#E11D48] to-[#F59E0B] border-[#FB923C]/60 shadow-[0_8px_24px_-10px_rgba(225,29,72,0.55)]',
    badgeClass: 'bg-white/22 text-white border border-white/30',
    swatchClass: 'bg-gradient-to-r from-[#EA580C] via-[#E11D48] to-[#F59E0B]',
    textClass: 'text-white',
    editBtnClass: 'bg-white/20 hover:bg-white/30 text-white border border-white/30',
  },
  amber: {
    label: 'Vàng Mật Ong',
    barClass:
      'bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#EA580C] border-[#FCD34D]/70 shadow-[0_8px_24px_-10px_rgba(217,119,6,0.55)]',
    badgeClass: 'bg-[#18241C]/20 text-white border border-white/30',
    swatchClass: 'bg-gradient-to-r from-[#D97706] via-[#F59E0B] to-[#EA580C]',
    textClass: 'text-white',
    editBtnClass: 'bg-white/20 hover:bg-white/30 text-white border border-white/30',
  },
  emerald: {
    label: 'Xanh Ngọc',
    barClass:
      'bg-gradient-to-r from-[#059669] via-[#10B981] to-[#0D9488] border-[#6EE7B7]/60 shadow-[0_8px_24px_-10px_rgba(5,150,105,0.55)]',
    badgeClass: 'bg-white/22 text-white border border-white/30',
    swatchClass: 'bg-gradient-to-r from-[#059669] via-[#10B981] to-[#0D9488]',
    textClass: 'text-white',
    editBtnClass: 'bg-white/20 hover:bg-white/30 text-white border border-white/30',
  },
  ocean: {
    label: 'Xanh Tím',
    barClass:
      'bg-gradient-to-r from-[#0284C7] via-[#4F46E5] to-[#7C3AED] border-[#93C5FD]/60 shadow-[0_8px_24px_-10px_rgba(79,70,229,0.55)]',
    badgeClass: 'bg-white/22 text-white border border-white/30',
    swatchClass: 'bg-gradient-to-r from-[#0284C7] via-[#4F46E5] to-[#7C3AED]',
    textClass: 'text-white',
    editBtnClass: 'bg-white/20 hover:bg-white/30 text-white border border-white/30',
  },
};

export const COIN_TRADE_RULES = {
  barnRequirement: 'Yêu cầu dọn kho vật phẩm (Barn) trống 500+.',
  method:
    'Hình thức giao dịch: Shop bán đồ giá 10 xu, bạn mua lại về bán giá max. Shop qua mua lại cứ thế lặp đi lặp lại cho đến khi đủ.',
  strictWarning: 'Tuyệt đối: Không đăng báo, Không nghỉ giữa chừng.',
} as const;

export const SHOP_CONTACT = {
  brand: 'Tom Shop',
  zalo: '0977157644',
  momo: '0977157644',
  facebook: 'https://www.facebook.com/nguyen.khang.877915?locale=vi_VN',
  hours: '14:00 - 24:00 mỗi ngày',
  bankName: 'VietinBank',
  bankAccount: '109889172856',
  bankHolder: 'NGUYEN VI KHANG',
  isOpen: true,
  announcementText: DEFAULT_ANNOUNCEMENT_TEXT,
  announcementEnabled: true,
  announcementColor: 'sunset' as AnnouncementColor,
  coinEnabled: true,
  walletPaymentEnabled: true,
  minTopupAmount: 2000,
  seasonTheme: 'default' as SeasonTheme,
};

export const IMAGE_PATHS: Record<SiteImageKey, string> = {
  hero: heroHaydayFarmImg,
  starter: accTierStarterImg,
  pro: accTierProImg,
  vip: accTierVipImg,
  barnSilo: serviceBarnSiloImg,
  land: serviceLandExpansionImg,
  food: '/assets/aistudio/1798366176721_6900461221853050264_6900461221853050264_2dc092409a86c9bb1f3697e7a0e7cc7c_bc4d6135.jpg',
  coin: '',
  itemIceCream: '',
  itemDiamondRing: '',
  pkgBarn: '/assets/aistudio/448px-Barn_73f518cd.webp',
  pkgSilo: '/assets/aistudio/Silo_29_143fb1bb.webp',
  pkgLand: '/assets/aistudio/Plot_Locked_e3820a5d.webp',
  barnShopDemo:
    '/assets/aistudio/1798323319686_6900461221853050264_6900461221853050264_588c6f68e52e11faa2aa366c92d0ffd5_06ea12a5.jpg',
  siloShopDemo:
    '/assets/aistudio/1798323319715_6900461221853050264_6900461221853050264_ce322d43bbff8f20bf016cf24cd71570_f6b4e391.jpg',
  landShopDemo:
    '/assets/aistudio/1798323319733_6900461221853050264_6900461221853050264_a24406fe03418eb34047dd077c5b1fdb_c55516e9.jpg',
};

export const SITE_IMAGE_SLOTS: Array<{
  key: SiteImageKey;
  label: string;
  location: string;
}> = [
  { key: 'pkgBarn', label: 'Biểu tượng gói Barn', location: 'Thẻ gói & Nguyên liệu Barn' },
  { key: 'pkgSilo', label: 'Biểu tượng gói Silo', location: 'Thẻ gói & Nguyên liệu Silo' },
  { key: 'pkgLand', label: 'Biểu tượng gói Mở đất', location: 'Thẻ gói & Nguyên liệu Land' },
];

export function isUsableImageUrl(raw?: string): boolean {
  const trimmed = raw?.trim();
  if (!trimmed) return false;
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('data:image/') ||
    trimmed.startsWith('/')
  );
}

export function getSiteImage(key: SiteImageKey, overrides?: SiteImageMap): string {
  const custom = overrides?.[key]?.trim();
  if (custom && isUsableImageUrl(custom)) return custom;
  return IMAGE_PATHS[key] ?? '';
}

export function getAccountImage(
  imageKey: AccountImageKey,
  imageUrl?: string,
  overrides?: SiteImageMap
): string {
  const trimmed = imageUrl?.trim();
  if (
    trimmed &&
    (trimmed.startsWith('https://') ||
      trimmed.startsWith('http://') ||
      trimmed.startsWith('data:image/'))
  ) {
    return trimmed;
  }
  if (imageKey === 'vip') return getSiteImage('vip', overrides);
  if (imageKey === 'pro') return getSiteImage('pro', overrides);
  return getSiteImage('starter', overrides);
}

export function getAccountImages(
  imageKey: AccountImageKey,
  imageUrl?: string,
  imageUrls?: string[],
  overrides?: SiteImageMap
): string[] {
  const list: string[] = [];
  const pushValid = (raw?: string) => {
    const trimmed = raw?.trim();
    if (!trimmed) return;
    const isValid =
      trimmed.startsWith('https://') ||
      trimmed.startsWith('http://') ||
      trimmed.startsWith('data:image/');
    if (isValid && !list.includes(trimmed) && list.length < 3) {
      list.push(trimmed);
    }
  };
  if (Array.isArray(imageUrls)) {
    for (const url of imageUrls) pushValid(url);
  }
  if (list.length === 0) {
    pushValid(imageUrl);
  }
  if (list.length === 0) {
    list.push(getAccountImage(imageKey, undefined, overrides));
  }
  return list;
}

export function getImageKeyForTier(tier: AccountTier): AccountImageKey {
  if (tier === 'vip' || tier === 'kho_co_do') return 'vip';
  if (tier === 'pro') return 'pro';
  return 'starter';
}

export function getServiceImage(
  category: ServiceCategory,
  overrides?: SiteImageMap,
  pkg?: { code?: string; imageUrl?: string }
): string {
  const pkgImg = pkg?.imageUrl?.trim();
  if (pkgImg && isUsableImageUrl(pkgImg)) return pkgImg;
  const code = pkg?.code?.toUpperCase() ?? '';
  if (code === 'FOOD-ICE-100' || code.includes('ICE')) {
    const ice = getSiteImage('itemIceCream', overrides);
    if (ice) return ice;
    return '';
  }
  if (code === 'FOOD-RING-100' || code.includes('RING')) {
    const ring = getSiteImage('itemDiamondRing', overrides);
    if (ring) return ring;
    return '';
  }
  if (category === 'barn') return getSiteImage('pkgBarn', overrides);
  if (category === 'silo') return getSiteImage('pkgSilo', overrides);
  if (category === 'land') return getSiteImage('pkgLand', overrides);
  if (category === 'food') return getSiteImage('food', overrides);
  if (category === 'coin') return getSiteImage('coin', overrides);
  return getSiteImage('barnSilo', overrides);
}

export function formatVND(amount: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(amount))}đ`;
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('vi-VN').format(Math.round(value));
}

export function formatShortCoins(coins: number): string {
  if (coins >= 1_000_000) {
    const val = coins / 1_000_000;
    return `${val % 1 === 0 ? val.toFixed(0) : val.toFixed(1)}M+`;
  }
  if (coins >= 1_000) {
    return `${Math.round(coins / 1_000)}K+`;
  }
  return `${coins}`;
}

export function getDiscountedPrice(
  price: number,
  discountPercent?: number,
  discountAmount?: number
): number {
  const basePrice = Math.round(price);
  const exactAmt = Math.round(Number(discountAmount ?? 0));
  if (exactAmt > 0) {
    return Math.max(1000, basePrice - exactAmt);
  }
  const pct = normalizeDiscountPercent(discountPercent);
  if (pct <= 0) return basePrice;
  return Math.max(1000, Math.round((basePrice * (100 - pct)) / 100));
}

export function formatDiamondsDisplay(diamonds: number, diamondsRandom?: boolean): string {
  if (diamondsRandom) return 'Random';
  return `${formatNumber(diamonds)}+`;
}

export function getTierLabel(tier: AccountTier): string {
  return tier === 'kho_trong' ? 'Acc kho trống' : 'Acc kho có đồ';
}

export function getWarrantyPolicy(tier: AccountTier): {
  title: string;
  lockDays: number;
  items: string[];
} {
  if (tier === 'kho_trong') {
    return {
      title: 'Chính sách bảo hành · Kho trống',
      lockDays: 58,
      items: [
        'Bảo hành khóa lớn 58 ngày',
        'Bảo hành Lv7 Theo dõi và bot “Sunik" mua shop',
        'Các vấn đề khác không bảo hành',
      ],
    };
  }
  return {
    title: 'Chính sách bảo hành · Kho có đồ',
    lockDays: 60,
    items: [
      'Bảo hành khóa lớn 60 ngày',
      'Bảo hành Lv7 Theo dõi và bot “Sunik" mua shop',
      'Các vấn đề khác không bảo hành',
    ],
  };
}

export function resolveAccountWarranty(acc: {
  tier: AccountTier;
  hasWarranty?: boolean;
  hasLockWarranty60?: boolean;
  hasLockWarranty58?: boolean;
}): {
  hasWarranty: boolean;
  lock60: boolean;
  lock58: boolean;
  hasAnyLockWarranty: boolean;
  lockLabel: string;
  policyTitle: string;
  items: string[];
} {
  const hasWarranty = acc.hasWarranty !== false;
  const isEmpty = acc.tier === 'kho_trong';
  const default60 = hasWarranty && !isEmpty;
  const default58 = hasWarranty && isEmpty;
  const lock60 =
    hasWarranty &&
    (typeof acc.hasLockWarranty60 === 'boolean' ? acc.hasLockWarranty60 : default60);
  const lock58 =
    hasWarranty &&
    (typeof acc.hasLockWarranty58 === 'boolean' ? acc.hasLockWarranty58 : default58);
  const hasAnyLockWarranty = lock60 || lock58;

  const lockLabel = !hasWarranty
    ? 'Không bảo hành'
    : lock60 && lock58
    ? 'Bảo hành khóa lớn 60 ngày & 58 ngày'
    : lock60
    ? 'Bảo hành khóa lớn 60 ngày'
    : lock58
    ? 'Bảo hành khóa lớn 58 ngày'
    : 'Không bảo hành khóa';

  const items: string[] = [];
  if (hasWarranty) {
    items.push(lockLabel);
    items.push('Bảo hành Lv7 Theo dõi và bot “Sunik" mua shop');
    items.push('Các vấn đề khác không bảo hành');
  }

  return {
    hasWarranty,
    lock60,
    lock58,
    hasAnyLockWarranty,
    lockLabel,
    policyTitle: isEmpty ? 'Chính sách bảo hành · Kho trống' : 'Chính sách bảo hành · Kho có đồ',
    items,
  };
}

export function getUpgradeFriendNotice(params: {
  hasBarnOrSilo: boolean;
  hasLand: boolean;
}): string | null {
  if (params.hasBarnOrSilo && params.hasLand) {
    return 'Nâng kho (Shop sẽ gửi kết bạn Lv7 - 10) và Mở đất (shop sẽ gửi kết bạn Lv22 - 60). Bạn hãy chấp nhận kết bạn và qua mua.';
  }
  if (params.hasBarnOrSilo) {
    return '(Shop sẽ gửi kết bạn Lv7 - 10) bạn hãy chấp nhận và qua mua.';
  }
  if (params.hasLand) {
    return 'Mở đất (shop sẽ gửi kết bạn Lv22 - 60) bạn hãy chấp nhận kết bạn và qua mua.';
  }
  return null;
}

export function buildFormattedOrderMessage(params: {
  orderCode: string;
  orderLabel: string;
  customerName: string;
  contactPhone: string;
  itemsSummary: string;
  amountDueNow: number;
  fullTotal: number;
  hasDeposit: boolean;
  paymentMethodLabel: string;
  isConciseUpgrade?: boolean;
  paymentStatusText?: string;
  farmTag?: string;
  planScheduleText?: string | null;
  friendNotice?: string | null;
  userNote?: string;
  transferMemo?: string;
}): string {
  if (params.isConciseUpgrade) {
    const lines = [
      `[${params.orderLabel}] #${params.orderCode}`,
      `Khách hàng: ${params.customerName}`,
      `Sản phẩm: ${params.itemsSummary}`,
    ];
    if (params.farmTag) {
      lines.push(`Mã #tag: ${params.farmTag}`);
    }
    if (params.planScheduleText) {
      lines.push(`Lịch gói: ${params.planScheduleText}`);
    }
    lines.push(`Thanh toán: ${params.paymentStatusText || params.paymentMethodLabel}`);
    if (params.transferMemo) {
      lines.push(`Nội dung CK: ${params.transferMemo}`);
    }
    lines.push(`Chờ giao hàng: ${ORDER_WAITING_STATUS_LEVEL_TEXT}`);
    return lines.join('\n');
  }

  const cleanPhone = params.contactPhone.trim();
  const lines = [
    `[${params.orderLabel}] #${params.orderCode}`,
    cleanPhone
      ? `Khách hàng: ${params.customerName} · SĐT/Zalo: ${cleanPhone}`
      : `Khách hàng: ${params.customerName}`,
    `Sản phẩm: ${params.itemsSummary}`,
  ];
  if (params.hasDeposit) {
    const remaining = Math.max(0, params.fullTotal - params.amountDueNow);
    lines.push(
      `Tổng đơn: ${formatVND(params.fullTotal)} | Cọc trước: ${formatVND(params.amountDueNow)} | Còn lại: ${formatVND(remaining)}`
    );
  } else {
    lines.push(`Thanh toán: ${formatVND(params.amountDueNow)}`);
  }
  lines.push(`Hình thức: ${params.paymentMethodLabel}`);
  if (params.transferMemo) {
    lines.push(`Nội dung CK: ${params.transferMemo}`);
  }
  if (params.farmTag) {
    lines.push(`Mã #tag nông trại: ${params.farmTag}`);
  }
  if (params.planScheduleText) {
    lines.push(`Lịch gói: ${params.planScheduleText}`);
  }
  if (params.userNote) {
    lines.push(`Ghi chú: ${params.userNote}`);
  }
  if (params.friendNotice) {
    lines.push(`Chờ giao hàng: ${params.friendNotice}`);
  }
  return lines.join('\n');
}

export function getFriendRequestStatusText(order: {
  status: OrderStatus;
  friendRequestSent?: boolean;
  friendRequestLevel?: string;
}): string {
  if (order.status === 'cancelled') return 'Đơn hàng đã huỷ';
  if (order.status === 'completed') return 'Hoàn thành';
  if (order.friendRequestSent) {
    const lv = order.friendRequestLevel?.trim();
    return lv ? `Shop đã gửi kết bạn level ${lv}` : 'Shop đã gửi kết bạn';
  }
  return ORDER_WAITING_FRIEND_TEXT;
}

export function isUpgradeServiceCategory(category?: ServiceCategory): boolean {
  return (
    category === 'barn' ||
    category === 'silo' ||
    category === 'combo_kho' ||
    category === 'land'
  );
}

export function isDirectContactServiceCategory(category?: ServiceCategory): boolean {
  return category === 'food' || category === 'coin';
}

export function getServiceListingStatusText(order: {
  itemsListed?: boolean;
  listingDateText?: string;
}): string {
  if (order.itemsListed) {
    const dt = order.listingDateText?.trim();
    return dt ? `Đã treo đồ cho ngày ${dt}` : 'Đã treo đồ';
  }
  return 'Chưa treo đồ';
}

export function normalizeFarmTag(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^#A-Z0-9]/g, '');
  if (!cleaned) return '';
  return cleaned.startsWith('#') ? cleaned.slice(0, 10) : `#${cleaned.slice(0, 9)}`;
}

/** Validates free-typed Hay Day farm tag: must start with '#' and be 7 to 10 characters total. */
export function isValidFarmTag(raw: string): boolean {
  const trimmed = raw.trim().toUpperCase();
  if (!trimmed.startsWith('#')) return false;
  if (trimmed.length < 7 || trimmed.length > 10) return false;
  return /^#[A-Z0-9]{6,9}$/.test(trimmed);
}

export function toFarmTagKey(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
}

export function isOrderExpiringSoon(schedule: OrderScheduleInfo | null): boolean {
  if (!schedule || schedule.isExpired) return false;
  return schedule.remainingDays <= EXPIRING_SOON_DAYS;
}

export function buildZaloHref(phone = SHOP_CONTACT.zalo): string {
  const digits = phone.replace(/\D/g, '') || '0977157644';
  return `https://zalo.me/${digits}`;
}

export function getAccountStatusLabel(status: AccountStatus): string {
  switch (status) {
    case 'available':
      return 'Còn hàng';
    case 'reserved':
      return 'Đang giữ chỗ';
    case 'sold':
      return 'Đã bán';
  }
}

export function getServiceCategoryLabel(category: ServiceCategory, code?: string): string {
  if (code && isToolService({ code })) return 'Dụng cụ';
  switch (category) {
    case 'barn':
      return 'Nâng kho Barn';
    case 'silo':
      return 'Nâng kho Silo';
    case 'combo_kho':
      return 'Combo Barn + Silo';
    case 'land':
      return 'Mở rộng đất';
    case 'food':
      return 'Food lộn xộn';
    case 'coin':
      return 'Coin (Xu)';
  }
}

export function getOrderStatusLabel(status: OrderStatus): string {
  switch (status) {
    case 'pending':
      return 'Chờ xác nhận';
    case 'processing':
      return 'Đang giao dịch';
    case 'completed':
      return 'Hoàn thành';
    case 'cancelled':
      return 'Đã huỷ';
  }
}

export function getPaymentMethodLabel(method: PaymentMethod): string {
  switch (method) {
    case 'wallet':
      return 'Trừ số dư ví tài khoản';
    case 'sepay':
      return 'SePay (Chuyển khoản tự động)';
    case 'vietqr':
      return 'Chuyển khoản ngân hàng';
    case 'momo':
      return 'Ví MoMo';
    case 'contact':
      return 'Liên hệ Zalo / Facebook để mua';
  }
}

export function getTopupStatusLabel(status: TopupStatus): string {
  switch (status) {
    case 'pending':
      return 'Chờ duyệt';
    case 'approved':
      return 'Đã cộng tiền';
    case 'rejected':
      return 'Đã từ chối';
  }
}

export function getWalletTxTypeLabel(type: WalletTxType): string {
  switch (type) {
    case 'deposit':
      return 'Nạp tiền';
    case 'purchase':
      return 'Thanh toán đơn';
    case 'refund':
      return 'Hoàn tiền';
    case 'adjust':
      return 'Điều chỉnh';
  }
}

export function parseOrderDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    const secs = (value as { seconds: number }).seconds;
    if (typeof secs === 'number') {
      const d = new Date(secs * 1000);
      return Number.isNaN(d.getTime()) ? null : d;
    }
  }
  return null;
}

function getVietnamDateParts(date: Date): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: VIETNAM_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const year = Number(parts.find((p) => p.type === 'year')?.value ?? date.getUTCFullYear());
  const month = Number(parts.find((p) => p.type === 'month')?.value ?? date.getUTCMonth() + 1);
  const day = Number(parts.find((p) => p.type === 'day')?.value ?? date.getUTCDate());
  return { year, month, day };
}

/** Returns current hour (0-23) in Vietnam timezone (Asia/Ho_Chi_Minh). */
export function getVietnamHourNow(): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: VIETNAM_TIMEZONE,
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? new Date().getUTCHours() + 7);
  return Number.isNaN(h) ? 0 : h % 24;
}

/** True when Vietnam local time is >= 22:00 or < 07:00. */
export function isAfter22hOrBefore7hVN(): boolean {
  const hour = getVietnamHourNow();
  return hour >= 22 || hour < 7;
}

/** Returns today's day/month in Vietnam timezone as DD/MM. */
export function getTodayDayMonthVN(): string {
  const { day, month } = getVietnamDateParts(new Date());
  return `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`;
}

/** Returns a UTC-midnight Date representing today's calendar day in Vietnam (Asia/Ho_Chi_Minh). */
export function getVietnamToday(): Date {
  const { year, month, day } = getVietnamDateParts(new Date());
  return new Date(Date.UTC(year, month - 1, day));
}

/** Converts an instant (e.g. Date or ISO timestamp) into its UTC-midnight calendar day in Vietnam. */
export function toVietnamCalendarDate(instant: Date): Date {
  const { year, month, day } = getVietnamDateParts(instant);
  return new Date(Date.UTC(year, month - 1, day));
}

/** Encodes a calendar Date (UTC-midnight) as YYYY-MM-DD. */
export function toVietnamDateKey(date: Date): string {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(date.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/** Parses YYYY-MM-DD, dd/mm/yyyy, or ISO instant string into a Vietnam calendar Date (UTC-midnight). */
export function parseVietnamDateInput(raw?: string): Date {
  if (!raw) return getVietnamToday();
  const trimmed = raw.trim();
  const keyMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (keyMatch) {
    return new Date(Date.UTC(Number(keyMatch[1]), Number(keyMatch[2]) - 1, Number(keyMatch[3])));
  }
  const shortMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (shortMatch) {
    return new Date(Date.UTC(Number(shortMatch[3]), Number(shortMatch[2]) - 1, Number(shortMatch[1])));
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return getVietnamToday();
  return toVietnamCalendarDate(parsed);
}

export function formatTimestamp(value: unknown): string {
  const date = parseOrderDate(value);
  if (!date) return 'Vừa xong';
  return new Intl.DateTimeFormat('vi-VN', {
    timeZone: VIETNAM_TIMEZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDateShort(date: Date): string {
  const dd = String(date.getUTCDate()).padStart(2, '0');
  const mm = String(date.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = date.getUTCFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

/** Exact number of calendar days in the given Date's month (28, 29, 30, or 31). */
export function getDaysInVietnamMonth(date: Date): number {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

/**
 * Inclusive Vietnam solar calendar end date (tính cả ngày đặt là Ngày 1).
 * Ví dụ: 27/12/2026 + 30 ngày -> 25/01/2027 (T12: 27..31 = 5 ngày, T1: 1..25 = 25 ngày).
 * Ví dụ: 27/12/2026 + 15 ngày -> 10/01/2027 (T12: 27..31 = 5 ngày, T1: 1..10 = 10 ngày).
 */
export function getInclusiveEndDate(startDate: Date, totalDays: number): Date {
  return addDays(startDate, Math.max(0, totalDays - 1));
}

export function parseDateShort(raw: string): Date | null {
  const match = raw.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]) - 1;
  const year = Number(match[3]);
  const d = new Date(Date.UTC(year, month, day));
  return Number.isNaN(d.getTime()) ? null : d;
}

export function getServiceDurationDays(
  code: string,
  unitLabel?: string,
  title?: string
): number | null {
  const codeMatch = code.toUpperCase().match(/(?:^|[^0-9A-Z])(\d{1,3})D(?:$|[^0-9A-Z])/);
  if (codeMatch) {
    const days = Number(codeMatch[1]);
    if (days >= 1 && days <= 365) return days;
  }
  const candidates = [unitLabel, title];
  for (const text of candidates) {
    if (!text) continue;
    const labelMatch = text.match(/(?:^|[^0-9])(\d{1,3})\s*(?:ng[aà]y|[nN]|[dD])(?:$|[^0-9a-zA-Zà-ỹÀ-Ỹ])/i);
    if (labelMatch) {
      const days = Number(labelMatch[1]);
      if (days >= 1 && days <= 365) return days;
    }
  }
  return null;
}

export interface OrderScheduleInfo {
  totalDays: number;
  startDate: Date;
  endDate: Date;
  remainingDays: number;
  daysSinceExpired: number;
  isLastDay: boolean;
  elapsedPercent: number;
  isExpired: boolean;
  renewalOf: string | null;
  serviceCodes: Array<{ code: string; qty: number; days: number }>;
}

export function extractOrderSchedule(order: {
  itemsSummary: string;
  note: string;
  createdAt?: unknown;
}): OrderScheduleInfo | null {
  const serviceCodes: Array<{ code: string; qty: number; days: number }> = [];
  const itemParts = order.itemsSummary.split('|');
  for (const part of itemParts) {
    const match = part.trim().match(/^([A-Z0-9-]+).*?x(\d+)\s*$/i);
    if (!match) continue;
    const code = match[1].toUpperCase();
    const qty = Math.max(1, Number(match[2]) || 1);
    const days = getServiceDurationDays(code);
    if (days) {
      serviceCodes.push({ code, qty, days });
    }
  }

  const noteMatch = order.note.match(
    /\[Lịch:\s*(\d+)\s*ngày\s*\|\s*(\d{1,2}\/\d{1,2}\/\d{4})\s*(?:->|→)\s*(\d{1,2}\/\d{1,2}\/\d{4})(?:\s*\|\s*Gia hạn\s*#?([A-Z0-9-]+))?\]/i
  );

  let totalDays = 0;
  let startDate: Date | null = null;
  let endDate: Date | null = null;
  let renewalOf: string | null = null;

  if (noteMatch) {
    totalDays = Math.max(1, Number(noteMatch[1]) || 0);
    startDate = parseDateShort(noteMatch[2]);
    endDate = parseDateShort(noteMatch[3]);
    renewalOf = noteMatch[4] ? noteMatch[4].toUpperCase() : null;
  } else if (serviceCodes.length > 0) {
    totalDays = Math.max(...serviceCodes.map((s) => s.days * s.qty));
    const created = parseOrderDate(order.createdAt);
    startDate = created ? toVietnamCalendarDate(created) : getVietnamToday();
    endDate = getInclusiveEndDate(startDate, totalDays);
  }

  if (!startDate || !endDate || totalDays <= 0) return null;

  const todayStart = getVietnamToday();
  const startMid = new Date(Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate()));
  const endMid = new Date(Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), endDate.getUTCDate()));
  const msPerDay = 86_400_000;

  const diffToEnd = Math.round((endMid.getTime() - todayStart.getTime()) / msPerDay);
  const isExpired = diffToEnd < 0;
  const isLastDay = diffToEnd === 0;
  const daysSinceExpired = isExpired ? Math.abs(diffToEnd) : 0;
  const remainingDays = isExpired ? 0 : diffToEnd + 1;
  const spanDays = Math.max(1, Math.round((endMid.getTime() - startMid.getTime()) / msPerDay) + 1);
  const rawElapsed = Math.round((todayStart.getTime() - startMid.getTime()) / msPerDay) + 1;
  const elapsedDays = Math.max(0, Math.min(spanDays, rawElapsed));
  const elapsedPercent = Math.round((elapsedDays / spanDays) * 100);

  return {
    totalDays,
    startDate: startMid,
    endDate: endMid,
    remainingDays,
    daysSinceExpired,
    isLastDay,
    elapsedPercent,
    isExpired,
    renewalOf,
    serviceCodes,
  };
}

export function generateOrderCode(): string {
  const { month, day } = getVietnamDateParts(new Date());
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `NTM-${mm}${dd}-${rand}`;
}

export function generateTopupCode(): string {
  const { month, day } = getVietnamDateParts(new Date());
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `NAP-${mm}${dd}-${rand}`;
}

export function buildVietQrUrl(params: {
  bankAccount: string;
  amount: number;
  addInfo: string;
  accountName: string;
}): string {
  const cleanAccount = params.bankAccount.replace(/\D/g, '') || '109889172856';
  const cleanAmount = Math.max(0, Math.round(params.amount));
  const query = new URLSearchParams({
    amount: String(cleanAmount),
    addInfo: params.addInfo.slice(0, 50),
    accountName: params.accountName.slice(0, 80),
  });
  return `https://img.vietqr.io/image/ICB-${encodeURIComponent(cleanAccount)}-compact2.png?${query.toString()}`;
}

export function stripAdminImageNote(text?: string): string {
  if (!text) return '';
  return text
    .replace(/\s*[·\-–|]?\s*Admin tự cập nhật ảnh\s*/gi, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'item';
}

export function sanitizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 24) || 'HD-01';
}

/**
 * Calculate Hay Day Barn or Silo materials needed to upgrade from current capacity to target capacity.
 * In Hay Day, capacity grows by +25 until 1000, then +50 per upgrade.
 * Each upgrade needs `n` of each of the 3 materials (where n = upgrade step number).
 */
export function calculateUpgradeMaterials(
  currentCap: number,
  targetCap: number
): { steps: number; perMaterial: number; totalItems: number; setsOf89: number } {
  let cap = Math.max(50, Math.floor(currentCap));
  const goal = Math.max(cap, Math.floor(targetCap));
  let steps = 0;
  let perMaterial = 0;

  while (cap < goal && steps < 400) {
    const nextIncrement = cap < 1000 ? 25 : 50;
    const stepCost = cap < 1000 ? Math.floor((cap - 50) / 25) + 1 : Math.floor((cap - 1000) / 50) + 39;
    cap += nextIncrement;
    steps += 1;
    perMaterial += Math.max(1, stepCost);
  }

  const totalItems = perMaterial * 3;
  const setsOf89 = Math.ceil(totalItems / 89);
  return { steps, perMaterial, totalItems, setsOf89 };
}
