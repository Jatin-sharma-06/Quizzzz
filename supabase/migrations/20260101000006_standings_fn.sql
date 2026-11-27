-- Live standings (same ranking rules as finalize_session_results), computed on demand in one query.
-- Called once per closed question; the result is cached in Redis, so players never hit this directly.
create or replace function public.session_standings(p_session_id uuid)
returns table (participant_id uuid, display_name text, total_score int, correct_answers int, rank bigint)
language sql stable security definer set search_path = '' as $$
  select
    p.id,
    p.display_name,
    coalesce(sum(a.points_awarded), 0)::int,
    (count(a.id) filter (where a.is_correct))::int,
    rank() over (
      order by coalesce(sum(a.points_awarded), 0) desc,
               count(a.id) filter (where a.is_correct) desc,
               coalesce(sum(a.response_time_ms) filter (where a.is_correct), 0) asc,
               max(a.submitted_at) filter (where a.is_correct) asc nulls last
    )
  from public.participants p
  left join public.participant_answers a on a.participant_id = p.id
  where p.session_id = p_session_id and p.status <> 'removed'
  group by p.id, p.display_name
$$;

revoke execute on function public.session_standings(uuid) from public, anon, authenticated;
grant execute on function public.session_standings(uuid) to service_role;
