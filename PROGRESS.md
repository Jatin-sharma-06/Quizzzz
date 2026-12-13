# Quizzzz - Progress Notes

Real-time quiz competition app. Roles: Super Admin, Quiz Creator/Host, anonymous Participant.
Target: **100 concurrent players, $0 cost** (free tiers). **1,000 players is NOT claimed** until it has passed a load test.

Setup and usage: `README.md`. Deployment: `DEPLOYMENT.md`. Schema notes: `supabase/README.md`.
Original architecture plan: `C:\Users\Jatin Sharma\.claude\plans\pasted-content-id-3b62-project-luminous-quokka.md`

## Stack
Next.js 15 (App Router) + TypeScript + Tailwind 3 + shadcn-style components + Lucide, React Hook Form + Zod,
Supabase (Postgres + Auth), Upstash Redis, Ably (realtime), Upstash QStash (delayed jobs on serverless), Vercel hosting.
Later option for ~1,000 players: self-host Node + Redis + Postgres on one AWS EC2 instance (realtime/redis sit behind
`src/server/realtime` and `src/server/redis`, so business logic would not change). Not needed yet.

## Phase status
| Phase | Status |
|---|---|
| 1 Architecture/plan | Done |
| 2 Project setup + auth | Done, verified by user |
| 3 Database + RLS | Done. Migrations 1-3 applied by user |
| 4 Quiz builder | Done, verified by user (created + published a quiz) |
| 5 Sessions, join codes, lobby | Done, verified by user (live player list works) |
| 6 Live quiz engine | Done, verified by user: start, answers, timed reveal, leaderboard, auto-advance, final results. Pause/resume and "close now" were only partly exercised. |
| 7 Results, export, session list | CSV/Excel export verified by user. `/sessions` list and per-question stats not yet confirmed |
| 8 Super Admin | Code done, NOT yet tested in a browser. Needs the admin SQL below |
| 9 Tests | 15 unit + 9 integration (real DB) + 3 e2e (Playwright, real browsers + real services) all pass. Load test PASSED locally with 100 bots (production build, localhost): 0 failures; answer p50 221ms / p95 292ms; join p95 523ms. |
| 10 Deployment guide | `DEPLOYMENT.md` written. Not yet followed end to end. Nothing deployed |

## How the live quiz works (design)
- **Time model:** a question is OPEN until its deadline, still accepts answers for 500 ms after (network grace), then is
  CLOSED. "Closed" is derived from time, never stored. Closing early moves the deadline back; pausing freezes the remaining time.
- **Reveal exactly once:** several closers race (QStash job, host browser, player `/api/sync` fallback). A Redis `SET NX`
  marker makes sure the reveal is broadcast once.
- **Auto-advance:** after a reveal the answer + leaderboard stay for `REVEAL_MS` (8 s, `src/lib/types/live.ts`), then the host
  browser starts the next question (or finishes after the last). The request names the question it advances from, so stale
  timers/double clicks cannot skip one. Pause stops it. Needs the host tab open (no server-side advance yet).
- **Answer key** lives only in Redis (`s:{id}:cur`), rebuilt from Postgres if lost. Correctness is sent only at close.
- **Scoring/ranking:** flat question points for a correct answer; ranking = score desc, correct desc, total time on correct
  answers asc, time of last correct answer asc. Exact ties share a rank (SQL `RANK()`).
- **Leaderboard:** `session_standings()` runs once per closed question; result cached in Redis (top 10 JSON + hash of each
  player's own "rank,score,correct"). Players read their own line via `POST /api/standing` (only for CLOSED questions).
  Final ranking comes from `quiz_results` (written by `finalize_session_results()` when the quiz ends).
- **Participants** are anonymous: httpOnly cookie `qz_p` (SHA-256 hash stored). They never touch tables; all their access is
  server code with the service-role key. Join is rate limited (15/min per IP, 6/min per IP+code; fails closed).
- **Realtime:** server publishes only; participants get subscribe+presence-only Ably tokens; role decided server-side in
  `/api/ably-token`. DB stays the source of truth; realtime is best-effort with sync fallbacks and a resync after reconnect.
- **Ably v3 packages are required:** the account uses MAU pricing and rejects the old `ably` v2 package (error 40168). Server:
  `@ably/pubsub-server`. Browser: `@ably/pubsub-device` prebuilt bundle served from `public/vendor` (copied by
  `scripts/copy-ably.mjs` on postinstall/predev/prebuild), NOT bundled by Next (it breaks Ably: "'super' keyword unexpected here").
  `npm run build` uses `--turbopack` for the same reason.
- QStash is skipped when `NEXT_PUBLIC_APP_URL` is localhost (it cannot reach it); the host/player fallbacks close questions in
  local dev. The QStash path itself is untested until deployed on a public URL.

## Key files
- Pages: `/` landing, auth pages, `/dashboard`, `/quizzes*` (list, new, editor, preview), `/sessions` (list), `/sessions/[id]`
  (lobby, live host controls, final results), `/join`, `/play/[code]`, `/mymamji`, `/mymamji/{users,quizzes,audit}`.
- API routes: `ably-token`, `join` (JSON join for load tests), `answer`, `sync`, `standing`, `sessions/[id]/export`,
  `internal/close-question` (QStash-signed).
- Services (`src/server/services/`): quiz, session, participant, engine (live state machine), answer, standings, export, admin.
- Redis: `src/server/redis/{client,rate-limit,keys}.ts`. Realtime: `src/server/realtime/ably.ts`. Jobs: `src/server/jobs/qstash.ts`.
- Migrations (`supabase/migrations/`): 1 schema, 2 RLS, 3 `finalize_session_results`, 4 question RPCs, 5 `join_session` /
  `remove_participant`, 6 `session_standings`, 7 `hosted_quiz_lock`, 8 `leave_and_expire`, 9 `participant_user_history`. **All 9 must be applied** (SQL editor, in order).
- Scripts: `scripts/copy-ably.mjs`, `scripts/loadtest.mjs`.
- Tests: `tests/unit/` (quiz + session validation).

## Key design decisions
- Correct answers live in `question_answer_keys`, never exposed to participants.
- Questions of a quiz that has had any session are LOCKED (editing options would cascade-delete recorded answers).
- Deleting a quiz cascades to sessions/results; blocked while a session is active.
- Admin mutations re-check the admin role on the server and write `audit_logs`; admins cannot change their own role/status.
  Suspended users cannot create sessions.
- Spreadsheet exports neutralise player names starting with `= + - @` (formula injection).

## User setup state
- Supabase, Redis, QStash (US region, `QSTASH_URL` set), Ably keys are in `.env.local` and were verified working (2026-11-27).
  `RESEND_API_KEY` empty (not needed). Restart `npm run dev` after env edits.
- Redirect URL `http://localhost:3000/auth/callback` is set in Supabase auth.
- The QStash token was printed once in a terminal: rotate it before deploying.
- Super Admin promotion (not confirmed done): `update public.profiles set role = 'admin' where email = 'YOUR_EMAIL';`

## Next steps
1. User tests still open: `/sessions` list, per-question stats, `/mymamji`. (CSV/Excel export confirmed working.)
2. Run `npm run loadtest -- --code XXXXXX --players 20`, then 100; review the table. Check Upstash/Ably usage afterwards.
3. (Done) integration + e2e tests. Possible additions: e2e for pause/resume, close-now, remove player, admin suspend flow.
4. Follow `DEPLOYMENT.md`; verify QStash closes questions with the host tab closed; load test the deployed URL.

## Known gaps
- Auto-advance runs in the host's browser: closing the host tab pauses progress until it is reopened.
- Each answer is its own insert plus a participant lookup (fine for 100 players; batching is the scale-up step).
- No quiz duplicate button; no cover/question image upload.
- Only mobile-width layout checked informally; no accessibility audit yet.
- The Ably free plan has a connection cap and Upstash Redis a command quota; both must be checked under load.
- `next lint` is deprecated in Next 16; fine on 15.

## Commands
`npm run dev` | `npm run build` | `npm run typecheck` | `npm test` (unit) | `npm run test:integration` | `npm run test:e2e` | `npx next lint` | `npm run loadtest -- --code XXXXXX --players N`

## History of notable problems (so they are not repeated)
- Webpack build fails on Ably (`'super' keyword`) -> use Turbopack build and the static Ably bundle.
- A `.next` folder shared by a running dev server and a build breaks both -> `NEXT_DIST_DIR=.next-verify npm run build`.
- QStash 401 came from a placeholder signing key left in `.env.local`.
- "Failed to compute standings" = migration 6 not applied (then `notify pgrst, 'reload schema';`).

## Load test result (2026-11-27)
- 100 bots, 3 questions, local production build (`next start`), real Supabase/Redis/Ably accounts: join 100/100, answers 300/300 ok, 0 failed. answer p95 292ms, sync p95 542ms, standing p95 628ms.
- Caveats: bots do not open Ably connections (realtime fan-out to 100 browsers untested); localhost has no internet latency to the app; dev mode is far slower (~300ms per request overhead), so always load test a production build. Still to do: run against the deployed URL.
- Bug found by the load test and fixed: host lobby missed players who joined before its realtime connection was ready (97/100 shown). Lobby now resyncs from the DB on connect and every 8s.
- Added: Redis identity cache for participants (120s, cleared on removal).
