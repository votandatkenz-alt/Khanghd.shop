import crypto from 'node:crypto';
import { sendJson } from '../sepay/_shared.js';
import {
  authenticateRequest,
  extractSafeErrorDetail,
  getSupabaseServerConfig,
  mapDbOrderToClient,
  readJsonBodyLarge,
  sanitizeRowForTable,
  supabaseRestFetch,
} from './_shared.js';

function cleanTagKey(raw) {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 32);
}

export default async function handler(req, res) {
  const cfg = getSupabaseServerConfig();
  if (!cfg.configured) {
    sendJson(res, 503, { error: 'Máy chủ chưa cấu hình Supabase.' });
    return;
  }

  const auth = await authenticateRequest(req);
  if (auth.kind === 'none' || auth.kind === 'invalid' || !auth.user) {
    sendJson(res, 401, { error: 'Vui lòng đăng nhập để quản lý hoặc xem đơn hàng.' });
    return;
  }

  // GET: Admin gets all orders; registered customer gets ONLY their own orders
  if (req.method === 'GET') {
    try {
      let queryPath;
      if (auth.isAdmin) {
        queryPath = '/orders?select=*&order=created_at.desc&limit=300';
      } else {
        queryPath = `/orders?user_id=eq.${encodeURIComponent(
          auth.user.id
        )}&select=*&order=created_at.desc&limit=100`;
      }
      const resp = await supabaseRestFetch(queryPath, { method: 'GET' });
      if (!resp.ok) {
        const detail = extractSafeErrorDetail(await resp.text().catch(() => ''));
        sendJson(res, 502, {
          error: `Không tải được đơn hàng từ Supabase (HTTP ${resp.status}). ${detail}`,
        });
        return;
      }
      const rows = await resp.json();
      sendJson(res, 200, {
        orders: Array.isArray(rows) ? rows.map(mapDbOrderToClient).filter(Boolean) : [],
      });
    } catch {
      sendJson(res, 502, { error: 'Lỗi kết nối Supabase khi tải đơn hàng.' });
    }
    return;
  }

  // POST: Create order (Registered customer OR Admin creating external guest order)
  if (req.method === 'POST') {
    const body = await readJsonBodyLarge(req, 512 * 1024);
    if (!body) {
      sendJson(res, 400, { error: 'Dữ liệu đơn hàng không hợp lệ.' });
      return;
    }

    const isAdminExternal = Boolean(auth.isAdmin && body.sourceType === 'guest_external');
    const orderId =
      typeof body.id === 'string' && body.id.trim()
        ? body.id.trim().slice(0, 140)
        : `ord_${crypto.randomBytes(10).toString('hex')}`;

    const rawCode = String(body.orderCode || body.farmTag || '')
      .trim()
      .toUpperCase()
      .replace(/^#+/, '')
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 28);
    if (rawCode.length < 4) {
      sendJson(res, 400, { error: 'Mã đơn hàng / #tag cần tối thiểu 4 ký tự.' });
      return;
    }

    // Never trust client-supplied user_id or privilege flags for non-admin callers
    const cleanRow = sanitizeRowForTable('orders', {
      id: orderId,
      orderCode: rawCode,
      userId: auth.isAdmin && body.userId ? String(body.userId) : auth.user.id,
      customerEmail:
        auth.isAdmin && typeof body.customerEmail === 'string'
          ? body.customerEmail
          : auth.user.email,
      customerName:
        typeof body.customerName === 'string' && body.customerName.trim()
          ? body.customerName.trim()
          : auth.user.displayName || (isAdminExternal ? 'Khách mua ngoài' : 'Khách hàng'),
      contactPhone: String(body.contactPhone || body.zaloPhone || '').slice(0, 60),
      zaloPhone: String(body.zaloPhone || body.contactPhone || '').slice(0, 60),
      orderType: body.orderType || 'service',
      farmTag: String(body.farmTag || '').slice(0, 160),
      itemsSummary: String(body.itemsSummary || '').slice(0, 1000),
      itemCount: body.itemCount ?? 1,
      totalPrice: body.totalPrice ?? 0,
      paymentMethod: 'contact',
      note: String(body.note || '').slice(0, 2000),
      adminNote: auth.isAdmin ? String(body.adminNote || '').slice(0, 2000) : '',
      status: auth.isAdmin ? body.status || 'pending' : 'pending',
      sourceType: isAdminExternal ? 'guest_external' : 'registered',
      createdByAdmin: Boolean(auth.isAdmin && isAdminExternal),
      paymentConfirmedByAdmin: auth.isAdmin ? Boolean(body.paymentConfirmedByAdmin) : false,
      friendRequestSent: auth.isAdmin ? Boolean(body.friendRequestSent) : false,
      friendRequestLevel: auth.isAdmin ? String(body.friendRequestLevel || '') : '',
      itemsListed: auth.isAdmin ? Boolean(body.itemsListed) : false,
      listingDateText: auth.isAdmin ? body.listingDateText || null : null,
      listingPhotoUrl: auth.isAdmin ? body.listingPhotoUrl || null : null,
      startDateText: String(body.startDateText || '').slice(0, 40),
      endDateText: String(body.endDateText || '').slice(0, 40),
      totalDays: body.totalDays ?? 0,
      createdAt: body.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    if (!cleanRow) {
      sendJson(res, 400, { error: 'Không thể chuẩn hóa dữ liệu đơn hàng.' });
      return;
    }

    try {
      const resp = await supabaseRestFetch('/orders?on_conflict=id', {
        method: 'POST',
        headers: {
          Prefer: 'resolution=merge-duplicates,return=representation',
        },
        body: JSON.stringify(cleanRow),
      });
      if (!resp.ok) {
        const detail = extractSafeErrorDetail(await resp.text().catch(() => ''));
        sendJson(res, 502, {
          error: `Không thể lưu đơn hàng lên Supabase (HTTP ${resp.status}). ${detail}`,
        });
        return;
      }
      const savedRows = await resp.json().catch(() => []);
      const saved = Array.isArray(savedRows) && savedRows[0] ? savedRows[0] : cleanRow;

      // Also index farm tag(s) in active_farm_tags when it's an upgrade/land order
      if (
        cleanRow.farm_tag &&
        (cleanRow.order_type === 'service' || cleanRow.order_type === 'mixed') &&
        cleanRow.status !== 'cancelled' &&
        cleanRow.status !== 'completed'
      ) {
        const tags = cleanRow.farm_tag
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);
        for (const t of tags) {
          const tk = cleanTagKey(t);
          if (tk.length < 4) continue;
          await supabaseRestFetch('/active_farm_tags?on_conflict=tag_key', {
            method: 'POST',
            headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
            body: JSON.stringify({
              tag_key: tk,
              farm_tag: t.startsWith('#') ? t.toUpperCase() : `#${tk}`,
              package_title: cleanRow.items_summary.slice(0, 180),
              order_code: cleanRow.order_code,
              end_date_text: cleanRow.end_date_text || null,
              user_id: cleanRow.user_id,
              active: true,
              updated_at: new Date().toISOString(),
            }),
          }).catch(() => {});
        }
      }

      sendJson(res, 201, { order: mapDbOrderToClient(saved) });
    } catch {
      sendJson(res, 502, { error: 'Lỗi kết nối Supabase khi tạo đơn hàng.' });
    }
    return;
  }

  // PATCH: Customer cancels their own pending order / reports missing; Admin updates any field
  if (req.method === 'PATCH') {
    const body = await readJsonBodyLarge(req, 512 * 1024);
    if (!body) {
      sendJson(res, 400, { error: 'Dữ liệu cập nhật không hợp lệ.' });
      return;
    }
    const orderCode = String(body.orderCode || '')
      .trim()
      .toUpperCase()
      .replace(/^#+/, '')
      .replace(/[^A-Z0-9-]/g, '')
      .slice(0, 28);
    if (orderCode.length < 4) {
      sendJson(res, 400, { error: 'Mã đơn hàng không hợp lệ.' });
      return;
    }

    try {
      const findResp = await supabaseRestFetch(
        `/orders?order_code=eq.${encodeURIComponent(orderCode)}&select=*&limit=1`,
        { method: 'GET' }
      );
      if (!findResp.ok) {
        sendJson(res, 502, { error: 'Không tìm thấy đơn hàng trên Supabase.' });
        return;
      }
      const rows = await findResp.json();
      if (!Array.isArray(rows) || rows.length === 0) {
        sendJson(res, 404, { error: 'Không tìm thấy đơn hàng.' });
        return;
      }
      const existing = rows[0];
      const isOwner = existing.user_id === auth.user.id;
      if (!auth.isAdmin && !isOwner) {
        sendJson(res, 403, { error: 'Bạn không có quyền sửa đơn hàng này.' });
        return;
      }

      const patch = { updated_at: new Date().toISOString() };
      if (auth.isAdmin) {
        if (typeof body.status === 'string' && ['pending', 'processing', 'completed', 'cancelled'].includes(body.status)) {
          patch.status = body.status;
        }
        if (typeof body.adminNote === 'string') patch.admin_note = body.adminNote.slice(0, 2000);
        if (typeof body.paymentConfirmedByAdmin === 'boolean') {
          patch.payment_confirmed_by_admin = body.paymentConfirmedByAdmin;
        }
        if (typeof body.friendRequestSent === 'boolean') patch.friend_request_sent = body.friendRequestSent;
        if (typeof body.friendRequestLevel === 'string') patch.friend_request_level = body.friendRequestLevel.slice(0, 40);
        if (typeof body.friendRequestUpdated === 'boolean') patch.friend_request_updated = body.friendRequestUpdated;
        if (typeof body.itemsListed === 'boolean') patch.items_listed = body.itemsListed;
        if (typeof body.listingDateText === 'string') patch.listing_date_text = body.listingDateText.slice(0, 40);
        if (typeof body.listingPhotoUrl === 'string') patch.listing_photo_url = body.listingPhotoUrl.slice(0, 600_000);
        if (typeof body.friendMissingReported === 'boolean') patch.friend_missing_reported = body.friendMissingReported;
        if (typeof body.itemMissingReported === 'boolean') patch.item_missing_reported = body.itemMissingReported;
      } else {
        if (body.status === 'cancelled' && existing.status === 'pending') {
          patch.status = 'cancelled';
        }
        if (body.friendMissingReported === true) {
          patch.friend_missing_reported = true;
          patch.friend_missing_note = String(body.friendMissingNote || 'Chưa thấy gửi kết bạn').slice(0, 300);
        }
        if (body.itemMissingReported === true) {
          patch.item_missing_reported = true;
          patch.item_missing_note = String(body.itemMissingNote || 'Chưa thấy treo đồ').slice(0, 300);
        }
      }

      const updResp = await supabaseRestFetch(
        `/orders?order_code=eq.${encodeURIComponent(orderCode)}`,
        {
          method: 'PATCH',
          headers: { Prefer: 'return=representation' },
          body: JSON.stringify(patch),
        }
      );
      if (!updResp.ok) {
        sendJson(res, 502, { error: 'Không thể cập nhật đơn hàng trên Supabase.' });
        return;
      }
      const updatedRows = await updResp.json().catch(() => []);
      sendJson(res, 200, {
        order: Array.isArray(updatedRows) && updatedRows[0] ? mapDbOrderToClient(updatedRows[0]) : null,
      });
    } catch {
      sendJson(res, 502, { error: 'Lỗi kết nối Supabase khi cập nhật đơn hàng.' });
    }
    return;
  }

  sendJson(res, 405, { error: 'Method not allowed' });
}
