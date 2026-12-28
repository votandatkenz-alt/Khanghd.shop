import { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardList, Search } from 'lucide-react';
import { AccountDetailModal } from './components/AccountDetailModal';
import { AccountSection } from './components/AccountSection';
import { AdminPanel } from './components/AdminPanel';
import { AuthModal } from './components/AuthModal';
import { CartDrawer } from './components/CartDrawer';
import { CoinSection } from './components/CoinSection';
import { DirectContactModal, type DirectContactItem } from './components/DirectContactModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FloatingContact } from './components/FloatingContact';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { OrderLookupModal } from './components/OrderLookupModal';
import { OrdersPanel } from './components/OrdersPanel';
import { ServiceSection } from './components/ServiceSection';
import { FoodAndMaterialsSections } from './components/FoodAndMaterialsSections';
import { SeasonalOverlay } from './components/SeasonalOverlay';
import { UpgradeGuideModal, UPGRADE_GUIDE_STORAGE_KEY } from './components/UpgradeGuideModal';
import { WalletModal } from './components/WalletModal';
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
} from './lib/firestoreStore';
import {
  addDays,
  ADMIN_EMAIL,
  DEFAULT_ANNOUNCEMENT_TEXT,
  extractOrderSchedule,
  getDiscountedPrice,
  getServiceCategoryLabel,
  getServiceDurationDays,
  getTierLabel,
  getVietnamToday,
  isDirectContactServiceCategory,
  isOrderExpiringSoon,
  resolveAccountWarranty,
  SHOP_CONTACT,
  toVietnamDateKey,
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
    fetchMyOrders(user.uid)
      .then((orders) => {
        if (active) setMyOrders(orders);
      })
      .catch(() => {
        if (active) setMyOrders([]);
      });
    return () => {
      active = false;
    };
  }, [authReady, user]);

  const expiringOrders = useMemo(() => {
    return myOrders
      .filter((order) => order.status !== 'cancelled')
      .map((order) => ({ order, schedule: extractOrderSchedule(order) }))
      .filter((entry) => isOrderExpiringSoon(entry.schedule));
  }, [myOrders]);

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

  const handleAdminAccess = () => {
    if (isAdmin) {
      setAdminOpen(true);
      return;
    }
    if (user && user.emailVerified && user.email?.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
      showToast('Tài khoản hiện tại không có quyền quản trị shop');
      return;
    }
    setAuthOpen(true);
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
    const finalPrice = getDiscountedPrice(account.price, account.discountPercent);
    const warranty = resolveAccountWarranty(account);
    setDirectContactItem({
      title: account.title,
      code: account.code,
      categoryLabel: getTierLabel(account.tier),
      price: finalPrice,
      detailLine: `LV ${account.level} · Barn ${account.barn} / Silo ${account.silo} · ${warranty.lockLabel}`,
      extraNote:
        account.tier === 'kho_trong'
          ? 'Acc kho trống liên hệ trực tiếp Zalo / Facebook để kiểm tra kho và đặt hàng.'
          : 'Không cần thanh toán trên web, shop tư vấn và bàn giao qua Zalo / Facebook.',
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
        isSignedIn={Boolean(user)}
        walletBalance={wallet?.balance ?? 0}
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
          siteImages={siteImages}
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

      <Footer
        shopSettings={shopSettings}
        isAdmin={isAdmin}
        onNavigateSection={scrollToSection}
        onOpenOrders={() => {
          setOrdersInitialTab('all');
          setOrdersOpen(true);
        }}
        onAdminAccess={() => void handleAdminAccess()}
      />

      <AccountDetailModal
        account={selectedAccount}
        siteImages={siteImages}
        onClose={() => setSelectedAccount(null)}
        onAddToCart={handleAddAccount}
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
      />

      <DirectContactModal
        open={Boolean(directContactItem)}
        item={directContactItem}
        settings={shopSettings}
        onClose={() => setDirectContactItem(null)}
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
