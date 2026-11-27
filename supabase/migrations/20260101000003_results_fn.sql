-- Final results + ranking, computed once in a single transaction (idempotent: replaces prior rows).
-- Ranking: score desc, correct desc, total time of correct answers asc, time of final correct answer asc.
-- RANK() gives participants with identical keys the SAME rank (no invented winner).
create or replace function public.finalize_session_results(p_session_id uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_total_questions int;
  v_count int;
begin
  select count(*) into v_total_questions
  from public.questions q
  join public.quiz_sessions s on s.quiz_id = q.quiz_id
  where s.id = p_session_id and q.is_active;

  delete from public.quiz_results where session_id = p_session_id;

  with agg as (
    select
      p.id as participant_id,
      coalesce(sum(a.points_awarded), 0)::int as total_score,
      count(a.id) filter (where a.is_correct)::int as correct_answers,
      count(a.id) filter (where not a.is_correct)::int as incorrect_answers,
      coalesce(sum(a.response_time_ms) filter (where a.is_correct), 0)::bigint as total_time,
      max(a.submitted_at) filter (where a.is_correct) as final_answer_at,
      count(a.id)::int as answered
    from public.participants p
    left join public.participant_answers a on a.participant_id = p.id
    where p.session_id = p_session_id and p.status <> 'removed'
    group by p.id
  )
  insert into public.quiz_results
    (session_id, participant_id, total_score, correct_answers, incorrect_answers,
     unanswered_questions, total_response_time_ms, final_answer_at, rank)
  select
    p_session_id, participant_id, total_score, correct_answers, incorrect_answers,
    greatest(v_total_questions - answered, 0), total_time, final_answer_at,
    rank() over (
      order by total_score desc, correct_answers desc, total_time asc, final_answer_at asc nulls last
    )
  from agg;

  get diagnostics v_count = row_count;
  return v_count;
end $$;

revoke execute on function public.finalize_session_results(uuid) from public, anon, authenticated;
grant execute on function public.finalize_session_results(uuid) to service_role;
