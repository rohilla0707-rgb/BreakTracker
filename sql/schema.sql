-- Run in Supabase SQL Editor
create table profiles(
 id uuid primary key references auth.users(id) on delete cascade,
 username text unique not null, full_name text not null default '',
 role text not null default 'employee' check(role in('admin','employee')),
 is_active boolean not null default true, created_at timestamptz default now());
create table break_types(id serial primary key, name text unique not null, is_active boolean default true);
create table shifts(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references profiles(id) on delete cascade,
 login_at timestamptz not null default now(), logout_at timestamptz,
 status text not null default 'active' check(status in('active','break','logged_out')),
 break_type_id int references break_types(id) on delete set null,
 status_since timestamptz not null default now());
create unique index one_open_shift on shifts(user_id) where logout_at is null;
create table breaks(
 id uuid primary key default gen_random_uuid(),
 shift_id uuid not null references shifts(id) on delete cascade,
 user_id uuid not null references profiles(id) on delete cascade,
 break_type_id int references break_types(id) on delete set null,
 break_name text not null, start_at timestamptz not null default now(),
 end_at timestamptz, duration_seconds int);
create index on shifts(user_id, login_at); create index on breaks(shift_id);
insert into break_types(name) values('Tea'),('Lunch'),('Personal'),('Washroom'),('Other');

-- triggers
create function calc_duration() returns trigger language plpgsql as $$
begin if new.end_at is not null then
 new.duration_seconds := greatest(0, extract(epoch from new.end_at-new.start_at))::int; end if;
 return new; end $$;
create trigger trg_duration before insert or update on breaks for each row execute function calc_duration();

create function handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$
begin insert into profiles(id,username,full_name) values(new.id,
 coalesce(new.raw_user_meta_data->>'username', split_part(new.email,'@',1)),
 coalesce(new.raw_user_meta_data->>'full_name',''));  -- role is ALWAYS 'employee' here
 return new; end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function handle_new_user();

create function is_admin() returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from profiles where id=auth.uid() and role='admin' and is_active) $$;

-- employee RPCs (only way employees write data)
create function start_shift() returns shifts language plpgsql security definer set search_path=public as $$
declare s shifts; begin
 if not exists(select 1 from profiles where id=auth.uid() and is_active) then raise exception 'Account inactive'; end if;
 select * into s from shifts where user_id=auth.uid() and logout_at is null;
 if found then return s; end if;
 insert into shifts(user_id) values(auth.uid()) returning * into s; return s; end $$;

create function set_status(p_break int) returns shifts language plpgsql security definer set search_path=public as $$
declare s shifts; bt break_types; begin
 select * into s from shifts where user_id=auth.uid() and logout_at is null for update;
 if not found then raise exception 'No open shift'; end if;
 update breaks set end_at=now() where shift_id=s.id and end_at is null;
 if p_break is null then
  update shifts set status='active',break_type_id=null,status_since=now() where id=s.id returning * into s;
 else
  select * into bt from break_types where id=p_break and is_active;
  if not found then raise exception 'Invalid break type'; end if;
  insert into breaks(shift_id,user_id,break_type_id,break_name) values(s.id,auth.uid(),bt.id,bt.name);
  update shifts set status='break',break_type_id=bt.id,status_since=now() where id=s.id returning * into s;
 end if; return s; end $$;

create function end_shift() returns shifts language plpgsql security definer set search_path=public as $$
declare s shifts; begin
 select * into s from shifts where user_id=auth.uid() and logout_at is null for update;
 if not found then raise exception 'No open shift'; end if;
 update breaks set end_at=now() where shift_id=s.id and end_at is null;
 update shifts set status='logged_out',break_type_id=null,logout_at=now(),status_since=now() where id=s.id returning * into s;
 return s; end $$;
revoke all on function start_shift(),set_status(int),end_shift() from public,anon;
grant execute on function start_shift(),set_status(int),end_shift() to authenticated;

-- RLS
alter table profiles enable row level security; alter table break_types enable row level security;
alter table shifts enable row level security; alter table breaks enable row level security;
create policy p_sel on profiles for select to authenticated using(id=auth.uid() or is_admin());
create policy p_adm on profiles for all to authenticated using(is_admin()) with check(is_admin());
create policy bt_sel on break_types for select to authenticated using(true);
create policy bt_adm on break_types for all to authenticated using(is_admin()) with check(is_admin());
create policy s_sel on shifts for select to authenticated using(user_id=auth.uid() or is_admin());
create policy b_sel on breaks for select to authenticated using(user_id=auth.uid() or is_admin());
-- no insert/update/delete policies on shifts/breaks: employees write only via RPCs

alter publication supabase_realtime add table shifts, breaks, profiles, break_types;
