-- Shop Khang Hayday — Supabase PostgreSQL Schema & RLS
-- Cách dùng: Mở Supabase Dashboard -> SQL Editor -> New query -> Dán toàn bộ nội dung file này -> Run.

-- 1. Tài khoản Hay Day (Acc kho trống / Kho có đồ)
create table if not exists public.accounts (
  id text primary key,
  code text not null unique,
  title text not null,
  tier text not null check (tier in ('starter', 'pro', 'vip', 'kho_trong', 'kho_co_do')),
  level integer not null default 1,
  barn integer not null default 50,
  silo integer not null default 50,
  coins bigint not null default 0,
  diamonds integer not null default 0,
  land_expanded integer not null default 0,
  town_level integer not null default 0,
  machines_unlocked integer not null default 0,
  price bigint not null default 0,
  status text not null default 'available' check (status in ('available', 'reserved', 'sold')),
  image_key text not null default 'starter',
  image_url text,
  image_urls jsonb not null default '[]'::jsonb,
  highlights text not null default '',
  supercell_status text not null default '',
  discount_percent integer not null default 0,
  stock_count integer not null default 1,
  warehouse_contents text,
  diamonds_random boolean not null default false,
  land_note text,
  farm_info text,
  has_warranty boolean not null default false,
  has_lock_warranty_60 boolean not null default false,
  has_lock_warranty_58 boolean not null default false,
  deposit_amount bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Gói dịch vụ (Nâng kho, Mở đất, Food, Coin)
create table if not exists public.services (
  id text primary key,
  code text not null unique,
  category text not null check (category in ('barn', 'silo', 'combo_kho', 'land', 'food', 'coin')),
  title text not null,
  description text not null default '',
  unit_label text not null default '',
  price bigint not null default 0,
  eta_text text not null default '',
  materials_summary text not null default '',
  active boolean not null default true,
  sort_order integer not null default 0,
  in_stock boolean not null default true,
  discount_percent integer not null default 0,
  image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Cấu hình cửa hàng (1 dòng duy nhất id = 'main')
create table if not exists public.shop_settings (
  id text primary key default 'main',
  brand text not null default 'Shop Khang Hayday',
  zalo text not null default '',
  hours text not null default '07:00 - 22:00',
  bank_name text not null default '',
  bank_account text not null default '',
  bank_holder text not null default '',
  is_open boolean not null default true,
  announcement_text text not null default '',
  announcement_enabled boolean not null default true,
  announcement_color text not null default 'sunset',
  coin_enabled boolean not null default true,
  wallet_payment_enabled boolean not null default true,
  min_topup_amount bigint not null default 2000,
  season_theme text not null default 'default',
  updated_at timestamptz not null default now()
);

-- 4. Ảnh giao diện / banner tùy chỉnh
create table if not exists public.site_images (
  image_key text primary key,
  image_url text not null,
  updated_at timestamptz not null default now()
);

-- 5. Đơn hàng
create table if not exists public.orders (
  id text primary key,
  order_code text not null unique,
  user_id text not null,
  customer_email text not null default '',
  customer_name text not null default '',
  contact_phone text not null default '',
  order_type text not null check (order_type in ('account', 'service', 'mixed')),
  farm_tag text not null default '',
  items_summary text not null default '',
  item_count integer not null default 1,
  total_price bigint not null default 0,
  payment_method text not null check (payment_method in ('vietqr', 'sepay', 'momo', 'contact', 'wallet')),
  note text not null default '',
  admin_note text not null default '',
  status text not null default 'pending' check (status in ('pending', 'processing', 'completed', 'cancelled')),
  friend_request_sent boolean not null default false,
  friend_request_level text not null default '',
  friend_request_updated boolean not null default false,
  friend_missing_reported boolean not null default false,
  friend_missing_note text not null default '',
  item_missing_reported boolean not null default false,
  item_missing_note text not null default '',
  listing_photo_url text,
  items_listed boolean not null default false,
  listing_date_text text,
  payment_confirmed_by_admin boolean not null default false,
  is_empty_barn_order boolean not null default false,
  deposit_amount bigint,
  remaining_amount bigint,
  zalo_phone text,
  empty_barn_stage text check (empty_barn_stage in ('ordered', 'account_ready', 'delivered')),
  start_date_text text not null default '',
  end_date_text text not null default '',
  total_days integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_user_id on public.orders (user_id);
create index if not exists idx_orders_status on public.orders (status);
create index if not exists idx_orders_created_at on public.orders (created_at desc);

-- 6. Ví người dùng
create table if not exists public.wallets (
  uid text primary key,
  email text not null default '',
  display_name text not null default '',
  display_name_locked boolean not null default false,
  balance bigint not null default 0 check (balance >= 0),
  total_deposited bigint not null default 0,
  total_spent bigint not null default 0,
  last_order_id text not null default '',
  last_topup_id text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. Yêu cầu nạp tiền
create table if not exists public.topup_requests (
  id text primary key,
  topup_code text not null unique,
  user_id text not null,
  customer_email text not null default '',
  customer_name text not null default '',
  amount bigint not null check (amount > 0),
  transfer_content text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  admin_note text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_topup_requests_user_id on public.topup_requests (user_id);
create index if not exists idx_topup_requests_status on public.topup_requests (status);

-- 8. Lịch sử biến động số dư ví
create table if not exists public.wallet_transactions (
  id text primary key,
  user_id text not null,
  type text not null check (type in ('deposit', 'purchase', 'refund', 'adjust')),
  amount bigint not null,
  balance_after bigint not null,
  ref_code text not null default '',
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_wallet_tx_user_id on public.wallet_transactions (user_id, created_at desc);

-- 9. Khóa #tag đang có gói Nâng kho - Mở đất hoạt động
create table if not exists public.active_farm_tags (
  tag_key text primary key,
  farm_tag text not null default '',
  package_title text not null default '',
  order_code text not null default '',
  end_date_text text,
  user_id text not null,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

-- 10. Hội thoại & tin nhắn hỗ trợ
create table if not exists public.chat_threads (
  id text primary key,
  user_id text not null,
  customer_email text not null default '',
  customer_name text not null default '',
  last_message text not null default '',
  last_sender text not null default 'customer' check (last_sender in ('customer', 'admin')),
  unread_for_admin integer not null default 0,
  unread_for_customer integer not null default 0,
  active_order_code text not null default '',
  order_kind text not null default '',
  payment_confirmed boolean not null default false,
  bill_submitted boolean not null default false,
  delivery_choice text not null default '',
  delivery_value text not null default '',
  stock_ready_notified boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.chat_messages (
  id text primary key,
  thread_id text not null references public.chat_threads(id) on delete cascade,
  sender_id text not null,
  sender_role text not null check (sender_role in ('customer', 'admin')),
  type text not null default 'text' check (type in ('text', 'payment_bill', 'delivery_choice', 'stock_ready', 'system')),
  text text not null default '',
  image_url text,
  meta_code text,
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_messages_thread_id on public.chat_messages (thread_id, created_at asc);

-- Helper: kiểm tra quyền Admin theo email trong JWT (khi dùng Supabase Auth)
create or replace function public.is_admin()
returns boolean
language sql
stable
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) = 'votandatkenz@gmail.com';
$$;

-- Bật Row Level Security (RLS) trên toàn bộ bảng
alter table public.accounts enable row level security;
alter table public.services enable row level security;
alter table public.shop_settings enable row level security;
alter table public.site_images enable row level security;
alter table public.orders enable row level security;
alter table public.wallets enable row level security;
alter table public.topup_requests enable row level security;
alter table public.wallet_transactions enable row level security;
alter table public.active_farm_tags enable row level security;
alter table public.chat_threads enable row level security;
alter table public.chat_messages enable row level security;

-- Công khai CHỈ ĐỌC danh mục, cài đặt & ảnh giao diện
drop policy if exists "accounts_public_read" on public.accounts;
create policy "accounts_public_read" on public.accounts for select using (true);
drop policy if exists "accounts_admin_all" on public.accounts;
create policy "accounts_admin_all" on public.accounts for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "services_public_read" on public.services;
create policy "services_public_read" on public.services for select using (true);
drop policy if exists "services_admin_all" on public.services;
create policy "services_admin_all" on public.services for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "shop_settings_public_read" on public.shop_settings;
create policy "shop_settings_public_read" on public.shop_settings for select using (true);
drop policy if exists "shop_settings_admin_all" on public.shop_settings;
create policy "shop_settings_admin_all" on public.shop_settings for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "site_images_public_read" on public.site_images;
create policy "site_images_public_read" on public.site_images for select using (true);
drop policy if exists "site_images_admin_all" on public.site_images;
create policy "site_images_admin_all" on public.site_images for all using (public.is_admin()) with check (public.is_admin());

-- Đơn hàng: chỉ chủ đơn hoặc Admin đọc; Admin toàn quyền
drop policy if exists "orders_owner_or_admin_read" on public.orders;
create policy "orders_owner_or_admin_read" on public.orders
  for select using (user_id = auth.uid()::text or public.is_admin());
drop policy if exists "orders_admin_all" on public.orders;
create policy "orders_admin_all" on public.orders
  for all using (public.is_admin()) with check (public.is_admin());

-- Ví & giao dịch: chỉ chủ ví hoặc Admin đọc (ghi/cộng tiền thực hiện qua server service_role)
drop policy if exists "wallets_owner_or_admin_read" on public.wallets;
create policy "wallets_owner_or_admin_read" on public.wallets
  for select using (uid = auth.uid()::text or public.is_admin());
drop policy if exists "wallets_admin_all" on public.wallets;
create policy "wallets_admin_all" on public.wallets
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "topups_owner_or_admin_read" on public.topup_requests;
create policy "topups_owner_or_admin_read" on public.topup_requests
  for select using (user_id = auth.uid()::text or public.is_admin());
drop policy if exists "topups_admin_all" on public.topup_requests;
create policy "topups_admin_all" on public.topup_requests
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "wallet_tx_owner_or_admin_read" on public.wallet_transactions;
create policy "wallet_tx_owner_or_admin_read" on public.wallet_transactions
  for select using (user_id = auth.uid()::text or public.is_admin());

drop policy if exists "active_tags_owner_or_admin_read" on public.active_farm_tags;
create policy "active_tags_owner_or_admin_read" on public.active_farm_tags
  for select using (user_id = auth.uid()::text or public.is_admin());
drop policy if exists "active_tags_admin_all" on public.active_farm_tags;
create policy "active_tags_admin_all" on public.active_farm_tags
  for all using (public.is_admin()) with check (public.is_admin());

-- Chat: chỉ chủ hội thoại hoặc Admin
drop policy if exists "chat_threads_owner_or_admin" on public.chat_threads;
create policy "chat_threads_owner_or_admin" on public.chat_threads
  for all using (user_id = auth.uid()::text or public.is_admin())
  with check (user_id = auth.uid()::text or public.is_admin());

drop policy if exists "chat_messages_owner_or_admin" on public.chat_messages;
create policy "chat_messages_owner_or_admin" on public.chat_messages
  for all using (
    public.is_admin()
    or exists (
      select 1 from public.chat_threads t
      where t.id = chat_messages.thread_id and t.user_id = auth.uid()::text
    )
  )
  with check (
    public.is_admin()
    or exists (
      select 1 from public.chat_threads t
      where t.id = chat_messages.thread_id and t.user_id = auth.uid()::text
    )
  );

-- (Tùy chọn lưu ảnh ngay trên Supabase Storage mà không cần Cloudflare R2)
-- Vào Supabase -> Storage -> Create bucket: đặt tên `shop-media`, bật Public bucket.
