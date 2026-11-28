-- InnSync cash flow and team chat tables. Run after schema.sql and integration.sql (it uses fanout()).
create table if not exists payments (
  id text primary key,
  booking_id text references bookings(id),
  platform text not null,
  amount bigint not null,
  method text not null check (method in ('Mobile Money','Card','Cash','Bank transfer','OTA payout')),
  status text not null check (status in ('received','pending','refunded')),
  paid_at timestamptz,            -- when money actually arrived (or was refunded)
  due_at date,                    -- when a pending payment is expected
  created_at timestamptz not null default now()
);
create table if not exists team_messages (
  id text primary key,
  channel text not null check (channel in ('mgr','ops')),   -- mgr = Manager <-> Finance, ops = daily operations
  sender text not null,
  role text not null check (role in ('Manager','Finance','Front Desk','system')),
  text text not null,
  created_at timestamptz not null default now()
);
create index if not exists payments_paid_idx on payments (status, paid_at desc);
create index if not exists team_messages_idx on team_messages (channel, created_at);

-- Notify subscribed systems (for example accounting) when money is received.
create or replace function trg_payments() returns trigger language plpgsql as $$
begin
  if new.status = 'received' and (tg_op = 'INSERT' or old.status is distinct from 'received') then
    perform fanout('payment.received',
      jsonb_build_object('payment_id',new.id,'booking_id',new.booking_id,'platform',new.platform,'amount',new.amount,'method',new.method),
      'payment.received:'||new.id);
  end if;
  return new;
end $$;
drop trigger if exists payments_fanout on payments;
create trigger payments_fanout after insert or update on payments for each row execute function trg_payments();

alter table payments enable row level security;
alter table team_messages enable row level security;
-- PROTOTYPE ONLY. In production: payments readable by Manager and Finance only; the ops channel by all staff of that hotel only.
create policy "prototype anon access" on payments for all to anon using (true) with check (true);
create policy "prototype anon access" on team_messages for all to anon using (true) with check (true);
