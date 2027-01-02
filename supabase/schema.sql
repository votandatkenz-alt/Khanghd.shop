-- ============================================================================
-- SHOP KHANG HAYDAY — SUPABASE FULL SCHEMA, AUTH, RLS, STORAGE & REALTIME (v3)
-- Chuyển toàn bộ từ Firebase Firestore sang Supabase PostgreSQL + Auth + Storage
-- ============================================================================
-- Cách chạy:
--   1. Mở Supabase Dashboard -> SQL Editor -> New query
--   2. Dán toàn bộ nội dung file này -> bấm Run
--   3. Không cần xoá dữ liệu cũ (mọi lệnh đều idempotent: if not exists / drop if exists)
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 0. EXTENSION & HÀM TIỆN ÍCH
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. HỒ SƠ NGƯỜI DÙNG LIÊN KẾT SUPABASE AUTH (auth.users -> public.profiles)
-- ----------------------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  display_name text not null default '',
  role text not null default 'customer' check (role in ('customer', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_role on public.profiles (role);
create index if not exists idx_profiles_email_lower on public.profiles (lower(email));

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Tự động tạo hồ sơ trong public.profiles khi người dùng đăng ký qua Supabase Auth.
-- Chỉ email quản trị viên chính chủ mới được tự gán vai trò 'admin'.
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  user_email text := lower(coalesce(new.email, ''));
  initial_name text := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    split_part(user_email, '@', 1),
    'Khách hàng'
  );
  initial_role text := case
    when user_email = 'votandatkenz@gmail.com' then 'admin'
    else 'customer'
  end;
begin
  insert into public.profiles (id, email, display_name, role)
  values (new.id, user_email, left(initial_name, 80), initial_role)
  on conflict (id) do update
    set email = excluded.email,
        role = case when excluded.email = 'votandatkenz@gmail.com' then 'admin' else public.profiles.role end,
        updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- Hàm kiểm tra quyền Admin dùng chung cho mọi chính sách RLS & Storage
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'votandatkenz@gmail.com'
    or exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and p.role = 'admin'
    );
$$;

-- ----------------------------------------------------------------------------
-- 2. TÀI KHOẢN HAY DAY (Acc kho trống / Kho có đồ)
-- ----------------------------------------------------------------------------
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
  discount_percent numeric(8,4) not null default 0,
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

alter table public.accounts
  alter column discount_percent type numeric(8,4) using discount_percent::numeric(8,4);

create index if not exists idx_accounts_tier_status on public.accounts (tier, status);
create index if not exists idx_accounts_created_at on public.accounts (created_at desc);

-- ----------------------------------------------------------------------------
-- 3. GÓI DỊCH VỤ (Nâng kho, Mở đất, Combo, Food, Coin)
-- ----------------------------------------------------------------------------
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
  discount_percent numeric(8,4) not null default 0,
  image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.services
  alter column discount_percent type numeric(8,4) using discount_percent::numeric(8,4);

create index if not exists idx_services_cat_sort on public.services (category, active, sort_order asc);

-- ----------------------------------------------------------------------------
-- 4. CẤU HÌNH CỬA HÀNG (1 dòng duy nhất id = 'main')
-- ----------------------------------------------------------------------------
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
  wallet_payment_enabled boolean not null default false,
  min_topup_amount bigint not null default 2000,
  season_theme text not null default 'default',
  show_illustration_label boolean not null default true,
  updated_at timestamptz not null default now()
);

-- Nâng cấp an toàn cho bảng cũ
alter table public.shop_settings
  add column if not exists show_illustration_label boolean not null default true;

-- ----------------------------------------------------------------------------
-- 5. ẢNH GIAO DIỆN / BANNER TÙY CHỈNH
-- ----------------------------------------------------------------------------
create table if not exists public.site_images (
  image_key text primary key,
  image_url text not null,
  updated_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 6. BẢNG LEGACY user_accounts (chỉ server service_role truy cập để tương thích API cũ)
-- ----------------------------------------------------------------------------
create table if not exists public.user_accounts (
  id text primary key,
  email text not null unique,
  display_name text not null default '',
  role text not null default 'customer' check (role in ('customer', 'admin')),
  password_hash text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_user_accounts_role on public.user_accounts (role);
create index if not exists idx_user_accounts_email_lower on public.user_accounts (lower(email));

-- ----------------------------------------------------------------------------
-- 7. ĐƠN HÀNG (Nâng Kho - Mở đất & đơn Admin tạo cho khách mua ngoài)
-- ----------------------------------------------------------------------------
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
  payment_method text not null default 'contact' check (payment_method in ('vietqr', 'sepay', 'momo', 'contact', 'wallet')),
  note text not null default '',
  admin_note text not null default '',
  status text not null default 'pending' check (status in ('pending', 'processing', 'completed', 'cancelled')),
  source_type text not null default 'registered' check (source_type in ('registered', 'guest_external')),
  created_by_admin boolean not null default false,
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

alter table public.orders add column if not exists source_type text not null default 'registered';
alter table public.orders add column if not exists created_by_admin boolean not null default false;

create index if not exists idx_orders_user_id on public.orders (user_id);
create index if not exists idx_orders_customer_email on public.orders (lower(customer_email));
create index if not exists idx_orders_farm_tag on public.orders (farm_tag);
create index if not exists idx_orders_status on public.orders (status);
create index if not exists idx_orders_created_at on public.orders (created_at desc);

-- ----------------------------------------------------------------------------
-- 8. KHÓA #TAG ĐANG CÓ GÓI NÂNG KHO - MỞ ĐẤT HOẠT ĐỘNG
-- ----------------------------------------------------------------------------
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

create index if not exists idx_active_farm_tags_order_code on public.active_farm_tags (order_code);
create index if not exists idx_active_farm_tags_active on public.active_farm_tags (active);

-- ----------------------------------------------------------------------------
-- 9. TIN NHẮN HỖ TRỢ KHÁCH HÀNG & ADMIN (Chat Threads & Messages)
-- ----------------------------------------------------------------------------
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

create index if not exists idx_chat_threads_user_id on public.chat_threads (user_id);
create index if not exists idx_chat_threads_updated_at on public.chat_threads (updated_at desc);

create table if not exists public.chat_messages (
  id text primary key,
  thread_id text not null references public.chat_threads (id) on delete cascade,
  sender_id text not null,
  sender_role text not null default 'customer' check (sender_role in ('customer', 'admin')),
  type text not null default 'text' check (type in ('text', 'payment_bill', 'delivery_choice', 'stock_ready', 'system')),
  text text not null default '',
  image_url text,
  meta_code text,
  created_at timestamptz not null default now()
);

create index if not exists idx_chat_messages_thread_created on public.chat_messages (thread_id, created_at asc);

-- ----------------------------------------------------------------------------
-- 10. RPC TRA CỨU ĐƠN CÔNG KHAI (KHÔNG LỘ EMAIL / SĐT / GHI CHÚ RIÊNG)
-- ----------------------------------------------------------------------------
create or replace function public.lookup_order_public(query_text text)
returns table (
  order_code text,
  user_id text,
  status text,
  items_summary text,
  farm_tag text,
  start_date_text text,
  end_date_text text,
  total_days integer,
  payment_method text,
  total_price bigint,
  friend_request_sent boolean,
  friend_request_level text,
  friend_request_updated boolean,
  friend_missing_reported boolean,
  friend_missing_note text,
  item_missing_reported boolean,
  item_missing_note text,
  items_listed boolean,
  listing_date_text text,
  payment_confirmed_by_admin boolean,
  is_empty_barn_order boolean,
  deposit_amount bigint,
  remaining_amount bigint,
  empty_barn_stage text,
  created_at timestamptz,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  clean_code text := upper(regexp_replace(regexp_replace(coalesce(query_text, ''), '^#+', ''), '[^A-Za-z0-9-]', '', 'g'));
  tag_key_in text := upper(regexp_replace(coalesce(query_text, ''), '[^A-Za-z0-9]', '', 'g'));
  linked_code text;
begin
  if length(clean_code) < 4 and length(tag_key_in) < 4 then
    return;
  end if;

  -- 1) Exact match by order_code
  return query
    select
      o.order_code, o.user_id, o.status, o.items_summary, o.farm_tag,
      o.start_date_text, o.end_date_text, o.total_days, o.payment_method,
      o.total_price, o.friend_request_sent, o.friend_request_level,
      o.friend_request_updated, o.friend_missing_reported, o.friend_missing_note,
      o.item_missing_reported, o.item_missing_note, o.items_listed,
      o.listing_date_text, o.payment_confirmed_by_admin, o.is_empty_barn_order,
      o.deposit_amount, o.remaining_amount, o.empty_barn_stage,
      o.created_at, o.updated_at
    from public.orders o
    where upper(o.order_code) = clean_code
    limit 1;

  if found then
    return;
  end if;

  -- 2) Match via active_farm_tags index
  select t.order_code into linked_code
  from public.active_farm_tags t
  where t.tag_key = tag_key_in
  limit 1;

  if linked_code is not null then
    return query
      select
        o.order_code, o.user_id, o.status, o.items_summary, o.farm_tag,
        o.start_date_text, o.end_date_text, o.total_days, o.payment_method,
        o.total_price, o.friend_request_sent, o.friend_request_level,
        o.friend_request_updated, o.friend_missing_reported, o.friend_missing_note,
        o.item_missing_reported, o.item_missing_note, o.items_listed,
        o.listing_date_text, o.payment_confirmed_by_admin, o.is_empty_barn_order,
        o.deposit_amount, o.remaining_amount, o.empty_barn_stage,
        o.created_at, o.updated_at
      from public.orders o
      where upper(o.order_code) = upper(linked_code)
      limit 1;
    if found then
      return;
    end if;
  end if;

  -- 3) Fallback substring match on farm_tag (newest first)
  return query
    select
      o.order_code, o.user_id, o.status, o.items_summary, o.farm_tag,
      o.start_date_text, o.end_date_text, o.total_days, o.payment_method,
      o.total_price, o.friend_request_sent, o.friend_request_level,
      o.friend_request_updated, o.friend_missing_reported, o.friend_missing_note,
      o.item_missing_reported, o.item_missing_note, o.items_listed,
      o.listing_date_text, o.payment_confirmed_by_admin, o.is_empty_barn_order,
      o.deposit_amount, o.remaining_amount, o.empty_barn_stage,
      o.created_at, o.updated_at
    from public.orders o
    where upper(regexp_replace(o.farm_tag, '[^A-Za-z0-9]', '', 'g')) like '%' || tag_key_in || '%'
    order by o.created_at desc
    limit 1;
end;
$$;

grant execute on function public.lookup_order_public(text) to anon, authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 11. ROW LEVEL SECURITY (RLS) — PHÂN QUYỀN KHÁCH HÀNG & ADMIN
-- ----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.accounts enable row level security;
alter table public.services enable row level security;
alter table public.shop_settings enable row level security;
alter table public.site_images enable row level security;
alter table public.user_accounts enable row level security;
alter table public.orders enable row level security;
alter table public.active_farm_tags enable row level security;
alter table public.chat_threads enable row level security;
alter table public.chat_messages enable row level security;

-- profiles
drop policy if exists "profiles_owner_or_admin_select" on public.profiles;
create policy "profiles_owner_or_admin_select" on public.profiles
  for select using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles_owner_update_name" on public.profiles;
create policy "profiles_owner_update_name" on public.profiles
  for update using (id = auth.uid() or public.is_admin())
  with check (
    public.is_admin()
    or (id = auth.uid() and role = 'customer')
  );

drop policy if exists "profiles_admin_all" on public.profiles;
create policy "profiles_admin_all" on public.profiles
  for all using (public.is_admin()) with check (public.is_admin());

-- Public catalog & settings: READ public, WRITE Admin only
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

-- Legacy user_accounts: strictly blocked from browser (service_role only)
drop policy if exists "user_accounts_deny_all" on public.user_accounts;
create policy "user_accounts_deny_all" on public.user_accounts for all using (false) with check (false);

-- orders: owner reads/inserts own pending order/updates safe fields, Admin full access
drop policy if exists "orders_owner_or_admin_read" on public.orders;
create policy "orders_owner_or_admin_read" on public.orders
  for select using (user_id = auth.uid()::text or public.is_admin());

drop policy if exists "orders_owner_insert" on public.orders;
create policy "orders_owner_insert" on public.orders
  for insert with check (
    public.is_admin()
    or (
      auth.uid() is not null
      and user_id = auth.uid()::text
      and status = 'pending'
      and payment_confirmed_by_admin = false
      and created_by_admin = false
    )
  );

drop policy if exists "orders_owner_safe_update" on public.orders;
create policy "orders_owner_safe_update" on public.orders
  for update using (user_id = auth.uid()::text or public.is_admin())
  with check (
    public.is_admin()
    or (user_id = auth.uid()::text and payment_confirmed_by_admin = false)
  );

drop policy if exists "orders_admin_delete" on public.orders;
create policy "orders_admin_delete" on public.orders
  for delete using (public.is_admin());

-- active_farm_tags: public read check for duplicate tag prevention, owner/admin insert, admin full
drop policy if exists "active_tags_owner_or_admin_read" on public.active_farm_tags;
create policy "active_tags_owner_or_admin_read" on public.active_farm_tags
  for select using (true);

drop policy if exists "active_tags_owner_insert" on public.active_farm_tags;
create policy "active_tags_owner_insert" on public.active_farm_tags
  for insert with check (user_id = auth.uid()::text or public.is_admin());

drop policy if exists "active_tags_admin_all" on public.active_farm_tags;
create policy "active_tags_admin_all" on public.active_farm_tags
  for all using (public.is_admin()) with check (public.is_admin());

-- chat_threads & chat_messages
drop policy if exists "chat_threads_owner_or_admin_select" on public.chat_threads;
create policy "chat_threads_owner_or_admin_select" on public.chat_threads
  for select using (user_id = auth.uid()::text or public.is_admin());

drop policy if exists "chat_threads_owner_or_admin_insert" on public.chat_threads;
create policy "chat_threads_owner_or_admin_insert" on public.chat_threads
  for insert with check (user_id = auth.uid()::text or public.is_admin());

drop policy if exists "chat_threads_owner_or_admin_update" on public.chat_threads;
create policy "chat_threads_owner_or_admin_update" on public.chat_threads
  for update using (user_id = auth.uid()::text or public.is_admin())
  with check (user_id = auth.uid()::text or public.is_admin());

drop policy if exists "chat_threads_admin_delete" on public.chat_threads;
create policy "chat_threads_admin_delete" on public.chat_threads
  for delete using (public.is_admin());

drop policy if exists "chat_messages_participant_select" on public.chat_messages;
create policy "chat_messages_participant_select" on public.chat_messages
  for select using (
    public.is_admin()
    or exists (
      select 1 from public.chat_threads t
      where t.id = chat_messages.thread_id
        and t.user_id = auth.uid()::text
    )
  );

drop policy if exists "chat_messages_participant_insert" on public.chat_messages;
create policy "chat_messages_participant_insert" on public.chat_messages
  for insert with check (
    public.is_admin()
    or (
      sender_id = auth.uid()::text
      and sender_role = 'customer'
      and exists (
        select 1 from public.chat_threads t
        where t.id = chat_messages.thread_id
          and t.user_id = auth.uid()::text
      )
    )
  );

drop policy if exists "chat_messages_admin_all" on public.chat_messages;
create policy "chat_messages_admin_all" on public.chat_messages
  for all using (public.is_admin()) with check (public.is_admin());

-- ----------------------------------------------------------------------------
-- 12. CẤP QUYỀN MỨC BẢNG (GRANT / REVOKE — tránh lỗi 42501)
-- ----------------------------------------------------------------------------
grant usage on schema public to service_role, anon, authenticated;

grant select, insert, update, delete on table
  public.profiles,
  public.accounts,
  public.services,
  public.shop_settings,
  public.site_images,
  public.user_accounts,
  public.orders,
  public.active_farm_tags,
  public.chat_threads,
  public.chat_messages
to service_role;

grant select on table
  public.accounts,
  public.services,
  public.shop_settings,
  public.site_images,
  public.active_farm_tags
to anon, authenticated;

grant insert, update, delete on table
  public.accounts,
  public.services,
  public.shop_settings,
  public.site_images,
  public.orders,
  public.active_farm_tags,
  public.chat_threads,
  public.chat_messages,
  public.profiles
to authenticated;

grant select on table
  public.profiles,
  public.orders,
  public.chat_threads,
  public.chat_messages
to authenticated;

revoke all on table public.user_accounts from anon, authenticated;

alter default privileges in schema public
  grant select, insert, update, delete on tables to service_role;

-- ----------------------------------------------------------------------------
-- 13. SUPABASE STORAGE BUCKET & RLS CHO ẢNH WEB (WebP 300-500KB)
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'shop-images',
  'shop-images',
  true,
  2097152,
  array['image/webp', 'image/jpeg', 'image/png', 'image/gif']
)
on conflict (id) do update
  set public = true,
      file_size_limit = 2097152,
      allowed_mime_types = array['image/webp', 'image/jpeg', 'image/png', 'image/gif'];

drop policy if exists "shop_images_public_read" on storage.objects;
create policy "shop_images_public_read" on storage.objects
  for select using (bucket_id = 'shop-images');

drop policy if exists "shop_images_admin_insert" on storage.objects;
create policy "shop_images_admin_insert" on storage.objects
  for insert with check (bucket_id = 'shop-images' and public.is_admin());

drop policy if exists "shop_images_admin_update" on storage.objects;
create policy "shop_images_admin_update" on storage.objects
  for update using (bucket_id = 'shop-images' and public.is_admin())
  with check (bucket_id = 'shop-images' and public.is_admin());

drop policy if exists "shop_images_admin_delete" on storage.objects;
create policy "shop_images_admin_delete" on storage.objects
  for delete using (bucket_id = 'shop-images' and public.is_admin());

-- ----------------------------------------------------------------------------
-- 14. SUPABASE REALTIME CHO ĐƠN HÀNG & TIN NHẮN (tự động cập nhật live)
-- ----------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin
      alter publication supabase_realtime add table public.orders;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.chat_threads;
    exception when duplicate_object then null;
    end;
    begin
      alter publication supabase_realtime add table public.chat_messages;
    exception when duplicate_object then null;
    end;
  end if;
end $$;

-- ----------------------------------------------------------------------------
-- 15. THƯ VIỆN MÁY SẢN XUẤT HAY DAY & LIÊN KẾT SẢN PHẨM (idempotent)
-- ----------------------------------------------------------------------------
create table if not exists public.production_machines (
  id text primary key,
  name_vi text not null,
  name_en text not null default '',
  image_url text not null default '',
  machine_group text not null check (machine_group in ('food', 'jewelry', 'smelter', 'ingredients')),
  unlock_level integer,
  products jsonb not null default '[]'::jsonb,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create index if not exists idx_production_machines_group on public.production_machines (machine_group, active);

create table if not exists public.service_machine_links (
  service_id text primary key references public.services (id) on delete cascade,
  machine_id text not null,
  updated_at timestamptz not null default now()
);

create index if not exists idx_service_machine_links_machine_id on public.service_machine_links (machine_id);

alter table public.production_machines enable row level security;
alter table public.service_machine_links enable row level security;

drop policy if exists "production_machines_public_read" on public.production_machines;
create policy "production_machines_public_read" on public.production_machines for select using (true);
drop policy if exists "production_machines_admin_all" on public.production_machines;
create policy "production_machines_admin_all" on public.production_machines for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "service_machine_links_public_read" on public.service_machine_links;
create policy "service_machine_links_public_read" on public.service_machine_links for select using (true);
drop policy if exists "service_machine_links_admin_all" on public.service_machine_links;
create policy "service_machine_links_admin_all" on public.service_machine_links for all using (public.is_admin()) with check (public.is_admin());

grant select on table public.production_machines, public.service_machine_links to anon, authenticated;
grant insert, update, delete on table public.production_machines, public.service_machine_links to authenticated;
grant select, insert, update, delete on table public.production_machines, public.service_machine_links to service_role;

