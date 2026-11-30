-- Town Tables n8n RPC functions (Order Events, Chat Replies, Bot Guard, Chat Context)
-- Run this in your Town Tables Supabase SQL Editor before activating n8n workflows.

begin;

-- Ensure chat_sessions has bot_guard / window tracking columns
alter table public.chat_sessions
  add column if not exists window_expires_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

-- 1. Order Events Outbox (used by Town Tables | Order Events)
create or replace function public.claim_order_events(p_limit integer default 10)
returns table (
  id uuid,
  order_id uuid,
  event_type text,
  payload jsonb,
  created_at timestamptz
)
language plpgsql
security definer
as $$
begin
  return query
  with picked as (
    select oe.id
    from public.order_events oe
    where oe.status = 'pending'
      and oe.created_at > now() - interval '30 minutes'
    order by oe.created_at asc
    limit greatest(1, least(coalesce(p_limit, 10), 50))
    for update skip locked
  )
  update public.order_events oe
  set status = 'claimed'
  from picked
  where oe.id = picked.id
  returning oe.id, oe.order_id, oe.event_type, oe.payload, oe.created_at;
end;
$$;

create or replace function public.complete_order_event(
  p_id uuid,
  p_status text default 'done',
  p_error text default null
)
returns void
language plpgsql
security definer
as $$
begin
  update public.order_events
  set status = case when p_status in ('done', 'failed') then p_status else 'done' end,
      payload = case when p_error is not null then coalesce(payload, '{}'::jsonb) || jsonb_build_object('error', p_error) else payload end
  where id = p_id;
end;
$$;

-- 2. Live Chat Replies Outbox (used by Town Tables | Chat Replies)
create or replace function public.claim_chat_replies(p_limit integer default 10)
returns table (
  id uuid,
  phone text,
  body text,
  created_at timestamptz
)
language plpgsql
security definer
as $$
begin
  return query
  with picked as (
    select cm.id
    from public.chat_messages cm
    where cm.direction = 'outbound'
      and cm.delivery_status = 'pending'
      and cm.created_at > now() - interval '15 minutes'
    order by cm.created_at asc
    limit greatest(1, least(coalesce(p_limit, 10), 50))
    for update skip locked
  )
  update public.chat_messages cm
  set delivery_status = 'claimed'
  from picked
  where cm.id = picked.id
  returning cm.id, cm.phone, cm.body, cm.created_at;
end;
$$;

create or replace function public.complete_chat_reply(
  p_id uuid,
  p_status text default 'sent',
  p_error text default null
)
returns void
language plpgsql
security definer
as $$
begin
  update public.chat_messages
  set delivery_status = case when p_status in ('sent', 'failed') then p_status else 'sent' end
  where id = p_id;
end;
$$;

-- 3. 24-hour WhatsApp Window Check (used by Send OTP & Bot)
create or replace function public.otp_window_open(p_phone text)
returns boolean
language sql
security definer
as $$
  select exists (
    select 1 from public.chat_messages
    where phone = p_phone
      and direction = 'inbound'
      and created_at > now() - interval '23 hours 50 minutes'
  );
$$;

-- 4. Bot Guard (rate-limit & rider loop protection)
create or replace function public.bot_guard(p_phone text)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_is_rider boolean := false;
  v_recent_bot integer := 0;
begin
  select exists (
    select 1 from public.riders where phone = p_phone and is_active = true
  ) into v_is_rider;

  select count(*) into v_recent_bot
  from public.chat_messages
  where phone = p_phone
    and direction = 'outbound'
    and created_at > now() - interval '3 minutes';

  return jsonb_build_object(
    'allow', (not v_is_rider) and v_recent_bot < 8,
    'is_rider', v_is_rider,
    'recent_replies', v_recent_bot
  );
end;
$$;

-- 5. Chat Context (used by Town Tables | Main)
create or replace function public.chat_context(p_phone text, p_name text default null)
returns jsonb
language plpgsql
security definer
as $$
declare
  v_customer jsonb;
  v_ai_enabled boolean := true;
  v_menu_url text := 'https://towntables.vercel.app';
  v_items jsonb;
begin
  insert into public.customers (phone, name, source)
  values (p_phone, nullif(trim(p_name), ''), 'whatsapp')
  on conflict (phone) do update
    set name = coalesce(public.customers.name, excluded.name);

  insert into public.chat_sessions (phone, customer_name, last_message_at, last_inbound_at)
  values (p_phone, nullif(trim(p_name), ''), now(), now())
  on conflict (phone) do update
    set last_message_at = now(),
        last_inbound_at = now(),
        customer_name = coalesce(excluded.customer_name, public.chat_sessions.customer_name)
  returning ai_enabled into v_ai_enabled;

  select jsonb_build_object('id', id, 'phone', phone, 'name', name, 'total_orders', total_orders)
  into v_customer
  from public.customers
  where phone = p_phone;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', m.id,
    'category', m.category,
    'name', m.name,
    'notes', m.notes,
    'prices', m.prices
  ) order by m.id), '[]'::jsonb)
  into v_items
  from public.menu m
  where m.available = true;

  return jsonb_build_object(
    'restaurant', 'Town Tables',
    'phone', '918904015777',
    'menu_url', v_menu_url || '/?ph=' || replace(p_phone, '+', ''),
    'ai_enabled', coalesce(v_ai_enabled, true),
    'customer', v_customer,
    'menu', v_items
  );
end;
$$;

grant execute on function
  public.claim_order_events(integer),
  public.complete_order_event(uuid, text, text),
  public.claim_chat_replies(integer),
  public.complete_chat_reply(uuid, text, text),
  public.otp_window_open(text),
  public.bot_guard(text),
  public.chat_context(text, text)
to service_role;

commit;
