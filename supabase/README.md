# Supabase Setup

## Apply Migrations (pick one)

**A. Dashboard (no CLI needed):**  
Open **SQL Editor → New query** and paste/run **all 11 files** in `supabase/migrations/` **in filename order**:

1. `20260101000001_schema.sql` — Core quiz, session, participant, answer, results, and audit tables
2. `20260101000002_rls.sql` — Row Level Security policies and least-privilege grants
3. `20260101000003_results_fn.sql` — `finalize_session_results()` transaction RPC
4. `20260101000004_question_fns.sql` — Atomic question upsert, delete, and reorder RPCs
5. `20260101000005_session_fns.sql` — Race-safe `join_session()` and `remove_participant()` RPCs
6. `20260101000006_standings_fn.sql` — `session_standings()` leaderboard RPC
7. `20260101000007_hosted_quiz_lock.sql` — Database-level immutability for hosted quizzes + answer-key check trigger
8. `20260101000008_leave_and_expire.sql` — `leave_participant()` and `expire_stale_sessions()` RPCs
9. `20260101000009_participant_user_history.sql` — Signed-in participant `user_id` linking and history
10. `20260101000010_forms_and_polls.sql` — Isolated `forms`, `form_fields`, `form_responses`, `form_answers` tables, RLS, and `submit_form_response()` RPC
11. `20260101000011_forms_grants.sql` — Explicit table grants for `authenticated` and `service_role` on Forms & Polls (`anon` stays blocked)

**B. CLI:**
```bash
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```

## Make Yourself Super Admin
1. Sign up in the app and verify your email.
2. Run in the SQL Editor (replace the email):
```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
```
Regular users cannot change their own role: `authenticated` only has `UPDATE` permission on `display_name`.

## Key Schema & Security Notes
- `question_answer_keys`: Correct quiz answers isolated from `questions` / `question_options`.
- `audit_logs`: Admin action trail, separate from per-session `session_events`.
- `quiz_sessions`: Includes `settings`, `participant_count`, `paused_at`, and `current_question_index`.
- Join codes are unique only among non-terminal sessions (partial unique index), so finished codes can be reused.
- `finalize_session_results()` and `submit_form_response()` are `service_role`-only (`security definer` with `search_path = ''`).
- `forms` / `form_responses`: Separate from quizzes; duplicate-vote prevention uses `pg_advisory_xact_lock` on `user_id` and SHA-256 `voter_hash`.

> **Integration test warning:** `npm run test:integration` creates test users and calls `expire_stale_sessions`, which mutates/ends old open sessions in whichever database `.env.local` points to. Never run it against a live production database.
