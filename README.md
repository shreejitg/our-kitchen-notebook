# Our Kitchen Notebook

A clean, responsive family cookbook and weekly meal-planning workflow powered by **Next.js 15**, **Tailwind CSS v4**, **Supabase (Postgres + Auth + RLS)**, **Gemini (`@google/genai`)**, **GitHub Actions Cron**, and **Gmail SMTP (`nodemailer`)**.

## Features
- **Public Cookbook (`/`)** — Tried & rated recipes with live portion scaling in **both Ingredients AND inline Preparation steps** (`{{qty|unit}}` tokens), interactive tap-to-check checklists (`localStorage`), keyword/ingredient search, Light/Dark mode toggle, and collapsible kitchen tips.
- **Weekly Meal Planner (`/plan`, editors only)** — Rich Friday recommendations (Familiar Match, Adjacent Twist, Nutrition Discovery) tailored to Mounica's temporal taste profile & pregnancy nutrition priorities (high protein, high iron + Vitamin C, fiber, veggies, low sodium/cholesterol), 3-tab add-another flow (Paste Link / Cookbook / Search Ideas), and inline ratings that graduate favorites (`3★+`) into the public Cookbook.
- **Temporal Taste Learning (`/preferences`, editors only)** — Vegetarian + eggs (no meat/fish), paneer preferred. 2+ skips or low ratings sharing an ingredient within 6 weeks trigger a **temporary 6-week cooldown** rather than a permanent ban so shifting cravings can re-open ingredients later.
- **Pantry Staples (`/pantry`, editors only)** — Mobile-first stock tracker pre-seeded with 33 bulk staples + synonym aliases so Sunday groceries skip items you already have.
- **Sunday Groceries (`/groceries`, editors only)** — Consolidates scaled ingredients across chosen meals, filters in-stock Pantry staples (with 1-tap override), emails a clean plain-text list (`[Our Kitchen Notebook] Sunday Instacart Cart - YYYY-MM-DD`) to your Gmail for your existing **Sunday 9:00 AM Gemini Instacart Automation**, and updates `last_ordered_at` when marked ordered.
- **Zero Google Doc Required** — Inline **"+ Add note / update recipe"** on every recipe page merges new modifications directly into canonical ingredients & steps via Gemini.

---

## Phase 2 Setup Checklist (One-Time)

1. **Run Supabase Migrations (`002` + `003`):**
   - Open Supabase → **SQL Editor**, paste [`supabase/migrations/002_weekly_planner_pantry_ratings.sql`](supabase/migrations/002_weekly_planner_pantry_ratings.sql), and click **Run** (includes roles & email notification flags in `public.allowed_editors`). If you already ran `002` earlier, run [`supabase/migrations/003_editor_roles.sql`](supabase/migrations/003_editor_roles.sql).
   - Confirm `mmaddela1005@gmail.com` is added under **Authentication → Users** (or invite her), and added to your Google Cloud OAuth Consent Screen Test Users if in Testing mode.

2. **Create a Google App Password for Email Delivery:**
   - Visit [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords) (requires 2-Step Verification).
   - Create an App Password named `Our Kitchen Notebook` (16 characters).

3. **Add 3 New Vercel Environment Variables & Redeploy:**
   - `GMAIL_USER` = your Gmail sender address (SMTP auth only)
   - `GMAIL_APP_PASSWORD` = *(the 16-char App Password)*
   - `NEXT_PUBLIC_APP_URL` = `https://our-kitchen-notebook.vercel.app`
   - *(Recipients & roles are NOT hardcoded in env vars — manage them anytime on `/preferences` via `public.allowed_editors`!)*

4. **Add 2 GitHub Actions Secrets:**
   - In GitHub repo → **Settings → Secrets and variables → Actions → New repository secret**:
     - `APP_URL` = `https://our-kitchen-notebook.vercel.app`
     - `SYNC_API_KEY` = *(same secret as Vercel)*
   - Test manually anytime from **Actions → Weekly Recipe & Grocery Automation → Run workflow**.

5. **Update Your Existing Sunday 9:00 AM Gemini Instacart Automation Prompt:**
   > *"Search my Gmail for today's email with subject starting with `[Our Kitchen Notebook] Sunday Instacart Cart`. Add every listed item and quantity to my Instacart cart from Narmada Indian Store for me to review."*

---

## Automated Schedule (DST-Safe UTC)
- **Friday `45 20 * * 5`** (`3:45 PM EST / 4:45 PM EDT`) → Generates 3 picks & emails Mounica before 5 PM ET.
- **Sunday `30 12 * * 0`** (`7:30 AM EST / 8:30 AM EDT`) → Consolidates groceries minus Pantry & emails your cart list before your 9 AM ET Gemini Instacart run.
