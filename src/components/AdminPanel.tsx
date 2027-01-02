import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cog,
  Copy,
  Database,
  Image as ImageIcon,
  ImagePlus,
  Lock,
  Megaphone,
  Pencil,
  Phone,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Unlock,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getSupabaseAccessToken } from '../lib/supabaseSdk';
import { uploadImageToSupabaseStorage } from '../lib/supabaseClient';
import {
  adminApplyFixedFriendLevelToCustomer,
  adminConfirmFriendRequestSent,
  adminConfirmServiceOrderPayment,
  adminCreateExternalOrder,
  adminDeleteOrder,
  adminMarkAllServiceOrdersListed,
  adminUpdateEmptyBarnOrderStage,
  adminUpdateOrder,
  adminUpdateOrderListing,
  fetchAllOrdersForAdmin,
  releaseActiveFarmTagsCsv,
  removeAccount,
  removeServicePackage,
  saveAccount,
  saveServiceMachineLink,
  saveServicePackage,
  saveShopSettings,
  seedCatalogToFirestore,
  subscribeAllChatThreadsForAdmin,
  updateAccountQuickFields,
  updateServiceQuickFields,
} from '../lib/supabaseStore';
import {
  ANNOUNCEMENT_THEMES,
  DEFAULT_ANNOUNCEMENT_TEXT,
  DEFAULT_FARM_INFO,
  DEFAULT_GMAIL_STATUS,
  GMAIL_STATUS_OPTIONS,
  calcExactDiscountPercent,
  extractOrderSchedule,
  formatDateShort,
  formatDiscountPercent,
  formatFarmInfoForEdit,
  formatNumber,
  formatTimestamp,
  formatVND,
  getAccountImage,
  getAccountImages,
  getAccountStatusLabel,
  getDiscountedPrice,
  getEmptyBarnDepositAmount,
  getGmailStatusBadgeClass,
  normalizeBulletText,
  normalizeDiscountPercent,
  normalizeGmailStatus,
  getEmptyBarnStageLabel,
  getFriendRequestStatusText,
  getImageKeyForTier,
  getInclusiveEndDate,
  getOrderStatusLabel,
  getServiceCategoryLabel,
  getServiceImage,
  getServiceListingStatusText,
  getTierLabel,
  getTodayDayMonthVN,
  getVietnamToday,
  handleBulletTextareaEnter,
  isOrderExpiringSoon,
  isToolService,
  isUpgradeOrderPaymentConfirmed,
  normalizeFarmTag,
  resolveAccountWarranty,
  SEASON_THEMES,
} from '../lib/format';
import { compressImageToDataUrl } from '../lib/image';
import type {
  AccountStatus,
  AccountTier,
  AnnouncementColor,
  ChatThread,
  DecorServiceConfig,
  EmptyBarnOrderStage,
  GmailStatus,
  HayDayAccount,
  OrderRecord,
  OrderStatus,
  ProductionMachine,
  SeasonTheme,
  ServiceCategory,
  ServicePackage,
  ShopSettings,
  SiteImageMap,
} from '../types/store';
import {
  DEFAULT_PRODUCTION_MACHINES,
  MACHINE_GROUP_META,
  MACHINE_GROUP_ORDER,
  MIXED_FOOD_MACHINE_ID,
  resolveServiceMachineId,
} from '../data/machines';
import { AdminChatTab } from './AdminChatTab';
import { AdminImagesTab } from './AdminImagesTab';
import { AdminMachinesTab } from './AdminMachinesTab';
import { AdminSupabaseCard } from './AdminSupabaseCard';
import { SafeImage } from './SafeImage';

interface AdminPanelProps {
  open: boolean;
  initialTab?: 'orders' | 'messages' | 'accounts' | 'services' | 'machines' | 'images' | 'settings';
  accounts: HayDayAccount[];
  services: ServicePackage[];
  machines?: ProductionMachine[];
  serviceMachineMap?: Record<string, string>;
  shopSettings: ShopSettings;
  siteImages: SiteImageMap;
  siteAvatarUrl?: string;
  decorConfig?: DecorServiceConfig;
  usingTemplateCatalog: boolean;
  showIllustrationLabel: boolean;
  onToggleIllustrationLabel: () => void;
  onClose: () => void;
  onRefreshCatalog: () => Promise<void>;
  onSettingsUpdated: (next: ShopSettings) => void;
  onSiteImagesChanged: (next: SiteImageMap) => void;
  onSiteAvatarChanged?: (url: string) => void;
  onSaveDecorConfig?: (next: DecorServiceConfig) => Promise<void>;
  onMachinesChanged?: (next: ProductionMachine[]) => void;
  onServiceMachineLinkChanged?: (serviceId: string, machineId: string) => void;
}

const EMPTY_ACC_FORM = {
  code: 'KHO-D11',
  title: '',
  tier: 'kho_co_do' as AccountTier,
  level: 50,
  barn: 3000,
  silo: 1000,
  coins: 1000000,
  diamonds: 100,
  diamondsRandom: false,
  landExpanded: 0,
  landNote: 'Đất chưa mở',
  townLevel: 1,
  machinesUnlocked: 0,
  price: 250000,
  depositAmount: 100000,
  discountPercent: 0,
  stockCount: 1,
  status: 'available' as AccountStatus,
  imageUrl: '',
  imageUrls: [] as string[],
  warehouseContents: 'Full Barn',
  farmInfo: DEFAULT_FARM_INFO,
  hasWarranty: true,
  hasLockWarranty60: true,
  hasLockWarranty58: false,
  highlights: '',
  supercellStatus: 'Trắng thông tin, đổi mail chính chủ',
  gmailStatus: DEFAULT_GMAIL_STATUS as GmailStatus,
};

const EMPTY_SVC_FORM = {
  code: 'FOOD-1K',
  category: 'food' as ServiceCategory,
  title: '',
  description: '',
  unitLabel: '1.000 food / lần',
  price: 17000,
  etaText: 'Giao ngay 1 lần (LV 100+)',
  materialsSummary: 'Yêu cầu LV 100+ · Dọn kho lấy một lần',
  inStock: true,
  discountPercent: 0,
  imageUrl: '',
  machineId: MIXED_FOOD_MACHINE_ID,
  sortOrder: 10,
};

export function AdminPanel({
  open,
  initialTab,
  accounts,
  services,
  machines = DEFAULT_PRODUCTION_MACHINES,
  serviceMachineMap = {},
  shopSettings,
  siteImages,
  siteAvatarUrl,
  decorConfig,
  usingTemplateCatalog,
  showIllustrationLabel,
  onToggleIllustrationLabel,
  onClose,
  onRefreshCatalog,
  onSettingsUpdated,
  onSiteImagesChanged,
  onSiteAvatarChanged,
  onSaveDecorConfig,
  onMachinesChanged,
  onServiceMachineLinkChanged,
}: AdminPanelProps) {
  const { isAdmin } = useAuth();
  const [tab, setTab] = useState<
    'orders' | 'messages' | 'accounts' | 'services' | 'machines' | 'images' | 'settings'
  >(initialTab ?? 'orders');

  useEffect(() => {
    if (open && initialTab) {
      setTab(initialTab);
    }
  }, [open, initialTab]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [chatThreads, setChatThreads] = useState<ChatThread[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [addingQuickFood, setAddingQuickFood] = useState(false);
  const [svcCategoryFilter, setSvcCategoryFilter] = useState<'all' | ServiceCategory | 'tools'>('all');
  const [addingQuickCoin, setAddingQuickCoin] = useState(false);
  const [addingQuickSnacks, setAddingQuickSnacks] = useState(false);
  const [addingQuickTool, setAddingQuickTool] = useState(false);
  const [compressingImg, setCompressingImg] = useState(false);
  const [compressingSvcImg, setCompressingSvcImg] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [levelDrafts, setLevelDrafts] = useState<Record<string, string>>({});
  const [confirmingFriendId, setConfirmingFriendId] = useState<string | null>(null);
  const [listingDrafts, setListingDrafts] = useState<
    Record<string, { photoUrl: string; itemsListed: boolean; dateText: string }>
  >({});
  const [savingListingId, setSavingListingId] = useState<string | null>(null);
  const [bulkListingDate, setBulkListingDate] = useState<string>(() => getTodayDayMonthVN());
  const [bulkMarkingListed, setBulkMarkingListed] = useState(false);
  const [updatingEmptyBarnId, setUpdatingEmptyBarnId] = useState<string | null>(null);
  const [customerLevelDrafts, setCustomerLevelDrafts] = useState<Record<string, string>>({});
  const [savingCustomerLevelUid, setSavingCustomerLevelUid] = useState<string | null>(null);
  const [editingFriendLevelIds, setEditingFriendLevelIds] = useState<Record<string, boolean>>({});
  const [editingCustomerLevelUids, setEditingCustomerLevelUids] = useState<Record<string, boolean>>({});
  const [confirmingPaymentId, setConfirmingPaymentId] = useState<string | null>(null);
  const [confirmDeleteOrderId, setConfirmDeleteOrderId] = useState<string | null>(null);
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null);
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);
  const [orderListFilter, setOrderListFilter] = useState<
    'active' | 'expiring' | 'expired' | 'alerts' | 'listed' | 'all'
  >('active');
  const [releasingTagOrderId, setReleasingTagOrderId] = useState<string | null>(null);
  const [expandedCustomerUid, setExpandedCustomerUid] = useState<string | null>(null);
  const [orderSearchQuery, setOrderSearchQuery] = useState('');
  const [showExternalOrderForm, setShowExternalOrderForm] = useState(false);
  const [creatingExternalOrder, setCreatingExternalOrder] = useState(false);
  const [externalOrderForm, setExternalOrderForm] = useState({
    farmTag: '',
    orderCode: '',
    customerName: '',
    zaloPhone: '',
    orderType: 'service' as 'service' | 'account' | 'mixed',
    itemsSummary: '',
    totalDays: '15',
    totalPrice: '30000',
    status: 'processing' as 'pending' | 'processing' | 'completed',
    paymentConfirmedByAdmin: true,
    adminNote: '',
  });

  // Account add/edit state
  const [accAdminTierTab, setAccAdminTierTab] = useState<'kho_co_do' | 'kho_trong'>('kho_co_do');
  const [showAccForm, setShowAccForm] = useState(false);
  const [editingAccId, setEditingAccId] = useState<string | null>(null);
  const [accForm, setAccForm] = useState(EMPTY_ACC_FORM);
  const [accNumDraft, setAccNumDraft] = useState<Record<string, string>>({
    level: '50',
    barn: '3000',
    silo: '1000',
    price: '250000',
    depositAmount: '100000',
    coins: '1000000',
    diamonds: '100',
    landExpanded: '0',
    townLevel: '1',
    stockCount: '1',
    discountAmount: '',
  });
  const [accImageLinkDraft, setAccImageLinkDraft] = useState('');

  // Service add/edit state
  const [showSvcForm, setShowSvcForm] = useState(false);
  const [editingSvcId, setEditingSvcId] = useState<string | null>(null);
  const [svcForm, setSvcForm] = useState(EMPTY_SVC_FORM);
  const [svcNumDraft, setSvcNumDraft] = useState<Record<string, string>>({
    price: '17000',
    discountAmount: '',
  });

  // Shop settings form
  const [settingsForm, setSettingsForm] = useState<ShopSettings>({
    ...shopSettings,
    walletPaymentEnabled: shopSettings.walletPaymentEnabled !== false,
    minTopupAmount: shopSettings.minTopupAmount ?? 2000,
  });

  useEffect(() => {
    setSettingsForm({
      ...shopSettings,
      walletPaymentEnabled: shopSettings.walletPaymentEnabled !== false,
      minTopupAmount: shopSettings.minTopupAmount ?? 2000,
    });
  }, [shopSettings]);

  const loadOrders = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingOrders(true);
    setError(null);
    try {
      const list = await fetchAllOrdersForAdmin();
      setOrders(list);
      const drafts: Record<string, string> = {};
      const lvDrafts: Record<string, string> = {};
      const custLvDrafts: Record<string, string> = {};
      const lstDrafts: Record<string, { photoUrl: string; itemsListed: boolean; dateText: string }> = {};
      const todayDM = getTodayDayMonthVN();
      for (const o of list) {
        drafts[o.id] = o.adminNote;
        lvDrafts[o.id] = o.friendRequestLevel ?? '';
        const custKey = o.userId || o.customerEmail || 'unknown';
        const isActiveService =
          o.status !== 'cancelled' &&
          o.status !== 'completed' &&
          (o.orderType === 'service' || o.orderType === 'mixed');
        if (isActiveService && !custLvDrafts[custKey] && (o.friendRequestLevel ?? '').trim()) {
          custLvDrafts[custKey] = (o.friendRequestLevel ?? '').trim();
        }
        lstDrafts[o.id] = {
          photoUrl: o.listingPhotoUrl ?? '',
          itemsListed: Boolean(o.itemsListed),
          dateText: o.listingDateText?.trim() || todayDM,
        };
      }
      setNoteDrafts(drafts);
      setLevelDrafts(lvDrafts);
      setCustomerLevelDrafts(custLvDrafts);
      setListingDrafts(lstDrafts);
    } catch {
      setError('Không thể tải danh sách đơn hàng quản trị.');
    } finally {
      setLoadingOrders(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (open && isAdmin) {
      void loadOrders();
    }
  }, [open, isAdmin, loadOrders]);

  useEffect(() => {
    if (!open || !isAdmin) return;
    try {
      return subscribeAllChatThreadsForAdmin(
        (list) => setChatThreads(list),
        () => {
          // Ignore silent error while rules/index warm up
        }
      );
    } catch {
      return undefined;
    }
  }, [open, isAdmin]);

  const orderFilterCounts = useMemo(() => {
    let active = 0;
    let running = 0;
    let expiring = 0;
    let expired = 0;
    let alerts = 0;
    let listed = 0;
    for (const o of orders) {
      const isClosed = o.status === 'completed' || o.status === 'cancelled';
      const hasReport = Boolean(o.friendMissingReported || o.itemMissingReported);
      if (!isClosed) {
        running += 1;
        if (hasReport) alerts += 1;
        const schedule = extractOrderSchedule(o);
        if (schedule) {
          if (schedule.isExpired) expired += 1;
          else if (isOrderExpiringSoon(schedule)) expiring += 1;
        }
      }
      if (o.isEmptyBarnOrder) {
        if (!isClosed) active += 1;
        continue;
      }
      if (o.itemsListed) listed += 1;
      if (!o.itemsListed || hasReport) active += 1;
    }
    return { active, running, expiring, expired, alerts, listed, all: orders.length };
  }, [orders]);

  const handleCopyOrderZaloMessage = async (order: OrderRecord) => {
    const schedule = order.status !== 'cancelled' ? extractOrderSchedule(order) : null;
    const lines: string[] = [
      `${shopSettings.brand || 'Tom Shop'} gửi thông tin đơn hàng:`,
      `• Mã đơn: #${order.orderCode}`,
    ];
    if (order.farmTag) lines.push(`• Tag trang trại: ${order.farmTag}`);
    lines.push(`• Gói: ${order.itemsSummary}`);
    if (schedule) {
      const statusText = schedule.isExpired
        ? `ĐÃ HẾT HẠN ${schedule.daysSinceExpired} ngày`
        : schedule.isLastDay
        ? 'Hết hạn hôm nay'
        : `Còn ${schedule.remainingDays} ngày`;
      lines.push(
        `• Lịch gói: ${formatDateShort(schedule.startDate)} → ${formatDateShort(schedule.endDate)} (${statusText})`
      );
    }
    if (order.friendRequestSent) {
      const lv = (order.friendRequestLevel ?? '').trim();
      lines.push(`• Acc gửi kết bạn: ${lv ? `Level ${lv}` : 'Đã gửi kết bạn'}`);
    }
    if (order.itemsListed) {
      lines.push(
        `• Trạng thái treo đồ: Đã treo đồ${order.listingDateText ? ` ngày ${order.listingDateText}` : ''}`
      );
    }
    if (order.adminNote?.trim()) {
      lines.push(`• Ghi chú shop: ${order.adminNote.trim()}`);
    }
    lines.push(`• Lưu ý: Mua 7:00–22:00, làm mới sau 23:00 (mua 9 trước, 80 sau).`);
    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedOrderId(order.id);
      flashNotice(`Đã copy tin nhắn Zalo/FB cho đơn #${order.orderCode}!`);
      window.setTimeout(() => {
        setCopiedOrderId((prev) => (prev === order.id ? null : prev));
      }, 2000);
    } catch {
      setError('Trình duyệt không cho phép copy tự động. Vui lòng thử lại.');
    }
  };

  const pendingActionOrderCount = useMemo(
    () =>
      orders.filter((o) => {
        if (o.status === 'cancelled' || o.status === 'completed') return false;
        if (o.isEmptyBarnOrder) return true;
        const hasReport = Boolean(o.friendMissingReported || o.itemMissingReported);
        const isSvc = o.orderType === 'service' || o.orderType === 'mixed';
        const unconfirmedUpgrade = isSvc && !isUpgradeOrderPaymentConfirmed(o);
        return o.status === 'pending' || hasReport || unconfirmedUpgrade;
      }).length,
    [orders]
  );

  const groupedCustomerOrders = useMemo(() => {
    const q = orderSearchQuery.trim().toLowerCase();
    const map = new Map<
      string,
      {
        uid: string;
        name: string;
        email: string;
        orders: OrderRecord[];
        allCustomerOrders: OrderRecord[];
        alertCount: number;
      }
    >();
    for (const o of orders) {
      const hasReport = Boolean(o.friendMissingReported || o.itemMissingReported);
      const isClosed = o.status === 'completed' || o.status === 'cancelled';
      const schedule = !isClosed ? extractOrderSchedule(o) : null;
      const passesFilter =
        orderListFilter === 'all'
          ? true
          : orderListFilter === 'listed'
          ? !o.isEmptyBarnOrder && Boolean(o.itemsListed)
          : orderListFilter === 'expiring'
          ? Boolean(schedule && !schedule.isExpired && isOrderExpiringSoon(schedule))
          : orderListFilter === 'expired'
          ? Boolean(schedule && schedule.isExpired)
          : orderListFilter === 'alerts'
          ? !isClosed && hasReport
          : o.isEmptyBarnOrder
          ? !isClosed
          : !o.itemsListed || hasReport;
      if (!passesFilter) continue;
      if (q) {
        const hay = `${o.customerName} ${o.customerEmail} ${o.orderCode} ${o.farmTag} ${o.zaloPhone ?? ''} ${o.itemsSummary}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      const key = o.userId || o.customerEmail || 'unknown';
      const existing = map.get(key);
      const hasAlert = !isClosed && hasReport;
      if (existing) {
        existing.orders.push(o);
        if (hasAlert) existing.alertCount += 1;
      } else {
        map.set(key, {
          uid: key,
          name: o.customerName || 'Khách hàng',
          email: o.customerEmail || '',
          orders: [o],
          allCustomerOrders: orders.filter((x) => (x.userId || x.customerEmail || 'unknown') === key),
          alertCount: hasAlert ? 1 : 0,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.alertCount - a.alertCount || b.orders.length - a.orders.length);
  }, [orders, orderSearchQuery, orderListFilter]);

  if (!open || !isAdmin) return null;

  const unreadChatCount = chatThreads.reduce((sum, t) => sum + (t.unreadForAdmin || 0), 0);
  const hasFoodInFirestore = services.some((s) => s.source === 'firestore' && s.code === 'FOOD-1K');
  const hasSnacksInFirestore =
    services.some((s) => s.source === 'firestore' && s.code === 'FOOD-ICE-100') &&
    services.some((s) => s.source === 'firestore' && s.code === 'FOOD-RING-100');
  const hasSawToolInFirestore = services.some(
    (s) => s.source === 'firestore' && s.code.toUpperCase() === 'TOOL-SAW-100'
  );
  const hasCoinInFirestore = services.some((s) => s.source === 'firestore' && s.category === 'coin');
  const duplicateCoinDocs = (() => {
    const seen = new Set<string>();
    const dupes: ServicePackage[] = [];
    const sorted = [...services]
      .filter((s) => s.source === 'firestore' && s.category === 'coin')
      .sort((a, b) => a.sortOrder - b.sortOrder);
    for (const s of sorted) {
      const key = (s.code || s.title).trim().toUpperCase();
      if (seen.has(key)) {
        dupes.push(s);
      } else {
        seen.add(key);
      }
    }
    return dupes;
  })();

  const flashNotice = (msg: string) => {
    setNotice(msg);
    setError(null);
    window.setTimeout(() => setNotice(null), 3200);
  };

  const handleSeed = async () => {
    setSeeding(true);
    setError(null);
    try {
      const res = await seedCatalogToFirestore();
      await onRefreshCatalog();
      if (res.accounts === 0 && res.services === 0) {
        flashNotice('Tất cả acc và gói mẫu đã tồn tại trên Supabase (không ghi đè dữ liệu thật).');
      } else {
        flashNotice(`Đã đồng bộ thêm ${res.accounts} acc và ${res.services} gói dịch vụ lên Supabase.`);
      }
    } catch (err) {
      let rawMsg = '';
      if (err instanceof Error && err.message) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          rawMsg = parsed.error ?? err.message;
        } catch {
          rawMsg = err.message;
        }
      }
      const detail = rawMsg ? ` (${rawMsg.slice(0, 140)})` : '';
      const isConstraint = /duplicate key|unique constraint/i.test(rawMsg);
      setError(
        isConstraint
          ? `Đồng bộ dữ liệu mẫu bị trùng mã đã có sẵn trên Supabase${detail}.`
          : `Đồng bộ dữ liệu mẫu thất bại${detail}. Hãy thử đăng nhập lại bằng email quản trị.`
      );
    } finally {
      setSeeding(false);
    }
  };

  const handleQuickAddFood = async () => {
    setAddingQuickFood(true);
    setError(null);
    try {
      await saveServicePackage({
        code: 'FOOD-1K',
        category: 'food',
        title: 'Food Lộn Xộn (1.000 Món)',
        description: 'Yêu cầu farm LV 100+ và dọn kho lấy một lần. Đủ loại bánh, sữa, đường, món ăn chế biến sẵn.',
        unitLabel: '1.000 food / lần',
        price: 17000,
        etaText: 'Giao ngay 1 lần (LV 100+)',
        materialsSummary: 'Yêu cầu LV 100+ · Dọn kho lấy một lần',
        active: true,
        sortOrder: 7,
      });
      await saveServicePackage({
        code: 'FOOD-10K',
        category: 'food',
        title: 'Food Lộn Xộn (10.000 Món)',
        description: 'Yêu cầu farm LV 100+ và dọn kho lấy một lần. Gói số lượng lớn tiết kiệm cho farm cày sự kiện/tàu xe.',
        unitLabel: '10.000 food / lần',
        price: 160000,
        etaText: 'Giao 1 lần theo hẹn (LV 100+)',
        materialsSummary: 'Yêu cầu LV 100+ · Dọn kho lấy một lần',
        active: true,
        sortOrder: 8,
      });
      await onRefreshCatalog();
      flashNotice('Đã thêm 2 gói Food lộn xộn (1.000 / 10.000 food).');
    } catch {
      setError('Không thể thêm nhanh gói Food lộn xộn.');
    } finally {
      setAddingQuickFood(false);
    }
  };

  const handleQuickAddCoin = async () => {
    setAddingQuickCoin(true);
    setError(null);
    try {
      const coinItems = [
        {
          id: 'svc-coin-40-1m',
          code: 'COIN-40-1M',
          title: 'Coin (Xu) LV 40 - 58 · 1.000.000 xu',
          unitLabel: '1.000.000 xu (LV 40-58)',
          price: 10000,
          etaText: 'LV 40 - 58 · Barn trống 500+',
          sortOrder: 11,
        },
        {
          id: 'svc-coin-40-10m',
          code: 'COIN-40-10M',
          title: 'Coin (Xu) LV 40 - 58 · 10.000.000 xu',
          unitLabel: '10.000.000 xu (LV 40-58)',
          price: 90000,
          etaText: 'LV 40 - 58 · Barn trống 500+',
          sortOrder: 12,
        },
        {
          id: 'svc-coin-59-1m',
          code: 'COIN-59-1M',
          title: 'Coin (Xu) LV 59+ · 1.000.000 xu',
          unitLabel: '1.000.000 xu (LV 59+)',
          price: 9000,
          etaText: 'LV 59 trở lên · Barn trống 500+',
          sortOrder: 13,
        },
        {
          id: 'svc-coin-59-10m',
          code: 'COIN-59-10M',
          title: 'Coin (Xu) LV 59+ · 10.000.000 xu',
          unitLabel: '10.000.000 xu (LV 59+)',
          price: 75000,
          etaText: 'LV 59 trở lên · Barn trống 500+',
          sortOrder: 14,
        },
      ];
      for (const item of coinItems) {
        await saveServicePackage({
          ...item,
          category: 'coin',
          description:
            'Bán đồ giá 10 xu, bạn mua lại bán max lặp lại đến khi đủ. Tuyệt đối không đăng báo, không nghỉ giữa chừng.',
          materialsSummary: 'Barn trống 500+ · Không đăng báo · Không nghỉ giữa chừng',
          active: true,
        });
      }
      await onRefreshCatalog();
      flashNotice('Đã đồng bộ 4 gói Coin (Xu) vào Supabase.');
    } catch {
      setError('Không thể thêm nhanh gói Coin (Xu).');
    } finally {
      setAddingQuickCoin(false);
    }
  };

  const handleCleanupDuplicateCoins = async () => {
    if (duplicateCoinDocs.length === 0) return;
    setAddingQuickCoin(true);
    setError(null);
    try {
      for (const dup of duplicateCoinDocs) {
        await removeServicePackage(dup.id);
      }
      await onRefreshCatalog();
      flashNotice(`Đã dọn sạch ${duplicateCoinDocs.length} gói Coin bị trùng lặp.`);
    } catch {
      setError('Không thể dọn gói Coin trùng lặp lúc này.');
    } finally {
      setAddingQuickCoin(false);
    }
  };

  const handleQuickAddSnacks = async () => {
    setAddingQuickSnacks(true);
    setError(null);
    try {
      await saveServicePackage({
        code: 'FOOD-ICE-100',
        category: 'food',
        title: 'Chén kem (100 cái)',
        description:
          'Chén kem Hay Day giao theo combo 100 cái. Liên hệ Zalo / Facebook để shop kiểm tra kho và giao nhanh.',
        unitLabel: '100 cái',
        price: 2000,
        etaText: 'Liên hệ Zalo / Facebook',
        materialsSummary: 'Số lượng: 100 cái',
        active: true,
        inStock: true,
        discountPercent: 0,
        sortOrder: 15,
      });
      await saveServicePackage({
        code: 'FOOD-RING-100',
        category: 'food',
        title: 'Nhẫn kim cương (100 cái)',
        description:
          'Nhẫn kim cương Hay Day giao theo combo 100 cái. Liên hệ Zalo / Facebook để shop kiểm tra kho và giao nhanh.',
        unitLabel: '100 cái',
        price: 5000,
        etaText: 'Liên hệ Zalo / Facebook',
        materialsSummary: 'Số lượng: 100 cái',
        active: true,
        inStock: true,
        discountPercent: 0,
        sortOrder: 16,
      });
      await onRefreshCatalog();
      flashNotice('Đã thêm Chén kem & Nhẫn kim cương vào Supabase.');
    } catch {
      setError('Không thể thêm nhanh Chén kem & Nhẫn kim cương.');
    } finally {
      setAddingQuickSnacks(false);
    }
  };

  const handleQuickAddSawTool = async () => {
    setAddingQuickTool(true);
    setError(null);
    try {
      await saveServicePackage({
        code: 'TOOL-SAW-100',
        category: 'food',
        title: 'Cưa (100 cái)',
        description: 'Cưa Hay Day dùng để chặt cây khô trên nông trại, giao theo combo 100 cái.',
        unitLabel: '100 cái',
        price: 1000,
        etaText: 'Liên hệ Zalo / Facebook',
        materialsSummary: 'Số lượng: 100 cái',
        active: true,
        inStock: true,
        discountPercent: 0,
        sortOrder: 17,
      });
      await onRefreshCatalog();
      flashNotice('Đã thêm gói Cưa (100 cái) vào mục Dụng cụ trên Supabase.');
    } catch {
      setError('Không thể thêm nhanh gói Cưa (100 cái).');
    } finally {
      setAddingQuickTool(false);
    }
  };

  const handleUpdateOrder = async (order: OrderRecord, nextStatus: OrderStatus) => {
    try {
      if (order.isEmptyBarnOrder && nextStatus === 'completed') {
        await handleUpdateEmptyBarnStage(order, 'delivered');
        return;
      }
      await adminUpdateOrder(
        order.id,
        nextStatus,
        noteDrafts[order.id] ?? '',
        order.orderCode,
        order.farmTag
      );
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id ? { ...o, status: nextStatus, adminNote: noteDrafts[order.id] ?? '' } : o
        )
      );
      flashNotice(
        `Đã cập nhật đơn #${order.orderCode} sang "${
          order.isEmptyBarnOrder
            ? getEmptyBarnStageLabel(order.emptyBarnStage, nextStatus)
            : getOrderStatusLabel(nextStatus)
        }".`
      );
    } catch {
      setError('Không thể cập nhật trạng thái đơn.');
    }
  };

  const handleConfirmFriendSent = async (order: OrderRecord) => {
    const levelText = (levelDrafts[order.id] ?? '').trim();
    if (!levelText) {
      setError('Vui lòng nhập level acc đã gửi kết bạn (ví dụ: 8 hoặc 25).');
      return;
    }
    const prevLevel = (order.friendRequestLevel ?? '').trim();
    const alreadyFixed = Boolean(order.friendRequestSent && prevLevel);
    if (alreadyFixed && prevLevel === levelText) {
      setEditingFriendLevelIds((prev) => ({ ...prev, [order.id]: false }));
      flashNotice(`Level cố định giữ nguyên LV ${prevLevel} cho đơn #${order.orderCode}.`);
      return;
    }
    const isEdit = alreadyFixed && prevLevel !== levelText;
    setConfirmingFriendId(order.id);
    setError(null);
    try {
      await adminConfirmFriendRequestSent(order, levelText, isEdit);
      const nextStatus: OrderStatus = order.status === 'pending' ? 'processing' : order.status;
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                status: nextStatus,
                friendRequestSent: true,
                friendRequestLevel: levelText,
                friendRequestUpdated: isEdit,
                friendMissingReported: false,
                friendMissingNote: '',
              }
            : o
        )
      );
      setEditingFriendLevelIds((prev) => ({ ...prev, [order.id]: false }));
      flashNotice(
        isEdit
          ? `Đã sửa level cố định sang LV ${levelText} cho đơn #${order.orderCode} — khách sẽ thấy thông báo "Shop gửi kết bạn mới".`
          : `Đã lưu level cố định LV ${levelText} cho đơn #${order.orderCode} (giữ nguyên đến khi hết gói).`
      );
    } catch {
      setError('Không thể cập nhật trạng thái gửi kết bạn.');
    } finally {
      setConfirmingFriendId(null);
    }
  };

  const handleSaveCustomerFixedLevel = async (
    customerUid: string,
    customerOrders: OrderRecord[],
    existingLevel: string,
    mode: 'fill_unset' | 'edit_all'
  ) => {
    const levelText = (customerLevelDrafts[customerUid] ?? '').trim();
    if (!levelText) {
      setError('Vui lòng nhập level acc treo đồ / gửi kết bạn cố định.');
      return;
    }
    const activeTargets = customerOrders.filter(
      (o) =>
        o.status !== 'cancelled' &&
        o.status !== 'completed' &&
        (o.orderType === 'service' || o.orderType === 'mixed')
    );
    if (activeTargets.length === 0) {
      flashNotice('Khách chưa có đơn Nâng kho - Mở đất đang hoạt động nào.');
      return;
    }
    const targetOrders =
      mode === 'fill_unset'
        ? activeTargets.filter((o) => !o.friendRequestSent || !(o.friendRequestLevel ?? '').trim())
        : activeTargets.filter((o) => (o.friendRequestLevel ?? '').trim() !== levelText || !o.friendRequestSent);

    if (targetOrders.length === 0) {
      setEditingCustomerLevelUids((prev) => ({ ...prev, [customerUid]: false }));
      flashNotice(
        mode === 'fill_unset'
          ? 'Tất cả gói đang hoạt động đã có level cố định riêng.'
          : `Level cố định giữ nguyên LV ${existingLevel || levelText}.`
      );
      return;
    }

    const isEdit = mode === 'edit_all';
    setSavingCustomerLevelUid(customerUid);
    setError(null);
    try {
      const count = await adminApplyFixedFriendLevelToCustomer(
        activeTargets,
        levelText,
        isEdit,
        mode === 'fill_unset'
      );
      if (count === 0) {
        setEditingCustomerLevelUids((prev) => ({ ...prev, [customerUid]: false }));
        flashNotice('Không có gói nào cần cập nhật level.');
        return;
      }
      const targetIds = new Set(targetOrders.map((o) => o.id));
      let editedCount = 0;
      setOrders((prev) =>
        prev.map((o) => {
          if (!targetIds.has(o.id)) return o;
          const prevLv = (o.friendRequestLevel ?? '').trim();
          const hadFixed = Boolean(o.friendRequestSent && prevLv);
          const flaggedNew = Boolean(isEdit && hadFixed && prevLv !== levelText);
          if (flaggedNew) editedCount += 1;
          return {
            ...o,
            status: o.status === 'pending' ? 'processing' : o.status,
            friendRequestSent: true,
            friendRequestLevel: levelText,
            friendRequestUpdated: flaggedNew,
            friendMissingReported: false,
            friendMissingNote: '',
          };
        })
      );
      setLevelDrafts((prev) => {
        const next = { ...prev };
        for (const id of targetIds) next[id] = levelText;
        return next;
      });
      setEditingCustomerLevelUids((prev) => ({ ...prev, [customerUid]: false }));
      flashNotice(
        editedCount > 0
          ? `Đã sửa level cố định sang LV ${levelText} cho ${editedCount} gói — khách sẽ nhận thông báo "Shop gửi kết bạn mới"!`
          : `Đã lưu level cố định LV ${levelText} cho ${count} gói chưa có level.`
      );
    } catch {
      setError('Không thể lưu level acc treo đồ cố định.');
    } finally {
      setSavingCustomerLevelUid(null);
    }
  };

  const handleConfirmServicePayment = async (order: OrderRecord) => {
    setConfirmingPaymentId(order.id);
    setError(null);
    try {
      await adminConfirmServiceOrderPayment(order);
      const nextStatus: OrderStatus = order.status === 'pending' ? 'processing' : order.status;
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? { ...o, status: nextStatus, paymentConfirmedByAdmin: true }
            : o
        )
      );
      flashNotice(`Đã xác nhận thanh toán cho đơn #${order.orderCode} — đơn đã được kích hoạt cho khách.`);
    } catch {
      setError('Không thể xác nhận thanh toán đơn hàng.');
    } finally {
      setConfirmingPaymentId(null);
    }
  };

  const handleDeleteOrder = async (order: OrderRecord) => {
    setDeletingOrderId(order.id);
    setError(null);
    try {
      await adminDeleteOrder(order.id, order.orderCode, order.farmTag);
      setOrders((prev) => prev.filter((o) => o.id !== order.id));
      setConfirmDeleteOrderId(null);
      flashNotice(`Đã xoá đơn #${order.orderCode}.`);
    } catch {
      setError('Không thể xoá đơn hàng lúc này.');
    } finally {
      setDeletingOrderId(null);
    }
  };

  const handleSaveListing = async (order: OrderRecord) => {
    const draft = listingDrafts[order.id] ?? {
      photoUrl: order.listingPhotoUrl ?? '',
      itemsListed: Boolean(order.itemsListed),
      dateText: order.listingDateText?.trim() || getTodayDayMonthVN(),
    };
    setSavingListingId(order.id);
    setError(null);
    try {
      await adminUpdateOrderListing({
        order,
        listingPhotoUrl: '',
        itemsListed: draft.itemsListed,
        listingDateText: draft.dateText,
      });
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                listingPhotoUrl: '',
                itemsListed: draft.itemsListed,
                listingDateText: draft.dateText,
                ...(draft.itemsListed ? { itemMissingReported: false, itemMissingNote: '' } : {}),
              }
            : o
        )
      );
      flashNotice(`Đã lưu trạng thái treo đồ cho đơn #${order.orderCode}.`);
    } catch {
      setError('Không thể lưu trạng thái treo đồ.');
    } finally {
      setSavingListingId(null);
    }
  };

  const handleCreateExternalOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanTag = normalizeFarmTag(externalOrderForm.farmTag);
    const cleanCode = (externalOrderForm.orderCode.trim() || cleanTag)
      .toUpperCase()
      .replace(/^#+/, '')
      .replace(/[^A-Z0-9-]/g, '');
    if (cleanCode.length < 4) {
      setError('Vui lòng nhập mã #tag trang trại hoặc mã đơn (tối thiểu 4 ký tự).');
      return;
    }
    if (externalOrderForm.itemsSummary.trim().length < 2) {
      setError('Vui lòng nhập nội dung gói / sản phẩm.');
      return;
    }
    const price = Math.max(1000, Math.round(Number(externalOrderForm.totalPrice) || 0));
    const days = Math.max(0, Math.min(365, Math.round(Number(externalOrderForm.totalDays) || 0)));
    const start = getVietnamToday();
    const startDateText = days > 0 ? formatDateShort(start) : '';
    const endDateText = days > 0 ? formatDateShort(getInclusiveEndDate(start, days)) : '';

    setCreatingExternalOrder(true);
    try {
      const res = await adminCreateExternalOrder({
        orderCode: cleanCode,
        customerName: externalOrderForm.customerName.trim() || 'Khách mua ngoài',
        zaloPhone: externalOrderForm.zaloPhone.trim(),
        orderType: externalOrderForm.orderType,
        farmTag: cleanTag,
        itemsSummary: externalOrderForm.itemsSummary.trim(),
        totalPrice: price,
        startDateText,
        endDateText,
        totalDays: days,
        adminNote: externalOrderForm.adminNote.trim(),
        status: externalOrderForm.status,
        paymentConfirmedByAdmin: externalOrderForm.paymentConfirmedByAdmin,
      });
      await loadOrders();
      setExternalOrderForm({
        farmTag: '',
        orderCode: '',
        customerName: '',
        zaloPhone: '',
        orderType: 'service',
        itemsSummary: '',
        totalDays: '15',
        totalPrice: '30000',
        status: 'processing',
        paymentConfirmedByAdmin: true,
        adminNote: '',
      });
      setShowExternalOrderForm(false);
      flashNotice(`Đã tạo đơn khách ngoài #${res.orderCode} — khách có thể tra cứu ngay trên web!`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể tạo đơn khách ngoài lúc này.'
      );
    } finally {
      setCreatingExternalOrder(false);
    }
  };

  const handleBulkMarkAllListed = async () => {
    const cleanDate = bulkListingDate.trim() || getTodayDayMonthVN();
    setBulkMarkingListed(true);
    setError(null);
    try {
      const count = await adminMarkAllServiceOrdersListed(orders, cleanDate);
      if (count === 0) {
        flashNotice('Không có đơn Nâng kho - Mở đất đang hoạt động nào để đánh dấu.');
        return;
      }
      setOrders((prev) =>
        prev.map((o) => {
          const isTarget =
            o.status !== 'cancelled' &&
            o.status !== 'completed' &&
            (o.orderType === 'service' || o.orderType === 'mixed');
          return isTarget
            ? {
                ...o,
                itemsListed: true,
                listingDateText: cleanDate,
                itemMissingReported: false,
                itemMissingNote: '',
              }
            : o;
        })
      );
      setListingDrafts((prev) => {
        const next = { ...prev };
        for (const o of orders) {
          if (
            o.status !== 'cancelled' &&
            o.status !== 'completed' &&
            (o.orderType === 'service' || o.orderType === 'mixed')
          ) {
            next[o.id] = {
              photoUrl: next[o.id]?.photoUrl ?? o.listingPhotoUrl ?? '',
              itemsListed: true,
              dateText: cleanDate,
            };
          }
        }
        return next;
      });
      flashNotice(`Đã đánh dấu "Đã treo đồ (${cleanDate})" cho tất cả ${count} đơn Nâng kho - Mở đất!`);
    } catch {
      setError('Không thể cập nhật hàng loạt trạng thái treo đồ.');
    } finally {
      setBulkMarkingListed(false);
    }
  };

  const handleUpdateEmptyBarnStage = async (order: OrderRecord, stage: EmptyBarnOrderStage) => {
    setUpdatingEmptyBarnId(order.id);
    setError(null);
    const note = noteDrafts[order.id] ?? order.adminNote ?? '';
    const nextStatus: OrderStatus =
      stage === 'delivered' ? 'completed' : stage === 'account_ready' ? 'processing' : 'processing';
    try {
      await adminUpdateEmptyBarnOrderStage(order, stage, note);
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? { ...o, emptyBarnStage: stage, status: nextStatus, adminNote: note }
            : o
        )
      );
      flashNotice(
        stage === 'account_ready'
          ? `Đã báo "Đã có acc" cho đơn #${order.orderCode} — khách sẽ thấy nhắc liên hệ Zalo / Facebook & chuẩn bị Gmail.`
          : stage === 'delivered'
          ? `Đã chuyển đơn #${order.orderCode} sang "Đã giao acc".`
          : `Đã chuyển đơn #${order.orderCode} về "Chờ có acc (2–3 ngày)".`
      );
    } catch {
      setError('Không thể cập nhật tiến độ đơn acc kho trống.');
    } finally {
      setUpdatingEmptyBarnId(null);
    }
  };

  const handleReleaseOrderTag = async (order: OrderRecord) => {
    if (!order.farmTag) return;
    setReleasingTagOrderId(order.id);
    setError(null);
    try {
      await releaseActiveFarmTagsCsv(order.farmTag);
      flashNotice(`Đã gỡ khóa mã ${order.farmTag} — khách có thể đặt gói mới.`);
    } catch {
      setError('Không thể gỡ khóa mã #tag lúc này.');
    } finally {
      setReleasingTagOrderId(null);
    }
  };

  const parseDraftNum = (raw?: string): number => {
    const digits = (raw ?? '').replace(/\D/g, '');
    return digits ? Number(digits) : 0;
  };

  const calcDiscountPctFromAmount = (price: number, amount: number): number => {
    return calcExactDiscountPercent(price, amount);
  };

  const openNewAccountForm = () => {
    const prefix = accAdminTierTab === 'kho_trong' ? 'KHO-T' : 'KHO-D';
    const autoCode = `${prefix}-${Date.now().toString(36).toUpperCase().slice(-5)}`;
    setEditingAccId(null);
    setAccForm({
      ...EMPTY_ACC_FORM,
      code: autoCode,
      tier: accAdminTierTab,
      hasLockWarranty60: accAdminTierTab !== 'kho_trong',
      hasLockWarranty58: accAdminTierTab === 'kho_trong',
    });
    setAccNumDraft({
      level: '',
      barn: '',
      silo: '',
      price: '',
      depositAmount: accAdminTierTab === 'kho_trong' ? '100000' : '',
      coins: '',
      diamonds: '',
      landExpanded: '',
      townLevel: '1',
      stockCount: '1',
      discountAmount: '',
    });
    setAccImageLinkDraft('');
    setShowAccForm(true);
  };

  const openEditAccountForm = (acc: HayDayAccount) => {
    const existingUrls: string[] = [];
    if (Array.isArray(acc.imageUrls)) {
      for (const u of acc.imageUrls) {
        const trimmed = (u ?? '').trim();
        if (trimmed && !existingUrls.includes(trimmed) && existingUrls.length < 3) {
          existingUrls.push(trimmed);
        }
      }
    }
    if (existingUrls.length === 0 && acc.imageUrl?.trim()) {
      existingUrls.push(acc.imageUrl.trim());
    }
    const existingPct = normalizeDiscountPercent(acc.discountPercent);
    const existingDiscAmt =
      acc.discountAmount && acc.discountAmount > 0
        ? Math.round(acc.discountAmount)
        : existingPct > 0
        ? Math.max(0, Math.round((acc.price * existingPct) / 100))
        : 0;
    setEditingAccId(acc.id);
    setAccForm({
      code: acc.code,
      title: acc.title,
      tier: acc.tier === 'kho_trong' ? 'kho_trong' : 'kho_co_do',
      level: acc.level,
      barn: acc.barn,
      silo: acc.silo,
      coins: acc.coins,
      diamonds: acc.diamonds,
      diamondsRandom: Boolean(acc.diamondsRandom),
      landExpanded: acc.landExpanded,
      landNote: acc.landNote ?? (acc.landExpanded >= 100 ? 'Đất cũ mở Full' : 'Đất chưa mở'),
      townLevel: acc.townLevel || 1,
      machinesUnlocked: acc.machinesUnlocked,
      price: acc.price,
      depositAmount: acc.depositAmount ?? 100000,
      discountPercent: existingPct,
      stockCount: acc.stockCount ?? 1,
      status: acc.status,
      imageUrl: existingUrls[0] ?? '',
      imageUrls: existingUrls,
      warehouseContents: acc.warehouseContents ?? '',
      farmInfo: formatFarmInfoForEdit(acc.farmInfo),
      hasWarranty: acc.hasWarranty !== false,
      hasLockWarranty60:
        acc.hasWarranty !== false &&
        (typeof acc.hasLockWarranty60 === 'boolean'
          ? acc.hasLockWarranty60
          : acc.tier !== 'kho_trong'),
      hasLockWarranty58:
        acc.hasWarranty !== false &&
        (typeof acc.hasLockWarranty58 === 'boolean'
          ? acc.hasLockWarranty58
          : acc.tier === 'kho_trong'),
      highlights: normalizeBulletText(acc.highlights),
      supercellStatus: acc.supercellStatus,
      gmailStatus: normalizeGmailStatus(acc.gmailStatus),
    });
    setAccNumDraft({
      level: acc.level ? String(acc.level) : '',
      barn: acc.barn ? String(acc.barn) : '',
      silo: acc.silo ? String(acc.silo) : '',
      price: acc.price ? String(acc.price) : '',
      depositAmount: acc.depositAmount ? String(acc.depositAmount) : '',
      coins: acc.coins ? String(acc.coins) : '',
      diamonds: acc.diamonds ? String(acc.diamonds) : '',
      landExpanded: acc.landExpanded ? String(acc.landExpanded) : '',
      townLevel: acc.townLevel ? String(acc.townLevel) : '1',
      stockCount: acc.stockCount !== undefined ? String(acc.stockCount) : '1',
      discountAmount: existingDiscAmt > 0 ? String(existingDiscAmt) : '',
    });
    setAccImageLinkDraft('');
    setShowAccForm(true);
  };

  const handleUploadAccountImages = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    const remainingSlots = Math.max(0, 3 - accForm.imageUrls.length);
    if (remainingSlots === 0) {
      setError('Mỗi acc chỉ tải tối đa 3 ảnh. Hãy xoá bớt 1 ảnh để thay ảnh mới.');
      e.target.value = '';
      return;
    }
    const picked = files.slice(0, remainingSlots);
    setCompressingImg(true);
    setError(null);
    try {
      const idToken = await getSupabaseAccessToken();
      let usedAnyStorage = false;
      let lastStorageError: string | undefined;
      const uploaded: string[] = [];
      for (const file of picked) {
        const dataUrl = await compressImageToDataUrl(file, {
          maxWidth: 1280,
          maxBytes: 450_000,
          preferWebP: true,
        });
        const { url: finalUrl, usedStorage, storageError } = await uploadImageToSupabaseStorage({
          firebaseIdToken: idToken,
          dataUrl,
          folder: 'accounts',
          fileNamePrefix: accForm.code || 'acc',
        });
        if (usedStorage) usedAnyStorage = true;
        else if (storageError) lastStorageError = storageError;
        uploaded.push(finalUrl);
      }
      setAccForm((prev) => {
        const merged = [...prev.imageUrls, ...uploaded].slice(0, 3);
        return {
          ...prev,
          imageUrls: merged,
          imageUrl: merged[0] ?? '',
        };
      });
      const extraWarning =
        files.length > remainingSlots
          ? ` (chỉ lấy ${remainingSlots} ảnh đầu vì tối đa 3 ảnh/acc)`
          : '';
      if (usedAnyStorage) {
        flashNotice(`Đã tải ${uploaded.length} ảnh lên kho ảnh Supabase (siêu nhẹ)${extraWarning}.`);
      } else {
        flashNotice(
          `Đã lưu tạm ${uploaded.length} ảnh dạng nén nội tuyến (chưa lên được Supabase Storage${lastStorageError ? `: ${lastStorageError.slice(0, 80)}` : ''})${extraWarning}.`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xử lý ảnh này.');
    } finally {
      setCompressingImg(false);
      e.target.value = '';
    }
  };

  const handleAddAccountImageLink = () => {
    const raw = accImageLinkDraft.trim();
    if (!raw) return;
    if (!raw.startsWith('https://') && !raw.startsWith('http://')) {
      setError('Link ảnh phải bắt đầu bằng https:// hoặc http://');
      return;
    }
    if (accForm.imageUrls.length >= 3) {
      setError('Mỗi acc chỉ thêm tối đa 3 ảnh.');
      return;
    }
    if (accForm.imageUrls.includes(raw)) {
      setError('Ảnh này đã có trong danh sách.');
      return;
    }
    setAccForm((prev) => {
      const merged = [...prev.imageUrls, raw].slice(0, 3);
      return {
        ...prev,
        imageUrls: merged,
        imageUrl: merged[0] ?? '',
      };
    });
    setAccImageLinkDraft('');
    flashNotice('Đã thêm link ảnh cho tài khoản.');
  };

  const handleRemoveAccountImage = (idx: number) => {
    setAccForm((prev) => {
      const next = prev.imageUrls.filter((_, i) => i !== idx);
      return {
        ...prev,
        imageUrls: next,
        imageUrl: next[0] ?? '',
      };
    });
  };

  const handlePromoteAccountImage = (idx: number) => {
    if (idx === 0) return;
    setAccForm((prev) => {
      const target = prev.imageUrls[idx];
      if (!target) return prev;
      const next = [target, ...prev.imageUrls.filter((_, i) => i !== idx)];
      return {
        ...prev,
        imageUrls: next,
        imageUrl: next[0] ?? '',
      };
    });
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const priceVal = parseDraftNum(accNumDraft.price);
      const discAmtVal = parseDraftNum(accNumDraft.discountAmount);
      const discountPercent = calcDiscountPctFromAmount(priceVal, discAmtVal);
      const finalCode =
        editingAccId && accForm.code?.trim()
          ? accForm.code.trim()
          : `${accForm.tier === 'kho_trong' ? 'KHO-T' : 'KHO-D'}-${Date.now().toString(36).toUpperCase().slice(-5)}`;
      const finalUrls = accForm.imageUrls.slice(0, 3);
      await saveAccount({
        ...accForm,
        code: finalCode,
        level: parseDraftNum(accNumDraft.level),
        barn: parseDraftNum(accNumDraft.barn),
        silo: parseDraftNum(accNumDraft.silo),
        coins: parseDraftNum(accNumDraft.coins),
        diamonds: parseDraftNum(accNumDraft.diamonds),
        landExpanded: Math.min(100, parseDraftNum(accNumDraft.landExpanded)),
        townLevel: Math.max(1, parseDraftNum(accNumDraft.townLevel) || 1),
        price: priceVal,
        discountPercent,
        discountAmount: discAmtVal,
        stockCount: Math.max(0, Math.min(999, parseDraftNum(accNumDraft.stockCount))),
        depositAmount:
          accForm.tier === 'kho_trong' ? Math.max(0, parseDraftNum(accNumDraft.depositAmount)) : 0,
        id: editingAccId ?? undefined,
        imageKey: getImageKeyForTier(accForm.tier),
        imageUrl: finalUrls[0] ?? '',
        imageUrls: finalUrls,
        farmInfo: normalizeBulletText(accForm.farmInfo),
        highlights: normalizeBulletText(accForm.highlights),
        gmailStatus: normalizeGmailStatus(accForm.gmailStatus),
      });
      await onRefreshCatalog();
      setShowAccForm(false);
      setEditingAccId(null);
      setAccForm(EMPTY_ACC_FORM);
      setAccImageLinkDraft('');
      flashNotice(editingAccId ? 'Đã cập nhật thông tin tài khoản.' : 'Đã đăng tài khoản mới lên cửa hàng.');
    } catch {
      setError('Không thể lưu tài khoản. Hãy kiểm tra thông tin và dung lượng ảnh.');
    }
  };

  const openNewServiceForm = () => {
    setEditingSvcId(null);
    if (svcCategoryFilter === 'tools') {
      setSvcForm({
        ...EMPTY_SVC_FORM,
        code: `TOOL-${Date.now().toString(36).toUpperCase().slice(-4)}`,
        category: 'food',
        unitLabel: '100 cái',
        etaText: 'Liên hệ Zalo / Facebook',
        materialsSummary: 'Số lượng: 100 cái',
        sortOrder: 18,
      });
    } else if (svcCategoryFilter === 'food') {
      setSvcForm({
        ...EMPTY_SVC_FORM,
        code: `FOOD-${Date.now().toString(36).toUpperCase().slice(-4)}`,
        category: 'food',
      });
    } else if (svcCategoryFilter !== 'all') {
      setSvcForm({
        ...EMPTY_SVC_FORM,
        category: svcCategoryFilter,
        materialsSummary:
          svcCategoryFilter === 'land'
            ? 'Sổ đỏ, Búa gỗ, Cọc đất'
            : svcCategoryFilter === 'barn'
            ? 'Bu lông, Ván, Băng keo'
            : svcCategoryFilter === 'silo'
            ? 'Đinh, Bảng gỗ, Ốc vít'
            : '',
      });
    } else {
      setSvcForm({
        ...EMPTY_SVC_FORM,
        code: `FOOD-${Date.now().toString(36).toUpperCase().slice(-4)}`,
      });
    }
    setSvcNumDraft({ price: '', discountAmount: '' });
    setShowSvcForm(true);
  };

  const openEditServiceForm = (svc: ServicePackage) => {
    const existingPct = normalizeDiscountPercent(svc.discountPercent);
    const existingDiscAmt =
      svc.discountAmount && svc.discountAmount > 0
        ? Math.round(svc.discountAmount)
        : existingPct > 0
        ? Math.max(0, Math.round((svc.price * existingPct) / 100))
        : 0;
    setEditingSvcId(svc.id);
    setSvcForm({
      code: svc.code,
      category: svc.category,
      title: svc.title,
      description: svc.description,
      unitLabel: svc.unitLabel,
      price: svc.price,
      etaText: svc.etaText,
      materialsSummary: svc.materialsSummary,
      inStock: svc.inStock !== false,
      discountPercent: existingPct,
      imageUrl: svc.imageUrl ?? '',
      machineId: resolveServiceMachineId(svc, serviceMachineMap),
      sortOrder: svc.sortOrder,
    });
    setSvcNumDraft({
      price: svc.price ? String(svc.price) : '',
      discountAmount: existingDiscAmt > 0 ? String(existingDiscAmt) : '',
    });
    setShowSvcForm(true);
  };

  const handleUploadServiceImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressingSvcImg(true);
    setError(null);
    try {
      const dataUrl = await compressImageToDataUrl(file, {
        maxWidth: svcForm.category === 'food' ? 800 : 1280,
        maxBytes: 450_000,
        preferWebP: true,
      });
      const idToken = await getSupabaseAccessToken();
      const { url: finalUrl, usedStorage } = await uploadImageToSupabaseStorage({
        firebaseIdToken: idToken,
        dataUrl,
        folder: 'services',
        fileNamePrefix: svcForm.code || svcForm.category,
      });
      setSvcForm((prev) => ({ ...prev, imageUrl: finalUrl }));
      flashNotice(
        usedStorage
          ? 'Đã tải ảnh gói dịch vụ lên Supabase Storage (chỉ lưu link ngắn, siêu nhẹ!).'
          : 'Đã tải ảnh gói dịch vụ lên.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể xử lý ảnh này.');
    } finally {
      setCompressingSvcImg(false);
      e.target.value = '';
    }
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const priceVal = parseDraftNum(svcNumDraft.price);
      const discAmtVal = parseDraftNum(svcNumDraft.discountAmount);
      const discountPercent = calcDiscountPctFromAmount(priceVal, discAmtVal);
      const rawCode = svcForm.code.trim().toUpperCase();
      const autoPrefix = isToolService(svcForm)
        ? 'TOOL'
        : svcForm.category === 'food'
        ? 'FOOD'
        : svcForm.category.toUpperCase();
      const finalCode =
        rawCode || `${autoPrefix}-${Date.now().toString(36).toUpperCase().slice(-4)}`;
      const savedId = await saveServicePackage({
        ...svcForm,
        code: finalCode,
        price: priceVal,
        discountPercent,
        discountAmount: discAmtVal,
        id: editingSvcId ?? undefined,
        active: true,
      });
      if (svcForm.category === 'food' && !isToolService({ code: finalCode })) {
        const nextMachineId = (svcForm.machineId ?? '').trim();
        await saveServiceMachineLink(savedId, nextMachineId).catch(() => {});
        onServiceMachineLinkChanged?.(savedId, nextMachineId);
      }
      await onRefreshCatalog();
      setShowSvcForm(false);
      setEditingSvcId(null);
      setSvcForm(EMPTY_SVC_FORM);
      flashNotice(editingSvcId ? 'Đã cập nhật gói dịch vụ.' : 'Đã thêm gói dịch vụ mới.');
    } catch {
      setError('Không thể lưu gói dịch vụ.');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setError(null);
    const cleanMinTopup = Math.max(
      1000,
      Math.min(10_000_000, Math.round(Number(settingsForm.minTopupAmount ?? 2000) || 2000))
    );
    const payload: ShopSettings = {
      ...settingsForm,
      walletPaymentEnabled: false,
      minTopupAmount: cleanMinTopup,
      showIllustrationLabel,
    };
    try {
      await saveShopSettings(payload);
      setSettingsForm(payload);
      onSettingsUpdated(payload);
      flashNotice('Đã lưu cài đặt cửa hàng.');
    } catch {
      setError('Không thể lưu cài đặt cửa hàng. Hãy thử lại.');
    } finally {
      setSavingSettings(false);
    }
  };

  const previewSrc = getAccountImage(
    getImageKeyForTier(accForm.tier),
    accForm.imageUrls[0] ?? accForm.imageUrl,
    siteImages
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0F1B1D]/55 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quản trị cửa hàng"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl bg-white rounded-2xl border border-[#D8E5DA] max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden shadow-xl"
      >
        <div className="h-[3px] w-full bg-gradient-to-r from-[#1B5E37] via-[#E5A922] via-55% to-[#2D8A52] shrink-0" />
        <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-[#D8E5DA] bg-[#FCFAF3] flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#1A2820]">Quản trị cửa hàng</h2>
            <p className="text-xs text-[#4F6357]">Quản lý đơn hàng, kho acc, gói dịch vụ và thông tin liên hệ</p>
          </div>
          <button
            type="button"
            aria-label="Đóng quản trị"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center text-[#4F6357] hover:bg-[#EDF6F0] hover:text-[#1B5E37] rounded-xl transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 sm:px-6 py-3 border-b border-[#D8E5DA] bg-[#FAF7EF] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              {(
                [
                  {
                    group: 'Vận hành',
                    items: [
                      { value: 'orders', label: `Đơn hàng (${orders.length})`, badge: pendingActionOrderCount },
                      {
                        value: 'messages',
                        label: `Tin nhắn (${chatThreads.length})`,
                        badge: unreadChatCount,
                      },
                    ],
                  },
                  {
                    group: 'Cửa hàng',
                    items: [
                      { value: 'accounts', label: `Kho Acc (${accounts.length})`, badge: 0 },
                      { value: 'services', label: `Dịch vụ (${services.length})`, badge: 0 },
                      { value: 'machines', label: `Máy sản xuất (${machines.length})`, badge: 0 },
                      { value: 'images', label: 'Hình ảnh', badge: 0 },
                    ],
                  },
                  {
                    group: 'Cài đặt',
                    items: [{ value: 'settings', label: 'Cài đặt shop', badge: 0 }],
                  },
                ] as const
              ).map((sec) => (
                <div key={sec.group} className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#78857C]">
                    {sec.group}
                  </span>
                  <div className="inline-flex flex-wrap p-0.5 bg-[#EDF6F0] rounded-xl border border-[#D8E5DA]">
                    {sec.items.map((t) => (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => setTab(t.value)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                          tab === t.value
                            ? 'bg-white text-[#1B5E37] shadow-xs ring-1 ring-[#1B5E37]/20'
                            : 'text-[#4F6357] hover:text-[#1A2820]'
                        }`}
                      >
                        <span>{t.label}</span>
                        {t.badge > 0 && (
                          <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-[#B91C1C] text-white text-[10px] font-bold leading-none tabular-nums">
                            {t.badge > 99 ? '99+' : t.badge}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {usingTemplateCatalog && (
              <button
                type="button"
                disabled={seeding}
                onClick={() => void handleSeed()}
                className="inline-flex items-center gap-1.5 px-3.5 h-9 text-xs font-semibold text-white bg-[#1B5E37] rounded-xl hover:bg-[#14482a] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Database className="w-3.5 h-3.5" />
                <span>{seeding ? 'Đang đồng bộ...' : 'Đồng bộ dữ liệu mẫu để sửa'}</span>
              </button>
            )}
          </div>
        </div>

        {(notice || error) && (
          <div className="px-6 pt-4">
            <p
              className={`text-xs font-medium px-3.5 py-2 rounded-lg border ${
                error
                  ? 'text-[#B42318] bg-[#FEF3F2] border-[#FECDCA]'
                  : 'text-[#1E6B43] bg-[#E8F3EC] border-[#1E6B43]/20'
              }`}
            >
              {error || notice}
            </p>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-6">
          {/* MESSAGES TAB */}
          {tab === 'messages' && (
            <AdminChatTab
              threads={chatThreads}
              onNotice={flashNotice}
              onError={(msg) => setError(msg)}
            />
          )}

          {/* PRODUCTION MACHINES LIBRARY TAB */}
          {tab === 'machines' && (
            <AdminMachinesTab
              machines={machines}
              services={services}
              serviceMachineMap={serviceMachineMap}
              onMachinesChanged={(next) => onMachinesChanged?.(next)}
              onNotice={flashNotice}
              onError={(msg) => setError(msg)}
            />
          )}

          {/* UNIFIED IMAGES TAB */}
          {tab === 'images' && (
            <AdminImagesTab
              siteImages={siteImages}
              siteAvatarUrl={siteAvatarUrl}
              decorConfig={decorConfig}
              accounts={accounts}
              services={services}
              onImagesChanged={onSiteImagesChanged}
              onSiteAvatarChanged={onSiteAvatarChanged}
              onSaveDecorConfig={onSaveDecorConfig}
              onRefreshCatalog={onRefreshCatalog}
              onNotice={flashNotice}
              onError={(msg) => setError(msg)}
            />
          )}

          {/* ORDERS TAB — Grouped by customer account + Admin external order creator */}
          {tab === 'orders' && (
            <div className="space-y-4">
              {/* Collapsible Admin Create External Order Form */}
              <div className="rounded-xl border border-[#1E6B43]/30 bg-[#F4FBF6] overflow-hidden">
                <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-[#145333]">
                      Tạo đơn cho khách mua bên ngoài (Zalo / Facebook)
                    </p>
                    <p className="text-[11px] text-[#526056] mt-0.5">
                      Mã đơn tạo theo đúng #tag để khách không cần tài khoản vẫn tra cứu được ngay trên web.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowExternalOrderForm((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#1E6B43] text-white text-xs font-bold hover:bg-[#175535] transition-colors shrink-0 cursor-pointer"
                  >
                    {showExternalOrderForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                    <span>{showExternalOrderForm ? 'Đóng form' : 'Tạo đơn khách ngoài'}</span>
                  </button>
                </div>

                {showExternalOrderForm && (
                  <form
                    onSubmit={(e) => void handleCreateExternalOrder(e)}
                    className="px-4 pb-4 pt-2 border-t border-[#1E6B43]/15 bg-white grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs"
                  >
                    <label className="block">
                      <span className="block font-semibold text-[#18241C] mb-1">
                        #Tag trang trại *
                      </span>
                      <input
                        type="text"
                        maxLength={20}
                        value={externalOrderForm.farmTag}
                        onChange={(e) =>
                          setExternalOrderForm((prev) => ({
                            ...prev,
                            farmTag: normalizeFarmTag(e.target.value),
                          }))
                        }
                        placeholder="#YUL86U0LJ"
                        className="w-full px-3 py-2 font-mono bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                      />
                    </label>
                    <label className="block">
                      <span className="block font-semibold text-[#18241C] mb-1">
                        Mã đơn tuỳ chỉnh (bỏ trống sẽ lấy #tag)
                      </span>
                      <input
                        type="text"
                        maxLength={28}
                        value={externalOrderForm.orderCode}
                        onChange={(e) =>
                          setExternalOrderForm((prev) => ({ ...prev, orderCode: e.target.value }))
                        }
                        placeholder="Ví dụ: YUL86U0LJ"
                        className="w-full px-3 py-2 font-mono bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                      />
                    </label>
                    <label className="block">
                      <span className="block font-semibold text-[#18241C] mb-1">
                        Tên khách hàng
                      </span>
                      <input
                        type="text"
                        maxLength={80}
                        value={externalOrderForm.customerName}
                        onChange={(e) =>
                          setExternalOrderForm((prev) => ({ ...prev, customerName: e.target.value }))
                        }
                        placeholder="Khách mua ngoài"
                        className="w-full px-3 py-2 bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                      />
                    </label>
                    <label className="block">
                      <span className="block font-semibold text-[#18241C] mb-1">
                        SĐT Zalo khách
                      </span>
                      <input
                        type="tel"
                        maxLength={20}
                        value={externalOrderForm.zaloPhone}
                        onChange={(e) =>
                          setExternalOrderForm((prev) => ({ ...prev, zaloPhone: e.target.value }))
                        }
                        placeholder="0912345678"
                        className="w-full px-3 py-2 font-mono bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                      />
                    </label>
                    <label className="block">
                      <span className="block font-semibold text-[#18241C] mb-1">
                        Loại đơn
                      </span>
                      <select
                        value={externalOrderForm.orderType}
                        onChange={(e) =>
                          setExternalOrderForm((prev) => ({
                            ...prev,
                            orderType: e.target.value as 'service' | 'account' | 'mixed',
                          }))
                        }
                        className="w-full px-3 py-2 bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                      >
                        <option value="service">Nâng kho / Mở đất</option>
                        <option value="account">Acc Hay Day</option>
                        <option value="mixed">Kết hợp</option>
                      </select>
                    </label>
                    <label className="block">
                      <span className="block font-semibold text-[#18241C] mb-1">
                        Trạng thái ban đầu
                      </span>
                      <select
                        value={externalOrderForm.status}
                        onChange={(e) =>
                          setExternalOrderForm((prev) => ({
                            ...prev,
                            status: e.target.value as 'pending' | 'processing' | 'completed',
                          }))
                        }
                        className="w-full px-3 py-2 bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                      >
                        <option value="pending">Chờ xử lý</option>
                        <option value="processing">Đang thực hiện</option>
                        <option value="completed">Hoàn thành</option>
                      </select>
                    </label>
                    <label className="block sm:col-span-2">
                      <span className="block font-semibold text-[#18241C] mb-1">
                        Nội dung gói / sản phẩm *
                      </span>
                      <input
                        type="text"
                        required
                        maxLength={300}
                        value={externalOrderForm.itemsSummary}
                        onChange={(e) =>
                          setExternalOrderForm((prev) => ({ ...prev, itemsSummary: e.target.value }))
                        }
                        placeholder="Ví dụ: BARN-15D Nâng kho Barn · 15 ngày x1"
                        className="w-full px-3 py-2 bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                      />
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="block font-semibold text-[#18241C] mb-1">
                          Số ngày (0 nếu acc)
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={365}
                          value={externalOrderForm.totalDays}
                          onChange={(e) =>
                            setExternalOrderForm((prev) => ({ ...prev, totalDays: e.target.value }))
                          }
                          className="w-full px-3 py-2 font-mono bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                        />
                      </label>
                      <label className="block">
                        <span className="block font-semibold text-[#18241C] mb-1">
                          Tổng tiền (VNĐ)
                        </span>
                        <input
                          type="number"
                          min={1000}
                          step={1000}
                          value={externalOrderForm.totalPrice}
                          onChange={(e) =>
                            setExternalOrderForm((prev) => ({ ...prev, totalPrice: e.target.value }))
                          }
                          className="w-full px-3 py-2 font-mono bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                        />
                      </label>
                    </div>
                    <label className="block sm:col-span-2">
                      <span className="block font-semibold text-[#18241C] mb-1">
                        Ghi chú nội bộ (tuỳ chọn)
                      </span>
                      <input
                        type="text"
                        maxLength={250}
                        value={externalOrderForm.adminNote}
                        onChange={(e) =>
                          setExternalOrderForm((prev) => ({ ...prev, adminNote: e.target.value }))
                        }
                        placeholder="Ví dụ: Khách chuyển khoản Zalo ngày hôm nay..."
                        className="w-full px-3 py-2 bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                      />
                    </label>
                    <label className="flex items-center gap-2 pt-5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={externalOrderForm.paymentConfirmedByAdmin}
                        onChange={(e) =>
                          setExternalOrderForm((prev) => ({
                            ...prev,
                            paymentConfirmedByAdmin: e.target.checked,
                          }))
                        }
                        className="w-4 h-4 accent-[#1E6B43]"
                      />
                      <span className="font-semibold text-[#18241C]">
                        Đã thanh toán (kích hoạt ngay)
                      </span>
                    </label>
                    <div className="sm:col-span-2 lg:col-span-3 flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setShowExternalOrderForm(false)}
                        className="px-4 py-2 rounded-lg border border-[#E2E6DF] text-[#526056] font-semibold hover:bg-[#EFF2EC] cursor-pointer"
                      >
                        Huỷ
                      </button>
                      <button
                        type="submit"
                        disabled={creatingExternalOrder}
                        className="px-5 py-2 rounded-lg bg-[#1E6B43] text-white font-bold hover:bg-[#175535] disabled:opacity-60 cursor-pointer"
                      >
                        {creatingExternalOrder ? 'Đang tạo đơn...' : 'Lưu & Tạo đơn'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              {loadingOrders ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-24 bg-[#EFF2EC] rounded-xl animate-pulse" />
                  ))}
                </div>
              ) : orders.length === 0 ? (
                <p className="text-center py-12 text-sm text-[#526056]">Chưa có đơn hàng nào từ khách.</p>
              ) : (
                <div className="space-y-4">
                  {/* Clickable Quick Stats Bar */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setOrderListFilter('all')}
                      className={`text-left rounded-xl border px-3.5 py-2.5 transition cursor-pointer ${
                        orderListFilter === 'all'
                          ? 'border-[#1E6B43] bg-[#F4FBF6] ring-1 ring-[#1E6B43]'
                          : 'border-[#DCE7DF] bg-white hover:bg-[#F4FBF6]'
                      }`}
                    >
                      <p className="text-[11px] font-semibold text-[#526056]">Đang hoạt động</p>
                      <p className="text-xl font-extrabold text-[#1E6B43] tabular-nums mt-0.5">
                        {orderFilterCounts.running}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrderListFilter('expiring')}
                      className={`text-left rounded-xl border px-3.5 py-2.5 transition cursor-pointer ${
                        orderListFilter === 'expiring'
                          ? 'border-orange-500 bg-orange-50 ring-1 ring-orange-500'
                          : 'border-orange-200 bg-orange-50/50 hover:bg-orange-50'
                      }`}
                    >
                      <p className="text-[11px] font-semibold text-orange-800">Sắp hết hạn (≤ 3 ngày)</p>
                      <p className="text-xl font-extrabold text-orange-600 tabular-nums mt-0.5">
                        {orderFilterCounts.expiring}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrderListFilter('expired')}
                      className={`text-left rounded-xl border px-3.5 py-2.5 transition cursor-pointer ${
                        orderListFilter === 'expired'
                          ? 'border-red-500 bg-red-50 ring-1 ring-red-500'
                          : 'border-red-200 bg-red-50/50 hover:bg-red-50'
                      }`}
                    >
                      <p className="text-[11px] font-semibold text-red-800">Đã hết hạn</p>
                      <p className="text-xl font-extrabold text-red-600 tabular-nums mt-0.5">
                        {orderFilterCounts.expired}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setOrderListFilter('alerts')}
                      className={`text-left rounded-xl border px-3.5 py-2.5 transition cursor-pointer ${
                        orderListFilter === 'alerts'
                          ? 'border-amber-500 bg-amber-50 ring-1 ring-amber-500'
                          : 'border-amber-200 bg-amber-50/50 hover:bg-amber-50'
                      }`}
                    >
                      <p className="text-[11px] font-semibold text-amber-900">Báo lỗi KB / treo đồ</p>
                      <p className="text-xl font-extrabold text-amber-700 tabular-nums mt-0.5">
                        {orderFilterCounts.alerts}
                      </p>
                    </button>
                  </div>

                  <div className="flex flex-col gap-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="inline-flex flex-wrap p-1 bg-[#EFF2EC] rounded-lg border border-[#E2E6DF] w-fit">
                      {(
                        [
                          { id: 'active', label: `Chưa treo / Lỗi (${orderFilterCounts.active})` },
                          { id: 'expiring', label: `Sắp hết (${orderFilterCounts.expiring})` },
                          { id: 'expired', label: `Hết hạn (${orderFilterCounts.expired})` },
                          { id: 'alerts', label: `Báo lỗi (${orderFilterCounts.alerts})` },
                          { id: 'listed', label: `Đã treo (${orderFilterCounts.listed})` },
                          { id: 'all', label: `Tất cả (${orderFilterCounts.all})` },
                        ] as const
                      ).map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => setOrderListFilter(f.id)}
                          className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                            orderListFilter === f.id
                              ? 'bg-white text-[#1E6B43] shadow-xs'
                              : 'text-[#526056] hover:text-[#18241C]'
                          }`}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                    <div className="relative w-full sm:w-64">
                      <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#78857C]" />
                      <input
                        type="text"
                        value={orderSearchQuery}
                        onChange={(e) => setOrderSearchQuery(e.target.value)}
                        placeholder="Tìm tên, gmail, mã đơn, #tag..."
                        className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-[#526056]">
                    {orderListFilter === 'active'
                      ? 'Đơn đã tích treo đồ sẽ tự ẩn khỏi mục này (trừ khi khách báo lỗi). Chọn "Đã treo" để xem lại bất kỳ lúc nào.'
                      : `Đang hiển thị ${groupedCustomerOrders.length} tài khoản khách theo bộ lọc.`}
                  </p>
                </div>

                {/* Bulk mark-all-listed action bar */}
                {(() => {
                  const activeServiceCount = orders.filter(
                    (o) =>
                      o.status !== 'cancelled' &&
                      o.status !== 'completed' &&
                      (o.orderType === 'service' || o.orderType === 'mixed')
                  ).length;
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs">
                      <div className="text-emerald-950">
                        <p className="font-bold">Đánh dấu nhanh toàn bộ đơn Nâng kho - Mở Đất</p>
                        <p className="text-[11px] opacity-85 mt-0.5">
                          Hiện có <strong>{activeServiceCount}</strong> đơn đang hoạt động — bấm 1 lần để khỏi tích từng dòng.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          maxLength={20}
                          value={bulkListingDate}
                          onChange={(e) => setBulkListingDate(e.target.value)}
                          placeholder="DD/MM"
                          className="w-24 px-2.5 py-1.5 rounded-lg bg-white border border-emerald-300 font-mono text-xs"
                        />
                        <button
                          type="button"
                          disabled={bulkMarkingListed || activeServiceCount === 0}
                          onClick={() => void handleBulkMarkAllListed()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1E6B43] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#175535] disabled:opacity-60 cursor-pointer"
                        >
                          <CheckCheck className="h-4 w-4 shrink-0" />
                          <span>
                            {bulkMarkingListed
                              ? 'Đang cập nhật...'
                              : `Đã treo đồ tất cả đơn (${bulkListingDate || getTodayDayMonthVN()})`}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {groupedCustomerOrders.map((group) => {
                  const isExpanded = expandedCustomerUid === group.uid;
                  return (
                    <div
                      key={group.uid}
                      className="rounded-xl border border-[#E2E6DF] bg-white overflow-hidden"
                    >
                      <button
                        type="button"
                        onClick={() => setExpandedCustomerUid(isExpanded ? null : group.uid)}
                        className={`w-full px-4 py-3.5 flex flex-wrap items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                          isExpanded ? 'bg-[#E8F3EC]/70 border-b border-[#DCE5DC]' : 'hover:bg-[#F7F8F5]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1E6B43]/12 text-[#1E6B43]">
                            <UserIcon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#18241C] truncate">
                              {group.name}
                            </p>
                            <p className="text-xs text-[#526056] truncate">{group.email}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {group.alertCount > 0 && (
                            <span className="rounded-md bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white">
                              {group.alertCount} báo lỗi
                            </span>
                          )}
                          <span className="rounded-md bg-[#EFF2EC] px-2.5 py-1 text-xs font-semibold text-[#18241C]">
                            {group.orders.length} đơn
                          </span>
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 text-[#526056]" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-[#526056]" />
                          )}
                        </div>
                      </button>

                      {isExpanded && (() => {
                        const serviceOrders = group.allCustomerOrders.filter(
                          (o) => o.orderType === 'service' || o.orderType === 'mixed'
                        );
                        const activeServiceOrders = serviceOrders.filter(
                          (o) => o.status !== 'cancelled' && o.status !== 'completed'
                        );
                        const unsetActiveServiceOrders = activeServiceOrders.filter(
                          (o) => !o.friendRequestSent || !(o.friendRequestLevel ?? '').trim()
                        );
                        const distinctFixedLevels = Array.from(
                          new Set(
                            activeServiceOrders
                              .filter((o) => o.friendRequestSent && Boolean((o.friendRequestLevel ?? '').trim()))
                              .map((o) => (o.friendRequestLevel ?? '').trim())
                          )
                        );
                        const existingFixedLevel = distinctFixedLevels[0] ?? '';
                        const isEditingCustomerLevel = Boolean(editingCustomerLevelUids[group.uid]);
                        const customerLvDraft = customerLevelDrafts[group.uid] ?? existingFixedLevel;
                        return (
                          <div className="p-4 space-y-4 bg-[#FAFBF9]">

                            {/* One-time fixed friend-request / listing acc level across active packages */}
                            {activeServiceOrders.length > 0 && (
                              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-xs flex flex-col sm:flex-row sm:items-center gap-3">
                                <div className="flex-1 min-w-0 space-y-1">
                                  <p className="font-bold text-[#1D4E89] flex flex-wrap items-center gap-1.5">
                                    {distinctFixedLevels.length > 0 && unsetActiveServiceOrders.length === 0 && (
                                      <Lock className="h-3.5 w-3.5 shrink-0" />
                                    )}
                                    <span>
                                      Level acc treo đồ cố định:{' '}
                                      {distinctFixedLevels.length > 0
                                        ? `LV ${distinctFixedLevels.join(', LV ')}`
                                        : 'Chưa điền'}
                                    </span>
                                    {unsetActiveServiceOrders.length > 0 && (
                                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                                        {unsetActiveServiceOrders.length} gói chưa có level
                                      </span>
                                    )}
                                  </p>
                                  <p className="text-[11px] text-[#1D4E89]/85 leading-snug">
                                    {isEditingCustomerLevel
                                      ? 'Đang mở chế độ sửa tất cả gói đang hoạt động. Chỉ khi đổi sang level khác, khách mới thấy thông báo "Shop gửi kết bạn mới...".'
                                      : unsetActiveServiceOrders.length > 0
                                      ? 'Điền nhanh 1 lần cho các gói chưa có level (giữ nguyên các gói đã cố định khác, đến khi hết gói).'
                                      : 'Đã cố định đến khi hết gói. Bấm "Sửa level" nếu muốn đổi acc gửi kết bạn mới cho khách.'}
                                  </p>
                                </div>

                                {isEditingCustomerLevel ? (
                                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                                    <input
                                      type="text"
                                      maxLength={40}
                                      value={customerLvDraft}
                                      onChange={(e) =>
                                        setCustomerLevelDrafts((prev) => ({
                                          ...prev,
                                          [group.uid]: e.target.value,
                                        }))
                                      }
                                      placeholder="Vd: 8, 25"
                                      className="w-28 px-2.5 py-1.5 rounded-lg bg-white border border-blue-300 text-xs font-mono focus:outline-none focus:border-[#1D4E89]"
                                    />
                                    <button
                                      type="button"
                                      disabled={savingCustomerLevelUid === group.uid}
                                      onClick={() =>
                                        void handleSaveCustomerFixedLevel(
                                          group.uid,
                                          group.allCustomerOrders,
                                          existingFixedLevel,
                                          'edit_all'
                                        )
                                      }
                                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1D4E89] px-3 py-2 font-semibold text-white hover:bg-[#163D6B] cursor-pointer disabled:opacity-60 whitespace-nowrap"
                                    >
                                      {savingCustomerLevelUid === group.uid
                                        ? 'Đang lưu...'
                                        : 'Lưu & báo KB mới'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setCustomerLevelDrafts((prev) => ({
                                          ...prev,
                                          [group.uid]: existingFixedLevel,
                                        }));
                                        setEditingCustomerLevelUids((prev) => ({
                                          ...prev,
                                          [group.uid]: false,
                                        }));
                                      }}
                                      className="rounded-lg border border-blue-300 bg-white px-2.5 py-2 font-semibold text-[#1D4E89] hover:bg-blue-50 cursor-pointer"
                                    >
                                      Hủy
                                    </button>
                                  </div>
                                ) : unsetActiveServiceOrders.length > 0 ? (
                                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                                    <input
                                      type="text"
                                      maxLength={40}
                                      value={customerLvDraft}
                                      onChange={(e) =>
                                        setCustomerLevelDrafts((prev) => ({
                                          ...prev,
                                          [group.uid]: e.target.value,
                                        }))
                                      }
                                      placeholder="Vd: 8, 25"
                                      className="w-28 px-2.5 py-1.5 rounded-lg bg-white border border-blue-300 text-xs font-mono focus:outline-none focus:border-[#1D4E89]"
                                    />
                                    <button
                                      type="button"
                                      disabled={savingCustomerLevelUid === group.uid}
                                      onClick={() =>
                                        void handleSaveCustomerFixedLevel(
                                          group.uid,
                                          group.allCustomerOrders,
                                          existingFixedLevel,
                                          'fill_unset'
                                        )
                                      }
                                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1D4E89] px-3 py-2 font-semibold text-white hover:bg-[#163D6B] cursor-pointer disabled:opacity-60 whitespace-nowrap"
                                    >
                                      {savingCustomerLevelUid === group.uid
                                        ? 'Đang lưu...'
                                        : `Điền cho ${unsetActiveServiceOrders.length} gói`}
                                    </button>
                                    {distinctFixedLevels.length > 0 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setCustomerLevelDrafts((prev) => ({
                                            ...prev,
                                            [group.uid]: existingFixedLevel,
                                          }));
                                          setEditingCustomerLevelUids((prev) => ({
                                            ...prev,
                                            [group.uid]: true,
                                          }));
                                        }}
                                        className="inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-white px-2.5 py-2 font-semibold text-[#1D4E89] hover:bg-blue-50 cursor-pointer whitespace-nowrap"
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                        <span>Sửa level</span>
                                      </button>
                                    )}
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCustomerLevelDrafts((prev) => ({
                                        ...prev,
                                        [group.uid]: existingFixedLevel,
                                      }));
                                      setEditingCustomerLevelUids((prev) => ({
                                        ...prev,
                                        [group.uid]: true,
                                      }));
                                    }}
                                    className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg border border-blue-300 bg-white px-3 py-2 font-semibold text-[#1D4E89] hover:bg-blue-100 cursor-pointer whitespace-nowrap"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                    <span>Sửa level</span>
                                  </button>
                                )}
                              </div>
                            )}

                            {group.orders.map((order) => {
                              const isEmptyBarn = Boolean(order.isEmptyBarnOrder);
                              const isServiceOrder =
                                !isEmptyBarn && (order.orderType === 'service' || order.orderType === 'mixed');
                              const paymentConfirmed = isUpgradeOrderPaymentConfirmed(order);
                              const draft = listingDrafts[order.id] ?? {
                                photoUrl: order.listingPhotoUrl ?? '',
                                itemsListed: Boolean(order.itemsListed),
                                dateText: order.listingDateText?.trim() || getTodayDayMonthVN(),
                              };
                              const activeEmptyStage: EmptyBarnOrderStage =
                                order.status === 'completed'
                                  ? 'delivered'
                                  : order.emptyBarnStage === 'account_ready'
                                  ? 'account_ready'
                                  : 'ordered';
                              return (
                                <div
                                  key={order.id}
                                  className={`border rounded-xl p-4 space-y-3 ${
                                    isEmptyBarn
                                      ? 'border-amber-300 bg-amber-50/40'
                                      : 'border-[#E2E6DF] bg-white'
                                  }`}
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#526056]">
                                      <span className="font-mono font-semibold text-[#18241C]">#{order.orderCode}</span>
                                      {isEmptyBarn && (
                                        <>
                                          <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                                            Order Kho Trống
                                          </span>
                                          <span
                                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                              order.status === 'completed'
                                                ? 'bg-emerald-100 text-emerald-800'
                                                : activeEmptyStage === 'account_ready'
                                                ? 'bg-blue-100 text-blue-900'
                                                : 'bg-amber-100 text-amber-900'
                                            }`}
                                          >
                                            {getEmptyBarnStageLabel(order.emptyBarnStage, order.status)}
                                          </span>
                                        </>
                                      )}
                                      {!isEmptyBarn && order.itemsListed && (
                                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800">
                                          Đã treo {order.listingDateText || ''}
                                        </span>
                                      )}
                                      {isServiceOrder && order.status !== 'cancelled' && (
                                        <span
                                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                            paymentConfirmed
                                              ? 'bg-[#E8F3EC] text-[#145333]'
                                              : 'bg-amber-100 text-amber-900'
                                          }`}
                                        >
                                          {paymentConfirmed ? 'Đã xác nhận TT' : 'Chờ admin XN TT'}
                                        </span>
                                      )}
                                      {order.contactPhone && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="font-mono">{order.contactPhone}</span>
                                        </>
                                      )}
                                      {order.farmTag && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="font-mono font-semibold text-[#1E6B43]">{order.farmTag}</span>
                                        </>
                                      )}
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2">
                                      <button
                                        type="button"
                                        onClick={() => void handleCopyOrderZaloMessage(order)}
                                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold cursor-pointer transition ${
                                          copiedOrderId === order.id
                                            ? 'border-emerald-400 bg-emerald-50 text-emerald-800'
                                            : 'border-[#93C5FD] bg-[#EFF6FF] text-[#1D4E89] hover:bg-[#DBEAFE]'
                                        }`}
                                      >
                                        {copiedOrderId === order.id ? (
                                          <>
                                            <Check className="h-3 w-3" />
                                            <span>Đã copy!</span>
                                          </>
                                        ) : (
                                          <>
                                            <Copy className="h-3 w-3" />
                                            <span>Copy Zalo/FB</span>
                                          </>
                                        )}
                                      </button>
                                      {isServiceOrder && order.status !== 'cancelled' && !paymentConfirmed && (
                                        <button
                                          type="button"
                                          disabled={confirmingPaymentId === order.id}
                                          onClick={() => void handleConfirmServicePayment(order)}
                                          className="inline-flex items-center gap-1 rounded-md bg-[#1E6B43] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#175535] cursor-pointer disabled:opacity-60"
                                        >
                                          <CheckCircle2 className="h-3 w-3" />
                                          {confirmingPaymentId === order.id
                                            ? 'Đang xác nhận...'
                                            : 'Xác nhận đã thanh toán'}
                                        </button>
                                      )}
                                      {order.farmTag && (
                                        <button
                                          type="button"
                                          disabled={releasingTagOrderId === order.id}
                                          onClick={() => void handleReleaseOrderTag(order)}
                                          className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 cursor-pointer disabled:opacity-60"
                                        >
                                          <Unlock className="h-3 w-3" />
                                          {releasingTagOrderId === order.id ? 'Đang gỡ...' : 'Gỡ khóa #tag'}
                                        </button>
                                      )}
                                      {confirmDeleteOrderId === order.id ? (
                                        <div className="inline-flex items-center gap-1">
                                          <button
                                            type="button"
                                            disabled={deletingOrderId === order.id}
                                            onClick={() => void handleDeleteOrder(order)}
                                            className="rounded-md bg-[#B42318] px-2 py-1 text-[11px] font-bold text-white hover:bg-[#912018] cursor-pointer disabled:opacity-60"
                                          >
                                            {deletingOrderId === order.id ? 'Đang xoá...' : 'Xác nhận xoá'}
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setConfirmDeleteOrderId(null)}
                                            className="rounded-md border border-[#E2E6DF] bg-white px-2 py-1 text-[11px] font-semibold text-[#526056] hover:bg-[#F7F8F5] cursor-pointer"
                                          >
                                            Huỷ
                                          </button>
                                        </div>
                                      ) : (
                                        <button
                                          type="button"
                                          aria-label={`Xoá đơn #${order.orderCode}`}
                                          onClick={() => setConfirmDeleteOrderId(order.id)}
                                          className="inline-flex items-center gap-1 rounded-md border border-[#FECDCA] bg-[#FEF3F2] px-2 py-1 text-[11px] font-semibold text-[#B42318] hover:bg-[#FEE4E2] cursor-pointer"
                                        >
                                          <Trash2 className="h-3 w-3" />
                                          Xoá đơn
                                        </button>
                                      )}
                                      <span className="text-xs text-[#526056]">{formatTimestamp(order.createdAt)}</span>
                                    </div>
                                  </div>

                                  <p className="text-sm text-[#18241C] font-medium">{order.itemsSummary}</p>
                                  {(() => {
                                    const schedule = order.status !== 'cancelled' ? extractOrderSchedule(order) : null;
                                    if (!schedule) return null;
                                    return (
                                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg px-3 py-2">
                                        <span className="font-mono font-semibold text-[#18241C]">
                                          Lịch {schedule.totalDays} ngày: {formatDateShort(schedule.startDate)} →{' '}
                                          {formatDateShort(schedule.endDate)}
                                        </span>
                                        <span
                                          className={`font-semibold ${
                                            schedule.isExpired
                                              ? 'text-[#B42318]'
                                              : isOrderExpiringSoon(schedule)
                                              ? 'text-orange-700'
                                              : 'text-[#1E6B43]'
                                          }`}
                                        >
                                          {schedule.isExpired
                                            ? `Hết hạn ${schedule.daysSinceExpired} ngày`
                                            : schedule.isLastDay
                                            ? 'Hết hạn hôm nay'
                                            : isOrderExpiringSoon(schedule)
                                            ? `Sắp hết gói — còn ${schedule.remainingDays} ngày`
                                            : `Còn ${schedule.remainingDays} ngày`}
                                        </span>
                                        {schedule.renewalOf && (
                                          <span className="text-[#526056]">(Gia hạn từ #{schedule.renewalOf})</span>
                                        )}
                                      </div>
                                    );
                                  })()}
                                  {order.note && <p className="text-xs text-[#526056]">Thông tin đơn: {order.note}</p>}

                                  {!isEmptyBarn && isServiceOrder && order.friendMissingReported && (
                                    <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-bold text-red-800">
                                      KHÁCH BÁO: {order.friendMissingNote || 'Chưa thấy gửi kết bạn'}
                                    </div>
                                  )}

                                  {!isEmptyBarn && isServiceOrder && order.itemMissingReported && (
                                    <div className="rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 text-xs font-bold text-orange-900">
                                      KHÁCH BÁO: {order.itemMissingNote || 'Chưa thấy treo đồ'}
                                    </div>
                                  )}

                                  {isEmptyBarn ? (
                                    <div className="rounded-xl border border-amber-300 bg-white p-3 space-y-3 text-xs">
                                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                        <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2">
                                          <p className="text-[11px] text-amber-900/80">Số điện thoại Zalo</p>
                                          <p className="font-mono font-bold text-amber-950 flex items-center gap-1.5 mt-0.5">
                                            <Phone className="h-3.5 w-3.5 text-amber-700 shrink-0" />
                                            <span>{order.zaloPhone || order.contactPhone || 'Chưa cung cấp'}</span>
                                          </p>
                                        </div>
                                        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2">
                                          <p className="text-[11px] text-emerald-900/80">Đã cọc (không hoàn)</p>
                                          <p className="font-price font-extrabold text-emerald-800 mt-0.5">
                                            {formatVND(order.depositAmount ?? order.totalPrice)}
                                          </p>
                                        </div>
                                        <div className="rounded-lg bg-[#F7F8F5] border border-[#E2E6DF] px-3 py-2">
                                          <p className="text-[11px] text-[#526056]">Còn lại khi nhận acc</p>
                                          <p className="font-price font-extrabold text-[#C2410C] mt-0.5">
                                            {formatVND(order.remainingAmount ?? 0)}
                                          </p>
                                        </div>
                                      </div>

                                      <p className="text-[11px] text-amber-950 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                                        Đơn order acc kho trống (dự kiến có acc 2–3 ngày hoặc sớm hơn). Khi có acc, bấm{' '}
                                        <strong>&quot;Đã có acc (Báo khách)&quot;</strong> để khách thấy thông báo liên hệ Zalo / Facebook &amp; chuẩn bị sẵn Gmail liên kết.
                                      </p>

                                      <div className="flex flex-wrap items-center gap-2">
                                        <button
                                          type="button"
                                          disabled={updatingEmptyBarnId === order.id}
                                          onClick={() => void handleUpdateEmptyBarnStage(order, 'ordered')}
                                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer disabled:opacity-60 ${
                                            order.status !== 'completed' && activeEmptyStage === 'ordered'
                                              ? 'bg-amber-500 text-white border-amber-600'
                                              : 'bg-white text-amber-900 border-amber-300 hover:bg-amber-50'
                                          }`}
                                        >
                                          Chờ có acc (2–3 ngày)
                                        </button>
                                        <button
                                          type="button"
                                          disabled={updatingEmptyBarnId === order.id}
                                          onClick={() => void handleUpdateEmptyBarnStage(order, 'account_ready')}
                                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer disabled:opacity-60 ${
                                            order.status !== 'completed' && activeEmptyStage === 'account_ready'
                                              ? 'bg-[#1D4E89] text-white border-[#1D4E89]'
                                              : 'bg-white text-[#1D4E89] border-blue-300 hover:bg-blue-50'
                                          }`}
                                        >
                                          Đã có acc (Báo khách)
                                        </button>
                                        <button
                                          type="button"
                                          disabled={updatingEmptyBarnId === order.id}
                                          onClick={() => void handleUpdateEmptyBarnStage(order, 'delivered')}
                                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer disabled:opacity-60 ${
                                            order.status === 'completed'
                                              ? 'bg-[#1E6B43] text-white border-[#1E6B43]'
                                              : 'bg-white text-[#1E6B43] border-emerald-300 hover:bg-emerald-50'
                                          }`}
                                        >
                                          Đã giao acc
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    order.status !== 'cancelled' && order.status !== 'completed' && (
                                    <div className="space-y-2.5">
                                      {(() => {
                                        const savedLevel = (order.friendRequestLevel ?? '').trim();
                                        const isFixed = Boolean(order.friendRequestSent && savedLevel);
                                        const isEditingThis = Boolean(editingFriendLevelIds[order.id]);

                                        if (isFixed && !isEditingThis) {
                                          return (
                                            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] p-2.5 text-xs">
                                              <div className="flex flex-wrap items-center gap-2 min-w-0">
                                                <span className="inline-flex items-center gap-1.5 font-bold text-[#1D4E89]">
                                                  <Lock className="h-3.5 w-3.5 shrink-0" />
                                                  <span>Cố định: Level {savedLevel} (đến khi hết gói)</span>
                                                </span>
                                                {order.friendRequestUpdated && (
                                                  <span className="rounded bg-blue-200/80 px-1.5 py-0.5 text-[10px] font-bold text-blue-950">
                                                    Đã báo KB mới
                                                  </span>
                                                )}
                                              </div>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setLevelDrafts((prev) => ({
                                                    ...prev,
                                                    [order.id]: savedLevel,
                                                  }));
                                                  setEditingFriendLevelIds((prev) => ({
                                                    ...prev,
                                                    [order.id]: true,
                                                  }));
                                                }}
                                                className="shrink-0 inline-flex items-center gap-1 rounded-md border border-[#93C5FD] bg-white px-2.5 py-1.5 font-bold text-[#1D4E89] hover:bg-blue-50 cursor-pointer"
                                              >
                                                <Pencil className="h-3 w-3" />
                                                <span>Sửa level</span>
                                              </button>
                                            </div>
                                          );
                                        }

                                        if (isFixed && isEditingThis) {
                                          return (
                                            <div className="rounded-lg bg-[#EFF6FF] border border-blue-300 p-2.5 text-xs space-y-2">
                                              <div className="flex flex-wrap items-center justify-between gap-2">
                                                <span className="font-bold text-[#1D4E89]">
                                                  Sửa level acc gửi KB (hiện tại: LV {savedLevel})
                                                </span>
                                                <span className="text-[11px] font-medium text-blue-900/80">
                                                  Đổi sang level khác sẽ báo khách: &quot;Shop gửi kết bạn mới...&quot;
                                                </span>
                                              </div>
                                              <div className="flex flex-wrap items-center gap-2">
                                                <input
                                                  type="text"
                                                  maxLength={40}
                                                  value={levelDrafts[order.id] ?? savedLevel}
                                                  onChange={(e) =>
                                                    setLevelDrafts((prev) => ({
                                                      ...prev,
                                                      [order.id]: e.target.value,
                                                    }))
                                                  }
                                                  placeholder="Nhập level acc mới (vd: 12)"
                                                  className="flex-1 min-w-[160px] px-2.5 py-1.5 text-xs bg-white border border-[#93C5FD] rounded-md focus:outline-none focus:border-[#1D4E89]"
                                                />
                                                <button
                                                  type="button"
                                                  disabled={confirmingFriendId === order.id}
                                                  onClick={() => void handleConfirmFriendSent(order)}
                                                  className="shrink-0 px-3 py-1.5 rounded-md bg-[#1D4E89] text-white font-bold hover:bg-[#163D6B] cursor-pointer disabled:opacity-60"
                                                >
                                                  {confirmingFriendId === order.id
                                                    ? 'Đang lưu...'
                                                    : 'Lưu & báo KB mới'}
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => {
                                                    setLevelDrafts((prev) => ({
                                                      ...prev,
                                                      [order.id]: savedLevel,
                                                    }));
                                                    setEditingFriendLevelIds((prev) => ({
                                                      ...prev,
                                                      [order.id]: false,
                                                    }));
                                                  }}
                                                  className="shrink-0 px-2.5 py-1.5 rounded-md border border-[#93C5FD] bg-white text-[#1D4E89] font-semibold hover:bg-blue-50 cursor-pointer"
                                                >
                                                  Hủy
                                                </button>
                                              </div>
                                            </div>
                                          );
                                        }

                                        return (
                                          <div className="rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] p-2.5 text-xs space-y-1.5">
                                            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                                              <span className="font-semibold text-[#1D4E89] shrink-0">
                                                {getFriendRequestStatusText(order)}
                                              </span>
                                              <input
                                                type="text"
                                                maxLength={40}
                                                value={levelDrafts[order.id] ?? ''}
                                                onChange={(e) =>
                                                  setLevelDrafts((prev) => ({
                                                    ...prev,
                                                    [order.id]: e.target.value,
                                                  }))
                                                }
                                                placeholder="Ghi level acc gửi KB (vd: 8, 25)"
                                                className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-[#93C5FD] rounded-md focus:outline-none focus:border-[#1D4E89]"
                                              />
                                              <button
                                                type="button"
                                                disabled={confirmingFriendId === order.id}
                                                onClick={() => void handleConfirmFriendSent(order)}
                                                className="shrink-0 px-3 py-1.5 rounded-md bg-[#1D4E89] text-white font-bold hover:bg-[#163D6B] cursor-pointer disabled:opacity-60"
                                              >
                                                {confirmingFriendId === order.id
                                                  ? 'Đang lưu...'
                                                  : 'Lưu level cố định & gửi KB'}
                                              </button>
                                            </div>
                                            <p className="text-[11px] text-[#1D4E89]/80">
                                              Chỉ cần điền 1 lần cho gói này đến khi hết gói (lần đầu không báo &quot;kết bạn mới&quot;).
                                            </p>
                                          </div>
                                        );
                                      })()}

                                      {/* Daily listing status + per-order listing acc photo (each Upgrade/Land order has its own photo) */}
                                      {isServiceOrder && (
                                        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-xs space-y-2.5">
                                          <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex flex-wrap items-center gap-3">
                                              <span className="font-semibold text-emerald-950">
                                                {getServiceListingStatusText({
                                                  itemsListed: draft.itemsListed,
                                                  listingDateText: draft.dateText,
                                                })}
                                              </span>
                                              <label className="inline-flex items-center gap-1.5 font-semibold text-emerald-900 cursor-pointer">
                                                <input
                                                  type="checkbox"
                                                  checked={draft.itemsListed}
                                                  onChange={(e) =>
                                                    setListingDrafts((prev) => ({
                                                      ...prev,
                                                      [order.id]: { ...draft, itemsListed: e.target.checked },
                                                    }))
                                                  }
                                                  className="h-4 w-4 accent-[#1E6B43]"
                                                />
                                                <span>Đã treo đồ</span>
                                              </label>
                                            </div>
                                            <div className="flex items-center gap-2">
                                              <input
                                                type="text"
                                                maxLength={20}
                                                value={draft.dateText}
                                                onChange={(e) =>
                                                  setListingDrafts((prev) => ({
                                                    ...prev,
                                                    [order.id]: { ...draft, dateText: e.target.value },
                                                  }))
                                                }
                                                placeholder="DD/MM"
                                                className="w-24 px-2 py-1 rounded-md bg-white border border-emerald-300 font-mono text-xs"
                                              />
                                              <button
                                                type="button"
                                                disabled={savingListingId === order.id}
                                                onClick={() => void handleSaveListing(order)}
                                                className="px-3 py-1.5 rounded-md bg-[#1E6B43] text-white font-semibold hover:bg-[#175535] cursor-pointer disabled:opacity-60"
                                              >
                                                {savingListingId === order.id ? 'Đang lưu...' : 'Lưu trạng thái'}
                                              </button>
                                            </div>
                                          </div>
                                        </div>
                                      )}
                                    </div>
                                    )
                                  )}

                                <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2 border-t border-[#EFF2EC]">
                                  <span className="font-price text-base font-extrabold text-[#C2410C] tabular-nums shrink-0">
                                    {isEmptyBarn
                                      ? `Cọc ${formatVND(order.depositAmount ?? order.totalPrice)}`
                                      : formatVND(order.totalPrice)}
                                  </span>
                                  <input
                                    type="text"
                                    maxLength={400}
                                    value={noteDrafts[order.id] ?? ''}
                                    onChange={(e) =>
                                      setNoteDrafts((prev) => ({ ...prev, [order.id]: e.target.value }))
                                    }
                                    placeholder="Ghi chú phản hồi cho khách..."
                                    className="flex-1 px-3 py-1.5 text-xs bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                                  />
                                  <select
                                    value={order.status}
                                    onChange={(e) => void handleUpdateOrder(order, e.target.value as OrderStatus)}
                                    className="px-3 py-1.5 text-xs font-semibold bg-white border border-[#E2E6DF] rounded-lg cursor-pointer"
                                  >
                                    <option value="pending">Chờ xác nhận</option>
                                    <option value="processing">
                                      {isEmptyBarn ? 'Đang xử lý / Đã có acc' : 'Đang giao dịch'}
                                    </option>
                                    <option value="completed">
                                      {isEmptyBarn ? 'Đã giao acc' : 'Hoàn thành'}
                                    </option>
                                    <option value="cancelled">Đã huỷ</option>
                                  </select>
                                </div>
                              </div>
                            );
                          })}
                          </div>
                        );
                      })()}
                    </div>
                  );
                })}
                {groupedCustomerOrders.length === 0 && (
                  <p className="text-center py-10 text-xs text-[#526056] bg-[#F7F8F5] rounded-xl border border-[#E2E6DF]">
                    Không có đơn hàng nào khớp bộ lọc hiện tại.
                  </p>
                )}
              </div>
              )}
            </div>
          )}

          {/* ACCOUNTS TAB */}
          {tab === 'accounts' && (() => {
            const stockedAdminAccounts = accounts.filter((a) => a.tier !== 'kho_trong');
            const emptyAdminAccounts = accounts.filter((a) => a.tier === 'kho_trong');
            const filteredAdminAccounts =
              accAdminTierTab === 'kho_trong' ? emptyAdminAccounts : stockedAdminAccounts;
            const formPriceVal = parseDraftNum(accNumDraft.price);
            const formDiscAmt = parseDraftNum(accNumDraft.discountAmount);
            const formDiscPct = calcDiscountPctFromAmount(formPriceVal, formDiscAmt);
            const formFinalPrice = getDiscountedPrice(formPriceVal, formDiscPct, formDiscAmt);

            return (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="inline-flex p-1 bg-[#EDF6F0] dark:bg-[#1C2F32] border border-[#D8E5DA] dark:border-[#2A4346] rounded-xl gap-1">
                  <button
                    type="button"
                    onClick={() => setAccAdminTierTab('kho_co_do')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      accAdminTierTab === 'kho_co_do'
                        ? 'bg-[#1B5E37] text-white shadow-xs'
                        : 'text-[#4F6357] dark:text-[#ADC2BC] hover:text-[#1A2820]'
                    }`}
                  >
                    Kho có đồ ({stockedAdminAccounts.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setAccAdminTierTab('kho_trong')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      accAdminTierTab === 'kho_trong'
                        ? 'bg-[#D49316] text-white shadow-xs'
                        : 'text-[#4F6357] dark:text-[#ADC2BC] hover:text-[#1A2820]'
                    }`}
                  >
                    Kho trống ({emptyAdminAccounts.length})
                  </button>
                </div>

                <button
                  type="button"
                  onClick={openNewAccountForm}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    Đăng {accAdminTierTab === 'kho_trong' ? 'acc kho trống' : 'acc kho có đồ'} mới
                  </span>
                </button>
              </div>

              <p className="text-xs text-[#526056]">
                {usingTemplateCatalog
                  ? 'Đang xem dữ liệu mẫu. Nhấn "Đồng bộ dữ liệu mẫu để sửa" ở trên để chỉnh sửa/xoá từng acc.'
                  : 'Dữ liệu đang lưu trực tiếp trên Supabase. Có thể xoá trống ô số để tự nhập mới.'}
              </p>

              {showAccForm && (
                <form
                  onSubmit={handleSaveAccount}
                  className="p-4 sm:p-5 bg-[#F7F8F5] border border-[#E2E6DF] rounded-xl grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs"
                >
                  <div className="col-span-2 sm:col-span-4 font-semibold text-[#18241C] text-sm">
                    {editingAccId ? 'Chỉnh sửa tài khoản' : 'Đăng tài khoản mới'}
                  </div>
                  <label className="block col-span-2 sm:col-span-3">
                    <span className="text-[#526056] block mb-1">Tiêu đề</span>
                    <input
                      required
                      value={accForm.title}
                      onChange={(e) => setAccForm({ ...accForm, title: e.target.value })}
                      placeholder="Acc Kho Trống 2.000 Barn"
                      className="w-full px-2.5 h-9 bg-white border border-[#E2E6DF] rounded-md"
                    />
                  </label>
                  <label className="block col-span-2 sm:col-span-1">
                    <span className="text-[#526056] block mb-1">Loại acc</span>
                    <select
                      value={accForm.tier === 'kho_trong' ? 'kho_trong' : 'kho_co_do'}
                      onChange={(e) => {
                        const nextTier = e.target.value as AccountTier;
                        setAccForm({
                          ...accForm,
                          tier: nextTier,
                          hasLockWarranty60: accForm.hasWarranty && nextTier !== 'kho_trong',
                          hasLockWarranty58: accForm.hasWarranty && nextTier === 'kho_trong',
                        });
                      }}
                      className="w-full px-2.5 h-9 bg-white border border-[#E2E6DF] rounded-md"
                    >
                      <option value="kho_co_do">Acc kho có đồ</option>
                      <option value="kho_trong">Acc kho trống</option>
                    </select>
                  </label>

                  {/* Multi-Image Picker (up to 3 images per account) */}
                  <div className="col-span-2 sm:col-span-4 p-3.5 bg-white border border-[#E2E6DF] rounded-lg space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[#18241C] text-xs">
                          Ảnh tài khoản ({accForm.imageUrls.length}/3 ảnh)
                        </p>
                        <p className="text-[11px] text-[#526056]">
                          Tải tối đa 3 ảnh để khách xem chi tiết nông trại, kho Barn/Silo rõ hơn. Ảnh đầu tiên là ảnh bìa.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white rounded-md transition-colors ${
                            accForm.imageUrls.length >= 3 || compressingImg
                              ? 'bg-[#78857C] cursor-not-allowed opacity-70'
                              : 'bg-[#1E6B43] hover:bg-[#175535] cursor-pointer'
                          }`}
                        >
                          <ImagePlus className="w-3.5 h-3.5" />
                          <span>
                            {compressingImg
                              ? 'Đang nén ảnh...'
                              : accForm.imageUrls.length >= 3
                              ? 'Đã đủ 3 ảnh'
                              : 'Tải ảnh (chọn 1–3)'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            disabled={accForm.imageUrls.length >= 3 || compressingImg}
                            onChange={(e) => void handleUploadAccountImages(e)}
                            className="hidden"
                          />
                        </label>
                        {accForm.imageUrls.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setAccForm((prev) => ({ ...prev, imageUrl: '', imageUrls: [] }))
                            }
                            className="px-2.5 py-1.5 text-xs font-medium text-[#526056] border border-[#E2E6DF] rounded-md hover:text-[#B42318] cursor-pointer"
                          >
                            Xoá hết ảnh
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
                      {[0, 1, 2].map((slotIdx) => {
                        const url = accForm.imageUrls[slotIdx];
                        if (url) {
                          return (
                            <div
                              key={`${slotIdx}-${url.slice(0, 24)}`}
                              className="relative group rounded-lg overflow-hidden border border-[#DCE7DF] bg-[#EFF2EC] aspect-[4/3]"
                            >
                              <SafeImage
                                src={url}
                                alt={`Ảnh acc ${slotIdx + 1}`}
                                className="w-full h-full object-cover"
                              />
                              <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-[#18241C]/75 text-white text-[10px] font-semibold">
                                {slotIdx === 0 ? 'Ảnh bìa' : `Ảnh ${slotIdx + 1}`}
                              </span>
                              <button
                                type="button"
                                aria-label={`Xoá ảnh ${slotIdx + 1}`}
                                onClick={() => handleRemoveAccountImage(slotIdx)}
                                className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[#B42318] text-white flex items-center justify-center shadow-xs hover:bg-[#912018] cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                              {slotIdx > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handlePromoteAccountImage(slotIdx)}
                                  className="absolute bottom-1.5 left-1.5 right-1.5 py-1 rounded bg-white/92 text-[#18241C] text-[10px] font-semibold shadow-xs hover:bg-white cursor-pointer"
                                >
                                  Đặt làm ảnh bìa
                                </button>
                              )}
                            </div>
                          );
                        }
                        return (
                          <div
                            key={`empty-${slotIdx}`}
                            className="rounded-lg border border-dashed border-[#DCE7DF] bg-[#F7F8F5] aspect-[4/3] flex flex-col items-center justify-center p-2 text-center text-[#78857C]"
                          >
                            {slotIdx === 0 && accForm.imageUrls.length === 0 ? (
                              <div className="relative w-full h-full rounded overflow-hidden">
                                <SafeImage
                                  src={previewSrc}
                                  alt="Ảnh mặc định"
                                  className="w-full h-full object-cover opacity-65"
                                />
                                <span className="absolute inset-x-1 bottom-1 py-0.5 rounded bg-[#18241C]/65 text-white text-[10px] font-medium">
                                  Mặc định
                                </span>
                              </div>
                            ) : (
                              <>
                                <ImagePlus className="w-4 h-4 mb-1 opacity-60" />
                                <span className="text-[10px] font-medium">Ô ảnh {slotIdx + 1}</span>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="url"
                        value={accImageLinkDraft}
                        onChange={(e) => setAccImageLinkDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddAccountImageLink();
                          }
                        }}
                        disabled={accForm.imageUrls.length >= 3}
                        placeholder="Hoặc dán link ảnh (https://...) rồi bấm Thêm link"
                        className="flex-1 px-2.5 py-1.5 bg-[#F7F8F5] border border-[#E2E6DF] rounded-md text-xs focus:outline-none focus:border-[#1E6B43] disabled:opacity-60"
                      />
                      <button
                        type="button"
                        disabled={accForm.imageUrls.length >= 3 || !accImageLinkDraft.trim()}
                        onClick={handleAddAccountImageLink}
                        className="px-3 py-1.5 text-xs font-semibold text-[#1E6B43] bg-[#E8F3EC] border border-[#1E6B43]/25 rounded-md hover:bg-[#d8ebdf] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        + Thêm link
                      </button>
                    </div>
                  </div>

                  <label className="block">
                    <span className="text-[#526056] block mb-1">Level</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="Nhập level"
                      value={accNumDraft.level}
                      onChange={(e) =>
                        setAccNumDraft((p) => ({ ...p, level: e.target.value.replace(/\D/g, '') }))
                      }
                      className="w-full px-2.5 h-9 bg-white border border-[#E2E6DF] rounded-md font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Kho Barn</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="Nhập Barn"
                      value={accNumDraft.barn}
                      onChange={(e) =>
                        setAccNumDraft((p) => ({ ...p, barn: e.target.value.replace(/\D/g, '') }))
                      }
                      className="w-full px-2.5 h-9 bg-white border border-[#E2E6DF] rounded-md font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Kho Silo</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="Nhập Silo"
                      value={accNumDraft.silo}
                      onChange={(e) =>
                        setAccNumDraft((p) => ({ ...p, silo: e.target.value.replace(/\D/g, '') }))
                      }
                      className="w-full px-2.5 h-9 bg-white border border-[#E2E6DF] rounded-md font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Giá bán (VNĐ)</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="Nhập giá bán"
                      value={accNumDraft.price}
                      onChange={(e) =>
                        setAccNumDraft((p) => ({ ...p, price: e.target.value.replace(/\D/g, '') }))
                      }
                      className="w-full px-2.5 h-9 bg-white border border-[#E2E6DF] rounded-md font-mono"
                    />
                  </label>
                  {accForm.tier === 'kho_trong' && (
                    <label className="block">
                      <span className="text-amber-800 font-semibold block mb-1">
                        Tiền cọc kho trống (VNĐ)
                      </span>
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="100000"
                        value={accNumDraft.depositAmount}
                        onChange={(e) =>
                          setAccNumDraft((p) => ({
                            ...p,
                            depositAmount: e.target.value.replace(/\D/g, ''),
                          }))
                        }
                        className="w-full px-2.5 h-9 bg-amber-50 border border-amber-300 rounded-md font-mono font-semibold text-amber-950"
                      />
                    </label>
                  )}
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Vàng (Coin)</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="Nhập vàng"
                      value={accNumDraft.coins}
                      onChange={(e) =>
                        setAccNumDraft((p) => ({ ...p, coins: e.target.value.replace(/\D/g, '') }))
                      }
                      className="w-full px-2.5 h-9 bg-white border border-[#E2E6DF] rounded-md font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Kim cương</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="Nhập KC"
                      value={accNumDraft.diamonds}
                      onChange={(e) =>
                        setAccNumDraft((p) => ({
                          ...p,
                          diamonds: e.target.value.replace(/\D/g, ''),
                        }))
                      }
                      className="w-full px-2.5 h-9 bg-white border border-[#E2E6DF] rounded-md font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Mở đất (%)</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="0 - 100"
                      value={accNumDraft.landExpanded}
                      onChange={(e) =>
                        setAccNumDraft((p) => ({
                          ...p,
                          landExpanded: e.target.value.replace(/\D/g, '').slice(0, 3),
                        }))
                      }
                      className="w-full px-2.5 h-9 bg-white border border-[#E2E6DF] rounded-md font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Thị trấn LV</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="1"
                      value={accNumDraft.townLevel}
                      onChange={(e) =>
                        setAccNumDraft((p) => ({
                          ...p,
                          townLevel: e.target.value.replace(/\D/g, '').slice(0, 3),
                        }))
                      }
                      className="w-full px-2.5 h-9 bg-white border border-[#E2E6DF] rounded-md font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Tiền muốn giảm (VNĐ)</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="VD: 50000"
                      value={accNumDraft.discountAmount}
                      onChange={(e) =>
                        setAccNumDraft((p) => ({
                          ...p,
                          discountAmount: e.target.value.replace(/\D/g, ''),
                        }))
                      }
                      className="w-full px-2.5 h-9 bg-white border border-[#E2E6DF] rounded-md font-mono"
                    />
                    {formPriceVal > 0 && formDiscAmt > 0 && (
                      <span className="block text-[10px] font-bold text-[#DC2626] mt-1">
                        Tự tính: -{formatDiscountPercent(formDiscPct)}% · Còn {formatVND(formFinalPrice)}
                      </span>
                    )}
                  </label>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Số farm hiện có</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="1"
                      value={accNumDraft.stockCount}
                      onChange={(e) =>
                        setAccNumDraft((p) => ({
                          ...p,
                          stockCount: e.target.value.replace(/\D/g, '').slice(0, 3),
                        }))
                      }
                      className="w-full px-2.5 h-9 bg-white border border-[#E2E6DF] rounded-md font-mono"
                    />
                  </label>
                  <label className="block col-span-2">
                    <span className="text-[#526056] block mb-1">Kho có</span>
                    <input
                      value={accForm.warehouseContents}
                      onChange={(e) => setAccForm({ ...accForm, warehouseContents: e.target.value })}
                      placeholder="Full Barn / Full Barn - Land - Food / 5.000 đồ"
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md"
                    />
                  </label>
                  <label className="block col-span-2">
                    <span className="text-[#526056] block mb-1">Tình trạng đất</span>
                    <input
                      value={accForm.landNote}
                      onChange={(e) => setAccForm({ ...accForm, landNote: e.target.value })}
                      placeholder="Đất chưa mở / Đất cũ mở Full"
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md"
                    />
                  </label>
                  <label className="flex items-center gap-2 col-span-2 pt-5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={accForm.diamondsRandom}
                      onChange={(e) => setAccForm({ ...accForm, diamondsRandom: e.target.checked })}
                      className="w-4 h-4 accent-[#1E6B43]"
                    />
                    <span className="text-[#18241C] font-medium">Kim cương ngẫu nhiên (Random)</span>
                  </label>
                  <label className="block col-span-2">
                    <span className="text-[#526056] block mb-1">Chế độ bảo hành</span>
                    <select
                      value={accForm.hasWarranty ? 'yes' : 'no'}
                      onChange={(e) => {
                        const enabled = e.target.value === 'yes';
                        setAccForm({
                          ...accForm,
                          hasWarranty: enabled,
                          ...(enabled
                            ? {}
                            : { hasLockWarranty60: false, hasLockWarranty58: false }),
                        });
                      }}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md font-medium"
                    >
                      <option value="yes">Có bảo hành</option>
                      <option value="no">Không bảo hành</option>
                    </select>
                  </label>
                  <div className="col-span-2 sm:col-span-4 flex flex-wrap items-center gap-4 pt-1">
                    <span className="text-[#526056] font-medium">Bảo hành khoá:</span>
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        disabled={!accForm.hasWarranty}
                        checked={accForm.hasWarranty && accForm.hasLockWarranty60}
                        onChange={(e) =>
                          setAccForm({ ...accForm, hasLockWarranty60: e.target.checked })
                        }
                        className="w-4 h-4 accent-[#1E6B43]"
                      />
                      <span className={accForm.hasWarranty ? 'text-[#18241C] font-medium' : 'text-[#78857C]'}>
                        Bảo hành khoá 60 ngày
                      </span>
                    </label>
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        disabled={!accForm.hasWarranty}
                        checked={accForm.hasWarranty && accForm.hasLockWarranty58}
                        onChange={(e) =>
                          setAccForm({ ...accForm, hasLockWarranty58: e.target.checked })
                        }
                        className="w-4 h-4 accent-[#1E6B43]"
                      />
                      <span className={accForm.hasWarranty ? 'text-[#18241C] font-medium' : 'text-[#78857C]'}>
                        Bảo hành khoá 58 ngày
                      </span>
                    </label>
                  </div>
                  <label className="block col-span-2 sm:col-span-2">
                    <span className="text-[#526056] font-semibold block mb-1">Tình trạng Gmail</span>
                    <select
                      value={accForm.gmailStatus}
                      onChange={(e) =>
                        setAccForm({
                          ...accForm,
                          gmailStatus: normalizeGmailStatus(e.target.value),
                        })
                      }
                      className="w-full px-2.5 py-2 bg-white border border-[#E2E6DF] rounded-md font-semibold text-[#18241C] focus:outline-none focus:border-[#1E6B43]"
                    >
                      {GMAIL_STATUS_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block col-span-2 sm:col-span-4">
                    <span className="text-[#526056] block mb-1">
                      Thông tin Farm (nhấn Enter để xuống dòng, tự thêm dấu •)
                    </span>
                    <textarea
                      rows={4}
                      value={accForm.farmInfo}
                      onChange={(e) => setAccForm({ ...accForm, farmInfo: e.target.value })}
                      onKeyDown={(e) =>
                        handleBulletTextareaEnter(e, accForm.farmInfo, (next) =>
                          setAccForm((prev) => ({ ...prev, farmInfo: next }))
                        )
                      }
                      placeholder={DEFAULT_FARM_INFO}
                      className="w-full px-2.5 py-2 bg-white border border-[#E2E6DF] rounded-md leading-relaxed resize-y focus:outline-none focus:border-[#1E6B43]"
                    />
                  </label>
                  <label className="block col-span-2 sm:col-span-4">
                    <span className="text-[#526056] block mb-1">
                      Mô tả nổi bật (nhấn Enter để xuống dòng, tự thêm dấu •)
                    </span>
                    <textarea
                      rows={3}
                      value={accForm.highlights}
                      onChange={(e) => setAccForm({ ...accForm, highlights: e.target.value })}
                      onKeyDown={(e) =>
                        handleBulletTextareaEnter(e, accForm.highlights, (next) =>
                          setAccForm((prev) => ({ ...prev, highlights: next }))
                        )
                      }
                      placeholder="• Kho trống sạch đồ&#10;• Sạch liên kết"
                      className="w-full px-2.5 py-2 bg-white border border-[#E2E6DF] rounded-md leading-relaxed resize-y focus:outline-none focus:border-[#1E6B43]"
                    />
                  </label>
                  <div className="col-span-2 sm:col-span-4 flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setShowAccForm(false);
                        setEditingAccId(null);
                      }}
                      className="px-3 py-1.5 rounded-md border border-[#E2E6DF] bg-white cursor-pointer"
                    >
                      Huỷ
                    </button>
                    <button
                      type="submit"
                      disabled={compressingImg}
                      className="px-4 py-1.5 rounded-md bg-[#1E6B43] text-white font-semibold disabled:opacity-60 cursor-pointer"
                    >
                      {editingAccId ? 'Cập nhật tài khoản' : 'Lưu tài khoản'}
                    </button>
                  </div>
                </form>
              )}

              {/* Mobile stacked account cards */}
              <div className="md:hidden space-y-3">
                {filteredAdminAccounts.length === 0 ? (
                  <div className="rounded-xl border border-[#E2E6DF] bg-[#F7F8F5] p-6 text-center text-xs text-[#526056]">
                    Chưa có acc nào trong mục {accAdminTierTab === 'kho_trong' ? 'Kho trống' : 'Kho có đồ'}.
                  </div>
                ) : (
                  filteredAdminAccounts.map((acc) => {
                    const pct = normalizeDiscountPercent(acc.discountPercent);
                    const discAmt =
                      acc.discountAmount && acc.discountAmount > 0
                        ? Math.round(acc.discountAmount)
                        : pct > 0
                        ? Math.round((acc.price * pct) / 100)
                        : 0;
                    const finalPrice = getDiscountedPrice(acc.price, pct, acc.discountAmount);
                    const stock = acc.stockCount ?? 1;
                    const isInStock = acc.status === 'available' && stock > 0;
                    return (
                      <div key={acc.id} className="rounded-xl border border-[#E2E6DF] bg-white p-3.5 space-y-2.5">
                        <div className="flex items-start gap-3">
                          <div className="w-16 h-12 rounded-lg overflow-hidden border border-[#E2E6DF] shrink-0 bg-[#EFF2EC]">
                            <SafeImage
                              src={getAccountImages(acc.imageKey, acc.imageUrl, acc.imageUrls, siteImages)[0]}
                              alt={acc.title}
                              className="w-full h-full object-cover"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold text-[#18241C] leading-snug line-clamp-2">{acc.title}</p>
                            <p className="text-[11px] text-[#526056] mt-0.5">
                              LV {acc.level} · {formatNumber(acc.barn)}/{formatNumber(acc.silo)}
                            </p>
                            <p className="font-price text-sm font-extrabold text-[#DC2626] mt-0.5">
                              {formatVND(finalPrice)}
                              {pct > 0 && (
                                <span className="ml-1.5 text-[11px] font-bold text-[#B42318]">-{formatDiscountPercent(pct)}%</span>
                              )}
                            </p>
                          </div>
                        </div>

                        {acc.source === 'firestore' && (
                          <div className="grid grid-cols-2 gap-2 text-xs">
                            <label className="block">
                              <span className="text-[10px] font-semibold text-[#526056] block mb-0.5">
                                Giảm (VNĐ)
                              </span>
                              <input
                                type="text"
                                inputMode="numeric"
                                placeholder="0"
                                defaultValue={discAmt > 0 ? String(discAmt) : ''}
                                key={`${acc.id}-mdisc-${discAmt}`}
                                onBlur={async (e) => {
                                  const rawAmt = parseDraftNum(e.target.value);
                                  const nextPct = calcDiscountPctFromAmount(acc.price, rawAmt);
                                  if (rawAmt === discAmt) return;
                                  await updateAccountQuickFields(acc.id, {
                                    discountPercent: nextPct,
                                    discountAmount: rawAmt,
                                  });
                                  await onRefreshCatalog();
                                  flashNotice(`Đã cập nhật giảm giá ${acc.title}: -${formatDiscountPercent(nextPct)}%`);
                                }}
                                className="w-full h-9 px-2.5 rounded-lg border border-[#E2E6DF] bg-[#F7F8F5] font-price"
                              />
                            </label>
                            <label className="block">
                              <span className="text-[10px] font-semibold text-[#526056] block mb-0.5">
                                Số farm
                              </span>
                              <input
                                type="text"
                                inputMode="numeric"
                                placeholder="0"
                                defaultValue={stock ? String(stock) : ''}
                                key={`${acc.id}-mstock-${stock}`}
                                onBlur={async (e) => {
                                  const nextStock = Math.max(0, Math.min(999, parseDraftNum(e.target.value)));
                                  if (nextStock === stock) return;
                                  await updateAccountQuickFields(acc.id, { stockCount: nextStock });
                                  await onRefreshCatalog();
                                  flashNotice(`Đã cập nhật số farm: ${nextStock}`);
                                }}
                                className="w-full h-9 px-2.5 rounded-lg border border-[#E2E6DF] bg-[#F7F8F5] font-mono"
                              />
                            </label>
                            <label className="block col-span-2">
                              <span className="text-[10px] font-semibold text-[#526056] block mb-0.5">
                                Tình trạng Gmail
                              </span>
                              <select
                                value={normalizeGmailStatus(acc.gmailStatus)}
                                onChange={async (e) => {
                                  const nextGmail = normalizeGmailStatus(e.target.value);
                                  try {
                                    await updateAccountQuickFields(acc.id, {
                                      gmailStatus: nextGmail,
                                    });
                                    await onRefreshCatalog();
                                    flashNotice(`Đã cập nhật Gmail ${acc.code}: ${nextGmail}`);
                                  } catch {
                                    setError('Không thể cập nhật tình trạng Gmail lúc này.');
                                  }
                                }}
                                className={`w-full h-9 px-2.5 rounded-lg border text-xs font-bold ${getGmailStatusBadgeClass(normalizeGmailStatus(acc.gmailStatus))}`}
                              >
                                {GMAIL_STATUS_OPTIONS.map((opt) => (
                                  <option key={opt} value={opt} className="bg-white text-[#18241C]">
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            </label>
                          </div>
                        )}

                        {acc.source === 'firestore' && (
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <button
                              type="button"
                              onClick={async () => {
                                const nextStatus: AccountStatus = isInStock ? 'sold' : 'available';
                                const nextStock = !isInStock && stock <= 0 ? 1 : stock;
                                await updateAccountQuickFields(acc.id, { status: nextStatus, stockCount: nextStock });
                                await onRefreshCatalog();
                                flashNotice(nextStatus === 'available' ? 'Đã bật Còn hàng.' : 'Đã bật Hết hàng.');
                              }}
                              className={`px-2.5 h-8 text-[11px] font-semibold rounded-lg border cursor-pointer ${
                                isInStock
                                  ? 'bg-[#E8F3EC] text-[#145333] border-[#1E6B43]/30'
                                  : 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]'
                              }`}
                            >
                              {isInStock ? 'Còn hàng' : 'Hết hàng'}
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditAccountForm(acc)}
                              className="inline-flex items-center gap-1 px-3 h-8 rounded-lg text-xs font-bold bg-[#1B5E37] text-white cursor-pointer ml-auto"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>Sửa</span>
                            </button>
                            <button
                              type="button"
                              aria-label={`Xoá ${acc.title}`}
                              onClick={async () => {
                                await removeAccount(acc.id);
                                await onRefreshCatalog();
                                flashNotice(`Đã xoá tài khoản ${acc.title}.`);
                              }}
                              className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[#FECACA] bg-[#FEF3F2] text-[#B42318] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Desktop account table (code column removed) */}
              <div className="hidden md:block overflow-x-auto border border-[#E2E6DF] rounded-xl">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F7F8F5] text-xs text-[#526056] border-b border-[#E2E6DF]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Tiêu đề</th>
                      <th className="py-3 px-4 font-semibold">Level / Kho</th>
                      <th className="py-3 px-4 font-semibold">Giá / Tiền giảm</th>
                      <th className="py-3 px-4 font-semibold">SL Farm</th>
                      <th className="py-3 px-4 font-semibold">Trạng thái &amp; Bảo hành</th>
                      <th className="py-3 px-4 font-semibold text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFF2EC]">
                    {filteredAdminAccounts.map((acc) => {
                      const pct = normalizeDiscountPercent(acc.discountPercent);
                      const discAmt =
                        acc.discountAmount && acc.discountAmount > 0
                          ? Math.round(acc.discountAmount)
                          : pct > 0
                          ? Math.round((acc.price * pct) / 100)
                          : 0;
                      const finalPrice = getDiscountedPrice(acc.price, pct, acc.discountAmount);
                      const stock = acc.stockCount ?? 1;
                      const isInStock = acc.status === 'available' && stock > 0;
                      return (
                      <tr key={acc.id}>
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <div className="relative w-11 h-8 rounded overflow-hidden border border-[#E2E6DF] shrink-0 bg-[#EFF2EC]">
                              <SafeImage
                                src={getAccountImages(acc.imageKey, acc.imageUrl, acc.imageUrls, siteImages)[0]}
                                alt={acc.title}
                                className="w-full h-full object-cover"
                              />
                              {getAccountImages(acc.imageKey, acc.imageUrl, acc.imageUrls, siteImages).length > 1 && (
                                <span className="absolute bottom-0 right-0 px-1 bg-[#18241C]/80 text-white text-[9px] font-bold leading-tight">
                                  {getAccountImages(acc.imageKey, acc.imageUrl, acc.imageUrls, siteImages).length}
                                </span>
                              )}
                            </div>
                            <div>
                              <p className="font-medium text-[#18241C]">{acc.title}</p>
                              <p className="text-xs text-[#526056]">
                                {getTierLabel(acc.tier)}{acc.warehouseContents ? ` · ${acc.warehouseContents}` : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums text-[#526056]">
                          LV {acc.level} · {formatNumber(acc.barn)}/{formatNumber(acc.silo)}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums">
                          <p className="font-semibold text-[#DC2626]">{formatVND(finalPrice)}</p>
                          {acc.tier === 'kho_trong' && (
                            <p className="text-[11px] font-semibold text-amber-800">
                              Cọc: {formatVND(getEmptyBarnDepositAmount(acc))}
                            </p>
                          )}
                          {pct > 0 && (
                            <p className="text-[11px] text-[#B42318]">
                              -{formatDiscountPercent(pct)}% <span className="line-through text-[#78857C]">{formatVND(acc.price)}</span>
                            </p>
                          )}
                          {acc.source === 'firestore' && (
                            <div className="inline-flex items-center gap-1 mt-1">
                              <span className="text-[10px] text-[#526056]">Giảm:</span>
                              <input
                                type="text"
                                inputMode="numeric"
                                placeholder="0"
                                defaultValue={discAmt > 0 ? String(discAmt) : ''}
                                key={`${acc.id}-disc-${discAmt}`}
                                onBlur={async (e) => {
                                  const rawAmt = parseDraftNum(e.target.value);
                                  const nextPct = calcDiscountPctFromAmount(acc.price, rawAmt);
                                  if (rawAmt === discAmt) return;
                                  await updateAccountQuickFields(acc.id, {
                                    discountPercent: nextPct,
                                    discountAmount: rawAmt,
                                  });
                                  await onRefreshCatalog();
                                  flashNotice(`Đã cập nhật giảm giá ${acc.title}: -${formatDiscountPercent(nextPct)}%`);
                                }}
                                aria-label={`Tiền giảm giá ${acc.title}`}
                                className="w-20 px-1.5 py-0.5 text-[11px] border border-[#E2E6DF] rounded bg-white text-center"
                              />
                              <span className="text-[10px] text-[#526056]">đ</span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums">
                          {acc.source === 'firestore' ? (
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="text"
                                inputMode="numeric"
                                placeholder="0"
                                defaultValue={stock ? String(stock) : ''}
                                key={`${acc.id}-stock-${stock}`}
                                onBlur={async (e) => {
                                  const nextStock = Math.max(0, Math.min(999, parseDraftNum(e.target.value)));
                                  if (nextStock === stock) return;
                                  await updateAccountQuickFields(acc.id, { stockCount: nextStock });
                                  await onRefreshCatalog();
                                  flashNotice(`Đã cập nhật số farm ${acc.title}: ${nextStock}`);
                                }}
                                aria-label={`Số farm ${acc.title}`}
                                className="w-14 px-1.5 py-1 text-xs border border-[#E2E6DF] rounded bg-white text-center"
                              />
                            </div>
                          ) : (
                            <span>{stock}</span>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {(() => {
                            const w = resolveAccountWarranty(acc);
                            return acc.source === 'firestore' ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const nextStatus: AccountStatus = isInStock ? 'sold' : 'available';
                                    const nextStock = !isInStock && stock <= 0 ? 1 : stock;
                                    await updateAccountQuickFields(acc.id, {
                                      status: nextStatus,
                                      stockCount: nextStock,
                                    });
                                    await onRefreshCatalog();
                                    flashNotice(
                                      nextStatus === 'available'
                                        ? `Đã bật Còn hàng cho ${acc.code}.`
                                        : `Đã bật Hết hàng cho ${acc.code}.`
                                    );
                                  }}
                                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border cursor-pointer whitespace-nowrap ${
                                    isInStock
                                      ? 'bg-[#E8F3EC] text-[#145333] border-[#1E6B43]/30'
                                      : 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]'
                                  }`}
                                >
                                  {isInStock ? 'Còn hàng (Bật)' : 'Hết hàng (Tắt)'}
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const nextWarranty = !w.hasWarranty;
                                    await updateAccountQuickFields(acc.id, {
                                      hasWarranty: nextWarranty,
                                      ...(nextWarranty
                                        ? {}
                                        : { hasLockWarranty60: false, hasLockWarranty58: false }),
                                    });
                                    await onRefreshCatalog();
                                    flashNotice(
                                      nextWarranty
                                        ? `Đã bật Có bảo hành cho ${acc.code}.`
                                        : `Đã chuyển ${acc.code} sang Không bảo hành.`
                                    );
                                  }}
                                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border cursor-pointer whitespace-nowrap ${
                                    w.hasWarranty
                                      ? 'bg-white text-[#1E6B43] border-[#1E6B43]/30 hover:bg-[#E8F3EC]'
                                      : 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]'
                                  }`}
                                >
                                  {w.hasWarranty ? 'Có BH' : 'Không BH'}
                                </button>
                                <button
                                  type="button"
                                  disabled={!w.hasWarranty}
                                  onClick={async () => {
                                    const next60 = !w.lock60;
                                    await updateAccountQuickFields(acc.id, {
                                      hasLockWarranty60: next60,
                                    });
                                    await onRefreshCatalog();
                                    flashNotice(
                                      next60
                                        ? `Đã bật bảo hành khoá 60 ngày cho ${acc.code}.`
                                        : `Đã tắt bảo hành khoá 60 ngày cho ${acc.code}.`
                                    );
                                  }}
                                  className={`px-2 py-1 text-[11px] font-semibold rounded-md border whitespace-nowrap ${
                                    !w.hasWarranty
                                      ? 'bg-[#EFF2EC] text-[#78857C] border-[#E2E6DF] cursor-not-allowed'
                                      : w.lock60
                                      ? 'bg-[#E8F3EC] text-[#145333] border-[#1E6B43]/30 cursor-pointer'
                                      : 'bg-white text-[#9A660C] border-[#F5D08A] cursor-pointer'
                                  }`}
                                >
                                  Khoá 60N: {w.lock60 ? 'Bật' : 'Tắt'}
                                </button>
                                <button
                                  type="button"
                                  disabled={!w.hasWarranty}
                                  onClick={async () => {
                                    const next58 = !w.lock58;
                                    await updateAccountQuickFields(acc.id, {
                                      hasLockWarranty58: next58,
                                    });
                                    await onRefreshCatalog();
                                    flashNotice(
                                      next58
                                        ? `Đã bật bảo hành khoá 58 ngày cho ${acc.code}.`
                                        : `Đã tắt bảo hành khoá 58 ngày cho ${acc.code}.`
                                    );
                                  }}
                                  className={`px-2 py-1 text-[11px] font-semibold rounded-md border whitespace-nowrap ${
                                    !w.hasWarranty
                                      ? 'bg-[#EFF2EC] text-[#78857C] border-[#E2E6DF] cursor-not-allowed'
                                      : w.lock58
                                      ? 'bg-[#E8F3EC] text-[#145333] border-[#1E6B43]/30 cursor-pointer'
                                      : 'bg-white text-[#9A660C] border-[#F5D08A] cursor-pointer'
                                  }`}
                                >
                                  Khoá 58N: {w.lock58 ? 'Bật' : 'Tắt'}
                                </button>
                                <select
                                  aria-label={`Tình trạng Gmail ${acc.title}`}
                                  value={normalizeGmailStatus(acc.gmailStatus)}
                                  onChange={async (e) => {
                                    const nextGmail = normalizeGmailStatus(e.target.value);
                                    try {
                                      await updateAccountQuickFields(acc.id, {
                                        gmailStatus: nextGmail,
                                      });
                                      await onRefreshCatalog();
                                      flashNotice(`Đã cập nhật Gmail ${acc.code}: ${nextGmail}`);
                                    } catch {
                                      setError('Không thể cập nhật tình trạng Gmail lúc này.');
                                    }
                                  }}
                                  className={`px-2 py-1 text-[11px] font-bold rounded-md border cursor-pointer max-w-[175px] ${getGmailStatusBadgeClass(normalizeGmailStatus(acc.gmailStatus))}`}
                                >
                                  {GMAIL_STATUS_OPTIONS.map((opt) => (
                                    <option key={opt} value={opt} className="bg-white text-[#18241C]">
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            ) : (
                              <div className="space-y-0.5 text-xs text-[#526056]">
                                <p>{isInStock ? getAccountStatusLabel(acc.status) : 'Hết hàng'}</p>
                                <p className={w.hasWarranty ? 'text-[#1E6B43]' : 'text-[#B42318]'}>
                                  {w.lockLabel}
                                </p>
                              </div>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {acc.source === 'firestore' && (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                aria-label={`Sửa ${acc.code}`}
                                onClick={() => openEditAccountForm(acc)}
                                className="p-1.5 text-[#526056] hover:text-[#1E6B43] cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Xoá ${acc.code}`}
                                onClick={async () => {
                                  await removeAccount(acc.id);
                                  await onRefreshCatalog();
                                  flashNotice(`Đã xoá tài khoản ${acc.code}.`);
                                }}
                                className="p-1.5 text-[#78857C] hover:text-[#B42318] cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            );
          })()}

          {/* SERVICES TAB */}
          {tab === 'services' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[#526056]">Quản lý bảng giá nâng kho, mở đất và Food lộn xộn.</p>
                <div className="flex flex-wrap items-center gap-2">
                  {!hasFoodInFirestore && (
                    <button
                      type="button"
                      disabled={addingQuickFood}
                      onClick={() => void handleQuickAddFood()}
                      className="px-3 py-2 text-xs font-semibold text-[#1E6B43] bg-[#E8F3EC] rounded-lg hover:bg-[#d8ebdf] cursor-pointer whitespace-nowrap"
                    >
                      {addingQuickFood ? 'Đang thêm...' : '+ Thêm nhanh 2 gói Food lộn xộn'}
                    </button>
                  )}
                  {!hasSnacksInFirestore && (
                    <button
                      type="button"
                      disabled={addingQuickSnacks}
                      onClick={() => void handleQuickAddSnacks()}
                      className="px-3 py-2 text-xs font-semibold text-[#9A3412] bg-[#FFEDD5] rounded-lg hover:bg-[#FED7AA] cursor-pointer whitespace-nowrap"
                    >
                      {addingQuickSnacks ? 'Đang thêm...' : '+ Chén kem & Nhẫn kim cương'}
                    </button>
                  )}
                  {!hasSawToolInFirestore && (
                    <button
                      type="button"
                      disabled={addingQuickTool}
                      onClick={() => void handleQuickAddSawTool()}
                      className="px-3 py-2 text-xs font-semibold text-[#1E40AF] bg-[#DBEAFE] rounded-lg hover:bg-[#BFDBFE] cursor-pointer whitespace-nowrap"
                    >
                      {addingQuickTool ? 'Đang thêm...' : '+ Cưa (100 cái)'}
                    </button>
                  )}
                  {duplicateCoinDocs.length > 0 && (
                    <button
                      type="button"
                      disabled={addingQuickCoin}
                      onClick={() => void handleCleanupDuplicateCoins()}
                      className="px-3 py-2 text-xs font-bold text-[#B42318] bg-[#FEF3F2] border border-[#FECDCA] rounded-lg hover:bg-[#FEE4E2] cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      {addingQuickCoin
                        ? 'Đang dọn...'
                        : `Dọn ${duplicateCoinDocs.length} gói Coin trùng`}
                    </button>
                  )}
                  {!hasCoinInFirestore && (
                    <button
                      type="button"
                      disabled={addingQuickCoin}
                      onClick={() => void handleQuickAddCoin()}
                      className="px-3 py-2 text-xs font-semibold text-[#92400E] bg-[#FEF3C7] rounded-lg hover:bg-[#FDE68A] cursor-pointer whitespace-nowrap"
                    >
                      {addingQuickCoin ? 'Đang thêm...' : '+ Thêm nhanh 4 gói Coin (Xu)'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={openNewServiceForm}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Thêm gói dịch vụ</span>
                  </button>
                </div>
              </div>

              {showSvcForm && (
                <form
                  onSubmit={handleSaveService}
                  className="p-5 bg-[#F7F8F5] border border-[#E2E6DF] rounded-xl grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs"
                >
                  <div className="col-span-2 sm:col-span-4 font-semibold text-[#18241C] text-sm">
                    {editingSvcId ? 'Chỉnh sửa gói dịch vụ' : 'Thêm gói dịch vụ mới'}
                  </div>
                  {svcForm.category !== 'food' && (
                    <label className="block">
                      <span className="text-[#526056] block mb-1">Mã gói</span>
                      <input
                        required
                        value={svcForm.code}
                        onChange={(e) => setSvcForm({ ...svcForm, code: e.target.value.toUpperCase() })}
                        className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md font-mono"
                      />
                    </label>
                  )}
                  <label className={`block ${svcForm.category === 'food' ? 'col-span-2 sm:col-span-3' : 'col-span-2'}`}>
                    <span className="text-[#526056] block mb-1">Tên gói</span>
                    <input
                      required
                      value={svcForm.title}
                      onChange={(e) => setSvcForm({ ...svcForm, title: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Loại</span>
                    <select
                      value={isToolService(svcForm) ? 'tools' : svcForm.category}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === 'tools') {
                          const cleanCode = svcForm.code.trim().toUpperCase();
                          const nextCode = cleanCode.startsWith('TOOL-')
                            ? cleanCode
                            : `TOOL-${cleanCode.replace(/^(FOOD|BARN|SILO|LAND|COIN)-?/, '') || 'NEW'}`;
                          setSvcForm({
                            ...svcForm,
                            category: 'food',
                            code: nextCode,
                            unitLabel: svcForm.unitLabel.includes('food') ? '100 cái' : svcForm.unitLabel,
                          });
                          return;
                        }
                        const nextCode = isToolService(svcForm)
                          ? svcForm.code.replace(/^TOOL-/i, val === 'food' ? 'FOOD-' : `${val.toUpperCase()}-`)
                          : svcForm.code;
                        setSvcForm({ ...svcForm, category: val as ServiceCategory, code: nextCode });
                      }}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md"
                    >
                      <option value="barn">Nâng kho Barn</option>
                      <option value="silo">Nâng kho Silo</option>
                      <option value="combo_kho">Combo kho</option>
                      <option value="land">Mở đất</option>
                      <option value="food">Food</option>
                      <option value="tools">Dụng cụ</option>
                      <option value="coin">Coin (Xu)</option>
                    </select>
                  </label>
                  {svcForm.category === 'food' && !isToolService(svcForm) && (
                    <label className="block col-span-2 sm:col-span-4">
                      <span className="text-[#526056] font-semibold block mb-1">
                        Máy sản xuất (chọn máy để tự động nhóm trên trang Food)
                      </span>
                      <select
                        value={svcForm.machineId ?? ''}
                        onChange={(e) => setSvcForm({ ...svcForm, machineId: e.target.value })}
                        className="w-full px-2.5 py-2 bg-white border border-[#BFD8C6] rounded-md text-xs font-medium"
                      >
                        <option value={MIXED_FOOD_MACHINE_ID}>
                          Food lộn xộn (ghim đầu trang Food)
                        </option>
                        <option value="">Chưa xác định máy</option>
                        {MACHINE_GROUP_ORDER.map((groupKey) => {
                          const groupMachines = machines
                            .filter((m) => m.group === groupKey)
                            .sort((a, b) => {
                              const lvA = a.unlockLevel ?? Number.MAX_SAFE_INTEGER;
                              const lvB = b.unlockLevel ?? Number.MAX_SAFE_INTEGER;
                              if (lvA !== lvB) return lvA - lvB;
                              return a.nameVi.localeCompare(b.nameVi, 'vi');
                            });
                          if (groupMachines.length === 0) return null;
                          return (
                            <optgroup key={groupKey} label={MACHINE_GROUP_META[groupKey].label}>
                              {groupMachines.map((m) => (
                                <option key={m.id} value={m.id}>
                                  {m.nameVi} ({m.nameEn}){m.unlockLevel ? ` · Lv ${m.unlockLevel}` : ''}
                                </option>
                              ))}
                            </optgroup>
                          );
                        })}
                      </select>
                    </label>
                  )}
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Giá gốc (VNĐ)</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="Nhập giá gốc"
                      value={svcNumDraft.price}
                      onChange={(e) =>
                        setSvcNumDraft((p) => ({ ...p, price: e.target.value.replace(/\D/g, '') }))
                      }
                      className="w-full px-2.5 h-10 bg-white border border-[#E2E6DF] rounded-md font-price"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Tiền muốn giảm (VNĐ)</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="VD: 5000"
                      value={svcNumDraft.discountAmount}
                      onChange={(e) =>
                        setSvcNumDraft((p) => ({
                          ...p,
                          discountAmount: e.target.value.replace(/\D/g, ''),
                        }))
                      }
                      className="w-full px-2.5 h-10 bg-white border border-[#E2E6DF] rounded-md font-price"
                    />
                    {(() => {
                      const sp = parseDraftNum(svcNumDraft.price);
                      const sd = parseDraftNum(svcNumDraft.discountAmount);
                      const pct = calcDiscountPctFromAmount(sp, sd);
                      if (sp <= 0 || sd <= 0) return null;
                      return (
                        <span className="block text-[10px] font-bold text-[#DC2626] mt-1">
                          Tự tính: -{formatDiscountPercent(pct)}% · Còn {formatVND(getDiscountedPrice(sp, pct, sd))}
                        </span>
                      );
                    })()}
                  </label>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Tình trạng kho</span>
                    <select
                      value={svcForm.inStock ? 'in' : 'out'}
                      onChange={(e) => setSvcForm({ ...svcForm, inStock: e.target.value === 'in' })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md"
                    >
                      <option value="in">Còn hàng</option>
                      <option value="out">Hết hàng</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Đơn vị</span>
                    <input
                      required
                      value={svcForm.unitLabel}
                      onChange={(e) => setSvcForm({ ...svcForm, unitLabel: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md"
                    />
                  </label>
                  <label className="block col-span-2 sm:col-span-4">
                    <span className="text-[#526056] block mb-1">Thời gian giao</span>
                    <input
                      required
                      value={svcForm.etaText}
                      onChange={(e) => setSvcForm({ ...svcForm, etaText: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md"
                    />
                  </label>
                  <div className="col-span-2 sm:col-span-4 p-3 bg-white border border-[#E2E6DF] rounded-lg flex flex-col sm:flex-row gap-3 items-start sm:items-center">
                    <div className="w-20 h-20 aspect-square rounded-md overflow-hidden border border-[#E2E6DF] bg-[#F7F8F5] shrink-0 flex items-center justify-center">
                      <SafeImage
                        src={getServiceImage(svcForm.category, siteImages, {
                          code: svcForm.code,
                          imageUrl: svcForm.imageUrl,
                        })}
                        alt="Xem trước ảnh gói"
                        className="w-full h-full object-contain p-1"
                      />
                    </div>
                    <div className="flex-1 w-full space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1E6B43] text-white font-semibold cursor-pointer">
                          <ImagePlus className="w-3.5 h-3.5" />
                          <span>{compressingSvcImg ? 'Đang nén...' : 'Tải ảnh minh hoạ'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => void handleUploadServiceImage(e)}
                            className="hidden"
                          />
                        </label>
                        {svcForm.imageUrl && (
                          <button
                            type="button"
                            onClick={() => setSvcForm((prev) => ({ ...prev, imageUrl: '' }))}
                            className="px-2.5 py-1.5 rounded-md border border-[#E2E6DF] text-[#526056] hover:text-[#B42318] cursor-pointer"
                          >
                            Xoá ảnh riêng
                          </button>
                        )}
                      </div>
                      <input
                        type="url"
                        value={svcForm.imageUrl.startsWith('data:') ? '' : svcForm.imageUrl}
                        onChange={(e) => setSvcForm((prev) => ({ ...prev, imageUrl: e.target.value }))}
                        placeholder="Hoặc dán link ảnh (https://...)"
                        className="w-full px-2.5 py-1.5 bg-[#F7F8F5] border border-[#E2E6DF] rounded-md text-xs"
                      />
                    </div>
                  </div>
                  <label className="block col-span-2 sm:col-span-4">
                    <span className="text-[#526056] block mb-1">Mô tả ngắn</span>
                    <input
                      value={svcForm.description}
                      onChange={(e) => setSvcForm({ ...svcForm, description: e.target.value })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md"
                    />
                  </label>
                  <label className="block col-span-2 sm:col-span-4">
                    <span className="text-[#526056] block mb-1">
                      Mô tả vật liệu / Điều kiện (để trống nếu muốn ẩn)
                    </span>
                    <input
                      value={svcForm.materialsSummary}
                      onChange={(e) => setSvcForm({ ...svcForm, materialsSummary: e.target.value })}
                      placeholder={
                        svcForm.category === 'land'
                          ? 'VD: Sổ đỏ, Búa gỗ, Cọc đất'
                          : svcForm.category === 'barn'
                          ? 'VD: Bu lông, Ván, Băng keo'
                          : svcForm.category === 'silo'
                          ? 'VD: Đinh, Bảng gỗ, Ốc vít'
                          : 'Tự nhập nội dung hoặc để trống'
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md"
                    />
                  </label>
                  <div className="col-span-2 sm:col-span-4 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowSvcForm(false);
                        setEditingSvcId(null);
                      }}
                      className="px-3 py-1.5 rounded-md border border-[#E2E6DF] bg-white cursor-pointer"
                    >
                      Huỷ
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-md bg-[#1E6B43] text-white font-semibold cursor-pointer"
                    >
                      {editingSvcId ? 'Cập nhật gói' : 'Lưu gói'}
                    </button>
                  </div>
                </form>
              )}

              {/* Category filter pills for easy package management */}
              {(() => {
                const matchGroup = (s: ServicePackage, value: ServiceCategory | 'tools') =>
                  value === 'tools'
                    ? isToolService(s)
                    : value === 'food'
                    ? s.category === 'food' && !isToolService(s)
                    : s.category === value;

                const groups: Array<{
                  value: ServiceCategory | 'tools';
                  label: string;
                  badgeClass: string;
                  alwaysShow?: boolean;
                }> = [
                  { value: 'barn', label: 'Nâng kho Barn', badgeClass: 'bg-[#FFEDD5] text-[#9A3412] border-[#FED7AA]' },
                  { value: 'silo', label: 'Nâng kho Silo', badgeClass: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]' },
                  { value: 'combo_kho', label: 'Combo kho', badgeClass: 'bg-[#F3E8FF] text-[#6B21A8] border-[#E9D5FF]' },
                  { value: 'land', label: 'Mở đất (Land)', badgeClass: 'bg-[#E0F2FE] text-[#075985] border-[#BAE6FD]' },
                  { value: 'food', label: 'Food / Nguyên liệu', badgeClass: 'bg-[#DCFCE7] text-[#166534] border-[#BBF7D0]' },
                  { value: 'tools', label: 'Dụng cụ', badgeClass: 'bg-[#DBEAFE] text-[#1E40AF] border-[#BFDBFE]', alwaysShow: true },
                  { value: 'coin', label: 'Coin (Xu)', badgeClass: 'bg-[#FEF9C3] text-[#854D0E] border-[#FDE047]' },
                ];
                const nonEmptyGroups = groups.filter(
                  (g) => svcCategoryFilter === g.value || services.some((s) => matchGroup(s, g.value))
                );
                const visibleGroups =
                  svcCategoryFilter === 'all'
                    ? nonEmptyGroups
                    : groups.filter((g) => g.value === svcCategoryFilter);

                return (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-xl bg-[#F7F8F5] border border-[#E2E6DF]">
                      <button
                        type="button"
                        onClick={() => setSvcCategoryFilter('all')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          svcCategoryFilter === 'all'
                            ? 'bg-[#1E6B43] text-white shadow-xs'
                            : 'text-[#526056] hover:bg-white hover:text-[#18241C]'
                        }`}
                      >
                        Tất cả ({services.length})
                      </button>
                      {groups.map((g) => {
                        const count = services.filter((s) => matchGroup(s, g.value)).length;
                        if (count === 0 && !g.alwaysShow && svcCategoryFilter !== g.value) return null;
                        return (
                          <button
                            key={g.value}
                            type="button"
                            onClick={() => setSvcCategoryFilter(g.value)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer border ${
                              svcCategoryFilter === g.value
                                ? 'bg-[#18241C] text-white border-transparent shadow-xs'
                                : 'bg-white text-[#526056] border-[#E2E6DF] hover:text-[#18241C]'
                            }`}
                          >
                            {g.label} ({count})
                          </button>
                        );
                      })}
                    </div>

                    {visibleGroups.map((group) => {
                      const groupServices = services.filter((s) => matchGroup(s, group.value));
                      const hideCodeCol = group.value === 'food' || group.value === 'tools';

                      const renderServiceMobileCard = (svc: ServicePackage) => {
                        const inStock = svc.inStock !== false;
                        const pct = normalizeDiscountPercent(svc.discountPercent);
                        const discAmt =
                          svc.discountAmount && svc.discountAmount > 0
                            ? Math.round(svc.discountAmount)
                            : pct > 0
                            ? Math.round((svc.price * pct) / 100)
                            : 0;
                        const discounted = getDiscountedPrice(svc.price, pct, svc.discountAmount);
                        return (
                          <div key={svc.id} className="p-3.5 space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-[#18241C] leading-snug">{svc.title}</p>
                                <p className="text-[11px] text-[#526056] mt-0.5">
                                  {getServiceCategoryLabel(svc.category, svc.code)} · {svc.unitLabel}
                                </p>
                              </div>
                              <div className="text-right shrink-0">
                                <p className="font-price text-sm font-extrabold text-[#DC2626] tabular-nums">
                                  {formatVND(discounted)}
                                </p>
                                {pct > 0 && (
                                  <p className="text-[10px] font-bold text-[#B42318]">
                                    -{formatDiscountPercent(pct)}% <span className="line-through text-[#78857C]">{formatVND(svc.price)}</span>
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex items-end gap-2">
                              <label className="flex-1 min-w-0">
                                <span className="text-[10px] font-semibold text-[#526056] block mb-0.5">
                                  Tiền giảm (VNĐ)
                                </span>
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  placeholder="0"
                                  defaultValue={discAmt > 0 ? String(discAmt) : ''}
                                  key={`${svc.id}-msdisc-${discAmt}`}
                                  onBlur={async (e) => {
                                    const rawAmt = parseDraftNum(e.target.value);
                                    const nextPct = calcDiscountPctFromAmount(svc.price, rawAmt);
                                    if (rawAmt === discAmt) return;
                                    try {
                                      if (svc.source === 'firestore') {
                                        await updateServiceQuickFields(svc.id, {
                                          discountPercent: nextPct,
                                          discountAmount: rawAmt,
                                        });
                                      } else {
                                        await saveServicePackage({
                                          ...svc,
                                          discountPercent: nextPct,
                                          discountAmount: rawAmt,
                                        });
                                      }
                                      await onRefreshCatalog();
                                      flashNotice(`Đã cập nhật giảm giá -${formatDiscountPercent(nextPct)}% cho ${svc.title}.`);
                                    } catch {
                                      setError('Không thể cập nhật giảm giá.');
                                    }
                                  }}
                                  className="w-full h-10 rounded-lg border border-[#E2E6DF] bg-[#F7F8F5] px-2.5 font-price text-sm"
                                />
                              </label>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    if (svc.source === 'firestore') {
                                      await updateServiceQuickFields(svc.id, { inStock: !inStock });
                                    } else {
                                      await saveServicePackage({ ...svc, inStock: !inStock });
                                    }
                                    await onRefreshCatalog();
                                    flashNotice(`Đã chuyển ${svc.title} sang "${!inStock ? 'Còn hàng' : 'Hết hàng'}".`);
                                  } catch {
                                    setError('Không thể cập nhật trạng thái kho hàng.');
                                  }
                                }}
                                className={`h-10 px-3 rounded-lg text-xs font-bold cursor-pointer border shrink-0 ${
                                  inStock
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : 'bg-slate-100 text-slate-700 border-slate-300'
                                }`}
                              >
                                {inStock ? 'Còn hàng' : 'Hết hàng'}
                              </button>
                            </div>

                            <div className="flex items-center gap-2 pt-0.5">
                              <button
                                type="button"
                                onClick={() => openEditServiceForm(svc)}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 h-9 rounded-lg text-xs font-bold bg-[#1B5E37] text-white cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Sửa thông tin / giá</span>
                              </button>
                              {svc.source === 'firestore' && (
                                <button
                                  type="button"
                                  aria-label={`Xoá ${svc.title}`}
                                  onClick={async () => {
                                    await removeServicePackage(svc.id);
                                    await onRefreshCatalog();
                                    flashNotice(`Đã xoá gói ${svc.title}.`);
                                  }}
                                  className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-[#FECACA] bg-[#FEF3F2] text-[#B42318] cursor-pointer shrink-0"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      };

                      const renderServiceDesktopTable = (items: ServicePackage[]) => (
                        <div className="hidden md:block overflow-x-auto">
                          <table className="w-full text-sm text-left">
                            <thead className="bg-[#FAFBF9] text-xs text-[#526056] border-b border-[#EFF2EC]">
                              <tr>
                                {!hideCodeCol && <th className="py-2.5 px-4 font-semibold">Mã</th>}
                                <th className="py-2.5 px-4 font-semibold">Gói dịch vụ</th>
                                <th className="py-2.5 px-4 font-semibold">Giá / Tiền giảm</th>
                                <th className="py-2.5 px-4 font-semibold">Kho hàng</th>
                                <th className="py-2.5 px-4 font-semibold text-right">Thao tác</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#EFF2EC]">
                              {items.map((svc) => {
                                const inStock = svc.inStock !== false;
                                const pct = normalizeDiscountPercent(svc.discountPercent);
                                const discAmt =
                                  svc.discountAmount && svc.discountAmount > 0
                                    ? Math.round(svc.discountAmount)
                                    : pct > 0
                                    ? Math.round((svc.price * pct) / 100)
                                    : 0;
                                const discounted = getDiscountedPrice(svc.price, pct, svc.discountAmount);
                                const displayRef = hideCodeCol ? svc.title : svc.code;
                                return (
                                  <tr key={svc.id}>
                                    {!hideCodeCol && (
                                      <td className="py-3 px-4 font-mono text-xs font-semibold">{svc.code}</td>
                                    )}
                                    <td className="py-3 px-4">
                                      <p className="font-medium text-[#18241C]">{svc.title}</p>
                                      <p className="text-xs text-[#526056]">
                                        {getServiceCategoryLabel(svc.category, svc.code)} · {svc.unitLabel}
                                      </p>
                                    </td>
                                    <td className="py-3 px-4">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-price text-xs font-bold text-[#DC2626] tabular-nums">
                                          {formatVND(discounted)}
                                        </span>
                                        {pct > 0 && (
                                          <span className="font-price text-[11px] text-[#B42318]">
                                            -{formatDiscountPercent(pct)}% <span className="text-[#78857C] line-through tabular-nums">{formatVND(svc.price)}</span>
                                          </span>
                                        )}
                                        <label className="inline-flex items-center gap-1 text-[11px] text-[#526056]">
                                          <span>Giảm:</span>
                                          <input
                                            type="text"
                                            inputMode="numeric"
                                            placeholder="0"
                                            defaultValue={discAmt > 0 ? String(discAmt) : ''}
                                            key={`${svc.id}-sdisc-${discAmt}`}
                                            onBlur={async (e) => {
                                              const rawAmt = parseDraftNum(e.target.value);
                                              const nextPct = calcDiscountPctFromAmount(svc.price, rawAmt);
                                              if (rawAmt === discAmt) return;
                                              try {
                                                if (svc.source === 'firestore') {
                                                  await updateServiceQuickFields(svc.id, {
                                                    discountPercent: nextPct,
                                                    discountAmount: rawAmt,
                                                  });
                                                } else {
                                                  await saveServicePackage({
                                                    ...svc,
                                                    discountPercent: nextPct,
                                                    discountAmount: rawAmt,
                                                  });
                                                }
                                                await onRefreshCatalog();
                                                flashNotice(`Đã cập nhật giảm giá -${formatDiscountPercent(nextPct)}% cho ${displayRef}.`);
                                              } catch {
                                                setError('Không thể cập nhật giảm giá.');
                                              }
                                            }}
                                            className="w-20 rounded border border-[#E2E6DF] bg-[#F7F8F5] px-1.5 py-0.5 font-price text-[11px]"
                                          />
                                          <span>đ</span>
                                        </label>
                                      </div>
                                    </td>
                                    <td className="py-3 px-4">
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          try {
                                            if (svc.source === 'firestore') {
                                              await updateServiceQuickFields(svc.id, { inStock: !inStock });
                                            } else {
                                              await saveServicePackage({ ...svc, inStock: !inStock });
                                            }
                                            await onRefreshCatalog();
                                            flashNotice(
                                              `Đã chuyển ${displayRef} sang "${!inStock ? 'Còn hàng' : 'Hết hàng'}".`
                                            );
                                          } catch {
                                            setError('Không thể cập nhật trạng thái kho hàng.');
                                          }
                                        }}
                                        className={`rounded-md px-2.5 py-1 text-[11px] font-bold cursor-pointer border ${
                                          inStock
                                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                            : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
                                        }`}
                                      >
                                        {inStock ? 'Còn hàng' : 'Hết hàng'}
                                      </button>
                                    </td>
                                    <td className="py-3 px-4 text-right whitespace-nowrap">
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          aria-label={`Sửa ${displayRef}`}
                                          onClick={() => openEditServiceForm(svc)}
                                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold text-[#1E6B43] hover:bg-[#E8F3EC] cursor-pointer"
                                        >
                                          <Pencil className="w-3.5 h-3.5" />
                                          <span>Sửa chữ/giá</span>
                                        </button>
                                        {svc.source === 'firestore' && (
                                          <button
                                            type="button"
                                            aria-label={`Xoá ${displayRef}`}
                                            onClick={async () => {
                                              await removeServicePackage(svc.id);
                                              await onRefreshCatalog();
                                              flashNotice(`Đã xoá gói ${displayRef}.`);
                                            }}
                                            className="p-1.5 text-[#78857C] hover:text-[#B42318] cursor-pointer"
                                          >
                                            <Trash2 className="w-4 h-4" />
                                          </button>
                                        )}
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      );

                      // Sub-group Food by Production Machine (only machines that currently have food products on sale)
                      const foodSubGroups = (() => {
                        if (group.value !== 'food' || groupServices.length === 0) return null;
                        const machineById = new Map<string, ProductionMachine>();
                        for (const m of machines) machineById.set(m.id, m);

                        const mixedItems: ServicePackage[] = [];
                        const byMachine = new Map<string, ServicePackage[]>();
                        const unassignedItems: ServicePackage[] = [];

                        for (const svc of groupServices) {
                          const mid = resolveServiceMachineId(svc, serviceMachineMap);
                          if (mid === MIXED_FOOD_MACHINE_ID) {
                            mixedItems.push(svc);
                          } else if (mid && machineById.has(mid)) {
                            const arr = byMachine.get(mid) ?? [];
                            arr.push(svc);
                            byMachine.set(mid, arr);
                          } else {
                            unassignedItems.push(svc);
                          }
                        }

                        const machineBuckets = Array.from(byMachine.entries())
                          .map(([id, items]) => ({
                            machine: machineById.get(id)!,
                            items,
                          }))
                          .sort((a, b) => {
                            const lvA = a.machine.unlockLevel ?? Number.MAX_SAFE_INTEGER;
                            const lvB = b.machine.unlockLevel ?? Number.MAX_SAFE_INTEGER;
                            if (lvA !== lvB) return lvA - lvB;
                            return a.machine.nameVi.localeCompare(b.machine.nameVi, 'vi');
                          });

                        return { mixedItems, machineBuckets, unassignedItems };
                      })();

                      return (
                        <div key={group.value} className="border border-[#E2E6DF] rounded-xl overflow-hidden bg-white">
                          <div className="px-4 py-2.5 bg-[#F7F8F5] border-b border-[#E2E6DF] flex items-center justify-between gap-2">
                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-xs font-bold ${group.badgeClass}`}>
                              {group.label}
                            </span>
                            <span className="text-xs font-mono font-semibold text-[#526056] tabular-nums">
                              {groupServices.length} gói
                            </span>
                          </div>
                          {groupServices.length === 0 ? (
                            <p className="px-4 py-6 text-center text-xs text-[#526056]">
                              Chưa có gói nào trong nhóm này.
                            </p>
                          ) : foodSubGroups ? (
                            <div className="divide-y divide-[#D8E5DA]">
                              {foodSubGroups.mixedItems.length > 0 && (
                                <div>
                                  <div className="px-4 py-2.5 bg-[#FFFBEB] border-b border-[#FDE68A] flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2.5">
                                      <span className="w-10 h-10 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] flex items-center justify-center shrink-0">
                                        <Sparkles className="w-5 h-5 text-[#B45309]" />
                                      </span>
                                      <div>
                                        <p className="text-sm font-extrabold text-[#1A2820] leading-tight">
                                          Food lộn xộn
                                        </p>
                                        <p className="text-[11px] text-[#786135]">
                                          Ghim ở đầu trang Food
                                        </p>
                                      </div>
                                    </div>
                                    <span className="px-2 py-0.5 rounded-md bg-white border border-[#FDE68A] text-[11px] font-bold text-[#92400E]">
                                      {foodSubGroups.mixedItems.length} gói
                                    </span>
                                  </div>
                                  <div className="md:hidden divide-y divide-[#EFF2EC]">
                                    {foodSubGroups.mixedItems.map(renderServiceMobileCard)}
                                  </div>
                                  {renderServiceDesktopTable(foodSubGroups.mixedItems)}
                                </div>
                              )}

                              {foodSubGroups.machineBuckets.map(({ machine, items }) => {
                                const meta = MACHINE_GROUP_META[machine.group];
                                return (
                                  <div key={machine.id}>
                                    <div className="px-4 py-2.5 bg-[#F4FBF6] border-b border-[#D8E5DA] flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl border border-[#D8E5DA] bg-white overflow-hidden shrink-0 flex items-center justify-center">
                                          {machine.imageUrl ? (
                                            <SafeImage
                                              src={machine.imageUrl}
                                              alt={machine.nameVi}
                                              className="w-full h-full object-contain p-1"
                                            />
                                          ) : (
                                            <Cog className={`w-6 h-6 ${meta.accentTextClass}`} />
                                          )}
                                        </div>
                                        <div className="min-w-0">
                                          <div className="flex flex-wrap items-center gap-1.5">
                                            <p className="text-sm font-extrabold text-[#1A2820] leading-tight">
                                              {machine.nameVi}
                                            </p>
                                            <span
                                              className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-bold ${meta.badgeClass}`}
                                            >
                                              {meta.shortLabel}
                                            </span>
                                            {machine.unlockLevel && (
                                              <span className="text-[10px] font-bold text-[#1B5E37] bg-white border border-[#BFD8C6] rounded px-1.5 py-0.5">
                                                Lv {machine.unlockLevel}
                                              </span>
                                            )}
                                          </div>
                                          <p className="text-[11px] text-[#4F6357] truncate">
                                            {machine.nameEn}
                                          </p>
                                        </div>
                                      </div>
                                      <span className="px-2 py-0.5 rounded-md bg-white border border-[#D8E5DA] text-[11px] font-bold text-[#1B5E37] shrink-0">
                                        {items.length} SP
                                      </span>
                                    </div>
                                    <div className="md:hidden divide-y divide-[#EFF2EC]">
                                      {items.map(renderServiceMobileCard)}
                                    </div>
                                    {renderServiceDesktopTable(items)}
                                  </div>
                                );
                              })}

                              {foodSubGroups.unassignedItems.length > 0 && (
                                <div>
                                  <div className="px-4 py-2 bg-[#FEF2F2] border-b border-[#FECACA] flex items-center justify-between gap-2">
                                    <p className="text-xs font-bold text-[#991B1B]">
                                      Chưa xác định máy — bấm Sửa để chọn máy
                                    </p>
                                    <span className="px-2 py-0.5 rounded-md bg-white border border-[#FECACA] text-[11px] font-bold text-[#991B1B]">
                                      {foodSubGroups.unassignedItems.length} SP
                                    </span>
                                  </div>
                                  <div className="md:hidden divide-y divide-[#EFF2EC]">
                                    {foodSubGroups.unassignedItems.map(renderServiceMobileCard)}
                                  </div>
                                  {renderServiceDesktopTable(foodSubGroups.unassignedItems)}
                                </div>
                              )}
                            </div>
                          ) : (
                            <>
                              <div className="md:hidden divide-y divide-[#EFF2EC]">
                                {groupServices.map(renderServiceMobileCard)}
                              </div>
                              {renderServiceDesktopTable(groupServices)}
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}

          {/* SHOP SETTINGS TAB */}
          {tab === 'settings' && (
            <>
            <form onSubmit={handleSaveSettings} className="max-w-3xl space-y-5 text-sm">
              <p className="text-xs text-[#526056] leading-relaxed">
                Cài đặt được chia thành 2 mục rõ ràng: Bật/tắt tính năng cửa hàng và Giao diện, thông báo &amp; liên hệ. Nhớ bấm &quot;Lưu cài đặt shop&quot; ở cuối trang sau khi thay đổi.
              </p>

              {/* Group 1: Feature Toggles */}
              <div className="rounded-xl border border-[#E2E6DF] bg-[#F7F8F5]/70 p-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#526056]">
                  1. Bật / Tắt tính năng cửa hàng
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div
                    className={`p-3.5 rounded-xl border flex flex-col justify-between gap-3 ${
                      settingsForm.isOpen
                        ? 'bg-[#E8F3EC] border-[#1E6B43]/30'
                        : 'bg-[#FEF3F2] border-[#B42318]/25'
                    }`}
                  >
                    <div>
                      <p
                        className={`text-sm font-bold ${
                          settingsForm.isOpen ? 'text-[#145333]' : 'text-[#912018]'
                        }`}
                      >
                        Shop: {settingsForm.isOpen ? 'Đang mở (ON)' : 'Tạm nghỉ (OFF)'}
                      </p>
                      <p className="text-[11px] text-[#526056] mt-0.5">
                        Hiển thị trạng thái online hoặc tạm nghỉ.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSettingsForm({ ...settingsForm, isOpen: !settingsForm.isOpen })}
                      className={`w-full px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        settingsForm.isOpen
                          ? 'bg-white text-[#912018] border-[#B42318]/30 hover:bg-[#FEE4E2]'
                          : 'bg-[#1E6B43] text-white border-[#1E6B43] hover:bg-[#175535]'
                      }`}
                    >
                      {settingsForm.isOpen ? 'Chuyển sang OFF' : 'Chuyển sang ON'}
                    </button>
                  </div>

                  <div
                    className={`p-3.5 rounded-xl border flex flex-col justify-between gap-3 ${
                      settingsForm.coinEnabled !== false
                        ? 'bg-[#FFFBEB] border-[#FCD34D]'
                        : 'bg-[#FEF3F2] border-[#B42318]/25'
                    }`}
                  >
                    <div>
                      <p
                        className={`text-sm font-bold ${
                          settingsForm.coinEnabled !== false ? 'text-[#92400E]' : 'text-[#912018]'
                        }`}
                      >
                        Coin (Xu): {settingsForm.coinEnabled !== false ? 'Đang mở (ON)' : 'Tạm nghỉ (OFF)'}
                      </p>
                      <p className="text-[11px] text-[#526056] mt-0.5">
                        Bật/tắt nhận đơn bơm xu trên trang chủ.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setSettingsForm({
                          ...settingsForm,
                          coinEnabled: settingsForm.coinEnabled === false,
                        })
                      }
                      className={`w-full px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        settingsForm.coinEnabled !== false
                          ? 'bg-white text-[#912018] border-[#B42318]/30 hover:bg-[#FEE4E2]'
                          : 'bg-[#D97706] text-white border-[#D97706] hover:bg-[#B45309]'
                      }`}
                    >
                      {settingsForm.coinEnabled !== false ? 'Tắt mục Xu (OFF)' : 'Bật mục Xu (ON)'}
                    </button>
                  </div>

                  <div
                    className={`p-3.5 rounded-xl border flex flex-col justify-between gap-3 ${
                      showIllustrationLabel
                        ? 'bg-[#EFF6FF] border-[#93C5FD]'
                        : 'bg-[#FEF3F2] border-[#B42318]/25'
                    }`}
                  >
                    <div>
                      <p
                        className={`text-sm font-bold inline-flex items-center gap-1.5 ${
                          showIllustrationLabel ? 'text-[#1D4E89]' : 'text-[#912018]'
                        }`}
                      >
                        <ImageIcon className="w-4 h-4 shrink-0" />
                        <span>Ảnh minh họa: {showIllustrationLabel ? 'ON' : 'OFF'}</span>
                      </p>
                      <p className="text-[11px] text-[#526056] mt-0.5">
                        Hiện/ẩn nhãn &quot;Ảnh minh họa&quot; bên dưới các ảnh acc kho.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onToggleIllustrationLabel}
                      className={`w-full px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        showIllustrationLabel
                          ? 'bg-white text-[#912018] border-[#B42318]/30 hover:bg-[#FEE4E2]'
                          : 'bg-[#1D4E89] text-white border-[#1D4E89] hover:bg-[#163D6B]'
                      }`}
                    >
                      {showIllustrationLabel ? 'Ẩn nhãn (OFF)' : 'Hiện nhãn (ON)'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Group 2: Display & Announcements */}
              <div className="space-y-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#526056]">
                  2. Giao diện, Thông báo &amp; Liên hệ
                </h3>

              {/* Seasonal Web Decoration Mode */}
              <div className="p-4 rounded-xl border border-[#E2E6DF] bg-[#F7F8F5] space-y-3">
                <div>
                  <p className="text-sm font-bold text-[#18241C] inline-flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#0284C7]" />
                    <span>Chế độ trang trí web theo mùa</span>
                  </p>
                  <p className="text-xs text-[#526056] mt-0.5 leading-relaxed">
                    Chọn 1 trong 4 mùa để tạo hiệu ứng tuyết rơi / hoa anh đào / nắng hạ / lá thu trên toàn trang web.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {(['default', 'winter', 'spring', 'summer', 'autumn'] as SeasonTheme[]).map((themeKey) => {
                    const selected = (settingsForm.seasonTheme ?? 'default') === themeKey;
                    const meta = SEASON_THEMES[themeKey];
                    return (
                      <button
                        key={themeKey}
                        type="button"
                        onClick={() => setSettingsForm({ ...settingsForm, seasonTheme: themeKey })}
                        className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                          selected
                            ? 'border-[#1E6B43] bg-[#1E6B43] text-white shadow-xs'
                            : 'border-[#E2E6DF] bg-white text-[#18241C] hover:bg-[#EFF2EC]'
                        }`}
                      >
                        <span
                          className={`inline-flex h-5 w-5 items-center justify-center rounded-full border text-[11px] ${meta.swatchClass}`}
                          aria-hidden="true"
                        >
                          {meta.emoji}
                        </span>
                        <span>{meta.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Scrolling Announcement Marquee Settings */}
              <div className="p-4 rounded-xl border border-[#F59E0B]/40 bg-gradient-to-br from-[#FFFBEB] to-[#FFF7ED] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-[#18241C] inline-flex items-center gap-1.5">
                      <Megaphone className="w-4 h-4 text-[#EA580C]" />
                      <span>Thông báo chữ chạy (Banner nổi bật)</span>
                    </p>
                    <p className="text-xs text-[#526056] mt-0.5">
                      Tự nhập nội dung khuyến mãi, lịch giao hàng hoặc thông báo quan trọng chạy ngang trên trang chủ.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setSettingsForm({
                        ...settingsForm,
                        announcementEnabled: settingsForm.announcementEnabled === false,
                      })
                    }
                    className={`px-3 py-1.5 text-xs font-bold rounded-lg border cursor-pointer transition-colors ${
                      settingsForm.announcementEnabled !== false
                        ? 'bg-[#DCFCE7] text-[#14532D] border-[#16A34A]/35'
                        : 'bg-white text-[#526056] border-[#E2E6DF]'
                    }`}
                  >
                    {settingsForm.announcementEnabled !== false ? 'Đang HIỆN' : 'Đang ẨN'}
                  </button>
                </div>

                <label className="block">
                  <span className="block text-xs font-semibold text-[#18241C] mb-1.5">
                    Nội dung thông báo ({(settingsForm.announcementText ?? DEFAULT_ANNOUNCEMENT_TEXT).length}/300)
                  </span>
                  <textarea
                    rows={2}
                    maxLength={300}
                    value={settingsForm.announcementText ?? DEFAULT_ANNOUNCEMENT_TEXT}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, announcementText: e.target.value })
                    }
                    placeholder="Nhập nội dung thông báo chữ chạy..."
                    className="w-full px-3 py-2 text-xs text-[#18241C] bg-white border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#EA580C] resize-none"
                  />
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-[#18241C]">Màu sắc banner:</span>
                  {(['sunset', 'amber', 'emerald', 'ocean'] as AnnouncementColor[]).map((colorKey) => {
                    const selected = (settingsForm.announcementColor ?? 'sunset') === colorKey;
                    return (
                      <button
                        key={colorKey}
                        type="button"
                        onClick={() =>
                          setSettingsForm({ ...settingsForm, announcementColor: colorKey })
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-all ${
                          selected
                            ? 'border-[#18241C] bg-[#18241C] text-white'
                            : 'border-[#E2E6DF] bg-white text-[#18241C] hover:bg-[#F7F8F5]'
                        }`}
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded-full ${ANNOUNCEMENT_THEMES[colorKey].swatchClass}`}
                          aria-hidden="true"
                        />
                        <span>{ANNOUNCEMENT_THEMES[colorKey].label}</span>
                      </button>
                    );
                  })}
                </div>

                {settingsForm.announcementEnabled !== false && (() => {
                  const previewTheme =
                    ANNOUNCEMENT_THEMES[settingsForm.announcementColor ?? 'sunset'] ??
                    ANNOUNCEMENT_THEMES.sunset;
                  const previewText =
                    (settingsForm.announcementText ?? '').trim() || DEFAULT_ANNOUNCEMENT_TEXT;
                  return (
                    <div
                      className={`marquee-wrapper rounded-lg border p-2 flex items-center gap-2 overflow-hidden ${previewTheme.barClass}`}
                    >
                      <span
                        className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase ${previewTheme.badgeClass}`}
                      >
                        <Megaphone className="w-3 h-3" />
                        <span>Thông báo</span>
                      </span>
                      <div className="flex-1 min-w-0 overflow-hidden">
                        <div className="animate-marquee">
                          <span className={`text-xs font-semibold whitespace-nowrap pr-10 ${previewTheme.textClass}`}>
                            {previewText}
                          </span>
                          <span
                            aria-hidden="true"
                            className={`text-xs font-semibold whitespace-nowrap pr-10 ${previewTheme.textClass}`}
                          >
                            {previewText}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block">
                    <span className="block text-xs font-semibold text-[#18241C] mb-1.5">Tên cửa hàng</span>
                    <input
                      required
                      maxLength={60}
                      value={settingsForm.brand}
                      onChange={(e) => setSettingsForm({ ...settingsForm, brand: e.target.value })}
                      className="w-full px-3 py-2 bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                    />
                  </label>
                  <label className="block">
                    <span className="block text-xs font-semibold text-[#18241C] mb-1.5">Số Zalo / Hotline</span>
                    <input
                      required
                      maxLength={40}
                      value={settingsForm.zalo}
                      onChange={(e) => setSettingsForm({ ...settingsForm, zalo: e.target.value })}
                      className="w-full px-3 py-2 font-mono bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                    />
                  </label>
                  <label className="block sm:col-span-2">
                    <span className="block text-xs font-semibold text-[#18241C] mb-1.5">Khung giờ hỗ trợ</span>
                    <input
                      required
                      maxLength={80}
                      value={settingsForm.hours}
                      onChange={(e) => setSettingsForm({ ...settingsForm, hours: e.target.value })}
                      className="w-full px-3 py-2 bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                    />
                  </label>
                </div>
              </div>
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] disabled:opacity-60 cursor-pointer"
                >
                  {savingSettings ? 'Đang lưu...' : 'Lưu cài đặt shop'}
                </button>
              </div>
            </form>
            <AdminSupabaseCard />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
