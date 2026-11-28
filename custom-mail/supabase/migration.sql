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
alter table public.mail_accounts enable row level security;
alter table public.mail_trusted_senders enable row level security;
-- No anon/authenticated policies. The app uses the service role only from server routes.
