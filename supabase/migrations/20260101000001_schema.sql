-- Quizzzz schema. Participants are anonymous and never touch these tables directly:
-- all participant reads/writes go through server code using the service-role key.

create extension if not exists pgcrypto;

-- ---------- enums ----------
create type public.app_role as enum ('user', 'admin');
create type public.user_status as enum ('active', 'suspended');
create type public.quiz_status as enum ('draft', 'published', 'archived');
create type public.quiz_visibility as enum ('private', 'unlisted', 'public');
create type public.quiz_difficulty as enum ('easy', 'medium', 'hard');
create type public.session_status as enum ('CREATED', 'WAITING', 'LIVE', 'PAUSED', 'COMPLETED', 'CANCELLED');
create type public.participant_status as enum ('active', 'left', 'removed');

-- ---------- helpers ----------
create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------- profiles ----------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  display_name text not null default '',
  role public.app_role not null default 'user',
  status public.user_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_role_idx on public.profiles (role);
create index profiles_email_idx on public.profiles (lower(email));
create trigger profiles_updated before update on public.profiles
  for each row execute function public.set_updated_at();

-- Auto-create a profile for every new auth user. Role is ALWAYS 'user' here;
-- promote the Super Admin manually via SQL (see supabase/README.md).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, coalesce(new.email, ''), left(coalesce(new.raw_user_meta_data ->> 'display_name', ''), 40));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- quizzes ----------
create table public.quizzes (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 120),
  description text not null default '' check (char_length(description) <= 2000),
  cover_image_url text,
  category text not null default 'general' check (char_length(category) <= 60),
  difficulty public.quiz_difficulty not null default 'medium',
  instructions text not null default '' check (char_length(instructions) <= 4000),
  visibility public.quiz_visibility not null default 'private',
  status public.quiz_status not null default 'draft',
  -- e.g. {"leaderboard":"after_question|during|end_only","maxParticipants":100,"showResults":true,"collectFields":[]}
  settings jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index quizzes_creator_idx on public.quizzes (creator_id, created_at desc);
create index quizzes_status_idx on public.quizzes (status);
create trigger quizzes_updated before update on public.quizzes
  for each row execute function public.set_updated_at();

-- ---------- questions ----------
-- question_type is text + check (not an enum) so new types can be added with a one-line migration.
create table public.questions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  question_text text not null check (char_length(question_text) between 1 and 1000),
  question_type text not null default 'single_choice' check (question_type in ('single_choice')),
  question_order int not null check (question_order >= 0),
  points int not null default 100 check (points between 0 and 10000),
  time_limit_seconds int not null default 20 check (time_limit_seconds between 5 and 600),
  explanation text,
  image_url text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- deferrable so a reorder can swap orders inside one transaction
  constraint questions_order_unique unique (quiz_id, question_order) deferrable initially deferred
);
create index questions_quiz_idx on public.questions (quiz_id, question_order);
create trigger questions_updated before update on public.questions
  for each row execute function public.set_updated_at();

create table public.question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  option_text text not null check (char_length(option_text) between 1 and 300),
  option_order int not null check (option_order >= 0),
  constraint options_order_unique unique (question_id, option_order) deferrable initially deferred
);
create index question_options_question_idx on public.question_options (question_id, option_order);

-- SECURITY CHANGE vs spec: correct answers live in their own table with no participant-facing
-- access at all, so no query on questions/question_options can ever leak them.
create table public.question_answer_keys (
  question_id uuid primary key references public.questions (id) on delete cascade,
  correct_option_id uuid not null references public.question_options (id) on delete cascade
);

-- ---------- sessions ----------
create table public.quiz_sessions (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.quizzes (id) on delete cascade,
  host_id uuid not null references public.profiles (id) on delete cascade,
  join_code text not null check (join_code ~ '^[A-Z0-9]{6}$'),
  status public.session_status not null default 'CREATED',
  current_question_id uuid references public.questions (id) on delete set null,
  current_question_index int,
  current_question_started_at timestamptz,
  current_question_deadline timestamptz,
  settings jsonb not null default '{}'::jsonb,         -- snapshot of quiz settings at session creation
  participant_count int not null default 0 check (participant_count >= 0),
  paused_at timestamptz,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null default now()
);
-- Join codes must be unique only among sessions that can still be joined/active.
create unique index quiz_sessions_active_code_uq on public.quiz_sessions (join_code)
  where status in ('CREATED', 'WAITING', 'LIVE', 'PAUSED');
create index quiz_sessions_host_idx on public.quiz_sessions (host_id, created_at desc);
create index quiz_sessions_quiz_idx on public.quiz_sessions (quiz_id);
create index quiz_sessions_status_idx on public.quiz_sessions (status);

-- ---------- participants ----------
create table public.participants (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.quiz_sessions (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 30),
  normalized_display_name text not null,
  extra_info jsonb not null default '{}'::jsonb,       -- optional creator-configured fields
  participant_token_hash text not null,                -- SHA-256 of the cookie token; raw token never stored
  status public.participant_status not null default 'active',
  joined_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  constraint participants_name_unique unique (session_id, normalized_display_name),
  constraint participants_token_unique unique (participant_token_hash)
);
create index participants_session_idx on public.participants (session_id);

-- ---------- answers ----------
create table public.participant_answers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.quiz_sessions (id) on delete cascade,
  participant_id uuid not null references public.participants (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete cascade,
  selected_option_id uuid not null references public.question_options (id) on delete cascade,
  is_correct boolean not null,
  points_awarded int not null default 0 check (points_awarded >= 0),
  submitted_at timestamptz not null,                   -- SERVER receive time
  response_time_ms int not null check (response_time_ms >= 0),
  -- One answer per participant per question: the final guard against duplicates.
  constraint answers_one_per_question unique (participant_id, question_id)
);
create index answers_session_question_idx on public.participant_answers (session_id, question_id);
create index answers_participant_idx on public.participant_answers (participant_id);

-- ---------- results ----------
create table public.quiz_results (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.quiz_sessions (id) on delete cascade,
  participant_id uuid not null references public.participants (id) on delete cascade,
  total_score int not null default 0,
  correct_answers int not null default 0,
  incorrect_answers int not null default 0,
  unanswered_questions int not null default 0,
  total_response_time_ms bigint not null default 0,    -- sum over CORRECT answers only
  final_answer_at timestamptz,                         -- last correct answer; final tie-break
  rank int not null,
  completed_at timestamptz not null default now(),
  constraint results_unique unique (session_id, participant_id)
);
create index results_session_rank_idx on public.quiz_results (session_id, rank);

-- ---------- logs ----------
create table public.session_events (
  id bigint generated always as identity primary key,
  session_id uuid not null references public.quiz_sessions (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  event_type text not null,
  event_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index session_events_session_idx on public.session_events (session_id, created_at);

-- ADDITION vs spec: platform-level audit trail for admin actions (user suspension, deletions...).
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null,
  target_type text,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);
create index audit_logs_actor_idx on public.audit_logs (actor_id);
