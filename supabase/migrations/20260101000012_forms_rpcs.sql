-- Scalable, atomic RPCs for Forms & Polls:
-- 1. form_aggregations(p_form_id): aggregates choice/rating counts and averages in SQL (no unbounded IN lists).
-- 2. replace_form_fields(p_form_id, p_fields, p_confirm_delete): atomic single-transaction field sync with HAS_ANSWERS guard.

create or replace function public.form_aggregations(p_form_id uuid)
returns jsonb
language sql security definer set search_path = '' as $$
  select coalesce(jsonb_agg(item order by field_order), '[]'::jsonb)
  from (
    select
      f.field_order,
      jsonb_build_object(
        'fieldId', f.id,
        'label', f.label,
        'fieldType', f.field_type,
        'totalAnswers', coalesce(a.total_answers, 0),
        'counts', coalesce(a.counts, '{}'::jsonb),
        'averageRating', a.avg_rating,
        'textSamples', '[]'::jsonb
      ) as item
    from public.form_fields f
    left join lateral (
      select
        count(fa.id)::int as total_answers,
        case
          when f.field_type in ('single_choice', 'dropdown') then
            (select coalesce(jsonb_object_agg(k, cnt), '{}'::jsonb)
             from (
               select trim(both '"' from fa2.value::text) as k, count(*)::int as cnt
               from public.form_answers fa2
               where fa2.field_id = f.id
               group by 1
             ) s)
          when f.field_type = 'multiple_choice' then
            (select coalesce(jsonb_object_agg(k, cnt), '{}'::jsonb)
             from (
               select elem as k, count(*)::int as cnt
               from public.form_answers fa2,
                    jsonb_array_elements_text(case when jsonb_typeof(fa2.value) = 'array' then fa2.value else '[]'::jsonb end) as elem
               where fa2.field_id = f.id
               group by 1
             ) s)
          when f.field_type = 'rating' then
            (select coalesce(jsonb_object_agg(k, cnt), '{}'::jsonb)
             from (
               select (fa2.value::text) as k, count(*)::int as cnt
               from public.form_answers fa2
               where fa2.field_id = f.id and jsonb_typeof(fa2.value) = 'number'
               group by 1
             ) s)
          else '{}'::jsonb
        end as counts,
        case
          when f.field_type = 'rating' then
            round(avg(case when jsonb_typeof(fa.value) = 'number' then (fa.value::text)::numeric else null end), 1)
          else null
        end as avg_rating
      from public.form_answers fa
      where fa.field_id = f.id
    ) a on true
    where f.form_id = p_form_id
      and f.field_type <> 'short_text'
      and f.field_type <> 'long_text'
  ) sub;
$$;

revoke execute on function public.form_aggregations(uuid) from public, anon, authenticated;
grant execute on function public.form_aggregations(uuid) to service_role;

create or replace function public.replace_form_fields(
  p_form_id uuid,
  p_fields jsonb,
  p_confirm_delete boolean default false
)
returns setof public.form_fields
language plpgsql security invoker set search_path = '' as $$
declare
  v_keep uuid[] := '{}';
  v_delete uuid[] := '{}';
  v_item jsonb;
  v_id uuid;
  v_idx int := 0;
  v_out public.form_fields%rowtype;
begin
  perform 1 from public.forms where id = p_form_id and creator_id = auth.uid();
  if not found then raise exception 'FORM_NOT_FOUND'; end if;

  select coalesce(array_agg((x->>'id')::uuid), '{}')
    into v_keep
    from jsonb_array_elements(coalesce(p_fields, '[]'::jsonb)) x
   where (x ? 'id') and nullif(x->>'id', '') is not null;

  select coalesce(array_agg(id), '{}')
    into v_delete
    from public.form_fields
   where form_id = p_form_id
     and not (id = any(v_keep));

  if coalesce(array_length(v_delete, 1), 0) > 0 then
    if not p_confirm_delete and exists (
      select 1 from public.form_answers where field_id = any(v_delete) limit 1
    ) then
      raise exception 'HAS_ANSWERS';
    end if;
    delete from public.form_fields where form_id = p_form_id and id = any(v_delete);
  end if;

  for v_item in select * from jsonb_array_elements(coalesce(p_fields, '[]'::jsonb)) loop
    v_id := nullif(v_item->>'id', '')::uuid;
    if v_id is not null and exists (select 1 from public.form_fields where id = v_id and form_id = p_form_id) then
      update public.form_fields
         set field_order = v_idx,
             field_type = v_item->>'fieldType',
             label = v_item->>'label',
             description = coalesce(v_item->>'description', ''),
             required = coalesce((v_item->>'required')::boolean, true),
             options = coalesce(v_item->'options', '[]'::jsonb)
       where id = v_id and form_id = p_form_id
      returning * into v_out;
    else
      insert into public.form_fields (form_id, field_order, field_type, label, description, required, options)
      values (
        p_form_id,
        v_idx,
        v_item->>'fieldType',
        v_item->>'label',
        coalesce(v_item->>'description', ''),
        coalesce((v_item->>'required')::boolean, true),
        coalesce(v_item->'options', '[]'::jsonb)
      )
      returning * into v_out;
    end if;
    return next v_out;
    v_idx := v_idx + 1;
  end loop;

  update public.forms set updated_at = now() where id = p_form_id and creator_id = auth.uid();
end $$;

revoke execute on function public.replace_form_fields(uuid, jsonb, boolean) from public, anon;
grant execute on function public.replace_form_fields(uuid, jsonb, boolean) to authenticated;
