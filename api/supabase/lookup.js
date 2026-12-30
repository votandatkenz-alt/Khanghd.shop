import { sendJson } from '../sepay/_shared.js';
import {
  getSupabaseServerConfig,
  mapDbOrderToPublicLookup,
  supabaseRestFetch,
} from './_shared.js';

const PUBLIC_ORDER_COLUMNS = [
  'order_code',
  'user_id',
  'status',
  'items_summary',
  'farm_tag',
  'start_date_text',
  'end_date_text',
  'total_days',
  'payment_method',
  'total_price',
  'friend_request_sent',
  'friend_request_level',
  'friend_request_updated',
  'friend_missing_reported',
  'friend_missing_note',
  'item_missing_reported',
  'item_missing_note',
  'listing_photo_url',
  'items_listed',
  'listing_date_text',
  'payment_confirmed_by_admin',
  'is_empty_barn_order',
  'deposit_amount',
  'remaining_amount',
  'empty_barn_stage',
  'created_at',
  'updated_at',
].join(',');

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const cfg = getSupabaseServerConfig();
  if (!cfg.configured) {
    sendJson(res, 503, { error: 'Máy chủ chưa cấu hình Supabase.' });
    return;
  }

  const urlObj = new URL(req.url || '/', 'http://localhost');
  const raw = String(urlObj.searchParams.get('q') || '').trim();
  const cleanCode = raw
    .toUpperCase()
    .replace(/^#+/, '')
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 28);
  const tagKey = raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 28);

  if (cleanCode.length < 4 && tagKey.length < 4) {
    sendJson(res, 400, { error: 'Vui lòng nhập mã đơn hoặc #tag trang trại (tối thiểu 4 ký tự).' });
    return;
  }

  try {
    // 1) Exact match by order_code
    if (cleanCode.length >= 4) {
      const resp = await supabaseRestFetch(
        `/orders?order_code=eq.${encodeURIComponent(cleanCode)}&select=${PUBLIC_ORDER_COLUMNS}&limit=1`,
        { method: 'GET' }
      );
      if (resp.ok) {
        const rows = await resp.json();
        if (Array.isArray(rows) && rows.length > 0) {
          sendJson(res, 200, { order: mapDbOrderToPublicLookup(rows[0]) });
          return;
        }
      }
    }

    // 2) Fallback: lookup in active_farm_tags by stripped tagKey -> order_code
    if (tagKey.length >= 4) {
      const tagResp = await supabaseRestFetch(
        `/active_farm_tags?tag_key=eq.${encodeURIComponent(tagKey)}&select=order_code&limit=1`,
        { method: 'GET' }
      );
      if (tagResp.ok) {
        const tagRows = await tagResp.json();
        if (Array.isArray(tagRows) && tagRows[0]?.order_code) {
          const linkedCode = String(tagRows[0].order_code).trim().toUpperCase();
          const ordResp = await supabaseRestFetch(
            `/orders?order_code=eq.${encodeURIComponent(linkedCode)}&select=${PUBLIC_ORDER_COLUMNS}&limit=1`,
            { method: 'GET' }
          );
          if (ordResp.ok) {
            const ordRows = await ordResp.json();
            if (Array.isArray(ordRows) && ordRows.length > 0) {
              sendJson(res, 200, { order: mapDbOrderToPublicLookup(ordRows[0]) });
              return;
            }
          }
        }
      }

      // 3) Fallback: substring match on farm_tag column (newest first)
      const tagSearchResp = await supabaseRestFetch(
        `/orders?farm_tag=ilike.${encodeURIComponent(`*${tagKey}*`)}&select=${PUBLIC_ORDER_COLUMNS}&order=created_at.desc&limit=1`,
        { method: 'GET' }
      );
      if (tagSearchResp.ok) {
        const matchRows = await tagSearchResp.json();
        if (Array.isArray(matchRows) && matchRows.length > 0) {
          sendJson(res, 200, { order: mapDbOrderToPublicLookup(matchRows[0]) });
          return;
        }
      }
    }

    sendJson(res, 200, { order: null });
  } catch {
    sendJson(res, 502, { error: 'Không thể tra cứu đơn hàng trên Supabase lúc này.' });
  }
}
