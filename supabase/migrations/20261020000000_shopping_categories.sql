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
