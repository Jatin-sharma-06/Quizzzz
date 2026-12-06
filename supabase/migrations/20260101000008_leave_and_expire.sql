-- 1) A player can really leave a quiz (header "Leave quiz"). Service-role only; the server resolves identity from the cookie.
--    In the lobby (WAITING) the row is deleted: no answers exist yet, the name is freed and no ghost player is left behind.
--    Once the quiz has started the row is kept as 'left' so recorded answers still count in the final ranking.
create or replace function public.leave_participant(p_session_id uuid, p_participant_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_status public.session_status; v_rows int;
begin
  select status into v_status from public.quiz_sessions where id = p_session_id for update;
  if not found then return false; end if;

  if v_status = 'WAITING' then
    delete from public.participants
     where id = p_participant_id and session_id = p_session_id and status = 'active';
  else
    update public.participants set status = 'left'
     where id = p_participant_id and session_id = p_session_id and status = 'active';
  end if;
  get diagnostics v_rows = row_count;
  if v_rows > 0 then
    update public.quiz_sessions set participant_count = greatest(participant_count - 1, 0) where id = p_session_id;
  end if;
  return v_rows > 0;
end $$;

revoke execute on function public.leave_participant(uuid, uuid) from public, anon, authenticated;
grant execute on function public.leave_participant(uuid, uuid) to service_role;

-- 2) Sessions left open for more than N hours (default 24) are ended automatically:
--      never started (CREATED/WAITING)  -> CANCELLED
--      running      (LIVE/PAUSED)       -> COMPLETED, with final results computed
--    Idempotent and safe to run concurrently (rows are locked with SKIP LOCKED). Each ended session is logged in session_events.
create or replace function public.expire_stale_sessions(p_hours int default 24, p_session_id uuid default null)
returns table (expired_id uuid, expired_status text)
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if p_hours is null or p_hours < 1 then raise exception 'INVALID_HOURS'; end if;
  for r in
    select s.id, s.status
      from public.quiz_sessions s
     where s.status in ('CREATED', 'WAITING', 'LIVE', 'PAUSED')
       and s.created_at < now() - make_interval(hours => p_hours)
       and (p_session_id is null or s.id = p_session_id)
       for update skip locked
  loop
    if r.status in ('CREATED', 'WAITING') then
      update public.quiz_sessions set status = 'CANCELLED', ended_at = now() where id = r.id;
      expired_status := 'CANCELLED';
    else
      update public.quiz_sessions set status = 'COMPLETED', ended_at = now(), paused_at = null where id = r.id;
      perform public.finalize_session_results(r.id);
      expired_status := 'COMPLETED';
    end if;
    insert into public.session_events (session_id, event_type, event_payload)
    values (r.id, 'auto_expired', jsonb_build_object('after_hours', p_hours, 'was', r.status));
    expired_id := r.id;
    return next;
  end loop;
end $$;

revoke execute on function public.expire_stale_sessions(int, uuid) from public, anon, authenticated;
grant execute on function public.expire_stale_sessions(int, uuid) to service_role;
