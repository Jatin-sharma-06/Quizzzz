# Deploying Quizzzz (Vercel Free Tier)

Target: ~100 concurrent players on free tiers.  
Hosting: **Vercel Hobby** (Node 22). Services: Supabase (Postgres + Auth), Upstash Redis, Upstash QStash, Ably, and optional Gmail SMTP / Resend.

> Vercel's Hobby plan is for **non-commercial** use. For paid events or business use, choose Vercel Pro.

---

## 0. Before You Start
1. Confirm `.env.local` is **not** committed (`.gitignore` excludes it).
2. Confirm **all 11 migrations** in `supabase/migrations/` have been run in **Supabase Dashboard → SQL Editor** in filename order (including `20260101000010_forms_and_polls.sql` and `20260101000011_forms_grants.sql`). See [supabase/README.md](supabase/README.md).
3. Run locally once and verify all checks pass:
   ```bash
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```
   *(If a local dev server is running, use `NEXT_DIST_DIR=.next-verify npm run build` so `.next` is not overwritten.)*

---

## 1. Create / Connect the Vercel Project
1. Go to **vercel.com/new → Import Git Repository** and select your GitHub repo (`main` branch).
2. Framework preset: **Next.js** (auto-detected). Build command is `npm run build` (`next build`, Node `22.x` from `package.json` `engines.node`).
3. **Function Region** (*Project Settings → Functions → Function Region*): pick the region **closest to your Supabase project** to minimize query latency.
4. Make sure **Deployment Protection → Vercel Authentication** is **Disabled** for production so guests, mobile users, QStash webhooks, and email verification callbacks aren't blocked with `401`.

---

## 2. Environment Variables
Go to **Vercel → Project Settings → Environment Variables** and add these for **Production** (no quotes around values):

| Variable | Where to get it | Notes |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | Your live URL, e.g. `https://quizzzzup.vercel.app` | **No trailing slash.** Must be `https://`. |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API | Browser-safe |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Same page (anon / publishable key) | Browser-safe (protected by RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | Same page (`service_role` / secret key) | **Secret**, server only |
| `UPSTASH_REDIS_REST_URL` | Upstash Redis → REST API | No quotes |
| `UPSTASH_REDIS_REST_TOKEN` | Same page | **Secret** |
| `QSTASH_URL` | `https://qstash-us-east-1.upstash.io` (US) or empty (EU) | Must match your QStash region |
| `QSTASH_TOKEN` | Upstash QStash → Details | **Secret** |
| `QSTASH_CURRENT_SIGNING_KEY` | Same page | **Secret** |
| `QSTASH_NEXT_SIGNING_KEY` | Same page | **Secret** |
| `ABLY_API_KEY` | Ably → API Keys | **Secret** (`appId.keyId:secret`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | e.g. `smtp.gmail.com`, `465`, Gmail address, 16-char App Password | Optional; takes priority over Resend |
| `RESEND_API_KEY` | Resend dashboard | Optional (used only if SMTP is unset and domain is verified) |
| `EMAIL_FROM` | e.g. `Quizzzz <you@gmail.com>` | Do not use an unverified domain |

Click **Deploy** (after changing any `NEXT_PUBLIC_*` variable, always **Redeploy** because those values are embedded at build time).

---

## 3. Update Supabase Auth URLs
In **Supabase Dashboard → Authentication → URL Configuration**:
- **Site URL:** `https://<your-app>.vercel.app`
- **Redirect URLs:** Add `https://<your-app>.vercel.app/auth/callback` (and `https://<your-app>.vercel.app/**`), keeping `http://localhost:3000/auth/callback` for local development.

Make yourself Super Admin (after signing up once):
```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
```

---

## 4. Register the Hourly QStash Job (Expiry + Supabase Keep-Alive)
Supabase Free-tier projects pause after **7 days of inactivity**. Registering the built-in hourly QStash cron **both** expires stale sessions older than 24h **and** keeps your database active:

```powershell
$env:NEXT_PUBLIC_APP_URL="https://<your-app>.vercel.app"
npm run schedule:expiry
```

Safe to re-run — if the schedule already exists, it prints the existing schedule ID.

---

## 5. Production Smoke Test Checklist
- [ ] `GET https://<your-app>.vercel.app/api/health` returns `200` with `{ "ok": true, "supabase": "ok", "redis": "ok" }`.
- [ ] Home page (`/`) and `/login` load; dark/light toggle works.
- [ ] Sign up, confirm email link opens your **production** URL, sign in.
- [ ] Create a quiz with 3 questions, publish it, press **Host live** (lobby shows **Live**).
- [ ] On a phone (mobile data), open `/join`, enter the code and name, play through reveal/leaderboard/final results, download CSV & Excel.
- [ ] Create a **Quick Poll** under `/forms/new`, click **Save & Publish**, open `/f/<code>` in an incognito browser, vote, verify results bar and CSV/Excel export under `/forms/[id]/results`.
- [ ] `/mymamji` opens for admin and redirects non-admin accounts.

---

## 6. Quick Troubleshooting
- **`504 Gateway Timeout` on login/pages:** Check `GET /api/health`. If `supabase` is not `"ok"`, restore your paused project in Supabase Dashboard.
- **`401 Protected by Vercel Authentication`:** Disable **Deployment Protection → Vercel Authentication** in Vercel Project Settings.
- **`403 permission denied for table forms`:** Run `supabase/migrations/20260101000011_forms_grants.sql` in Supabase SQL Editor.
- **`535-5.7.8 Username and Password not accepted` (Gmail SMTP):** Generate a 16-character **Google App Password** (with 2-Step Verification on) for the exact account in `SMTP_USER`.
- **Reset/signup email links open `localhost`:** Update `NEXT_PUBLIC_APP_URL` in Vercel (and redeploy) plus **Supabase → Authentication → URL Configuration → Site URL**.
