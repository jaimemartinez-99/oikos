grant update, delete on public.wishlist_items to authenticated;
drop policy if exists "members edit wishes" on public.wishlist_items;
create policy "members edit wishes" on public.wishlist_items
  for update to authenticated using (
    exists (
      select 1 from public.household_members as m
      where m.household_id = wishlist_items.household_id and m.user_id = (select auth.uid())
    )
  );
drop policy if exists "members delete wishes" on public.wishlist_items;
create policy "members delete wishes" on public.wishlist_items
  for delete to authenticated using (
    exists (
      select 1 from public.household_members as m
      where m.household_id = wishlist_items.household_id and m.user_id = (select auth.uid())
    )
  );
