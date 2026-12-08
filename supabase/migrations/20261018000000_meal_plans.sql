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
