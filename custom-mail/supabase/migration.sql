-- Run in the dedicated Seraai Mail Supabase project. Do not reuse the legacy Inbox Zero schema.
create table if not exists public.mail_accounts (
  email text primary key,
  refresh_token text not null,
  updated_at timestamptz not null default now()
);
create table if not exists public.mail_trusted_senders (
  email text primary key,
  created_at timestamptz not null default now()
);
create table if not exists public.mail_settings (
  id integer primary key default 1 check (id = 1),
  automation_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
insert into public.mail_settings (id, automation_enabled) values (1, false) on conflict (id) do nothing;
alter table public.mail_accounts enable row level security;
alter table public.mail_trusted_senders enable row level security;
alter table public.mail_settings enable row level security;
-- No anon/authenticated policies. The app uses the service role only from server routes.
