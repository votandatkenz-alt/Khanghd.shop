import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Axe, Bell, ClipboardList, Coins, Hammer, LayoutGrid, Package, PackageOpen, Tag, UserSquare2, UtensilsCrossed, X } from 'lucide-react';
import { AccountDetailModal } from './components/AccountDetailModal';
import { AccountSection } from './components/AccountSection';
import { AdminPanel } from './components/AdminPanel';
import { AuthModal } from './components/AuthModal';
import { CartDrawer } from './components/CartDrawer';
import { CoinSection } from './components/CoinSection';
import { DecorServiceSection } from './components/DecorServiceSection';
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
import { WelcomeNoticeModal } from './components/WelcomeNoticeModal';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeLanguageProvider, useThemeLanguage } from './contexts/ThemeLanguageContext';
import { TEMPLATE_ACCOUNTS, TEMPLATE_SERVICES } from './data/catalog';
import { DEFAULT_PRODUCTION_MACHINES, mergeMachinesWithDefaults } from './data/machines';
import {
  DEFAULT_DECOR_CONFIG,
  fetchAccounts,
  fetchCoinSelfWithdrawEnabled,
  fetchDecorServiceConfig,
  fetchHeroSubtitle,
  fetchMyOrders,
  fetchProductionMachines,
  fetchServiceMachineMap,
  fetchServicePackages,
  fetchShopSettings,
  fetchSiteAvatar,
  fetchSiteImages,
  invalidateSupabaseCache,
  saveCoinSelfWithdrawEnabled,
  saveDecorServiceConfig,
  saveHeroSubtitle,
  saveShopSettings,
  subscribeAllChatThreadsForAdmin,
  subscribeAllOrdersForAdmin,
  subscribeMyOrders,
  updateAccountGmailStatus,
} from './lib/supabaseStore';
import {
  addDays,
  DEFAULT_ANNOUNCEMENT_TEXT,
  DEFAULT_BRAND_AVATAR_URL,
  DEFAULT_HERO_SUBTITLE,
  DEFAULT_SITE_AVATAR_URL,
  extractOrderSchedule,
  formatDiscountPercent,
  formatNumber,
  getAccountImage,
  getDiscountedPrice,
  getOrderStatusLabel,
  getServiceCategoryLabel,
  getServiceDurationDays,
  getServiceImage,
  getTierLabel,
  getVietnamToday,
  isCoinSelfWithdrawService,
  isOrderExpiringSoon,
  isToolService,
  isUpgradeOrderPaymentConfirmed,
  normalizeDiscountPercent,
  SHOP_CONTACT,
  toVietnamDateKey,
  formatVND,
} from './lib/format';
import type {
  AnnouncementColor,
  CartItem,
  DecorServiceConfig,
  GmailStatus,
  HayDayAccount,
  OrderRecord,
  ProductionMachine,
  ServiceCategory,
  ServicePackage,
  ShopSettings,
  SiteImageMap,
} from './types/store';

function Storefront() {
  const { customerUser, authReady, isAdmin, isSignedIn, displayLabel } = useAuth();
  const { t } = useThemeLanguage();

  const [accounts, setAccounts] = useState<HayDayAccount[]>(TEMPLATE_ACCOUNTS);
  const [services, setServices] = useState<ServicePackage[]>(TEMPLATE_SERVICES);
  const [machines, setMachines] = useState<ProductionMachine[]>(() => {
    try {
      const raw = window.localStorage.getItem('khanghd_machines_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as ProductionMachine[];
        if (Array.isArray(parsed) && parsed.length > 0) {
          return mergeMachinesWithDefaults(parsed);
        }
      }
    } catch {
      // ignore
    }
    return DEFAULT_PRODUCTION_MACHINES;
  });
  const [serviceMachineMap, setServiceMachineMap] = useState<Record<string, string>>(() => {
    try {
      const raw = window.localStorage.getItem('khanghd_service_machine_map_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, unknown>;
        if (parsed && typeof parsed === 'object') {
          const clean: Record<string, string> = {};
          for (const [k, v] of Object.entries(parsed)) {
            if (k && typeof v === 'string') clean[k] = v.trim();
          }
          return clean;
        }
      }
    } catch {
      // ignore
    }
    return {};
  });
  const [shopSettings, setShopSettings] = useState<ShopSettings>(SHOP_CONTACT);
  const [siteImages, setSiteImages] = useState<SiteImageMap>({});
  const [decorConfig, setDecorConfig] = useState<DecorServiceConfig>(() => {
    try {
      const raw = window.localStorage.getItem('khanghd_decor_config_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<DecorServiceConfig>;
        if (parsed && typeof parsed === 'object') {
          return { ...DEFAULT_DECOR_CONFIG, ...parsed };
        }
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_DECOR_CONFIG;
  });
  const [coinSelfWithdrawEnabled, setCoinSelfWithdrawEnabled] = useState<boolean>(() => {
    try {
      const raw = window.localStorage.getItem('khanghd_coin_self_withdraw_v1');
      return raw === '0' ? false : true;
    } catch {
      return true;
    }
  });
  const [togglingCoinSelfWithdraw, setTogglingCoinSelfWithdraw] = useState(false);
  const [heroSubtitle, setHeroSubtitle] = useState<string>(DEFAULT_HERO_SUBTITLE);
  const [siteAvatarUrl, setSiteAvatarUrl] = useState<string>(DEFAULT_SITE_AVATAR_URL);
  const [usingTemplateCatalog, setUsingTemplateCatalog] = useState(true);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedAccount, setSelectedAccount] = useState<HayDayAccount | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [ordersInitialTab, setOrdersInitialTab] = useState<'all' | 'renewals'>('all');
  const [prefillFarmTag, setPrefillFarmTag] = useState<string | undefined>(undefined);
  const [authOpen, setAuthOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<'orders' | 'images'>('orders');
  const [myOrders, setMyOrders] = useState<OrderRecord[]>([]);
  const [adminPendingOrderCount, setAdminPendingOrderCount] = useState(0);
  const [adminUnreadChatCount, setAdminUnreadChatCount] = useState(0);
  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupInitialCode, setLookupInitialCode] = useState('');
  const [upgradeGuideOpen, setUpgradeGuideOpen] = useState(false);
  const [togglingShopStatus, setTogglingShopStatus] = useState(false);
  const [togglingCoinStatus, setTogglingCoinStatus] = useState(false);
  const [serviceCategory, setServiceCategory] = useState<'all' | ServiceCategory>('all');
  const [pageTab, setPageTab] = useState<
    'all' | 'acc_kho' | 'services' | 'food_materials' | 'tools' | 'coin'
  >('all');
  const [accKhoSubTab, setAccKhoSubTab] = useState<'kho_trong' | 'kho_co_do'>('kho_trong');
  const [chatOpen, setChatOpen] = useState(false);
  const [cartBump, setCartBump] = useState(false);
  const [showIllustrationLabel, setShowIllustrationLabel] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('khanghd_show_illustration_label') !== '0';
    } catch {
      return true;
    }
  });
  const [toast, setToast] = useState<string | null>(null);
  const [orderAlerts, setOrderAlerts] = useState<
    Array<{ id: string; orderCode: string; message: string }>
  >([]);
  const [dismissedExpiryAlert, setDismissedExpiryAlert] = useState(false);
  const [savedAccountIds, setSavedAccountIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('khanghd_saved_accs_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const [recentlyViewedIds, setRecentlyViewedIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('khanghd_recent_accs_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const prevOrdersRef = useRef<Map<string, OrderRecord> | null>(null);
  const cartBumpTimerRef = useRef<number | null>(null);

  const [savedServiceIds, setSavedServiceIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('khanghd_saved_services_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  const handleToggleSaveAccount = useCallback((accountId: string) => {
    setSavedAccountIds((prev) => {
      const next = prev.includes(accountId)
        ? prev.filter((id) => id !== accountId)
        : [accountId, ...prev];
      try {
        window.localStorage.setItem('khanghd_saved_accs_v1', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const handleToggleSaveService = useCallback((serviceId: string) => {
    setSavedServiceIds((prev) => {
      const next = prev.includes(serviceId)
        ? prev.filter((id) => id !== serviceId)
        : [serviceId, ...prev];
      try {
        window.localStorage.setItem('khanghd_saved_services_v1', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const handleOpenAccountDetail = useCallback((acc: HayDayAccount) => {
    setSelectedAccount(acc);
    setRecentlyViewedIds((prev) => {
      const next = [acc.id, ...prev.filter((id) => id !== acc.id)].slice(0, 12);
      try {
        window.localStorage.setItem('khanghd_recent_accs_v1', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  const handleToggleIllustrationLabel = useCallback(() => {
    setShowIllustrationLabel((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('khanghd_show_illustration_label', next ? '1' : '0');
      } catch {
        // ignore storage errors
      }
      if (isAdmin) {
        setShopSettings((curr) => {
          const updated: ShopSettings = { ...curr, showIllustrationLabel: next };
          void saveShopSettings(updated).catch(() => {});
          return updated;
        });
      }
      return next;
    });
  }, [isAdmin]);

  const triggerFlyToCart = useCallback((sourceEl?: HTMLElement | null) => {
    const pulseCart = () => {
      setCartBump(true);
      if (cartBumpTimerRef.current !== null) {
        window.clearTimeout(cartBumpTimerRef.current);
      }
      cartBumpTimerRef.current = window.setTimeout(() => {
        setCartBump(false);
        cartBumpTimerRef.current = null;
      }, 450);
    };

    if (!sourceEl || typeof document === 'undefined') {
      pulseCart();
      return;
    }

    const targets = Array.from(
      document.querySelectorAll<HTMLElement>('[data-cart-target="true"]')
    ).filter((el) => {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.top >= 0 && rect.left >= 0;
    });
    const target = targets[targets.length - 1] || targets[0];
    if (!target) {
      pulseCart();
      return;
    }

    const fromRect = sourceEl.getBoundingClientRect();
    const toRect = target.getBoundingClientRect();
    const startX = fromRect.left + fromRect.width / 2;
    const startY = fromRect.top + fromRect.height / 2;
    const endX = toRect.left + toRect.width / 2;
    const endY = toRect.top + toRect.height / 2;

    const flyer = document.createElement('div');
    flyer.textContent = '+1';
    flyer.style.position = 'fixed';
    flyer.style.left = `${startX - 16}px`;
    flyer.style.top = `${startY - 16}px`;
    flyer.style.width = '32px';
    flyer.style.height = '32px';
    flyer.style.borderRadius = '9999px';
    flyer.style.background = 'linear-gradient(135deg, #E11D48, #EA580C)';
    flyer.style.color = '#FFFFFF';
    flyer.style.fontWeight = '800';
    flyer.style.fontSize = '12px';
    flyer.style.display = 'flex';
    flyer.style.alignItems = 'center';
    flyer.style.justifyContent = 'center';
    flyer.style.boxShadow = '0 8px 20px rgba(225,29,72,0.45)';
    flyer.style.pointerEvents = 'none';
    flyer.style.zIndex = '9999';
    flyer.style.transition =
      'transform 520ms cubic-bezier(0.22, 1, 0.36, 1), opacity 520ms ease';
    flyer.style.transform = 'translate3d(0, 0, 0) scale(1)';
    flyer.style.opacity = '1';
    document.body.appendChild(flyer);

    window.requestAnimationFrame(() => {
      flyer.style.transform = `translate3d(${endX - startX}px, ${endY - startY}px, 0) scale(0.4)`;
      flyer.style.opacity = '0.2';
    });

    window.setTimeout(() => {
      flyer.remove();
      pulseCart();
    }, 520);
  }, []);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2800);
  }, []);

  const loadCatalog = useCallback(async (forceRefresh = true) => {
    const CACHE_KEY = 'khanghd_catalog_cache_v1';
    const CACHE_TTL_MS = 5 * 60 * 1000;
    let cached: {
      ts: number;
      accounts: HayDayAccount[];
      services: ServicePackage[];
      settings: ShopSettings | null;
      siteImages: SiteImageMap;
      heroSubtitle?: string;
      siteAvatarUrl?: string;
    } | null = null;
    try {
      const raw = window.localStorage.getItem(CACHE_KEY);
      if (raw) cached = JSON.parse(raw);
    } catch {
      cached = null;
    }

    const normalizeBrandSettings = (s: ShopSettings): ShopSettings => ({
      ...s,
      brand:
        !s.brand || /shop\s*khang\s*hayday/i.test(s.brand)
          ? SHOP_CONTACT.brand
          : s.brand,
    });

    if (!forceRefresh && cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      setSiteImages(cached.siteImages || {});
      if (cached.settings) setShopSettings(normalizeBrandSettings(cached.settings));
      if (typeof cached.heroSubtitle === 'string' && cached.heroSubtitle.trim()) {
        setHeroSubtitle(cached.heroSubtitle);
      }
      if (
        typeof cached.siteAvatarUrl === 'string' &&
        cached.siteAvatarUrl.trim() &&
        cached.siteAvatarUrl.trim() !== DEFAULT_BRAND_AVATAR_URL
      ) {
        setSiteAvatarUrl(cached.siteAvatarUrl);
      }
      if (Array.isArray(cached.accounts) && cached.accounts.length > 0) {
        setAccounts(cached.accounts);
      }
      if (Array.isArray(cached.services) && cached.services.length > 0) {
        setServices(cached.services);
      }
      setLoadingCatalog(false);
      return;
    }

    setLoadingCatalog(true);
    try {
      const [
        liveAccs,
        liveSvcs,
        liveSettings,
        liveImages,
        liveDecor,
        liveSubtitle,
        liveAvatar,
        liveCoinSelfWithdraw,
        liveMachines,
        liveServiceMachineMap,
      ] = await Promise.all([
        fetchAccounts(forceRefresh),
        fetchServicePackages(forceRefresh),
        fetchShopSettings(forceRefresh),
        fetchSiteImages(forceRefresh).catch(() => ({} as SiteImageMap)),
        fetchDecorServiceConfig(forceRefresh).catch(() => DEFAULT_DECOR_CONFIG),
        fetchHeroSubtitle(forceRefresh).catch(() => DEFAULT_HERO_SUBTITLE),
        fetchSiteAvatar(forceRefresh).catch(() => DEFAULT_SITE_AVATAR_URL),
        fetchCoinSelfWithdrawEnabled(forceRefresh).catch(() => true),
        fetchProductionMachines(forceRefresh).catch(() => DEFAULT_PRODUCTION_MACHINES),
        fetchServiceMachineMap(forceRefresh).catch(() => ({} as Record<string, string>)),
      ]);
      setSiteImages(liveImages);
      setDecorConfig(liveDecor);
      setHeroSubtitle(liveSubtitle);
      setSiteAvatarUrl(liveAvatar);
      setCoinSelfWithdrawEnabled(liveCoinSelfWithdraw);
      setMachines(liveMachines);
      setServiceMachineMap(liveServiceMachineMap);
      let nextSettings: ShopSettings | null = null;
      if (liveSettings) {
        if (typeof liveSettings.showIllustrationLabel === 'boolean') {
          setShowIllustrationLabel(liveSettings.showIllustrationLabel);
        }
        nextSettings = normalizeBrandSettings({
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
        setShopSettings(nextSettings);
      }
      let nextAccounts = TEMPLATE_ACCOUNTS;
      let nextServices = TEMPLATE_SERVICES;
      if (liveAccs.length > 0 || liveSvcs.length > 0) {
        if (liveAccs.length > 0) {
          nextAccounts = liveAccs;
        }
        setAccounts(nextAccounts);
        if (liveSvcs.length > 0) {
          const hasDurationPlans = liveSvcs.some(
            (s) => s.category !== 'food' && getServiceDurationDays(s.code, s.unitLabel, s.title) !== null
          );
          if (hasDurationPlans) {
            const existingCodes = new Set(liveSvcs.map((s) => s.code.toUpperCase()));
            const missingCoin = TEMPLATE_SERVICES.filter(
              (s) => s.category === 'coin' && !existingCodes.has(s.code.toUpperCase())
            );
            const missingNewFood = TEMPLATE_SERVICES.filter(
              (s) =>
                (s.code === 'FOOD-ICE-100' ||
                  s.code === 'FOOD-RING-100' ||
                  s.code === 'TOOL-SAW-100') &&
                !existingCodes.has(s.code.toUpperCase())
            );
            nextServices = [...liveSvcs, ...missingCoin, ...missingNewFood];
          } else {
            const liveFood = liveSvcs.filter((s) => s.category === 'food');
            const newUpgradePlans = TEMPLATE_SERVICES.filter((s) => s.category !== 'food');
            nextServices =
              liveFood.length > 0 ? [...newUpgradePlans, ...liveFood] : TEMPLATE_SERVICES;
          }
        }
        setServices(nextServices);
        setUsingTemplateCatalog(liveAccs.length === 0 || liveSvcs.length === 0);
      } else {
        setAccounts(TEMPLATE_ACCOUNTS);
        setServices(TEMPLATE_SERVICES);
        setUsingTemplateCatalog(true);
      }
      try {
        window.localStorage.setItem(
          CACHE_KEY,
          JSON.stringify({
            ts: Date.now(),
            accounts: nextAccounts,
            services: nextServices,
            settings: nextSettings,
            siteImages: liveImages,
            heroSubtitle: liveSubtitle,
            siteAvatarUrl: liveAvatar,
          })
        );
      } catch {
        // Ignore storage quota overflow if images are large base64 data URLs
      }
    } catch {
      if (cached && (cached.accounts?.length || cached.services?.length)) {
        setSiteImages(cached.siteImages || {});
        if (cached.settings) setShopSettings(cached.settings);
        if (cached.accounts?.length) setAccounts(cached.accounts);
        if (cached.services?.length) setServices(cached.services);
      } else {
        setAccounts(TEMPLATE_ACCOUNTS);
        setServices(TEMPLATE_SERVICES);
        setUsingTemplateCatalog(true);
      }
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog(false);
  }, [loadCatalog]);

  // Sync dynamic favicon & document title when admin updates brand or avatar
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const href = siteAvatarUrl?.trim() || DEFAULT_SITE_AVATAR_URL;
    const updateLink = (rel: string) => {
      let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
      if (!link) {
        link = document.createElement('link');
        link.rel = rel;
        document.head.appendChild(link);
      }
      if (rel === 'icon') {
        if (href.toLowerCase().endsWith('.png')) link.type = 'image/png';
        else if (href.toLowerCase().endsWith('.webp')) link.type = 'image/webp';
        else link.removeAttribute('type');
      }
      link.href = href;
    };
    updateLink('icon');
    updateLink('apple-touch-icon');
  }, [siteAvatarUrl]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const brandName = shopSettings.brand?.trim() || SHOP_CONTACT.brand;
    document.title = `${brandName} — Acc Hay Day & Nâng Kho Barn, Silo, Mở Đất`;
  }, [shopSettings.brand]);

  useEffect(() => {
    if (!authReady) return;
    const activeUid = customerUser?.id ?? null;
    if (!activeUid) {
      setMyOrders([]);
      prevOrdersRef.current = null;
      return;
    }
    let active = true;
    const unsubOrders = subscribeMyOrders(
      activeUid,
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
  }, [authReady, customerUser]);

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

  const handleToggleCoinSelfWithdraw = async () => {
    if (!isAdmin) return;
    const nextEnabled = !coinSelfWithdrawEnabled;
    setTogglingCoinSelfWithdraw(true);
    try {
      const saved = await saveCoinSelfWithdrawEnabled(nextEnabled);
      setCoinSelfWithdrawEnabled(saved);
      showToast(
        saved
          ? 'Đã bật mục Coin – Khách tự rút (ON)'
          : 'Đã tắt mục Coin – Khách tự rút (OFF)'
      );
    } catch {
      showToast('Không thể cập nhật trạng thái Coin – Khách tự rút lúc này');
    } finally {
      setTogglingCoinSelfWithdraw(false);
    }
  };

  const handleSaveDecorConfig = async (next: DecorServiceConfig) => {
    if (!isAdmin) return;
    await saveDecorServiceConfig(next);
    setDecorConfig(next);
    showToast(
      next.enabled
        ? 'Đã cập nhật mục Lấy decor bên đường (ON)!'
        : 'Đã tắt mục Lấy decor bên đường (OFF).'
    );
  };

  const handleSaveHeroSubtitle = async (next: string) => {
    if (!isAdmin) return;
    const saved = await saveHeroSubtitle(next);
    setHeroSubtitle(saved);
    invalidateSupabaseCache('site_images');
    showToast('Đã cập nhật dòng giới thiệu shop!');
  };

  const handleSiteAvatarChanged = (url: string) => {
    setSiteAvatarUrl(url || DEFAULT_SITE_AVATAR_URL);
    invalidateSupabaseCache('site_images');
  };

  const handleUpdateAccountGmailStatus = async (accountId: string, nextStatus: GmailStatus) => {
    if (!isAdmin) return;
    const saved = await updateAccountGmailStatus(accountId, nextStatus);
    setAccounts((prev) =>
      prev.map((a) => (a.id === accountId ? { ...a, gmailStatus: saved } : a))
    );
    setSelectedAccount((prev) =>
      prev && prev.id === accountId ? { ...prev, gmailStatus: saved } : prev
    );
    showToast(`Đã cập nhật tình trạng Gmail: ${saved}`);
  };

  const availableAccountCount = useMemo(
    () => accounts.filter((a) => a.status === 'available').length,
    [accounts]
  );

  const discountedHighlights = useMemo(() => {
    type HighlightItem =
      | {
          key: string;
          kind: 'account';
          account: HayDayAccount;
          title: string;
          subtitle: string;
          imageUrl: string;
          originalPrice: number;
          finalPrice: number;
          discountPercent: number;
        }
      | {
          key: string;
          kind: 'service';
          service: ServicePackage;
          title: string;
          subtitle: string;
          imageUrl: string;
          originalPrice: number;
          finalPrice: number;
          discountPercent: number;
        };

    const items: HighlightItem[] = [];

    for (const acc of accounts) {
      if (acc.status !== 'available' || (acc.stockCount ?? 1) <= 0) continue;
      const pct = normalizeDiscountPercent(acc.discountPercent);
      const finalPrice = getDiscountedPrice(acc.price, acc.discountPercent, acc.discountAmount);
      if (pct <= 0 && finalPrice >= acc.price) continue;
      const effectivePct =
        pct > 0 ? pct : Math.max(0, Math.round(((acc.price - finalPrice) / acc.price) * 10000) / 100);
      items.push({
        key: `acc-${acc.id}`,
        kind: 'account',
        account: acc,
        title: acc.title,
        subtitle: acc.tier === 'kho_trong' ? 'Acc Kho Trống' : 'Acc Kho Có Đồ',
        imageUrl: getAccountImage(acc.imageKey, acc.imageUrl, siteImages),
        originalPrice: acc.price,
        finalPrice,
        discountPercent: effectivePct,
      });
    }

    for (const svc of services) {
      if (!svc.active || svc.inStock === false) continue;
      if (isCoinSelfWithdrawService(svc)) {
        if (!coinSelfWithdrawEnabled) continue;
      } else if (svc.category === 'coin' && shopSettings.coinEnabled === false) {
        continue;
      }
      const pct = normalizeDiscountPercent(svc.discountPercent);
      const finalPrice = getDiscountedPrice(svc.price, svc.discountPercent, svc.discountAmount);
      if (pct <= 0 && finalPrice >= svc.price) continue;
      const effectivePct =
        pct > 0 ? pct : Math.max(0, Math.round(((svc.price - finalPrice) / svc.price) * 10000) / 100);
      items.push({
        key: `svc-${svc.id}`,
        kind: 'service',
        service: svc,
        title: svc.title,
        subtitle: getServiceCategoryLabel(svc.category, svc.code),
        imageUrl: getServiceImage(svc.category, siteImages, {
          code: svc.code,
          imageUrl: svc.imageUrl,
        }),
        originalPrice: svc.price,
        finalPrice,
        discountPercent: effectivePct,
      });
    }

    return items.sort((a, b) => b.discountPercent - a.discountPercent);
  }, [accounts, services, siteImages, shopSettings.coinEnabled, coinSelfWithdrawEnabled]);

  const cartCount = useMemo(() => cart.reduce((sum, i) => sum + i.quantity, 0), [cart]);

  const selectedUpgradeCategory = useMemo<'barn' | 'silo' | 'land' | 'combo_kho' | null>(() => {
    const found = cart.find(
      (i) =>
        i.kind === 'service' &&
        (i.serviceCategory === 'barn' ||
          i.serviceCategory === 'silo' ||
          i.serviceCategory === 'land' ||
          i.serviceCategory === 'combo_kho')
    );
    if (!found) return null;
    return found.serviceCategory as 'barn' | 'silo' | 'land' | 'combo_kho';
  }, [cart]);

  const handleAddAccount = (account: HayDayAccount, sourceEl?: HTMLElement | null): boolean => {
    if (!shopSettings.isOpen) {
      showToast('Shop đang tạm nghỉ (OFF) — tạm ngừng mua hàng. Bạn vẫn xem được các đơn đã mua.');
      return false;
    }
    const stock = account.stockCount ?? 1;
    if (account.status !== 'available' || stock <= 0) return false;
    const finalPrice = getDiscountedPrice(
      account.price,
      account.discountPercent,
      account.discountAmount
    );
    setCart((prev) => {
      const existing = prev.find((i) => i.id === account.id);
      if (existing) return prev;
      return [
        ...prev,
        {
          id: account.id,
          kind: 'account',
          code: account.code,
          title: account.title,
          unitLabel: account.tier === 'kho_trong' ? 'Order 2–3 ngày' : getTierLabel(account.tier),
          price: finalPrice,
          quantity: 1,
          imageKey: account.imageKey,
          imageUrl: account.imageUrl,
          accountTier: account.tier,
        },
      ];
    });
    triggerFlyToCart(sourceEl);
    showToast(`Đã thêm ${account.title} vào giỏ hàng`);
    return true;
  };

  const handleBuyNowAccount = (account: HayDayAccount, sourceEl?: HTMLElement | null) => {
    const ok = handleAddAccount(account, sourceEl);
    if (ok) {
      setSelectedAccount(null);
      setCartOpen(true);
    }
  };

  const handleAddService = (
    pkg: ServicePackage,
    quantity: number,
    sourceEl?: HTMLElement | null
  ): boolean => {
    if (!shopSettings.isOpen) {
      showToast('Shop đang tạm nghỉ (OFF) — tạm ngừng mua hàng. Bạn vẫn xem được các đơn đã mua.');
      return false;
    }
    if (pkg.inStock === false) {
      showToast('Gói này hiện đang hết hàng');
      return false;
    }
    if (isCoinSelfWithdrawService(pkg) && !coinSelfWithdrawEnabled) {
      showToast('Danh mục Coin – Khách tự rút hiện đang tạm tắt (OFF).');
      return false;
    }
    const isUpgradeOrLandPkg =
      pkg.category === 'barn' ||
      pkg.category === 'silo' ||
      pkg.category === 'combo_kho' ||
      pkg.category === 'land';

    if (isUpgradeOrLandPkg) {
      const conflictingUpgrade = cart.find(
        (i) =>
          i.kind === 'service' &&
          (i.serviceCategory === 'barn' ||
            i.serviceCategory === 'silo' ||
            i.serviceCategory === 'combo_kho' ||
            i.serviceCategory === 'land') &&
          (i.serviceCategory !== pkg.category || i.id !== pkg.id)
      );
      if (conflictingUpgrade) {
        showToast(
          'Mỗi đơn chỉ được chọn 1 gói Barn, Silo hoặc Land vì game giới hạn 89 món/ngày. Vui lòng xoá gói cũ trong giỏ nếu muốn đổi.'
        );
        return false;
      }
      try {
        if (window.localStorage.getItem(UPGRADE_GUIDE_STORAGE_KEY) !== '1') {
          setUpgradeGuideOpen(true);
        }
      } catch {
        // Ignore storage access errors
      }
    }

    const qtyToAdd = isUpgradeOrLandPkg ? 1 : Math.max(1, Math.min(20, quantity));
    const unitPrice = getDiscountedPrice(pkg.price, pkg.discountPercent, pkg.discountAmount);
    const durationDays = getServiceDurationDays(pkg.code, pkg.unitLabel) ?? undefined;
    setCart((prev) => {
      const existing = prev.find((i) => i.id === pkg.id && !i.renewalFromOrderCode);
      if (existing) {
        if (isUpgradeOrLandPkg) {
          return prev;
        }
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
    triggerFlyToCart(sourceEl);
    showToast(`Đã thêm ${qtyToAdd}× ${pkg.title} vào giỏ hàng`);
    return true;
  };

  const handleBuyNowService = (
    pkg: ServicePackage,
    quantity: number,
    sourceEl?: HTMLElement | null
  ) => {
    const ok = handleAddService(pkg, quantity, sourceEl);
    if (ok) {
      setCartOpen(true);
    }
  };

  const handleRenewOrder = (order: OrderRecord) => {
    if (!shopSettings.isOpen) {
      showToast('Shop đang tạm nghỉ (OFF) — tạm ngừng gia hạn và nhận đơn mới.');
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
        cartBump={cartBump}
        isAdmin={isAdmin}
        adminBadgeCount={adminPendingOrderCount + adminUnreadChatCount}
        isSignedIn={isSignedIn}
        userLabel={displayLabel}
        onOpenCart={() => setCartOpen(true)}
        onOpenOrders={() => {
          setOrdersInitialTab('all');
          setOrdersOpen(true);
        }}
        onOpenAccount={() => setAuthOpen(true)}
        onOpenAdmin={() => {
          setAdminInitialTab('orders');
          setAdminOpen(true);
        }}
        onNavigateSection={scrollToSection}
      />

      <main className="flex-1 w-full max-w-full min-w-0">
        <HeroSection
          shopSettings={shopSettings}
          heroSubtitle={heroSubtitle}
          availableAccountCount={availableAccountCount}
          isAdmin={isAdmin}
          togglingStatus={togglingShopStatus}
          savingAnnouncement={togglingShopStatus}
          onToggleShopOpen={() => void handleToggleShopOpen()}
          onSaveAnnouncement={handleSaveAnnouncement}
          onSaveHeroSubtitle={handleSaveHeroSubtitle}
          onExploreAccounts={() => scrollToSection('accounts')}
          onJumpToCalculator={() => scrollToSection('calculator')}
          onOpenLookup={() => {
            setLookupInitialCode('');
            setLookupOpen(true);
          }}
        />

        {/* On-page quick category switcher */}
        <div
          aria-label={t('Chọn nhanh danh mục', 'Quick category switcher')}
          className="sticky top-[63px] sm:top-[67px] z-30 bg-[#FCFAF3]/95 backdrop-blur-md border-b border-[#D8E5DA] shadow-[0_6px_20px_-14px_rgba(27,94,55,0.22)]"
        >
          <div className="max-w-6xl mx-auto px-3.5 sm:px-6 py-2 sm:py-2.5 flex items-center gap-2 overflow-x-auto">
            {(
              [
                {
                  value: 'all',
                  label: t('Tất cả', 'All'),
                  Icon: LayoutGrid,
                  activeClass: 'bg-[#1B5E37] text-white border-[#1B5E37] shadow-xs',
                  idleClass: 'bg-[#EDF6F0] text-[#1A2820] border-[#D8E5DA] hover:bg-[#E8F3EC] hover:border-[#BFD8C6]',
                },
                {
                  value: 'acc_kho',
                  label: t('Acc Kho', 'Storage Accounts'),
                  Icon: UserSquare2,
                  activeClass: 'bg-[#1B5E37] text-white border-[#1B5E37] shadow-xs',
                  idleClass: 'bg-white text-[#1A2820] border-[#D8E5DA] hover:bg-[#EDF6F0] hover:border-[#BFD8C6]',
                },
                {
                  value: 'services',
                  label: t('Nâng Kho - Mở đất', 'Upgrades & Land'),
                  Icon: Hammer,
                  activeClass: 'bg-[#1B5E37] text-white border-[#1B5E37] shadow-xs',
                  idleClass: 'bg-white text-[#1A2820] border-[#D8E5DA] hover:bg-[#EDF6F0] hover:border-[#BFD8C6]',
                },
                {
                  value: 'food_materials',
                  label: 'Food',
                  Icon: UtensilsCrossed,
                  activeClass: 'bg-[#1B5E37] text-white border-[#1B5E37] shadow-xs',
                  idleClass: 'bg-white text-[#1A2820] border-[#D8E5DA] hover:bg-[#EDF6F0] hover:border-[#BFD8C6]',
                },
                {
                  value: 'tools',
                  label: 'Dụng cụ',
                  Icon: Axe,
                  activeClass: 'bg-[#1B5E37] text-white border-[#1B5E37] shadow-xs',
                  idleClass: 'bg-white text-[#1A2820] border-[#D8E5DA] hover:bg-[#EDF6F0] hover:border-[#BFD8C6]',
                },
                {
                  value: 'coin',
                  label:
                    shopSettings.coinEnabled === false
                      ? t('Coin (Xu) · OFF', 'Coins · OFF')
                      : t('Coin (Xu)', 'Coins'),
                  Icon: Coins,
                  activeClass: 'bg-[#1B5E37] text-white border-[#1B5E37] shadow-xs',
                  idleClass: 'bg-[#FBF3DC] text-[#7C5206] border-[#EAD28F] hover:bg-[#FEF3C7]',
                },
              ] as const
            ).map((item) => {
              const active = pageTab === item.value;
              const TabIcon = item.Icon;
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
                        : item.value === 'tools'
                        ? 'tools-section'
                        : item.value === 'coin'
                        ? 'coin-section'
                        : 'accounts';
                    window.setTimeout(() => {
                      const el = document.getElementById(anchor);
                      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 30);
                  }}
                  className={`group inline-flex items-center gap-1.5 px-3.5 sm:px-4 h-9 sm:h-10 text-xs sm:text-sm font-semibold rounded-xl border transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? item.activeClass : item.idleClass
                  }`}
                >
                  <TabIcon
                    className={`w-4 h-4 shrink-0 transition-transform duration-200 group-hover:scale-105 ${
                      active ? 'text-[#F3CE73]' : item.value === 'coin' ? 'text-[#B45309]' : 'text-[#1B5E37]'
                    }`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setOrdersInitialTab('all');
                setOrdersOpen(true);
              }}
              className="group inline-flex items-center gap-1.5 px-3.5 sm:px-4 h-9 sm:h-10 text-xs sm:text-sm font-semibold rounded-xl border border-[#BFD8C6] bg-[#EDF6F0] text-[#1B5E37] hover:bg-[#E8F3EC] transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ClipboardList className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:scale-105" />
              <span>{t('Đơn hàng của tôi', 'My Orders')}</span>
            </button>
          </div>

          {pageTab === 'acc_kho' && (
            <div className="border-t border-[#D8E5DA] bg-[#FAF7EF]/90">
              <div className="max-w-6xl mx-auto px-3.5 sm:px-6 py-2 flex items-center gap-2 overflow-x-auto">
                <span className="text-xs font-semibold text-[#4F6357] whitespace-nowrap shrink-0 mr-1">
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
                  className={`group inline-flex items-center gap-1.5 px-3.5 h-8 sm:h-9 text-xs font-semibold rounded-xl border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    accKhoSubTab === 'kho_trong'
                      ? 'bg-[#1B5E37] text-white border-[#1B5E37] shadow-xs'
                      : 'bg-[#FBF3DC] text-[#7C5206] border-[#EAD28F] hover:bg-[#FEF3C7]'
                  }`}
                >
                  <PackageOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {t('Kho Trống', 'Empty Storage')} (
                    {accounts.filter((a) => a.tier === 'kho_trong').length})
                  </span>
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
                  className={`group inline-flex items-center gap-1.5 px-3.5 h-8 sm:h-9 text-xs font-semibold rounded-xl border transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                    accKhoSubTab === 'kho_co_do'
                      ? 'bg-[#1B5E37] text-white border-[#1B5E37] shadow-xs'
                      : 'bg-[#EDF6F0] text-[#1B5E37] border-[#BFD8C6] hover:bg-[#E8F3EC]'
                  }`}
                >
                  <Package className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {t('Kho Có Đồ', 'Stocked Farms')} (
                    {accounts.filter((a) => a.tier !== 'kho_trong').length})
                  </span>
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
                    'Hiện tại tạm ngừng nhận đơn mới. Bạn vẫn có thể xem lại hoặc tra cứu các đơn đã mua trước đó.',
                    'New orders are paused. You can still view and track your previous orders.'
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

        {/* Roadside Decor Pickup section at the top of the page (Admin ON/OFF + 2:1 photo managed in Admin -> Hình ảnh) */}
        {pageTab === 'all' && (
          <DecorServiceSection
            config={decorConfig}
            shopSettings={shopSettings}
            isAdmin={isAdmin}
            onSaveConfig={handleSaveDecorConfig}
            onOpenAdminImages={() => {
              setAdminInitialTab('images');
              setAdminOpen(true);
            }}
          />
        )}

        {/* Featured Discounts banner — shown ONLY on the All tab so it never intrudes into Tools or other tabs */}
        {pageTab === 'all' && discountedHighlights.length > 0 && (
          <div className="max-w-6xl mx-auto px-3.5 sm:px-6 pt-5 sm:pt-7">
            <div className="rounded-2xl border-[1.5px] border-[#FCA5A5] bg-white overflow-hidden shadow-[0_12px_32px_-16px_rgba(220,38,38,0.32)]">
              <div className="h-1.5 bg-gradient-to-r from-[#DC2626] via-[#EA580C] to-[#F59E0B]" />
              <div className="p-4 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                  <div className="flex items-center gap-2.5">
                    <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-[#DC2626] to-[#EA580C] text-white shadow-sm shrink-0">
                      <Tag className="w-4.5 h-4.5" />
                    </span>
                    <div>
                      <h2 className="font-display text-base sm:text-xl font-extrabold text-[#1A2820] leading-tight">
                        Đang giảm giá nổi bật
                      </h2>
                      <p className="text-xs text-[#526056] mt-0.5">
                        {discountedHighlights.length} sản phẩm đang ưu đãi — bấm vào để xem chi tiết
                      </p>
                    </div>
                  </div>
                </div>
                <div
                  className={
                    discountedHighlights.length === 1
                      ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'
                      : 'flex gap-3.5 sm:gap-4 overflow-x-auto pb-2 snap-x snap-mandatory sm:grid sm:grid-cols-2 lg:grid-cols-4 sm:overflow-visible sm:pb-0'
                  }
                >
                  {discountedHighlights.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        if (item.kind === 'account') {
                          handleOpenAccountDetail(item.account);
                          return;
                        }
                        const svc = item.service;
                        if (isToolService(svc)) {
                          setPageTab('tools');
                          window.setTimeout(() => {
                            document.getElementById('tools-section')?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'start',
                            });
                          }, 40);
                          return;
                        }
                        if (svc.category === 'food') {
                          setPageTab('food_materials');
                          window.setTimeout(() => {
                            document.getElementById('food-section')?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'start',
                            });
                          }, 40);
                          return;
                        }
                        if (svc.category === 'coin') {
                          setPageTab('coin');
                          window.setTimeout(() => {
                            document.getElementById('coin-section')?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'start',
                            });
                          }, 40);
                          return;
                        }
                        setServiceCategory(svc.category);
                        setPageTab('services');
                        window.setTimeout(() => {
                          document.getElementById('services')?.scrollIntoView({
                            behavior: 'smooth',
                            block: 'start',
                          });
                        }, 40);
                      }}
                      className={`group flex flex-col rounded-2xl border-[1.5px] border-[#FECACA] bg-white hover:border-[#EF4444] hover:-translate-y-0.5 dark:bg-[#162628] dark:border-[#7F1D1D]/70 dark:hover:border-[#F87171] overflow-hidden shadow-[0_8px_20px_-14px_rgba(220,38,38,0.28)] transition-all duration-200 text-left cursor-pointer ${
                        discountedHighlights.length === 1
                          ? 'w-full'
                          : 'snap-start shrink-0 w-[72vw] max-w-[270px] sm:w-auto sm:max-w-none'
                      }`}
                    >
                      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#FAF7EF] dark:bg-[#1C2F32] flex items-center justify-center">
                        {item.imageUrl ? (
                          <SafeImage
                            src={item.imageUrl}
                            fallbackSrc={
                              item.kind === 'account'
                                ? getAccountImage(item.account.imageKey, undefined, siteImages)
                                : getServiceImage(item.service.category, siteImages)
                            }
                            alt={item.title}
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                          />
                        ) : (
                          <Tag className="w-10 h-10 text-[#DC2626] opacity-70" />
                        )}
                        <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-white/95 dark:bg-[#162628]/90 text-[#1B5E37] dark:text-[#6EE7B7] text-[11px] font-bold border border-[#D8E5DA] dark:border-[#2F5256] shadow-xs">
                          {item.subtitle}
                        </span>
                        <span className="absolute top-2.5 right-2.5 px-2.5 py-1 rounded-lg text-xs font-extrabold bg-[#DC2626] text-white shadow-sm leading-none">
                          -{formatDiscountPercent(item.discountPercent)}%
                        </span>
                      </div>
                      <div className="p-3.5 flex-1 flex flex-col justify-between gap-2.5">
                        <p className="text-sm font-extrabold text-[#1A2820] leading-snug line-clamp-2">
                          {item.title}
                        </p>
                        <div className="pt-2 border-t border-[#F3F4F6] dark:border-[#2A4346] flex items-end justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-price text-base sm:text-lg font-extrabold text-[#DC2626] leading-tight tabular-nums">
                              {formatVND(item.finalPrice)}
                            </p>
                            <p className="font-price text-xs text-[#78857C] line-through tabular-nums mt-0.5">
                              {formatVND(item.originalPrice)}
                            </p>
                          </div>
                          <span className="shrink-0 inline-flex items-center px-2.5 py-1 rounded-lg bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] dark:bg-[#3B1919] dark:text-[#FCA5A5] dark:border-[#7F1D1D] text-xs font-bold group-hover:bg-[#DC2626] group-hover:text-white transition-colors">
                            Xem ngay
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

        {(pageTab === 'all' || pageTab === 'acc_kho') && (
          <AccountSection
            accounts={accounts}
            siteImages={siteImages}
            shopSettings={shopSettings}
            loading={loadingCatalog}
            showIllustrationLabel={showIllustrationLabel}
            sectionFilter={pageTab === 'acc_kho' ? accKhoSubTab : 'all'}
            savedIds={savedAccountIds}
            recentlyViewedIds={recentlyViewedIds}
            onToggleSave={handleToggleSaveAccount}
            onViewDetail={handleOpenAccountDetail}
            onAddToCart={handleAddAccount}
            onBuyNow={handleBuyNowAccount}
          />
        )}

        {(pageTab === 'all' || pageTab === 'services') && (
          <ServiceSection
            services={services}
            siteImages={siteImages}
            loading={loadingCatalog}
            activeCategory={serviceCategory}
            selectedUpgradeCategory={selectedUpgradeCategory}
            onCategoryChange={setServiceCategory}
            onAddService={handleAddService}
            onBuyNowService={handleBuyNowService}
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
            machines={machines}
            serviceMachineMap={serviceMachineMap}
            loading={loadingCatalog}
            mode="food"
            savedIds={savedServiceIds}
            onToggleSave={handleToggleSaveService}
            onAddService={handleAddService}
            onBuyNowService={handleBuyNowService}
          />
        )}

        {(pageTab === 'all' || pageTab === 'tools') && (
          <FoodAndMaterialsSections
            services={services}
            siteImages={siteImages}
            loading={loadingCatalog}
            mode="tools"
            savedIds={savedServiceIds}
            onToggleSave={handleToggleSaveService}
            onAddService={handleAddService}
            onBuyNowService={handleBuyNowService}
          />
        )}

        {(pageTab === 'all' || pageTab === 'coin') && (
          <CoinSection
            services={services}
            siteImages={siteImages}
            coinEnabled={shopSettings.coinEnabled !== false}
            coinSelfWithdrawEnabled={coinSelfWithdrawEnabled}
            isAdmin={isAdmin}
            togglingCoin={togglingCoinStatus}
            togglingCoinSelfWithdraw={togglingCoinSelfWithdraw}
            onToggleCoinEnabled={() => void handleToggleCoinEnabled()}
            onToggleCoinSelfWithdraw={() => void handleToggleCoinSelfWithdraw()}
            onAddService={handleAddService}
            onBuyNowService={handleBuyNowService}
          />
        )}

      </main>

      <AccountDetailModal
        account={selectedAccount}
        siteImages={siteImages}
        shopSettings={shopSettings}
        showIllustrationLabel={showIllustrationLabel}
        isAdmin={isAdmin}
        isSaved={selectedAccount ? savedAccountIds.includes(selectedAccount.id) : false}
        onToggleSave={handleToggleSaveAccount}
        onUpdateGmailStatus={isAdmin ? handleUpdateAccountGmailStatus : undefined}
        onClose={() => setSelectedAccount(null)}
        onAddToCart={handleAddAccount}
        onBuyNow={handleBuyNowAccount}
      />

      <CartDrawer
        open={cartOpen}
        items={cart}
        shopSettings={shopSettings}
        siteImages={siteImages}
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
        onOrderCreated={(code) => {
          showToast(`Đã lưu đơn #${code}`);
          const activeUid = customerUser?.id;
          if (activeUid) {
            fetchMyOrders(activeUid)
              .then((orders) => setMyOrders(orders))
              .catch(() => {});
          }
        }}
        onOpenLookup={(code) => {
          setLookupInitialCode(code);
          setLookupOpen(true);
        }}
      />

      <OrderLookupModal
        open={lookupOpen}
        initialCode={lookupInitialCode}
        customerUserId={customerUser?.id ?? null}
        settings={shopSettings}
        onClose={() => setLookupOpen(false)}
        onRequireSignIn={() => setAuthOpen(true)}
        onGoRenew={() => {
          setOrdersInitialTab('renewals');
          setOrdersOpen(true);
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
        initialTab={adminInitialTab}
        accounts={accounts}
        services={services}
        machines={machines}
        serviceMachineMap={serviceMachineMap}
        shopSettings={shopSettings}
        siteImages={siteImages}
        siteAvatarUrl={siteAvatarUrl}
        decorConfig={decorConfig}
        usingTemplateCatalog={usingTemplateCatalog}
        showIllustrationLabel={showIllustrationLabel}
        onToggleIllustrationLabel={handleToggleIllustrationLabel}
        onClose={() => setAdminOpen(false)}
        onRefreshCatalog={() => loadCatalog(true)}
        onSettingsUpdated={(next) => {
          setShopSettings(next);
          invalidateSupabaseCache('settings');
        }}
        onSiteImagesChanged={(next) => {
          setSiteImages(next);
          invalidateSupabaseCache('site_images');
        }}
        onSiteAvatarChanged={handleSiteAvatarChanged}
        onSaveDecorConfig={handleSaveDecorConfig}
        onMachinesChanged={(next) => setMachines(next)}
        onServiceMachineLinkChanged={(serviceId, machineId) => {
          setServiceMachineMap((prev) => ({ ...prev, [serviceId]: machineId }));
        }}
      />

      <FloatingContact
        hours={shopSettings.hours}
        shopOpen={shopSettings.isOpen !== false}
        open={chatOpen}
        onOpenChange={setChatOpen}
        cartCount={cartCount}
        cartBump={cartBump}
        onOpenCart={() => setCartOpen(true)}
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
