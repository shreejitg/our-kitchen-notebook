-- Our Kitchen Notebook — Editor Roles & Email Notification Preferences
-- Replaces hardcoded recipient env vars (`MOUNICA_EMAIL`, `OWNER_EMAIL`) with
-- a single source of truth in `public.allowed_editors`, editable on /preferences.
-- Safe to run multiple times (idempotent).

alter table public.allowed_editors
  add column if not exists role text not null default 'member'
    check (role in ('owner', 'partner', 'member'));

alter table public.allowed_editors
  add column if not exists receive_friday_picks boolean not null default false;

alter table public.allowed_editors
  add column if not exists receive_friday_cc boolean not null default false;

alter table public.allowed_editors
  add column if not exists receive_sunday_cart boolean not null default false;

insert into public.allowed_editors (
  email,
  label,
  role,
  receive_friday_picks,
  receive_friday_cc,
  receive_sunday_cart
) values
  ('sherryssj5@gmail.com', 'Shreejit', 'owner', false, true, true),
  ('mmaddela1005@gmail.com', 'Mounica', 'partner', true, false, false)
on conflict (email) do update set
  label = excluded.label,
  role = excluded.role,
  receive_friday_picks = excluded.receive_friday_picks,
  receive_friday_cc = excluded.receive_friday_cc,
  receive_sunday_cart = excluded.receive_sunday_cart;

-- Editors can view and update household notification preferences on /preferences
-- (zero public access).
drop policy if exists "Users can read their own editor entry" on public.allowed_editors;
drop policy if exists "Editors can read allowed_editors" on public.allowed_editors;
create policy "Editors can read allowed_editors"
  on public.allowed_editors
  for select
  using (
    auth.role() = 'authenticated'
    and (
      lower(coalesce(auth.jwt() ->> 'email', '')) = email
      or public.is_allowed_editor()
    )
  );

drop policy if exists "Editors can update allowed_editors" on public.allowed_editors;
create policy "Editors can update allowed_editors"
  on public.allowed_editors
  for update
  using (auth.role() = 'authenticated' and public.is_allowed_editor())
  with check (auth.role() = 'authenticated' and public.is_allowed_editor());
