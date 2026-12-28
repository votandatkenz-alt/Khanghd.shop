import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCheck,
  ChevronDown,
  ChevronRight,
  Database,
  ImagePlus,
  Megaphone,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Unlock,
  User as UserIcon,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  adminAdjustWalletBalance,
  adminApplyFixedListingPhotoToCustomer,
  adminConfirmFriendRequestSent,
  adminMarkAllServiceOrdersListed,
  adminUpdateOrder,
  adminUpdateOrderListing,
  approveTopupRequest,
  fetchAllOrdersForAdmin,
  fetchAllTopupsForAdmin,
  fetchAllWalletsForAdmin,
  rejectTopupRequest,
  releaseActiveFarmTagsCsv,
  removeAccount,
  removeServicePackage,
  saveAccount,
  saveServicePackage,
  saveShopSettings,
  seedCatalogToFirestore,
  subscribeAllChatThreadsForAdmin,
  updateAccountQuickFields,
  updateServiceQuickFields,
} from '../lib/firestoreStore';
import {
  ANNOUNCEMENT_THEMES,
  DEFAULT_ANNOUNCEMENT_TEXT,
  DEFAULT_FARM_INFO,
  extractOrderSchedule,
  formatDateShort,
  formatNumber,
  formatTimestamp,
  formatVND,
  getAccountImage,
  getAccountImages,
  getAccountStatusLabel,
  getDiscountedPrice,
  getFriendRequestStatusText,
  getImageKeyForTier,
  getOrderStatusLabel,
  getServiceCategoryLabel,
  getServiceImage,
  getServiceListingStatusText,
  getTierLabel,
  getTodayDayMonthVN,
  getTopupStatusLabel,
  isOrderExpiringSoon,
  resolveAccountWarranty,
  SEASON_THEMES,
} from '../lib/format';
import { compressImageToDataUrl } from '../lib/image';
import type {
  AccountStatus,
  AccountTier,
  AnnouncementColor,
  ChatThread,
  HayDayAccount,
  OrderRecord,
  OrderStatus,
  SeasonTheme,
  ServiceCategory,
  ServicePackage,
  ShopSettings,
  SiteImageMap,
  TopupRequest,
  WalletProfile,
} from '../types/store';
import { AdminChatTab } from './AdminChatTab';
import { AdminImagesTab } from './AdminImagesTab';
import { AdminSePayTab } from './AdminSePayTab';
import { SafeImage } from './SafeImage';

interface AdminPanelProps {
  open: boolean;
  accounts: HayDayAccount[];
  services: ServicePackage[];
  shopSettings: ShopSettings;
  siteImages: SiteImageMap;
  usingTemplateCatalog: boolean;
  onClose: () => void;
  onRefreshCatalog: () => Promise<void>;
  onSettingsUpdated: (next: ShopSettings) => void;
  onSiteImagesChanged: (next: SiteImageMap) => void;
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
  sortOrder: 10,
};

export function AdminPanel({
  open,
  accounts,
  services,
  shopSettings,
  siteImages,
  usingTemplateCatalog,
  onClose,
  onRefreshCatalog,
  onSettingsUpdated,
  onSiteImagesChanged,
}: AdminPanelProps) {
  const { isAdmin } = useAuth();
  const [tab, setTab] = useState<
    'orders' | 'messages' | 'sepay' | 'topups' | 'accounts' | 'services' | 'images' | 'settings'
  >('orders');
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [chatThreads, setChatThreads] = useState<ChatThread[]>([]);
  const [topups, setTopups] = useState<TopupRequest[]>([]);
  const [wallets, setWallets] = useState<WalletProfile[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [loadingTopups, setLoadingTopups] = useState(false);
  const [processingTopupId, setProcessingTopupId] = useState<string | null>(null);
  const [adjustingUid, setAdjustingUid] = useState<string | null>(null);
  const [adjustDrafts, setAdjustDrafts] = useState<Record<string, { amount: string; note: string }>>({});
  const [seeding, setSeeding] = useState(false);
  const [addingQuickFood, setAddingQuickFood] = useState(false);
  const [addingQuickCoin, setAddingQuickCoin] = useState(false);
  const [addingQuickSnacks, setAddingQuickSnacks] = useState(false);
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
  const [savingCustomerPhotoUid, setSavingCustomerPhotoUid] = useState<string | null>(null);
  const [releasingTagOrderId, setReleasingTagOrderId] = useState<string | null>(null);
  const [expandedCustomerUid, setExpandedCustomerUid] = useState<string | null>(null);
  const [orderSearchQuery, setOrderSearchQuery] = useState('');
  const [topupNotes, setTopupNotes] = useState<Record<string, string>>({});

  // Account add/edit state
  const [showAccForm, setShowAccForm] = useState(false);
  const [editingAccId, setEditingAccId] = useState<string | null>(null);
  const [accForm, setAccForm] = useState(EMPTY_ACC_FORM);
  const [accImageLinkDraft, setAccImageLinkDraft] = useState('');

  // Service add/edit state
  const [showSvcForm, setShowSvcForm] = useState(false);
  const [editingSvcId, setEditingSvcId] = useState<string | null>(null);
  const [svcForm, setSvcForm] = useState(EMPTY_SVC_FORM);

  // Shop settings form
  const [settingsForm, setSettingsForm] = useState<ShopSettings>(shopSettings);

  useEffect(() => {
    setSettingsForm(shopSettings);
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
      const lstDrafts: Record<string, { photoUrl: string; itemsListed: boolean; dateText: string }> = {};
      const todayDM = getTodayDayMonthVN();
      for (const o of list) {
        drafts[o.id] = o.adminNote;
        lvDrafts[o.id] = o.friendRequestLevel ?? '';
        lstDrafts[o.id] = {
          photoUrl: o.listingPhotoUrl ?? '',
          itemsListed: Boolean(o.itemsListed),
          dateText: o.listingDateText?.trim() || todayDM,
        };
      }
      setNoteDrafts(drafts);
      setLevelDrafts(lvDrafts);
      setListingDrafts(lstDrafts);
    } catch {
      setError('Không thể tải danh sách đơn hàng quản trị.');
    } finally {
      setLoadingOrders(false);
    }
  }, [isAdmin]);

  const loadTopupsAndWallets = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingTopups(true);
    setError(null);
    try {
      const [topupList, walletList] = await Promise.all([
        fetchAllTopupsForAdmin(),
        fetchAllWalletsForAdmin(),
      ]);
      setTopups(topupList);
      setWallets(walletList);
      const notes: Record<string, string> = {};
      for (const t of topupList) notes[t.id] = t.adminNote;
      setTopupNotes(notes);
    } catch {
      setError('Không thể tải danh sách lệnh nạp tiền và ví khách hàng.');
    } finally {
      setLoadingTopups(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (open && isAdmin) {
      void loadOrders();
      void loadTopupsAndWallets();
    }
  }, [open, isAdmin, loadOrders, loadTopupsAndWallets]);

  useEffect(() => {
    if (!open || !isAdmin) return;
    return subscribeAllChatThreadsForAdmin(
      (list) => setChatThreads(list),
      () => {
        // Ignore silent error while rules/index warm up
      }
    );
  }, [open, isAdmin]);

  const groupedCustomerOrders = useMemo(() => {
    const q = orderSearchQuery.trim().toLowerCase();
    const map = new Map<
      string,
      {
        uid: string;
        name: string;
        email: string;
        orders: OrderRecord[];
        alertCount: number;
      }
    >();
    for (const o of orders) {
      if (q) {
        const hay = `${o.customerName} ${o.customerEmail} ${o.orderCode} ${o.farmTag} ${o.itemsSummary}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      const key = o.userId || o.customerEmail || 'unknown';
      const existing = map.get(key);
      const hasAlert =
        o.status !== 'cancelled' &&
        o.status !== 'completed' &&
        (o.friendMissingReported || o.itemMissingReported);
      if (existing) {
        existing.orders.push(o);
        if (hasAlert) existing.alertCount += 1;
      } else {
        map.set(key, {
          uid: key,
          name: o.customerName || 'Khách hàng',
          email: o.customerEmail || '',
          orders: [o],
          alertCount: hasAlert ? 1 : 0,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.alertCount - a.alertCount || b.orders.length - a.orders.length);
  }, [orders, orderSearchQuery]);

  if (!open || !isAdmin) return null;

  const pendingTopupCount = topups.filter((t) => t.status === 'pending').length;
  const unreadChatCount = chatThreads.reduce((sum, t) => sum + (t.unreadForAdmin || 0), 0);
  const hasFoodInFirestore = services.some((s) => s.source === 'firestore' && s.code === 'FOOD-1K');
  const hasSnacksInFirestore =
    services.some((s) => s.source === 'firestore' && s.code === 'FOOD-ICE-100') &&
    services.some((s) => s.source === 'firestore' && s.code === 'FOOD-RING-100');
  const hasCoinInFirestore = services.some((s) => s.source === 'firestore' && s.category === 'coin');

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
      flashNotice(`Đã đồng bộ ${res.accounts} acc và ${res.services} gói dịch vụ lên Firestore.`);
    } catch (err) {
      let detail = '';
      if (err instanceof Error && err.message) {
        try {
          const parsed = JSON.parse(err.message) as { error?: string };
          detail = parsed.error ? ` (${parsed.error})` : '';
        } catch {
          detail = ` (${err.message.slice(0, 120)})`;
        }
      }
      setError(`Đồng bộ dữ liệu mẫu thất bại${detail}. Hãy thử đăng nhập lại bằng email quản trị.`);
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
          code: 'COIN-40-1M',
          title: 'Coin (Xu) LV 40 - 58 · 1.000.000 xu',
          unitLabel: '1.000.000 xu (LV 40-58)',
          price: 10000,
          etaText: 'LV 40 - 58 · Barn trống 500+',
          sortOrder: 11,
        },
        {
          code: 'COIN-40-10M',
          title: 'Coin (Xu) LV 40 - 58 · 10.000.000 xu',
          unitLabel: '10.000.000 xu (LV 40-58)',
          price: 90000,
          etaText: 'LV 40 - 58 · Barn trống 500+',
          sortOrder: 12,
        },
        {
          code: 'COIN-59-1M',
          title: 'Coin (Xu) LV 59+ · 1.000.000 xu',
          unitLabel: '1.000.000 xu (LV 59+)',
          price: 9000,
          etaText: 'LV 59 trở lên · Barn trống 500+',
          sortOrder: 13,
        },
        {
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
      flashNotice('Đã thêm 4 gói Coin (Xu) vào Firestore.');
    } catch {
      setError('Không thể thêm nhanh gói Coin (Xu).');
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
      flashNotice('Đã thêm Chén kem & Nhẫn kim cương vào Firestore.');
    } catch {
      setError('Không thể thêm nhanh Chén kem & Nhẫn kim cương.');
    } finally {
      setAddingQuickSnacks(false);
    }
  };

  const handleUpdateOrder = async (order: OrderRecord, nextStatus: OrderStatus) => {
    try {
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
      flashNotice(`Đã cập nhật đơn #${order.orderCode} sang "${getOrderStatusLabel(nextStatus)}".`);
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
    setConfirmingFriendId(order.id);
    setError(null);
    try {
      await adminConfirmFriendRequestSent(order, levelText);
      const nextStatus: OrderStatus = order.status === 'pending' ? 'processing' : order.status;
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                status: nextStatus,
                friendRequestSent: true,
                friendRequestLevel: levelText,
                friendMissingReported: false,
                friendMissingNote: '',
              }
            : o
        )
      );
      flashNotice(`Đã xác nhận gửi kết bạn level ${levelText} cho đơn #${order.orderCode}.`);
    } catch {
      setError('Không thể cập nhật trạng thái gửi kết bạn.');
    } finally {
      setConfirmingFriendId(null);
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
        listingPhotoUrl: draft.photoUrl,
        itemsListed: draft.itemsListed,
        listingDateText: draft.dateText,
      });
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                listingPhotoUrl: draft.photoUrl,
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

  const handleUploadCustomerFixedPhoto = async (
    customerUid: string,
    customerOrders: OrderRecord[],
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSavingCustomerPhotoUid(customerUid);
    setError(null);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      const count = await adminApplyFixedListingPhotoToCustomer(customerOrders, dataUrl);
      const targetIds = new Set(
        customerOrders
          .filter((o) => o.status !== 'cancelled' && (o.orderType === 'service' || o.orderType === 'mixed'))
          .map((o) => o.id)
      );
      setOrders((prev) =>
        prev.map((o) => (targetIds.has(o.id) ? { ...o, listingPhotoUrl: dataUrl } : o))
      );
      setListingDrafts((prev) => {
        const next = { ...prev };
        for (const id of targetIds) {
          next[id] = {
            photoUrl: dataUrl,
            itemsListed: next[id]?.itemsListed ?? false,
            dateText: next[id]?.dateText || getTodayDayMonthVN(),
          };
        }
        return next;
      });
      flashNotice(
        `Đã lưu ảnh acc treo đồ cố định cho ${count} đơn Nâng kho - Mở đất của khách (dùng đến khi hết gói).`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể lưu ảnh acc treo đồ cố định.');
    } finally {
      setSavingCustomerPhotoUid(null);
      e.target.value = '';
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

  const handleApproveTopup = async (topup: TopupRequest) => {
    setProcessingTopupId(topup.id);
    setError(null);
    try {
      await approveTopupRequest(topup.id, topupNotes[topup.id] ?? '');
      await loadTopupsAndWallets();
      flashNotice(`Đã duyệt nạp +${formatVND(topup.amount)} cho ${topup.customerEmail}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể duyệt lệnh nạp tiền.');
    } finally {
      setProcessingTopupId(null);
    }
  };

  const handleRejectTopup = async (topup: TopupRequest) => {
    setProcessingTopupId(topup.id);
    setError(null);
    try {
      await rejectTopupRequest(topup.id, topupNotes[topup.id] ?? '');
      await loadTopupsAndWallets();
      flashNotice(`Đã từ chối lệnh nạp #${topup.topupCode}.`);
    } catch {
      setError('Không thể từ chối lệnh nạp tiền.');
    } finally {
      setProcessingTopupId(null);
    }
  };

  const handleAdjustWallet = async (wallet: WalletProfile) => {
    const draft = adjustDrafts[wallet.uid];
    const delta = Number(draft?.amount ?? 0);
    if (!delta || Number.isNaN(delta)) {
      setError('Vui lòng nhập số tiền cần cộng (+) hoặc trừ (-).');
      return;
    }
    setAdjustingUid(wallet.uid);
    setError(null);
    try {
      const nextBal = await adminAdjustWalletBalance(wallet.uid, delta, draft?.note ?? '');
      setAdjustDrafts((prev) => ({ ...prev, [wallet.uid]: { amount: '', note: '' } }));
      await loadTopupsAndWallets();
      flashNotice(`Đã cập nhật số dư ví ${wallet.email} thành ${formatVND(nextBal)}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể điều chỉnh số dư ví.');
    } finally {
      setAdjustingUid(null);
    }
  };

  const openNewAccountForm = () => {
    setEditingAccId(null);
    setAccForm(EMPTY_ACC_FORM);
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
      discountPercent: acc.discountPercent ?? 0,
      stockCount: acc.stockCount ?? 1,
      status: acc.status,
      imageUrl: existingUrls[0] ?? '',
      imageUrls: existingUrls,
      warehouseContents: acc.warehouseContents ?? '',
      farmInfo: acc.farmInfo ?? DEFAULT_FARM_INFO,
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
      highlights: acc.highlights,
      supercellStatus: acc.supercellStatus,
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
      const uploaded: string[] = [];
      for (const file of picked) {
        const dataUrl = await compressImageToDataUrl(file, {
          maxWidth: 760,
          maxLength: 185_000,
        });
        uploaded.push(dataUrl);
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
      flashNotice(`Đã tải lên ${uploaded.length} ảnh và tối ưu dung lượng${extraWarning}.`);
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
      const finalUrls = accForm.imageUrls.slice(0, 3);
      await saveAccount({
        ...accForm,
        id: editingAccId ?? undefined,
        imageKey: getImageKeyForTier(accForm.tier),
        imageUrl: finalUrls[0] ?? '',
        imageUrls: finalUrls,
      });
      await onRefreshCatalog();
      setShowAccForm(false);
      setEditingAccId(null);
      setAccForm(EMPTY_ACC_FORM);
      setAccImageLinkDraft('');
      flashNotice(editingAccId ? 'Đã cập nhật thông tin tài khoản.' : 'Đã đăng tài khoản mới lên cửa hàng.');
    } catch {
      setError('Không thể lưu tài khoản. Hãy kiểm tra mã acc (chữ in hoa, số, dấu -) và dung lượng ảnh.');
    }
  };

  const openNewServiceForm = () => {
    setEditingSvcId(null);
    setSvcForm(EMPTY_SVC_FORM);
    setShowSvcForm(true);
  };

  const openEditServiceForm = (svc: ServicePackage) => {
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
      discountPercent: svc.discountPercent ?? 0,
      imageUrl: svc.imageUrl ?? '',
      sortOrder: svc.sortOrder,
    });
    setShowSvcForm(true);
  };

  const handleUploadServiceImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressingSvcImg(true);
    setError(null);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setSvcForm((prev) => ({ ...prev, imageUrl: dataUrl }));
      flashNotice('Đã tải ảnh gói dịch vụ lên.');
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
      await saveServicePackage({
        ...svcForm,
        id: editingSvcId ?? undefined,
        active: true,
      });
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
    try {
      await saveShopSettings(settingsForm);
      onSettingsUpdated(settingsForm);
      flashNotice('Đã lưu thông tin cửa hàng.');
    } catch {
      setError('Không thể lưu thông tin cửa hàng. Hãy thử lại.');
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
      className="fixed inset-0 z-50 bg-[#18241C]/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quản trị cửa hàng"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl bg-white rounded-2xl border border-[#E2E6DF] max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-[#E2E6DF] flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-bold text-[#18241C]">Quản trị cửa hàng</h2>
            <p className="text-xs text-[#526056]">Quản lý đơn hàng, kho acc, gói dịch vụ và thông tin liên hệ</p>
          </div>
          <button
            type="button"
            aria-label="Đóng quản trị"
            onClick={onClose}
            className="p-1.5 text-[#526056] hover:bg-[#EFF2EC] rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 py-3 border-b border-[#E2E6DF] bg-[#F7F8F5] flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap p-1 bg-[#EFF2EC] rounded-lg">
            {(
              [
                { value: 'orders', label: `Đơn hàng (${orders.length})` },
                {
                  value: 'messages',
                  label: `Tin nhắn${unreadChatCount > 0 ? ` (${unreadChatCount} mới)` : ` (${chatThreads.length})`}`,
                },
                {
                  value: 'sepay',
                  label: 'SePay',
                },
                {
                  value: 'topups',
                  label: `Nạp tiền & Ví${pendingTopupCount > 0 ? ` (${pendingTopupCount} chờ)` : ` (${topups.length})`}`,
                },
                { value: 'accounts', label: `Kho Acc (${accounts.length})` },
                { value: 'services', label: `Dịch vụ (${services.length})` },
                { value: 'images', label: 'Hình ảnh' },
                { value: 'settings', label: 'Thông tin shop' },
              ] as const
            ).map((t) => (
              <button
                key={t.value}
                type="button"
                onClick={() => setTab(t.value)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  tab === t.value ? 'bg-white text-[#18241C] shadow-xs' : 'text-[#526056]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {usingTemplateCatalog && (
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleSeed()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5" />
              <span>{seeding ? 'Đang đồng bộ...' : 'Đồng bộ dữ liệu mẫu để sửa'}</span>
            </button>
          )}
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

          {/* SITE IMAGES TAB */}
          {tab === 'images' && (
            <AdminImagesTab
              siteImages={siteImages}
              onImagesChanged={onSiteImagesChanged}
              onNotice={flashNotice}
              onError={(msg) => setError(msg)}
            />
          )}

          {/* SEPAY TAB */}
          {tab === 'sepay' && (
            <AdminSePayTab
              orders={orders}
              topups={topups}
              chatThreads={chatThreads}
              onRefreshAll={async () => {
                await Promise.all([loadOrders(), loadTopupsAndWallets()]);
              }}
              onNotice={flashNotice}
              onError={(msg) => setError(msg)}
            />
          )}

          {/* ORDERS TAB — Grouped by customer account */}
          {tab === 'orders' &&
            (loadingOrders ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-24 bg-[#EFF2EC] rounded-xl animate-pulse" />
                ))}
              </div>
            ) : orders.length === 0 ? (
              <p className="text-center py-12 text-sm text-[#526056]">Chưa có đơn hàng nào từ khách.</p>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <p className="text-xs text-[#526056]">
                    Đơn hàng được chia theo từng tài khoản khách ({groupedCustomerOrders.length} tài khoản). Nhấn vào tài khoản để xem đơn hàng.
                  </p>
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
                        const serviceOrders = group.orders.filter(
                          (o) => o.orderType === 'service' || o.orderType === 'mixed'
                        );
                        const existingFixedPhoto =
                          serviceOrders.find((o) => Boolean(o.listingPhotoUrl))?.listingPhotoUrl ?? '';
                        return (
                          <div className="p-4 space-y-4 bg-[#FAFBF9]">
                            {/* One-time fixed listing acc photo for Upgrade/Land packages */}
                            {serviceOrders.length > 0 && (
                              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs flex flex-col sm:flex-row sm:items-center gap-3">
                                {existingFixedPhoto && (
                                  <SafeImage
                                    src={existingFixedPhoto}
                                    alt="Ảnh acc treo đồ cố định"
                                    className="h-16 w-24 rounded-lg border border-emerald-200 object-cover bg-white shrink-0"
                                  />
                                )}
                                <div className="flex-1 min-w-0 space-y-1">
                                  <p className="font-bold text-emerald-950">
                                    Ảnh acc treo đồ cố định (chỉ áp dụng Nâng kho - Mở Đất)
                                  </p>
                                  <p className="text-[11px] text-emerald-900/85 leading-snug">
                                    {existingFixedPhoto
                                      ? 'Đã gửi 1 lần lúc đầu — tự động áp dụng cho toàn bộ đơn Nâng kho - Mở Đất của khách đến khi hết gói.'
                                      : 'Chỉ cần gửi 1 lần lúc đầu cho khách, hệ thống tự động áp dụng đến khi hết gói.'}
                                  </p>
                                </div>
                                <label className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1E6B43] px-3 py-2 font-semibold text-white hover:bg-[#175535] cursor-pointer">
                                  <ImagePlus className="h-3.5 w-3.5" />
                                  <span>
                                    {savingCustomerPhotoUid === group.uid
                                      ? 'Đang lưu...'
                                      : existingFixedPhoto
                                      ? 'Thay ảnh cố định'
                                      : 'Gửi ảnh 1 lần'}
                                  </span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    onChange={(e) =>
                                      void handleUploadCustomerFixedPhoto(group.uid, group.orders, e)
                                    }
                                    className="hidden"
                                  />
                                </label>
                              </div>
                            )}

                            {group.orders.map((order) => {
                              const isServiceOrder =
                                order.orderType === 'service' || order.orderType === 'mixed';
                              const draft = listingDrafts[order.id] ?? {
                                photoUrl: order.listingPhotoUrl ?? existingFixedPhoto,
                                itemsListed: Boolean(order.itemsListed),
                                dateText: order.listingDateText?.trim() || getTodayDayMonthVN(),
                              };
                              return (
                                <div key={order.id} className="border border-[#E2E6DF] bg-white rounded-xl p-4 space-y-3">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#526056]">
                                      <span className="font-mono font-semibold text-[#18241C]">#{order.orderCode}</span>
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
                                    <div className="flex items-center gap-2">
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

                                  {order.friendMissingReported && (
                                    <div className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-bold text-red-800">
                                      KHÁCH BÁO: {order.friendMissingNote || 'Chưa thấy gửi kết bạn'}
                                    </div>
                                  )}

                                  {order.itemMissingReported && (
                                    <div className="rounded-lg border border-orange-300 bg-orange-50 px-3 py-2 text-xs font-bold text-orange-900">
                                      KHÁCH BÁO: {order.itemMissingNote || 'Chưa thấy treo đồ'}
                                    </div>
                                  )}

                                  {order.status !== 'cancelled' && order.status !== 'completed' && (
                                    <div className="space-y-2.5">
                                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 rounded-lg bg-[#EFF6FF] border border-[#BFDBFE] p-2.5 text-xs">
                                        <span className="font-semibold text-[#1D4E89] shrink-0">
                                          {getFriendRequestStatusText(order)}
                                        </span>
                                        <input
                                          type="text"
                                          maxLength={40}
                                          value={levelDrafts[order.id] ?? ''}
                                          onChange={(e) =>
                                            setLevelDrafts((prev) => ({ ...prev, [order.id]: e.target.value }))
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
                                            : order.friendRequestSent
                                            ? 'Cập nhật level KB'
                                            : 'Xác nhận đã gửi kết bạn'}
                                        </button>
                                      </div>

                                      {/* Daily listing status editor (Upgrade/Land only — photo is managed once per customer above) */}
                                      {isServiceOrder && (
                                        <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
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
                                      )}
                                    </div>
                                  )}

                                <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2 border-t border-[#EFF2EC]">
                                  <span className="font-price text-base font-extrabold text-[#C2410C] tabular-nums shrink-0">
                                    {formatVND(order.totalPrice)}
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
                                    <option value="processing">Đang giao dịch</option>
                                    <option value="completed">Hoàn thành</option>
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
              </div>
            ))}

          {/* ACCOUNTS TAB */}
          {tab === 'accounts' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[#526056]">
                  {usingTemplateCatalog
                    ? 'Đang xem dữ liệu mẫu. Nhấn "Đồng bộ dữ liệu mẫu để sửa" ở trên để chỉnh sửa/xoá từng acc.'
                    : 'Dữ liệu đang lưu trực tiếp trên Firestore.'}
                </p>
                <button
                  type="button"
                  onClick={openNewAccountForm}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Đăng acc mới</span>
                </button>
              </div>

              {showAccForm && (
                <form
                  onSubmit={handleSaveAccount}
                  className="p-5 bg-[#F7F8F5] border border-[#E2E6DF] rounded-xl grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs"
                >
                  <div className="col-span-2 sm:col-span-4 font-semibold text-[#18241C] text-sm">
                    {editingAccId ? 'Chỉnh sửa tài khoản' : 'Đăng tài khoản mới'}
                  </div>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Mã acc</span>
                    <input
                      required
                      value={accForm.code}
                      onChange={(e) => setAccForm({ ...accForm, code: e.target.value.toUpperCase() })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md font-mono"
                    />
                  </label>
                  <label className="block col-span-2">
                    <span className="text-[#526056] block mb-1">Tiêu đề</span>
                    <input
                      required
                      value={accForm.title}
                      onChange={(e) => setAccForm({ ...accForm, title: e.target.value })}
                      placeholder="Acc Kho Trống 2.000 Barn"
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md"
                    />
                  </label>
                  <label className="block">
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
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md"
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
                      type="number"
                      value={accForm.level}
                      onChange={(e) => setAccForm({ ...accForm, level: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Kho Barn</span>
                    <input
                      type="number"
                      value={accForm.barn}
                      onChange={(e) => setAccForm({ ...accForm, barn: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Kho Silo</span>
                    <input
                      type="number"
                      value={accForm.silo}
                      onChange={(e) => setAccForm({ ...accForm, silo: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Giá (VNĐ)</span>
                    <input
                      type="number"
                      value={accForm.price}
                      onChange={(e) => setAccForm({ ...accForm, price: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Vàng</span>
                    <input
                      type="number"
                      value={accForm.coins}
                      onChange={(e) => setAccForm({ ...accForm, coins: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Kim cương</span>
                    <input
                      type="number"
                      value={accForm.diamonds}
                      onChange={(e) => setAccForm({ ...accForm, diamonds: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Mở đất (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={accForm.landExpanded}
                      onChange={(e) => setAccForm({ ...accForm, landExpanded: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Thị trấn LV</span>
                    <input
                      type="number"
                      value={accForm.townLevel}
                      onChange={(e) => setAccForm({ ...accForm, townLevel: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Giảm giá (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={accForm.discountPercent}
                      onChange={(e) =>
                        setAccForm({
                          ...accForm,
                          discountPercent: Math.max(0, Math.min(90, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md font-mono"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Số farm hiện có</span>
                    <input
                      type="number"
                      min={0}
                      max={999}
                      value={accForm.stockCount}
                      onChange={(e) =>
                        setAccForm({
                          ...accForm,
                          stockCount: Math.max(0, Math.min(999, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md font-mono"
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
                  <label className="block col-span-2 sm:col-span-4">
                    <span className="text-[#526056] block mb-1">Thông tin Farm (cách nhau bằng dấu ·)</span>
                    <input
                      value={accForm.farmInfo}
                      onChange={(e) => setAccForm({ ...accForm, farmInfo: e.target.value })}
                      placeholder={DEFAULT_FARM_INFO}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md"
                    />
                  </label>
                  <label className="block col-span-2 sm:col-span-4">
                    <span className="text-[#526056] block mb-1">Mô tả nổi bật</span>
                    <input
                      value={accForm.highlights}
                      onChange={(e) => setAccForm({ ...accForm, highlights: e.target.value })}
                      placeholder="Kho trống sạch đồ / full vật liệu, sạch liên kết..."
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md"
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

              <div className="overflow-x-auto border border-[#E2E6DF] rounded-xl">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F7F8F5] text-xs text-[#526056] border-b border-[#E2E6DF]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Mã</th>
                      <th className="py-3 px-4 font-semibold">Tiêu đề</th>
                      <th className="py-3 px-4 font-semibold">Level / Kho</th>
                      <th className="py-3 px-4 font-semibold">Giá / Giảm %</th>
                      <th className="py-3 px-4 font-semibold">SL Farm</th>
                      <th className="py-3 px-4 font-semibold">Trạng thái &amp; Bảo hành</th>
                      <th className="py-3 px-4 font-semibold text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFF2EC]">
                    {accounts.map((acc) => {
                      const pct = Math.max(0, Math.min(90, Math.round(acc.discountPercent ?? 0)));
                      const finalPrice = getDiscountedPrice(acc.price, pct);
                      const stock = acc.stockCount ?? 1;
                      const isInStock = acc.status === 'available' && stock > 0;
                      return (
                      <tr key={acc.id}>
                        <td className="py-3 px-4 font-mono text-xs font-semibold">{acc.code}</td>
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
                          <p className="font-semibold text-[#18241C]">{formatVND(finalPrice)}</p>
                          {pct > 0 && (
                            <p className="text-[11px] text-[#B42318]">
                              -{pct}% <span className="line-through text-[#78857C]">{formatVND(acc.price)}</span>
                            </p>
                          )}
                          {acc.source === 'firestore' && (
                            <div className="inline-flex items-center gap-1 mt-1">
                              <span className="text-[10px] text-[#526056]">Giảm:</span>
                              <input
                                type="number"
                                min={0}
                                max={90}
                                defaultValue={pct}
                                key={`${acc.id}-disc-${pct}`}
                                onBlur={async (e) => {
                                  const nextPct = Math.max(0, Math.min(90, Math.round(Number(e.target.value) || 0)));
                                  if (nextPct === pct) return;
                                  await updateAccountQuickFields(acc.id, { discountPercent: nextPct });
                                  await onRefreshCatalog();
                                  flashNotice(`Đã cập nhật giảm giá ${acc.code}: ${nextPct}%`);
                                }}
                                aria-label={`Giảm giá % ${acc.code}`}
                                className="w-12 px-1 py-0.5 text-[11px] border border-[#E2E6DF] rounded bg-white text-center"
                              />
                              <span className="text-[10px] text-[#526056]">%</span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums">
                          {acc.source === 'firestore' ? (
                            <div className="inline-flex items-center gap-1">
                              <input
                                type="number"
                                min={0}
                                max={999}
                                defaultValue={stock}
                                key={`${acc.id}-stock-${stock}`}
                                onBlur={async (e) => {
                                  const nextStock = Math.max(0, Math.min(999, Number(e.target.value) || 0));
                                  if (nextStock === stock) return;
                                  await updateAccountQuickFields(acc.id, { stockCount: nextStock });
                                  await onRefreshCatalog();
                                  flashNotice(`Đã cập nhật số farm ${acc.code}: ${nextStock}`);
                                }}
                                aria-label={`Số farm ${acc.code}`}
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
          )}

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
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Mã gói</span>
                    <input
                      required
                      value={svcForm.code}
                      onChange={(e) => setSvcForm({ ...svcForm, code: e.target.value.toUpperCase() })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md font-mono"
                    />
                  </label>
                  <label className="block col-span-2">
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
                      value={svcForm.category}
                      onChange={(e) => setSvcForm({ ...svcForm, category: e.target.value as ServiceCategory })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md"
                    >
                      <option value="barn">Nâng kho Barn</option>
                      <option value="silo">Nâng kho Silo</option>
                      <option value="combo_kho">Combo kho</option>
                      <option value="land">Mở đất</option>
                      <option value="food">Food lộn xộn</option>
                      <option value="coin">Coin (Xu)</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Giá gốc (VNĐ)</span>
                    <input
                      type="number"
                      value={svcForm.price}
                      onChange={(e) => setSvcForm({ ...svcForm, price: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md font-price"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[#526056] block mb-1">Giảm giá (%)</span>
                    <input
                      type="number"
                      min={0}
                      max={90}
                      value={svcForm.discountPercent}
                      onChange={(e) =>
                        setSvcForm({
                          ...svcForm,
                          discountPercent: Math.max(0, Math.min(90, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-full px-2.5 py-1.5 bg-white border border-[#E2E6DF] rounded-md font-price"
                    />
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
                    <div className="w-20 h-16 rounded-md overflow-hidden border border-[#E2E6DF] bg-[#F7F8F5] shrink-0 flex items-center justify-center">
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
                    <span className="text-[#526056] block mb-1">Điều kiện / Vật liệu</span>
                    <input
                      value={svcForm.materialsSummary}
                      onChange={(e) => setSvcForm({ ...svcForm, materialsSummary: e.target.value })}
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

              <div className="overflow-x-auto border border-[#E2E6DF] rounded-xl">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#F7F8F5] text-xs text-[#526056] border-b border-[#E2E6DF]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Mã</th>
                      <th className="py-3 px-4 font-semibold">Gói dịch vụ</th>
                      <th className="py-3 px-4 font-semibold">Giá / Giảm %</th>
                      <th className="py-3 px-4 font-semibold">Kho hàng</th>
                      <th className="py-3 px-4 font-semibold text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFF2EC]">
                    {services.map((svc) => {
                      const inStock = svc.inStock !== false;
                      const pct = Math.max(0, Math.min(90, Math.round(svc.discountPercent ?? 0)));
                      const discounted = getDiscountedPrice(svc.price, pct);
                      return (
                        <tr key={svc.id}>
                          <td className="py-3 px-4 font-mono text-xs font-semibold">{svc.code}</td>
                          <td className="py-3 px-4">
                            <p className="font-medium text-[#18241C]">{svc.title}</p>
                            <p className="text-xs text-[#526056]">
                              {getServiceCategoryLabel(svc.category)} · {svc.unitLabel}
                            </p>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-price text-xs font-bold text-[#C2410C] tabular-nums">
                                {formatVND(discounted)}
                              </span>
                              {pct > 0 && (
                                <span className="font-price text-[11px] text-[#78857C] line-through tabular-nums">
                                  {formatVND(svc.price)}
                                </span>
                              )}
                              <label className="inline-flex items-center gap-1 text-[11px] text-[#526056]">
                                <span>-</span>
                                <input
                                  type="number"
                                  min={0}
                                  max={90}
                                  defaultValue={pct}
                                  onBlur={async (e) => {
                                    const nextPct = Math.max(0, Math.min(90, Number(e.target.value) || 0));
                                    if (nextPct === pct) return;
                                    try {
                                      if (svc.source === 'firestore') {
                                        await updateServiceQuickFields(svc.id, { discountPercent: nextPct });
                                      } else {
                                        await saveServicePackage({ ...svc, discountPercent: nextPct });
                                      }
                                      await onRefreshCatalog();
                                      flashNotice(`Đã cập nhật giảm giá ${nextPct}% cho ${svc.code}.`);
                                    } catch {
                                      setError('Không thể cập nhật % giảm giá.');
                                    }
                                  }}
                                  className="w-12 rounded border border-[#E2E6DF] bg-[#F7F8F5] px-1.5 py-0.5 font-price text-[11px]"
                                />
                                <span>%</span>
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
                                    `Đã chuyển ${svc.code} sang "${!inStock ? 'Còn hàng' : 'Hết hàng'}".`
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
                                aria-label={`Sửa ${svc.code}`}
                                onClick={() => openEditServiceForm(svc)}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold text-[#1E6B43] hover:bg-[#E8F3EC] cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Sửa chữ/giá</span>
                              </button>
                              {svc.source === 'firestore' && (
                                <button
                                  type="button"
                                  aria-label={`Xoá ${svc.code}`}
                                  onClick={async () => {
                                    await removeServicePackage(svc.id);
                                    await onRefreshCatalog();
                                    flashNotice(`Đã xoá gói ${svc.code}.`);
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
            </div>
          )}

          {/* TOPUPS & WALLETS TAB */}
          {tab === 'topups' && (
            <div className="space-y-8">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#18241C]">
                      Yêu cầu nạp tiền ({topups.length})
                    </h3>
                    <p className="text-xs text-[#526056]">
                      Kiểm tra app VietinBank ({settingsForm.bankAccount || '109889172856'}) khớp số tiền và nội dung chuyển khoản rồi bấm Duyệt.
                    </p>
                  </div>
                </div>

                {loadingTopups ? (
                  <div className="h-24 bg-[#EFF2EC] rounded-xl animate-pulse" />
                ) : topups.length === 0 ? (
                  <p className="py-8 text-center text-sm text-[#526056] bg-[#F7F8F5] rounded-xl border border-[#E2E6DF]">
                    Chưa có lệnh nạp tiền nào từ khách hàng.
                  </p>
                ) : (
                  <ul className="space-y-3">
                    {topups.map((t) => (
                      <li
                        key={t.id}
                        className="p-4 rounded-xl border border-[#E2E6DF] bg-[#F7F8F5]/60 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-[#526056]">
                              <span className="font-mono font-bold text-[#18241C]">
                                #{t.topupCode}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{t.customerName}</span>
                              <span aria-hidden="true">·</span>
                              <span>{t.customerEmail}</span>
                              <span aria-hidden="true">·</span>
                              <span>{formatTimestamp(t.createdAt)}</span>
                            </div>
                            <p className="text-xs text-[#526056] mt-1">
                              Nội dung CK:{' '}
                              <span className="font-mono font-bold text-[#1E6B43]">
                                {t.transferContent}
                              </span>
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="font-mono text-base font-bold text-[#18241C] tabular-nums">
                              +{formatVND(t.amount)}
                            </p>
                            <p
                              className={`text-xs font-semibold ${
                                t.status === 'approved'
                                  ? 'text-[#1E6B43]'
                                  : t.status === 'rejected'
                                  ? 'text-[#B42318]'
                                  : 'text-[#9A660C]'
                              }`}
                            >
                              {getTopupStatusLabel(t.status)}
                            </p>
                          </div>
                        </div>

                        {t.status === 'pending' && (
                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E2E6DF]">
                            <input
                              type="text"
                              maxLength={200}
                              value={topupNotes[t.id] ?? ''}
                              onChange={(e) =>
                                setTopupNotes((prev) => ({ ...prev, [t.id]: e.target.value }))
                              }
                              placeholder="Ghi chú xác nhận (tuỳ chọn)..."
                              className="flex-1 min-w-[200px] px-3 py-1.5 text-xs bg-white border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                            />
                            <button
                              type="button"
                              disabled={processingTopupId === t.id}
                              onClick={() => void handleApproveTopup(t)}
                              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] disabled:opacity-60 cursor-pointer"
                            >
                              Duyệt cộng tiền
                            </button>
                            <button
                              type="button"
                              disabled={processingTopupId === t.id}
                              onClick={() => void handleRejectTopup(t)}
                              className="px-3.5 py-1.5 text-xs font-semibold text-[#B42318] bg-white border border-[#FECDCA] rounded-lg hover:bg-[#FEF3F2] disabled:opacity-60 cursor-pointer"
                            >
                              Từ chối
                            </button>
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <h3 className="text-sm font-bold text-[#18241C] mb-3">
                  Ví khách hàng ({wallets.length})
                </h3>
                {wallets.length === 0 ? (
                  <p className="py-6 text-center text-sm text-[#526056] bg-[#F7F8F5] rounded-xl border border-[#E2E6DF]">
                    Chưa có khách hàng nào kích hoạt ví.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-[#E2E6DF] rounded-xl">
                    <table className="w-full text-left text-sm">
                      <thead className="bg-[#F7F8F5] text-xs text-[#526056] border-b border-[#E2E6DF]">
                        <tr>
                          <th className="py-3 px-4 font-semibold">Khách hàng</th>
                          <th className="py-3 px-4 font-semibold">Số dư</th>
                          <th className="py-3 px-4 font-semibold">Đã nạp / Đã mua</th>
                          <th className="py-3 px-4 font-semibold">Cộng (+) / Trừ (-)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EFF2EC]">
                        {wallets.map((w) => {
                          const draft = adjustDrafts[w.uid] ?? { amount: '', note: '' };
                          return (
                            <tr key={w.uid}>
                              <td className="py-3 px-4">
                                <p className="font-medium text-[#18241C]">{w.displayName}</p>
                                <p className="text-xs text-[#526056]">{w.email}</p>
                              </td>
                              <td className="py-3 px-4 font-mono text-sm font-bold text-[#1E6B43] tabular-nums">
                                {formatVND(w.balance)}
                              </td>
                              <td className="py-3 px-4 font-mono text-xs text-[#526056] tabular-nums">
                                {formatVND(w.totalDeposited)} / {formatVND(w.totalSpent)}
                              </td>
                              <td className="py-3 px-4">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <input
                                    type="number"
                                    placeholder="+50000 / -20000"
                                    value={draft.amount}
                                    onChange={(e) =>
                                      setAdjustDrafts((prev) => ({
                                        ...prev,
                                        [w.uid]: { ...draft, amount: e.target.value },
                                      }))
                                    }
                                    className="w-32 px-2 py-1 font-mono text-xs bg-[#F7F8F5] border border-[#E2E6DF] rounded"
                                  />
                                  <input
                                    type="text"
                                    placeholder="Lý do..."
                                    maxLength={120}
                                    value={draft.note}
                                    onChange={(e) =>
                                      setAdjustDrafts((prev) => ({
                                        ...prev,
                                        [w.uid]: { ...draft, note: e.target.value },
                                      }))
                                    }
                                    className="w-32 px-2 py-1 text-xs bg-[#F7F8F5] border border-[#E2E6DF] rounded"
                                  />
                                  <button
                                    type="button"
                                    disabled={adjustingUid === w.uid}
                                    onClick={() => void handleAdjustWallet(w)}
                                    className="px-2.5 py-1 text-xs font-semibold bg-[#18241C] text-white rounded hover:bg-[#1E6B43] disabled:opacity-60 cursor-pointer"
                                  >
                                    Áp dụng
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SHOP SETTINGS TAB */}
          {tab === 'settings' && (
            <form onSubmit={handleSaveSettings} className="max-w-xl space-y-4 text-sm">
              <p className="text-xs text-[#526056] leading-relaxed">
                Thông tin này sẽ hiển thị trực tiếp trên thanh đầu trang, chân trang và biên lai chuyển khoản của khách.
              </p>

              <div
                className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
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
                    Trạng thái: {settingsForm.isOpen ? 'Đang hoạt động (ON)' : 'Tạm nghỉ (OFF)'}
                  </p>
                  <p className="text-xs text-[#526056] mt-0.5">
                    Bật/tắt để khách hàng biết shop đang online hay nghỉ.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSettingsForm({ ...settingsForm, isOpen: !settingsForm.isOpen })}
                  className={`px-4 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    settingsForm.isOpen
                      ? 'bg-white text-[#912018] border-[#B42318]/30 hover:bg-[#FEE4E2]'
                      : 'bg-[#1E6B43] text-white border-[#1E6B43] hover:bg-[#175535]'
                  }`}
                >
                  {settingsForm.isOpen ? 'Chuyển sang OFF' : 'Chuyển sang ON'}
                </button>
              </div>

              {/* Coin (Xu) Section ON/OFF Switch */}
              <div
                className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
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
                    Mục Coin (Xu): {settingsForm.coinEnabled !== false ? 'Đang mở (ON)' : 'Tạm nghỉ (OFF)'}
                  </p>
                  <p className="text-xs text-[#526056] mt-0.5">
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
                  className={`px-4 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                    settingsForm.coinEnabled !== false
                      ? 'bg-white text-[#912018] border-[#B42318]/30 hover:bg-[#FEE4E2]'
                      : 'bg-[#D97706] text-white border-[#D97706] hover:bg-[#B45309]'
                  }`}
                >
                  {settingsForm.coinEnabled !== false ? 'Tắt mục Xu (OFF)' : 'Bật mục Xu (ON)'}
                </button>
              </div>

              {/* Seasonal Web Decoration Mode */}
              <div className="p-4 rounded-xl border border-[#CBD5E1] bg-gradient-to-br from-white to-[#F8FAFC] space-y-3">
                <div>
                  <p className="text-sm font-bold text-[#18241C] inline-flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-[#0284C7]" />
                    <span>Chế độ trang trí web theo mùa</span>
                  </p>
                  <p className="text-xs text-[#526056] mt-0.5">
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
                            ? 'border-[#18241C] bg-[#18241C] text-white shadow-xs'
                            : 'border-[#E2E6DF] bg-white text-[#18241C] hover:bg-[#F7F8F5]'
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
                    ANNOUNCEMENT_THEMES[settingsForm.announcementColor ?? 'sunset'];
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
                <label className="block">
                  <span className="block text-xs font-semibold text-[#18241C] mb-1.5">Ngân hàng</span>
                  <input
                    required
                    maxLength={60}
                    value={settingsForm.bankName}
                    onChange={(e) => setSettingsForm({ ...settingsForm, bankName: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                  />
                </label>
                <label className="block">
                  <span className="block text-xs font-semibold text-[#18241C] mb-1.5">Số tài khoản</span>
                  <input
                    required
                    maxLength={40}
                    value={settingsForm.bankAccount}
                    onChange={(e) => setSettingsForm({ ...settingsForm, bankAccount: e.target.value })}
                    className="w-full px-3 py-2 font-mono bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                  />
                </label>
                <label className="block sm:col-span-2">
                  <span className="block text-xs font-semibold text-[#18241C] mb-1.5">Chủ tài khoản</span>
                  <input
                    required
                    maxLength={80}
                    value={settingsForm.bankHolder}
                    onChange={(e) => setSettingsForm({ ...settingsForm, bankHolder: e.target.value })}
                    className="w-full px-3 py-2 bg-[#F7F8F5] border border-[#E2E6DF] rounded-lg focus:outline-none focus:border-[#1E6B43]"
                  />
                </label>
              </div>
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1E6B43] rounded-lg hover:bg-[#175535] disabled:opacity-60 cursor-pointer"
                >
                  {savingSettings ? 'Đang lưu...' : 'Lưu thông tin shop'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
