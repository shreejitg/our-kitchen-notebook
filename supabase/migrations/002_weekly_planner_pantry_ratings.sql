-- Our Kitchen Notebook — Phase 2 Migration
-- Weekly Planner, Temporal Taste Learning, Ratings-as-Graduation, Pantry & Sunday Grocery Lists
-- Run this idempotent migration in your Supabase SQL Editor AFTER 001_init.sql.

-- ---------------------------------------------------------------------------
-- 1. Ensure both allowed editors, roles, and notification flags are present
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- 2. Extend `public.recipes` with lifecycle status & nutrition profile
--    - 'tried'     : graduated via rating (visible on public cookbook `/`)
--    - 'planned'   : selected for a weekly plan (editors only)
--    - 'candidate' : suggested on Friday / search (editors only)
--    - 'archived'  : low-rated / skipped (editors only; still informs taste profile)
-- ---------------------------------------------------------------------------
alter table public.recipes
  add column if not exists status text not null default 'tried'
    check (status in ('tried', 'planned', 'candidate', 'archived'));

alter table public.recipes
  add column if not exists nutrition_profile jsonb not null default '{}'::jsonb;

create index if not exists idx_recipes_status on public.recipes (status);

-- Update public SELECT policy so non-tried recipes stay strictly private to editors
drop policy if exists "Public can read recipes" on public.recipes;
create policy "Public can read tried recipes or editors read all"
  on public.recipes
  for select
  using (
    status = 'tried'
    or (auth.role() = 'authenticated' and public.is_allowed_editor())
  );

-- ---------------------------------------------------------------------------
-- 3. Taste Profile (Singleton row, editable on /preferences)
-- ---------------------------------------------------------------------------
create table if not exists public.taste_profile (
  id text primary key default 'default',
  dietary_rules text not null default 'Vegetarian + eggs allowed. No meat or fish. Paneer is preferred; dairy, tempeh, and tofu are welcome to try and refine based on ratings. Prefer Instant Pot recipes (~35-45 min max) with moderate spice (gentle heat, not overly oily/greasy or raw salads).',
  nutrition_priorities text not null default 'High protein, high iron (pair leafy greens/lentils with Vitamin C like lemon, tomato, or tamarind for absorption), generous vegetables, high fiber, low cholesterol, and low sodium.',
  learned_summary text not null default 'Warm, comforting, moderately spiced South Indian lentil, egg, and vegetable dishes (like Instant Pot Dal Palak, Egg Curry with extra gravy, and Kerala-style Coconut Oil Thoran) work great. Prefer well-seasoned dishes checked for salt after cooling, with ginger-garlic paste as a convenient staple.',
  ingredient_cooldowns jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.taste_profile (id) values ('default')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 4. Weekly Plans & Items
-- ---------------------------------------------------------------------------
create table if not exists public.weekly_plans (
  id uuid primary key default gen_random_uuid(),
  week_start date not null unique,
  status text not null default 'open' check (status in ('draft', 'open', 'staged', 'completed')),
  email_sent_at timestamptz,
  staged_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.weekly_plan_items (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references public.weekly_plans(id) on delete cascade,
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  slot_type text not null default 'user_added'
    check (slot_type in ('familiar', 'adjacent', 'discovery', 'user_added', 'cookbook')),
  selection_status text not null default 'recommended'
    check (selection_status in ('recommended', 'selected', 'rejected', 'cooked')),
  target_servings integer not null default 4 check (target_servings > 0 and target_servings <= 50),
  appeal_reason text not null default '',
  whats_new text not null default '',
  rejection_reason text,
  decided_by_email text,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (plan_id, recipe_id)
);

create index if not exists idx_weekly_plan_items_plan on public.weekly_plan_items (plan_id);
create index if not exists idx_weekly_plan_items_recipe on public.weekly_plan_items (recipe_id);

-- ---------------------------------------------------------------------------
-- 5. Recipe Ratings (Rating IS graduation to public Cookbook)
-- ---------------------------------------------------------------------------
create table if not exists public.recipe_ratings (
  id uuid primary key default gen_random_uuid(),
  recipe_id uuid not null references public.recipes(id) on delete cascade,
  rated_by_email text not null check (rated_by_email = lower(rated_by_email)),
  rating integer not null check (rating >= 1 and rating <= 5),
  spice_level text not null default 'just_right'
    check (spice_level in ('too_mild', 'just_right', 'too_spicy')),
  would_make_again boolean not null default true,
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (recipe_id, rated_by_email)
);

create index if not exists idx_recipe_ratings_recipe on public.recipe_ratings (recipe_id);

-- ---------------------------------------------------------------------------
-- 6. Pantry Items (Pre-seeded with all 33 staples from the Google Doc)
-- ---------------------------------------------------------------------------
create table if not exists public.pantry_items (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  aliases text[] not null default '{}',
  category text not null default 'Pantry & Oils',
  in_stock boolean not null default true,
  is_bulk_staple boolean not null default true,
  last_ordered_at date,
  updated_by_email text,
  updated_at timestamptz not null default now()
);

create index if not exists idx_pantry_items_category on public.pantry_items (category);

insert into public.pantry_items (name, aliases, category, in_stock, is_bulk_staple, last_ordered_at) values
  ('Basmati Rice', array['basmati', 'long grain basmati'], 'Grains & Lentils', true, true, '2026-12-20'),
  ('Sona Masoori Rice', array['sona masoori', 'south indian rice'], 'Grains & Lentils', true, true, null),
  ('Jasmine Rice', array['jasmine'], 'Grains & Lentils', true, true, '2026-12-20'),
  ('Brown Rice', array['whole grain brown rice'], 'Grains & Lentils', true, true, null),
  ('Red / Yellow Lentils (Dal)', array['dal', 'toor dal', 'moong dal', 'masoor dal', 'red lentils', 'yellow lentils', 'arhar dal', 'pigeon pea'], 'Grains & Lentils', true, true, '2026-12-20'),
  ('Urad Dal (Urad Gota)', array['urad dal', 'urad gota', 'black gram', 'split urad dal'], 'Grains & Lentils', true, true, null),
  ('Canned Beans / Chickpeas', array['chickpeas', 'garbanzo', 'chana', 'canned chickpeas', 'white beans', 'black beans'], 'Grains & Lentils', false, true, null),

  ('Garam Masala', array['garam masala powder'], 'Spices & Masalas', true, true, null),
  ('Cumin (Seeds / Ground)', array['cumin', 'cumin seeds', 'jeera', 'ground cumin', 'cumin powder'], 'Spices & Masalas', true, true, null),
  ('Turmeric Powder', array['turmeric', 'haldi', 'ground turmeric'], 'Spices & Masalas', true, true, null),
  ('Coriander Powder', array['coriander', 'dhania powder', 'ground coriander', 'cumin coriander powder', 'cumin-coriander powder'], 'Spices & Masalas', true, true, null),
  ('Red Chili Powder', array['red chilli powder', 'chili powder', 'kashmiri chili powder', 'lal mirch'], 'Spices & Masalas', true, true, null),
  ('Black Mustard Seeds', array['mustard seeds', 'rai', 'sarson', 'yellow mustard seeds'], 'Spices & Masalas', true, true, null),
  ('Fennel Seeds', array['fennel', 'saunf', 'fennel powder'], 'Spices & Masalas', true, true, '2026-12-27'),
  ('Whole Spices (Cardamom, Cinnamon, Cloves)', array['cardamom', 'cinnamon', 'cloves', 'elaichi', 'dalchini', 'laung', 'whole garam masala'], 'Spices & Masalas', true, true, '2026-12-27'),
  ('Bay Leaves', array['bay leaf', 'tej patta'], 'Spices & Masalas', true, true, '2026-12-20'),
  ('Red Whole Chillies', array['dry red chili', 'dried red chili', 'dried red chilies', 'whole red chili', 'red chili'], 'Spices & Masalas', true, true, null),
  ('Chana Masala / Curry Powder', array['chana masala', 'curry powder', 'madras curry powder'], 'Spices & Masalas', true, true, null),
  ('Taco Seasoning', array['taco spice'], 'Spices & Masalas', true, true, null),
  ('Paprika / Cayenne / Chili Flakes', array['paprika', 'smoked paprika', 'cayenne', 'chili flakes', 'red pepper flakes'], 'Spices & Masalas', true, true, null),
  ('Dried Oregano', array['oregano'], 'Spices & Masalas', true, true, null),
  ('Salt & Black Pepper', array['salt', 'sea salt', 'kosher salt', 'black pepper', 'black pepper powder', 'peppercorns'], 'Spices & Masalas', true, true, null),

  ('Coconut Milk', array['canned coconut milk', 'full-fat coconut milk', 'light coconut milk'], 'Pantry & Oils', true, true, '2026-12-20'),
  ('Thai Green Curry Paste', array['green curry paste', 'maesri green curry paste'], 'Pantry & Oils', true, true, '2026-12-20'),
  ('Soy Sauce', array['soya sauce', 'tamari', 'low sodium soy sauce'], 'Pantry & Oils', true, true, null),
  ('Cooking Oil / Ghee', array['cooking oil', 'oil', 'vegetable oil', 'avocado oil', 'ghee', 'coconut oil', 'olive oil'], 'Pantry & Oils', true, true, null),
  ('Light Brown Sugar', array['brown sugar', 'jaggery', 'sugar'], 'Pantry & Oils', true, true, '2026-12-20'),
  ('Ginger Garlic Paste', array['ginger-garlic paste', 'garlic ginger paste'], 'Pantry & Oils', true, true, null),

  ('Garlic', array['garlic cloves', 'fresh garlic'], 'Produce Staples', true, true, null),
  ('Chopped Ginger', array['ginger', 'fresh ginger', 'ginger root'], 'Produce Staples', true, true, null),
  ('Onions', array['onion', 'yellow onion', 'red onion', 'white onion'], 'Produce Staples', true, true, '2026-12-27'),
  ('Carrots', array['carrot', 'diced carrots'], 'Produce Staples', true, true, '2026-12-20'),
  ('Yellow Potatoes', array['potatoes', 'potato', 'yukon gold potatoes'], 'Produce Staples', true, true, '2026-12-27')
on conflict (name) do nothing;

-- ---------------------------------------------------------------------------
-- 7. Grocery Lists (Consolidated Sunday Cart Snapshot)
-- ---------------------------------------------------------------------------
create table if not exists public.grocery_lists (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null unique references public.weekly_plans(id) on delete cascade,
  store_name text not null default 'Narmada Indian Store',
  items jsonb not null default '[]'::jsonb,
  skipped_pantry_items jsonb not null default '[]'::jsonb,
  email_text text not null default '',
  ordered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- 8. Triggers for updated_at
-- ---------------------------------------------------------------------------
drop trigger if exists trg_taste_profile_updated_at on public.taste_profile;
create trigger trg_taste_profile_updated_at
  before update on public.taste_profile
  for each row execute function public.set_updated_at();

drop trigger if exists trg_weekly_plans_updated_at on public.weekly_plans;
create trigger trg_weekly_plans_updated_at
  before update on public.weekly_plans
  for each row execute function public.set_updated_at();

drop trigger if exists trg_recipe_ratings_updated_at on public.recipe_ratings;
create trigger trg_recipe_ratings_updated_at
  before update on public.recipe_ratings
  for each row execute function public.set_updated_at();

drop trigger if exists trg_pantry_items_updated_at on public.pantry_items;
create trigger trg_pantry_items_updated_at
  before update on public.pantry_items
  for each row execute function public.set_updated_at();

drop trigger if exists trg_grocery_lists_updated_at on public.grocery_lists;
create trigger trg_grocery_lists_updated_at
  before update on public.grocery_lists
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 9. Strict Row-Level Security (Editors ONLY on all Phase 2 tables)
-- ---------------------------------------------------------------------------
alter table public.taste_profile enable row level security;
alter table public.weekly_plans enable row level security;
alter table public.weekly_plan_items enable row level security;
alter table public.recipe_ratings enable row level security;
alter table public.pantry_items enable row level security;
alter table public.grocery_lists enable row level security;

drop policy if exists "Editors manage taste_profile" on public.taste_profile;
create policy "Editors manage taste_profile"
  on public.taste_profile for all
  using (auth.role() = 'authenticated' and public.is_allowed_editor())
  with check (auth.role() = 'authenticated' and public.is_allowed_editor());

drop policy if exists "Editors manage weekly_plans" on public.weekly_plans;
create policy "Editors manage weekly_plans"
  on public.weekly_plans for all
  using (auth.role() = 'authenticated' and public.is_allowed_editor())
  with check (auth.role() = 'authenticated' and public.is_allowed_editor());

drop policy if exists "Editors manage weekly_plan_items" on public.weekly_plan_items;
create policy "Editors manage weekly_plan_items"
  on public.weekly_plan_items for all
  using (auth.role() = 'authenticated' and public.is_allowed_editor())
  with check (auth.role() = 'authenticated' and public.is_allowed_editor());

drop policy if exists "Editors manage recipe_ratings" on public.recipe_ratings;
create policy "Editors manage recipe_ratings"
  on public.recipe_ratings for all
  using (auth.role() = 'authenticated' and public.is_allowed_editor())
  with check (auth.role() = 'authenticated' and public.is_allowed_editor());

drop policy if exists "Editors manage pantry_items" on public.pantry_items;
create policy "Editors manage pantry_items"
  on public.pantry_items for all
  using (auth.role() = 'authenticated' and public.is_allowed_editor())
  with check (auth.role() = 'authenticated' and public.is_allowed_editor());

drop policy if exists "Editors manage grocery_lists" on public.grocery_lists;
create policy "Editors manage grocery_lists"
  on public.grocery_lists for all
  using (auth.role() = 'authenticated' and public.is_allowed_editor())
  with check (auth.role() = 'authenticated' and public.is_allowed_editor());
