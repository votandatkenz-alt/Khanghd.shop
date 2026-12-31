/**
 * Isolated, read-only Firestore backup & migration helper.
 * Used ONLY inside AdminSupabaseCard to safely export a JSON backup of Firestore
 * and sync existing records to Supabase BEFORE Firestore is ever retired.
 * NEVER writes to or deletes any Firestore documents.
 */
import { collection, doc, getDoc, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { db } from './firebase';
import { toFarmTagKey } from './format';

export interface FirestoreBackupPayload {
  exportedAt: string;
  source: 'firebase-firestore';
  counts: Record<string, number>;
  data: {
    accounts: Array<Record<string, unknown>>;
    services: Array<Record<string, unknown>>;
    shop_settings: Array<Record<string, unknown>>;
    site_images: Array<Record<string, unknown>>;
    orders: Array<Record<string, unknown>>;
    active_farm_tags: Array<Record<string, unknown>>;
    chat_threads: Array<Record<string, unknown>>;
    chat_messages: Array<Record<string, unknown>>;
  };
}

function serializeValue(val: unknown): unknown {
  if (val == null) return val;
  if (typeof val === 'object') {
    if ('toDate' in val && typeof (val as { toDate?: unknown }).toDate === 'function') {
      try {
        return (val as { toDate: () => Date }).toDate().toISOString();
      } catch {
        return null;
      }
    }
    if (Array.isArray(val)) return val.map(serializeValue);
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = serializeValue(v);
    }
    return out;
  }
  return val;
}

export async function readAllFirestoreDataForMigration(): Promise<FirestoreBackupPayload> {
  const [accSnap, svcSnap, setSnap, imgSnap] = await Promise.all([
    getDocs(query(collection(db, 'accounts'), limit(300))),
    getDocs(query(collection(db, 'servicePackages'), limit(300))),
    getDoc(doc(db, 'settings', 'shop')).catch(() => null),
    getDocs(query(collection(db, 'siteImages'), limit(100))).catch(() => null),
  ]);

  let ordDocs: Array<{ id: string; data: () => Record<string, unknown> }> = [];
  let threadDocs: Array<{ id: string; data: () => Record<string, unknown> }> = [];
  try {
    const [ordSnap, threadSnap] = await Promise.all([
      getDocs(query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(500))),
      getDocs(query(collection(db, 'chatThreads'), limit(200))).catch(() => null),
    ]);
    ordDocs = ordSnap.docs as Array<{ id: string; data: () => Record<string, unknown> }>;
    if (threadSnap) {
      threadDocs = threadSnap.docs as Array<{ id: string; data: () => Record<string, unknown> }>;
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (/permission/i.test(msg)) {
      throw new Error(
        'Chưa có quyền đọc đơn hàng/tin nhắn trên Firestore. Vui lòng nhập mật khẩu Firebase Admin (votandatkenz@gmail.com) ở ô "Kết nối Firebase" ngay phía trên rồi thử lại.'
      );
    }
    throw err;
  }

  const accounts = accSnap.docs.map((d) => ({ id: d.id, ...(serializeValue(d.data()) as object) }));
  const services = svcSnap.docs.map((d) => ({ id: d.id, ...(serializeValue(d.data()) as object) }));
  const shop_settings =
    setSnap && setSnap.exists()
      ? [{ id: 'main', ...(serializeValue(setSnap.data()) as object), walletPaymentEnabled: false }]
      : [];

  const site_images: Array<Record<string, unknown>> = [];
  if (imgSnap) {
    for (const d of imgSnap.docs) {
      const data = d.data() as { url?: string; imageUrl?: string };
      const url = typeof data.imageUrl === 'string' ? data.imageUrl : data.url;
      if (url && url.trim()) {
        site_images.push({ imageKey: d.id, imageUrl: url.trim() });
      }
    }
  }

  const rawOrders = ordDocs.map((d) => ({ id: d.id, ...(serializeValue(d.data()) as object) })) as Array<
    Record<string, unknown>
  >;

  // Fetch orderLookups by document ID (list queries are disallowed by firestore.rules)
  const lookupByCode = new Map<string, Record<string, unknown>>();
  const uniqueCodes = Array.from(
    new Set(
      rawOrders
        .map((o) => String(o.orderCode || '').trim().toUpperCase().replace(/^#+/, ''))
        .filter((c) => /^[A-Z0-9_-]{1,128}$/.test(c))
    )
  );
  for (let i = 0; i < uniqueCodes.length; i += 20) {
    const slice = uniqueCodes.slice(i, i + 20);
    await Promise.all(
      slice.map(async (code) => {
        try {
          const snap = await getDoc(doc(db, 'orderLookups', code));
          if (snap.exists()) {
            lookupByCode.set(code, serializeValue(snap.data()) as Record<string, unknown>);
          }
        } catch {
          // Skip unreadable lookup doc
        }
      })
    );
  }

  const orders = rawOrders.map((o) => {
    const cleanCode = String(o.orderCode || '').trim().toUpperCase().replace(/^#+/, '');
    const lk = lookupByCode.get(cleanCode);
    const noteStr = typeof o.note === 'string' ? o.note : '';
    return {
      ...o,
      sourceType: noteStr.includes('bên ngoài') ? 'guest_external' : 'registered',
      createdByAdmin: noteStr.includes('bên ngoài'),
      startDateText: typeof lk?.startDateText === 'string' ? lk.startDateText : '',
      endDateText: typeof lk?.endDateText === 'string' ? lk.endDateText : '',
      totalDays: typeof lk?.totalDays === 'number' ? lk.totalDays : 0,
    };
  });

  // Fetch activeFarmTags by key
  const uniqueTagKeys = Array.from(
    new Set(
      rawOrders
        .flatMap((o) => String(o.farmTag || '').split(/[,;\s]+/))
        .map((p) => toFarmTagKey(p))
        .filter((k) => /^[A-Z0-9]{3,24}$/.test(k))
    )
  );
  const active_farm_tags: Array<Record<string, unknown>> = [];
  for (let i = 0; i < uniqueTagKeys.length; i += 20) {
    const slice = uniqueTagKeys.slice(i, i + 20);
    await Promise.all(
      slice.map(async (tagKey) => {
        try {
          const snap = await getDoc(doc(db, 'activeFarmTags', tagKey));
          if (snap.exists()) {
            active_farm_tags.push({ tagKey: snap.id, ...(serializeValue(snap.data()) as object) });
          }
        } catch {
          // Skip unreadable tag doc
        }
      })
    );
  }

  const chat_threads: Array<Record<string, unknown>> = [];
  const chat_messages: Array<Record<string, unknown>> = [];
  for (const td of threadDocs) {
    chat_threads.push({ id: td.id, ...(serializeValue(td.data()) as object) });
    try {
      const msgSnap = await getDocs(query(collection(db, 'chatThreads', td.id, 'messages'), limit(200)));
      for (const md of msgSnap.docs) {
        chat_messages.push({
          id: md.id,
          threadId: td.id,
          ...(serializeValue(md.data()) as object),
        });
      }
    } catch {
      // Skip unreadable subcollection
    }
  }

  const data = {
    accounts,
    services,
    shop_settings,
    site_images,
    orders,
    active_farm_tags,
    chat_threads,
    chat_messages,
  };

  return {
    exportedAt: new Date().toISOString(),
    source: 'firebase-firestore',
    counts: {
      accounts: accounts.length,
      services: services.length,
      shop_settings: shop_settings.length,
      site_images: site_images.length,
      orders: orders.length,
      active_farm_tags: active_farm_tags.length,
      chat_threads: chat_threads.length,
      chat_messages: chat_messages.length,
    },
    data,
  };
}

export function downloadBackupJson(payload: FirestoreBackupPayload): void {
  const datePart = payload.exportedAt.slice(0, 10);
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `khang-hayday-firestore-backup-${datePart}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
