-- Atomic question operations. SECURITY INVOKER: they run as the caller, so RLS still decides
-- who may touch which quiz. Questions of a quiz that has already been hosted are LOCKED, because
-- editing options would cascade-delete recorded participant answers.

create or replace function public.upsert_question(
  p_quiz_id uuid, p_question_id uuid, p_text text, p_points int, p_time int,
  p_explanation text, p_options text[], p_correct_index int
) returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_qid uuid; v_oid uuid; v_correct uuid; v_order int; i int;
begin
  if p_options is null or coalesce(array_length(p_options, 1), 0) not between 2 and 6 then
    raise exception 'INVALID_OPTIONS';
  end if;
  if p_correct_index is null or p_correct_index < 0 or p_correct_index >= array_length(p_options, 1) then
    raise exception 'INVALID_CORRECT';
  end if;
  perform 1 from public.quizzes where id = p_quiz_id;           -- RLS hides quizzes the caller can't see
  if not found then raise exception 'NOT_FOUND'; end if;
  if exists (select 1 from public.quiz_sessions where quiz_id = p_quiz_id) then
    raise exception 'QUIZ_HAS_SESSIONS';
  end if;

  if p_question_id is null then
    select coalesce(max(question_order) + 1, 0) into v_order from public.questions where quiz_id = p_quiz_id;
    insert into public.questions (quiz_id, question_text, question_order, points, time_limit_seconds, explanation)
    values (p_quiz_id, p_text, v_order, p_points, p_time, nullif(p_explanation, ''))
    returning id into v_qid;
  else
    update public.questions
       set question_text = p_text, points = p_points, time_limit_seconds = p_time,
           explanation = nullif(p_explanation, '')
     where id = p_question_id and quiz_id = p_quiz_id
    returning id into v_qid;
    if v_qid is null then raise exception 'NOT_FOUND'; end if;
    delete from public.question_options where question_id = v_qid;  -- cascades the old answer key
  end if;

  for i in 1 .. array_length(p_options, 1) loop
    insert into public.question_options (question_id, option_text, option_order)
    values (v_qid, p_options[i], i - 1) returning id into v_oid;
    if i - 1 = p_correct_index then v_correct := v_oid; end if;
  end loop;

  insert into public.question_answer_keys (question_id, correct_option_id) values (v_qid, v_correct)
  on conflict (question_id) do update set correct_option_id = excluded.correct_option_id;
  return v_qid;
end $$;

create or replace function public.delete_question(p_question_id uuid) returns void
language plpgsql security invoker set search_path = '' as $$
declare v_quiz uuid;
begin
  select quiz_id into v_quiz from public.questions where id = p_question_id;
  if v_quiz is null then raise exception 'NOT_FOUND'; end if;
  if exists (select 1 from public.quiz_sessions where quiz_id = v_quiz) then
    raise exception 'QUIZ_HAS_SESSIONS';
  end if;
  delete from public.questions where id = p_question_id;
end $$;

create or replace function public.reorder_questions(p_quiz_id uuid, p_ids uuid[]) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.quizzes where id = p_quiz_id;
  if not found then raise exception 'NOT_FOUND'; end if;
  if (select count(*) from public.questions where quiz_id = p_quiz_id) <> coalesce(array_length(p_ids, 1), 0)
     or exists (select 1 from unnest(p_ids) u where not exists
                (select 1 from public.questions where id = u and quiz_id = p_quiz_id)) then
    raise exception 'INVALID_ORDER';
  end if;
  update public.questions q set question_order = t.ord - 1
    from unnest(p_ids) with ordinality as t(id, ord)
   where q.id = t.id and q.quiz_id = p_quiz_id;      -- unique(quiz_id, order) is deferred, so swaps are fine
end $$;

revoke execute on function public.upsert_question(uuid, uuid, text, int, int, text, text[], int),
  public.delete_question(uuid), public.reorder_questions(uuid, uuid[]) from public, anon;
grant execute on function public.upsert_question(uuid, uuid, text, int, int, text, text[], int),
  public.delete_question(uuid), public.reorder_questions(uuid, uuid[]) to authenticated;
