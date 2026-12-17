-- Run AFTER schema.sql and 02_catalog.sql (safe to re-run).
-- Hardens triggers/policies for existing DBs and adds orders, requests, reviews, reminders, contact_messages + atomic FEFO order RPCs.

-- 1. Harden trigger search_path
alter function public.guard_application() set search_path = public;
alter function public.guard_profile() set search_path = public;

-- 2. Fix profile_update policy (add WITH CHECK)
drop policy if exists profile_update on public.profiles;
create policy profile_update on public.profiles
  for update
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

-- 3. Allow admins to inspect all stock & batches
drop policy if exists stock_admin_read on public.pharmacy_stock;
create policy stock_admin_read on public.pharmacy_stock
  for select using (public.is_admin());

drop policy if exists batch_admin_read on public.stock_batches;
create policy batch_admin_read on public.stock_batches
  for select using (public.is_admin());

-- 4. Update signup trigger: idempotent + auto-creates pending pharmacy row (works even when email confirmation is ON)
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role text := case when new.raw_user_meta_data->>'role' = 'pharmacy' then 'pharmacy' else 'customer' end;
  v_shop text := coalesce(nullif(trim(new.raw_user_meta_data->>'shop'), ''), 'My Pharmacy');
begin
  insert into public.profiles(id, name, phone, address, role)
  values (
    new.id,
    new.raw_user_meta_data->>'name',
    new.raw_user_meta_data->>'phone',
    new.raw_user_meta_data->>'address',
    v_role
  )
  on conflict (id) do nothing;

  if v_role = 'pharmacy' then
    insert into public.pharmacies(owner_id, name, address, phone, status)
    select new.id, v_shop, new.raw_user_meta_data->>'address', new.raw_user_meta_data->>'phone', 'pending'
    where not exists (select 1 from public.pharmacies where owner_id = new.id);
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 5. Admin RPC to enable/disable approved pharmacies
create or replace function public.admin_set_pharmacy_status(p_pharmacy bigint, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'Administrators only'; end if;
  if p_status not in ('approved', 'disabled') then raise exception 'Invalid status'; end if;
  update public.pharmacies set status = p_status where id = p_pharmacy;
end;
$$;
revoke all on function public.admin_set_pharmacy_status from public, anon;
grant execute on function public.admin_set_pharmacy_status to authenticated;

-- 6. App tables (orders, items, allocations, requests, reviews, reminders, contact messages)
create table if not exists public.orders (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  pharmacy_id bigint not null references public.pharmacies(id),
  status text not null default 'Order Placed' check (
    status in ('Order Placed','Order Confirmed','Preparing Order','Ready','Out for Delivery','Delivered','Cancelled')
  ),
  delivery_fee numeric not null default 30 check (delivery_fee >= 0),
  total numeric not null check (total >= 0),
  customer_name text not null,
  customer_phone text not null,
  delivery_address text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id bigint generated always as identity primary key,
  order_id bigint not null references public.orders(id) on delete cascade,
  medicine_id bigint not null references public.medicines(id),
  medicine_name text not null,
  unit_price numeric not null check (unit_price > 0),
  quantity int not null check (quantity > 0)
);

create table if not exists public.order_batch_allocations (
  id bigint generated always as identity primary key,
  order_item_id bigint not null references public.order_items(id) on delete cascade,
  batch_id bigint references public.stock_batches(id) on delete set null,
  quantity int not null check (quantity > 0)
);

create table if not exists public.medicine_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  info text,
  status text not null default 'Pending' check (status in ('Pending','Now stocked','Closed')),
  created_at timestamptz not null default now()
);

create table if not exists public.reviews (
  id bigint generated always as identity primary key,
  pharmacy_id bigint not null references public.pharmacies(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  author_name text not null,
  rating int not null check (rating between 1 and 5),
  text text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.reminders (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  expiry_date date not null,
  sent_level text,
  created_at timestamptz not null default now()
);

create table if not exists public.contact_messages (
  id bigint generated always as identity primary key,
  name text not null,
  email text not null,
  message text not null,
  created_at timestamptz not null default now()
);

alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_batch_allocations enable row level security;
alter table public.medicine_requests enable row level security;
alter table public.reviews enable row level security;
alter table public.reminders enable row level security;
alter table public.contact_messages enable row level security;

drop policy if exists orders_read on public.orders;
create policy orders_read on public.orders
  for select using (
    user_id = auth.uid()
    or public.owns_pharmacy(pharmacy_id)
    or public.is_admin()
  );

drop policy if exists order_items_read on public.order_items;
create policy order_items_read on public.order_items
  for select using (
    exists (
      select 1 from public.orders o
      where o.id = order_id
        and (o.user_id = auth.uid() or public.owns_pharmacy(o.pharmacy_id) or public.is_admin())
    )
  );

drop policy if exists alloc_admin_or_owner_read on public.order_batch_allocations;
create policy alloc_admin_or_owner_read on public.order_batch_allocations
  for select using (
    exists (
      select 1 from public.order_items oi
      join public.orders o on o.id = oi.order_id
      where oi.id = order_item_id
        and (public.owns_pharmacy(o.pharmacy_id) or public.is_admin())
    )
  );

drop policy if exists requests_read on public.medicine_requests;
create policy requests_read on public.medicine_requests
  for select using (user_id = auth.uid() or public.is_admin());

drop policy if exists requests_insert on public.medicine_requests;
create policy requests_insert on public.medicine_requests
  for insert with check (user_id = auth.uid() and status = 'Pending');

drop policy if exists requests_admin_update on public.medicine_requests;
create policy requests_admin_update on public.medicine_requests
  for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists reviews_read on public.reviews;
create policy reviews_read on public.reviews
  for select using (public.is_approved(pharmacy_id) or public.is_admin());

drop policy if exists reviews_insert on public.reviews;
create policy reviews_insert on public.reviews
  for insert with check (user_id = auth.uid() and public.is_approved(pharmacy_id));

drop policy if exists reviews_delete on public.reviews;
create policy reviews_delete on public.reviews
  for delete using (user_id = auth.uid() or public.is_admin());

drop policy if exists reminders_own on public.reminders;
create policy reminders_own on public.reminders
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists contact_insert_public on public.contact_messages;
create policy contact_insert_public on public.contact_messages
  for insert to anon, authenticated with check (true);

drop policy if exists contact_admin_read on public.contact_messages;
create policy contact_admin_read on public.contact_messages
  for select using (public.is_admin());

-- 7. Atomic FEFO place_order RPC (p_items = [{"medicine_id": 1, "quantity": 2}])
create or replace function public.place_order(
  p_pharmacy_id bigint,
  p_items jsonb,
  p_name text,
  p_phone text,
  p_address text
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_fee numeric := 30;
  v_subtotal numeric := 0;
  v_order_id bigint;
  v_item jsonb;
  v_med_id bigint;
  v_qty int;
  v_need int;
  v_take int;
  v_price numeric;
  v_med_name text;
  v_order_item_id bigint;
  v_batch record;
begin
  if v_uid is null then raise exception 'Log in first'; end if;
  if not public.is_approved(p_pharmacy_id) then raise exception 'Pharmacy is not available'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Cart is empty';
  end if;

  insert into public.orders(user_id, pharmacy_id, delivery_fee, total, customer_name, customer_phone, delivery_address)
  values (v_uid, p_pharmacy_id, v_fee, v_fee, trim(p_name), trim(p_phone), trim(p_address))
  returning id into v_order_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_med_id := (v_item->>'medicine_id')::bigint;
    v_qty := (v_item->>'quantity')::int;
    if v_qty is null or v_qty <= 0 then raise exception 'Invalid quantity'; end if;

    select ps.price, m.name into v_price, v_med_name
    from public.pharmacy_stock ps
    join public.medicines m on m.id = ps.medicine_id
    where ps.pharmacy_id = p_pharmacy_id and ps.medicine_id = v_med_id;

    if v_price is null then raise exception 'Medicine % is not stocked here', v_med_id; end if;

    insert into public.order_items(order_id, medicine_id, medicine_name, unit_price, quantity)
    values (v_order_id, v_med_id, v_med_name, v_price, v_qty)
    returning id into v_order_item_id;

    v_need := v_qty;
    for v_batch in
      select id, quantity
      from public.stock_batches
      where pharmacy_id = p_pharmacy_id
        and medicine_id = v_med_id
        and expiry_date >= current_date
        and quantity > 0
      order by expiry_date asc, id asc
      for update
    loop
      exit when v_need = 0;
      v_take := least(v_need, v_batch.quantity);
      update public.stock_batches set quantity = quantity - v_take where id = v_batch.id;
      insert into public.order_batch_allocations(order_item_id, batch_id, quantity)
      values (v_order_item_id, v_batch.id, v_take);
      v_need := v_need - v_take;
    end loop;

    if v_need > 0 then raise exception 'Insufficient unexpired stock for %', v_med_name; end if;
    v_subtotal := v_subtotal + (v_price * v_qty);
  end loop;

  update public.orders set total = v_subtotal + v_fee where id = v_order_id;
  return v_order_id;
end;
$$;

-- 8. Atomic cancel_order RPC (restores exact batches)
create or replace function public.cancel_order(p_order_id bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_o public.orders;
  v_alloc record;
begin
  select * into v_o from public.orders where id = p_order_id for update;
  if not found then raise exception 'Order not found'; end if;
  if v_o.user_id <> auth.uid() and not public.owns_pharmacy(v_o.pharmacy_id) and not public.is_admin() then
    raise exception 'Not allowed';
  end if;
  if v_o.status not in ('Order Placed','Order Confirmed','Preparing Order','Ready') then
    raise exception 'Order can no longer be cancelled';
  end if;

  for v_alloc in
    select a.batch_id, a.quantity
    from public.order_batch_allocations a
    join public.order_items oi on oi.id = a.order_item_id
    where oi.order_id = p_order_id and a.batch_id is not null
  loop
    update public.stock_batches set quantity = quantity + v_alloc.quantity where id = v_alloc.batch_id;
  end loop;

  update public.orders set status = 'Cancelled' where id = p_order_id;
end;
$$;

revoke all on function public.place_order, public.cancel_order from public, anon;
grant execute on function public.place_order, public.cancel_order to authenticated;
