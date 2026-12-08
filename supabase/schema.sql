-- Ejecutar en el SQL Editor de Supabase. Todas las tablas quedan aisladas por hogar.
begin;
create extension if not exists "pgcrypto";
create schema if not exists oikos;
set local search_path = oikos, pg_catalog;
grant usage on schema oikos to authenticated;
create table oikos.households (id uuid primary key default gen_random_uuid(), name text not null, created_at timestamptz not null default now());
create table oikos.household_members (id uuid primary key default gen_random_uuid(), household_id uuid not null references oikos.households(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade, display_name text not null, role text not null default 'member' check (role in ('owner','member')), unique(household_id,user_id));
create table oikos.shopping_tickets (id uuid primary key default gen_random_uuid(), household_id uuid not null references oikos.households(id) on delete cascade, date date not null default current_date, created_by uuid references auth.users(id), created_at timestamptz not null default now());
create table oikos.shopping_items (id uuid primary key default gen_random_uuid(), ticket_id uuid not null references oikos.shopping_tickets(id) on delete cascade, product_name text not null, quantity text default '1', checked boolean not null default false, created_at timestamptz not null default now());
create table oikos.furniture_rooms (id uuid primary key default gen_random_uuid(), household_id uuid not null references oikos.households(id) on delete cascade, name text not null, unique(household_id,name));
create table oikos.furniture_items (id uuid primary key default gen_random_uuid(), household_id uuid not null references oikos.households(id) on delete cascade, room_id uuid references oikos.furniture_rooms(id) on delete set null, title text not null, url text, priority int not null default 3 check(priority between 1 and 5), image_url text, description text, price numeric(12,2), site_name text, status text not null default 'pending', created_by uuid references auth.users(id), created_at timestamptz not null default now());
create table oikos.tasks (id uuid primary key default gen_random_uuid(), household_id uuid not null references oikos.households(id) on delete cascade, title text not null, description text, created_at timestamptz not null default now());
create table oikos.task_assignments (id uuid primary key default gen_random_uuid(), task_id uuid not null references oikos.tasks(id) on delete cascade, assigned_to uuid references auth.users(id), date date not null, is_recurring boolean not null default false, recurrence_rule text, completed boolean not null default false);
create table oikos.expense_types (id uuid primary key default gen_random_uuid(), household_id uuid not null references oikos.households(id) on delete cascade, name text not null, unique(household_id,name));
create table oikos.expenses (id uuid primary key default gen_random_uuid(), household_id uuid not null references oikos.households(id) on delete cascade, type text not null, detail text not null, amount numeric(12,2) not null check(amount >= 0), date date not null default current_date, created_by uuid references auth.users(id), created_at timestamptz not null default now());
create table oikos.household_notes (id uuid primary key default gen_random_uuid(), household_id uuid not null references oikos.households(id) on delete cascade, content text not null check(length(trim(content)) > 0), checked boolean not null default false, created_by uuid references auth.users(id), created_at timestamptz not null default now());

create or replace function oikos.is_household_member(target_household uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from oikos.household_members where household_id=target_household and user_id=auth.uid()) $$;
create or replace function oikos.is_household_owner(target_household uuid) returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from oikos.household_members where household_id=target_household and user_id=auth.uid() and role='owner') $$;
alter table oikos.households enable row level security; alter table oikos.household_members enable row level security; alter table oikos.shopping_tickets enable row level security; alter table oikos.shopping_items enable row level security; alter table oikos.furniture_rooms enable row level security; alter table oikos.furniture_items enable row level security; alter table oikos.tasks enable row level security; alter table oikos.task_assignments enable row level security; alter table oikos.expense_types enable row level security; alter table oikos.expenses enable row level security; alter table oikos.household_notes enable row level security;
create policy "members access household" on households for select using (is_household_member(id));
create policy "members see members" on household_members for select using (is_household_member(household_id));
create policy "owners manage members" on household_members for all using (is_household_owner(household_id)) with check (is_household_owner(household_id));
create policy "ticket household access" on shopping_tickets for all using (is_household_member(household_id)) with check (is_household_member(household_id));
create policy "item through ticket access" on shopping_items for all using (exists(select 1 from shopping_tickets t where t.id=ticket_id and is_household_member(t.household_id))) with check (exists(select 1 from shopping_tickets t where t.id=ticket_id and is_household_member(t.household_id)));
create policy "room household access" on furniture_rooms for all using (is_household_member(household_id)) with check (is_household_member(household_id));
create policy "furniture household access" on furniture_items for all using (is_household_member(household_id)) with check (is_household_member(household_id));
create policy "task household access" on tasks for all using (is_household_member(household_id)) with check (is_household_member(household_id));
create policy "assignment through task access" on task_assignments for all using (exists(select 1 from tasks t where t.id=task_id and is_household_member(t.household_id))) with check (exists(select 1 from tasks t where t.id=task_id and is_household_member(t.household_id)));
create policy "expense type access" on expense_types for all using (is_household_member(household_id)) with check (is_household_member(household_id));
create policy "expense household access" on expenses for all using (is_household_member(household_id)) with check (is_household_member(household_id));
create policy "note household access" on household_notes for all using (is_household_member(household_id)) with check (is_household_member(household_id));
grant select on oikos.households to authenticated;
grant select, insert, update, delete on
  oikos.household_members, oikos.shopping_tickets, oikos.shopping_items,
  oikos.furniture_rooms, oikos.furniture_items, oikos.tasks, oikos.task_assignments,
  oikos.expense_types, oikos.expenses, oikos.household_notes
  to authenticated;

create table if not exists oikos.meal_plans (
  household_id uuid not null references oikos.households(id) on delete cascade,
  date date not null,
  slot text not null check (slot in ('lunch', 'dinner')),
  text text not null check (length(trim(text)) > 0),
  primary key (household_id, date, slot)
);

alter table oikos.meal_plans enable row level security;
grant select, insert, update, delete on oikos.meal_plans to authenticated;
drop policy if exists "meal household access" on oikos.meal_plans;
create policy "meal household access" on oikos.meal_plans
  for all to authenticated
  using (oikos.is_household_member(household_id))
  with check (oikos.is_household_member(household_id));

-- Store only user corrections; automatic grouping needs no product backfill.
create table if not exists oikos.shopping_product_categories (
  household_id uuid not null references oikos.households(id) on delete cascade,
  product_key text not null check (length(trim(product_key)) between 1 and 1000),
  category text not null check (category in (
    'fruit', 'vegetables', 'meat', 'fish', 'dairy', 'grains', 'legumes',
    'drinks', 'household', 'hygiene', 'other', 'unknown'
  )),
  primary key (household_id, product_key)
);

alter table oikos.shopping_product_categories enable row level security;
grant select, insert, update, delete on oikos.shopping_product_categories to authenticated;
drop policy if exists "shopping category household access" on oikos.shopping_product_categories;
create policy "shopping category household access" on oikos.shopping_product_categories
  for all to authenticated
  using (oikos.is_household_member(household_id))
  with check (oikos.is_household_member(household_id));

create table if not exists oikos.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  member_id uuid not null,
  name text not null check (length(trim(name)) > 0),
  url text check (url ~* '^https?://[^[:space:]]+$'),
  created_at timestamptz not null default now(),
  foreign key (household_id, member_id)
    references oikos.household_members(household_id, user_id) on delete cascade
);

create index if not exists wishlist_items_household_created_idx
  on oikos.wishlist_items (household_id, created_at desc);

alter table oikos.wishlist_items enable row level security;
grant usage on schema oikos to authenticated;
grant select, insert on oikos.wishlist_items to authenticated;
drop policy if exists "members read wishes" on oikos.wishlist_items;
create policy "members read wishes" on oikos.wishlist_items
  for select to authenticated using (
    exists (
      select 1 from oikos.household_members as m
      where m.household_id = wishlist_items.household_id and m.user_id = (select auth.uid())
    )
  );
drop policy if exists "members add wishes" on oikos.wishlist_items;
create policy "members add wishes" on oikos.wishlist_items
  for insert to authenticated with check (
    exists (
      select 1 from oikos.household_members as m
      where m.household_id = wishlist_items.household_id and m.user_id = (select auth.uid())
    )
  );

commit;
