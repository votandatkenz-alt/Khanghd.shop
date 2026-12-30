// Server-only Supabase REST helper (keeps SUPABASE_SERVICE_ROLE_KEY strictly on the server).

const ALLOWED_SUPABASE_HOST_SUFFIX = '.supabase.co';

export const ALLOWED_TABLES = {
  accounts: 'id',
  services: 'id',
  shop_settings: 'id',
  site_images: 'image_key',
  orders: 'id',
  wallets: 'uid',
  topup_requests: 'id',
  wallet_transactions: 'id',
  active_farm_tags: 'tag_key',
  chat_threads: 'id',
  chat_messages: 'id',
};

export function getSupabaseServerConfig() {
  const rawUrl = String(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (!rawUrl || !serviceKey) {
    return { configured: false, baseUrl: '', host: '', serviceKey: '' };
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { configured: false, baseUrl: '', host: '', serviceKey: '' };
  }

  // Strictly allow only HTTPS *.supabase.co hosts to prevent SSRF
  if (parsed.protocol !== 'https:' || !parsed.hostname.toLowerCase().endsWith(ALLOWED_SUPABASE_HOST_SUFFIX)) {
    return { configured: false, baseUrl: '', host: '', serviceKey: '' };
  }

  return {
    configured: true,
    baseUrl: parsed.origin,
    host: parsed.hostname,
    serviceKey,
  };
}

export function inspectSupabaseKeyKind(key) {
  const k = String(key || '').trim();
  if (k.startsWith('sb_secret_')) return 'secret';
  if (k.startsWith('sb_publishable_')) return 'publishable';
  const parts = k.split('.');
  if (parts.length === 3 && k.startsWith('eyJ')) {
    try {
      const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      if (payload && payload.role === 'service_role') return 'service_role';
      if (payload && payload.role === 'anon') return 'anon';
      return 'unknown_jwt';
    } catch {
      return 'unknown_jwt';
    }
  }
  return 'unknown';
}

export async function supabaseRestFetch(pathWithQuery, options = {}) {
  const cfg = getSupabaseServerConfig();
  if (!cfg.configured) {
    throw new Error('Supabase server environment variables are not configured.');
  }

  const cleanPath = String(pathWithQuery || '').startsWith('/')
    ? String(pathWithQuery)
    : `/${String(pathWithQuery || '')}`;

  const keyKind = inspectSupabaseKeyKind(cfg.serviceKey);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const headers = {
      apikey: cfg.serviceKey,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    };
    // Legacy JWT keys (service_role/anon) need Authorization: Bearer; new sb_secret_ keys use apikey only.
    if (keyKind !== 'secret' && keyKind !== 'publishable') {
      headers.Authorization = `Bearer ${cfg.serviceKey}`;
    }
    const resp = await fetch(`${cfg.baseUrl}/rest/v1${cleanPath}`, {
      ...options,
      headers,
      signal: controller.signal,
    });
    return resp;
  } finally {
    clearTimeout(timer);
  }
}

export async function readJsonBodyLarge(req, maxBytes = 2 * 1024 * 1024) {
  if (req.body && typeof req.body === 'object') {
    return req.body;
  }
  if (typeof req.body === 'string') {
    try {
      const parsed = JSON.parse(req.body);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }
  return new Promise((resolve) => {
    const chunks = [];
    let total = 0;
    let aborted = false;
    req.on('data', (chunk) => {
      if (aborted) return;
      total += chunk.length;
      if (total > maxBytes) {
        aborted = true;
        resolve(null);
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (aborted || chunks.length === 0) {
        if (!aborted) resolve(null);
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(parsed && typeof parsed === 'object' ? parsed : null);
      } catch {
        resolve(null);
      }
    });
    req.on('error', () => resolve(null));
  });
}

function asStr(value, maxLen = 500, fallback = '') {
  if (typeof value !== 'string') return fallback;
  return value.slice(0, maxLen);
}

function asOptStr(value, maxLen = 500000) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

function asSafeUrl(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed) || /^data:image\/(jpeg|jpg|png|webp|gif);base64,/i.test(trimmed) || trimmed.startsWith('/')) {
    return trimmed.slice(0, 600_000);
  }
  return null;
}

function asInt(value, fallback = 0, min = -2_000_000_000, max = 2_000_000_000) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(num)));
}

function asBigInt(value, fallback = 0, min = -9_000_000_000_000, max = 9_000_000_000_000) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function asBool(value, fallback = false) {
  return typeof value === 'boolean' ? value : fallback;
}

function asIso(value) {
  if (!value) return new Date().toISOString();
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? new Date(parsed).toISOString() : new Date().toISOString();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(value).toISOString();
  }
  if (typeof value === 'object') {
    const sec = Number(value.seconds ?? value._seconds);
    if (Number.isFinite(sec)) {
      return new Date(sec * 1000).toISOString();
    }
  }
  return new Date().toISOString();
}

function asEnum(value, allowed, fallback) {
  return typeof value === 'string' && allowed.includes(value) ? value : fallback;
}

export function sanitizeRowForTable(table, raw) {
  if (!raw || typeof raw !== 'object') return null;

  switch (table) {
    case 'accounts': {
      const id = asStr(raw.id, 120).trim();
      const code = asStr(raw.code, 60).trim();
      if (!id || !code) return null;
      const imageUrls = Array.isArray(raw.imageUrls)
        ? raw.imageUrls.map((u) => asSafeUrl(u)).filter(Boolean).slice(0, 6)
        : [];
      return {
        id,
        code,
        title: asStr(raw.title, 200, code),
        tier: asEnum(raw.tier, ['starter', 'pro', 'vip', 'kho_trong', 'kho_co_do'], 'starter'),
        level: asInt(raw.level, 1, 1, 999),
        barn: asInt(raw.barn, 50, 0, 1_000_000),
        silo: asInt(raw.silo, 50, 0, 1_000_000),
        coins: asBigInt(raw.coins, 0, 0),
        diamonds: asInt(raw.diamonds, 0, 0, 10_000_000),
        land_expanded: asInt(raw.landExpanded, 0, 0, 1000),
        town_level: asInt(raw.townLevel, 0, 0, 999),
        machines_unlocked: asInt(raw.machinesUnlocked, 0, 0, 500),
        price: asBigInt(raw.price, 0, 0),
        status: asEnum(raw.status, ['available', 'reserved', 'sold'], 'available'),
        image_key: asStr(raw.imageKey, 30, 'starter'),
        image_url: asSafeUrl(raw.imageUrl),
        image_urls: imageUrls,
        highlights: asStr(raw.highlights, 2000),
        supercell_status: asStr(raw.supercellStatus, 200),
        discount_percent: asInt(raw.discountPercent, 0, 0, 95),
        stock_count: asInt(raw.stockCount, 1, 0, 100_000),
        warehouse_contents: asOptStr(raw.warehouseContents, 4000),
        diamonds_random: asBool(raw.diamondsRandom, false),
        land_note: asOptStr(raw.landNote, 500),
        farm_info: asOptStr(raw.farmInfo, 1000),
        has_warranty: asBool(raw.hasWarranty, false),
        has_lock_warranty_60: asBool(raw.hasLockWarranty60, false),
        has_lock_warranty_58: asBool(raw.hasLockWarranty58, false),
        deposit_amount: raw.depositAmount == null ? null : asBigInt(raw.depositAmount, 0, 0),
        created_at: asIso(raw.createdAt),
        updated_at: asIso(raw.updatedAt),
      };
    }

    case 'services': {
      const id = asStr(raw.id, 120).trim();
      const code = asStr(raw.code, 60).trim();
      if (!id || !code) return null;
      return {
        id,
        code,
        category: asEnum(raw.category, ['barn', 'silo', 'combo_kho', 'land', 'food', 'coin'], 'barn'),
        title: asStr(raw.title, 200, code),
        description: asStr(raw.description, 2000),
        unit_label: asStr(raw.unitLabel, 100),
        price: asBigInt(raw.price, 0, 0),
        eta_text: asStr(raw.etaText, 200),
        materials_summary: asStr(raw.materialsSummary, 1000),
        active: asBool(raw.active, true),
        sort_order: asInt(raw.sortOrder, 0, -10000, 100000),
        in_stock: asBool(raw.inStock, true),
        discount_percent: asInt(raw.discountPercent, 0, 0, 95),
        image_url: asSafeUrl(raw.imageUrl),
        created_at: asIso(raw.createdAt),
        updated_at: asIso(raw.updatedAt),
      };
    }

    case 'shop_settings': {
      return {
        id: 'main',
        brand: asStr(raw.brand, 100, 'Shop Khang Hayday'),
        zalo: asStr(raw.zalo, 60),
        hours: asStr(raw.hours, 120, '07:00 - 22:00'),
        bank_name: asStr(raw.bankName, 80),
        bank_account: asStr(raw.bankAccount, 60),
        bank_holder: asStr(raw.bankHolder, 100),
        is_open: asBool(raw.isOpen, true),
        announcement_text: asStr(raw.announcementText, 500),
        announcement_enabled: asBool(raw.announcementEnabled, true),
        announcement_color: asStr(raw.announcementColor, 30, 'sunset'),
        coin_enabled: asBool(raw.coinEnabled, true),
        wallet_payment_enabled: asBool(raw.walletPaymentEnabled, true),
        min_topup_amount: asBigInt(raw.minTopupAmount, 2000, 1000),
        season_theme: asStr(raw.seasonTheme, 30, 'default'),
        updated_at: asIso(raw.updatedAt),
      };
    }

    case 'site_images': {
      const key = asStr(raw.imageKey, 60).trim();
      const url = asSafeUrl(raw.imageUrl);
      if (!key || !url) return null;
      return {
        image_key: key,
        image_url: url,
        updated_at: asIso(raw.updatedAt),
      };
    }

    case 'orders': {
      const id = asStr(raw.id, 140).trim();
      const orderCode = asStr(raw.orderCode, 60).trim();
      const userId = asStr(raw.userId, 140).trim();
      if (!id || !orderCode || !userId) return null;
      const stage = ['ordered', 'account_ready', 'delivered'].includes(raw.emptyBarnStage)
        ? raw.emptyBarnStage
        : null;
      return {
        id,
        order_code: orderCode,
        user_id: userId,
        customer_email: asStr(raw.customerEmail, 200),
        customer_name: asStr(raw.customerName, 160),
        contact_phone: asStr(raw.contactPhone, 60),
        order_type: asEnum(raw.orderType, ['account', 'service', 'mixed'], 'service'),
        farm_tag: asStr(raw.farmTag, 160),
        items_summary: asStr(raw.itemsSummary, 1000),
        item_count: asInt(raw.itemCount, 1, 1, 1000),
        total_price: asBigInt(raw.totalPrice, 0, 0),
        payment_method: asEnum(raw.paymentMethod, ['vietqr', 'sepay', 'momo', 'contact', 'wallet'], 'wallet'),
        note: asStr(raw.note, 2000),
        admin_note: asStr(raw.adminNote, 2000),
        status: asEnum(raw.status, ['pending', 'processing', 'completed', 'cancelled'], 'pending'),
        friend_request_sent: asBool(raw.friendRequestSent, false),
        friend_request_level: asStr(raw.friendRequestLevel, 40),
        friend_request_updated: asBool(raw.friendRequestUpdated, false),
        friend_missing_reported: asBool(raw.friendMissingReported, false),
        friend_missing_note: asStr(raw.friendMissingNote, 400),
        item_missing_reported: asBool(raw.itemMissingReported, false),
        item_missing_note: asStr(raw.itemMissingNote, 400),
        listing_photo_url: asSafeUrl(raw.listingPhotoUrl),
        items_listed: asBool(raw.itemsListed, false),
        listing_date_text: asOptStr(raw.listingDateText, 40),
        payment_confirmed_by_admin: asBool(raw.paymentConfirmedByAdmin, false),
        is_empty_barn_order: asBool(raw.isEmptyBarnOrder, false),
        deposit_amount: raw.depositAmount == null ? null : asBigInt(raw.depositAmount, 0, 0),
        remaining_amount: raw.remainingAmount == null ? null : asBigInt(raw.remainingAmount, 0, 0),
        zalo_phone: asOptStr(raw.zaloPhone, 60),
        empty_barn_stage: stage,
        start_date_text: asStr(raw.startDateText, 40),
        end_date_text: asStr(raw.endDateText, 40),
        total_days: asInt(raw.totalDays, 0, 0, 3650),
        created_at: asIso(raw.createdAt),
        updated_at: asIso(raw.updatedAt),
      };
    }

    case 'wallets': {
      const uid = asStr(raw.uid, 140).trim();
      if (!uid) return null;
      return {
        uid,
        email: asStr(raw.email, 200),
        display_name: asStr(raw.displayName, 160),
        display_name_locked: asBool(raw.displayNameLocked, false),
        balance: asBigInt(raw.balance, 0, 0),
        total_deposited: asBigInt(raw.totalDeposited, 0, 0),
        total_spent: asBigInt(raw.totalSpent, 0, 0),
        last_order_id: asStr(raw.lastOrderId, 140),
        last_topup_id: asStr(raw.lastTopupId, 140),
        created_at: asIso(raw.createdAt),
        updated_at: asIso(raw.updatedAt),
      };
    }

    case 'topup_requests': {
      const id = asStr(raw.id, 140).trim();
      const topupCode = asStr(raw.topupCode, 60).trim();
      const userId = asStr(raw.userId, 140).trim();
      const amount = asBigInt(raw.amount, 0, 1);
      if (!id || !topupCode || !userId || amount <= 0) return null;
      return {
        id,
        topup_code: topupCode,
        user_id: userId,
        customer_email: asStr(raw.customerEmail, 200),
        customer_name: asStr(raw.customerName, 160),
        amount,
        transfer_content: asStr(raw.transferContent, 200),
        status: asEnum(raw.status, ['pending', 'approved', 'rejected'], 'pending'),
        admin_note: asStr(raw.adminNote, 500),
        created_at: asIso(raw.createdAt),
        updated_at: asIso(raw.updatedAt),
      };
    }

    case 'wallet_transactions': {
      const id = asStr(raw.id, 140).trim();
      const userId = asStr(raw.userId, 140).trim();
      if (!id || !userId) return null;
      return {
        id,
        user_id: userId,
        type: asEnum(raw.type, ['deposit', 'purchase', 'refund', 'adjust'], 'adjust'),
        amount: asBigInt(raw.amount, 0),
        balance_after: asBigInt(raw.balanceAfter, 0),
        ref_code: asStr(raw.refCode, 80),
        note: asStr(raw.note, 500),
        created_at: asIso(raw.createdAt),
      };
    }

    case 'active_farm_tags': {
      const tagKey = asStr(raw.tagKey, 80).trim();
      const userId = asStr(raw.userId, 140).trim();
      if (!tagKey || !userId) return null;
      return {
        tag_key: tagKey,
        farm_tag: asStr(raw.farmTag, 80),
        package_title: asStr(raw.packageTitle, 200),
        order_code: asStr(raw.orderCode, 60),
        end_date_text: asOptStr(raw.endDateText, 40),
        user_id: userId,
        active: asBool(raw.active, true),
        updated_at: asIso(raw.updatedAt),
      };
    }

    case 'chat_threads': {
      const id = asStr(raw.id, 140).trim();
      const userId = asStr(raw.userId, 140).trim();
      if (!id || !userId) return null;
      return {
        id,
        user_id: userId,
        customer_email: asStr(raw.customerEmail, 200),
        customer_name: asStr(raw.customerName, 160),
        last_message: asStr(raw.lastMessage, 1000),
        last_sender: asEnum(raw.lastSender, ['customer', 'admin'], 'customer'),
        unread_for_admin: asInt(raw.unreadForAdmin, 0, 0, 100_000),
        unread_for_customer: asInt(raw.unreadForCustomer, 0, 0, 100_000),
        active_order_code: asStr(raw.activeOrderCode, 60),
        order_kind: asStr(raw.orderKind, 40),
        payment_confirmed: asBool(raw.paymentConfirmed, false),
        bill_submitted: asBool(raw.billSubmitted, false),
        delivery_choice: asStr(raw.deliveryChoice, 30),
        delivery_value: asStr(raw.deliveryValue, 300),
        stock_ready_notified: asBool(raw.stockReadyNotified, false),
        created_at: asIso(raw.createdAt),
        updated_at: asIso(raw.updatedAt),
      };
    }

    case 'chat_messages': {
      const id = asStr(raw.id, 140).trim();
      const threadId = asStr(raw.threadId, 140).trim();
      const senderId = asStr(raw.senderId, 140).trim();
      if (!id || !threadId || !senderId) return null;
      return {
        id,
        thread_id: threadId,
        sender_id: senderId,
        sender_role: asEnum(raw.senderRole, ['customer', 'admin'], 'customer'),
        type: asEnum(raw.type, ['text', 'payment_bill', 'delivery_choice', 'stock_ready', 'system'], 'text'),
        text: asStr(raw.text, 4000),
        image_url: asSafeUrl(raw.imageUrl),
        meta_code: asOptStr(raw.metaCode, 80),
        created_at: asIso(raw.createdAt),
      };
    }

    default:
      return null;
  }
}
