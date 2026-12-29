import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, ClipboardList, Home, Search, Tag, X } from 'lucide-react';
import { AccountDetailModal } from './components/AccountDetailModal';
import { AccountSection } from './components/AccountSection';
import { AdminPanel } from './components/AdminPanel';
import { AuthModal } from './components/AuthModal';
import { CartDrawer } from './components/CartDrawer';
import { CoinSection } from './components/CoinSection';
import { DirectContactModal, type DirectContactItem } from './components/DirectContactModal';
import { EmptyBarnDepositModal } from './components/EmptyBarnDepositModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FloatingContact } from './components/FloatingContact';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { OrderLookupModal } from './components/OrderLookupModal';
import { OrdersPanel } from './components/OrdersPanel';
import { SafeImage } from './components/SafeImage';
import { ServiceSection } from './components/ServiceSection';
import { FoodAndMaterialsSections } from './components/FoodAndMaterialsSections';
import { SeasonalOverlay } from './components/SeasonalOverlay';
import { UpgradeGuideModal, UPGRADE_GUIDE_STORAGE_KEY } from './components/UpgradeGuideModal';
import { WalletModal } from './components/WalletModal';
import { WelcomeNoticeModal } from './components/WelcomeNoticeModal';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeLanguageProvider, useThemeLanguage } from './contexts/ThemeLanguageContext';
import { TEMPLATE_ACCOUNTS, TEMPLATE_SERVICES } from './data/catalog';
import {
  fetchAccounts,
  fetchMyOrders,
  fetchMyWallet,
  fetchServicePackages,
  fetchShopSettings,
  fetchSiteImages,
  saveShopSettings,
  subscribeAllChatThreadsForAdmin,
  subscribeAllOrdersForAdmin,
  subscribeMyOrders,
} from './lib/firestoreStore';
import {
  addDays,
  DEFAULT_ANNOUNCEMENT_TEXT,
  extractOrderSchedule,
  formatNumber,
  getAccountImage,
  getDiscountedPrice,
  getOrderStatusLabel,
  getServiceCategoryLabel,
  getServiceDurationDays,
  getServiceImage,
  getTierLabel,
  getVietnamToday,
  isDirectContactServiceCategory,
  isOrderExpiringSoon,
  isUpgradeOrderPaymentConfirmed,
  resolveAccountWarranty,
  SHOP_CONTACT,
  toVietnamDateKey,
  formatVND,
} from './lib/format';
import type {
  AnnouncementColor,
  CartItem,
  HayDayAccount,
  OrderRecord,
  ServiceCategory,
  ServicePackage,
  ShopSettings,
  SiteImageMap,
  WalletProfile,
} from './types/store';

function Storefront() {
  const { user, authReady, isAdmin } = useAuth();
  const { t } = useThemeLanguage();

  const [accounts, setAccounts] = useState<HayDayAccount[]>(TEMPLATE_ACCOUNTS);
  const [services, setServices] = useState<ServicePackage[]>(TEMPLATE_SERVICES);
  const [shopSettings, setShopSettings] = useState<ShopSettings>(SHOP_CONTACT);
  const [siteImages, setSiteImages] = useState<SiteImageMap>({});
  const [usingTemplateCatalog, setUsingTemplateCatalog] = useState(true);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedAccount, setSelectedAccount] = useState<HayDayAccount | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [ordersInitialTab, setOrdersInitialTab] = useState<'all' | 'renewals'>('all');
  const [prefillFarmTag, setPrefillFarmTag] = useState<string | undefined>(undefined);
  const [walletOpen, setWalletOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [wallet, setWallet] = useState<WalletProfile | null>(null);
  const [myOrders, setMyOrders] = useState<OrderRecord[]>([]);
  const [directContactItem, setDirectContactItem] = useState<DirectContactItem | null>(null);
  const [depositAccount, setDepositAccount] = useState<HayDayAccount | null>(null);
  const [adminPendingOrderCount, setAdminPendingOrderCount] = useState(0);
  const [adminUnreadChatCount, setAdminUnreadChatCount] = useState(0);
  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupInitialCode, setLookupInitialCode] = useState('');
  const [upgradeGuideOpen, setUpgradeGuideOpen] = useState(false);
  const [togglingShopStatus, setTogglingShopStatus] = useState(false);
  const [togglingCoinStatus, setTogglingCoinStatus] = useState(false);
  const [serviceCategory, setServiceCategory] = useState<'all' | ServiceCategory>('all');
  const [pageTab, setPageTab] = useState<
    'all' | 'acc_kho' | 'services' | 'food_materials' | 'coin'
  >('all');
  const [accKhoSubTab, setAccKhoSubTab] = useState<'kho_trong' | 'kho_co_do'>('kho_trong');
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInitialTab, setChatInitialTab] = useState<'chat' | 'links'>('chat');
  const [toast, setToast] = useState<string | null>(null);
  const [orderAlerts, setOrderAlerts] = useState<
    Array<{ id: string; orderCode: string; message: string }>
  >([]);
  const [dismissedExpiryAlert, setDismissedExpiryAlert] = useState(false);
  const prevOrdersRef = useRef<Map<string, OrderRecord> | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2800);
  }, []);

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const [liveAccs, liveSvcs, liveSettings, liveImages] = await Promise.all([
        fetchAccounts(),
        fetchServicePackages(),
        fetchShopSettings(),
        fetchSiteImages().catch(() => ({} as SiteImageMap)),
      ]);
      setSiteImages(liveImages);
      if (liveSettings) {
        setShopSettings({
          ...liveSettings,
          bankName:
            !liveSettings.bankName || /mb\s*bank/i.test(liveSettings.bankName)
              ? SHOP_CONTACT.bankName
              : liveSettings.bankName,
          bankAccount:
            !liveSettings.bankAccount ||
            liveSettings.bankAccount === '0912486739' ||
            liveSettings.bankAccount === '0977157644'
              ? SHOP_CONTACT.bankAccount
              : liveSettings.bankAccount,
          bankHolder:
            !liveSettings.bankHolder ||
            liveSettings.bankHolder === 'SHOP KHANG HAYDAY' ||
            liveSettings.bankHolder === 'NGUYEN KHANG'
              ? SHOP_CONTACT.bankHolder
              : liveSettings.bankHolder,
          announcementText:
            typeof liveSettings.announcementText === 'string' &&
            liveSettings.announcementText.trim()
              ? liveSettings.announcementText
              : DEFAULT_ANNOUNCEMENT_TEXT,
          announcementEnabled:
            typeof liveSettings.announcementEnabled === 'boolean'
              ? liveSettings.announcementEnabled
              : true,
          announcementColor: liveSettings.announcementColor ?? 'sunset',
          coinEnabled:
            typeof liveSettings.coinEnabled === 'boolean' ? liveSettings.coinEnabled : true,
          walletPaymentEnabled:
            typeof liveSettings.walletPaymentEnabled === 'boolean'
              ? liveSettings.walletPaymentEnabled
              : true,
          minTopupAmount:
            typeof liveSettings.minTopupAmount === 'number' && liveSettings.minTopupAmount >= 1000
              ? liveSettings.minTopupAmount
              : 2000,
          seasonTheme: liveSettings.seasonTheme ?? 'default',
        });
      }
      if (liveAccs.length > 0 || liveSvcs.length > 0) {
        if (liveAccs.length > 0) {
          const hasStocked = liveAccs.some((a) => a.code === 'KHO-D02');
          const hasNewEmpty = liveAccs.some((a) => a.code === 'KHO-K02');
          if (hasStocked && hasNewEmpty) {
            setAccounts(liveAccs);
          } else {
            const stockedList = hasStocked
              ? liveAccs.filter((a) => a.tier !== 'kho_trong')
              : TEMPLATE_ACCOUNTS.filter((a) => a.tier !== 'kho_trong');
            const emptyList = hasNewEmpty
              ? liveAccs.filter((a) => a.tier === 'kho_trong')
              : TEMPLATE_ACCOUNTS.filter((a) => a.tier === 'kho_trong');
            setAccounts([...stockedList, ...emptyList]);
          }
        } else {
          setAccounts(TEMPLATE_ACCOUNTS);
        }
        if (liveSvcs.length > 0) {
          const hasDurationPlans = liveSvcs.some(
            (s) => s.category !== 'food' && getServiceDurationDays(s.code, s.unitLabel) !== null
          );
          if (hasDurationPlans) {
            const existingCodes = new Set(liveSvcs.map((s) => s.code.toUpperCase()));
            const missingCoin = TEMPLATE_SERVICES.filter(
              (s) => s.category === 'coin' && !existingCodes.has(s.code.toUpperCase())
            );
            const missingNewFood = TEMPLATE_SERVICES.filter(
              (s) =>
                (s.code === 'FOOD-ICE-100' || s.code === 'FOOD-RING-100') &&
                !existingCodes.has(s.code.toUpperCase())
            );
            setServices([...liveSvcs, ...missingCoin, ...missingNewFood]);
          } else {
            const liveFood = liveSvcs.filter((s) => s.category === 'food');
            const newUpgradePlans = TEMPLATE_SERVICES.filter((s) => s.category !== 'food');
            setServices(
              liveFood.length > 0
                ? [...newUpgradePlans, ...liveFood]
                : TEMPLATE_SERVICES
            );
          }
        } else {
          setServices(TEMPLATE_SERVICES);
        }
        setUsingTemplateCatalog(
          liveAccs.length === 0 ||
            liveSvcs.length === 0 ||
            !liveAccs.some((a) => a.code === 'KHO-D02') ||
            !liveAccs.some((a) => a.code === 'KHO-K02')
        );
      } else {
        setAccounts(TEMPLATE_ACCOUNTS);
        setServices(TEMPLATE_SERVICES);
        setUsingTemplateCatalog(true);
      }
    } catch {
      setAccounts(TEMPLATE_ACCOUNTS);
      setServices(TEMPLATE_SERVICES);
      setUsingTemplateCatalog(true);
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    if (!authReady) return;
    if (!user || !user.emailVerified) {
      setWallet(null);
      setMyOrders([]);
      prevOrdersRef.current = null;
      return;
    }
    let active = true;
    fetchMyWallet(user.uid)
      .then((profile) => {
        if (active) setWallet(profile);
      })
      .catch(() => {
        if (active) setWallet(null);
      });
    const unsubOrders = subscribeMyOrders(
      user.uid,
      (orders) => {
        if (!active) return;
        const prevMap = prevOrdersRef.current;
        if (prevMap) {
          const newAlerts: Array<{ id: string; orderCode: string; message: string }> = [];
          for (const o of orders) {
            const prev = prevMap.get(o.id);
            if (!prev) continue;
            const changes: string[] = [];
            if (prev.status !== o.status) {
              changes.push(
                o.isEmptyBarnOrder && o.status === 'completed'
                  ? 'Đã giao acc!'
                  : `Trạng thái: ${getOrderStatusLabel(o.status)}`
              );
            }
            if (o.isEmptyBarnOrder && prev.emptyBarnStage !== o.emptyBarnStage) {
              if (o.emptyBarnStage === 'account_ready') {
                changes.push('Đã có acc! Liên hệ Zalo/FB nhận acc (chuẩn bị sẵn Gmail).');
              } else if (o.emptyBarnStage === 'delivered' && prev.status === o.status) {
                changes.push('Đã giao acc!');
              }
            }
            if (!prev.paymentConfirmedByAdmin && o.paymentConfirmedByAdmin) {
              changes.push('Admin đã xác nhận thanh toán!');
            }
            if (
              !o.isEmptyBarnOrder &&
              (prev.friendRequestLevel !== o.friendRequestLevel ||
                (!prev.friendRequestSent && o.friendRequestSent) ||
                (!prev.friendRequestUpdated && o.friendRequestUpdated))
            ) {
              changes.push(
                o.friendRequestUpdated
                  ? `Shop gửi kết bạn mới${o.friendRequestLevel ? ` (Lv${o.friendRequestLevel})` : ''}!`
                  : `Shop đã gửi kết bạn${o.friendRequestLevel ? ` (Lv${o.friendRequestLevel})` : ''}!`
              );
            }
            if (!o.isEmptyBarnOrder && !prev.itemsListed && o.itemsListed) {
              changes.push(
                o.listingDateText
                  ? `Đã treo đồ ngày ${o.listingDateText}!`
                  : 'Shop đã treo đồ xong!'
              );
            }
            if (changes.length > 0) {
              newAlerts.push({
                id: `${o.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                orderCode: o.orderCode,
                message: changes.join(' · '),
              });
            }
          }
          if (newAlerts.length > 0) {
            setOrderAlerts((curr) => [...newAlerts, ...curr].slice(0, 3));
          }
        }
        const nextMap = new Map<string, OrderRecord>();
        for (const o of orders) nextMap.set(o.id, o);
        prevOrdersRef.current = nextMap;
        setMyOrders(orders);
      },
      () => {
        if (active) setMyOrders([]);
      }
    );
    return () => {
      active = false;
      unsubOrders();
    };
  }, [authReady, user]);

  // Live red notification badge for admin (orders needing action + unread customer messages)
  useEffect(() => {
    if (!authReady || !isAdmin) {
      setAdminPendingOrderCount(0);
      setAdminUnreadChatCount(0);
      return;
    }
    const unsubAdminOrders = subscribeAllOrdersForAdmin(
      (list) => {
        const count = list.filter((o) => {
          if (o.status === 'cancelled') return false;
          if (o.status === 'completed') return false;
          if (o.isEmptyBarnOrder) return true;
          if (o.status === 'pending') return true;
          if (o.friendMissingReported || o.itemMissingReported) return true;
          if (
            (o.orderType === 'service' || o.orderType === 'mixed') &&
            !isUpgradeOrderPaymentConfirmed(o)
          ) {
            return true;
          }
          return false;
        }).length;
        setAdminPendingOrderCount(count);
      },
      () => {
        // Silent while initializing
      }
    );
    const unsubAdminChats = subscribeAllChatThreadsForAdmin(
      (threads) => {
        const total = threads.reduce((sum, th) => sum + (th.unreadForAdmin || 0), 0);
        setAdminUnreadChatCount(total);
      },
      () => {
        // Silent while initializing
      }
    );
    return () => {
      unsubAdminOrders();
      unsubAdminChats();
    };
  }, [authReady, isAdmin]);

  const expiringOrders = useMemo(() => {
    return myOrders
      .filter((order) => order.status !== 'cancelled' && isUpgradeOrderPaymentConfirmed(order))
      .map((order) => ({ order, schedule: extractOrderSchedule(order) }))
      .filter((entry) => isOrderExpiringSoon(entry.schedule));
  }, [myOrders]);

  const discountedHighlights = useMemo(() => {
    const accDeals = accounts
      .filter((a) => a.status === 'available' && (a.discountPercent ?? 0) > 0)
      .map((a) => ({
        key: `acc-${a.id}`,
        code: a.code,
        title: a.title,
        subtitle: `LV ${a.level} · Barn ${formatNumber(a.barn)} / Silo ${formatNumber(a.silo)}`,
        categoryLabel: getTierLabel(a.tier),
        image: getAccountImage(a.imageKey, a.imageUrls?.[0] || a.imageUrl, siteImages),
        discount: Math.round(a.discountPercent ?? 0),
        originalPrice: a.price,
        price: getDiscountedPrice(a.price, a.discountPercent),
        section: 'accounts' as const,
        account: a,
      }));
    const seenSvcCodes = new Set<string>();
    const svcDeals = services
      .filter((s) => {
        if (!s.active || s.inStock === false || (s.discountPercent ?? 0) <= 0) return false;
        const codeKey = (s.code || s.title).trim().toUpperCase();
        if (seenSvcCodes.has(codeKey)) return false;
        seenSvcCodes.add(codeKey);
        return true;
      })
      .map((s) => ({
        key: `svc-${s.id}`,
        code: s.code,
        title: s.title,
        subtitle: s.unitLabel || s.etaText || s.description,
        categoryLabel: getServiceCategoryLabel(s.category),
        image: getServiceImage(s.category, siteImages, s),
        discount: Math.round(s.discountPercent ?? 0),
        originalPrice: s.price,
        price: getDiscountedPrice(s.price, s.discountPercent),
        section:
          s.category === 'food'
            ? ('food-section' as const)
            : s.category === 'coin'
            ? ('coin-section' as const)
            : ('services' as const),
        account: null as HayDayAccount | null,
      }));
    return [...accDeals, ...svcDeals].sort((a, b) => b.discount - a.discount).slice(0, 8);
  }, [accounts, services, siteImages]);

  const handleToggleShopOpen = async () => {
    if (!isAdmin) return;
    const next: ShopSettings = { ...shopSettings, isOpen: !shopSettings.isOpen };
    setTogglingShopStatus(true);
    try {
      await saveShopSettings(next);
      setShopSettings(next);
      showToast(next.isOpen ? 'Đã bật trạng thái: Đang hoạt động (ON)' : 'Đã chuyển trạng thái: Tạm nghỉ (OFF)');
    } catch {
      showToast('Không thể cập nhật trạng thái hoạt động lúc này');
    } finally {
      setTogglingShopStatus(false);
    }
  };

  const handleSaveAnnouncement = async (patch: {
    announcementText: string;
    announcementEnabled: boolean;
    announcementColor: AnnouncementColor;
  }) => {
    if (!isAdmin) return;
    const next: ShopSettings = {
      ...shopSettings,
      announcementText: patch.announcementText.trim() || DEFAULT_ANNOUNCEMENT_TEXT,
      announcementEnabled: patch.announcementEnabled,
      announcementColor: patch.announcementColor,
    };
    setTogglingShopStatus(true);
    try {
      await saveShopSettings(next);
      setShopSettings(next);
      showToast(
        patch.announcementEnabled
          ? 'Đã cập nhật thông báo chữ chạy!'
          : 'Đã tạm ẩn thông báo chữ chạy'
      );
    } catch {
      showToast('Không thể lưu thông báo lúc này');
    } finally {
      setTogglingShopStatus(false);
    }
  };

  const handleToggleCoinEnabled = async () => {
    if (!isAdmin) return;
    const nextEnabled = shopSettings.coinEnabled === false;
    const next: ShopSettings = { ...shopSettings, coinEnabled: nextEnabled };
    setTogglingCoinStatus(true);
    try {
      await saveShopSettings(next);
      setShopSettings(next);
      showToast(
        nextEnabled
          ? 'Đã bật mục Coin (Xu) (ON)'
          : 'Đã tắt mục Coin (Xu) (OFF)'
      );
    } catch {
      showToast('Không thể cập nhật trạng thái mục Coin (Xu) lúc này');
    } finally {
      setTogglingCoinStatus(false);
    }
  };

  const availableAccountCount = useMemo(
    () => accounts.filter((a) => a.status === 'available').length,
    [accounts]
  );

  const cartCount = useMemo(() => cart.reduce((sum, i) => sum + i.quantity, 0), [cart]);

  const handleAddAccount = (account: HayDayAccount) => {
    if (!shopSettings.isOpen) {
      showToast('Shop đang tạm nghỉ (OFF) — tạm ngừng mua hàng và nạp tiền. Bạn vẫn xem được các đơn đã mua.');
      return;
    }
    const stock = account.stockCount ?? 1;
    if (account.status !== 'available' || stock <= 0) return;
    if (account.tier === 'kho_trong') {
      setDepositAccount(account);
      return;
    }
    const finalPrice = getDiscountedPrice(account.price, account.discountPercent);
    const warranty = resolveAccountWarranty(account);
    setDirectContactItem({
      title: account.title,
      code: account.code,
      categoryLabel: getTierLabel(account.tier),
      price: finalPrice,
      detailLine: `LV ${account.level} · Barn ${account.barn} / Silo ${account.silo} · ${warranty.lockLabel}`,
      extraNote:
        'Không cần thanh toán trên web, shop tư vấn và bàn giao qua Zalo / Facebook.',
    });
  };

  const handleAddService = (pkg: ServicePackage, quantity: number) => {
    if (!shopSettings.isOpen) {
      showToast('Shop đang tạm nghỉ (OFF) — tạm ngừng mua hàng và nạp tiền. Bạn vẫn xem được các đơn đã mua.');
      return;
    }
    if (pkg.inStock === false) {
      showToast('Gói này hiện đang hết hàng');
      return;
    }
    const qtyToAdd = Math.max(1, Math.min(20, quantity));
    const unitPrice = getDiscountedPrice(pkg.price, pkg.discountPercent);
    if (isDirectContactServiceCategory(pkg.category)) {
      setDirectContactItem({
        title: `${pkg.title} (SL: ${qtyToAdd})`,
        code: pkg.code,
        categoryLabel: getServiceCategoryLabel(pkg.category),
        price: unitPrice * qtyToAdd,
        detailLine: pkg.materialsSummary || pkg.description,
        extraNote:
          pkg.category === 'coin'
            ? 'Yêu cầu Barn trống 500+. Không đăng báo, không nghỉ giữa chừng.'
            : 'Mua trực tiếp qua Zalo / Facebook, không cần thanh toán trên web.',
      });
      return;
    }
    try {
      if (window.localStorage.getItem(UPGRADE_GUIDE_STORAGE_KEY) !== '1') {
        setUpgradeGuideOpen(true);
      }
    } catch {
      // Ignore storage access errors
    }
    const durationDays = getServiceDurationDays(pkg.code, pkg.unitLabel) ?? undefined;
    setCart((prev) => {
      const existing = prev.find((i) => i.id === pkg.id && !i.renewalFromOrderCode);
      if (existing) {
        return prev.map((i) =>
          i.id === pkg.id && !i.renewalFromOrderCode
            ? { ...i, quantity: Math.min(20, i.quantity + qtyToAdd), price: unitPrice }
            : i
        );
      }
      return [
        ...prev,
        {
          id: pkg.id,
          kind: 'service',
          code: pkg.code,
          title: pkg.title,
          unitLabel: pkg.unitLabel,
          price: unitPrice,
          quantity: qtyToAdd,
          serviceCategory: pkg.category,
          durationDays,
        },
      ];
    });
    showToast(`Đã thêm ${qtyToAdd}× ${pkg.code} vào giỏ Nâng kho - Mở đất`);
  };

  const handleRenewOrder = (order: OrderRecord) => {
    if (!shopSettings.isOpen) {
      showToast('Shop đang tạm nghỉ (OFF) — tạm ngừng gia hạn và nạp tiền mới.');
      return;
    }
    const schedule = extractOrderSchedule(order);
    if (!schedule) return;
    const today = getVietnamToday();
    const startBase = schedule.endDate >= today ? addDays(schedule.endDate, 1) : today;
    const startDateIso = toVietnamDateKey(startBase);

    const matchedItems: CartItem[] = [];
    for (const sc of schedule.serviceCodes) {
      const pkg =
        services.find((s) => s.code.toUpperCase() === sc.code) ??
        TEMPLATE_SERVICES.find((s) => s.code.toUpperCase() === sc.code);
      if (!pkg) continue;
      matchedItems.push({
        id: `renew-${order.orderCode}-${pkg.id}`,
        kind: 'service',
        code: pkg.code,
        title: pkg.title,
        unitLabel: pkg.unitLabel,
        price: pkg.price,
        quantity: Math.min(20, sc.qty),
        serviceCategory: pkg.category,
        durationDays: getServiceDurationDays(pkg.code, pkg.unitLabel) ?? sc.days,
        startDateIso,
        renewalFromOrderCode: order.orderCode,
      });
    }

    if (matchedItems.length === 0) {
      const fallbackPkg =
        services.find((s) => s.code === 'BARN-30D') ?? TEMPLATE_SERVICES[1];
      matchedItems.push({
        id: `renew-${order.orderCode}-${fallbackPkg.id}`,
        kind: 'service',
        code: fallbackPkg.code,
        title: fallbackPkg.title,
        unitLabel: fallbackPkg.unitLabel,
        price: fallbackPkg.price,
        quantity: 1,
        serviceCategory: fallbackPkg.category,
        durationDays: getServiceDurationDays(fallbackPkg.code, fallbackPkg.unitLabel) ?? 30,
        startDateIso,
        renewalFromOrderCode: order.orderCode,
      });
    }

    setCart(matchedItems);
    if (order.farmTag) setPrefillFarmTag(order.farmTag);
    setOrdersOpen(false);
    setCartOpen(true);
    showToast(`Đã chuẩn bị gia hạn đơn #${order.orderCode}`);
  };

  const handleUpdateQty = (id: string, nextQty: number) => {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((i) => i.id !== id));
      return;
    }
    setCart((prev) =>
      prev.map((i) => (i.id === id ? { ...i, quantity: Math.min(20, nextQty) } : i))
    );
  };

  const handleRemoveItem = (id: string) => {
    setCart((prev) => prev.filter((i) => i.id !== id));
  };

  const handleUpdateItemTag = (id: string, nextTag: string) => {
    setCart((prev) =>
      prev.map((i) => (i.id === id ? { ...i, farmTag: nextTag } : i))
    );
  };

  const scrollToSection = (sectionId: string) => {
    if (sectionId === 'top') {
      setPageTab('all');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setPageTab('all');
    window.setTimeout(() => {
      const el = document.getElementById(sectionId);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip flex flex-col bg-transparent text-[#18241C] relative">
      <SeasonalOverlay theme={shopSettings.seasonTheme ?? 'default'} />
      <Header
        brand={shopSettings.brand}
        cartCount={cartCount}
        isAdmin={isAdmin}
        adminBadgeCount={adminPendingOrderCount + adminUnreadChatCount}
        isSignedIn={Boolean(user)}
        walletBalance={wallet?.balance ?? 0}
        showBackHome={pageTab !== 'all'}
        onOpenCart={() => setCartOpen(true)}
        onOpenOrders={() => {
          setOrdersInitialTab('all');
          setOrdersOpen(true);
        }}
        onOpenLookup={() => {
          setLookupInitialCode('');
          setLookupOpen(true);
        }}
        onOpenWallet={() => setWalletOpen(true)}
        onOpenAdmin={() => setAdminOpen(true)}
        onNavigateSection={scrollToSection}
      />

      <main className="flex-1 w-full max-w-full min-w-0">
        <HeroSection
          shopSettings={shopSettings}
          availableAccountCount={availableAccountCount}
          isAdmin={isAdmin}
          togglingStatus={togglingShopStatus}
          savingAnnouncement={togglingShopStatus}
          onToggleShopOpen={() => void handleToggleShopOpen()}
          onSaveAnnouncement={handleSaveAnnouncement}
          onExploreAccounts={() => scrollToSection('accounts')}
          onJumpToCalculator={() => scrollToSection('calculator')}
        />

        {/* On-page quick category switcher */}
        <div
          aria-label={t('Chọn nhanh danh mục', 'Quick category switcher')}
          className="sticky top-[68px] z-30 bg-gradient-to-r from-[#FFFDF2]/92 via-white/92 to-[#F0F9FF]/92 backdrop-blur-md border-y border-[#CDE0D3] shadow-[0_6px_22px_-14px_rgba(30,107,67,0.35)]"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex items-center gap-2 overflow-x-auto">
            {(
              [
                {
                  value: 'all',
                  label: t('Tất cả', 'All'),
                  activeClass: 'bg-gradient-to-r from-[#1E6B43] to-[#0D9488] text-white border-transparent shadow-sm',
                  idleClass: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0] hover:bg-[#D1FAE5]',
                },
                {
                  value: 'acc_kho',
                  label: t('Acc Kho', 'Storage Accounts'),
                  activeClass: 'bg-gradient-to-r from-[#EA580C] to-[#E11D48] text-white border-transparent shadow-sm',
                  idleClass: 'bg-[#FFF7ED] text-[#9A3412] border-[#FED7AA] hover:bg-[#FFEDD5]',
                },
                {
                  value: 'services',
                  label: t('Nâng Kho - Mở đất', 'Upgrades & Land'),
                  activeClass: 'bg-gradient-to-r from-[#0284C7] to-[#4F46E5] text-white border-transparent shadow-sm',
                  idleClass: 'bg-[#F0F9FF] text-[#075985] border-[#BAE6FD] hover:bg-[#E0F2FE]',
                },
                {
                  value: 'food_materials',
                  label: t('Food - Nguyên Liệu', 'Food & Materials'),
                  activeClass: 'bg-gradient-to-r from-[#16A34A] to-[#059669] text-white border-transparent shadow-sm',
                  idleClass: 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0] hover:bg-[#DCFCE7]',
                },
                {
                  value: 'coin',
                  label:
                    shopSettings.coinEnabled === false
                      ? t('Coin (Xu) · OFF', 'Coins · OFF')
                      : t('Coin (Xu)', 'Coins'),
                  activeClass: 'bg-gradient-to-r from-[#CA8A04] to-[#EA580C] text-white border-transparent shadow-sm',
                  idleClass: 'bg-[#FEFCE8] text-[#854D0E] border-[#FDE047] hover:bg-[#FEF9C3]',
                },
              ] as const
            ).map((item) => {
              const active = pageTab === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => {
                    setPageTab(item.value);
                    const anchor =
                      item.value === 'services'
                        ? 'services'
                        : item.value === 'food_materials'
                        ? 'food-section'
                        : item.value === 'coin'
                        ? 'coin-section'
                        : 'accounts';
                    window.setTimeout(() => {
                      const el = document.getElementById(anchor);
                      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 30);
                  }}
                  className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl border transition-all whitespace-nowrap shrink-0 cursor-pointer hover:-translate-y-0.5 ${
                    active ? item.activeClass : item.idleClass
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setLookupInitialCode('');
                setLookupOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold rounded-xl border border-[#93C5FD] bg-gradient-to-r from-[#EFF6FF] to-[#E0E7FF] text-[#1D4E89] hover:from-[#DBEAFE] hover:to-[#C7D2FE] hover:-translate-y-0.5 shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span>{t('Tra cứu đơn hàng', 'Track Order')}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOrdersInitialTab('all');
                setOrdersOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold rounded-xl border border-[#86EFAC] bg-gradient-to-r from-[#ECFDF5] to-[#DCFCE7] text-[#166534] hover:from-[#D1FAE5] hover:to-[#BBF7D0] hover:-translate-y-0.5 shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ClipboardList className="w-3.5 h-3.5 shrink-0" />
              <span>{t('Đơn hàng của tôi', 'My Orders')}</span>
            </button>
            {pageTab !== 'all' && (
              <button
                type="button"
                onClick={() => scrollToSection('top')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-bold rounded-xl border border-[#1E6B43]/30 bg-white text-[#145333] hover:bg-[#E8F3EC] transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Home className="w-3.5 h-3.5 shrink-0" />
                <span>{t('Quay lại trang chủ', 'Back to Home')}</span>
              </button>
            )}
          </div>

          {pageTab === 'acc_kho' && (
            <div className="border-t border-[#CDE0D3] bg-[#FFFDF5]/85">
              <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex items-center gap-2 overflow-x-auto">
                <span className="text-xs font-semibold text-[#526056] whitespace-nowrap shrink-0 mr-1">
                  {t('Chọn loại Acc Kho:', 'Choose account type:')}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAccKhoSubTab('kho_trong');
                    window.setTimeout(() => {
                      const el = document.getElementById('accounts');
                      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 30);
                  }}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    accKhoSubTab === 'kho_trong'
                      ? 'bg-gradient-to-r from-[#D97706] to-[#F59E0B] text-white border-transparent shadow-xs'
                      : 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A] hover:bg-[#FEF3C7]'
                  }`}
                >
                  {t('Kho Trống', 'Empty Storage')} (
                  {accounts.filter((a) => a.tier === 'kho_trong').length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAccKhoSubTab('kho_co_do');
                    window.setTimeout(() => {
                      const el = document.getElementById('accounts');
                      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 30);
                  }}
                  className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    accKhoSubTab === 'kho_co_do'
                      ? 'bg-gradient-to-r from-[#EA580C] to-[#E11D48] text-white border-transparent shadow-xs'
                      : 'bg-[#FFF7ED] text-[#9A3412] border-[#FED7AA] hover:bg-[#FFEDD5]'
                  }`}
                >
                  {t('Kho Có Đồ', 'Stocked Farms')} (
                  {accounts.filter((a) => a.tier !== 'kho_trong').length})
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Shop OFF notice: only allow viewing and tracking previous orders */}
        {!shopSettings.isOpen && (
          <div className="max-w-6xl mx-auto px-3 sm:px-6 pt-4">
            <div className="rounded-2xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="text-xs sm:text-sm text-[#991B1B]">
                <p className="font-extrabold">
                  {t('Shop đang tạm nghỉ (OFF)', 'Shop is currently closed (OFF)')}
                </p>
                <p className="text-xs text-[#912018] mt-0.5 leading-relaxed">
                  {t(
                    'Hiện tại tạm ngừng mua hàng và nạp tiền mới. Bạn vẫn có thể xem lại hoặc tra cứu các đơn đã mua trước đó.',
                    'New purchases and top-ups are paused. You can still view and track your previous orders.'
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setLookupInitialCode('');
                    setLookupOpen(true);
                  }}
                  className="px-3.5 py-2 text-xs font-bold rounded-xl bg-white text-[#991B1B] border border-[#FCA5A5] hover:bg-[#FEE2E2] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {t('Tra cứu đơn', 'Track Order')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOrdersInitialTab('all');
                    setOrdersOpen(true);
                  }}
                  className="px-3.5 py-2 text-xs font-bold rounded-xl bg-[#B42318] text-white hover:bg-[#912018] transition-colors cursor-pointer whitespace-nowrap"
                >
                  {t('Xem đơn đã mua', 'View My Orders')}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Highlighted discounted items with image and full info */}
        {discountedHighlights.length > 0 && (
          <div className="max-w-6xl mx-auto px-3 sm:px-6 pt-4">
            <div className="discount-highlights-frame rounded-3xl overflow-hidden border border-[#F59E0B]/45 bg-gradient-to-br from-[#FFF7ED] via-[#FFFBEB] to-[#ECFDF5] shadow-[0_14px_34px_-22px_rgba(234,88,12,0.45)]">
              <div className="h-1.5 w-full bg-gradient-to-r from-[#E11D48] via-[#F59E0B] to-[#0D9488]" />
              <div className="px-4 sm:px-6 py-4 sm:py-5">
                <div className="flex items-center justify-between gap-2 mb-3.5">
                  <div className="flex items-center gap-2.5 text-sm sm:text-base font-extrabold text-[#18241C]">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#E11D48] to-[#EA580C] text-white shadow-sm shrink-0">
                      <Tag className="w-4 h-4" />
                    </span>
                    <span className="tracking-tight">Đang giảm giá nổi bật</span>
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
                  {discountedHighlights.map((deal) => (
                    <button
                      key={deal.key}
                      type="button"
                      onClick={() => {
                        if (deal.account) {
                          setSelectedAccount(deal.account);
                        } else {
                          scrollToSection(deal.section);
                        }
                      }}
                      className="group text-left rounded-2xl bg-white border border-[#FED7AA] hover:border-[#EA580C] overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 shadow-[0_6px_18px_-14px_rgba(24,36,28,0.45)] hover:shadow-md cursor-pointer"
                    >
                      <div className="relative aspect-[16/10] w-full bg-[#EFF2EC] overflow-hidden">
                        <SafeImage
                          src={deal.image}
                          alt={deal.title}
                          fallbackLabel={deal.code}
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                        />
                        <span className="absolute top-2 right-2 rounded-lg bg-gradient-to-r from-[#E11D48] to-[#EA580C] px-2 py-0.5 font-price text-[10px] sm:text-[11px] font-extrabold text-white shadow-sm">
                          -{deal.discount}%
                        </span>
                      </div>
                      <div className="p-2.5 sm:p-3 flex-1 flex flex-col gap-1 min-w-0">
                        <p className="text-[10px] font-semibold text-[#526056] truncate">
                          <span className="font-mono text-[#18241C]">{deal.code}</span> · {deal.categoryLabel}
                        </p>
                        <p className="text-xs sm:text-[13px] font-bold text-[#18241C] leading-snug line-clamp-2">
                          {deal.title}
                        </p>
                        <p className="text-[11px] text-[#526056] line-clamp-1">
                          {deal.subtitle}
                        </p>
                        <div className="mt-auto pt-1.5 flex flex-wrap items-baseline gap-x-1.5">
                          <span className="font-price text-sm sm:text-[15px] font-extrabold text-[#E11D48] tabular-nums">
                            {formatVND(deal.price)}
                          </span>
                          <span className="font-price text-[10px] sm:text-[11px] text-[#78857C] line-through tabular-nums">
                            {formatVND(deal.originalPrice)}
                          </span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Expiring soon reminder banner (<= 2 days) */}
        {expiringOrders.length > 0 && (
          <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-4">
            <div className="rounded-2xl border border-orange-300 bg-gradient-to-r from-orange-50 via-amber-50 to-orange-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="text-xs sm:text-sm text-orange-950">
                <p className="font-extrabold">
                  Nhắc gia hạn: Bạn có {expiringOrders.length} gói Nâng kho - Mở đất sắp hết hạn (còn từ 2 ngày trở xuống)
                </p>
                <p className="text-xs text-orange-800 mt-0.5">
                  Mã đơn:{' '}
                  <span className="font-mono font-bold">
                    {expiringOrders.map((e) => `#${e.order.orderCode}`).join(', ')}
                  </span>
                  . Gia hạn sớm để shop không bị gián đoạn gửi kết bạn.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOrdersInitialTab('renewals');
                  setOrdersOpen(true);
                }}
                className="shrink-0 rounded-xl bg-orange-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-orange-700 transition-colors cursor-pointer"
              >
                Xem &amp; Gia hạn ngay
              </button>
            </div>
          </div>
        )}

        {(pageTab === 'all' || pageTab === 'acc_kho') && (
          <AccountSection
            accounts={accounts}
            siteImages={siteImages}
            shopSettings={shopSettings}
            loading={loadingCatalog}
            sectionFilter={pageTab === 'acc_kho' ? accKhoSubTab : 'all'}
            onViewDetail={(acc) => setSelectedAccount(acc)}
            onAddToCart={handleAddAccount}
          />
        )}

        {(pageTab === 'all' || pageTab === 'services') && (
          <ServiceSection
            services={services}
            siteImages={siteImages}
            loading={loadingCatalog}
            activeCategory={serviceCategory}
            onCategoryChange={setServiceCategory}
            onAddService={handleAddService}
            onOpenRenewals={() => {
              setOrdersInitialTab('renewals');
              setOrdersOpen(true);
            }}
            onOpenUpgradeGuide={() => setUpgradeGuideOpen(true)}
          />
        )}

        {(pageTab === 'all' || pageTab === 'food_materials') && (
          <FoodAndMaterialsSections
            services={services}
            siteImages={siteImages}
            loading={loadingCatalog}
            onAddService={handleAddService}
            onOpenChat={() => {
              setChatInitialTab('chat');
              setChatOpen(true);
            }}
          />
        )}

        {(pageTab === 'all' || pageTab === 'coin') && (
          <CoinSection
            services={services}
            siteImages={siteImages}
            coinEnabled={shopSettings.coinEnabled !== false}
            isAdmin={isAdmin}
            togglingCoin={togglingCoinStatus}
            onToggleCoinEnabled={() => void handleToggleCoinEnabled()}
            onAddService={handleAddService}
          />
        )}

      </main>

      <AccountDetailModal
        account={selectedAccount}
        siteImages={siteImages}
        shopSettings={shopSettings}
        onClose={() => setSelectedAccount(null)}
        onAddToCart={handleAddAccount}
        onBackHome={() => {
          setSelectedAccount(null);
          scrollToSection('top');
        }}
      />

      <CartDrawer
        open={cartOpen}
        items={cart}
        shopSettings={shopSettings}
        siteImages={siteImages}
        walletBalance={wallet?.balance ?? 0}
        walletDisplayName={wallet?.displayName || user?.displayName || ''}
        prefillFarmTag={prefillFarmTag}
        onClose={() => setCartOpen(false)}
        onUpdateQuantity={handleUpdateQty}
        onUpdateItemTag={handleUpdateItemTag}
        onRemoveItem={handleRemoveItem}
        onClearCart={() => {
          setCart([]);
          setPrefillFarmTag(undefined);
        }}
        onAddAnotherTagPackage={() => {
          setPageTab('services');
          window.setTimeout(() => {
            const el = document.getElementById('services');
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 40);
          showToast('Chọn thêm gói Nâng kho - Mở đất rồi nhập #tag mới trong giỏ');
        }}
        onOpenWallet={() => setWalletOpen(true)}
        onWalletBalanceUpdated={(nextBalance) =>
          setWallet((prev) =>
            prev ? { ...prev, balance: nextBalance } : prev
          )
        }
        onOrderCreated={(code) => {
          showToast(`Đã tạo mã đơn #${code}`);
          if (user) {
            fetchMyOrders(user.uid)
              .then((orders) => setMyOrders(orders))
              .catch(() => {});
          }
        }}
        onOpenLookup={(code) => {
          setLookupInitialCode(code);
          setLookupOpen(true);
        }}
        onOpenChatAfterOrder={(code) => {
          setCartOpen(false);
          setChatInitialTab('chat');
          setChatOpen(true);
          showToast(`Đã mở tin nhắn hỗ trợ đơn nâng kho / mở đất #${code}`);
        }}
        onBackHome={() => {
          setCartOpen(false);
          scrollToSection('top');
        }}
      />

      <DirectContactModal
        open={Boolean(directContactItem)}
        item={directContactItem}
        settings={shopSettings}
        onClose={() => setDirectContactItem(null)}
      />

      <EmptyBarnDepositModal
        account={depositAccount}
        siteImages={siteImages}
        shopSettings={shopSettings}
        walletBalance={wallet?.balance ?? 0}
        walletDisplayName={wallet?.displayName || user?.displayName || ''}
        onClose={() => setDepositAccount(null)}
        onRequireSignIn={() => setAuthOpen(true)}
        onOpenWallet={() => setWalletOpen(true)}
        onWalletBalanceUpdated={(nextBalance) =>
          setWallet((prev) => (prev ? { ...prev, balance: nextBalance } : prev))
        }
        onOrderCreated={(code) => {
          showToast(`Đã nhận đơn order acc kho trống #${code}`);
          if (user) {
            fetchMyOrders(user.uid)
              .then((orders) => setMyOrders(orders))
              .catch(() => {});
          }
        }}
        onOpenOrders={() => {
          setOrdersInitialTab('all');
          setOrdersOpen(true);
        }}
        onOpenLookup={(code) => {
          setLookupInitialCode(code);
          setLookupOpen(true);
        }}
        onBackHome={() => {
          setDepositAccount(null);
          scrollToSection('top');
        }}
      />

      <OrderLookupModal
        open={lookupOpen}
        initialCode={lookupInitialCode}
        user={user}
        settings={shopSettings}
        onClose={() => setLookupOpen(false)}
        onRequireSignIn={() => setAuthOpen(true)}
        onGoRenew={() => {
          setOrdersInitialTab('renewals');
          setOrdersOpen(true);
        }}
      />

      <WalletModal
        open={walletOpen}
        shopSettings={shopSettings}
        wallet={wallet}
        onWalletChange={setWallet}
        onClose={() => setWalletOpen(false)}
        onNotice={showToast}
        onBackHome={() => {
          setWalletOpen(false);
          scrollToSection('top');
        }}
      />

      <OrdersPanel
        open={ordersOpen}
        initialTab={ordersInitialTab}
        onClose={() => setOrdersOpen(false)}
        onOpenAdmin={() => setAdminOpen(true)}
        onRenewOrder={handleRenewOrder}
        onOpenLookup={(code) => {
          setLookupInitialCode(code);
          setLookupOpen(true);
        }}
      />

      <AdminPanel
        open={adminOpen}
        accounts={accounts}
        services={services}
        shopSettings={shopSettings}
        siteImages={siteImages}
        usingTemplateCatalog={usingTemplateCatalog}
        onClose={() => setAdminOpen(false)}
        onRefreshCatalog={loadCatalog}
        onSettingsUpdated={(next) => setShopSettings(next)}
        onSiteImagesChanged={(next) => setSiteImages(next)}
      />

      <FloatingContact
        hours={shopSettings.hours}
        open={chatOpen}
        initialTab={chatInitialTab}
        onOpenChange={setChatOpen}
      />

      <UpgradeGuideModal
        open={upgradeGuideOpen}
        onDismiss={() => setUpgradeGuideOpen(false)}
      />

      <AuthModal open={authOpen} onClose={() => setAuthOpen(false)} />

      <WelcomeNoticeModal brandName={shopSettings.brand} />

      {/* Floating live order update notifications & expiring package alert */}
      {(orderAlerts.length > 0 || (expiringOrders.length > 0 && !dismissedExpiryAlert)) && (
        <div className="fixed bottom-24 left-4 right-4 sm:right-auto sm:w-96 z-50 flex flex-col gap-2 pointer-events-none">
          {orderAlerts.map((alert) => (
            <div
              key={alert.id}
              role="status"
              className="pointer-events-auto rounded-2xl bg-[#14532D] text-white border border-emerald-400/40 shadow-xl px-4 py-3 flex items-start gap-2.5"
            >
              <Bell className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5 animate-pulse" />
              <button
                type="button"
                onClick={() => {
                  setOrderAlerts((curr) => curr.filter((a) => a.id !== alert.id));
                  setLookupInitialCode(alert.orderCode);
                  setLookupOpen(true);
                }}
                className="flex-1 min-w-0 text-left cursor-pointer"
              >
                <p className="text-xs font-extrabold">
                  Cập nhật đơn #{alert.orderCode}
                </p>
                <p className="text-[11px] text-emerald-100 mt-0.5 leading-snug">
                  {alert.message} · Bấm để xem
                </p>
              </button>
              <button
                type="button"
                aria-label="Đóng thông báo đơn"
                onClick={() =>
                  setOrderAlerts((curr) => curr.filter((a) => a.id !== alert.id))
                }
                className="text-white/75 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}

          {expiringOrders.length > 0 && !dismissedExpiryAlert && (
            <div className="pointer-events-auto rounded-2xl bg-gradient-to-r from-[#EA580C] to-[#D97706] text-white border border-amber-200/50 shadow-xl px-4 py-3 flex items-start gap-2.5">
              <Bell className="w-4 h-4 text-amber-100 shrink-0 mt-0.5" />
              <button
                type="button"
                onClick={() => {
                  setOrdersInitialTab('renewals');
                  setOrdersOpen(true);
                }}
                className="flex-1 min-w-0 text-left cursor-pointer"
              >
                <p className="text-xs font-extrabold">
                  Sắp hết gói ({expiringOrders.length} đơn còn ≤ 2 ngày)
                </p>
                <p className="text-[11px] text-amber-50 mt-0.5 leading-snug">
                  Bấm để xem lịch &amp; gia hạn kịp thời.
                </p>
              </button>
              <button
                type="button"
                aria-label="Ẩn nhắc hết gói"
                onClick={() => setDismissedExpiryAlert(true)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 right-5 z-50 px-4 py-2.5 text-sm font-medium text-white bg-[#18241C] rounded-lg shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeLanguageProvider>
        <AuthProvider>
          <Storefront />
        </AuthProvider>
      </ThemeLanguageProvider>
    </ErrorBoundary>
  );
}
