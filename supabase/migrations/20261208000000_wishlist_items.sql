create table public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null,
  member_id uuid not null,
  name text not null check (length(trim(name)) > 0),
  url text check (url ~* '^https?://[^[:space:]]+$'),
  created_at timestamptz not null default now(),
  foreign key (household_id, member_id)
    references public.household_members(household_id, user_id) on delete cascade
);

create index wishlist_items_household_created_idx
  on public.wishlist_items (household_id, created_at desc);

alter table public.wishlist_items enable row level security;
grant select, insert on public.wishlist_items to authenticated;
create policy "members read wishes" on public.wishlist_items
  for select to authenticated using (public.is_household_member(household_id));
create policy "members add wishes" on public.wishlist_items
  for insert to authenticated with check (public.is_household_member(household_id));
