import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { dataUrlToBlob } from './image';

const SUPABASE_URL = String(import.meta.env.VITE_SUPABASE_URL || '').trim();
const SUPABASE_ANON_KEY = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const SHOP_IMAGES_BUCKET = 'shop-images';

let cachedClient: SupabaseClient | null = null;

export function isSupabaseClientConfigured(): boolean {
  return Boolean(
    SUPABASE_URL &&
      SUPABASE_ANON_KEY &&
      /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(URLSafe(SUPABASE_URL).origin)
  );
}

function URLSafe(raw: string): { origin: string } {
  try {
    const u = new URL(raw);
    return { origin: u.origin };
  } catch {
    return { origin: '' };
  }
}

export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (!isSupabaseClientConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      realtime: {
        params: { eventsPerSecond: 5 },
      },
    });
  }
  return cachedClient;
}

export async function getSupabaseAccessToken(): Promise<string | null> {
  const sb = getSupabaseBrowserClient();
  if (!sb) return null;
  try {
    const { data } = await sb.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

/**
 * Upload compressed WebP image directly to Supabase Storage (`shop-images` bucket)
 * using the active Supabase Auth Admin session (enforced by storage RLS).
 * Returns public HTTPS URL for fast CDN caching.
 */
export async function uploadImageDirectToSupabaseStorage(params: {
  dataUrl: string;
  folder: 'accounts' | 'services' | 'site' | 'orders';
  fileNamePrefix?: string;
}): Promise<{ url: string; path: string; error?: undefined } | { url: null; path: null; error: string } | null> {
  const sb = getSupabaseBrowserClient();
  if (!sb) return null;
  const { data: sessionData } = await sb.auth.getSession();
  if (!sessionData.session) {
    return { url: null, path: null, error: 'Phiên đăng nhập quản trị Supabase chưa sẵn sàng.' };
  }

  const blob = dataUrlToBlob(params.dataUrl);
  const ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
  const safePrefix = (params.fileNamePrefix || 'img')
    .toLowerCase()
    .replace(/[^a-z0-9-_]/g, '')
    .slice(0, 32);
  const rand = Math.random().toString(36).slice(2, 9);
  const objectPath = `${params.folder}/${safePrefix}-${Date.now()}-${rand}.${ext}`;

  const { error } = await sb.storage.from(SHOP_IMAGES_BUCKET).upload(objectPath, blob, {
    contentType: blob.type || 'image/webp',
    cacheControl: '31536000',
    upsert: true,
  });

  if (error) {
    return { url: null, path: null, error: error.message || 'Storage upload failed' };
  }

  const { data: pub } = sb.storage.from(SHOP_IMAGES_BUCKET).getPublicUrl(objectPath);
  if (!pub?.publicUrl) {
    return { url: null, path: null, error: 'Không lấy được link ảnh công khai từ Supabase Storage.' };
  }
  return { url: pub.publicUrl, path: objectPath };
}
