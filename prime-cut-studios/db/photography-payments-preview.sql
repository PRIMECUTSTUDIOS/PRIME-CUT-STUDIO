-- Apply after photography-reservations-preview.sql ONLY to a separate test DB.
begin;
create table public.pc_photo_payment_attempts (
 id uuid primary key default gen_random_uuid(),
 booking_id uuid not null references public.pc_photo_bookings(id),
 installment text not null check (installment in ('deposit','balance')),
 amount_cents integer not null check (amount_cents>0),
 status text not null default 'creating' check (status in ('creating','open','processing','paid','expired','failed')),
 stripe_session_id text unique check (stripe_session_id is null or stripe_session_id like 'cs_test_%'),
 checkout_url text,
 created_at timestamptz not null default now()
);
create unique index pc_photo_unique_active_installment on public.pc_photo_payment_attempts(booking_id,installment)
 where status in ('creating','open','processing','paid');
alter table public.pc_photo_payment_attempts enable row level security;
revoke all on public.pc_photo_payment_attempts from public,anon,authenticated;
grant select,insert,update on public.pc_photo_payment_attempts to service_role;

create function public.pc_photo_begin_installment(p_booking_id uuid,p_installment text)
returns public.pc_photo_payment_attempts language plpgsql security invoker set search_path='' as $$
declare b public.pc_photo_bookings; a public.pc_photo_payment_attempts;
begin
 select * into b from public.pc_photo_bookings where id=p_booking_id for update;
 if not found or p_installment not in ('deposit','balance') then raise exception 'BOOKING_UNAVAILABLE'; end if;
 if (p_installment='deposit' and b.status not in ('held','processing'))
   or (p_installment='balance' and (b.status<>'deposit_paid' or (b.starts_at at time zone 'America/Chicago')::date<>(now() at time zone 'America/Chicago')::date)) then
   raise exception 'INSTALLMENT_NOT_DUE';
 end if;
 select * into a from public.pc_photo_payment_attempts where booking_id=b.id and installment=p_installment and status in ('creating','open','processing','paid');
 if found then return a; end if;
 insert into public.pc_photo_payment_attempts(booking_id,installment,amount_cents)
 values(b.id,p_installment,case when p_installment='deposit' then b.deposit_cents else b.balance_cents end) returning * into a;
 return a;
end $$;

create function public.pc_photo_record_checkout(p_attempt uuid,p_session text,p_url text)
returns public.pc_photo_payment_attempts language plpgsql security invoker set search_path='' as $$
declare a public.pc_photo_payment_attempts;
begin
 select * into a from public.pc_photo_payment_attempts where id=p_attempt for update;
 if not found or p_session not like 'cs_test_%' or (a.stripe_session_id is not null and a.stripe_session_id<>p_session) then raise exception 'INVALID_CHECKOUT';end if;
 update public.pc_photo_payment_attempts set stripe_session_id=p_session,checkout_url=p_url,status=case when status='creating' then 'open' else status end where id=p_attempt returning * into a;
 return a;
end $$;

create function public.pc_photo_apply_payment_event(p_attempt uuid,p_booking uuid,p_installment text,p_session text,p_amount integer,p_currency text,p_state text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare a public.pc_photo_payment_attempts; b public.pc_photo_bookings;
begin
 select * into b from public.pc_photo_bookings where id=p_booking for update;
 if not found then raise exception 'BOOKING_MISSING';end if;
 select * into a from public.pc_photo_payment_attempts where id=p_attempt for update;
 if not found or a.booking_id<>b.id or a.installment<>p_installment or a.amount_cents<>p_amount or p_currency<>'usd'
 or p_session not like 'cs_test_%' or (a.stripe_session_id is not null and a.stripe_session_id<>p_session)
 or p_state not in ('paid','processing','expired','failed') then raise exception 'PAYMENT_MISMATCH';end if;
 if a.status='paid' then return true;end if;
 if a.status in ('expired','failed') then
   if p_state='paid' then
     -- Unexpected late settlement: freeze for reconciliation; never silently claim a different reservation.
     update public.pc_photo_bookings set status='needs_review' where id=b.id and status not in ('paid','deposit_paid');
   end if;
   return true;
 end if;
 update public.pc_photo_payment_attempts set stripe_session_id=p_session,status=p_state where id=a.id;
 if p_installment='deposit' then
  update public.pc_photo_bookings set status=case when p_state='paid' then 'deposit_paid' when p_state='processing' then 'processing' else 'expired' end
   where id=b.id and status in ('held','processing');
 elsif p_state='paid' then
  update public.pc_photo_bookings set status='paid' where id=b.id and status='deposit_paid';
 end if;
 return true;
end $$;

revoke all on function public.pc_photo_begin_installment(uuid,text),public.pc_photo_record_checkout(uuid,text,text),public.pc_photo_apply_payment_event(uuid,uuid,text,text,integer,text,text) from public,anon,authenticated;
grant execute on function public.pc_photo_begin_installment(uuid,text),public.pc_photo_record_checkout(uuid,text,text),public.pc_photo_apply_payment_event(uuid,uuid,text,text,integer,text,text) to service_role;
create table public.pc_photo_stripe_test_events (
 event_id text primary key check (event_id like 'evt_%'),
 attempt_id uuid not null references public.pc_photo_payment_attempts(id),
 processed_at timestamptz not null default now()
);
alter table public.pc_photo_stripe_test_events enable row level security;
revoke all on public.pc_photo_stripe_test_events from public,anon,authenticated;
grant select,insert on public.pc_photo_stripe_test_events to service_role;

create function public.pc_photo_apply_stripe_event(p_event text,p_attempt uuid,p_booking uuid,p_installment text,p_session text,p_amount integer,p_currency text,p_state text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare recorded uuid;
begin
 insert into public.pc_photo_stripe_test_events(event_id,attempt_id) values(p_event,p_attempt)
 on conflict(event_id) do nothing returning attempt_id into recorded;
 if recorded is null then
   if exists(select 1 from public.pc_photo_stripe_test_events where event_id=p_event and attempt_id<>p_attempt) then raise exception 'EVENT_MISMATCH';end if;
   return true;
 end if;
 return public.pc_photo_apply_payment_event(p_attempt,p_booking,p_installment,p_session,p_amount,p_currency,p_state);
end $$;
revoke all on function public.pc_photo_apply_stripe_event(text,uuid,uuid,text,text,integer,text,text) from public,anon,authenticated;
grant execute on function public.pc_photo_apply_stripe_event(text,uuid,uuid,text,text,integer,text,text) to service_role;
commit;
