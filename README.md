# Quizzzz

A real-time quiz competition app. A host builds a quiz, opens a lobby with a 6-character join code, and players join from
their phones without an account. Questions run on a timer, answers are scored on the server, and a live leaderboard and
final ranking follow. Results export to CSV and Excel.

**Roles:** Super Admin, Quiz Creator (host), and anonymous Participant.
**Design target:** about 100 concurrent players on free tiers. Larger numbers are not claimed until load-tested.

## Features
- Quiz builder: draft/publish, multiple-choice questions with points and a time limit per question.
- Lobby with join code and link, live player list, remove player, cancel.
- Live engine: server-timed questions, auto-advance after each reveal, pause/resume, close early, end quiz.
- Answers can never be changed or submitted twice; the correct answer is only sent after a question closes.
- Leaderboard after every question; each player sees their own rank. Ties share a rank.
- Final results screen, per-question stats, CSV and Excel export, list of past sessions.
- Super Admin area: platform stats, suspend/promote users, archive quizzes, audit log.
- Dark/light theme, mobile-first player screens.

## Tech stack
Next.js 15 (App Router, Turbopack) - TypeScript - Tailwind - Zod - React Hook Form
Supabase (Postgres, Auth, Row Level Security) - Upstash Redis - Upstash QStash - Ably - Vercel

## Run it locally

Requirements: Node 20+, a Supabase project, an Upstash Redis database, an Upstash QStash account, an Ably app.

```
npm install
copy .env.example .env.local      # then fill in the values (see below)
npm run dev                       # http://localhost:3000
```

### Environment variables (`.env.local`)
| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_APP_URL` | App URL, `http://localhost:3000` locally |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase API (browser-safe) |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase secret key (server only) |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Redis |
| `QSTASH_URL`, `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` | Delayed jobs. `QSTASH_URL` = `https://qstash-us-east-1.upstash.io` for the US region, empty for EU |
| `ABLY_API_KEY` | Ably key (`appId.keyId:secret`) |

Never put a secret in a `NEXT_PUBLIC_` variable, and never commit `.env.local`.

### Database
In the Supabase SQL editor, run every file in `supabase/migrations/` **in filename order** (all six). Details and the schema
notes are in `supabase/README.md`.

Make yourself Super Admin (after signing up):
```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
```

## Using it
1. Sign up, create a quiz, add questions, publish it.
2. Open the quiz and press **Host live**. Share the code or join link.
3. Players open `/join`, enter the code and a name.
4. Press **Start quiz**. Questions advance automatically after each answer reveal; you can pause, close early or end.
5. When it finishes, view the ranking and download CSV or Excel. Past sessions are under **Dashboard > Your sessions**.

Note: automatic advancing is driven by the host's browser tab, so keep it open during the quiz.

## Scripts
| Command | What it does |
|---|---|
| `npm run dev` | Dev server (also copies the Ably browser bundle) |
| `npm run build` / `npm start` | Production build (Turbopack) / run it |
| `npm run typecheck` | TypeScript check |
| `npm run lint` | ESLint |
| `npm test` | Unit tests (Vitest, no network) |
| `npm run test:integration` | Database tests against the Supabase project in `.env.local` (creates and deletes its own test user) |
| `npm run test:e2e` | Playwright browser test: host + 2 players, full quiz, export, access control (needs `npx playwright install chromium` once) |
| `npm run loadtest -- --code ABC234 --players 100` | Simulates players against a running server and prints latency and error stats |

## Load testing
Open a lobby, run the script, then press **Start quiz**:
```
npm run loadtest -- --url http://localhost:3000 --code ABC234 --players 20
```
Start small (20), then 100. Against a deployed URL add `--join-seconds 120` because all bots share one IP. Only claim a
player count after a clean run at that count, and check Upstash and Ably usage afterwards.

## Project layout
```
src/app/                 pages and API routes (join, answer, sync, standing, export, QStash callback)
src/components/          UI (session/, quiz/, admin/, ui/)
src/server/services/     business logic (quiz, session, engine, answer, standings, export, admin)
src/server/redis|realtime|jobs|auth|db/   infrastructure adapters
src/lib/                 shared types, validation, hooks
supabase/migrations/     SQL schema, RLS and functions
scripts/                 Ably bundle copy, load test
tests/unit/              unit tests
```

## Security model in short
- Row Level Security on every table; hosts see only their own data. Participants never read tables directly; they use
  server routes with an httpOnly cookie (only a hash is stored).
- Correct answers live in a separate table and in Redis; they are never sent to players before a question closes.
- Join and answer endpoints are rate limited (the limiter fails closed). QStash callbacks are signature-verified.
- Admin actions are re-checked on the server and written to an audit log.
- Spreadsheet exports neutralise formula-injection in player names.

## Documentation
- `DEPLOYMENT.md` - deploy to Vercel on free tiers, env vars, Supabase settings, checklists, troubleshooting.
- `PROGRESS.md` - project status, design decisions, known gaps and next steps.
- `supabase/README.md` - migrations and schema notes.

## Status
Core quiz flow works end to end locally. Exports, the sessions list, the admin area and the load-test script are written but not
yet tested in a browser. Unit, integration and end-to-end tests pass. Nothing has been deployed yet. See `PROGRESS.md`.
