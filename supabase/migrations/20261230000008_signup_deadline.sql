-- Fecha límite de inscripción: a partir de ella no se aceptan perfiles ni tests nuevos.
-- Y cuántas respuestas quedan sin etiquetar, para avisar a los administradores.

alter table public.settings add column signup_until timestamptz;
update public.settings set signup_until = event_at - interval '24 hours' where id;
alter table public.settings alter column signup_until set not null;

create function private.require_signup_open() returns void
language plpgsql stable set search_path = '' as $$
begin
  if now() >= (select signup_until from public.settings) then raise exception 'signup_closed'; end if;
end $$;
revoke execute on function private.require_signup_open() from public;

create or replace function public.get_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', u.id, 'username', private.username(u.email), 'role', private.role_of(u.id),
    'hidden', private.is_hidden(u.id),
    'profile', private.profile_json(u.id), 'test', private.test_json(u.id),
    'incidents', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'message', i.message,
        'created_at', i.created_at, 'reply', i.reply, 'status', case
          when i.resolved_at is not null then 'resolved'
          when i.assigned_to is not null then 'assigned' else 'open' end)
        order by i.id desc), '[]') from public.incidents i where i.user_id = u.id),
    -- Avisos: sin asignar + las que gestiona quien pregunta. Solo para administradores.
    'alerts', case when private.role_of(u.id) is null then 0 else
      (select count(*) from public.incidents i
       where i.resolved_at is null and (i.assigned_to is null or i.assigned_to = u.id)) end,
    'untagged_answers', case when private.role_of(u.id) is null then 0 else
      (select count(*) from public.tests where not dealbreaker_reviewed) end,
    'untagged_comments', case when private.role_of(u.id) is null then 0 else
      (select count(*) from public.tests t where not exists (
        select 1 from public.test_comment_tags x where x.user_id = t.user_id)) end)
  from auth.users u where u.id = private.uid()
$$;

create or replace function public.submit_profile(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.uid();
begin
  if exists (select 1 from public.profiles where user_id = u) then
    raise exception 'already_submitted'; end if;
  perform private.require_signup_open();
  if (p->>'consent') is distinct from 'true' then raise exception 'consent_required'; end if;
  perform private.write_profile(u, p);
end $$;

create or replace function public.submit_test(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.uid();
begin
  -- Bloquea el perfil propio: dos envíos a la vez no pueden sobrescribirse.
  perform 1 from public.profiles where user_id = u for update;
  if not found then raise exception 'profile_required'; end if;
  if exists (select 1 from public.tests where user_id = u) then
    raise exception 'already_submitted'; end if;
  perform private.require_signup_open();
  perform private.write_test(u, p);
  perform private.recompute_user(u);
end $$;

-- La única función que se puede usar sin iniciar sesión: la necesita el registro.
create function public.get_signup() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('until', signup_until, 'open', now() < signup_until) from public.settings
$$;
revoke execute on function public.get_signup() from public;
grant execute on function public.get_signup() to anon, authenticated;

drop function public.admin_get_event();
drop function public.admin_set_event(timestamptz);

create function public.admin_get_dates() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select jsonb_build_object('event', event_at, 'signup', signup_until) from public.settings);
end $$;

create function public.admin_set_dates(p_event timestamptz, p_signup timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_event is null or p_signup is null or p_signup > p_event then raise exception 'invalid_dates'; end if;
  update public.settings set event_at = p_event, signup_until = p_signup where id;
  perform private.log('set_dates', null);
end $$;

revoke execute on function public.admin_get_dates(), public.admin_set_dates(timestamptz, timestamptz) from public, anon;
grant execute on function public.admin_get_dates(), public.admin_set_dates(timestamptz, timestamptz) to authenticated;
