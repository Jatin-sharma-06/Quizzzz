# Quizzzz

A real-time multiplayer quiz competition app **and** Google-Forms-style **Forms & Polls** platform. A host can run live, server-timed quizzes with a 6-character join code **or** publish shareable voting polls and survey forms (`/f/[code]`) with instant result bars and CSV/Excel exports.

**Roles:** Super Admin, Quiz Creator (host), Signed-in Participant (saved history), and Guest Participant (no account needed).  
**Design target:** ~100 concurrent players on free tiers. Larger numbers should only be claimed after load-testing.

## Features
- **Quiz Builder:** Draft/publish, multiple-choice questions (2–6 options) with points, time limits, and explanations. Hosted quizzes are locked at the database level to protect recorded answers.
- **Live Lobby & Engine:** 6-character join code and link, live player list, remove player, cancel, server-timed rounds, auto-advance after reveal, pause/resume, close early, end quiz.
- **Fair Scoring & Resilience:** One locked answer per player per question; correct answers stay isolated in `question_answer_keys` + Redis until closed. Realtime updates via **Ably** with jittered `/api/sync` fallback polling.
- **Leaderboards & History:** Live standings after each question, per-player rank, shared ranks for ties, final results with retry UX, CSV/Excel exports, and saved `/history` + `/profile` for signed-in players.
- **Forms & Polls (`/forms`, `/f/[code]`):** Quick voting polls and multi-question surveys supporting Radio buttons, Checkboxes, Picklist/Dropdown, Short text, Rich/Long text, and 1–5 Star Rating. Includes duplicate-vote prevention (`httpOnly` SHA-256 cookie + user ID), auto-close deadlines (local timezone safe), live result bars, and CSV/Excel exports.
- **Business Email System:** Custom HTML email templates ([supabase/templates/](supabase/templates/README.md)) and server-side email delivery via **Gmail SMTP** (`nodemailer`) or **Resend**, with automatic fallback to Supabase Auth.
- **Super Admin (`/mymamji`):** Platform stats, suspend/promote users, archive quizzes, and audit log.
- **Modern UI/UX:** `Urbanist` + `JetBrains Mono` design system, dark/light themes, keyboard shortcuts (`1–6` / `A–F`), and accessible mobile-first controls.

## Tech Stack
- **Frontend:** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, React Hook Form, Zod
- **Backend & Data:** Supabase (Postgres, Auth, Row Level Security), Upstash Redis, Upstash QStash, Ably
- **Email & Exports:** Nodemailer (Gmail SMTP) / Resend HTTP API, ExcelJS
- **Hosting & Testing:** Vercel, Vitest, Playwright

## Local Setup (Step by Step)

### Prerequisites
- **Node.js 22+** (`"engines": { "node": "22.x" }` in `package.json`)
- A **Supabase** project (free tier works)
- An **Upstash Redis** database
- An **Upstash QStash** account
- An **Ably** app
- *(Optional)* Gmail App Password (for custom business emails via SMTP) or a **Resend** API key

### 1. Install dependencies & configure environment
```bash
npm install
copy .env.example .env.local      # macOS/Linux: cp .env.example .env.local
```
Fill in `.env.local` using the table below, then start the dev server:
```bash
npm run dev                       # http://localhost:3000
```

### 2. Environment variables (`.env.local`)
| Variable | Scope | Purpose |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | Public | App URL (`http://localhost:3000` locally; `https://...` in production, no trailing slash) |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Supabase publishable/anon key (safe for browser; guarded by RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server only** | Supabase secret key (bypasses RLS) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | **Server only** | Upstash Redis REST credentials |
| `QSTASH_URL` | **Server only** | `https://qstash-us-east-1.upstash.io` for US region; leave empty for EU |
| `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` | **Server only** | Upstash QStash token & webhook signature keys |
| `ABLY_API_KEY` | **Server only** | Ably API key (`appId.keyId:secret`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | **Server only** | Optional SMTP mailer (e.g. `smtp.gmail.com:465` + Google App Password; takes priority over Resend) |
| `RESEND_API_KEY` | **Server only** | Optional Resend key (used if SMTP is unset) |
| `EMAIL_FROM` | Server config | Sender header, e.g. `Quizzzz <you@gmail.com>` |

> Never put a secret in a `NEXT_PUBLIC_` variable, and never commit `.env.local`.

### 3. Apply database migrations
In **Supabase Dashboard → SQL Editor**, run **all 11 files** in `supabase/migrations/` **in filename order** (`20260101000001_...` through `20260101000011_forms_grants.sql`). See [supabase/README.md](supabase/README.md) for details.

### 4. Make yourself Super Admin (after signing up)
```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
```

## Using Quizzzz
### Live Quizzes
1. Sign up (or sign in), open **Dashboard → Your quizzes**, create a quiz, add questions, and publish.
2. Press **Host live** to open a lobby with a 6-character code and join link.
3. Players enter the code right on `/` or `/join` (signed in or as a guest).
4. Press **Start quiz**. Questions run on server time with automatic reveal and advance.
5. View final standings, per-question stats, and download **CSV / Excel**. Past sessions live under **Dashboard → Your sessions**; signed-in players view past games under `/history`.

### Forms & Polls
1. Go to **Dashboard → Forms & Polls** (`/forms`) and click **New form or poll**.
2. Choose **Quick Poll** (add question + options right away) or **Survey / Form**.
3. Edit questions (Radio, Checkboxes, Picklist, Short text, Rich/Long text, 1–5 Rating), rules (Require sign-in, Allow multiple responses, Show results after voting, optional auto-close deadline), and press **Save & Publish**.
4. Share the generated `https://<your-domain>/f/<CODE>` link. View results and export **CSV / Excel** under `/forms/[id]/results`.

## Scripts
| Command | What it does |
|---|---|
| `npm run dev` | Local dev server with Turbopack (also copies the Ably browser bundle) |
| `npm run build` / `npm start` | Stable production build (`next build`) / start server |
| `npm run typecheck` | TypeScript check (`tsc --noEmit`) |
| `npm run lint` | ESLint (`next lint`) |
| `npm test` | Offline unit tests (`Vitest`, 38 tests across 4 files) |
| `npm run test:integration` | Integration tests against Supabase in `.env.local` (**warning:** mutates/expires old sessions — use a test DB only) |
| `npm run test:e2e` | Playwright browser E2E test (`npx playwright install chromium` once) |
| `npm run schedule:expiry` | One-time QStash setup: registers hourly `expire-sessions` cron (also keeps free-tier Supabase awake) |
| `npm run loadtest -- --code ABC234 --players 100` | Simulates N concurrent players against a running server |

## Health & Monitoring
- **`GET /api/health`** returns `200` (`{ ok: true, supabase: "ok", redis: "ok" }`) or `503` when Supabase or Redis is degraded/paused (`Cache-Control: no-store`, no secrets leaked).

## Project Layout
```text
src/app/                 App Router pages and API routes
  api/auth/              Server-side login, signup, forgot-password routes
  api/forms/[id]/        Form submit and CSV/Excel export routes
  api/health/            Public secret-free Supabase + Redis health probe
  api/internal/          Signature-verified QStash webhooks (close-question, expire-sessions)
  api/                   Quiz routes (join, answer, sync, standing, ably-token, session export)
  f/[code]/              Public voting/form response page
  forms/                 Host Forms & Polls manager, builder, and results
  play/[code]/           Live participant quiz screen
  quizzes/, sessions/    Host quiz builder and live session controls
  history/, profile/     Signed-in player history and profile settings
  mymamji/               Super Admin panel
src/components/          UI (ui/, layout/, auth/, quiz/, session/, forms/, admin/)
src/server/services/     Business logic (quiz, session, engine, answer, standings, export, form, admin, expiry)
src/server/email/        HTML-escaped business email builder + SMTP/Resend mailer
src/server/redis|realtime|jobs|auth|db/   Infrastructure adapters
src/lib/                 Shared types, Zod validation, realtime hooks
supabase/migrations/     Ordered SQL migrations (01–11: schema, RLS, RPCs, Forms & Polls, grants)
supabase/templates/      Supabase Auth HTML email templates
scripts/                 Ably bundle copy, load test, QStash expiry scheduler
tests/unit/              Offline unit tests
```

## Security Model
- **Row Level Security (RLS)** on every table; `anon` has zero direct table access. Participants and public voters go through validated, rate-limited server routes/RPCs (`httpOnly` SHA-256-hashed cookies).
- **Platform-gated IP rate limiting** (`clientIp()`) and strict `isSameOrigin()` checks on state-changing routes; `resolveAppOrigin()` uses only platform-trusted env vars to prevent host-header poisoning.
- **Answer isolation:** Correct answers live in `question_answer_keys` + Redis and are never sent to clients before a question closes.
- **Safe exports & emails:** CSV exports neutralize formula injection; email templates escape all dynamic HTML and restrict links to `http(s)`.
- **QStash verification:** Internal webhooks verify raw-body QStash signatures and return `500` on RPC error so QStash retries.

## Documentation
- [DEPLOYMENT.md](DEPLOYMENT.md) — Production deployment on Vercel, env vars, Supabase redirect URLs, QStash keep-alive, troubleshooting.
- [supabase/README.md](supabase/README.md) — Migrations overview (01–11), Super Admin setup, schema notes.
- [supabase/templates/README.md](supabase/templates/README.md) — Optional Supabase Dashboard email template setup.
- [PROGRESS.md](PROGRESS.md) — Historical notes and decisions.
