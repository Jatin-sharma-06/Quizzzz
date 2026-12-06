-- Hardening: a quiz that has been hosted is immutable at the DATABASE level.
-- Before this, only upsert_question/delete_question enforced the lock; reorder_questions did not, and a signed-in
-- creator could bypass all three by writing to the tables directly through the Data API (anon key + their JWT).
-- Reordering or editing mid-game breaks index-based question lookup and would cascade-delete recorded answers.

create or replace function public.reorder_questions(p_quiz_id uuid, p_ids uuid[]) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  perform 1 from public.quizzes where id = p_quiz_id;
  if not found then raise exception 'NOT_FOUND'; end if;
  if exists (select 1 from public.quiz_sessions where quiz_id = p_quiz_id) then
    raise exception 'QUIZ_HAS_SESSIONS';
  end if;
  if (select count(*) from public.questions where quiz_id = p_quiz_id) <> coalesce(array_length(p_ids, 1), 0)
     or exists (select 1 from unnest(p_ids) u where not exists
                (select 1 from public.questions where id = u and quiz_id = p_quiz_id)) then
    raise exception 'INVALID_ORDER';
  end if;
  update public.questions q set question_order = t.ord - 1
    from unnest(p_ids) with ordinality as t(id, ord)
   where q.id = t.id and q.quiz_id = p_quiz_id;
end $$;

-- Trigger guard. SECURITY DEFINER so it can see sessions the caller may not read (RLS). pg_trigger_depth() = 1 means
-- the statement was issued directly; deeper means a cascade (e.g. deleting a whole quiz), which must keep working.
-- The service role (server code) is exempt.
create or replace function public.guard_hosted_quiz() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_quiz uuid;
begin
  if pg_trigger_depth() > 1 or coalesce(auth.role(), '') = 'service_role' or current_user in ('postgres', 'supabase_admin') then
    return coalesce(new, old);
  end if;

  if tg_table_name = 'questions' then
    v_quiz := coalesce(new.quiz_id, old.quiz_id);
  elsif tg_table_name = 'question_options' then
    select quiz_id into v_quiz from public.questions where id = coalesce(new.question_id, old.question_id);
  else -- question_answer_keys
    select quiz_id into v_quiz from public.questions where id = coalesce(new.question_id, old.question_id);
  end if;

  if v_quiz is not null and exists (select 1 from public.quiz_sessions where quiz_id = v_quiz) then
    raise exception 'QUIZ_HAS_SESSIONS';
  end if;
  return coalesce(new, old);
end $$;

revoke execute on function public.guard_hosted_quiz() from public, anon, authenticated;

drop trigger if exists questions_hosted_guard on public.questions;
create trigger questions_hosted_guard before insert or update or delete on public.questions
  for each row execute function public.guard_hosted_quiz();
drop trigger if exists options_hosted_guard on public.question_options;
create trigger options_hosted_guard before insert or update or delete on public.question_options
  for each row execute function public.guard_hosted_quiz();
drop trigger if exists answer_keys_hosted_guard on public.question_answer_keys;
create trigger answer_keys_hosted_guard before insert or update or delete on public.question_answer_keys
  for each row execute function public.guard_hosted_quiz();

-- Keys must point at an option of the SAME question (the FK alone accepted any option id).
create or replace function public.check_answer_key() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.question_options o where o.id = new.correct_option_id and o.question_id = new.question_id) then
    raise exception 'INVALID_CORRECT';
  end if;
  return new;
end $$;
drop trigger if exists answer_keys_same_question on public.question_answer_keys;
create trigger answer_keys_same_question before insert or update on public.question_answer_keys
  for each row execute function public.check_answer_key();
