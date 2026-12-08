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
