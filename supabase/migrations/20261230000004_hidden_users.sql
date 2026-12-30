-- Usuarios ocultos: ven su propio ranking, pero no aparecen en el de nadie ni
-- pueden ser el top 1 de otra persona. Es independiente del rol de administrador.

create table public.hidden_users (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.hidden_users enable row level security;
revoke all on public.hidden_users from anon, authenticated;

create function private.is_hidden(u uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.hidden_users where user_id = u)
$$;
revoke execute on function private.is_hidden(uuid) from public;

create or replace function private.ranked(u uuid)
returns table (pos bigint, other uuid, pct numeric)
language sql stable set search_path = '' as $$
  select row_number() over (
           order by (r.match_id is not null) desc, s.points / s.max_points desc, md5(s.a::text || s.b::text)),
         o.id, coalesce(r.pct, s.pct)
  from public.scores s
  cross join lateral (select case when s.a = u then s.b else s.a end as id) o
  left join public.reveals r on r.user_id = u and r.match_id = o.id
  where (s.a = u or s.b = u)
    and not exists (select 1 from public.hidden_users h where h.user_id = o.id)
$$;

create or replace function public.get_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', u.id, 'username', private.username(u.email), 'role', private.role_of(u.id),
    'hidden', private.is_hidden(u.id),
    'profile', private.profile_json(u.id), 'test', private.test_json(u.id))
  from auth.users u where u.id = private.uid()
$$;

create or replace function public.admin_list_users() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', u.id, 'username', private.username(u.email), 'role', r.role, 'hidden', private.is_hidden(u.id),
      'name', p.full_name, 'has_test', t.user_id is not null)
      order by p.full_name nulls last, u.email), '[]')
    from auth.users u
    left join public.roles r on r.user_id = u.id
    left join public.profiles p on p.user_id = u.id
    left join public.tests t on t.user_id = u.id);
end $$;

create or replace function public.admin_get_user(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select jsonb_build_object('id', u.id, 'username', private.username(u.email),
      'role', private.role_of(u.id), 'hidden', private.is_hidden(u.id), 'profile', private.profile_json(u.id),
      'test', private.test_json(u.id))
    from auth.users u where u.id = p_id);
end $$;

create function public.admin_set_hidden(p_id uuid, p_hidden boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.role_of(private.uid()) is distinct from 'superadmin' then raise exception 'forbidden'; end if;
  if p_hidden then
    insert into public.hidden_users (user_id) values (p_id) on conflict do nothing;
    -- Quien ya la tuviera como top 1 vuelve a tener un regalo por abrir.
    delete from public.reveals where match_id = p_id;
  else
    delete from public.hidden_users where user_id = p_id;
  end if;
  perform private.log(case when p_hidden then 'hide_user' else 'show_user' end, p_id);
end $$;
revoke execute on function public.admin_set_hidden(uuid, boolean) from public, anon;
grant execute on function public.admin_set_hidden(uuid, boolean) to authenticated;
