-- Optional account-linked participation: players can still join anonymously as guests,
-- while signed-in users automatically get their quiz history saved and can resume active seats across devices.

alter table public.participants
  add column if not exists user_id uuid references public.profiles (id) on delete set null;

create index if not exists participants_user_idx
  on public.participants (user_id, joined_at desc)
  where user_id is not null;

create unique index if not exists participants_session_user_uq
  on public.participants (session_id, user_id)
  where user_id is not null;

-- Drop old 5-arg overload so PostgREST sees a single unambiguous function signature.
drop function if exists public.join_session(uuid, text, text, text, jsonb);

create or replace function public.join_session(
  p_session_id uuid,
  p_name text,
  p_normalized text,
  p_token_hash text,
  p_extra jsonb,
  p_user_id uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_session public.quiz_sessions%rowtype;
  v_existing public.participants%rowtype;
  v_max int;
  v_id uuid;
begin
  select * into v_session from public.quiz_sessions where id = p_session_id for update;
  if not found then raise exception 'SESSION_NOT_FOUND'; end if;

  if p_user_id is not null then
    select * into v_existing
      from public.participants
     where session_id = p_session_id and user_id = p_user_id;
    if found then
      if v_existing.status = 'removed' then raise exception 'PARTICIPANT_REMOVED'; end if;
      if v_existing.status = 'left' then raise exception 'ALREADY_LEFT'; end if;
      if v_session.status not in ('WAITING', 'LIVE', 'PAUSED') then
        raise exception 'SESSION_NOT_JOINABLE';
      end if;
      update public.participants
         set participant_token_hash = p_token_hash, last_seen_at = now()
       where id = v_existing.id;
      return v_existing.id;
    end if;
  end if;

  if v_session.status <> 'WAITING' then raise exception 'SESSION_NOT_JOINABLE'; end if;

  v_max := coalesce((v_session.settings ->> 'maxParticipants')::int, 100);
  if v_session.participant_count >= v_max then raise exception 'SESSION_FULL'; end if;

  begin
    insert into public.participants (session_id, display_name, normalized_display_name, participant_token_hash, extra_info, user_id)
    values (p_session_id, p_name, p_normalized, p_token_hash, coalesce(p_extra, '{}'::jsonb), p_user_id)
    returning id into v_id;
  exception when unique_violation then
    raise exception 'NAME_TAKEN';
  end;

  update public.quiz_sessions set participant_count = participant_count + 1 where id = p_session_id;
  return v_id;
end $$;

revoke execute on function public.join_session(uuid, text, text, text, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.join_session(uuid, text, text, text, jsonb, uuid) to service_role;

-- Signed-in user's own quiz participation history (respects showResults setting).
create or replace function public.my_participations()
returns table (
  participant_id uuid,
  session_id uuid,
  join_code text,
  quiz_title text,
  session_status public.session_status,
  participant_status public.participant_status,
  display_name text,
  joined_at timestamptz,
  show_results boolean,
  total_score int,
  correct_answers int,
  incorrect_answers int,
  unanswered_questions int,
  rank int,
  total_players int
)
language sql stable security definer set search_path = '' as $$
  select
    p.id as participant_id,
    s.id as session_id,
    s.join_code,
    z.title as quiz_title,
    s.status as session_status,
    p.status as participant_status,
    p.display_name,
    p.joined_at,
    coalesce((s.settings ->> 'showResults')::boolean, true) as show_results,
    case when s.status = 'COMPLETED' and coalesce((s.settings ->> 'showResults')::boolean, true) then r.total_score else null end,
    case when s.status = 'COMPLETED' and coalesce((s.settings ->> 'showResults')::boolean, true) then r.correct_answers else null end,
    case when s.status = 'COMPLETED' and coalesce((s.settings ->> 'showResults')::boolean, true) then r.incorrect_answers else null end,
    case when s.status = 'COMPLETED' and coalesce((s.settings ->> 'showResults')::boolean, true) then r.unanswered_questions else null end,
    case when s.status = 'COMPLETED' and coalesce((s.settings ->> 'showResults')::boolean, true) then r.rank else null end,
    case when s.status = 'COMPLETED' and coalesce((s.settings ->> 'showResults')::boolean, true)
      then (select count(*)::int from public.quiz_results r2 where r2.session_id = s.id)
      else null
    end as total_players
  from public.participants p
  join public.quiz_sessions s on s.id = p.session_id
  join public.quizzes z on z.id = s.quiz_id
  left join public.quiz_results r on r.session_id = s.id and r.participant_id = p.id
  where p.user_id = (select auth.uid())
  order by p.joined_at desc
  limit 100;
$$;

revoke execute on function public.my_participations() from public, anon;
grant execute on function public.my_participations() to authenticated;

-- Lets a signed-in user resume an active seat in an open session (rotates cookie hash on the row).
create or replace function public.resume_participation(p_session_id uuid, p_token_hash text)
returns text
language plpgsql security definer set search_path = '' as $$
declare v_code text;
begin
  if (select auth.uid()) is null then return null; end if;
  update public.participants p
     set participant_token_hash = p_token_hash, last_seen_at = now()
    from public.quiz_sessions s
   where p.session_id = p_session_id
     and s.id = p.session_id
     and p.user_id = (select auth.uid())
     and p.status = 'active'
     and s.status in ('WAITING', 'LIVE', 'PAUSED')
  returning s.join_code into v_code;
  return v_code;
end $$;

revoke execute on function public.resume_participation(uuid, text) from public, anon;
grant execute on function public.resume_participation(uuid, text) to authenticated;
