import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { TEMPLATE_ACCOUNTS, TEMPLATE_SERVICES } from '../data/catalog';
import type {
  AccountImageKey,
  AccountStatus,
  AccountTier,
  ActiveFarmTagRecord,
  ChatMessage,
  ChatMessageType,
  ChatOrderKind,
  ChatThread,
  DeliveryChoice,
  HayDayAccount,
  OrderLookupRecord,
  OrderRecord,
  OrderStatus,
  OrderType,
  PaymentMethod,
  SeasonTheme,
  ServiceCategory,
  ServicePackage,
  ShopSettings,
  SiteImageKey,
  SiteImageMap,
  TopupRequest,
  WalletProfile,
  WalletTransaction,
} from '../types/store';
import { sanitizeCode, sanitizeId, toFarmTagKey } from './format';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { createSupabaseOrder, lookupOrderOnSupabase } from './supabaseClient';

export async function fetchAccounts(): Promise<HayDayAccount[]> {
  const path = 'accounts';
  try {
    const q = query(collection(db, path), orderBy('level', 'asc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<HayDayAccount, 'id'>),
      source: 'firestore' as const,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeMyOrders(
  uid: string,
  onData: (orders: OrderRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const cleanUid = sanitizeId(uid);
  const q = query(collection(db, 'orders'), where('userId', '==', cleanUid), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<OrderRecord, 'id'>),
      }));
      items.sort((a, b) => {
        const sa =
          a.createdAt && typeof a.createdAt === 'object' && 'seconds' in a.createdAt
            ? a.createdAt.seconds
            : 0;
        const sb =
          b.createdAt && typeof b.createdAt === 'object' && 'seconds' in b.createdAt
            ? b.createdAt.seconds
            : 0;
        return sb - sa;
      });
      onData(items);
    },
    (error) => {
      onError?.(error instanceof Error ? error : new Error('Không thể theo dõi đơn hàng.'));
    }
  );
}

export async function fetchServicePackages(): Promise<ServicePackage[]> {
  const path = 'servicePackages';
  try {
    const q = query(collection(db, path), orderBy('sortOrder', 'asc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<ServicePackage, 'id'>),
      source: 'firestore' as const,
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function seedCatalogToFirestore(): Promise<{ accounts: number; services: number }> {
  let existingAccountIds = new Set<string>();
  let existingServiceIds = new Set<string>();
  const existingServiceCodes = new Set<string>();
  try {
    const [accSnap, svcSnap] = await Promise.all([
      getDocs(query(collection(db, 'accounts'), limit(100))),
      getDocs(query(collection(db, 'servicePackages'), limit(100))),
    ]);
    existingAccountIds = new Set(accSnap.docs.map((d) => d.id));
    existingServiceIds = new Set(svcSnap.docs.map((d) => d.id));
    for (const d of svcSnap.docs) {
      const code = String((d.data() as { code?: string }).code ?? '').trim().toUpperCase();
      if (code) existingServiceCodes.add(code);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'accounts');
  }

  const batch = writeBatch(db);
  for (const acc of TEMPLATE_ACCOUNTS) {
    const docId = sanitizeId(acc.id);
    const ref = doc(db, 'accounts', docId);
    const data = {
      code: sanitizeCode(acc.code),
      title: acc.title.slice(0, 120),
      tier: acc.tier,
      level: Math.round(acc.level),
      barn: Math.round(acc.barn),
      silo: Math.round(acc.silo),
      coins: Math.round(acc.coins),
      diamonds: Math.round(acc.diamonds),
      landExpanded: Math.round(acc.landExpanded),
      townLevel: Math.round(acc.townLevel),
      machinesUnlocked: Math.round(acc.machinesUnlocked),
      price: Math.round(acc.price),
      status: acc.status,
      imageKey: acc.imageKey,
      ...(acc.imageUrl ? { imageUrl: acc.imageUrl.slice(0, 350000) } : {}),
      highlights: acc.highlights.slice(0, 400),
      supercellStatus: acc.supercellStatus.slice(0, 100),
      discountPercent: Math.max(0, Math.min(90, Math.round(acc.discountPercent ?? 0))),
      stockCount: Math.max(0, Math.min(999, Math.round(acc.stockCount ?? 1))),
      warehouseContents: (acc.warehouseContents ?? '').slice(0, 200),
      diamondsRandom: Boolean(acc.diamondsRandom),
      landNote: (acc.landNote ?? '').slice(0, 120),
      farmInfo: (acc.farmInfo ?? '').slice(0, 300),
      hasWarranty: acc.hasWarranty !== false,
      hasLockWarranty60:
        acc.hasWarranty !== false &&
        (typeof acc.hasLockWarranty60 === 'boolean' ? acc.hasLockWarranty60 : acc.tier !== 'kho_trong'),
      hasLockWarranty58:
        acc.hasWarranty !== false &&
        (typeof acc.hasLockWarranty58 === 'boolean' ? acc.hasLockWarranty58 : acc.tier === 'kho_trong'),
      updatedAt: serverTimestamp(),
    };
    if (existingAccountIds.has(docId)) {
      batch.update(ref, data);
    } else {
      batch.set(ref, {
        ...data,
        createdAt: serverTimestamp(),
      });
    }
  }
  for (const svc of TEMPLATE_SERVICES) {
    const docId = sanitizeId(svc.id);
    const cleanSvcCode = sanitizeCode(svc.code).toUpperCase();
    if (!existingServiceIds.has(docId) && existingServiceCodes.has(cleanSvcCode)) {
      continue;
    }
    const ref = doc(db, 'servicePackages', docId);
    const data = {
      code: sanitizeCode(svc.code),
      category: svc.category,
      title: svc.title.slice(0, 120),
      description: svc.description.slice(0, 300),
      unitLabel: svc.unitLabel.slice(0, 60),
      price: Math.round(svc.price),
      etaText: svc.etaText.slice(0, 60),
      materialsSummary: svc.materialsSummary.slice(0, 200),
      active: Boolean(svc.active),
      inStock: svc.inStock !== false,
      discountPercent: Math.max(0, Math.min(90, Math.round(svc.discountPercent ?? 0))),
      ...(svc.imageUrl ? { imageUrl: svc.imageUrl.slice(0, 350000) } : {}),
      sortOrder: Math.round(svc.sortOrder),
      updatedAt: serverTimestamp(),
    };
    if (existingServiceIds.has(docId)) {
      batch.update(ref, data);
    } else {
      batch.set(ref, {
        ...data,
        createdAt: serverTimestamp(),
      });
    }
  }
  const metaRef = doc(db, 'meta', 'catalog');
  batch.set(metaRef, {
    seeded: true,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return { accounts: TEMPLATE_ACCOUNTS.length, services: TEMPLATE_SERVICES.length };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'accounts');
  }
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
  landExpanded: number;
  townLevel: number;
  machinesUnlocked: number;
  price: number;
  status: AccountStatus;
  imageKey: AccountImageKey;
  imageUrl?: string;
  imageUrls?: string[];
  highlights: string;
  supercellStatus: string;
  discountPercent?: number;
  stockCount?: number;
  warehouseContents?: string;
  diamondsRandom?: boolean;
  landNote?: string;
  farmInfo?: string;
  hasWarranty?: boolean;
  hasLockWarranty60?: boolean;
  hasLockWarranty58?: boolean;
  depositAmount?: number;
}

export async function saveAccount(input: UpsertAccountInput): Promise<void> {
  const cleanImageUrls: string[] = [];
  if (Array.isArray(input.imageUrls)) {
    for (const raw of input.imageUrls) {
      const trimmed = (raw ?? '').trim();
      if (
        trimmed &&
        trimmed.length <= 240_000 &&
        (trimmed.startsWith('https://') ||
          trimmed.startsWith('http://') ||
          /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) &&
        !cleanImageUrls.includes(trimmed)
      ) {
        cleanImageUrls.push(trimmed);
      }
      if (cleanImageUrls.length >= 3) break;
    }
  }
  const fallbackSingle = (input.imageUrl ?? '').trim().slice(0, 350000);
  const primaryImageUrl = cleanImageUrls[0] ?? fallbackSingle;

  const payload = {
    code: sanitizeCode(input.code),
    title: input.title.trim().slice(0, 120),
    tier: input.tier,
    level: Math.max(1, Math.min(500, Math.round(input.level))),
    barn: Math.max(50, Math.min(25000, Math.round(input.barn))),
    silo: Math.max(50, Math.min(25000, Math.round(input.silo))),
    coins: Math.max(0, Math.min(500000000, Math.round(input.coins))),
    diamonds: Math.max(0, Math.min(1000000, Math.round(input.diamonds))),
    landExpanded: Math.max(0, Math.min(100, Math.round(input.landExpanded))),
    townLevel: Math.max(0, Math.min(100, Math.round(input.townLevel))),
    machinesUnlocked: Math.max(0, Math.min(100, Math.round(input.machinesUnlocked))),
    price: Math.max(1000, Math.min(500000000, Math.round(input.price))),
    status: input.status,
    imageKey: input.imageKey,
    imageUrl: primaryImageUrl,
    imageUrls: cleanImageUrls,
    highlights: input.highlights.trim().slice(0, 400),
    supercellStatus: input.supercellStatus.trim().slice(0, 100) || 'Trắng thông tin',
    discountPercent: Math.max(0, Math.min(90, Math.round(input.discountPercent ?? 0))),
    stockCount: Math.max(0, Math.min(999, Math.round(input.stockCount ?? 1))),
    warehouseContents: (input.warehouseContents ?? '').trim().slice(0, 200),
    diamondsRandom: Boolean(input.diamondsRandom),
    landNote: (input.landNote ?? '').trim().slice(0, 120),
    farmInfo: (input.farmInfo ?? '').trim().slice(0, 300),
    hasWarranty: input.hasWarranty !== false,
    hasLockWarranty60: Boolean(input.hasLockWarranty60),
    hasLockWarranty58: Boolean(input.hasLockWarranty58),
    depositAmount: Math.max(0, Math.min(500_000_000, Math.round(input.depositAmount ?? 0))),
    updatedAt: serverTimestamp(),
  };

  if (input.id) {
    const cleanId = sanitizeId(input.id);
    const ref = doc(db, 'accounts', cleanId);
    try {
      await updateDoc(ref, payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `accounts/${cleanId}`);
    }
  } else {
    const newId = sanitizeId(`acc-${input.code.toLowerCase()}-${Date.now().toString(36)}`);
    const ref = doc(db, 'accounts', newId);
    try {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `accounts/${newId}`);
    }
  }
}

export async function updateAccountStatus(id: string, status: AccountStatus): Promise<void> {
  const cleanId = sanitizeId(id);
  try {
    await updateDoc(doc(db, 'accounts', cleanId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `accounts/${cleanId}`);
  }
}

export async function updateAccountQuickFields(
  id: string,
  fields: {
    status?: AccountStatus;
    discountPercent?: number;
    stockCount?: number;
    hasWarranty?: boolean;
    hasLockWarranty60?: boolean;
    hasLockWarranty58?: boolean;
    depositAmount?: number;
  }
): Promise<void> {
  const cleanId = sanitizeId(id);
  const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (fields.status) patch.status = fields.status;
  if (typeof fields.discountPercent === 'number') {
    patch.discountPercent = Math.max(0, Math.min(90, Math.round(fields.discountPercent)));
  }
  if (typeof fields.stockCount === 'number') {
    patch.stockCount = Math.max(0, Math.min(999, Math.round(fields.stockCount)));
  }
  if (typeof fields.hasWarranty === 'boolean') {
    patch.hasWarranty = fields.hasWarranty;
  }
  if (typeof fields.hasLockWarranty60 === 'boolean') {
    patch.hasLockWarranty60 = fields.hasLockWarranty60;
  }
  if (typeof fields.hasLockWarranty58 === 'boolean') {
    patch.hasLockWarranty58 = fields.hasLockWarranty58;
  }
  if (typeof fields.depositAmount === 'number') {
    patch.depositAmount = Math.max(0, Math.min(500_000_000, Math.round(fields.depositAmount)));
  }
  try {
    await updateDoc(doc(db, 'accounts', cleanId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `accounts/${cleanId}`);
  }
}

export async function removeAccount(id: string): Promise<void> {
  const cleanId = sanitizeId(id);
  try {
    await deleteDoc(doc(db, 'accounts', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `accounts/${cleanId}`);
  }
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
  active: boolean;
  inStock?: boolean;
  discountPercent?: number;
  imageUrl?: string;
  sortOrder: number;
}

export async function saveServicePackage(input: UpsertServiceInput): Promise<void> {
  const cleanImageUrl = (input.imageUrl ?? '').trim().slice(0, 350000);
  const payload = {
    code: sanitizeCode(input.code),
    category: input.category,
    title: input.title.trim().slice(0, 120),
    description: input.description.trim().slice(0, 300),
    unitLabel: input.unitLabel.trim().slice(0, 60),
    price: Math.max(1000, Math.min(500000000, Math.round(input.price))),
    etaText: input.etaText.trim().slice(0, 60),
    materialsSummary: input.materialsSummary.trim().slice(0, 200),
    active: Boolean(input.active),
    inStock: input.inStock !== false,
    discountPercent: Math.max(0, Math.min(90, Math.round(input.discountPercent ?? 0))),
    imageUrl: cleanImageUrl,
    sortOrder: Math.max(0, Math.min(1000, Math.round(input.sortOrder))),
    updatedAt: serverTimestamp(),
  };

  if (input.id) {
    const cleanId = sanitizeId(input.id);
    const ref = doc(db, 'servicePackages', cleanId);
    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        await updateDoc(ref, payload);
      } else {
        await setDoc(ref, {
          ...payload,
          createdAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `servicePackages/${cleanId}`);
    }
  } else {
    const newId = sanitizeId(`svc-${input.code.toLowerCase()}-${Date.now().toString(36)}`);
    try {
      await setDoc(doc(db, 'servicePackages', newId), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `servicePackages/${newId}`);
    }
  }
}

export async function updateServiceQuickFields(
  id: string,
  fields: { inStock?: boolean; discountPercent?: number; active?: boolean; imageUrl?: string }
): Promise<void> {
  const cleanId = sanitizeId(id);
  const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (typeof fields.inStock === 'boolean') patch.inStock = fields.inStock;
  if (typeof fields.active === 'boolean') patch.active = fields.active;
  if (typeof fields.discountPercent === 'number') {
    patch.discountPercent = Math.max(0, Math.min(90, Math.round(fields.discountPercent)));
  }
  if (typeof fields.imageUrl === 'string') {
    patch.imageUrl = fields.imageUrl.trim().slice(0, 350000);
  }
  try {
    await updateDoc(doc(db, 'servicePackages', cleanId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `servicePackages/${cleanId}`);
  }
}

export async function removeServicePackage(id: string): Promise<void> {
  const cleanId = sanitizeId(id);
  try {
    await deleteDoc(doc(db, 'servicePackages', cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `servicePackages/${cleanId}`);
  }
}

export async function checkActiveFarmTag(rawTag: string): Promise<ActiveFarmTagRecord | null> {
  const key = toFarmTagKey(rawTag);
  if (key.length < 3) return null;
  const path = `activeFarmTags/${key}`;
  try {
    const snap = await getDoc(doc(db, 'activeFarmTags', key));
    if (!snap.exists()) return null;
    const data = snap.data() as ActiveFarmTagRecord;
    return data.active ? data : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function releaseActiveFarmTag(rawTag: string): Promise<void> {
  const key = toFarmTagKey(rawTag);
  if (key.length < 3) return;
  try {
    const ref = doc(db, 'activeFarmTags', key);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    await updateDoc(ref, {
      active: false,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking release if already removed or permission restricted
  }
}

export async function releaseActiveFarmTagsCsv(farmTagCsv?: string): Promise<void> {
  if (!farmTagCsv) return;
  const parts = farmTagCsv
    .split(/[,;\n]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  for (const part of parts) {
    const key = toFarmTagKey(part);
    if (key.length < 3 || seen.has(key)) continue;
    seen.add(key);
    await releaseActiveFarmTag(key);
  }
}

async function syncActiveFarmTagsForOrder(params: {
  farmTagCsv: string;
  userId: string;
  orderCode: string;
  packageSummary: string;
  endDateText?: string;
}): Promise<void> {
  const parts = params.farmTagCsv
    .split(/[,;\n]+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const seen = new Set<string>();
  for (const part of parts) {
    const key = toFarmTagKey(part);
    if (key.length < 3 || seen.has(key)) continue;
    seen.add(key);
    try {
      await setDoc(doc(db, 'activeFarmTags', key), {
        tagKey: key,
        farmTag: `#${key}`,
        userId: params.userId,
        orderCode: params.orderCode.slice(0, 28),
        packageTitle: params.packageSummary.slice(0, 120),
        endDateText: (params.endDateText ?? '').trim().slice(0, 20),
        active: true,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking tag sync
    }
  }
}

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
  activeTagEntries?: Array<{ farmTag: string; packageTitle: string; endDateText?: string }>;
}

export async function createOrder(input: CreateOrderInput): Promise<string> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Vui lòng đăng nhập trước khi đặt đơn.');
  }
  const cleanOrderCode = sanitizeCode(input.orderCode);
  const cleanFarmTag = input.farmTag.trim().slice(0, 120);
  const cleanSummary = input.itemsSummary.trim().slice(0, 600);
  const cleanTotal = Math.max(1000, Math.min(1000000000, Math.round(input.totalPrice)));
  const path = 'orders';
  try {
    const docRef = await addDoc(collection(db, path), {
      orderCode: cleanOrderCode,
      userId: user.uid,
      customerEmail: user.email.slice(0, 160),
      customerName: input.customerName.trim().slice(0, 80) || user.displayName?.slice(0, 80) || 'Khách hàng',
      contactPhone: (input.contactPhone ?? '').trim().slice(0, 30),
      zaloPhone: (input.zaloPhone ?? input.contactPhone ?? '').trim().slice(0, 30),
      orderType: input.orderType,
      farmTag: cleanFarmTag,
      itemsSummary: cleanSummary,
      itemCount: Math.max(1, Math.min(50, Math.round(input.itemCount))),
      totalPrice: cleanTotal,
      paymentMethod: input.paymentMethod,
      note: input.note.trim().slice(0, 400),
      adminNote: '',
      status: 'pending',
      friendRequestSent: false,
      friendRequestLevel: '',
      friendRequestUpdated: false,
      friendMissingReported: false,
      friendMissingNote: '',
      itemMissingReported: false,
      itemMissingNote: '',
      listingPhotoUrl: '',
      itemsListed: false,
      listingDateText: '',
      paymentConfirmedByAdmin: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    // Write matching PII-free lookup record so customers can track by order code
    try {
      await setDoc(doc(db, 'orderLookups', cleanOrderCode), {
        orderCode: cleanOrderCode,
        userId: user.uid,
        status: 'pending',
        itemsSummary: cleanSummary,
        farmTag: cleanFarmTag,
        startDateText: (input.startDateText ?? '').trim().slice(0, 20),
        endDateText: (input.endDateText ?? '').trim().slice(0, 20),
        totalDays: Math.max(0, Math.min(3650, Math.round(input.totalDays ?? 0))),
        paymentMethod: input.paymentMethod,
        totalPrice: cleanTotal,
        friendRequestSent: false,
        friendRequestLevel: '',
        friendRequestUpdated: false,
        friendMissingReported: false,
        friendMissingNote: '',
        itemMissingReported: false,
        itemMissingNote: '',
        listingPhotoUrl: '',
        itemsListed: false,
        listingDateText: '',
        paymentConfirmedByAdmin: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Lookup creation is non-blocking for order confirmation
    }
    const shouldLockFarmTagNow =
      input.paymentMethod === 'wallet' && (input.orderType === 'service' || input.orderType === 'mixed');
    if (shouldLockFarmTagNow) {
      if (input.activeTagEntries && input.activeTagEntries.length > 0) {
        for (const entry of input.activeTagEntries) {
          await syncActiveFarmTagsForOrder({
            farmTagCsv: entry.farmTag,
            userId: user.uid,
            orderCode: cleanOrderCode,
            packageSummary: entry.packageTitle,
            endDateText: entry.endDateText ?? input.endDateText,
          });
        }
      } else if (cleanFarmTag) {
        await syncActiveFarmTagsForOrder({
          farmTagCsv: cleanFarmTag,
          userId: user.uid,
          orderCode: cleanOrderCode,
          packageSummary: cleanSummary,
          endDateText: input.endDateText,
        });
      }
    }
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchMyOrders(uid: string): Promise<OrderRecord[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(50));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<OrderRecord, 'id'>),
    }));
    return items.sort((a, b) => {
      const sa = a.createdAt && typeof a.createdAt === 'object' && 'seconds' in a.createdAt ? a.createdAt.seconds : 0;
      const sb = b.createdAt && typeof b.createdAt === 'object' && 'seconds' in b.createdAt ? b.createdAt.seconds : 0;
      return sb - sa;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllOrdersForAdmin(): Promise<OrderRecord[]> {
  const path = 'orders';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<OrderRecord, 'id'>),
    }));
    return items.sort((a, b) => {
      const sa = a.createdAt && typeof a.createdAt === 'object' && 'seconds' in a.createdAt ? a.createdAt.seconds : 0;
      const sb = b.createdAt && typeof b.createdAt === 'object' && 'seconds' in b.createdAt ? b.createdAt.seconds : 0;
      return sb - sa;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeAllOrdersForAdmin(
  onData: (orders: OrderRecord[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'orders'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<OrderRecord, 'id'>),
      }));
      items.sort((a, b) => {
        const sa = a.createdAt && typeof a.createdAt === 'object' && 'seconds' in a.createdAt ? a.createdAt.seconds : 0;
        const sb = b.createdAt && typeof b.createdAt === 'object' && 'seconds' in b.createdAt ? b.createdAt.seconds : 0;
        return sb - sa;
      });
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function adminUpdateEmptyBarnOrderStage(
  order: OrderRecord,
  stage: 'ordered' | 'account_ready' | 'delivered',
  adminNote?: string
): Promise<OrderStatus> {
  const cleanId = sanitizeId(order.id);
  const cleanCode = sanitizeCode(order.orderCode);
  const nextStatus: OrderStatus =
    stage === 'delivered'
      ? 'completed'
      : stage === 'account_ready'
      ? 'processing'
      : 'pending';
  const orderPatch: Record<string, unknown> = {
    status: nextStatus,
    emptyBarnStage: stage,
    updatedAt: serverTimestamp(),
  };
  if (typeof adminNote === 'string') {
    orderPatch.adminNote = adminNote.trim().slice(0, 400);
  }
  const lookupPatch = {
    status: nextStatus,
    emptyBarnStage: stage,
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(doc(db, 'orders', cleanId), orderPatch);
    await updateDoc(doc(db, 'orderLookups', cleanCode), lookupPatch).catch(() => {});
    return nextStatus;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${cleanId}`);
  }
}

export async function cancelMyOrder(
  orderId: string,
  orderCode?: string,
  farmTag?: string
): Promise<void> {
  const cleanId = sanitizeId(orderId);
  try {
    await updateDoc(doc(db, 'orders', cleanId), {
      status: 'cancelled',
      updatedAt: serverTimestamp(),
    });
    if (orderCode) {
      const cleanCode = sanitizeCode(orderCode);
      await updateDoc(doc(db, 'orderLookups', cleanCode), {
        status: 'cancelled',
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
    if (farmTag) {
      await releaseActiveFarmTagsCsv(farmTag);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${cleanId}`);
  }
}

export async function adminUpdateOrder(
  orderId: string,
  status: OrderStatus,
  adminNote: string,
  orderCode?: string,
  farmTag?: string
): Promise<void> {
  const cleanId = sanitizeId(orderId);
  try {
    await updateDoc(doc(db, 'orders', cleanId), {
      status,
      adminNote: adminNote.trim().slice(0, 400),
      updatedAt: serverTimestamp(),
    });
    if (orderCode) {
      const cleanCode = sanitizeCode(orderCode);
      await updateDoc(doc(db, 'orderLookups', cleanCode), {
        status,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
    if (farmTag && (status === 'cancelled' || status === 'completed')) {
      await releaseActiveFarmTagsCsv(farmTag);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${cleanId}`);
  }
}

export interface AdminCreateExternalOrderInput {
  orderCode: string;
  customerName: string;
  zaloPhone?: string;
  orderType: OrderType;
  farmTag: string;
  itemsSummary: string;
  totalPrice: number;
  startDateText?: string;
  endDateText?: string;
  totalDays?: number;
  adminNote?: string;
  status: OrderStatus;
  paymentConfirmedByAdmin: boolean;
}

export async function adminCreateExternalOrder(
  input: AdminCreateExternalOrderInput
): Promise<{ orderId: string; orderCode: string }> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Vui lòng đăng nhập tài khoản quản trị trước khi tạo đơn.');
  }
  const rawCode = sanitizeCode(input.orderCode || input.farmTag);
  if (rawCode.length < 4) {
    throw new Error('Mã đơn / #tag trang trại cần ít nhất 4 ký tự chữ hoặc số.');
  }
  let cleanOrderCode = rawCode;
  try {
    const existing = await lookupOrderByCode(rawCode);
    if (existing) {
      const suffix = String(Math.floor(10 + Math.random() * 89));
      cleanOrderCode = `${rawCode}-${suffix}`.slice(0, 28);
    }
  } catch {
    // proceed with rawCode
  }
  const cleanFarmTag = input.farmTag.trim().slice(0, 120);
  const cleanSummary = input.itemsSummary.trim().slice(0, 600);
  const cleanTotal = Math.max(1000, Math.min(1000000000, Math.round(input.totalPrice)));
  const cleanPhone = (input.zaloPhone ?? '').trim().slice(0, 30);
  const cleanNote = (input.adminNote ?? '').trim().slice(0, 400);
  const cleanCustomer = input.customerName.trim().slice(0, 80) || 'Khách mua ngoài';
  const cleanStart = (input.startDateText ?? '').trim().slice(0, 20);
  const cleanEnd = (input.endDateText ?? '').trim().slice(0, 20);
  const cleanDays = Math.max(0, Math.min(3650, Math.round(input.totalDays ?? 0)));

  try {
    // Create with initial rule-compliant defaults, then apply admin status/payment flags right after
    const docRef = await addDoc(collection(db, 'orders'), {
      orderCode: cleanOrderCode,
      userId: user.uid,
      customerEmail: user.email.slice(0, 160),
      customerName: cleanCustomer,
      contactPhone: cleanPhone,
      zaloPhone: cleanPhone,
      orderType: input.orderType,
      farmTag: cleanFarmTag,
      itemsSummary: cleanSummary,
      itemCount: 1,
      totalPrice: cleanTotal,
      paymentMethod: 'contact',
      note: 'Đơn khách mua bên ngoài (admin tự tạo để tra cứu trên web)',
      adminNote: '',
      status: 'pending',
      friendRequestSent: false,
      friendRequestLevel: '',
      friendRequestUpdated: false,
      friendMissingReported: false,
      friendMissingNote: '',
      itemMissingReported: false,
      itemMissingNote: '',
      listingPhotoUrl: '',
      itemsListed: false,
      listingDateText: '',
      paymentConfirmedByAdmin: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Public PII-free lookup record keyed by uppercase orderCode / #tag
    await setDoc(doc(db, 'orderLookups', cleanOrderCode), {
      orderCode: cleanOrderCode,
      userId: user.uid,
      status: 'pending',
      itemsSummary: cleanSummary,
      farmTag: cleanFarmTag,
      startDateText: cleanStart,
      endDateText: cleanEnd,
      totalDays: cleanDays,
      paymentMethod: 'contact',
      totalPrice: cleanTotal,
      friendRequestSent: false,
      friendRequestLevel: '',
      friendRequestUpdated: false,
      friendMissingReported: false,
      friendMissingNote: '',
      itemMissingReported: false,
      itemMissingNote: '',
      listingPhotoUrl: '',
      itemsListed: false,
      listingDateText: '',
      paymentConfirmedByAdmin: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    if (
      input.status !== 'pending' ||
      input.paymentConfirmedByAdmin ||
      cleanNote
    ) {
      await updateDoc(doc(db, 'orders', docRef.id), {
        status: input.status,
        paymentConfirmedByAdmin: input.paymentConfirmedByAdmin,
        adminNote: cleanNote,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'orderLookups', cleanOrderCode), {
        status: input.status,
        paymentConfirmedByAdmin: input.paymentConfirmedByAdmin,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }

    if (
      input.paymentConfirmedByAdmin &&
      cleanFarmTag &&
      (input.orderType === 'service' || input.orderType === 'mixed') &&
      input.status !== 'cancelled' &&
      input.status !== 'completed'
    ) {
      await syncActiveFarmTagsForOrder({
        farmTagCsv: cleanFarmTag,
        userId: user.uid,
        orderCode: cleanOrderCode,
        packageSummary: cleanSummary,
        endDateText: cleanEnd,
      });
    }

    // Also mirror the external guest order into Supabase (non-blocking)
    try {
      const idToken = await user.getIdToken();
      await createSupabaseOrder(idToken, {
        id: docRef.id,
        orderCode: cleanOrderCode,
        userId: user.uid,
        customerEmail: user.email.toLowerCase(),
        customerName: cleanCustomer,
        contactPhone: cleanPhone,
        zaloPhone: cleanPhone,
        orderType: input.orderType,
        farmTag: cleanFarmTag,
        itemsSummary: cleanSummary,
        itemCount: 1,
        totalPrice: cleanTotal,
        paymentMethod: 'contact',
        note: 'Đơn khách mua bên ngoài (admin tự tạo để tra cứu trên web)',
        adminNote: cleanNote,
        status: input.status,
        sourceType: 'guest_external',
        createdByAdmin: true,
        paymentConfirmedByAdmin: input.paymentConfirmedByAdmin,
        startDateText: cleanStart,
        endDateText: cleanEnd,
        totalDays: cleanDays,
      });
    } catch {
      // Non-blocking when Supabase env is not yet configured in preview
    }

    return { orderId: docRef.id, orderCode: cleanOrderCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'orders');
  }
}

export async function lookupOrderByCode(rawCode: string): Promise<OrderLookupRecord | null> {
  const cleanCode = rawCode.trim().toUpperCase().replace(/^#+/, '').replace(/[^A-Z0-9-]/g, '').slice(0, 28);
  if (cleanCode.length < 4) return null;
  const path = `orderLookups/${cleanCode}`;
  try {
    const snap = await getDoc(doc(db, 'orderLookups', cleanCode));
    if (!snap.exists()) return null;
    return snap.data() as OrderLookupRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function lookupOrderByCodeOrFarmTag(
  rawInput: string
): Promise<OrderLookupRecord | null> {
  const cleanCode = rawInput
    .trim()
    .toUpperCase()
    .replace(/^#+/, '')
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 28);
  const tagKey = toFarmTagKey(rawInput);

  if (cleanCode.length < 4 && tagKey.length < 4) return null;

  // 0) Query Supabase first (primary store for new registered & admin external orders)
  const supabaseFound = await lookupOrderOnSupabase(rawInput).catch(() => null);
  if (supabaseFound) return supabaseFound;

  // 1) Direct lookup by exact orderCode (also matches orders where orderCode === #tag)
  if (cleanCode.length >= 4) {
    const direct = await lookupOrderByCode(cleanCode);
    if (direct) return direct;
  }

  // 2) Fallback: resolve #tag via activeFarmTags index (works for older orders or custom codes)
  if (tagKey.length >= 4) {
    try {
      const tagSnap = await getDoc(doc(db, 'activeFarmTags', tagKey));
      if (tagSnap.exists()) {
        const tagData = tagSnap.data() as ActiveFarmTagRecord;
        if (tagData.orderCode) {
          const linked = await lookupOrderByCode(tagData.orderCode);
          if (linked) return linked;
        }
      }
    } catch {
      // Non-blocking fallback lookup
    }

    // 3) Final try: stripped tagKey directly in orderLookups (handles stray hyphens/spaces)
    if (tagKey !== cleanCode) {
      const stripped = await lookupOrderByCode(tagKey);
      if (stripped) return stripped;
    }
  }

  return null;
}

export async function adminDeleteOrder(
  orderId: string,
  orderCode?: string,
  farmTag?: string
): Promise<void> {
  const cleanId = sanitizeId(orderId);
  try {
    await deleteDoc(doc(db, 'orders', cleanId));
    if (orderCode) {
      const cleanCode = sanitizeCode(orderCode);
      await deleteDoc(doc(db, 'orderLookups', cleanCode)).catch(() => {});
    }
    if (farmTag) {
      await releaseActiveFarmTagsCsv(farmTag);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `orders/${cleanId}`);
  }
}

export async function adminConfirmServiceOrderPayment(order: OrderRecord): Promise<void> {
  const cleanId = sanitizeId(order.id);
  const cleanCode = sanitizeCode(order.orderCode);
  const nextStatus: OrderStatus = order.status === 'pending' ? 'processing' : order.status;
  const patch = {
    status: nextStatus,
    paymentConfirmedByAdmin: true,
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(doc(db, 'orders', cleanId), patch);
    await updateDoc(doc(db, 'orderLookups', cleanCode), patch).catch(() => {});
    if (order.farmTag && (order.orderType === 'service' || order.orderType === 'mixed')) {
      await syncActiveFarmTagsForOrder({
        farmTagCsv: order.farmTag,
        userId: order.userId,
        orderCode: cleanCode,
        packageSummary: order.itemsSummary,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${cleanId}`);
  }
}

export async function adminConfirmFriendRequestSent(
  order: OrderRecord,
  levelText: string,
  isEdit?: boolean
): Promise<void> {
  const cleanId = sanitizeId(order.id);
  const cleanLevel = levelText.trim().slice(0, 40);
  const nextStatus: OrderStatus = order.status === 'pending' ? 'processing' : order.status;
  const cleanCode = sanitizeCode(order.orderCode);
  const prevLevel = (order.friendRequestLevel ?? '').trim();
  const shouldFlagUpdated =
    typeof isEdit === 'boolean'
      ? isEdit
      : Boolean(order.friendRequestSent && prevLevel && prevLevel !== cleanLevel);
  try {
    await updateDoc(doc(db, 'orders', cleanId), {
      status: nextStatus,
      friendRequestSent: true,
      friendRequestLevel: cleanLevel,
      friendRequestUpdated: shouldFlagUpdated,
      friendMissingReported: false,
      friendMissingNote: '',
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'orderLookups', cleanCode), {
      status: nextStatus,
      friendRequestSent: true,
      friendRequestLevel: cleanLevel,
      friendRequestUpdated: shouldFlagUpdated,
      friendMissingReported: false,
      friendMissingNote: '',
      updatedAt: serverTimestamp(),
    }).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${cleanId}`);
  }
}

export async function adminApplyFixedFriendLevelToCustomer(
  orders: OrderRecord[],
  levelText: string,
  isEdit: boolean,
  onlyUnset?: boolean
): Promise<number> {
  const cleanLevel = levelText.trim().slice(0, 40);
  const targets = orders.filter((o) => {
    if (
      o.status === 'cancelled' ||
      o.status === 'completed' ||
      (o.orderType !== 'service' && o.orderType !== 'mixed')
    ) {
      return false;
    }
    if (onlyUnset) {
      return !o.friendRequestSent || !(o.friendRequestLevel ?? '').trim();
    }
    return true;
  });
  if (targets.length === 0) return 0;

  let updated = 0;
  for (const order of targets) {
    const cleanId = sanitizeId(order.id);
    const cleanCode = sanitizeCode(order.orderCode);
    const prevLevel = (order.friendRequestLevel ?? '').trim();
    const hadFixedLevel = Boolean(order.friendRequestSent && prevLevel);
    if (hadFixedLevel && prevLevel === cleanLevel) {
      continue;
    }
    const shouldFlagUpdated = Boolean(isEdit && hadFixedLevel && prevLevel !== cleanLevel);
    const nextStatus: OrderStatus = order.status === 'pending' ? 'processing' : order.status;
    const patch = {
      status: nextStatus,
      friendRequestSent: true,
      friendRequestLevel: cleanLevel,
      friendRequestUpdated: shouldFlagUpdated,
      friendMissingReported: false,
      friendMissingNote: '',
      updatedAt: serverTimestamp(),
    };
    try {
      await updateDoc(doc(db, 'orders', cleanId), patch);
      await updateDoc(doc(db, 'orderLookups', cleanCode), patch).catch(() => {});
      updated += 1;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${cleanId}`);
    }
  }
  return updated;
}

export async function reportFriendRequestMissing(params: {
  orderCode: string;
  orderId?: string;
  note?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Vui lòng đăng nhập bằng tài khoản đã đặt đơn để báo lỗi trực tiếp.');
  }
  const cleanCode = sanitizeCode(params.orderCode);
  const cleanNote = (params.note ?? 'Chưa thấy gửi kết bạn').trim().slice(0, 300);
  try {
    await updateDoc(doc(db, 'orderLookups', cleanCode), {
      friendMissingReported: true,
      friendMissingNote: cleanNote,
      updatedAt: serverTimestamp(),
    });
    if (params.orderId) {
      await updateDoc(doc(db, 'orders', sanitizeId(params.orderId)), {
        friendMissingReported: true,
        friendMissingNote: cleanNote,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orderLookups/${cleanCode}`);
  }
}

export async function reportItemMissing(params: {
  orderCode: string;
  orderId?: string;
  note?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Vui lòng đăng nhập bằng tài khoản đã đặt đơn để báo lỗi trực tiếp.');
  }
  const cleanCode = sanitizeCode(params.orderCode);
  const cleanNote = (params.note ?? 'Chưa thấy treo đồ').trim().slice(0, 300);
  try {
    await updateDoc(doc(db, 'orderLookups', cleanCode), {
      itemMissingReported: true,
      itemMissingNote: cleanNote,
      updatedAt: serverTimestamp(),
    });
    if (params.orderId) {
      await updateDoc(doc(db, 'orders', sanitizeId(params.orderId)), {
        itemMissingReported: true,
        itemMissingNote: cleanNote,
        updatedAt: serverTimestamp(),
      }).catch(() => {});
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orderLookups/${cleanCode}`);
  }
}

export async function adminUpdateOrderListing(params: {
  order: OrderRecord;
  listingPhotoUrl: string;
  itemsListed: boolean;
  listingDateText: string;
}): Promise<void> {
  const cleanId = sanitizeId(params.order.id);
  const cleanCode = sanitizeCode(params.order.orderCode);
  const cleanPhoto = params.listingPhotoUrl.trim().slice(0, 350000);
  const cleanDate = params.listingDateText.trim().slice(0, 20);
  const patch: Record<string, unknown> = {
    listingPhotoUrl: cleanPhoto,
    itemsListed: Boolean(params.itemsListed),
    listingDateText: cleanDate,
    ...(params.itemsListed ? { itemMissingReported: false, itemMissingNote: '' } : {}),
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(doc(db, 'orders', cleanId), patch);
    await updateDoc(doc(db, 'orderLookups', cleanCode), patch).catch(() => {});
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `orders/${cleanId}`);
  }
}

export async function adminMarkAllServiceOrdersListed(
  orders: OrderRecord[],
  listingDateText: string
): Promise<number> {
  const cleanDate = listingDateText.trim().slice(0, 20);
  const targets = orders.filter(
    (o) =>
      o.status !== 'cancelled' &&
      o.status !== 'completed' &&
      (o.orderType === 'service' || o.orderType === 'mixed')
  );
  if (targets.length === 0) return 0;

  const patch: Record<string, unknown> = {
    itemsListed: true,
    listingDateText: cleanDate,
    itemMissingReported: false,
    itemMissingNote: '',
    updatedAt: serverTimestamp(),
  };

  let updated = 0;
  const CHUNK_SIZE = 200; // 2 writes per order (orders + orderLookups) => <= 400 ops/batch
  for (let i = 0; i < targets.length; i += CHUNK_SIZE) {
    const slice = targets.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const order of slice) {
      const cleanId = sanitizeId(order.id);
      batch.update(doc(db, 'orders', cleanId), patch);
    }
    try {
      await batch.commit();
      updated += slice.length;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, 'orders');
    }
    // Sync public lookup documents best-effort
    await Promise.all(
      slice.map((order) => {
        const cleanCode = sanitizeCode(order.orderCode);
        return updateDoc(doc(db, 'orderLookups', cleanCode), patch).catch(() => {});
      })
    );
  }
  return updated;
}

export async function adminApplyFixedListingPhotoToCustomer(
  orders: OrderRecord[],
  listingPhotoUrl: string
): Promise<number> {
  const cleanPhoto = listingPhotoUrl.trim().slice(0, 350000);
  const targets = orders.filter(
    (o) =>
      o.status !== 'cancelled' &&
      (o.orderType === 'service' || o.orderType === 'mixed')
  );
  if (targets.length === 0) return 0;

  const patch: Record<string, unknown> = {
    listingPhotoUrl: cleanPhoto,
    updatedAt: serverTimestamp(),
  };

  let updated = 0;
  for (const order of targets) {
    const cleanId = sanitizeId(order.id);
    const cleanCode = sanitizeCode(order.orderCode);
    try {
      await updateDoc(doc(db, 'orders', cleanId), patch);
      await updateDoc(doc(db, 'orderLookups', cleanCode), patch).catch(() => {});
      updated += 1;
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `orders/${cleanId}`);
    }
  }
  return updated;
}

export async function fetchShopSettings(): Promise<ShopSettings | null> {
  const path = 'settings/shop';
  try {
    const snap = await getDoc(doc(db, 'settings', 'shop'));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<ShopSettings>;
    if (!data.brand || !data.zalo) return null;
    const validColors = ['sunset', 'amber', 'emerald', 'ocean'] as const;
    const announcementColor =
      data.announcementColor && validColors.includes(data.announcementColor)
        ? data.announcementColor
        : 'sunset';
    const validSeasons: SeasonTheme[] = ['default', 'winter', 'spring', 'summer', 'autumn'];
    const seasonTheme: SeasonTheme =
      data.seasonTheme && validSeasons.includes(data.seasonTheme) ? data.seasonTheme : 'default';
    return {
      brand: data.brand,
      zalo: data.zalo,
      hours: data.hours || '14:00 - 24:00 mỗi ngày',
      bankName:
        !data.bankName || /mb\s*bank/i.test(data.bankName)
          ? 'VietinBank'
          : data.bankName,
      bankAccount:
        !data.bankAccount || data.bankAccount === '0977157644' || data.bankAccount === '0912486739'
          ? '109889172856'
          : data.bankAccount,
      bankHolder:
        !data.bankHolder ||
        data.bankHolder === 'NGUYEN KHANG' ||
        data.bankHolder === 'SHOP KHANG HAYDAY'
          ? 'NGUYEN VI KHANG'
          : data.bankHolder,
      isOpen: typeof data.isOpen === 'boolean' ? data.isOpen : true,
      announcementText: typeof data.announcementText === 'string' ? data.announcementText : undefined,
      announcementEnabled:
        typeof data.announcementEnabled === 'boolean' ? data.announcementEnabled : true,
      announcementColor,
      coinEnabled: typeof data.coinEnabled === 'boolean' ? data.coinEnabled : true,
      walletPaymentEnabled:
        typeof data.walletPaymentEnabled === 'boolean' ? data.walletPaymentEnabled : true,
      minTopupAmount:
        typeof data.minTopupAmount === 'number' && data.minTopupAmount >= 1000
          ? Math.min(10_000_000, Math.round(data.minTopupAmount))
          : 2000,
      seasonTheme,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveShopSettings(settings: ShopSettings): Promise<void> {
  const path = 'settings/shop';
  const validColors = ['sunset', 'amber', 'emerald', 'ocean'] as const;
  const color =
    settings.announcementColor && validColors.includes(settings.announcementColor)
      ? settings.announcementColor
      : 'sunset';
  const validSeasons: SeasonTheme[] = ['default', 'winter', 'spring', 'summer', 'autumn'];
  const seasonTheme: SeasonTheme =
    settings.seasonTheme && validSeasons.includes(settings.seasonTheme)
      ? settings.seasonTheme
      : 'default';
  const cleanMinTopup = Math.max(
    1000,
    Math.min(10_000_000, Math.round(settings.minTopupAmount ?? 2000))
  );
  try {
    await setDoc(doc(db, 'settings', 'shop'), {
      brand: settings.brand.trim().slice(0, 60) || 'Shop Khang Hayday',
      zalo: settings.zalo.trim().slice(0, 40),
      hours: settings.hours.trim().slice(0, 80),
      bankName: settings.bankName.trim().slice(0, 60),
      bankAccount: settings.bankAccount.trim().slice(0, 40),
      bankHolder: settings.bankHolder.trim().slice(0, 80),
      isOpen: Boolean(settings.isOpen),
      announcementText: (settings.announcementText ?? '').trim().slice(0, 300),
      announcementEnabled: settings.announcementEnabled !== false,
      announcementColor: color,
      coinEnabled: settings.coinEnabled !== false,
      walletPaymentEnabled: settings.walletPaymentEnabled !== false,
      minTopupAmount: cleanMinTopup,
      seasonTheme,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchSiteImages(): Promise<SiteImageMap> {
  const path = 'siteImages';
  try {
    const snap = await getDocs(query(collection(db, path), limit(30)));
    const map: SiteImageMap = {};
    for (const d of snap.docs) {
      const data = d.data() as { key?: SiteImageKey; url?: string };
      if (data.key && typeof data.url === 'string' && data.url.trim()) {
        map[data.key] = data.url.trim();
      }
    }
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveSiteImage(key: SiteImageKey, url: string): Promise<void> {
  const cleanKey = sanitizeId(key);
  const path = `siteImages/${cleanKey}`;
  const cleanUrl = url.trim().slice(0, 350000);
  try {
    await setDoc(doc(db, 'siteImages', cleanKey), {
      key: cleanKey,
      url: cleanUrl,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function resetSiteImage(key: SiteImageKey): Promise<void> {
  const cleanKey = sanitizeId(key);
  const path = `siteImages/${cleanKey}`;
  try {
    await deleteDoc(doc(db, 'siteImages', cleanKey));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Customer Wallet & Top-up Helpers ---

export async function ensureWallet(): Promise<WalletProfile> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Vui lòng đăng nhập để sử dụng ví tài khoản.');
  }
  const cleanUid = sanitizeId(user.uid);
  const ref = doc(db, 'wallets', cleanUid);
  const path = `wallets/${cleanUid}`;
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as WalletProfile;
    }
    const initialData = {
      uid: user.uid,
      email: user.email.slice(0, 160),
      displayName: (user.displayName ?? user.email.split('@')[0] ?? 'Khách hàng').slice(0, 80),
      balance: 0,
      totalDeposited: 0,
      totalSpent: 0,
      lastOrderId: '',
      lastTopupId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, initialData);
    return {
      ...initialData,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchMyWallet(uid: string): Promise<WalletProfile | null> {
  const cleanUid = sanitizeId(uid);
  const path = `wallets/${cleanUid}`;
  try {
    const snap = await getDoc(doc(db, 'wallets', cleanUid));
    if (!snap.exists()) return null;
    return snap.data() as WalletProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateWalletDisplayName(uid: string, displayName: string): Promise<void> {
  const cleanUid = sanitizeId(uid);
  const path = `wallets/${cleanUid}`;
  try {
    await updateDoc(doc(db, 'wallets', cleanUid), {
      displayName: displayName.trim().slice(0, 80) || 'Khách hàng',
      displayNameLocked: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createTopupRequest(input: {
  topupCode: string;
  amount: number;
  customerName: string;
}): Promise<TopupRequest> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Vui lòng đăng nhập trước khi tạo lệnh nạp tiền.');
  }
  await ensureWallet();
  const cleanAmount = Math.max(1_000, Math.min(50_000_000, Math.round(input.amount)));
  const cleanCode = sanitizeCode(input.topupCode);
  const transferContent = cleanCode.replace(/-/g, ' ').slice(0, 60);
  const path = 'topups';
  try {
    const payload = {
      topupCode: cleanCode,
      userId: user.uid,
      customerEmail: user.email.slice(0, 160),
      customerName:
        input.customerName.trim().slice(0, 80) || user.displayName?.slice(0, 80) || 'Khách hàng',
      amount: cleanAmount,
      transferContent,
      status: 'pending' as const,
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const docRef = await addDoc(collection(db, path), payload);
    return {
      id: docRef.id,
      ...payload,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchMyTopups(uid: string): Promise<TopupRequest[]> {
  const path = 'topups';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(30));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<TopupRequest, 'id'>),
    }));
    return items.sort((a, b) => {
      const sa =
        a.createdAt && typeof a.createdAt === 'object' && 'seconds' in a.createdAt
          ? a.createdAt.seconds
          : 0;
      const sb =
        b.createdAt && typeof b.createdAt === 'object' && 'seconds' in b.createdAt
          ? b.createdAt.seconds
          : 0;
      return sb - sa;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchMyWalletTransactions(uid: string): Promise<WalletTransaction[]> {
  const path = 'walletTransactions';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(40));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<WalletTransaction, 'id'>),
    }));
    return items.sort((a, b) => {
      const sa =
        a.createdAt && typeof a.createdAt === 'object' && 'seconds' in a.createdAt
          ? a.createdAt.seconds
          : 0;
      const sb =
        b.createdAt && typeof b.createdAt === 'object' && 'seconds' in b.createdAt
          ? b.createdAt.seconds
          : 0;
      return sb - sa;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createOrderWithWallet(
  input: Omit<CreateOrderInput, 'paymentMethod'>
): Promise<{ orderId: string; newBalance: number }> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Vui lòng đăng nhập trước khi thanh toán bằng số dư ví.');
  }
  const cleanUid = sanitizeId(user.uid);
  const walletRef = doc(db, 'wallets', cleanUid);
  const orderRef = doc(collection(db, 'orders'));
  const txRef = doc(collection(db, 'walletTransactions'));
  const cleanOrderCode = sanitizeCode(input.orderCode);
  const cleanTotal = Math.max(1000, Math.min(1_000_000_000, Math.round(input.totalPrice)));

  try {
    const newBalance = await runTransaction(db, async (tx) => {
      const walletSnap = await tx.get(walletRef);
      if (!walletSnap.exists()) {
        throw new Error('Bạn chưa kích hoạt ví tài khoản. Vui lòng mở mục Tài khoản & Ví trước.');
      }
      const wallet = walletSnap.data() as WalletProfile;
      if (wallet.balance < cleanTotal) {
        throw new Error('Số dư ví không đủ. Vui lòng nạp thêm tiền hoặc chọn chuyển khoản.');
      }
      const nextBalance = wallet.balance - cleanTotal;
      const nextSpent = wallet.totalSpent + cleanTotal;

      const cleanFarmTag = input.farmTag.trim().slice(0, 120);
      const cleanSummary = input.itemsSummary.trim().slice(0, 600);

      tx.set(orderRef, {
        orderCode: cleanOrderCode,
        userId: user.uid,
        customerEmail: user.email!.slice(0, 160),
        customerName:
          input.customerName.trim().slice(0, 80) || user.displayName?.slice(0, 80) || 'Khách hàng',
        contactPhone: (input.contactPhone ?? '').trim().slice(0, 30),
        zaloPhone: (input.zaloPhone ?? input.contactPhone ?? '').trim().slice(0, 30),
        orderType: input.orderType,
        farmTag: cleanFarmTag,
        itemsSummary: cleanSummary,
        itemCount: Math.max(1, Math.min(50, Math.round(input.itemCount))),
        totalPrice: cleanTotal,
        paymentMethod: 'wallet',
        note: input.note.trim().slice(0, 400),
        adminNote: '',
        status: 'pending',
        friendRequestSent: false,
        friendRequestLevel: '',
        friendRequestUpdated: false,
        friendMissingReported: false,
        friendMissingNote: '',
        itemMissingReported: false,
        itemMissingNote: '',
        listingPhotoUrl: '',
        itemsListed: false,
        listingDateText: '',
        paymentConfirmedByAdmin: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(walletRef, {
        balance: nextBalance,
        totalSpent: nextSpent,
        lastOrderId: orderRef.id,
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        userId: user.uid,
        type: 'purchase',
        amount: cleanTotal,
        balanceAfter: nextBalance,
        refCode: cleanOrderCode,
        note: `Thanh toán đơn #${cleanOrderCode}`.slice(0, 200),
        createdAt: serverTimestamp(),
      });

      return nextBalance;
    });

    // Write matching PII-free lookup record
    try {
      await setDoc(doc(db, 'orderLookups', cleanOrderCode), {
        orderCode: cleanOrderCode,
        userId: user.uid,
        status: 'pending',
        itemsSummary: input.itemsSummary.trim().slice(0, 600),
        farmTag: input.farmTag.trim().slice(0, 120),
        startDateText: (input.startDateText ?? '').trim().slice(0, 20),
        endDateText: (input.endDateText ?? '').trim().slice(0, 20),
        totalDays: Math.max(0, Math.min(3650, Math.round(input.totalDays ?? 0))),
        paymentMethod: 'wallet',
        totalPrice: cleanTotal,
        friendRequestSent: false,
        friendRequestLevel: '',
        friendRequestUpdated: false,
        friendMissingReported: false,
        friendMissingNote: '',
        itemMissingReported: false,
        itemMissingNote: '',
        listingPhotoUrl: '',
        itemsListed: false,
        listingDateText: '',
        paymentConfirmedByAdmin: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking
    }

    if (input.activeTagEntries && input.activeTagEntries.length > 0) {
      for (const entry of input.activeTagEntries) {
        await syncActiveFarmTagsForOrder({
          farmTagCsv: entry.farmTag,
          userId: user.uid,
          orderCode: cleanOrderCode,
          packageSummary: entry.packageTitle,
          endDateText: entry.endDateText ?? input.endDateText,
        });
      }
    } else if (
      input.farmTag.trim() &&
      (input.orderType === 'service' || input.orderType === 'mixed')
    ) {
      await syncActiveFarmTagsForOrder({
        farmTagCsv: input.farmTag.trim(),
        userId: user.uid,
        orderCode: cleanOrderCode,
        packageSummary: input.itemsSummary.trim(),
        endDateText: input.endDateText,
      });
    }

    return { orderId: orderRef.id, newBalance };
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Số dư ví') || error.message.includes('kích hoạt ví'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'orders');
  }
}

export async function createEmptyBarnDepositOrderWithWallet(input: {
  orderCode: string;
  accountCode: string;
  accountTitle: string;
  fullPrice: number;
  depositAmount: number;
  zaloPhone: string;
  customerName: string;
  note?: string;
}): Promise<{ orderId: string; orderCode: string; newBalance: number }> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Vui lòng đăng nhập để đặt cọc bằng ví số dư.');
  }
  const cleanUid = sanitizeId(user.uid);
  const walletRef = doc(db, 'wallets', cleanUid);
  const orderRef = doc(collection(db, 'orders'));
  const txRef = doc(collection(db, 'walletTransactions'));
  const cleanOrderCode = sanitizeCode(input.orderCode);
  const cleanFullPrice = Math.max(1000, Math.min(500_000_000, Math.round(input.fullPrice)));
  const cleanDeposit = Math.max(1000, Math.min(cleanFullPrice, Math.round(input.depositAmount)));
  const cleanRemaining = Math.max(0, cleanFullPrice - cleanDeposit);
  const cleanZalo = input.zaloPhone.trim().slice(0, 30);
  if (!cleanZalo) {
    throw new Error('Vui lòng nhập số điện thoại Zalo để shop liên hệ khi có acc.');
  }
  const cleanSummary = `[ORDER ACC KHO TRỐNG] ${input.accountCode.trim()} · ${input.accountTitle.trim()}`.slice(0, 600);
  const cleanNote = (input.note ?? '').trim().slice(0, 400);

  try {
    const newBalance = await runTransaction(db, async (tx) => {
      const walletSnap = await tx.get(walletRef);
      if (!walletSnap.exists()) {
        throw new Error('Bạn chưa kích hoạt ví tài khoản. Vui lòng mở mục Ví để nạp tiền trước.');
      }
      const wallet = walletSnap.data() as WalletProfile;
      if (wallet.balance < cleanDeposit) {
        throw new Error('Số dư ví không đủ để đặt cọc. Vui lòng nạp thêm tiền vào ví.');
      }
      const nextBalance = wallet.balance - cleanDeposit;
      const nextSpent = wallet.totalSpent + cleanDeposit;

      tx.set(orderRef, {
        orderCode: cleanOrderCode,
        userId: user.uid,
        customerEmail: user.email!.slice(0, 160),
        customerName:
          input.customerName.trim().slice(0, 80) || user.displayName?.slice(0, 80) || 'Khách hàng',
        contactPhone: cleanZalo,
        zaloPhone: cleanZalo,
        orderType: 'account',
        farmTag: '',
        itemsSummary: cleanSummary,
        itemCount: 1,
        totalPrice: cleanDeposit,
        depositAmount: cleanDeposit,
        remainingAmount: cleanRemaining,
        isEmptyBarnOrder: true,
        emptyBarnStage: 'ordered',
        paymentMethod: 'wallet',
        note: cleanNote,
        adminNote: '',
        status: 'pending',
        friendRequestSent: false,
        friendRequestLevel: '',
        friendRequestUpdated: false,
        friendMissingReported: false,
        friendMissingNote: '',
        itemMissingReported: false,
        itemMissingNote: '',
        listingPhotoUrl: '',
        itemsListed: false,
        listingDateText: '',
        paymentConfirmedByAdmin: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(walletRef, {
        balance: nextBalance,
        totalSpent: nextSpent,
        lastOrderId: orderRef.id,
        updatedAt: serverTimestamp(),
      });

      tx.set(txRef, {
        userId: user.uid,
        type: 'purchase',
        amount: cleanDeposit,
        balanceAfter: nextBalance,
        refCode: cleanOrderCode,
        note: `Đặt cọc order acc kho trống #${cleanOrderCode}`.slice(0, 200),
        createdAt: serverTimestamp(),
      });

      return nextBalance;
    });

    // Write PII-free lookup record (never expose zaloPhone publicly)
    try {
      await setDoc(doc(db, 'orderLookups', cleanOrderCode), {
        orderCode: cleanOrderCode,
        userId: user.uid,
        status: 'pending',
        itemsSummary: cleanSummary,
        farmTag: '',
        startDateText: '',
        endDateText: '',
        totalDays: 0,
        paymentMethod: 'wallet',
        totalPrice: cleanDeposit,
        isEmptyBarnOrder: true,
        depositAmount: cleanDeposit,
        remainingAmount: cleanRemaining,
        emptyBarnStage: 'ordered',
        friendRequestSent: false,
        friendRequestLevel: '',
        friendRequestUpdated: false,
        friendMissingReported: false,
        friendMissingNote: '',
        itemMissingReported: false,
        itemMissingNote: '',
        listingPhotoUrl: '',
        itemsListed: false,
        listingDateText: '',
        paymentConfirmedByAdmin: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-blocking lookup record creation
    }

    return { orderId: orderRef.id, orderCode: cleanOrderCode, newBalance };
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('Số dư ví') ||
        error.message.includes('kích hoạt ví') ||
        error.message.includes('Zalo'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'orders');
  }
}

export async function fetchAllTopupsForAdmin(): Promise<TopupRequest[]> {
  const path = 'topups';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<TopupRequest, 'id'>),
    }));
    return items.sort((a, b) => {
      const sa =
        a.createdAt && typeof a.createdAt === 'object' && 'seconds' in a.createdAt
          ? a.createdAt.seconds
          : 0;
      const sb =
        b.createdAt && typeof b.createdAt === 'object' && 'seconds' in b.createdAt
          ? b.createdAt.seconds
          : 0;
      return sb - sa;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAllWalletsForAdmin(): Promise<WalletProfile[]> {
  const path = 'wallets';
  try {
    const q = query(collection(db, path), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as WalletProfile)
      .sort((a, b) => b.balance - a.balance);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function approveTopupRequest(topupId: string, adminNote: string): Promise<void> {
  const cleanId = sanitizeId(topupId);
  const topupRef = doc(db, 'topups', cleanId);
  const txRef = doc(collection(db, 'walletTransactions'));
  try {
    await runTransaction(db, async (tx) => {
      const topupSnap = await tx.get(topupRef);
      if (!topupSnap.exists()) {
        throw new Error('Không tìm thấy lệnh nạp tiền.');
      }
      const topup = topupSnap.data() as Omit<TopupRequest, 'id'>;
      if (topup.status !== 'pending') {
        throw new Error('Lệnh nạp tiền này đã được xử lý trước đó.');
      }
      const walletRef = doc(db, 'wallets', sanitizeId(topup.userId));
      const walletSnap = await tx.get(walletRef);
      if (!walletSnap.exists()) {
        throw new Error('Không tìm thấy ví của khách hàng.');
      }
      const wallet = walletSnap.data() as WalletProfile;
      const nextBalance = wallet.balance + topup.amount;
      const nextDeposited = wallet.totalDeposited + topup.amount;

      tx.update(topupRef, {
        status: 'approved',
        adminNote: adminNote.trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      });
      tx.update(walletRef, {
        balance: nextBalance,
        totalDeposited: nextDeposited,
        lastTopupId: cleanId,
        updatedAt: serverTimestamp(),
      });
      tx.set(txRef, {
        userId: topup.userId,
        type: 'deposit',
        amount: topup.amount,
        balanceAfter: nextBalance,
        refCode: topup.topupCode,
        note: `Nạp tiền VietinBank (${topup.transferContent})`.slice(0, 200),
        createdAt: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Không tìm thấy') || error.message.includes('đã được xử lý'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `topups/${cleanId}`);
  }
}

export async function rejectTopupRequest(topupId: string, adminNote: string): Promise<void> {
  const cleanId = sanitizeId(topupId);
  try {
    await updateDoc(doc(db, 'topups', cleanId), {
      status: 'rejected',
      adminNote: adminNote.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `topups/${cleanId}`);
  }
}

export async function adminAdjustWalletBalance(
  targetUid: string,
  delta: number,
  note: string
): Promise<number> {
  const cleanUid = sanitizeId(targetUid);
  const walletRef = doc(db, 'wallets', cleanUid);
  const txRef = doc(collection(db, 'walletTransactions'));
  const cleanDelta = Math.round(delta);
  if (cleanDelta === 0) throw new Error('Số tiền điều chỉnh phải khác 0.');

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(walletRef);
      if (!snap.exists()) throw new Error('Không tìm thấy ví khách hàng.');
      const wallet = snap.data() as WalletProfile;
      const nextBalance = wallet.balance + cleanDelta;
      if (nextBalance < 0) throw new Error('Số dư sau điều chỉnh không thể âm.');

      tx.update(walletRef, {
        balance: nextBalance,
        totalDeposited: cleanDelta > 0 ? wallet.totalDeposited + cleanDelta : wallet.totalDeposited,
        updatedAt: serverTimestamp(),
      });
      tx.set(txRef, {
        userId: wallet.uid,
        type: cleanDelta > 0 ? 'refund' : 'adjust',
        amount: Math.min(500_000_000, Math.max(1000, Math.abs(cleanDelta))),
        balanceAfter: nextBalance,
        refCode: 'ADMIN',
        note: note.trim().slice(0, 200) || (cleanDelta > 0 ? 'Admin cộng tiền' : 'Admin trừ tiền'),
        createdAt: serverTimestamp(),
      });
      return nextBalance;
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('Không tìm thấy') || error.message.includes('không thể âm') || error.message.includes('phải khác 0'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.UPDATE, `wallets/${cleanUid}`);
  }
}

// --- Direct Customer-Admin Live Chat Helpers ---

function sortByUpdatedAtDesc<T extends { updatedAt?: unknown }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const sa =
      a.updatedAt && typeof a.updatedAt === 'object' && 'seconds' in a.updatedAt
        ? Number((a.updatedAt as { seconds: number }).seconds)
        : 0;
    const sb =
      b.updatedAt && typeof b.updatedAt === 'object' && 'seconds' in b.updatedAt
        ? Number((b.updatedAt as { seconds: number }).seconds)
        : 0;
    return sb - sa;
  });
}

export async function ensureChatThread(): Promise<ChatThread> {
  const user = auth.currentUser;
  if (!user || !user.email) {
    throw new Error('Vui lòng đăng nhập để nhắn tin trực tiếp với shop.');
  }
  const cleanUid = sanitizeId(user.uid);
  const ref = doc(db, 'chatThreads', cleanUid);
  const path = `chatThreads/${cleanUid}`;
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return { id: snap.id, ...(snap.data() as Omit<ChatThread, 'id'>) };
    }
    const payload = {
      userId: user.uid,
      customerEmail: user.email.slice(0, 160),
      customerName: (user.displayName ?? user.email.split('@')[0] ?? 'Khách hàng').slice(0, 80),
      lastMessage: '',
      lastSender: 'customer' as const,
      unreadForAdmin: 0,
      unreadForCustomer: 0,
      activeOrderCode: '',
      orderKind: '' as ChatOrderKind,
      paymentConfirmed: false,
      billSubmitted: false,
      deliveryChoice: '' as DeliveryChoice,
      deliveryValue: '',
      stockReadyNotified: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      id: cleanUid,
      ...payload,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeMyChatThread(
  uid: string,
  onData: (thread: ChatThread | null) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const cleanUid = sanitizeId(uid);
  return onSnapshot(
    doc(db, 'chatThreads', cleanUid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ id: snap.id, ...(snap.data() as Omit<ChatThread, 'id'>) });
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export function subscribeAllChatThreadsForAdmin(
  onData: (threads: ChatThread[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const q = query(collection(db, 'chatThreads'), limit(60));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ChatThread, 'id'>),
      }));
      onData(sortByUpdatedAtDesc(list));
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export function subscribeChatMessages(
  threadId: string,
  onData: (messages: ChatMessage[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const cleanThreadId = sanitizeId(threadId);
  const q = query(
    collection(db, 'chatThreads', cleanThreadId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(80)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ChatMessage, 'id'>),
      }));
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
    }
  );
}

export async function sendChatMessage(input: {
  threadId: string;
  senderRole: 'customer' | 'admin';
  type?: ChatMessageType;
  text: string;
  imageUrl?: string;
  metaCode?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Vui lòng đăng nhập để gửi tin nhắn.');
  }
  const cleanThreadId = sanitizeId(input.threadId);
  const cleanText = input.text.trim().slice(0, 1000);
  const cleanImageUrl = (input.imageUrl ?? '').trim().slice(0, 350000);
  const type = input.type ?? 'text';
  if (!cleanText && !cleanImageUrl) return;

  const msgPayload: Record<string, unknown> = {
    threadId: cleanThreadId,
    senderId: user.uid,
    senderRole: input.senderRole,
    type,
    text: cleanText || (cleanImageUrl ? 'Đã gửi hình ảnh bill thanh toán' : ''),
    createdAt: serverTimestamp(),
  };
  if (cleanImageUrl) msgPayload.imageUrl = cleanImageUrl;
  if (input.metaCode) msgPayload.metaCode = input.metaCode.trim().slice(0, 40);

  const preview = (cleanText || 'Đã gửi ảnh bill thanh toán').slice(0, 240);

  try {
    await addDoc(collection(db, 'chatThreads', cleanThreadId, 'messages'), msgPayload);
    await updateDoc(doc(db, 'chatThreads', cleanThreadId), {
      lastMessage: preview,
      lastSender: input.senderRole,
      ...(input.senderRole === 'customer'
        ? { unreadForAdmin: increment(1) }
        : { unreadForCustomer: increment(1) }),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chatThreads/${cleanThreadId}/messages`);
  }
}

export async function linkOrderToChat(input: {
  orderCode: string;
  orderKind: ChatOrderKind;
  itemsSummary: string;
  amountDueNow: number;
  fullTotal: number;
  hasDeposit: boolean;
  paymentMethodLabel: string;
  customMessage?: string;
  previewText?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const thread = await ensureChatThread();
  const cleanCode = sanitizeCode(input.orderCode);
  const introText =
    input.customMessage?.trim() ||
    (input.hasDeposit
      ? `Đơn order acc kho trống #${cleanCode}\n${input.itemsSummary}\nTổng giá trị: ${input.fullTotal.toLocaleString('vi-VN')}đ · Tiền cọc: ${input.amountDueNow.toLocaleString('vi-VN')}đ\nPhương thức: ${input.paymentMethodLabel}\nVui lòng chuyển khoản cọc và gửi bill xác nhận ngay tại đây.`
      : `Đơn hàng #${cleanCode}\n${input.itemsSummary}\nThanh toán: ${input.amountDueNow.toLocaleString('vi-VN')}đ\nPhương thức: ${input.paymentMethodLabel}`);

  try {
    await updateDoc(doc(db, 'chatThreads', thread.id), {
      customerName: (user.displayName ?? thread.customerName ?? 'Khách hàng').slice(0, 80),
      activeOrderCode: cleanCode,
      orderKind: input.orderKind,
      paymentConfirmed: false,
      billSubmitted: false,
      deliveryChoice: '',
      deliveryValue: '',
      stockReadyNotified: false,
      lastMessage: (input.previewText || `Đơn #${cleanCode} đang chờ xác nhận thanh toán`).slice(0, 240),
      lastSender: 'customer',
      unreadForAdmin: increment(1),
      updatedAt: serverTimestamp(),
    });
    await addDoc(collection(db, 'chatThreads', thread.id, 'messages'), {
      threadId: thread.id,
      senderId: user.uid,
      senderRole: 'customer',
      type: 'system',
      text: introText.slice(0, 1000),
      metaCode: cleanCode,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chatThreads/${thread.id}`);
  }
}

export async function submitOrderBillToChat(input: {
  threadId: string;
  orderCode: string;
  note: string;
  imageUrl?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Vui lòng đăng nhập trước khi gửi bill.');
  const cleanThreadId = sanitizeId(input.threadId);
  const cleanCode = input.orderCode ? sanitizeCode(input.orderCode) : '';
  const text = input.note.trim()
    ? `Xác nhận đã thanh toán${cleanCode ? ` đơn #${cleanCode}` : ''}: ${input.note.trim()}`
    : `Xác nhận đã thanh toán${cleanCode ? ` đơn #${cleanCode}` : ''} (đã gửi bill kèm theo).`;
  const cleanImageUrl = (input.imageUrl ?? '').trim().slice(0, 350000);

  const msgPayload: Record<string, unknown> = {
    threadId: cleanThreadId,
    senderId: user.uid,
    senderRole: 'customer',
    type: 'payment_bill',
    text: text.slice(0, 1000),
    createdAt: serverTimestamp(),
  };
  if (cleanImageUrl) msgPayload.imageUrl = cleanImageUrl;
  if (cleanCode) msgPayload.metaCode = cleanCode;

  try {
    await addDoc(collection(db, 'chatThreads', cleanThreadId, 'messages'), msgPayload);
    await updateDoc(doc(db, 'chatThreads', cleanThreadId), {
      billSubmitted: true,
      lastMessage: text.slice(0, 240),
      lastSender: 'customer',
      unreadForAdmin: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chatThreads/${cleanThreadId}`);
  }
}

export async function submitDeliveryChoiceToChat(input: {
  threadId: string;
  choice: 'token' | 'gmail';
  value: string;
  orderCode: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Vui lòng đăng nhập.');
  const cleanThreadId = sanitizeId(input.threadId);
  const cleanValue = input.value.trim().slice(0, 200);
  if (!cleanValue) {
    throw new Error(
      input.choice === 'token'
        ? 'Vui lòng nhập thông tin Token cần gửi shop.'
        : 'Vui lòng nhập địa chỉ Gmail chưa liên kết acc (không cần mật khẩu).'
    );
  }
  const label = input.choice === 'token' ? 'Chọn nhận acc: Gửi Token' : 'Chọn nhận acc: Gửi Gmail (không gửi mật khẩu)';
  const text = `${label}\nNội dung: ${cleanValue}`;
  try {
    await addDoc(collection(db, 'chatThreads', cleanThreadId, 'messages'), {
      threadId: cleanThreadId,
      senderId: user.uid,
      senderRole: 'customer',
      type: 'delivery_choice',
      text: text.slice(0, 1000),
      ...(input.orderCode ? { metaCode: input.orderCode.slice(0, 40) } : {}),
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'chatThreads', cleanThreadId), {
      deliveryChoice: input.choice,
      deliveryValue: cleanValue,
      lastMessage: `${label}: ${cleanValue}`.slice(0, 240),
      lastSender: 'customer',
      unreadForAdmin: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `chatThreads/${cleanThreadId}`);
  }
}

export async function adminConfirmOrderPayment(
  threadId: string,
  orderCode: string,
  customText?: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const cleanThreadId = sanitizeId(threadId);
  const text =
    customText?.trim() ||
    `Shop đã xác nhận thanh toán${orderCode ? ` đơn #${orderCode}` : ''}. Bạn vui lòng chọn 1 trong 2 hình thức nhận acc ngay bên dưới: (1) Gửi Token hoặc (2) Gửi Gmail (không cần gửi mật khẩu — lưu ý gửi Gmail chưa liên kết acc hoặc gắn chung Gmail).`;
  try {
    await updateDoc(doc(db, 'chatThreads', cleanThreadId), {
      paymentConfirmed: true,
      lastMessage: (customText
        ? `SePay đã xác nhận nhận tiền${orderCode ? ` #${orderCode}` : ''} — đã lên bill`
        : 'Shop đã xác nhận thanh toán — hãy chọn gửi Token hoặc Gmail'
      ).slice(0, 240),
      lastSender: 'admin',
      unreadForCustomer: increment(1),
      updatedAt: serverTimestamp(),
    });
    await addDoc(collection(db, 'chatThreads', cleanThreadId, 'messages'), {
      threadId: cleanThreadId,
      senderId: user.uid,
      senderRole: 'admin',
      type: 'system',
      text: text.slice(0, 1000),
      ...(orderCode ? { metaCode: orderCode.slice(0, 40) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chatThreads/${cleanThreadId}`);
  }
}

export async function adminNotifyStockReady(threadId: string, orderCode: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) return;
  const cleanThreadId = sanitizeId(threadId);
  const text = `THÔNG BÁO ĐÃ CÓ ACC${orderCode ? ` (#${orderCode})` : ''}: Acc kho trống bạn đã cọc hiện đã sẵn sàng! Vui lòng kiểm tra tin nhắn hoặc liên hệ Zalo của shop để được bàn giao ngay.`;
  try {
    await updateDoc(doc(db, 'chatThreads', cleanThreadId), {
      stockReadyNotified: true,
      lastMessage: 'Thông báo: Acc kho trống của bạn đã có sẵn!'.slice(0, 240),
      lastSender: 'admin',
      unreadForCustomer: increment(1),
      updatedAt: serverTimestamp(),
    });
    await addDoc(collection(db, 'chatThreads', cleanThreadId, 'messages'), {
      threadId: cleanThreadId,
      senderId: user.uid,
      senderRole: 'admin',
      type: 'stock_ready',
      text: text.slice(0, 1000),
      ...(orderCode ? { metaCode: orderCode.slice(0, 40) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `chatThreads/${cleanThreadId}`);
  }
}

export async function markChatRead(threadId: string, reader: 'customer' | 'admin'): Promise<void> {
  const cleanThreadId = sanitizeId(threadId);
  try {
    await updateDoc(doc(db, 'chatThreads', cleanThreadId), {
      ...(reader === 'customer' ? { unreadForCustomer: 0 } : { unreadForAdmin: 0 }),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-critical unread reset
  }
}

