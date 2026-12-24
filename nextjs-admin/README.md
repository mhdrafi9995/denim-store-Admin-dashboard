# Denim Store Kochi — Next.js Admin Dashboard

Separate **Next.js 15 (App Router + TypeScript + `@supabase/ssr`)** version of the Denim Store Kochi Admin Dashboard, connected to the exact same Supabase `public."Table"` and `public.profiles` Admin RLS setup.

Your original plain HTML/CSS/JS version in the parent folder (`D:\denim store admin\`) is **completely untouched**.

## Run Locally
1. Install **Node.js LTS** (https://nodejs.org/) if not installed yet.
2. Open a terminal inside `nextjs-admin/`:
   ```bash
   cd "D:\denim store admin\nextjs-admin"
   npm install
   npm run dev
   ```
3. Open **http://localhost:3000** (automatically redirects to `/login` when signed out, `/dashboard` when signed in as verified Admin).

## Environment Variables (`.env.local`)
Already configured (gitignored) with your **public** Supabase URL & Publishable Key only — never add `service_role` or `sb_secret_` keys:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_PRODUCTS_TABLE=Table`
- `NEXT_PUBLIC_LOW_STOCK_THRESHOLD=300`

## Deploy to Vercel
1. Push this repo to GitHub.
2. Import the repository in **Vercel** and set **Root Directory** to `nextjs-admin`.
3. Add the same 4 `NEXT_PUBLIC_*` environment variables in Vercel Project Settings → Environment Variables.
4. Click **Deploy**.
