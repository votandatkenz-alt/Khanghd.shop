# Hướng dẫn chuyển sang Supabase — Shop Khang Hayday

Toàn bộ giao diện, danh mục sản phẩm, đơn hàng, tin nhắn, cài đặt Admin, tra cứu đơn và kho ảnh đã được chuyển sang **Supabase (Auth + PostgreSQL + Storage + Realtime)**. Dữ liệu Firestore gốc **chưa bị xoá** và được giữ an toàn cho đến khi bạn sao lưu & chuyển xong.

---

## Bước 1 — Chạy file `supabase/schema.sql`

1. Mở [Supabase Dashboard](https://supabase.com/dashboard) → chọn project của bạn (`zgeepdwddsibugnhtuuo`).
2. Vào **SQL Editor** → **New query**.
3. Dán **toàn bộ** nội dung file `supabase/schema.sql` → bấm **Run**.
4. File này tự động tạo:
   - Các bảng: `profiles`, `accounts`, `services`, `shop_settings`, `site_images`, `orders`, `active_farm_tags`, `chat_threads`, `chat_messages` (giữ `user_accounts` legacy bị khoá từ trình duyệt).
   - Cột `show_illustration_label` cho bật/tắt nhãn *"Ảnh minh họa"*.
   - Hàm `lookup_order_public` để khách tra cứu đơn **không lộ email/SĐT**.
   - **RLS** phân quyền khách hàng / Admin (`votandatkenz@gmail.com`).
   - Bucket Storage **`shop-images`** (công khai đọc, chỉ Admin tải/sửa/xoá).
   - **Realtime** cho `orders`, `chat_threads`, `chat_messages`.
   - Quyền `GRANT` đầy đủ (tránh lỗi `42501`).

---

## Bước 2 — Bật Supabase Auth & tạo tài khoản Admin

1. Trong Supabase Dashboard → **Authentication → Providers → Email**: bật **Enable Email provider**.
2. (Khuyến nghị) Vào **Authentication → Users → Add user → Create new user**:
   - **Email:** `votandatkenz@gmail.com`
   - **Password:** mật khẩu quản trị riêng của bạn
   - Bật **Auto Confirm User** → **Create user**.
   - Trigger `handle_new_auth_user` sẽ tự động gán `role = 'admin'` cho tài khoản này trong `public.profiles`.

---

## Bước 3 — Cấu hình biến môi trường trên Vercel

Vào **Vercel → Project (`shopkhanghd`) → Settings → Environment Variables** và đảm bảo có đủ 4 biến:

| Biến môi trường | Giá trị lấy ở đâu trong Supabase | Ghi chú |
|---|---|---|
| `VITE_SUPABASE_URL` | Project Settings → API → Project URL | Công khai (trình duyệt) |
| `VITE_SUPABASE_ANON_KEY` | Project Settings → API → `anon` / `publishable` key | Công khai (bảo vệ bằng RLS) |
| `SUPABASE_URL` | Giống `VITE_SUPABASE_URL` | Server Vercel |
| `SUPABASE_SERVICE_ROLE_KEY` | Project Settings → API → `service_role` / `sb_secret_...` key | **BÍ MẬT**, tuyệt đối không đặt `VITE_` |

Sau khi thêm xong → bấm **Redeploy** trên Vercel.

---

## Bước 4 — Sao lưu Firestore & Chuyển toàn bộ dữ liệu sang Supabase

1. Mở web `https://shopkhanghd.vercel.app/` → mở khu vực Quản trị (Admin) bằng email `votandatkenz@gmail.com`.
2. Vào tab **Cài đặt** → kéo xuống thẻ **Supabase: Sao lưu & Chuyển dữ liệu từ Firestore**.
3. Bấm **1. Sao lưu Firestore (.json)** → lưu file `khang-hayday-firestore-backup-YYYY-MM-DD.json` về máy để dự phòng.
4. Bấm **2. Chuyển toàn bộ sang Supabase** → hệ thống tự chuyển toàn bộ `accounts`, `services`, `shop_settings`, `site_images`, `orders`, `active_farm_tags`, `chat_threads`, `chat_messages` sang Supabase (không xoá dữ liệu Firestore gốc).
5. Bấm **Kiểm tra kết nối** để xác nhận số lượng bản ghi khớp đầy đủ.

---

## Tối ưu & Bảo mật đã áp dụng

- **Nén ảnh WebP tự động (300–500KB)** trước khi tải lên Supabase Storage (`shop-images`) với `cache-control: 1 năm`.
- **Cache 5 phút (`localStorage` + dedup trong bộ nhớ)** cho Acc, Dịch vụ, Cài đặt, Ảnh giao diện để giảm băng thông Supabase xuống mức thấp nhất.
- **Tự động làm mới cache** ngay khi Admin thêm/sửa/xoá sản phẩm hoặc lưu cài đặt.
- **Chỉ tạo mã đơn web cho Nâng Kho - Mở đất**, giữ nguyên toàn bộ quy trình liên hệ qua Zalo/Facebook.
- **Không xoá Firestore** cho đến khi bạn xác nhận dữ liệu trên Supabase đã đầy đủ và ổn định.
