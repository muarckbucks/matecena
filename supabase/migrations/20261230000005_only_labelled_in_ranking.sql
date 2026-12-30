-- Nadie entra en los rankings hasta que sus dos respuestas escritas (preguntas 1 y 5)
-- estén etiquetadas. Así los porcentajes no cambian al revisarlas.

create function private.is_ready(u uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.tests
    where user_id = u and top_tag_id is not null and dealbreaker_reviewed)
$$;
revoke execute on function private.is_ready(uuid) from public;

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
    -- El top 1 ya abierto se conserva aunque haya que volver a etiquetar a alguien.
    and (private.is_ready(u) or exists (select 1 from public.reveals x where x.user_id = u))
    and (private.is_ready(o.id) or r.match_id is not null)
    and not exists (select 1 from public.hidden_users h where h.user_id = o.id)
$$;

create or replace function public.get_ranking(
  p_gender text default null, p_orientation text default null, p_status text default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  u uuid := private.uid();
  v_event timestamptz;
  v_open boolean;
  v_filtered boolean := coalesce(p_gender, p_orientation, p_status) is not null;
  v_rows jsonb;
begin
  if not exists (select 1 from public.tests where user_id = u) then
    raise exception 'test_required'; end if;
  select event_at into v_event from public.settings;
  v_open := exists (select 1 from public.reveals where user_id = u);

  select coalesce(jsonb_agg(
    case when r.pos = 1 and not v_open then
      jsonb_build_object('pos', 1, 'pct', round(r.pct, 1),
        'state', case when now() >= v_event then 'gift' else 'locked' end)
    else
      jsonb_build_object('pos', r.pos, 'pct', round(r.pct, 1), 'state', 'open',
        'id', r.other, 'name', p.full_name)
    end order by r.pos), '[]') into v_rows
  from private.ranked(u) r join public.profiles p on p.user_id = r.other
  where not v_filtered
     or (r.pos > 1 and private.matches_filters(r.other, p_gender, p_orientation, p_status));

  return jsonb_build_object('event_at', v_event, 'now', now(), 'rows', v_rows,
    'pending', not v_open and not private.is_ready(u));
end $$;

create or replace function public.admin_list_users() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', u.id, 'username', private.username(u.email), 'role', r.role, 'hidden', private.is_hidden(u.id),
      'name', p.full_name, 'has_test', t.user_id is not null,
      'ready', private.is_ready(u.id))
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
      'role', private.role_of(u.id), 'hidden', private.is_hidden(u.id),
      'ready', private.is_ready(u.id), 'profile', private.profile_json(u.id),
      'test', private.test_json(u.id))
    from auth.users u where u.id = p_id);
end $$;
