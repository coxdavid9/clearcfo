alter table public.clear_roots_inquiries
  add column if not exists lead_status text not null default 'new' check (lead_status in ('new','replied','follow_up','closed')),
  add column if not exists follow_up_on date,
  add column if not exists lead_updated_at timestamptz not null default now(),
  add column if not exists is_test boolean not null default false;

update public.clear_roots_inquiries
set is_test = true
where id = '08bc0a18-d382-42d5-8820-94393f6088db'
  and message like '%CRB-RESEND-DEC15-1614%';
