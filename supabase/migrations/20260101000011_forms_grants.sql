-- Explicit table privileges for Forms & Polls (RLS still scopes authenticated users to their own rows; anon has no direct access).
grant select, insert, update, delete on public.forms to authenticated, service_role;
grant select, insert, update, delete on public.form_fields to authenticated, service_role;
grant select on public.form_responses to authenticated;
grant select on public.form_answers to authenticated;
grant select, insert, update, delete on public.form_responses to service_role;
grant select, insert, update, delete on public.form_answers to service_role;
