create table public.clear_roots_inquiries (
  id uuid primary key,
  created_at timestamptz not null default now(),
  name text not null,
  email text not null,
  business text not null,
  phone text not null,
  service text not null,
  message text not null,
  notification_status text not null default 'pending' check (notification_status in ('pending','accepted','failed')),
  notification_id text
);
alter table public.clear_roots_inquiries enable row level security;
revoke all on public.clear_roots_inquiries from public, anon, authenticated;
grant select, insert, update on public.clear_roots_inquiries to service_role;
