-- Row Level Security. Strategy:
--  * Everything denied by default; the Data API roles (anon, authenticated) get explicit grants only.
--  * anon gets NOTHING. Participants are anonymous and are served exclusively by server code (service role).
--  * Creators manage only their own rows; admins (is_admin()) can manage all.
--  * Writes to live-game tables (participants, answers, results) are server-only.

-- Idempotent re-run support: drop any existing policies in the public schema first.
do $$
declare r record;
begin
  for r in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('drop policy %I on public.%I', r.policyname, r.tablename);
  end loop;
end $$;

-- Never auto-expose future tables.
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

revoke all on all tables in schema public from anon, authenticated;

-- is_admin(): SECURITY DEFINER avoids RLS recursion when policies read profiles.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.role = 'admin' and p.status = 'active'
  );
$$;

create or replace function public.is_active_user() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.status = 'active'
  );
$$;

create or replace function public.owns_quiz(q uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.quizzes z where z.id = q and z.creator_id = (select auth.uid()));
$$;

create or replace function public.owns_question(q uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.questions x join public.quizzes z on z.id = x.quiz_id
    where x.id = q and z.creator_id = (select auth.uid())
  );
$$;

create or replace function public.hosts_session(s uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.quiz_sessions x where x.id = s and x.host_id = (select auth.uid()));
$$;

revoke execute on function public.is_admin(), public.is_active_user(), public.owns_quiz(uuid),
  public.owns_question(uuid), public.hosts_session(uuid) from public, anon;
grant execute on function public.is_admin(), public.is_active_user(), public.owns_quiz(uuid),
  public.owns_question(uuid), public.hosts_session(uuid) to authenticated, service_role;

alter table public.profiles enable row level security;
alter table public.quizzes enable row level security;
alter table public.questions enable row level security;
alter table public.question_options enable row level security;
alter table public.question_answer_keys enable row level security;
alter table public.quiz_sessions enable row level security;
alter table public.participants enable row level security;
alter table public.participant_answers enable row level security;
alter table public.quiz_results enable row level security;
alter table public.session_events enable row level security;
alter table public.audit_logs enable row level security;

-- ---------- profiles ----------
-- Users may read their own profile and edit ONLY display_name (column grant blocks role/status escalation).
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
-- Admin role/status changes go through server code (service role) so they can be audit-logged.

-- ---------- quizzes ----------
grant select, insert, update, delete on public.quizzes to authenticated;
create policy quizzes_select on public.quizzes for select to authenticated
  using (creator_id = (select auth.uid()) or public.is_admin());
create policy quizzes_insert on public.quizzes for insert to authenticated
  with check ((creator_id = (select auth.uid()) and public.is_active_user()) or public.is_admin());
create policy quizzes_update on public.quizzes for update to authenticated
  using ((creator_id = (select auth.uid()) and public.is_active_user()) or public.is_admin())
  with check ((creator_id = (select auth.uid()) and public.is_active_user()) or public.is_admin());
create policy quizzes_delete on public.quizzes for delete to authenticated
  using ((creator_id = (select auth.uid()) and public.is_active_user()) or public.is_admin());

-- ---------- questions / options / answer keys: owner or admin ----------
grant select, insert, update, delete on public.questions, public.question_options, public.question_answer_keys to authenticated;

create policy questions_all on public.questions for all to authenticated
  using ((public.owns_quiz(quiz_id) and public.is_active_user()) or public.is_admin())
  with check ((public.owns_quiz(quiz_id) and public.is_active_user()) or public.is_admin());

create policy options_all on public.question_options for all to authenticated
  using ((public.owns_question(question_id) and public.is_active_user()) or public.is_admin())
  with check ((public.owns_question(question_id) and public.is_active_user()) or public.is_admin());

create policy answer_keys_all on public.question_answer_keys for all to authenticated
  using ((public.owns_question(question_id) and public.is_active_user()) or public.is_admin())
  with check ((public.owns_question(question_id) and public.is_active_user()) or public.is_admin());

-- ---------- sessions: host reads own; mutations are server-only (state machine lives in services) ----------
grant select on public.quiz_sessions to authenticated;
create policy sessions_select on public.quiz_sessions for select to authenticated
  using (host_id = (select auth.uid()) or public.is_admin());

-- ---------- live-game data: host/admin may READ; writes only via service role ----------
grant select on public.participants, public.participant_answers, public.quiz_results, public.session_events to authenticated;
create policy participants_select on public.participants for select to authenticated
  using (public.hosts_session(session_id) or public.is_admin());
create policy answers_select on public.participant_answers for select to authenticated
  using (public.hosts_session(session_id) or public.is_admin());
create policy results_select on public.quiz_results for select to authenticated
  using (public.hosts_session(session_id) or public.is_admin());
create policy events_select on public.session_events for select to authenticated
  using (public.hosts_session(session_id) or public.is_admin());

-- ---------- audit logs: admin read only ----------
grant select on public.audit_logs to authenticated;
create policy audit_select on public.audit_logs for select to authenticated using (public.is_admin());

-- service_role bypasses RLS but still needs table privileges.
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
