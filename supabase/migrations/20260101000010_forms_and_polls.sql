-- Forms & Polls (voting / surveys). Completely separate from quizzes so quiz locks, scoring and timers stay untouched.

create table public.forms (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 1 and 140),
  description text not null default '' check (char_length(description) <= 1000),
  kind text not null default 'poll' check (kind in ('poll', 'form')),
  share_code text not null unique check (share_code ~ '^[A-Z0-9]{6,8}$'),
  status text not null default 'draft' check (status in ('draft', 'open', 'closed')),
  require_login boolean not null default false,
  allow_multiple_responses boolean not null default false,
  show_results_after_submit boolean not null default true,
  closes_at timestamptz,
  response_count integer not null default 0 check (response_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index forms_creator_idx on public.forms(creator_id, created_at desc);

create table public.form_fields (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references public.forms(id) on delete cascade,
  field_order integer not null check (field_order >= 0),
  field_type text not null check (field_type in ('single_choice', 'multiple_choice', 'dropdown', 'short_text', 'long_text', 'rating')),
  label text not null check (char_length(label) between 1 and 240),
  description text not null default '' check (char_length(description) <= 400),
  required boolean not null default true,
  options jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index form_fields_form_idx on public.form_fields(form_id, field_order);

create table public.form_responses (
  id uuid primary key default gen_random_uuid(),
  form_id uuid not null references public.forms(id) on delete cascade,
  user_id uuid references public.profiles(id) on delete set null,
  voter_hash text,
  submitted_at timestamptz not null default now()
);

create index form_responses_form_idx on public.form_responses(form_id, submitted_at desc);
create index form_responses_user_idx on public.form_responses(form_id, user_id) where user_id is not null;
create index form_responses_voter_idx on public.form_responses(form_id, voter_hash) where voter_hash is not null;

create table public.form_answers (
  id uuid primary key default gen_random_uuid(),
  response_id uuid not null references public.form_responses(id) on delete cascade,
  field_id uuid not null references public.form_fields(id) on delete cascade,
  value jsonb not null,
  unique (response_id, field_id)
);

create index form_answers_field_idx on public.form_answers(field_id);

-- RLS: creators manage their own forms/fields and read their own responses. Public submissions go through server-only RPC.
alter table public.forms enable row level security;
alter table public.form_fields enable row level security;
alter table public.form_responses enable row level security;
alter table public.form_answers enable row level security;

create policy forms_owner_all on public.forms
  for all to authenticated
  using (creator_id = auth.uid())
  with check (creator_id = auth.uid());

create policy form_fields_owner_all on public.form_fields
  for all to authenticated
  using (exists (select 1 from public.forms f where f.id = form_fields.form_id and f.creator_id = auth.uid()))
  with check (exists (select 1 from public.forms f where f.id = form_fields.form_id and f.creator_id = auth.uid()));

create policy form_responses_owner_select on public.form_responses
  for select to authenticated
  using (exists (select 1 from public.forms f where f.id = form_responses.form_id and f.creator_id = auth.uid()));

create policy form_answers_owner_select on public.form_answers
  for select to authenticated
  using (exists (
    select 1 from public.form_responses r
    join public.forms f on f.id = r.form_id
    where r.id = form_answers.response_id and f.creator_id = auth.uid()
  ));

-- Atomic submission RPC (service_role only). Prevents duplicate votes under race conditions and keeps response_count exact.
create or replace function public.submit_form_response(
  p_form_id uuid,
  p_user_id uuid,
  p_voter_hash text,
  p_answers jsonb
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_form public.forms%rowtype;
  v_response_id uuid;
  v_item jsonb;
  v_field_id uuid;
  v_lock_key text;
begin
  select * into v_form from public.forms where id = p_form_id;
  if not found then raise exception 'FORM_NOT_FOUND'; end if;
  if v_form.status <> 'open' then raise exception 'FORM_CLOSED'; end if;
  if v_form.closes_at is not null and v_form.closes_at <= now() then raise exception 'FORM_CLOSED'; end if;
  if v_form.require_login and p_user_id is null then raise exception 'LOGIN_REQUIRED'; end if;

  if not v_form.allow_multiple_responses then
    v_lock_key := p_form_id::text || ':' || coalesce(p_user_id::text, p_voter_hash, '');
    perform pg_advisory_xact_lock(hashtextextended(v_lock_key, 0));

    if p_user_id is not null and exists (
      select 1 from public.form_responses where form_id = p_form_id and user_id = p_user_id
    ) then
      raise exception 'ALREADY_SUBMITTED';
    end if;

    if p_voter_hash is not null and p_voter_hash <> '' and exists (
      select 1 from public.form_responses where form_id = p_form_id and voter_hash = p_voter_hash
    ) then
      raise exception 'ALREADY_SUBMITTED';
    end if;
  end if;

  insert into public.form_responses (form_id, user_id, voter_hash)
  values (p_form_id, p_user_id, nullif(p_voter_hash, ''))
  returning id into v_response_id;

  for v_item in select * from jsonb_array_elements(coalesce(p_answers, '[]'::jsonb)) loop
    v_field_id := (v_item->>'fieldId')::uuid;
    if not exists (select 1 from public.form_fields where id = v_field_id and form_id = p_form_id) then
      raise exception 'INVALID_FIELD';
    end if;
    insert into public.form_answers (response_id, field_id, value)
    values (v_response_id, v_field_id, v_item->'value');
  end loop;

  update public.forms
     set response_count = response_count + 1,
         updated_at = now()
   where id = p_form_id;

  return v_response_id;
end $$;

revoke execute on function public.submit_form_response(uuid, uuid, text, jsonb) from public, anon, authenticated;
grant execute on function public.submit_form_response(uuid, uuid, text, jsonb) to service_role;

grant select, insert, update, delete on public.forms to authenticated, service_role;
grant select, insert, update, delete on public.form_fields to authenticated, service_role;
grant select on public.form_responses to authenticated;
grant select on public.form_answers to authenticated;
grant select, insert, update, delete on public.form_responses to service_role;
grant select, insert, update, delete on public.form_answers to service_role;
