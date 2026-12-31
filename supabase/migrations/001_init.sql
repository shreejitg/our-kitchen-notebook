-- Our Kitchen Notebook — Supabase Initial Schema & Row-Level Security
-- Run this migration in your Supabase SQL Editor (or via `supabase db push`).

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Allowed Editors Allowlist (enforced directly in Postgres RLS)
-- ---------------------------------------------------------------------------
create table if not exists public.allowed_editors (
  email text primary key check (email = lower(email)),
  label text,
  created_at timestamptz not null default now()
);

create or replace function public.is_allowed_editor()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.allowed_editors
    where email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

-- ---------------------------------------------------------------------------
-- 2. Recipes Table
--    - `id` (uuid) is the immutable primary key for all mutating API routes.
--    - `slug` is ONLY for human-friendly public browser URLs (/recipes/[slug]).
--    - `source_url` is intentionally NOT unique because multiple recipes can
--      reference different timestamps of the same YouTube video.
-- ---------------------------------------------------------------------------
create table if not exists public.recipes (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  doc_title text,
  source_url text,
  source_label text,
  source_type text not null default 'website' check (source_type in ('website', 'video', 'manual')),
  flavor_profile text not null default '',
  region text not null default '',
  why_to_try text not null default '',
  base_servings integer not null default 4 check (base_servings > 0),
  prep_time text not null default '',
  cook_time text not null default '',
  ingredients jsonb not null default '[]'::jsonb,
  steps jsonb not null default '[]'::jsonb,
  doc_notes text not null default '',
  custom_notes text not null default '',
  doc_sync_hash text,
  is_manually_edited boolean not null default false,
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_recipes_slug on public.recipes (slug);
create index if not exists idx_recipes_doc_title_lower on public.recipes (lower(doc_title));
create index if not exists idx_recipes_source_pair on public.recipes (source_url, source_label);
create index if not exists idx_recipes_region on public.recipes (region);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_recipes_set_updated_at on public.recipes;
create trigger trg_recipes_set_updated_at
  before update on public.recipes
  for each row
  execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Kitchen Tips Table (synced from `## General tips` in the Google Doc)
-- ---------------------------------------------------------------------------
create table if not exists public.kitchen_tips (
  id uuid primary key default gen_random_uuid(),
  content text not null,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 4. Row-Level Security (Option A: Public Read, Allowlisted Editors Write)
-- ---------------------------------------------------------------------------
alter table public.allowed_editors enable row level security;
alter table public.recipes enable row level security;
alter table public.kitchen_tips enable row level security;

-- allowed_editors: authenticated users can only check their own row
drop policy if exists "Users can read their own editor entry" on public.allowed_editors;
create policy "Users can read their own editor entry"
  on public.allowed_editors
  for select
  using (
    auth.role() = 'authenticated'
    and lower(coalesce(auth.jwt() ->> 'email', '')) = email
  );

-- recipes: anyone can view; only allowlisted editors can insert/update/delete
drop policy if exists "Public can read recipes" on public.recipes;
create policy "Public can read recipes"
  on public.recipes
  for select
  using (true);

drop policy if exists "Allowed editors can insert recipes" on public.recipes;
create policy "Allowed editors can insert recipes"
  on public.recipes
  for insert
  with check (auth.role() = 'authenticated' and public.is_allowed_editor());

drop policy if exists "Allowed editors can update recipes" on public.recipes;
create policy "Allowed editors can update recipes"
  on public.recipes
  for update
  using (auth.role() = 'authenticated' and public.is_allowed_editor())
  with check (auth.role() = 'authenticated' and public.is_allowed_editor());

drop policy if exists "Allowed editors can delete recipes" on public.recipes;
create policy "Allowed editors can delete recipes"
  on public.recipes
  for delete
  using (auth.role() = 'authenticated' and public.is_allowed_editor());

-- kitchen_tips: anyone can view; only allowlisted editors can modify
drop policy if exists "Public can read kitchen tips" on public.kitchen_tips;
create policy "Public can read kitchen tips"
  on public.kitchen_tips
  for select
  using (true);

drop policy if exists "Allowed editors can insert kitchen tips" on public.kitchen_tips;
create policy "Allowed editors can insert kitchen tips"
  on public.kitchen_tips
  for insert
  with check (auth.role() = 'authenticated' and public.is_allowed_editor());

drop policy if exists "Allowed editors can update kitchen tips" on public.kitchen_tips;
create policy "Allowed editors can update kitchen tips"
  on public.kitchen_tips
  for update
  using (auth.role() = 'authenticated' and public.is_allowed_editor())
  with check (auth.role() = 'authenticated' and public.is_allowed_editor());

drop policy if exists "Allowed editors can delete kitchen tips" on public.kitchen_tips;
create policy "Allowed editors can delete kitchen tips"
  on public.kitchen_tips
  for delete
  using (auth.role() = 'authenticated' and public.is_allowed_editor());
