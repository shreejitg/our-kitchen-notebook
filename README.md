# Our Kitchen Notebook

A clean, responsive recipe website for viewing, scaling, cooking, and editing tried recipes synced one-way from your Google Doc (`Automation` tab).

## Features
- **Editorial Cookbook Design:** `Newsreader` serif display typography + `Inter` sans-serif body, generous side margins, and a **Light / Dark mode toggle**.
- **Public Read-Only, Allowlisted Editing:** Anyone with the link can browse, search, scale portions, and check off ingredients & steps. Editing, deleting, and manual syncing require **Supabase Auth** (`Continue with Google` or `Sign in with Email` via Magic Link / Password) restricted to your email allowlist and enforced in Postgres **Row-Level Security (RLS)**.
- **Live Portion Switcher & Interactive Checklists:** Step servings up/down or use `0.5× / 1× / 1.5× / 2×` presets with smart Unicode fractions (`¼`, `⅓`, `½`, `¾`). Tap any ingredient or preparation step to check it off (persisted locally in `localStorage`).
- **One-Way Sunday Google Doc Sync:** `POST /api/recipes/sync` parses the `Recipes` table (dynamically mapping columns around the blank spacer column), keeps only rows where `Tried?` is checked (`[x]`), extracts base ingredients & instructions from recipe websites (JSON-LD + Gemini) and YouTube videos (Gemini `@google/genai`), highlights your personal `Notes`, and syncs `## General tips`.
- **MCP-Ready Service Layer:** All mutating routes (`PATCH /api/recipes/[id]`, `DELETE /api/recipes/[id]`) operate on immutable UUIDs (`id`) rather than mutable slugs, enforcing a safe 2-step search-then-mutate workflow. Domain logic lives cleanly in `src/lib/recipes/service.ts`.

---

## Quick Start (Local Development)

```bash
npm install
npm run dev
```

Without `.env.local` configured, the app runs in **Preview Mode** using sample recipes from your doc so you can explore the full UI immediately.

---

## Setup Checklist (Supabase + Vercel + Apps Script)

### 1. Supabase Database & RLS
1. Open your Supabase project → **SQL Editor**.
2. Run [`supabase/migrations/001_init.sql`](supabase/migrations/001_init.sql).
3. Add your & your wife's emails to `public.allowed_editors`:
   ```sql
   insert into public.allowed_editors (email, label) values
     ('you@gmail.com', 'Owner'),
     ('wife@gmail.com', 'Partner')
   on conflict (email) do nothing;
   ```
4. *(Optional)* Run [`supabase/seed.sql`](supabase/seed.sql) to preload 3 sample tried recipes + general tips.

### 2. Supabase Auth (Google + Email Allowlist)
1. Go to **Authentication → Sign In / Providers**:
   - Enable **Google** (add your Google OAuth Client ID & Secret).
   - Enable **Email** (supports both Magic Link and Email + Password).
2. Go to **Authentication → URL Configuration**:
   - Add your local URL (`http://localhost:3000/auth/callback`) and Vercel production URL (`https://<your-app>.vercel.app/auth/callback`) to **Redirect URLs**.
3. Go to **Authentication → Users** and invite/create only your & your wife's email addresses (so `shouldCreateUser: false` Magic Link and Password logins work immediately).
4. Disable **Allow new users to sign up** under **Authentication → Sign In / Providers → Email** if you want to strictly lock account creation to invited users.

### 3. Environment Variables (`.env.local` & Vercel)
Copy `.env.example` to `.env.local` (and add the same variables in Vercel Project Settings):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Use that output for `SYNC_API_KEY`.

### 4. Sunday Google Apps Script Trigger
1. Open [script.google.com](https://script.google.com) → **New project**.
2. Paste [`scripts/google-apps-script/sync.gs`](scripts/google-apps-script/sync.gs).
3. Go to **Project Settings → Script Properties** and add:
   - `APP_URL`: `https://<your-app>.vercel.app` (no trailing slash)
   - `SYNC_API_KEY`: same secret as Vercel
   - `GOOGLE_DOC_ID`: `1GjtnjY8yo2eSSBrSvIeMbs_Fg1-SmbI4Yzwr7MGKoEk`
4. Run `testSyncNow()` once to authorize and verify the sync.
5. Run `setupSundayTrigger()` once to automate weekly Sunday evening syncs.

> **Why Apps Script Markdown Export?** Google's Docs REST API (`documents.get`) does not expose the checked/unchecked state of empty native checkboxes in table cells. Exporting as Markdown (`export?format=md`) preserves `[x]` vs. `[ ]` reliably.

---

## API Reference (2-Step UUID Pattern)

| Method & Path | Auth | Purpose |
| :--- | :--- | :--- |
| `GET /api/recipes?q=&region=` | Public | Search/list recipes (returns immutable `id` + `slug`) |
| `GET /api/recipes/[id]` | Public | Fetch single recipe by UUID |
| `POST /api/recipes` | Session / `SYNC_API_KEY` | Create recipe |
| `PATCH /api/recipes/[id]` | Session / `SYNC_API_KEY` | Update recipe by immutable UUID |
| `DELETE /api/recipes/[id]` | Session / `SYNC_API_KEY` | Delete recipe by immutable UUID |
| `POST /api/recipes/sync` | Session / `SYNC_API_KEY` | One-way sync from Markdown export or JSON array |
| `GET /api/tips` | Public | Fetch synced general kitchen tips |
