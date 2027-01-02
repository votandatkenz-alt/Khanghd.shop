import { TEMPLATE_ACCOUNTS, TEMPLATE_SERVICES } from '../data/catalog';
import { DEFAULT_PRODUCTION_MACHINES, mergeMachinesWithDefaults } from '../data/machines';
import {
  addDays,
  calcExactDiscountPercent,
  DEFAULT_ANNOUNCEMENT_TEXT,
  DEFAULT_BRAND_AVATAR_URL,
  DEFAULT_GMAIL_STATUS,
  DEFAULT_HERO_SUBTITLE,
  DEFAULT_SITE_AVATAR_URL,
  formatDateShort,
  getInclusiveEndDate,
  getServiceDurationDays,
  getVietnamToday,
  normalizeFarmTag,
  normalizeGmailStatus,
  parseDateShort,
  SHOP_CONTACT,
  toFarmTagKey,
} from './format';
import { getSupabaseBrowserClient, isSupabaseClientConfigured } from './supabaseSdk';
import type {
  AccountStatus,
  AccountTier,
  ActiveFarmTagRecord,
  AnnouncementColor,
  ChatMessage,
  ChatMessageType,
  ChatThread,
  DecorServiceConfig,
  EmptyBarnOrderStage,
  GmailStatus,
  HayDayAccount,
  OrderLookupRecord,
  OrderRecord,
  OrderStatus,
  OrderType,
  PaymentMethod,
  ProductionMachine,
  SeasonTheme,
  ServiceCategory,
  ServicePackage,
  ShopSettings,
  SiteImageKey,
  SiteImageMap,
} from '../types/store';

// ============================================================================
// CACHE & BANDWIDTH OPTIMIZATION (5-min localStorage + in-memory dedup)
// ============================================================================
export const SUPABASE_CATALOG_CACHE_KEY = 'khanghd_sb_catalog_cache_v1';
const CACHE_TTL_MS = 5 * 60 * 1000;

interface CacheEntry<T> {
  ts: number;
  data: T;
}

const memCache = new Map<string, CacheEntry<unknown>>();
const inflight = new Map<string, Promise<unknown>>();

function readCache<T>(key: string): T | null {
  const mem = memCache.get(key) as CacheEntry<T> | undefined;
  if (mem && Date.now() - mem.ts < CACHE_TTL_MS) {
    return mem.data;
  }
  try {
    const raw = window.localStorage.getItem(`${SUPABASE_CATALOG_CACHE_KEY}_${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (parsed && typeof parsed.ts === 'number' && Date.now() - parsed.ts < CACHE_TTL_MS) {
      memCache.set(key, parsed);
      return parsed.data;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

function writeCache<T>(key: string, data: T): void {
  const entry: CacheEntry<T> = { ts: Date.now(), data };
  memCache.set(key, entry);
  try {
    window.localStorage.setItem(`${SUPABASE_CATALOG_CACHE_KEY}_${key}`, JSON.stringify(entry));
  } catch {
    // ignore quota overflow
  }
}

export function invalidateSupabaseCache(key?: 'accounts' | 'services' | 'settings' | 'site_images'): void {
  if (key) {
    memCache.delete(key);
    try {
      window.localStorage.removeItem(`${SUPABASE_CATALOG_CACHE_KEY}_${key}`);
    } catch {
      // ignore
    }
    return;
  }
  memCache.clear();
  try {
    for (const k of ['accounts', 'services', 'settings', 'site_images']) {
      window.localStorage.removeItem(`${SUPABASE_CATALOG_CACHE_KEY}_${k}`);
    }
    window.localStorage.removeItem('khanghd_catalog_cache_v1');
  } catch {
    // ignore
  }
}

async function dedupe<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inflight.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const p = fn().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

function requireSupabase() {
  const sb = getSupabaseBrowserClient();
  if (!sb) {
    throw new Error(
      'Chưa cấu hình VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY. Vui lòng xem hướng dẫn SUPABASE_SETUP.md.'
    );
  }
  return sb;
}

// ============================================================================
// ROW MAPPERS (snake_case DB <-> camelCase App)
// ============================================================================
function toDateOrNull(val: unknown): Date | null {
  if (!val) return null;
  const d = new Date(String(val));
  return Number.isFinite(d.getTime()) ? d : null;
}

function parseImageUrlArray(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
      .map((u) => u.trim());
  }
  if (typeof raw === 'string' && raw.trim().startsWith('[')) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
          .map((u) => u.trim());
      }
    } catch {
      return [];
    }
  }
  return [];
}

function mapAccount(row: Record<string, unknown>): HayDayAccount {
  const imageUrls = parseImageUrlArray(row.image_urls);
  const rawPrimary = typeof row.image_url === 'string' ? row.image_url.trim() : '';
  const primaryImg = rawPrimary || imageUrls[0] || undefined;
  return {
    id: String(row.id),
    code: String(row.code),
    title: String(row.title ?? row.code),
    tier: (row.tier as AccountTier) || 'kho_co_do',
    level: Number(row.level ?? 1),
    barn: Number(row.barn ?? 50),
    silo: Number(row.silo ?? 50),
    coins: Number(row.coins ?? 0),
    diamonds: Number(row.diamonds ?? 0),
    landExpanded: Number(row.land_expanded ?? 0),
    townLevel: Number(row.town_level ?? 0),
    machinesUnlocked: Number(row.machines_unlocked ?? 0),
    price: Number(row.price ?? 0),
    status: (row.status as AccountStatus) || 'available',
    imageKey: String(row.image_key ?? 'starter') as HayDayAccount['imageKey'],
    imageUrl: primaryImg,
    imageUrls,
    highlights: String(row.highlights ?? ''),
    supercellStatus: String(row.supercell_status ?? ''),
    discountPercent: Number(row.discount_percent ?? 0),
    stockCount: Number(row.stock_count ?? 1),
    warehouseContents: typeof row.warehouse_contents === 'string' ? row.warehouse_contents : undefined,
    diamondsRandom: Boolean(row.diamonds_random),
    landNote: typeof row.land_note === 'string' ? row.land_note : undefined,
    farmInfo: typeof row.farm_info === 'string' ? row.farm_info : undefined,
    hasWarranty: Boolean(row.has_warranty),
    hasLockWarranty60: Boolean(row.has_lock_warranty_60),
    hasLockWarranty58: Boolean(row.has_lock_warranty_58),
    depositAmount: row.deposit_amount == null ? undefined : Number(row.deposit_amount),
    source: 'firestore',
  };
}

function mapService(row: Record<string, unknown>): ServicePackage {
  return {
    id: String(row.id),
    code: String(row.code),
    category: (row.category as ServiceCategory) || 'barn',
    title: String(row.title ?? row.code),
    description: String(row.description ?? ''),
    unitLabel: String(row.unit_label ?? ''),
    price: Number(row.price ?? 0),
    etaText: String(row.eta_text ?? ''),
    materialsSummary: String(row.materials_summary ?? ''),
    active: row.active !== false,
    sortOrder: Number(row.sort_order ?? 0),
    inStock: row.in_stock !== false,
    discountPercent: Number(row.discount_percent ?? 0),
    imageUrl:
      typeof row.image_url === 'string' && row.image_url.trim()
        ? row.image_url.trim()
        : undefined,
    source: 'firestore',
  };
}

function mapOrder(row: Record<string, unknown>): OrderRecord {
  return {
    id: String(row.id),
    orderCode: String(row.order_code),
    userId: String(row.user_id),
    customerEmail: String(row.customer_email ?? ''),
    customerName: String(row.customer_name ?? ''),
    contactPhone: String(row.contact_phone ?? ''),
    zaloPhone: typeof row.zalo_phone === 'string' ? row.zalo_phone : String(row.contact_phone ?? ''),
    orderType: (row.order_type as OrderType) || 'service',
    farmTag: String(row.farm_tag ?? ''),
    itemsSummary: String(row.items_summary ?? ''),
    itemCount: Number(row.item_count ?? 1),
    totalPrice: Number(row.total_price ?? 0),
    paymentMethod: (row.payment_method as PaymentMethod) || 'contact',
    note: String(row.note ?? ''),
    adminNote: String(row.admin_note ?? ''),
    status: (row.status as OrderStatus) || 'pending',
    friendRequestSent: Boolean(row.friend_request_sent),
    friendRequestLevel: String(row.friend_request_level ?? ''),
    friendRequestUpdated: Boolean(row.friend_request_updated),
    friendMissingReported: Boolean(row.friend_missing_reported),
    friendMissingNote: String(row.friend_missing_note ?? ''),
    itemMissingReported: Boolean(row.item_missing_reported),
    itemMissingNote: String(row.item_missing_note ?? ''),
    listingPhotoUrl: typeof row.listing_photo_url === 'string' ? row.listing_photo_url : '',
    itemsListed: Boolean(row.items_listed),
    listingDateText: typeof row.listing_date_text === 'string' ? row.listing_date_text : '',
    paymentConfirmedByAdmin: Boolean(row.payment_confirmed_by_admin),
    isEmptyBarnOrder: Boolean(row.is_empty_barn_order),
    depositAmount: row.deposit_amount == null ? undefined : Number(row.deposit_amount),
    remainingAmount: row.remaining_amount == null ? undefined : Number(row.remaining_amount),
    emptyBarnStage: (row.empty_barn_stage as EmptyBarnOrderStage) || undefined,
    createdAt: toDateOrNull(row.created_at),
    updatedAt: toDateOrNull(row.updated_at),
  };
}

function mapOrderLookup(row: Record<string, unknown>): OrderLookupRecord {
  return {
    orderCode: String(row.order_code),
    userId: String(row.user_id),
    status: (row.status as OrderStatus) || 'pending',
    itemsSummary: String(row.items_summary ?? ''),
    farmTag: String(row.farm_tag ?? ''),
    startDateText: String(row.start_date_text ?? ''),
    endDateText: String(row.end_date_text ?? ''),
    totalDays: Number(row.total_days ?? 0),
    paymentMethod: (row.payment_method as PaymentMethod) || 'contact',
    totalPrice: Number(row.total_price ?? 0),
    friendRequestSent: Boolean(row.friend_request_sent),
    friendRequestLevel: String(row.friend_request_level ?? ''),
    friendRequestUpdated: Boolean(row.friend_request_updated),
    friendMissingReported: Boolean(row.friend_missing_reported),
    friendMissingNote: String(row.friend_missing_note ?? ''),
    itemMissingReported: Boolean(row.item_missing_reported),
    itemMissingNote: String(row.item_missing_note ?? ''),
    listingPhotoUrl: '',
    itemsListed: Boolean(row.items_listed),
    listingDateText: typeof row.listing_date_text === 'string' ? row.listing_date_text : '',
    paymentConfirmedByAdmin: Boolean(row.payment_confirmed_by_admin),
    isEmptyBarnOrder: Boolean(row.is_empty_barn_order),
    depositAmount: row.deposit_amount == null ? undefined : Number(row.deposit_amount),
    remainingAmount: row.remaining_amount == null ? undefined : Number(row.remaining_amount),
    emptyBarnStage: (row.empty_barn_stage as EmptyBarnOrderStage) || undefined,
    createdAt: toDateOrNull(row.created_at),
    updatedAt: toDateOrNull(row.updated_at),
  };
}

function mapChatThread(row: Record<string, unknown>): ChatThread {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    customerEmail: String(row.customer_email ?? ''),
    customerName: String(row.customer_name ?? ''),
    lastMessage: String(row.last_message ?? ''),
    lastSender: row.last_sender === 'admin' ? 'admin' : 'customer',
    unreadForAdmin: Number(row.unread_for_admin ?? 0),
    unreadForCustomer: Number(row.unread_for_customer ?? 0),
    activeOrderCode: String(row.active_order_code ?? ''),
    orderKind: (String(row.order_kind ?? '') as ChatThread['orderKind']) || '',
    paymentConfirmed: Boolean(row.payment_confirmed),
    billSubmitted: Boolean(row.bill_submitted),
    deliveryChoice: (String(row.delivery_choice ?? '') as ChatThread['deliveryChoice']) || '',
    deliveryValue: String(row.delivery_value ?? ''),
    stockReadyNotified: Boolean(row.stock_ready_notified),
    createdAt: toDateOrNull(row.created_at),
    updatedAt: toDateOrNull(row.updated_at),
  };
}

function mapChatMessage(row: Record<string, unknown>): ChatMessage {
  return {
    id: String(row.id),
    threadId: String(row.thread_id),
    senderId: String(row.sender_id),
    senderRole: row.sender_role === 'admin' ? 'admin' : 'customer',
    type: (row.type as ChatMessageType) || 'text',
    text: String(row.text ?? ''),
    imageUrl: typeof row.image_url === 'string' ? row.image_url : undefined,
    metaCode: typeof row.meta_code === 'string' ? row.meta_code : undefined,
    createdAt: toDateOrNull(row.created_at),
  };
}

// ============================================================================
// CATALOG: ACCOUNTS & SERVICES (with 5-min cache)
// ============================================================================
const ACCOUNT_COLS =
  'id,code,title,tier,level,barn,silo,coins,diamonds,land_expanded,town_level,machines_unlocked,price,status,image_key,image_url,image_urls,highlights,supercell_status,discount_percent,stock_count,warehouse_contents,diamonds_random,land_note,farm_info,has_warranty,has_lock_warranty_60,has_lock_warranty_58,deposit_amount';

const SERVICE_COLS =
  'id,code,category,title,description,unit_label,price,eta_text,materials_summary,active,sort_order,in_stock,discount_percent,image_url';

const EXACT_DISCOUNT_KEY = '__exact_discounts__';
const GMAIL_STATUS_KEY = '__account_gmail_statuses__';
const DECOR_CONFIG_KEY = '__decor_service_config__';
const HERO_SUBTITLE_KEY = '__hero_subtitle__';
const SITE_AVATAR_KEY = '__site_avatar__';
const COIN_SELF_WITHDRAW_KEY = '__coin_self_withdraw_enabled__';
const PRODUCTION_MACHINES_KEY = '__production_machines__';
const SERVICE_MACHINE_MAP_KEY = '__service_machine_map__';
let exactDiscountCache: { data: Record<string, number>; ts: number } | null = null;
let gmailStatusCache: { data: Record<string, GmailStatus>; ts: number } | null = null;

export const DEFAULT_DECOR_CONFIG: DecorServiceConfig = {
  enabled: true,
  imageUrl: '',
  caption: 'Đồ decor sau khi lấy',
  price: 10000,
  timeText: '5 - 10 phút',
  requirementText: 'gửi acc kèm gmail (không gửi mật khẩu)',
};

function applyExactDiscount(
  id: string,
  price: number,
  dbPct: number,
  exactMap: Record<string, number>
): { discountPercent: number; discountAmount?: number } {
  const rawAmt = Math.round(Number(exactMap[id] ?? 0));
  if (rawAmt > 0 && price > 0) {
    const clampedAmt = Math.min(price > 1000 ? price - 1000 : price, rawAmt);
    return {
      discountAmount: clampedAmt,
      discountPercent: calcExactDiscountPercent(price, clampedAmt),
    };
  }
  return { discountPercent: dbPct };
}

async function fetchExactDiscountMap(
  sb: ReturnType<typeof requireSupabase>,
  forceRefresh = false
): Promise<Record<string, number>> {
  if (!forceRefresh && exactDiscountCache && Date.now() - exactDiscountCache.ts < 60_000) {
    return exactDiscountCache.data;
  }
  try {
    const { data, error } = await sb
      .from('site_images')
      .select('image_url')
      .eq('image_key', EXACT_DISCOUNT_KEY)
      .maybeSingle();
    if (error || !data?.image_url) {
      exactDiscountCache = { data: {}, ts: Date.now() };
      return {};
    }
    const parsed = JSON.parse(String(data.image_url)) as Record<string, unknown>;
    const clean: Record<string, number> = {};
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        const num = Math.round(Number(v));
        if (k && Number.isFinite(num) && num > 0) clean[k] = num;
      }
    }
    exactDiscountCache = { data: clean, ts: Date.now() };
    return clean;
  } catch {
    return exactDiscountCache?.data ?? {};
  }
}

async function saveExactDiscountEntry(
  sb: ReturnType<typeof requireSupabase>,
  id: string,
  discountAmount: number | undefined
): Promise<void> {
  try {
    const current = { ...(await fetchExactDiscountMap(sb, true)) };
    const cleanAmt = Math.round(Number(discountAmount ?? 0));
    if (cleanAmt > 0) {
      current[id] = cleanAmt;
    } else {
      delete current[id];
    }
    await sb.from('site_images').upsert(
      {
        image_key: EXACT_DISCOUNT_KEY,
        image_url: JSON.stringify(current),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'image_key' }
    );
    exactDiscountCache = { data: current, ts: Date.now() };
  } catch {
    // Non-fatal fallback; DB discount_percent still persisted
  }
}

async function fetchGmailStatusMap(
  sb: ReturnType<typeof requireSupabase>,
  forceRefresh = false
): Promise<Record<string, GmailStatus>> {
  if (!forceRefresh && gmailStatusCache && Date.now() - gmailStatusCache.ts < 60_000) {
    return gmailStatusCache.data;
  }
  try {
    const { data, error } = await sb
      .from('site_images')
      .select('image_url')
      .eq('image_key', GMAIL_STATUS_KEY)
      .maybeSingle();
    if (error || !data?.image_url) {
      gmailStatusCache = { data: {}, ts: Date.now() };
      return {};
    }
    const parsed = JSON.parse(String(data.image_url)) as Record<string, unknown>;
    const clean: Record<string, GmailStatus> = {};
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (k) clean[k] = normalizeGmailStatus(v);
      }
    }
    gmailStatusCache = { data: clean, ts: Date.now() };
    return clean;
  } catch {
    return gmailStatusCache?.data ?? {};
  }
}

async function saveAccountGmailStatusEntry(
  sb: ReturnType<typeof requireSupabase>,
  id: string,
  gmailStatus: GmailStatus | null
): Promise<void> {
  const current = { ...(await fetchGmailStatusMap(sb, true)) };
  if (gmailStatus === null) {
    delete current[id];
  } else {
    current[id] = normalizeGmailStatus(gmailStatus);
  }
  const { error } = await sb.from('site_images').upsert(
    {
      image_key: GMAIL_STATUS_KEY,
      image_url: JSON.stringify(current),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'image_key' }
  );
  if (error) throw new Error(error.message);
  gmailStatusCache = { data: current, ts: Date.now() };
}

export async function updateAccountGmailStatus(
  id: string,
  gmailStatus: GmailStatus
): Promise<GmailStatus> {
  const clean = normalizeGmailStatus(gmailStatus);
  if (!isSupabaseClientConfigured()) {
    invalidateSupabaseCache('accounts');
    return clean;
  }
  const sb = requireSupabase();
  await saveAccountGmailStatusEntry(sb, id, clean);
  invalidateSupabaseCache('accounts');
  return clean;
}

export async function fetchAccounts(forceRefresh = false): Promise<HayDayAccount[]> {
  if (!isSupabaseClientConfigured()) {
    return TEMPLATE_ACCOUNTS.map((a) => ({
      ...a,
      gmailStatus: normalizeGmailStatus(a.gmailStatus),
    }));
  }
  if (!forceRefresh) {
    const cached = readCache<HayDayAccount[]>('accounts');
    if (cached && cached.length > 0) return cached;
  }
  return dedupe('accounts', async () => {
    const sb = requireSupabase();
    const [{ data, error }, exactMap, gmailMap] = await Promise.all([
      sb
        .from('accounts')
        .select(ACCOUNT_COLS)
        .order('created_at', { ascending: false })
        .limit(200),
      fetchExactDiscountMap(sb, forceRefresh),
      fetchGmailStatusMap(sb, forceRefresh),
    ]);
    if (error) throw new Error(error.message);
    const list = (data ?? []).map((r) => {
      const acc = mapAccount(r as Record<string, unknown>);
      const merged = applyExactDiscount(acc.id, acc.price, acc.discountPercent ?? 0, exactMap);
      return {
        ...acc,
        ...merged,
        gmailStatus: normalizeGmailStatus(gmailMap[acc.id] ?? DEFAULT_GMAIL_STATUS),
      };
    });
    if (list.length > 0) writeCache('accounts', list);
    return list;
  });
}

export async function fetchServicePackages(forceRefresh = false): Promise<ServicePackage[]> {
  if (!isSupabaseClientConfigured()) return TEMPLATE_SERVICES;
  if (!forceRefresh) {
    const cached = readCache<ServicePackage[]>('services');
    if (cached && cached.length > 0) return cached;
  }
  return dedupe('services', async () => {
    const sb = requireSupabase();
    const [{ data, error }, exactMap] = await Promise.all([
      sb
        .from('services')
        .select(SERVICE_COLS)
        .order('sort_order', { ascending: true })
        .limit(200),
      fetchExactDiscountMap(sb, forceRefresh),
    ]);
    if (error) throw new Error(error.message);
    const list = (data ?? []).map((r) => {
      const svc = mapService(r as Record<string, unknown>);
      const merged = applyExactDiscount(svc.id, svc.price, svc.discountPercent ?? 0, exactMap);
      return { ...svc, ...merged };
    });
    if (list.length > 0) writeCache('services', list);
    return list;
  });
}

export async function seedCatalogToFirestore(): Promise<{ accounts: number; services: number }> {
  // Now seeds directly to Supabase (kept export name for UI compatibility)
  const sb = requireSupabase();
  const nowIso = new Date().toISOString();

  const accRows = TEMPLATE_ACCOUNTS.map((a) => ({
    id: a.id,
    code: a.code,
    title: a.title,
    tier: a.tier,
    level: a.level,
    barn: a.barn,
    silo: a.silo,
    coins: a.coins,
    diamonds: a.diamonds,
    land_expanded: a.landExpanded,
    town_level: a.townLevel,
    machines_unlocked: a.machinesUnlocked,
    price: a.price,
    status: a.status,
    image_key: a.imageKey,
    image_url: a.imageUrl ?? null,
    image_urls: a.imageUrls ?? [],
    highlights: a.highlights,
    supercell_status: a.supercellStatus,
    discount_percent: a.discountPercent ?? 0,
    stock_count: a.stockCount ?? 1,
    warehouse_contents: a.warehouseContents ?? null,
    diamonds_random: Boolean(a.diamondsRandom),
    land_note: a.landNote ?? null,
    farm_info: a.farmInfo ?? null,
    has_warranty: Boolean(a.hasWarranty),
    has_lock_warranty_60: Boolean(a.hasLockWarranty60),
    has_lock_warranty_58: Boolean(a.hasLockWarranty58),
    deposit_amount: a.depositAmount ?? null,
    updated_at: nowIso,
  }));

  const svcRows = TEMPLATE_SERVICES.map((s) => ({
    id: s.id,
    code: s.code,
    category: s.category,
    title: s.title,
    description: s.description,
    unit_label: s.unitLabel,
    price: s.price,
    eta_text: s.etaText,
    materials_summary: s.materialsSummary,
    active: s.active,
    sort_order: s.sortOrder,
    in_stock: s.inStock !== false,
    discount_percent: s.discountPercent ?? 0,
    image_url: s.imageUrl ?? null,
    updated_at: nowIso,
  }));

  const [existingAccRes, existingSvcRes] = await Promise.all([
    sb.from('accounts').select('id,code'),
    sb.from('services').select('id,code'),
  ]);
  if (existingAccRes.error) throw new Error(existingAccRes.error.message);
  if (existingSvcRes.error) throw new Error(existingSvcRes.error.message);

  const existingAccIds = new Set((existingAccRes.data ?? []).map((r) => String(r.id)));
  const existingAccCodes = new Set(
    (existingAccRes.data ?? []).map((r) => String(r.code ?? '').trim().toUpperCase())
  );
  const existingSvcIds = new Set((existingSvcRes.data ?? []).map((r) => String(r.id)));
  const existingSvcCodes = new Set(
    (existingSvcRes.data ?? []).map((r) => String(r.code ?? '').trim().toUpperCase())
  );

  const missingAccRows = accRows.filter(
    (r) => !existingAccIds.has(r.id) && !existingAccCodes.has(String(r.code).trim().toUpperCase())
  );
  const missingSvcRows = svcRows.filter(
    (r) => !existingSvcIds.has(r.id) && !existingSvcCodes.has(String(r.code).trim().toUpperCase())
  );

  const [accRes, svcRes] = await Promise.all([
    missingAccRows.length > 0
      ? sb.from('accounts').insert(missingAccRows)
      : Promise.resolve({ error: null }),
    missingSvcRows.length > 0
      ? sb.from('services').insert(missingSvcRows)
      : Promise.resolve({ error: null }),
  ]);

  if (accRes.error) throw new Error(accRes.error.message);
  if (svcRes.error) throw new Error(svcRes.error.message);

  invalidateSupabaseCache('accounts');
  invalidateSupabaseCache('services');
  return { accounts: missingAccRows.length, services: missingSvcRows.length };
}

export interface UpsertAccountInput {
  id?: string;
  code: string;
  title: string;
  tier: AccountTier;
  level: number;
  barn: number;
  silo: number;
  coins: number;
  diamonds: number;
  diamondsRandom?: boolean;
  landExpanded: number;
  landNote?: string;
  townLevel: number;
  machinesUnlocked: number;
  price: number;
  depositAmount?: number;
  status: AccountStatus;
  imageKey: HayDayAccount['imageKey'];
  imageUrl?: string;
  imageUrls?: string[];
  warehouseContents?: string;
  farmInfo?: string;
  hasWarranty?: boolean;
  hasLockWarranty60?: boolean;
  hasLockWarranty58?: boolean;
  discountPercent?: number;
  discountAmount?: number;
  stockCount?: number;
  highlights: string;
  supercellStatus: string;
  gmailStatus?: GmailStatus;
}

export async function saveAccount(input: UpsertAccountInput): Promise<void> {
  const sb = requireSupabase();
  const id = input.id || `acc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const urls = Array.isArray(input.imageUrls)
    ? input.imageUrls.filter((u) => typeof u === 'string' && u.trim()).slice(0, 6)
    : [];
  const primary = input.imageUrl?.trim() || urls[0] || null;

  const cleanPct = Math.max(0, Math.min(95, Math.round((input.discountPercent ?? 0) * 10000) / 10000));
  const payload = {
    id,
    code: input.code.trim().toUpperCase(),
    title: input.title.trim(),
    tier: input.tier,
    level: Math.max(1, Math.round(input.level)),
    barn: Math.max(0, Math.round(input.barn)),
    silo: Math.max(0, Math.round(input.silo)),
    coins: Math.max(0, Math.round(input.coins)),
    diamonds: Math.max(0, Math.round(input.diamonds)),
    diamonds_random: Boolean(input.diamondsRandom),
    land_expanded: Math.max(0, Math.round(input.landExpanded)),
    land_note: input.landNote?.trim() || null,
    town_level: Math.max(0, Math.round(input.townLevel)),
    machines_unlocked: Math.max(0, Math.round(input.machinesUnlocked)),
    price: Math.max(0, Math.round(input.price)),
    deposit_amount: input.depositAmount == null ? null : Math.max(0, Math.round(input.depositAmount)),
    status: input.status,
    image_key: input.imageKey,
    image_url: primary,
    image_urls: urls,
    warehouse_contents: input.warehouseContents?.trim() || null,
    farm_info: input.farmInfo?.trim() || null,
    has_warranty: Boolean(input.hasWarranty),
    has_lock_warranty_60: Boolean(input.hasLockWarranty60),
    has_lock_warranty_58: Boolean(input.hasLockWarranty58),
    discount_percent: cleanPct,
    stock_count: Math.max(0, Math.round(input.stockCount ?? 1)),
    highlights: input.highlights.trim(),
    supercell_status: input.supercellStatus.trim(),
    updated_at: new Date().toISOString(),
  };
  let { error } = await sb.from('accounts').upsert(payload, { onConflict: 'id' });
  if (
    error &&
    /invalid input syntax for type integer/i.test(error.message) &&
    !Number.isInteger(cleanPct)
  ) {
    ({ error } = await sb
      .from('accounts')
      .upsert({ ...payload, discount_percent: Math.round(cleanPct) }, { onConflict: 'id' }));
  }
  if (error) throw new Error(error.message);
  await saveExactDiscountEntry(
    sb,
    id,
    input.discountAmount !== undefined
      ? input.discountAmount
      : cleanPct > 0
      ? Math.round((input.price * cleanPct) / 100)
      : 0
  );
  await saveAccountGmailStatusEntry(sb, id, normalizeGmailStatus(input.gmailStatus));
  invalidateSupabaseCache('accounts');
}

export async function updateAccountQuickFields(
  id: string,
  patch: {
    status?: AccountStatus;
    stockCount?: number;
    discountPercent?: number;
    discountAmount?: number;
    price?: number;
    title?: string;
    depositAmount?: number;
    hasWarranty?: boolean;
    hasLockWarranty60?: boolean;
    hasLockWarranty58?: boolean;
    imageUrl?: string | null;
    imageUrls?: string[];
    gmailStatus?: GmailStatus;
  }
): Promise<void> {
  const sb = requireSupabase();
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.status !== undefined) row.status = patch.status;
  if (patch.stockCount !== undefined) row.stock_count = Math.max(0, Math.round(patch.stockCount));
  if (patch.discountPercent !== undefined) {
    row.discount_percent = Math.max(0, Math.min(95, Math.round(patch.discountPercent * 10000) / 10000));
  }
  if (patch.price !== undefined) row.price = Math.max(0, Math.round(patch.price));
  if (patch.title !== undefined) row.title = patch.title.trim();
  if (patch.depositAmount !== undefined) {
    row.deposit_amount = Math.max(0, Math.round(patch.depositAmount));
  }
  if (patch.hasWarranty !== undefined) row.has_warranty = Boolean(patch.hasWarranty);
  if (patch.hasLockWarranty60 !== undefined) row.has_lock_warranty_60 = Boolean(patch.hasLockWarranty60);
  if (patch.hasLockWarranty58 !== undefined) row.has_lock_warranty_58 = Boolean(patch.hasLockWarranty58);
  if (patch.imageUrls !== undefined) {
    const cleanUrls = patch.imageUrls.filter((u) => typeof u === 'string' && u.trim()).slice(0, 6);
    row.image_urls = cleanUrls;
    row.image_url =
      patch.imageUrl !== undefined ? (patch.imageUrl ? patch.imageUrl.trim() : null) : cleanUrls[0] ?? null;
  } else if (patch.imageUrl !== undefined) {
    row.image_url = patch.imageUrl ? patch.imageUrl.trim() : null;
  }
  let { error } = await sb.from('accounts').update(row).eq('id', id);
  if (
    error &&
    /invalid input syntax for type integer/i.test(error.message) &&
    typeof row.discount_percent === 'number' &&
    !Number.isInteger(row.discount_percent)
  ) {
    ({ error } = await sb
      .from('accounts')
      .update({ ...row, discount_percent: Math.round(row.discount_percent) })
      .eq('id', id));
  }
  if (error) throw new Error(error.message);
  if (patch.discountAmount !== undefined) {
    await saveExactDiscountEntry(sb, id, patch.discountAmount);
  } else if (patch.discountPercent !== undefined && patch.discountPercent <= 0) {
    await saveExactDiscountEntry(sb, id, 0);
  }
  if (patch.gmailStatus !== undefined) {
    await saveAccountGmailStatusEntry(sb, id, normalizeGmailStatus(patch.gmailStatus));
  }
  invalidateSupabaseCache('accounts');
}

export async function removeAccount(id: string): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb.from('accounts').delete().eq('id', id);
  if (error) throw new Error(error.message);
  await saveAccountGmailStatusEntry(sb, id, null).catch(() => {});
  invalidateSupabaseCache('accounts');
}

export interface UpsertServiceInput {
  id?: string;
  code: string;
  category: ServiceCategory;
  title: string;
  description: string;
  unitLabel: string;
  price: number;
  etaText: string;
  materialsSummary: string;
  inStock?: boolean;
  active?: boolean;
  discountPercent?: number;
  discountAmount?: number;
  imageUrl?: string;
  sortOrder: number;
}

export async function saveServicePackage(input: UpsertServiceInput): Promise<string> {
  const sb = requireSupabase();
  const id = input.id || `svc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const cleanPct = Math.max(0, Math.min(95, Math.round((input.discountPercent ?? 0) * 10000) / 10000));
  const payload = {
    id,
    code: input.code.trim().toUpperCase(),
    category: input.category,
    title: input.title.trim(),
    description: input.description.trim(),
    unit_label: input.unitLabel.trim(),
    price: Math.max(0, Math.round(input.price)),
    eta_text: input.etaText.trim(),
    materials_summary: input.materialsSummary.trim(),
    active: input.active !== false,
    in_stock: input.inStock !== false,
    discount_percent: cleanPct,
    image_url: input.imageUrl?.trim() || null,
    sort_order: Math.round(input.sortOrder),
    updated_at: new Date().toISOString(),
  };
  let { error } = await sb.from('services').upsert(payload, { onConflict: 'id' });
  if (error && /invalid input syntax for type integer/i.test(error.message) && !Number.isInteger(cleanPct)) {
    ({ error } = await sb
      .from('services')
      .upsert({ ...payload, discount_percent: Math.round(cleanPct) }, { onConflict: 'id' }));
  }
  if (error) throw new Error(error.message);
  await saveExactDiscountEntry(
    sb,
    id,
    input.discountAmount !== undefined
      ? input.discountAmount
      : cleanPct > 0
      ? Math.round((input.price * cleanPct) / 100)
      : 0
  );
  invalidateSupabaseCache('services');
  return id;
}

export async function updateServiceQuickFields(
  id: string,
  patch: {
    inStock?: boolean;
    discountPercent?: number;
    discountAmount?: number;
    price?: number;
    imageUrl?: string | null;
  }
): Promise<void> {
  const sb = requireSupabase();
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.inStock !== undefined) row.in_stock = patch.inStock;
  if (patch.discountPercent !== undefined) {
    row.discount_percent = Math.max(0, Math.min(95, Math.round(patch.discountPercent * 10000) / 10000));
  }
  if (patch.price !== undefined) row.price = Math.max(0, Math.round(patch.price));
  if (patch.imageUrl !== undefined) {
    row.image_url = patch.imageUrl ? patch.imageUrl.trim() : null;
  }
  let { error } = await sb.from('services').update(row).eq('id', id);
  if (
    error &&
    /invalid input syntax for type integer/i.test(error.message) &&
    typeof row.discount_percent === 'number' &&
    !Number.isInteger(row.discount_percent)
  ) {
    ({ error } = await sb
      .from('services')
      .update({ ...row, discount_percent: Math.round(row.discount_percent) })
      .eq('id', id));
  }
  if (error) throw new Error(error.message);
  if (patch.discountAmount !== undefined) {
    await saveExactDiscountEntry(sb, id, patch.discountAmount);
  } else if (patch.discountPercent !== undefined && patch.discountPercent <= 0) {
    await saveExactDiscountEntry(sb, id, 0);
  }
  invalidateSupabaseCache('services');
}

export async function removeServicePackage(id: string): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb.from('services').delete().eq('id', id);
  if (error) throw new Error(error.message);
  invalidateSupabaseCache('services');
}

// ============================================================================
// SHOP SETTINGS & SITE IMAGES (with 5-min cache)
// ============================================================================
export async function fetchShopSettings(forceRefresh = false): Promise<ShopSettings | null> {
  if (!isSupabaseClientConfigured()) return null;
  if (!forceRefresh) {
    const cached = readCache<ShopSettings>('settings');
    if (cached) return cached;
  }
  return dedupe('settings', async () => {
    const sb = requireSupabase();
    const { data, error } = await sb
      .from('shop_settings')
      .select(
        'brand,zalo,hours,bank_name,bank_account,bank_holder,is_open,announcement_text,announcement_enabled,announcement_color,coin_enabled,wallet_payment_enabled,min_topup_amount,season_theme,show_illustration_label'
      )
      .eq('id', 'main')
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return null;
    const settings: ShopSettings = {
      brand: String(data.brand || SHOP_CONTACT.brand),
      zalo: String(data.zalo || SHOP_CONTACT.zalo),
      hours: String(data.hours || SHOP_CONTACT.hours),
      bankName: String(data.bank_name || SHOP_CONTACT.bankName),
      bankAccount: String(data.bank_account || SHOP_CONTACT.bankAccount),
      bankHolder: String(data.bank_holder || SHOP_CONTACT.bankHolder),
      isOpen: data.is_open !== false,
      announcementText: String(data.announcement_text || DEFAULT_ANNOUNCEMENT_TEXT),
      announcementEnabled: data.announcement_enabled !== false,
      announcementColor: (data.announcement_color as AnnouncementColor) || 'sunset',
      coinEnabled: data.coin_enabled !== false,
      walletPaymentEnabled: false,
      minTopupAmount: Number(data.min_topup_amount ?? 2000),
      seasonTheme: (data.season_theme as SeasonTheme) || 'default',
      showIllustrationLabel: data.show_illustration_label !== false,
    };
    writeCache('settings', settings);
    return settings;
  });
}

export async function saveShopSettings(settings: ShopSettings): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb.from('shop_settings').upsert(
    {
      id: 'main',
      brand: settings.brand.trim() || SHOP_CONTACT.brand,
      zalo: settings.zalo.trim(),
      hours: settings.hours.trim(),
      bank_name: settings.bankName.trim(),
      bank_account: settings.bankAccount.trim(),
      bank_holder: settings.bankHolder.trim(),
      is_open: settings.isOpen,
      announcement_text: (settings.announcementText ?? '').trim() || DEFAULT_ANNOUNCEMENT_TEXT,
      announcement_enabled: settings.announcementEnabled,
      announcement_color: settings.announcementColor ?? 'sunset',
      coin_enabled: settings.coinEnabled !== false,
      wallet_payment_enabled: false,
      min_topup_amount: Math.max(1000, Math.round(settings.minTopupAmount ?? 2000)),
      season_theme: settings.seasonTheme ?? 'default',
      show_illustration_label: settings.showIllustrationLabel !== false,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) throw new Error(error.message);
  invalidateSupabaseCache('settings');
}

export async function fetchSiteImages(forceRefresh = false): Promise<SiteImageMap> {
  if (!isSupabaseClientConfigured()) return {};
  if (!forceRefresh) {
    const cached = readCache<SiteImageMap>('site_images');
    if (cached) return cached;
  }
  return dedupe('site_images', async () => {
    const sb = requireSupabase();
    const { data, error } = await sb.from('site_images').select('image_key,image_url').limit(100);
    if (error) throw new Error(error.message);
    const map: SiteImageMap = {};
    for (const row of data ?? []) {
      if (
        row.image_key &&
        row.image_url &&
        row.image_key !== EXACT_DISCOUNT_KEY &&
        row.image_key !== GMAIL_STATUS_KEY &&
        row.image_key !== DECOR_CONFIG_KEY &&
        row.image_key !== HERO_SUBTITLE_KEY &&
        row.image_key !== SITE_AVATAR_KEY &&
        row.image_key !== COIN_SELF_WITHDRAW_KEY &&
        row.image_key !== PRODUCTION_MACHINES_KEY &&
        row.image_key !== SERVICE_MACHINE_MAP_KEY
      ) {
        map[row.image_key as SiteImageKey] = String(row.image_url);
      }
    }
    writeCache('site_images', map);
    return map;
  });
}

export async function fetchDecorServiceConfig(forceRefresh = false): Promise<DecorServiceConfig> {
  if (!isSupabaseClientConfigured()) {
    try {
      const raw = window.localStorage.getItem('khanghd_decor_config_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<DecorServiceConfig>;
        return { ...DEFAULT_DECOR_CONFIG, ...parsed };
      }
    } catch {
      // ignore
    }
    return DEFAULT_DECOR_CONFIG;
  }
  const cacheKey = 'decor_config';
  if (!forceRefresh) {
    const cached = readCache<DecorServiceConfig>(cacheKey);
    if (cached) return cached;
  }
  const sb = requireSupabase();
  try {
    const { data, error } = await sb
      .from('site_images')
      .select('image_url')
      .eq('image_key', DECOR_CONFIG_KEY)
      .maybeSingle();
    if (error || !data?.image_url) {
      return DEFAULT_DECOR_CONFIG;
    }
    const parsed = JSON.parse(String(data.image_url)) as Partial<DecorServiceConfig>;
    const merged: DecorServiceConfig = {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : DEFAULT_DECOR_CONFIG.enabled,
      imageUrl: typeof parsed.imageUrl === 'string' ? parsed.imageUrl.trim() : '',
      caption:
        typeof parsed.caption === 'string' && parsed.caption.trim()
          ? parsed.caption.trim()
          : DEFAULT_DECOR_CONFIG.caption,
      price:
        typeof parsed.price === 'number' && Number.isFinite(parsed.price) && parsed.price >= 0
          ? Math.round(parsed.price)
          : DEFAULT_DECOR_CONFIG.price,
      timeText:
        typeof parsed.timeText === 'string' && parsed.timeText.trim()
          ? parsed.timeText.trim()
          : DEFAULT_DECOR_CONFIG.timeText,
      requirementText:
        typeof parsed.requirementText === 'string' && parsed.requirementText.trim()
          ? parsed.requirementText.trim()
          : DEFAULT_DECOR_CONFIG.requirementText,
    };
    writeCache(cacheKey, merged);
    try {
      window.localStorage.setItem('khanghd_decor_config_v1', JSON.stringify(merged));
    } catch {
      // ignore storage quota errors
    }
    return merged;
  } catch {
    return DEFAULT_DECOR_CONFIG;
  }
}

export async function saveDecorServiceConfig(next: DecorServiceConfig): Promise<void> {
  try {
    window.localStorage.setItem('khanghd_decor_config_v1', JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  if (!isSupabaseClientConfigured()) return;
  const sb = requireSupabase();
  const { error } = await sb.from('site_images').upsert(
    {
      image_key: DECOR_CONFIG_KEY,
      image_url: JSON.stringify(next),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'image_key' }
  );
  if (error) throw new Error(error.message);
  memCache.delete('decor_config');
  try {
    window.localStorage.removeItem(`${SUPABASE_CATALOG_CACHE_KEY}_decor_config`);
  } catch {
    // ignore
  }
}

export async function fetchHeroSubtitle(forceRefresh = false): Promise<string> {
  if (!isSupabaseClientConfigured()) {
    try {
      const local = window.localStorage.getItem('khanghd_hero_subtitle_v1');
      if (local && local.trim()) return local.trim();
    } catch {
      // ignore
    }
    return DEFAULT_HERO_SUBTITLE;
  }
  const cacheKey = 'hero_subtitle';
  if (!forceRefresh) {
    const cached = readCache<string>(cacheKey);
    if (cached && cached.trim()) return cached;
  }
  const sb = requireSupabase();
  try {
    const { data, error } = await sb
      .from('site_images')
      .select('image_url')
      .eq('image_key', HERO_SUBTITLE_KEY)
      .maybeSingle();
    if (error || !data?.image_url) return DEFAULT_HERO_SUBTITLE;
    const val = String(data.image_url).trim() || DEFAULT_HERO_SUBTITLE;
    writeCache(cacheKey, val);
    return val;
  } catch {
    return DEFAULT_HERO_SUBTITLE;
  }
}

export async function saveHeroSubtitle(text: string): Promise<string> {
  const clean = text.trim() || DEFAULT_HERO_SUBTITLE;
  try {
    window.localStorage.setItem('khanghd_hero_subtitle_v1', clean);
  } catch {
    // ignore
  }
  if (!isSupabaseClientConfigured()) return clean;
  const sb = requireSupabase();
  const { error } = await sb.from('site_images').upsert(
    {
      image_key: HERO_SUBTITLE_KEY,
      image_url: clean,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'image_key' }
  );
  if (error) throw new Error(error.message);
  memCache.delete('hero_subtitle');
  try {
    window.localStorage.removeItem(`${SUPABASE_CATALOG_CACHE_KEY}_hero_subtitle`);
  } catch {
    // ignore
  }
  return clean;
}

export async function fetchSiteAvatar(forceRefresh = false): Promise<string> {
  const normalize = (raw: string | null | undefined): string => {
    const val = (raw ?? '').trim();
    if (!val || val === DEFAULT_BRAND_AVATAR_URL) return DEFAULT_SITE_AVATAR_URL;
    return val;
  };
  if (!isSupabaseClientConfigured()) {
    try {
      const local = window.localStorage.getItem('khanghd_site_avatar_v1');
      if (local && local.trim()) return normalize(local);
    } catch {
      // ignore
    }
    return DEFAULT_SITE_AVATAR_URL;
  }
  const cacheKey = 'site_avatar';
  if (!forceRefresh) {
    const cached = readCache<string>(cacheKey);
    if (cached && cached.trim()) return normalize(cached);
  }
  const sb = requireSupabase();
  try {
    const { data, error } = await sb
      .from('site_images')
      .select('image_url')
      .eq('image_key', SITE_AVATAR_KEY)
      .maybeSingle();
    if (error || !data?.image_url) return DEFAULT_SITE_AVATAR_URL;
    const val = normalize(String(data.image_url));
    writeCache(cacheKey, val);
    return val;
  } catch {
    return DEFAULT_SITE_AVATAR_URL;
  }
}

export async function saveSiteAvatar(url: string): Promise<string> {
  const clean = url.trim() || DEFAULT_SITE_AVATAR_URL;
  try {
    window.localStorage.setItem('khanghd_site_avatar_v1', clean);
  } catch {
    // ignore
  }
  if (!isSupabaseClientConfigured()) return clean;
  const sb = requireSupabase();
  const { error } = await sb.from('site_images').upsert(
    {
      image_key: SITE_AVATAR_KEY,
      image_url: clean,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'image_key' }
  );
  if (error) throw new Error(error.message);
  memCache.delete('site_avatar');
  try {
    window.localStorage.removeItem(`${SUPABASE_CATALOG_CACHE_KEY}_site_avatar`);
  } catch {
    // ignore
  }
  return clean;
}

export async function fetchCoinSelfWithdrawEnabled(forceRefresh = false): Promise<boolean> {
  if (!isSupabaseClientConfigured()) {
    try {
      const local = window.localStorage.getItem('khanghd_coin_self_withdraw_v1');
      if (local === '0') return false;
    } catch {
      // ignore
    }
    return true;
  }
  const cacheKey = 'coin_self_withdraw_enabled';
  if (!forceRefresh) {
    const cached = readCache<boolean>(cacheKey);
    if (typeof cached === 'boolean') return cached;
  }
  const sb = requireSupabase();
  try {
    const { data, error } = await sb
      .from('site_images')
      .select('image_url')
      .eq('image_key', COIN_SELF_WITHDRAW_KEY)
      .maybeSingle();
    if (error || !data?.image_url) return true;
    const enabled = String(data.image_url).trim() !== '0';
    writeCache(cacheKey, enabled);
    return enabled;
  } catch {
    return true;
  }
}

export async function saveCoinSelfWithdrawEnabled(enabled: boolean): Promise<boolean> {
  try {
    window.localStorage.setItem('khanghd_coin_self_withdraw_v1', enabled ? '1' : '0');
  } catch {
    // ignore
  }
  if (!isSupabaseClientConfigured()) return enabled;
  const sb = requireSupabase();
  const { error } = await sb.from('site_images').upsert(
    {
      image_key: COIN_SELF_WITHDRAW_KEY,
      image_url: enabled ? '1' : '0',
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'image_key' }
  );
  if (error) throw new Error(error.message);
  writeCache('coin_self_withdraw_enabled', enabled);
  return enabled;
}

export async function fetchProductionMachines(
  forceRefresh = false
): Promise<ProductionMachine[]> {
  const readLocal = (): ProductionMachine[] => {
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
    return mergeMachinesWithDefaults(DEFAULT_PRODUCTION_MACHINES);
  };

  if (!isSupabaseClientConfigured()) {
    return readLocal();
  }
  const cacheKey = 'production_machines';
  if (!forceRefresh) {
    const cached = readCache<ProductionMachine[]>(cacheKey);
    if (cached && cached.length > 0) return mergeMachinesWithDefaults(cached);
  }
  const sb = requireSupabase();
  try {
    const { data, error } = await sb
      .from('site_images')
      .select('image_url')
      .eq('image_key', PRODUCTION_MACHINES_KEY)
      .maybeSingle();
    if (error || !data?.image_url) {
      return readLocal();
    }
    const parsed = JSON.parse(String(data.image_url)) as ProductionMachine[];
    const merged = mergeMachinesWithDefaults(Array.isArray(parsed) ? parsed : []);
    writeCache(cacheKey, merged);
    try {
      window.localStorage.setItem('khanghd_machines_v1', JSON.stringify(merged));
    } catch {
      // ignore quota overflow
    }
    return merged;
  } catch {
    return readLocal();
  }
}

export async function saveProductionMachines(
  machines: ProductionMachine[]
): Promise<ProductionMachine[]> {
  const normalized = mergeMachinesWithDefaults(machines);
  try {
    window.localStorage.setItem('khanghd_machines_v1', JSON.stringify(normalized));
  } catch {
    // ignore quota overflow
  }
  if (!isSupabaseClientConfigured()) return normalized;
  const sb = requireSupabase();
  const { error } = await sb.from('site_images').upsert(
    {
      image_key: PRODUCTION_MACHINES_KEY,
      image_url: JSON.stringify(normalized),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'image_key' }
  );
  if (error) throw new Error(error.message);
  writeCache('production_machines', normalized);
  return normalized;
}

export async function fetchServiceMachineMap(
  forceRefresh = false
): Promise<Record<string, string>> {
  const readLocal = (): Record<string, string> => {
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
  };

  if (!isSupabaseClientConfigured()) {
    return readLocal();
  }
  const cacheKey = 'service_machine_map';
  if (!forceRefresh) {
    const cached = readCache<Record<string, string>>(cacheKey);
    if (cached && typeof cached === 'object') return cached;
  }
  const sb = requireSupabase();
  try {
    const { data, error } = await sb
      .from('site_images')
      .select('image_url')
      .eq('image_key', SERVICE_MACHINE_MAP_KEY)
      .maybeSingle();
    if (error || !data?.image_url) {
      return readLocal();
    }
    const parsed = JSON.parse(String(data.image_url)) as Record<string, unknown>;
    const clean: Record<string, string> = {};
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (k && typeof v === 'string') clean[k] = v.trim();
      }
    }
    writeCache(cacheKey, clean);
    try {
      window.localStorage.setItem('khanghd_service_machine_map_v1', JSON.stringify(clean));
    } catch {
      // ignore quota overflow
    }
    return clean;
  } catch {
    return readLocal();
  }
}

export async function saveServiceMachineLink(
  serviceId: string,
  machineId: string
): Promise<Record<string, string>> {
  const cleanSvcId = serviceId.trim();
  const cleanMachineId = machineId.trim();
  if (!cleanSvcId) return fetchServiceMachineMap(false);

  const current = { ...(await fetchServiceMachineMap(true)) };
  current[cleanSvcId] = cleanMachineId;
  try {
    window.localStorage.setItem('khanghd_service_machine_map_v1', JSON.stringify(current));
  } catch {
    // ignore quota overflow
  }
  if (!isSupabaseClientConfigured()) return current;
  const sb = requireSupabase();
  const { error } = await sb.from('site_images').upsert(
    {
      image_key: SERVICE_MACHINE_MAP_KEY,
      image_url: JSON.stringify(current),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'image_key' }
  );
  if (error) throw new Error(error.message);
  writeCache('service_machine_map', current);
  return current;
}

export async function saveSiteImage(key: SiteImageKey, url: string): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb.from('site_images').upsert(
    {
      image_key: key,
      image_url: url.trim(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'image_key' }
  );
  if (error) throw new Error(error.message);
  invalidateSupabaseCache('site_images');
}

export async function resetSiteImage(key: SiteImageKey): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb.from('site_images').delete().eq('image_key', key);
  if (error) throw new Error(error.message);
  invalidateSupabaseCache('site_images');
}

// ============================================================================
// ACTIVE FARM TAGS
// ============================================================================
export async function checkActiveFarmTag(rawTag: string): Promise<ActiveFarmTagRecord | null> {
  if (!isSupabaseClientConfigured()) return null;
  const tagKey = toFarmTagKey(rawTag);
  if (tagKey.length < 4) return null;
  const sb = requireSupabase();
  const { data, error } = await sb
    .from('active_farm_tags')
    .select('tag_key,farm_tag,package_title,order_code,end_date_text,user_id,active')
    .eq('tag_key', tagKey)
    .maybeSingle();
  if (error || !data || !data.active) return null;
  if (typeof data.end_date_text === 'string' && data.end_date_text) {
    const endDate = parseDateShort(data.end_date_text);
    if (endDate && endDate < getVietnamToday()) return null;
  }
  return {
    tagKey: String(data.tag_key),
    farmTag: String(data.farm_tag),
    packageTitle: String(data.package_title),
    orderCode: String(data.order_code),
    endDateText: typeof data.end_date_text === 'string' ? data.end_date_text : undefined,
    userId: String(data.user_id),
    active: Boolean(data.active),
  };
}

export async function releaseActiveFarmTag(rawTag: string): Promise<void> {
  const tagKey = toFarmTagKey(rawTag);
  if (tagKey.length < 4) return;
  const sb = requireSupabase();
  await sb.from('active_farm_tags').delete().eq('tag_key', tagKey);
}

export async function releaseActiveFarmTagsCsv(farmTagCsv?: string): Promise<void> {
  if (!farmTagCsv) return;
  const tags = farmTagCsv
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  await Promise.all(tags.map((t) => releaseActiveFarmTag(t)));
}

// ============================================================================
// ORDERS (CRUD + Realtime + PII-free Public Lookup RPC)
// ============================================================================
export interface CreateOrderInput {
  orderCode: string;
  customerName: string;
  contactPhone: string;
  zaloPhone?: string;
  orderType: OrderType;
  farmTag: string;
  itemsSummary: string;
  itemCount: number;
  totalPrice: number;
  paymentMethod: PaymentMethod;
  note: string;
  startDateText?: string;
  endDateText?: string;
  totalDays?: number;
  tagLocks?: Array<{
    farmTag: string;
    packageTitle: string;
    endDateText?: string;
  }>;
}

export async function createOrder(input: CreateOrderInput): Promise<string> {
  const sb = requireSupabase();
  const { data: sessData } = await sb.auth.getSession();
  const user = sessData.session?.user;
  if (!user) {
    throw new Error('Vui lòng đăng nhập để lưu đơn hàng.');
  }
  const cleanCode = input.orderCode.trim().toUpperCase().replace(/^#+/, '');
  const id = `ord_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const nowIso = new Date().toISOString();

  const { error } = await sb.from('orders').insert({
    id,
    order_code: cleanCode,
    user_id: user.id,
    customer_email: (user.email || '').toLowerCase(),
    customer_name: input.customerName.trim().slice(0, 120),
    contact_phone: input.contactPhone.trim().slice(0, 40),
    zalo_phone: (input.zaloPhone || input.contactPhone).trim().slice(0, 40),
    order_type: input.orderType,
    farm_tag: input.farmTag.trim().slice(0, 160),
    items_summary: input.itemsSummary.trim().slice(0, 1000),
    item_count: Math.max(1, Math.round(input.itemCount)),
    total_price: Math.max(0, Math.round(input.totalPrice)),
    payment_method: 'contact',
    note: input.note.trim().slice(0, 2000),
    admin_note: '',
    status: 'pending',
    source_type: 'registered',
    created_by_admin: false,
    payment_confirmed_by_admin: false,
    start_date_text: input.startDateText || '',
    end_date_text: input.endDateText || '',
    total_days: input.totalDays ?? 0,
    created_at: nowIso,
    updated_at: nowIso,
  });
  if (error) throw new Error(error.message);

  if (Array.isArray(input.tagLocks) && input.tagLocks.length > 0) {
    const lockRows = input.tagLocks
      .map((l) => {
        const tagKey = toFarmTagKey(l.farmTag);
        if (tagKey.length < 4) return null;
        return {
          tag_key: tagKey,
          farm_tag: normalizeFarmTag(l.farmTag),
          package_title: l.packageTitle.slice(0, 180),
          order_code: cleanCode,
          end_date_text: l.endDateText || null,
          user_id: user.id,
          active: true,
          updated_at: nowIso,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    if (lockRows.length > 0) {
      await sb.from('active_farm_tags').upsert(lockRows, { onConflict: 'tag_key' });
    }
  }
  return id;
}

export async function fetchMyOrders(uid: string): Promise<OrderRecord[]> {
  if (!isSupabaseClientConfigured() || !uid) return [];
  const sb = requireSupabase();
  const { data, error } = await sb
    .from('orders')
    .select('*')
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => mapOrder(r as Record<string, unknown>));
}

export function subscribeMyOrders(
  uid: string,
  onData: (orders: OrderRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const sb = getSupabaseBrowserClient();
  if (!sb || !uid) {
    onData([]);
    return () => {};
  }
  let active = true;

  const refresh = () => {
    void fetchMyOrders(uid)
      .then((list) => {
        if (active) onData(list);
      })
      .catch((err) => {
        if (active && onError) onError(err);
      });
  };
  refresh();

  let channel: ReturnType<typeof sb.channel> | null = null;
  try {
    channel = sb
      .channel(`my-orders-${uid}-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'orders', filter: `user_id=eq.${uid}` },
        () => refresh()
      )
      .subscribe();
  } catch (err) {
    if (onError) onError(err);
  }

  return () => {
    active = false;
    if (channel) {
      try {
        void sb.removeChannel(channel);
      } catch {
        // Ignore cleanup errors
      }
    }
  };
}

export async function fetchAllOrdersForAdmin(): Promise<OrderRecord[]> {
  if (!isSupabaseClientConfigured()) return [];
  const sb = requireSupabase();
  const { data, error } = await sb
    .from('orders')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(300);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => mapOrder(r as Record<string, unknown>));
}

export function subscribeAllOrdersForAdmin(
  onData: (orders: OrderRecord[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const sb = getSupabaseBrowserClient();
  if (!sb) {
    onData([]);
    return () => {};
  }
  let active = true;

  const refresh = () => {
    void fetchAllOrdersForAdmin()
      .then((list) => {
        if (active) onData(list);
      })
      .catch((err) => {
        if (active && onError) onError(err);
      });
  };
  refresh();

  let channel: ReturnType<typeof sb.channel> | null = null;
  try {
    channel = sb
      .channel(`admin-all-orders-${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, () => refresh())
      .subscribe();
  } catch (err) {
    if (onError) onError(err);
  }

  return () => {
    active = false;
    if (channel) {
      try {
        void sb.removeChannel(channel);
      } catch {
        // Ignore cleanup errors
      }
    }
  };
}

export async function lookupOrderByCode(rawCode: string): Promise<OrderLookupRecord | null> {
  return lookupOrderByCodeOrFarmTag(rawCode);
}

export async function lookupOrderByCodeOrFarmTag(rawQuery: string): Promise<OrderLookupRecord | null> {
  const q = rawQuery.trim();
  if (q.length < 4 || !isSupabaseClientConfigured()) return null;
  const sb = requireSupabase();
  const { data, error } = await sb.rpc('lookup_order_public', { query_text: q });
  if (error || !Array.isArray(data) || data.length === 0) return null;
  return mapOrderLookup(data[0] as Record<string, unknown>);
}

export async function cancelMyOrder(
  orderId: string,
  _orderCode?: string,
  farmTag?: string
): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb
    .from('orders')
    .update({ status: 'cancelled', updated_at: new Date().toISOString() })
    .eq('id', orderId)
    .eq('status', 'pending');
  if (error) throw new Error(error.message);
  await releaseActiveFarmTagsCsv(farmTag);
}

export async function adminUpdateOrder(
  orderId: string,
  status: OrderStatus,
  adminNote: string,
  _orderCode?: string,
  farmTag?: string
): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb
    .from('orders')
    .update({
      status,
      admin_note: adminNote.trim().slice(0, 2000),
      updated_at: new Date().toISOString(),
    })
    .eq('id', orderId);
  if (error) throw new Error(error.message);
  if (status === 'cancelled' || status === 'completed') {
    await releaseActiveFarmTagsCsv(farmTag);
  }
}

export async function adminUpdateEmptyBarnOrderStage(
  order: OrderRecord,
  stage: EmptyBarnOrderStage,
  adminNote?: string
): Promise<void> {
  const sb = requireSupabase();
  const nextStatus: OrderStatus = stage === 'delivered' ? 'completed' : 'processing';
  const patch: Record<string, unknown> = {
    empty_barn_stage: stage,
    status: nextStatus,
    updated_at: new Date().toISOString(),
  };
  if (typeof adminNote === 'string') patch.admin_note = adminNote.trim().slice(0, 2000);
  const { error } = await sb.from('orders').update(patch).eq('id', order.id);
  if (error) throw new Error(error.message);
}

export interface AdminCreateExternalOrderInput {
  orderCode: string;
  customerName: string;
  zaloPhone?: string;
  orderType: OrderType;
  farmTag?: string;
  itemsSummary: string;
  totalPrice: number;
  startDateText?: string;
  endDateText?: string;
  totalDays?: number;
  adminNote?: string;
  status?: 'pending' | 'processing' | 'completed';
  paymentConfirmedByAdmin?: boolean;
}

export async function adminCreateExternalOrder(
  input: AdminCreateExternalOrderInput
): Promise<{ id: string; orderCode: string }> {
  const sb = requireSupabase();
  const { data: sessData } = await sb.auth.getSession();
  const uid = sessData.session?.user?.id || 'admin';
  const cleanCode = input.orderCode
    .trim()
    .toUpperCase()
    .replace(/^#+/, '')
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 28);
  const id = `ext_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const nowIso = new Date().toISOString();
  const days = Math.max(0, Math.round(input.totalDays ?? 0));
  const start = getVietnamToday();
  const startDateText = input.startDateText || (days > 0 ? formatDateShort(start) : '');
  const endDateText = input.endDateText || (days > 0 ? formatDateShort(getInclusiveEndDate(start, days)) : '');

  const { error } = await sb.from('orders').insert({
    id,
    order_code: cleanCode,
    user_id: uid,
    customer_email: '',
    customer_name: input.customerName.trim() || 'Khách mua ngoài',
    contact_phone: (input.zaloPhone || '').trim(),
    zalo_phone: (input.zaloPhone || '').trim(),
    order_type: input.orderType,
    farm_tag: input.farmTag ? normalizeFarmTag(input.farmTag) : '',
    items_summary: input.itemsSummary.trim(),
    item_count: 1,
    total_price: Math.max(0, Math.round(input.totalPrice)),
    payment_method: 'contact',
    note: 'Đơn khách mua bên ngoài (Admin tạo)',
    admin_note: (input.adminNote || '').trim(),
    status: input.status || 'processing',
    source_type: 'guest_external',
    created_by_admin: true,
    payment_confirmed_by_admin: input.paymentConfirmedByAdmin !== false,
    start_date_text: startDateText,
    end_date_text: endDateText,
    total_days: days,
    created_at: nowIso,
    updated_at: nowIso,
  });
  if (error) throw new Error(error.message);

  if (input.farmTag && days > 0) {
    const tagKey = toFarmTagKey(input.farmTag);
    if (tagKey.length >= 4) {
      await sb.from('active_farm_tags').upsert(
        {
          tag_key: tagKey,
          farm_tag: normalizeFarmTag(input.farmTag),
          package_title: input.itemsSummary.trim().slice(0, 180),
          order_code: cleanCode,
          end_date_text: endDateText || null,
          user_id: uid,
          active: true,
          updated_at: nowIso,
        },
        { onConflict: 'tag_key' }
      );
    }
  }
  return { id, orderCode: cleanCode };
}

export async function adminDeleteOrder(
  orderId: string,
  _orderCode?: string,
  farmTag?: string
): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb.from('orders').delete().eq('id', orderId);
  if (error) throw new Error(error.message);
  await releaseActiveFarmTagsCsv(farmTag);
}

export async function adminConfirmServiceOrderPayment(order: OrderRecord): Promise<void> {
  const sb = requireSupabase();
  const nowIso = new Date().toISOString();
  const days = getServiceDurationDays(order.itemsSummary, order.itemsSummary) ?? 0;
  const start = getVietnamToday();
  const patch: Record<string, unknown> = {
    payment_confirmed_by_admin: true,
    status: order.status === 'pending' ? 'processing' : order.status,
    updated_at: nowIso,
  };
  if (days > 0) {
    patch.start_date_text = formatDateShort(start);
    patch.end_date_text = formatDateShort(addDays(start, Math.max(0, days - 1)));
    patch.total_days = days;
  }
  const { error } = await sb.from('orders').update(patch).eq('id', order.id);
  if (error) throw new Error(error.message);
}

export async function adminConfirmFriendRequestSent(
  order: OrderRecord,
  level: string,
  isUpdate?: boolean
): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb
    .from('orders')
    .update({
      friend_request_sent: true,
      friend_request_level: level.trim().slice(0, 40),
      friend_request_updated: Boolean(isUpdate),
      friend_missing_reported: false,
      friend_missing_note: '',
      updated_at: new Date().toISOString(),
    })
    .eq('id', order.id);
  if (error) throw new Error(error.message);
}

export async function adminApplyFixedFriendLevelToCustomer(
  orders: OrderRecord[],
  level: string,
  isUpdate?: boolean,
  onlyUnset?: boolean
): Promise<number> {
  const sb = requireSupabase();
  const targets = orders.filter((o) => {
    if (o.status === 'cancelled' || o.status === 'completed' || o.isEmptyBarnOrder) return false;
    if (onlyUnset && o.friendRequestSent && o.friendRequestLevel?.trim()) return false;
    return true;
  });
  if (targets.length === 0) return 0;
  const ids = targets.map((o) => o.id);
  const { error } = await sb
    .from('orders')
    .update({
      friend_request_sent: true,
      friend_request_level: level.trim().slice(0, 40),
      friend_request_updated: Boolean(isUpdate),
      friend_missing_reported: false,
      friend_missing_note: '',
      updated_at: new Date().toISOString(),
    })
    .in('id', ids);
  if (error) throw new Error(error.message);
  return ids.length;
}

export async function reportFriendRequestMissing(params: {
  orderCode: string;
  orderId?: string;
  note?: string;
}): Promise<void> {
  const sb = requireSupabase();
  const query = sb.from('orders').update({
    friend_missing_reported: true,
    friend_missing_note: (params.note || 'Chưa thấy gửi kết bạn').slice(0, 300),
    updated_at: new Date().toISOString(),
  });
  const { error } = params.orderId
    ? await query.eq('id', params.orderId)
    : await query.eq('order_code', params.orderCode.trim().toUpperCase());
  if (error) throw new Error(error.message);
}

export async function reportItemMissing(params: {
  orderCode: string;
  orderId?: string;
  note?: string;
}): Promise<void> {
  const sb = requireSupabase();
  const query = sb.from('orders').update({
    item_missing_reported: true,
    item_missing_note: (params.note || 'Chưa thấy treo đồ').slice(0, 300),
    updated_at: new Date().toISOString(),
  });
  const { error } = params.orderId
    ? await query.eq('id', params.orderId)
    : await query.eq('order_code', params.orderCode.trim().toUpperCase());
  if (error) throw new Error(error.message);
}

export async function adminUpdateOrderListing(params: {
  order: OrderRecord;
  listingPhotoUrl: string;
  itemsListed: boolean;
  listingDateText: string;
}): Promise<void> {
  const sb = requireSupabase();
  const { error } = await sb
    .from('orders')
    .update({
      listing_photo_url: '',
      items_listed: params.itemsListed,
      listing_date_text: params.listingDateText.trim().slice(0, 40),
      ...(params.itemsListed ? { item_missing_reported: false, item_missing_note: '' } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq('id', params.order.id);
  if (error) throw new Error(error.message);
}

export async function adminMarkAllServiceOrdersListed(
  orders: OrderRecord[],
  listingDateText: string
): Promise<number> {
  const sb = requireSupabase();
  const targets = orders.filter(
    (o) =>
      o.status !== 'cancelled' &&
      o.status !== 'completed' &&
      !o.isEmptyBarnOrder &&
      (o.orderType === 'service' || o.orderType === 'mixed')
  );
  if (targets.length === 0) return 0;
  const ids = targets.map((o) => o.id);
  const { error } = await sb
    .from('orders')
    .update({
      items_listed: true,
      listing_date_text: listingDateText.trim().slice(0, 40),
      item_missing_reported: false,
      item_missing_note: '',
      updated_at: new Date().toISOString(),
    })
    .in('id', ids);
  if (error) throw new Error(error.message);
  return ids.length;
}

// ============================================================================
// CHAT THREADS & MESSAGES (Supabase Realtime)
// ============================================================================
export function subscribeAllChatThreadsForAdmin(
  onData: (threads: ChatThread[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const sb = getSupabaseBrowserClient();
  if (!sb) {
    onData([]);
    return () => {};
  }
  let active = true;

  const refresh = () => {
    try {
      void sb
        .from('chat_threads')
        .select('*')
        .order('updated_at', { ascending: false })
        .limit(150)
        .then(
          ({ data, error }) => {
            if (!active) return;
            if (error) {
              if (onError) onError(error);
              return;
            }
            onData((data ?? []).map((r) => mapChatThread(r as Record<string, unknown>)));
          },
          (err) => {
            if (active && onError) onError(err);
          }
        );
    } catch (err) {
      if (active && onError) onError(err);
    }
  };
  refresh();

  let channel: ReturnType<typeof sb.channel> | null = null;
  try {
    channel = sb
      .channel(`admin-chat-threads-${Date.now()}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_threads' }, () => refresh())
      .subscribe();
  } catch (err) {
    if (onError) onError(err);
  }

  return () => {
    active = false;
    if (channel) {
      try {
        void sb.removeChannel(channel);
      } catch {
        // Ignore cleanup errors
      }
    }
  };
}

export function subscribeChatMessages(
  threadId: string,
  onData: (messages: ChatMessage[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const sb = getSupabaseBrowserClient();
  if (!sb || !threadId) {
    onData([]);
    return () => {};
  }
  let active = true;

  const refresh = () => {
    try {
      void sb
        .from('chat_messages')
        .select('*')
        .eq('thread_id', threadId)
        .order('created_at', { ascending: true })
        .limit(200)
        .then(
          ({ data, error }) => {
            if (!active) return;
            if (error) {
              if (onError) onError(error);
              return;
            }
            onData((data ?? []).map((r) => mapChatMessage(r as Record<string, unknown>)));
          },
          (err) => {
            if (active && onError) onError(err);
          }
        );
    } catch (err) {
      if (active && onError) onError(err);
    }
  };
  refresh();

  let channel: ReturnType<typeof sb.channel> | null = null;
  try {
    channel = sb
      .channel(`chat-messages-${threadId}-${Date.now()}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'chat_messages', filter: `thread_id=eq.${threadId}` },
        () => refresh()
      )
      .subscribe();
  } catch (err) {
    if (onError) onError(err);
  }

  return () => {
    active = false;
    if (channel) {
      try {
        void sb.removeChannel(channel);
      } catch {
        // Ignore cleanup errors
      }
    }
  };
}

export async function sendChatMessage(input: {
  threadId: string;
  senderRole: 'customer' | 'admin';
  text: string;
  type?: ChatMessageType;
  imageUrl?: string;
  metaCode?: string;
}): Promise<void> {
  const sb = requireSupabase();
  const { data: sessData } = await sb.auth.getSession();
  const senderId = sessData.session?.user?.id || input.senderRole;
  const id = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const nowIso = new Date().toISOString();
  const cleanText = input.text.trim().slice(0, 4000);

  const { error } = await sb.from('chat_messages').insert({
    id,
    thread_id: input.threadId,
    sender_id: senderId,
    sender_role: input.senderRole,
    type: input.type || 'text',
    text: cleanText,
    image_url: input.imageUrl || null,
    meta_code: input.metaCode || null,
    created_at: nowIso,
  });
  if (error) throw new Error(error.message);

  const { data: thread } = await sb
    .from('chat_threads')
    .select('unread_for_admin,unread_for_customer')
    .eq('id', input.threadId)
    .maybeSingle();

  await sb
    .from('chat_threads')
    .update({
      last_message: cleanText.slice(0, 200),
      last_sender: input.senderRole,
      unread_for_admin:
        input.senderRole === 'customer' ? Number(thread?.unread_for_admin ?? 0) + 1 : 0,
      unread_for_customer:
        input.senderRole === 'admin' ? Number(thread?.unread_for_customer ?? 0) + 1 : 0,
      updated_at: nowIso,
    })
    .eq('id', input.threadId);
}

export async function adminConfirmOrderPayment(
  threadId: string,
  orderCode: string,
  _orderKind?: string
): Promise<void> {
  const sb = requireSupabase();
  const nowIso = new Date().toISOString();
  await sb
    .from('chat_threads')
    .update({ payment_confirmed: true, updated_at: nowIso })
    .eq('id', threadId);
  if (orderCode) {
    await sb
      .from('orders')
      .update({ payment_confirmed_by_admin: true, status: 'processing', updated_at: nowIso })
      .eq('order_code', orderCode.trim().toUpperCase());
  }
  await sendChatMessage({
    threadId,
    senderRole: 'admin',
    type: 'system',
    text: `Shop đã xác nhận thanh toán cho đơn #${orderCode}.`,
    metaCode: orderCode,
  });
}

export async function adminNotifyStockReady(threadId: string, orderCode: string): Promise<void> {
  const sb = requireSupabase();
  await sb
    .from('chat_threads')
    .update({ stock_ready_notified: true, updated_at: new Date().toISOString() })
    .eq('id', threadId);
  await sendChatMessage({
    threadId,
    senderRole: 'admin',
    type: 'stock_ready',
    text: `Đơn #${orderCode} đã sẵn sàng! Vui lòng liên hệ Zalo/Facebook để nhận.`,
    metaCode: orderCode,
  });
}

export async function markChatRead(threadId: string, reader: 'customer' | 'admin'): Promise<void> {
  const sb = requireSupabase();
  const patch =
    reader === 'admin'
      ? { unread_for_admin: 0, updated_at: new Date().toISOString() }
      : { unread_for_customer: 0, updated_at: new Date().toISOString() };
  await sb.from('chat_threads').update(patch).eq('id', threadId);
}
