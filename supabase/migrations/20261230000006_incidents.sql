-- Incidencias: cualquiera escribe a los matedancers desde su perfil.
-- Sin asignar (inbox) → la coge un administrador → gestionada (histórico).

create table public.incidents (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  message text not null,
  created_at timestamptz not null default now(),
  -- Si se borra la cuenta de quien la gestiona, vuelve al inbox.
  assigned_to uuid references auth.users(id) on delete set null,
  assigned_at timestamptz,
  resolved_at timestamptz,
  reply text
);
create index on public.incidents (user_id);
create index on public.incidents (assigned_to);
alter table public.incidents enable row level security;
revoke all on public.incidents from anon, authenticated;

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
       where i.resolved_at is null and (i.assigned_to is null or i.assigned_to = u.id)) end)
  from auth.users u where u.id = private.uid()
$$;

create or replace function public.admin_set_role(p_id uuid, p_admin boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.role_of(private.uid()) is distinct from 'superadmin'
    or private.role_of(p_id) = 'superadmin' then raise exception 'forbidden'; end if;
  if p_admin then
    insert into public.roles (user_id, role) values (p_id, 'admin') on conflict do nothing;
  else
    delete from public.roles where user_id = p_id;
    -- Lo que tuviera a medias vuelve al inbox.
    update public.incidents set assigned_to = null, assigned_at = null
      where assigned_to = p_id and resolved_at is null;
  end if;
  perform private.log(case when p_admin then 'grant_admin' else 'revoke_admin' end, p_id);
end $$;

create function public.create_incident(p_message text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := private.uid();
  v_message text := btrim(coalesce(p_message, ''));
begin
  if length(v_message) not between 1 and 1000 then raise exception 'invalid_message'; end if;
  perform pg_advisory_xact_lock(hashtextextended(u::text, 0));
  if (select count(*) from public.incidents where user_id = u and resolved_at is null) >= 3 then
    raise exception 'too_many_incidents'; end if;
  insert into public.incidents (user_id, message) values (u, v_message);
end $$;

create function public.admin_list_incidents() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'user_id', i.user_id,
      'name', coalesce(p.full_name, private.username(u.email)), 'message', i.message,
      'created_at', i.created_at, 'assigned_to', i.assigned_to,
      'assigned_name', coalesce(ap.full_name, private.username(a.email)),
      'resolved_at', i.resolved_at, 'reply', i.reply) order by i.id), '[]')
    from public.incidents i
    join auth.users u on u.id = i.user_id
    left join public.profiles p on p.user_id = i.user_id
    left join auth.users a on a.id = i.assigned_to
    left join public.profiles ap on ap.user_id = i.assigned_to);
end $$;

-- Si dos personas la cogen a la vez, solo una se la queda.
create function public.admin_claim_incident(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  perform private.require_admin();
  update public.incidents set assigned_to = auth.uid(), assigned_at = now()
    where id = p_id and assigned_to is null and resolved_at is null returning user_id into v_user;
  if not found then raise exception 'incident_changed'; end if;
  perform private.log('claim_incident', v_user);
end $$;

-- Devolver y cerrar: quien la gestiona o el superadministrador.
create function public.admin_release_incident(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare v_user uuid;
begin
  perform private.require_admin();
  update public.incidents set assigned_to = null, assigned_at = null
    where id = p_id and assigned_to is not null and resolved_at is null
      and (assigned_to = auth.uid() or private.role_of(auth.uid()) = 'superadmin')
    returning user_id into v_user;
  if not found then raise exception 'incident_changed'; end if;
  perform private.log('release_incident', v_user);
end $$;

create function public.admin_resolve_incident(p_id bigint, p_reply text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  v_reply text := nullif(btrim(coalesce(p_reply, '')), '');
begin
  perform private.require_admin();
  if length(v_reply) > 1000 then raise exception 'invalid_message'; end if;
  update public.incidents set resolved_at = now(), reply = v_reply
    where id = p_id and assigned_to is not null and resolved_at is null
      and (assigned_to = auth.uid() or private.role_of(auth.uid()) = 'superadmin')
    returning user_id into v_user;
  if not found then raise exception 'incident_changed'; end if;
  perform private.log('resolve_incident', v_user);
end $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
           where p.pronamespace = 'public'::regnamespace
             and (p.proname = 'create_incident' or p.proname like 'admin\_%') loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
