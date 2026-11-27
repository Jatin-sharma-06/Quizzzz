-- Atomic participant join/remove. Service-role only (participants are anonymous; server code calls these).
-- The session row is locked FOR UPDATE so capacity checks and participant_count cannot race.

create or replace function public.join_session(
  p_session_id uuid, p_name text, p_normalized text, p_token_hash text, p_extra jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_session public.quiz_sessions%rowtype;
  v_max int;
  v_id uuid;
begin
  select * into v_session from public.quiz_sessions where id = p_session_id for update;
  if not found then raise exception 'SESSION_NOT_FOUND'; end if;
  if v_session.status <> 'WAITING' then raise exception 'SESSION_NOT_JOINABLE'; end if;

  v_max := coalesce((v_session.settings ->> 'maxParticipants')::int, 100);
  if v_session.participant_count >= v_max then raise exception 'SESSION_FULL'; end if;

  begin
    insert into public.participants (session_id, display_name, normalized_display_name, participant_token_hash, extra_info)
    values (p_session_id, p_name, p_normalized, p_token_hash, coalesce(p_extra, '{}'::jsonb))
    returning id into v_id;
  exception when unique_violation then
    raise exception 'NAME_TAKEN';
  end;

  update public.quiz_sessions set participant_count = participant_count + 1 where id = p_session_id;
  return v_id;
end $$;

create or replace function public.remove_participant(p_session_id uuid, p_participant_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_rows int;
begin
  perform 1 from public.quiz_sessions where id = p_session_id for update;
  update public.participants set status = 'removed'
   where id = p_participant_id and session_id = p_session_id and status = 'active';
  get diagnostics v_rows = row_count;
  if v_rows > 0 then
    update public.quiz_sessions set participant_count = greatest(participant_count - 1, 0) where id = p_session_id;
  end if;
  return v_rows > 0;
end $$;

revoke execute on function public.join_session(uuid, text, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.remove_participant(uuid, uuid) from public, anon, authenticated;
grant execute on function public.join_session(uuid, text, text, text, jsonb) to service_role;
grant execute on function public.remove_participant(uuid, uuid) to service_role;
