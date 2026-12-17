# TurnRiver Optional Cloud Sync Setup (Supabase)

TurnRiver is **local-first by default** — players never need an account, and all progress + hand archives live in `localStorage` and IndexedDB (`TurnRiverHandArchiveDB`).

When you want to enable optional cross-device sync for a deployment (local dev or GitHub Pages), connect a free Supabase project in 3 steps:

## 1. Apply the Postgres + RLS Schema

1. Create a Supabase project (free tier is plenty).
2. Open **SQL Editor** in Supabase and run [`supabase/migrations/20261217_turnriver_cloud_sync.sql`](../supabase/migrations/20261217_turnriver_cloud_sync.sql).
   - Creates `public.club_profiles` (one JSONB snapshot row per user for `turnriver_club_v1`).
   - Creates `public.hand_archive_batches` (chunked JSONB batches of up to 100 `ArchivedHandRecord` v1 hands per row, partitioned by UTC month).
   - Enables strict Row-Level Security (`auth.uid() = user_id`) and revokes `anon` table access.

## 2. Configure Auth Redirect URLs

In **Supabase Dashboard → Authentication → URL Configuration**:
- Set **Site URL** to your deployment URL (e.g. `https://<user>.github.io/TurnRiver/`).
- Add both local and production URLs to **Redirect URLs**:
  - `http://localhost:3000/**`
  - `https://<user>.github.io/TurnRiver/**`

Email + Password and Magic Link sign-in work out of the box with Supabase Auth.

## 3. Provide Client Environment Variables

The Supabase publishable key (`sb_publishable_...`, or legacy `anon` key) is a client key protected by Postgres Row-Level Security. Never place a `service_role` or secret key in any `VITE_*` variable.

- **Local development:** copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (or legacy `VITE_SUPABASE_ANON_KEY`).
- **GitHub Pages:** in your repository **Settings → Secrets and variables → Actions → Variables**, define:
  - `VITE_SUPABASE_URL`
  - `VITE_SUPABASE_PUBLISHABLE_KEY` (recommended; legacy `VITE_SUPABASE_ANON_KEY` is also accepted)

`.github/workflows/deploy-pages.yml` automatically forwards these variables into `npm run build`. When unset, TurnRiver stays cleanly in local-only mode and skips loading the `@supabase/supabase-js` chunk entirely.
