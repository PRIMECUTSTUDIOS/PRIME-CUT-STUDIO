-- Review and apply ONLY to an isolated preview/test database.
-- No production deployment, payment provider credentials, or customer records are changed.
begin;

create table public.pc_photo_booking_slots (
    id uuid primary key default gen_random_uuid(),
    package_id text not null check (length(package_id) between 1 and 100),
    package_title text not null check (length(package_title) between 1 and 200),
    starts_at timestamptz not null,
    ends_at timestamptz not null check (ends_at > starts_at),
    -- This is an administrator-approved final quote in cents, including
    -- applicable tax, not the public catalogue's starting/base price.
    total_cents integer not null check (total_cents between 2 and 99999999),
    currency text not null default 'usd' check (currency = 'usd'),
    open_for_booking boolean not null default false,
    created_at timestamptz not null default now(),
    exclude using gist (tstzrange(starts_at, ends_at, '[)') with &&)
);

create table public.pc_photo_bookings (
    id uuid primary key default gen_random_uuid(),
    slot_id uuid not null references public.pc_photo_booking_slots(id) on delete restrict,
    package_id text not null,
    package_title text not null,
    starts_at timestamptz not null,
    ends_at timestamptz not null,
    total_cents integer not null check (total_cents between 2 and 99999999),
    deposit_cents integer generated always as ((total_cents + 1) / 2) stored,
    balance_cents integer generated always as (total_cents - ((total_cents + 1) / 2)) stored,
    currency text not null default 'usd' check (currency = 'usd'),
    customer_name text not null check (length(customer_name) between 1 and 120),
    customer_email text not null check (length(customer_email) between 3 and 254),
    customer_phone text not null check (length(customer_phone) between 1 and 40),
    terms_version text not null check (length(terms_version) between 1 and 100),
    terms_accepted_at timestamptz not null default now(),
    -- A held slot is never released on time alone: release only after the
    -- payment processor confirms the associated checkout cannot settle.
    status text not null default 'held' check (status in ('held','processing','deposit_paid','paid','expired','cancelled','needs_review')),
    request_id uuid not null unique,
    created_at timestamptz not null default now()
);
create unique index pc_photo_one_active_booking_per_slot
    on public.pc_photo_bookings(slot_id)
    where status in ('held','processing','deposit_paid','paid','needs_review');

alter table public.pc_photo_booking_slots enable row level security;
alter table public.pc_photo_bookings enable row level security;
revoke all on public.pc_photo_booking_slots,public.pc_photo_bookings from public,anon,authenticated;
grant select,insert,update on public.pc_photo_booking_slots,public.pc_photo_bookings to service_role;

-- Call only from the server after input, agreement, catalogue and rate-limit
-- checks. Lock the selected slot and copy the approved quote; concurrent
-- requests cannot reserve the same appointment. The request UUID is generated
-- once by the server and reused only for the same request.
create function public.pc_photo_booking_hold(
  p_slot_id uuid, p_request_id uuid, p_customer_name text, p_customer_email text,
  p_customer_phone text, p_terms_version text
) returns public.pc_photo_bookings
language plpgsql security invoker set search_path = '' as $$
declare
  slot public.pc_photo_booking_slots;
  booking public.pc_photo_bookings;
begin
  select * into slot from public.pc_photo_booking_slots where id=p_slot_id for update;
  if not found then raise exception 'BOOKING_SLOT_UNAVAILABLE'; end if;
  select * into booking from public.pc_photo_bookings where request_id=p_request_id;
  if found then
    if booking.slot_id<>p_slot_id or booking.customer_email<>lower(trim(p_customer_email))
      or booking.customer_name<>trim(p_customer_name) or booking.customer_phone<>trim(p_customer_phone)
      or booking.terms_version<>p_terms_version then
      raise exception 'BOOKING_REQUEST_CONFLICT';
    end if;
    return booking;
  end if;
  if not slot.open_for_booking or slot.starts_at<=now() then
    raise exception 'BOOKING_SLOT_UNAVAILABLE';
  end if;
  if exists (select 1 from public.pc_photo_bookings where slot_id=slot.id
      and status in ('held','processing','deposit_paid','paid','needs_review')) then
    raise exception 'BOOKING_SLOT_UNAVAILABLE';
  end if;
  insert into public.pc_photo_bookings (
    slot_id,package_id,package_title,starts_at,ends_at,total_cents,currency,
    customer_name,customer_email,customer_phone,terms_version,request_id
  ) values (
    slot.id,slot.package_id,slot.package_title,slot.starts_at,slot.ends_at,slot.total_cents,slot.currency,
    trim(p_customer_name),lower(trim(p_customer_email)),trim(p_customer_phone),p_terms_version,p_request_id
  ) returning * into booking;
  return booking;
end;
$$;
revoke all on function public.pc_photo_booking_hold(uuid,uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.pc_photo_booking_hold(uuid,uuid,text,text,text,text) to service_role;

commit;
