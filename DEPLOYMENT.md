# Deploying Quizzzz (free tier, step by step)

Target: ~100 concurrent players at $0. Hosting: **Vercel Hobby**. Services you already use locally:
Supabase (database + auth), Upstash Redis, Upstash QStash, Ably.

> Vercel's Hobby plan is for **non-commercial** use. If Quizzzz is used for paid events or a business, use the Pro plan.

Do the steps in order. Total time: about 30 minutes.

---

## 0. Before you start

1. **Rotate any secret that was ever shown in a terminal, chat or screenshot.** The QStash token was printed once during setup, so create a new one (Upstash Console, QStash, Tokens, Reset) and use the new value everywhere below.
2. Confirm `.env.local` is **not** committed. `.gitignore` already excludes it, but check before the first push.
3. Make sure all 9 migrations in `supabase/migrations/` have been run in the Supabase SQL editor, in filename order. The newest ones include `...000006_standings_fn.sql` (leaderboards), `...000007_hosted_quiz_lock.sql` (immutability), `...000008_leave_and_expire.sql` (leave & session expiry), and `...000009_participant_user_history.sql` (signed-in player history).
4. Run locally once and make sure these pass:
   ```
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```

---

## 1. Put the code on GitHub

The project folder is not a git repository yet.

```
cd D:\Quizzzz
git init
git add .
git status        # make sure .env.local is NOT listed
git commit -m "Initial commit"
```

Create an empty **private** repository on GitHub, then:

```
git remote add origin https://github.com/<you>/quizzzz.git
git branch -M main
git push -u origin main
```

---

## 2. Create the Vercel project

1. vercel.com, **Add New... > Project**, import the GitHub repo.
2. Framework preset: **Next.js** (auto-detected). Leave build settings at defaults. `npm run build` is already set up (`next build --turbopack`; the webpack build does not work with Ably).
3. **Region** (Project Settings > Functions > Function Region): pick the region **closest to your Supabase project**. Every answer makes database calls, so a different continent adds latency to every request.
4. Do not deploy yet. Add environment variables first (step 3).

---

## 3. Environment variables

Vercel project > **Settings > Environment Variables**. Add each one for **Production** (and Preview if you want preview deploys to work).

| Variable | Where to get it | Notes |
|---|---|---|
| `NEXT_PUBLIC_APP_URL` | your final URL, e.g. `https://quizzzz.vercel.app` | **No trailing slash.** Must be `https://`. QStash and email links depend on it. |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase > Project Settings > API | |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | same page, "anon public" | safe for the browser |
| `SUPABASE_SERVICE_ROLE_KEY` | same page, "service_role" | **secret**, server only |
| `UPSTASH_REDIS_REST_URL` | Upstash Redis > REST API | |
| `UPSTASH_REDIS_REST_TOKEN` | same | **secret** |
| `QSTASH_URL` | `https://qstash-us-east-1.upstash.io` for the US region; empty for EU | must match the region of your token |
| `QSTASH_TOKEN` | Upstash QStash > Details | **secret** (use the rotated one) |
| `QSTASH_CURRENT_SIGNING_KEY` | same page | **secret** |
| `QSTASH_NEXT_SIGNING_KEY` | same page | **secret** |
| `ABLY_API_KEY` | Ably > your app > API Keys | **secret**, the full `appId.keyId:secret` string |
| `RESEND_API_KEY` | optional | only if you add a mail provider |

Rules:
- Never put a secret in a variable that starts with `NEXT_PUBLIC_`.
- Paste values **without quotes**.
- If you do not know the final URL yet, deploy once, copy the URL Vercel gives you, set `NEXT_PUBLIC_APP_URL`, then **redeploy** (variables are baked in at build time for `NEXT_PUBLIC_*`).

Now click **Deploy**.

After the first deploy (once `NEXT_PUBLIC_APP_URL` is set to your `https://...` URL in `.env.local` or passed inline), run the one-time setup to register the hourly QStash job that auto-ends sessions open longer than 24 hours:

```
npm run schedule:expiry
```

---

## 4. Tell Supabase about the production URL

Without this, sign-up confirmation and password-reset emails link to localhost.

Supabase > **Authentication > URL Configuration**:
- **Site URL**: `https://<your-app>.vercel.app`
- **Redirect URLs**: add `https://<your-app>.vercel.app/auth/callback` (and keep `http://localhost:3000/auth/callback` for local work).

**Email limits:** Supabase's built-in email sender is limited to a few emails per hour. That is fine for testing but will block sign-ups at any scale. Before inviting many hosts, add your own SMTP (Authentication > SMTP Settings) with Resend or similar. Participants never sign up, so only hosts are affected.

Then make yourself Super Admin (replace the email):
```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
```

---

## 5. Check the services against the live URL

Open `https://<your-app>.vercel.app` and go through this list:

- [ ] Home page loads, dark/light toggle works.
- [ ] Sign up, confirm the email (the link must open your **production** URL), sign in.
- [ ] Create a quiz with 3 questions, publish it, press **Host live**.
- [ ] The lobby shows **Live** (not "Connecting...").
- [ ] On a phone (mobile data, not your Wi-Fi), open `/join`, enter the code and a name. The host screen shows the player instantly.
- [ ] Start the quiz. Question appears, answer, reveal, leaderboard, automatic next question, final results.
- [ ] Download CSV and Excel from the final results.
- [ ] `/mymamji` opens for you; a non-admin account gets redirected.

**QStash check (important, it only works on a public URL):** during a question, leave the host tab **closed or in the background** after pressing start and watch a player phone. The reveal should still appear a moment after the timer ends. That is the QStash job closing the question. If it does not, see Troubleshooting.

---

## 6. Run the load test against production

From your own computer:

```
npm run loadtest -- --url https://<your-app>.vercel.app --code ABC234 --players 100 --join-seconds 120
```

Because Vercel sets the real client IP, all bots share **your** IP and hit the join rate limit (15 per minute per IP). That is why `--join-seconds 120` is used. Expect the first run to take a few minutes to join.

Read the table at the end: no 5xx or network errors on `answer`, and answer p95 under 1.5 s is a pass. Only claim a player count after a clean run at that count.

Check usage afterwards (see "Free tier limits").

---

## 7. Custom domain (optional)

Vercel > Settings > Domains > add your domain and follow the DNS instructions. Then:
1. Change `NEXT_PUBLIC_APP_URL` to the new URL and redeploy.
2. Update Supabase Site URL and Redirect URLs.

---

## Free tier limits to watch

These are the limits that matter for a 100-player event. Verify the current numbers on each provider's pricing page, they change.

| Service | What gets used | Where to watch |
|---|---|---|
| Vercel Hobby | function invocations, bandwidth, execution time (default 10 s per request) | Vercel > Usage |
| Supabase Free | database size, egress, auth emails per hour; the project **pauses after about a week of inactivity** | Supabase > Reports |
| Upstash Redis Free | commands per day/month. Every answer, rate-limit check and standing lookup is several commands | Upstash > Redis > Usage |
| Upstash QStash Free | messages per day (1 per question) | Upstash > QStash |
| Ably Free | **concurrent connections and messages per month**. Every player holds one realtime connection | Ably > Stats |

Before a big event: run the load test, then check Redis commands and Ably connections. If Redis or Ably is near its limit, a 100-player event will not fit on free, upgrade that one service for the day.

**Keep Supabase awake:** if no one has used the project for a week it is paused. Open the app (or the Supabase dashboard) before an event, and restore the project if it says "paused".

---

## Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| Build fails on Vercel with `'super' keyword` | The build command was changed to plain `next build`. It must be `npm run build` (Turbopack). |
| Lobby stuck on "Connecting..." | `ABLY_API_KEY` wrong or still the placeholder, or the Ably account needs the v3 SDKs (already used). Check `/api/ably-token` in the browser network tab. |
| Questions never reveal when the host tab is closed | QStash not reaching the app: `NEXT_PUBLIC_APP_URL` is not the public https URL, `QSTASH_URL` region does not match the token, or signing keys wrong. QStash > Logs shows the delivery status. |
| QStash logs show 401 from your app | `QSTASH_CURRENT_SIGNING_KEY` / `QSTASH_NEXT_SIGNING_KEY` mismatch. Copy both again from the QStash page. |
| "Failed to compute standings" | Migration 6 not applied. Run it, then `notify pgrst, 'reload schema';`. |
| Confirmation email links point to localhost | Supabase Site URL not updated (step 4). |
| Many players get "Too many attempts" at the start | Players share one public IP (school or office Wi-Fi) and hit the per-IP limit of 15 joins/minute. Raise the limits in `src/server/services/participant-service.ts` (`allow("join-ip", ...)`) for events held on one network. |
| 500 errors under load, Redis errors in logs | Upstash free quota exhausted. Rate limiting fails closed by design, so players are blocked rather than allowed unlimited. Upgrade Redis or wait for reset. |
| Everything worked yesterday, now database errors | Supabase free project paused. Restore it in the dashboard. |

---

## Rolling back

Vercel > Deployments > pick an earlier good deployment > **Promote to Production**. Database migrations are not rolled back automatically, so keep migrations additive.

---

## Security checklist before a public event

- [ ] No secret in any `NEXT_PUBLIC_*` variable.
- [ ] Old/leaked keys rotated (QStash token, any Ably key that was shared).
- [ ] RLS is enabled on every table (it is, in `...000002_rls.sql`). Participants never access tables directly.
- [ ] Only the accounts you intend are `admin` (`select email, role from public.profiles where role = 'admin';`).
- [ ] Supabase **custom SMTP** configured if hosts will sign up in numbers.
- [ ] Load test passed at the player count you plan to host.
