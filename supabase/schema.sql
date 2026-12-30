-- Run once in the Supabase SQL editor.

create table public.hs_groups (
  id text primary key,
  data jsonb not null,
  -- Goes up by one on every save, so two people saving at once can't erase each other's changes.
  version integer not null default 1,
  invite text not null unique,
  updated_at timestamptz not null default now()
);

-- Which device or private link belongs to which person. Only hashes are stored.
create table public.hs_keys (
  hash text not null,
  kind text not null check (kind in ('device', 'link')),
  group_id text not null references public.hs_groups (id) on delete cascade,
  member_id text not null,
  created_at timestamptz not null default now(),
  primary key (hash, group_id)
);
create index hs_keys_member on public.hs_keys (group_id, member_id);

-- Only the app's server may touch these tables. With row level security on and no policies,
-- the public keys can't read or write anything.
alter table public.hs_groups enable row level security;
alter table public.hs_keys enable row level security;
revoke all on public.hs_groups, public.hs_keys from anon, authenticated;
grant select, insert, update, delete on public.hs_groups, public.hs_keys to service_role;
