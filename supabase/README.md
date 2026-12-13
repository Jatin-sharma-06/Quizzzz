# Supabase setup

## Apply migrations (pick one)

**A. Dashboard (no tools):** SQL Editor -> New query -> paste and run each file in `migrations/` in filename order (all 9 files).

**B. CLI:**
```
npx supabase login
npx supabase link --project-ref <your-project-ref>
npx supabase db push
```
(`db push` asks for the database password.)

## Make yourself Super Admin
1. Sign up in the app and verify your email.
2. In the SQL Editor run (replace the email):
```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
```
Roles cannot be changed from the app by regular users: the `authenticated` role only has UPDATE on `display_name`.

## Schema changes vs. the original spec
- `question_answer_keys` (new): correct answers isolated from `questions`/`question_options`.
- `audit_logs` (new): admin action trail, separate from per-session `session_events`.
- `quiz_sessions`: added `settings`, `participant_count`, `paused_at`, `current_question_index`.
- `participants`: added `extra_info` (creator-configured fields); `quiz_results`: added `final_answer_at` (final tie-break).
- `questions`: added `is_active`; unique order constraints are deferrable so reorders can swap in one transaction.
- Join codes are unique only among non-terminal sessions (partial unique index), so finished codes can be reused.
- `finalize_session_results()` computes ranks in one transaction; callable by service role only.
