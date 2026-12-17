-- MediFind: pharmacy verification schema for Supabase.
-- NOT YET RUN. Review it, then run it in a DEVELOPMENT Supabase project first (SQL editor).
-- Assumes the tables planned in SUPABASE.md: profiles(id, role, active, ...) and pharmacies(id, owner_id, status, ...).
-- The browser demo enforces the same rules in js/services/verify.js, but only this file makes them real.

create table if not exists public.profiles(id uuid primary key references auth.users on delete cascade, name text, phone text, address text,
  role text not null default 'customer' check (role in ('customer','pharmacy','admin')), active boolean not null default true);
create table if not exists public.pharmacies(id bigint generated always as identity primary key, owner_id uuid references public.profiles, name text, address text,
  phone text, open_hour int default 9, close_hour int default 22, latitude numeric, longitude numeric, image text,
  status text not null default 'pending' check (status in ('pending','approved','rejected','disabled')));

do $$ begin create type public.app_status as enum ('draft','submitted','needs_info','approved','rejected'); exception when duplicate_object then null; end $$;
do $$ begin create type public.loc_status as enum ('pending','verified','mismatch','not_found'); exception when duplicate_object then null; end $$;
do $$ begin create type public.lic_status as enum ('pending','approved','rejected'); exception when duplicate_object then null; end $$;

create or replace function public.is_admin() returns boolean language sql stable security definer set search_path=public as
$$ select exists(select 1 from public.profiles where id=auth.uid() and role='admin' and active) $$;

-- ---------- tables ----------
create table if not exists public.pharmacy_applications(
  id bigint generated always as identity primary key,
  pharmacy_id bigint not null unique references public.pharmacies on delete cascade,
  owner_id uuid not null references public.profiles,
  status public.app_status not null default 'draft',
  loc_status public.loc_status not null default 'pending',   -- Google Maps check (separate from licence)
  lic_status public.lic_status not null default 'pending',   -- manual DGDA check by an admin
  place_id text,                    -- Google Place ID: the only Google data that may be stored indefinitely
  place_snapshot jsonb,             -- name/address/location/status: cache for at most 30 days (see place_checked_at)
  place_checked_at timestamptz,
  manual_location text,
  owner_name text, contact_phone text, contact_email text, address text,
  licence_no text, licence_expiry date, pharmacist_name text, pharmacist_reg_no text, pharmacist_phone text,
  submit_count int not null default 0, submitted_at timestamptz,
  decision_note text, licence_note text, reviewed_by uuid references public.profiles, reviewed_at timestamptz,
  created_at timestamptz not null default now());
create table if not exists public.application_documents(
  id bigint generated always as identity primary key,
  application_id bigint not null references public.pharmacy_applications on delete cascade,
  kind text not null check (kind in ('licence','photo','pharmacist')),
  storage_path text not null unique, file_name text, mime text, size int, created_at timestamptz default now());
create table if not exists public.application_history(
  id bigint generated always as identity primary key,
  application_id bigint not null references public.pharmacy_applications on delete cascade,
  actor_id uuid, actor_role text, action text not null, from_status public.app_status, to_status public.app_status, note text,
  created_at timestamptz not null default now());
create table if not exists public.notifications(
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  title text not null, body text, link text, related text, read boolean not null default false,
  dedupe_key text, created_at timestamptz not null default now(), unique (user_id, dedupe_key));
create table if not exists public.place_lookups(user_id uuid, day date default current_date, n int default 0, primary key(user_id,day));  -- rate limit for paid Google calls

-- ---------- helpers (security definer; callers cannot insert notifications or history directly) ----------
create or replace function public.notify_user(uid uuid,t text,b text,l text,r text,k text) returns void language sql security definer set search_path=public as
$$ insert into notifications(user_id,title,body,link,related,dedupe_key) values(uid,t,b,l,r,k) on conflict (user_id,dedupe_key) do nothing $$;
create or replace function public.notify_admins(t text,b text,l text,r text,k text) returns void language sql security definer set search_path=public as
$$ select public.notify_user(id,t,b,l,r,k) from profiles where role='admin' and active $$;
create or replace function public.bump_place_lookup(uid uuid) returns int language sql security definer set search_path=public as
$$ insert into place_lookups(user_id,n) values(uid,1) on conflict (user_id,day) do update set n=place_lookups.n+1 returning n $$;
revoke all on function public.notify_user, public.notify_admins, public.bump_place_lookup from public, anon, authenticated;  -- only other functions / service role

-- ---------- protect sensitive columns from direct writes ----------
-- Only the RPC functions below (which set medifind.rpc) and the service role (auth.uid() is null) may change them.
create or replace function public.guard_application() returns trigger language plpgsql set search_path=public as $$
begin
  if auth.uid() is not null and coalesce(current_setting('medifind.rpc',true),'')<>'on' then
    if new.status is distinct from old.status or new.loc_status is distinct from old.loc_status or new.lic_status is distinct from old.lic_status
       or new.place_id is distinct from old.place_id or new.place_snapshot is distinct from old.place_snapshot or new.place_checked_at is distinct from old.place_checked_at
       or new.reviewed_by is distinct from old.reviewed_by or new.reviewed_at is distinct from old.reviewed_at or new.decision_note is distinct from old.decision_note
       or new.licence_note is distinct from old.licence_note or new.submit_count is distinct from old.submit_count or new.owner_id is distinct from old.owner_id
       or new.pharmacy_id is distinct from old.pharmacy_id then
      raise exception 'These fields can only be changed by the verification process';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_application on public.pharmacy_applications;
create trigger guard_application before update on public.pharmacy_applications for each row execute function public.guard_application();

create or replace function public.guard_profile() returns trigger language plpgsql set search_path=public as $$
begin
  if auth.uid() is not null and not public.is_admin() and (new.role is distinct from old.role or new.active is distinct from old.active) then
    raise exception 'Role and active status can only be changed by an administrator';
  end if;
  return new;
end $$;
drop trigger if exists guard_profile on public.profiles;
create trigger guard_profile before update on public.profiles for each row execute function public.guard_profile();

-- ---------- row level security ----------
alter table public.profiles enable row level security;  alter table public.pharmacies enable row level security;
alter table public.pharmacy_applications enable row level security;  alter table public.application_documents enable row level security;
alter table public.application_history enable row level security;  alter table public.notifications enable row level security;  alter table public.place_lookups enable row level security;

drop policy if exists pharmacies_public_read on public.pharmacies;
create policy pharmacies_public_read on public.pharmacies for select using (status='approved');              -- logged-out visitors see approved pharmacies only
create policy pharmacies_owner_read  on public.pharmacies for select using (owner_id=auth.uid());
create policy pharmacies_admin_read  on public.pharmacies for select using (public.is_admin());
drop policy if exists pharmacies_owner_insert on public.pharmacies;
create policy pharmacies_owner_insert on public.pharmacies for insert with check (owner_id=auth.uid() and status='pending');
drop policy if exists pharmacies_owner_update on public.pharmacies;
create policy pharmacies_owner_update on public.pharmacies for update using (owner_id=auth.uid()) with check (owner_id=auth.uid());
revoke update on public.pharmacies from authenticated;                                                        -- status is never writable by the owner
grant update (name,address,phone,open_hour,close_hour,latitude,longitude,image) on public.pharmacies to authenticated;

drop policy if exists app_owner_read on public.pharmacy_applications;
create policy app_owner_read on public.pharmacy_applications for select using (owner_id=auth.uid() or public.is_admin());
drop policy if exists app_owner_insert on public.pharmacy_applications;
create policy app_owner_insert on public.pharmacy_applications for insert with check (owner_id=auth.uid() and status='draft' and loc_status='pending' and lic_status='pending'
  and exists(select 1 from public.pharmacies p where p.id=pharmacy_id and p.owner_id=auth.uid()));
drop policy if exists app_owner_update on public.pharmacy_applications;
create policy app_owner_update on public.pharmacy_applications for update using (owner_id=auth.uid() and status in ('draft','needs_info','rejected')) with check (owner_id=auth.uid());

drop policy if exists doc_read on public.application_documents;
create policy doc_read on public.application_documents for select using (public.is_admin() or exists(select 1 from public.pharmacy_applications a where a.id=application_id and a.owner_id=auth.uid()));
drop policy if exists doc_owner_write on public.application_documents;
create policy doc_owner_write on public.application_documents for insert with check (exists(select 1 from public.pharmacy_applications a where a.id=application_id and a.owner_id=auth.uid() and a.status in ('draft','needs_info','rejected')));
drop policy if exists doc_owner_delete on public.application_documents;
create policy doc_owner_delete on public.application_documents for delete using (exists(select 1 from public.pharmacy_applications a where a.id=application_id and a.owner_id=auth.uid() and a.status in ('draft','needs_info','rejected')));
drop policy if exists hist_read on public.application_history;
create policy hist_read on public.application_history for select using (public.is_admin() or exists(select 1 from public.pharmacy_applications a where a.id=application_id and a.owner_id=auth.uid()));
drop policy if exists notif_read on public.notifications;
create policy notif_read on public.notifications for select using (user_id=auth.uid());
drop policy if exists notif_mark on public.notifications;
create policy notif_mark on public.notifications for update using (user_id=auth.uid()) with check (user_id=auth.uid());
revoke update on public.notifications from authenticated;  grant update (read) on public.notifications to authenticated;   -- users may only mark read

-- ---------- private storage for licence documents ----------
insert into storage.buckets(id,name,public) values ('licence-docs','licence-docs',false) on conflict (id) do update set public=false;
-- file path convention: <owner uuid>/<application id>/<kind>-<random>.<ext>; open files with short-lived signed URLs, never public URLs
drop policy if exists docs_owner_insert on storage.objects;
create policy docs_owner_insert on storage.objects for insert to authenticated with check (bucket_id='licence-docs' and (storage.foldername(name))[1]=auth.uid()::text);
create policy docs_owner_read   on storage.objects for select to authenticated using (bucket_id='licence-docs' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists docs_owner_delete on storage.objects;
create policy docs_owner_delete on storage.objects for delete to authenticated using (bucket_id='licence-docs' and (storage.foldername(name))[1]=auth.uid()::text);
create policy docs_admin_read   on storage.objects for select to authenticated using (bucket_id='licence-docs' and public.is_admin());

-- ---------- workflow functions (the only way to change status) ----------
create or replace function public.submit_application(p_app bigint) returns void language plpgsql security definer set search_path=public as $$
declare a pharmacy_applications; first boolean;
begin
  perform set_config('medifind.rpc','on',true);
  select * into a from pharmacy_applications where id=p_app and owner_id=auth.uid() for update;
  if not found then raise exception 'Application not found'; end if;
  if a.status not in ('draft','needs_info','rejected') then raise exception 'This application cannot be submitted now'; end if;
  if coalesce(a.owner_name,'')='' or coalesce(a.contact_phone,'')='' or coalesce(a.contact_email,'')='' or coalesce(a.address,'')='' or coalesce(a.licence_no,'')=''
     or coalesce(a.pharmacist_name,'')='' or coalesce(a.pharmacist_reg_no,'')='' or a.licence_expiry is null then raise exception 'Fill in every required field'; end if;
  if a.licence_expiry<=current_date then raise exception 'The licence has expired'; end if;
  if a.place_id is null and coalesce(a.manual_location,'')='' then raise exception 'Choose a Google Maps listing or enter a manual location'; end if;
  if (select count(distinct kind) from application_documents where application_id=a.id)<3 then raise exception 'Upload the licence, a photograph and the pharmacist certificate'; end if;
  first:=a.status='draft';
  update pharmacy_applications set status='submitted', lic_status='pending', licence_note=null, decision_note=null, submit_count=submit_count+1, submitted_at=now() where id=a.id;
  update pharmacies set status='pending' where id=a.pharmacy_id;
  insert into application_history(application_id,actor_id,actor_role,action,from_status,to_status) values(a.id,auth.uid(),'pharmacy',case when first then 'submitted' else 'resubmitted' end,a.status,'submitted');
  perform notify_user(a.owner_id,'Application submitted','Your application is waiting for review.','#/seller','Application','sub:'||a.id||':'||(a.submit_count+1));
  perform notify_admins(case when first then 'New pharmacy application' else 'Seller resubmission' end, a.owner_name||' submitted a pharmacy application.', '#/admin-application/'||a.id, a.owner_name, (case when first then 'app:' else 'resub:' end)||a.id||':'||(a.submit_count+1));
end $$;

create or replace function public.admin_decide(p_app bigint, p_action text, p_note text default null) returns void language plpgsql security definer set search_path=public as $$
declare a pharmacy_applications; to_s app_status; t text;
begin
  perform set_config('medifind.rpc','on',true);
  if not public.is_admin() then raise exception 'Administrators only'; end if;
  select * into a from pharmacy_applications where id=p_app for update;                       -- row lock: two admins cannot approve twice
  if not found then raise exception 'Application not found'; end if;
  if a.status<>'submitted' then raise exception 'Invalid status change from %', a.status; end if;
  if p_action='approve' then
    if a.lic_status<>'approved' then raise exception 'Verify the licence before approving'; end if; to_s:='approved'; t:='Application approved';
  elsif p_action in ('reject','info') then
    if coalesce(trim(p_note),'')='' then raise exception 'A note is required'; end if;
    to_s:=case p_action when 'reject' then 'rejected' else 'needs_info' end; t:=case p_action when 'reject' then 'Application rejected' else 'Additional documents requested' end;
  else raise exception 'Unknown action'; end if;
  update pharmacy_applications set status=to_s, decision_note=p_note, reviewed_by=auth.uid(), reviewed_at=now() where id=a.id;
  update pharmacies set status=case to_s when 'approved' then 'approved' when 'rejected' then 'rejected' else 'pending' end where id=a.pharmacy_id;
  insert into application_history(application_id,actor_id,actor_role,action,from_status,to_status,note) values(a.id,auth.uid(),'admin',p_action,a.status,to_s,p_note);
  perform notify_user(a.owner_id,t,coalesce(p_note,'Your pharmacy dashboard is now open.'),'#/seller','Application',to_s||':'||a.id||':'||a.submit_count);
end $$;

create or replace function public.admin_set_licence(p_app bigint, p_result public.lic_status, p_note text default null) returns void language plpgsql security definer set search_path=public as $$
declare a pharmacy_applications;
begin
  perform set_config('medifind.rpc','on',true);
  if not public.is_admin() then raise exception 'Administrators only'; end if;
  select * into a from pharmacy_applications where id=p_app for update;
  if not found or a.status<>'submitted' then raise exception 'The licence can only be reviewed while the application awaits review'; end if;
  if p_result='rejected' and coalesce(trim(p_note),'')='' then raise exception 'A reason is required'; end if;
  if p_result='approved' and a.licence_expiry<=current_date then raise exception 'The licence has expired'; end if;
  update pharmacy_applications set lic_status=p_result, licence_note=p_note where id=a.id;
  insert into application_history(application_id,actor_id,actor_role,action,from_status,to_status,note) values(a.id,auth.uid(),'admin','licence_'||p_result,a.status,a.status,p_note);
end $$;
revoke all on function public.submit_application, public.admin_decide, public.admin_set_licence from public, anon;
grant execute on function public.submit_application, public.admin_decide, public.admin_set_licence to authenticated;

-- new seller registration -> admins
create or replace function public.on_new_seller() returns trigger language plpgsql security definer set search_path=public as $$
begin if new.role='pharmacy' then perform public.notify_admins('New seller registration', coalesce(new.name,'A seller')||' registered as a pharmacy owner.','#/admin-users',new.name,'reg:'||new.id); end if; return new; end $$;
drop trigger if exists on_new_seller on public.profiles;
create trigger on_new_seller after insert on public.profiles for each row execute function public.on_new_seller();
-- NOTE: the signup flow must not let a user choose role='admin'. Create admins only by SQL: update profiles set role='admin' where id='<uuid>';
-- Still to add when you connect orders/requests/stock tables: notification inserts for new orders, order status changes, medicine requests and expiry alerts.
