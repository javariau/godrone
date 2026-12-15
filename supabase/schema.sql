-- =====================================================================
-- FoodDrone — skema PostgreSQL untuk Supabase
-- Jalankan seluruh file ini di Supabase Studio → SQL Editor.
-- Tabel (nama WAJIB): users, merchants, merchant_users, menu_items,
--                      transactions, transaction_items, fleet_drones, super_admins
-- =====================================================================

create extension if not exists "pgcrypto";

-- ============ tabel data inti ============

create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  created_at timestamptz not null default now()
);

create table if not exists public.super_admins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.merchants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  address text,
  lat double precision not null,
  lng double precision not null,
  emoji text default '🍽️',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.merchant_users (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  role text not null default 'owner',
  created_at timestamptz not null default now(),
  unique (merchant_id, user_id)
);

create table if not exists public.menu_items (
  id uuid primary key default gen_random_uuid(),
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  name text not null,
  description text,
  price integer not null check (price >= 0),
  category text,
  emoji text default '🍛',
  is_available boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  user_id uuid not null references public.users(id) on delete cascade,
  merchant_id uuid not null references public.merchants(id) on delete restrict,
  drone_id uuid references public.fleet_drones(id),
  status text not null default 'placed'
    check (status in ('placed','preparing','ready','pickup','delivering','delivered','cancelled')),
  subtotal integer not null default 0,
  delivery_fee integer not null default 0,
  total integer not null default 0,
  payment_method text not null default 'simulated',
  payment_status text not null default 'paid',
  destination_lat double precision not null,
  destination_lng double precision not null,
  address text,
  note text,
  placed_at timestamptz,
  preparing_at timestamptz,
  ready_at timestamptz,
  pickup_at timestamptz,
  delivering_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  created_at timestamptz not null default now()
);

create table if not exists public.transaction_items (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  menu_item_id uuid not null references public.menu_items(id) on delete restrict,
  name text not null,
  price integer not null,
  qty integer not null check (qty > 0),
  subtotal integer not null
);

create table if not exists public.fleet_drones (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  status text not null default 'idle'
    check (status in ('idle','assigned','to_pickup','to_destination','returning','charging','maintenance')),
  lat double precision not null,
  lng double precision not null,
  battery integer not null default 100 check (battery between 0 and 100),
  home_lat double precision not null,
  home_lng double precision not null,
  task_transaction_id uuid references public.transactions(id),
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_transactions_user on public.transactions(user_id);
create index if not exists idx_transactions_merchant on public.transactions(merchant_id);
create index if not exists idx_transaction_items_txn on public.transaction_items(transaction_id);
create index if not exists idx_menu_items_merchant on public.menu_items(merchant_id);
create index if not exists idx_merchant_users_user on public.merchant_users(user_id);
create index if not exists idx_fleet_drones_status on public.fleet_drones(status);

-- ============ auto-sync public.users dari auth.users ============
create or replace function public.handle_new_auth_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.users (id, full_name, phone)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name',''), null)
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ============ RLS ============
alter table public.users enable row level security;
alter table public.super_admins enable row level security;
alter table public.merchants enable row level security;
alter table public.merchant_users enable row level security;
alter table public.menu_items enable row level security;
alter table public.transactions enable row level security;
alter table public.transaction_items enable row level security;
alter table public.fleet_drones enable row level security;

-- helper: role dari JWT app_metadata
create or replace function public.jwt_role()
returns text language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), '')::json->'app_metadata'->>'role', 'user')
$$;

-- helper: apakah caller super admin
create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.super_admins s where s.user_id = auth.uid())
    or public.jwt_role() = 'admin'
$$;

-- helper: apakah caller mitra (merchant) dari merchant tertentu
create or replace function public.is_merchant_of(p_merchant_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.merchant_users mu
    where mu.user_id = auth.uid() and mu.merchant_id = p_merchant_id
  ) or public.is_super_admin()
$$;

-- ---- merchants: semua role login boleh baca (katalog); hanya admin menulis ----
create policy "read merchants" on public.merchants for select to authenticated using (true);
create policy "admin write merchants" on public.merchants for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

-- ---- merchant_users: mitra lihat miliknya, admin semua ----
create policy "read own merchant_users" on public.merchant_users for select to authenticated
  using (user_id = auth.uid() or public.is_super_admin());

-- ---- menu_items: publik (login) baca yang aktif; mitra kelola miliknya ----
create policy "read menu items" on public.menu_items for select to authenticated using (true);
create policy "merchant manage menu" on public.menu_items for all to authenticated
  using (public.is_merchant_of(merchant_id)) with check (public.is_merchant_of(merchant_id));

-- ---- users: tiap user baca profilnya sendiri; admin baca semua ----
create policy "read own profile" on public.users for select to authenticated
  using (id = auth.uid() or public.is_super_admin());

-- ---- super_admins: hanya admin baca ----
create policy "admin read super_admins" on public.super_admins for select to authenticated
  using (public.is_super_admin());

-- ---- fleet_drones: login boleh baca (tracking); hanya admin tulis ----
-- (server API routes pakai service role key, lewat RLS)
create policy "read drones" on public.fleet_drones for select to authenticated using (true);
create policy "admin write drones" on public.fleet_drones for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());

-- ---- transactions ----
create policy "user read own transactions" on public.transactions for select to authenticated
  using (user_id = auth.uid() or public.is_super_admin() or public.is_merchant_of(merchant_id));
create policy "server write transactions" on public.transactions for all to authenticated
  using (public.is_super_admin()) with check (public.is_super_admin());
-- insert untuk user biasa dibuat lewat API route (service key) → state machine server-side

-- ---- transaction_items ----
create policy "read own items" on public.transaction_items for select to authenticated
  using (
    exists (select 1 from public.transactions t
            where t.id = transaction_id
              and (t.user_id = auth.uid() or public.is_super_admin() or public.is_merchant_of(t.merchant_id)))
  );

-- ============ REALTIME: aktifkan publikasi UPDATE ============
-- (Supabase realtime default hanya kirim perubahan tabel yang masuk publication)
do $$
begin
  alter publication supabase_realtime add table public.fleet_drones;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.transactions;
exception when duplicate_object then null;
end $$;
