-- ───────────── Internas (esquema private, no accesible desde la API) ─────────

create function private.username(p_email text) returns text
language sql immutable set search_path = '' as $$
  select case when p_email like '%@users.matecena.es'
    then split_part(p_email, '@', 1) else p_email end
$$;

create function private.uid() returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  return auth.uid();
end $$;

create function private.role_of(u uuid) returns text
language sql stable set search_path = '' as $$
  select role from public.roles where user_id = u
$$;

create function private.require_admin() returns uuid
language plpgsql stable set search_path = '' as $$
begin
  if private.role_of(private.uid()) is null then raise exception 'forbidden'; end if;
  return auth.uid();
end $$;

create function private.log(p_action text, p_target uuid) returns void
language sql set search_path = '' as $$
  insert into public.audit_log (actor, action, target) values (auth.uid(), p_action, p_target)
$$;

create function private.topics() returns text[] language sql immutable set search_path = '' as $$
  select array['reading','music','friends','sport','party','studies','films','family','fashion'] $$;
create function private.values_list() returns text[] language sql immutable set search_path = '' as $$
  select array['honesty','loyalty','humor','equality','future','communication','intimacy'] $$;
create function private.departments() returns text[] language sql immutable set search_path = '' as $$
  select array['analysis','algebra','geometry','statistics','applied'] $$;
create function private.traits() returns text[] language sql immutable set search_path = '' as $$
  select array['intro_extro','sensitive_cold','rational_emotional','open_reserved','jealous_calm',
    'competitive_easygoing','impulsive_reflective','affectionate_distant','traditional_modern'] $$;

create function private.write_profile(u uuid, p jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  v_name text := btrim(regexp_replace(coalesce(p->>'full_name', ''), '\s+', ' ', 'g'));
  v_year int;
  v_go text := nullif(btrim(coalesce(p->>'gender_other', '')), '');
  v_oo text := nullif(btrim(coalesce(p->>'orientation_other', '')), '');
begin
  if coalesce(p->>'birth_year', '') !~ '^\d{4}$' then raise exception 'invalid_profile'; end if;
  v_year := (p->>'birth_year')::int;
  if p->>'gender' is distinct from 'other' then v_go := null; end if;
  if p->>'orientation' is distinct from 'other' then v_oo := null; end if;
  if length(v_name) not between 2 and 80
    or v_year not between 1930 and extract(year from now())::int - 17
    or not coalesce(p->>'course' in ('1','2','3','4','5','master','phd'), false)
    or not coalesce(p->>'gender' in ('man','woman','nonbinary','undisclosed','other'), false)
    or not coalesce(p->>'orientation' in ('hetero','homo','bi','pan','ace','other','undisclosed'), false)
    or not coalesce(p->>'status' in ('single','couple','complicated'), false)
    or (p->>'gender' = 'other' and v_go is null) or length(v_go) > 40
    or (p->>'orientation' = 'other' and v_oo is null) or length(v_oo) > 40
  then raise exception 'invalid_profile'; end if;

  insert into public.profiles as x
    (user_id, full_name, birth_year, course, orientation, orientation_other, gender, gender_other, status)
  values (u, v_name, v_year, p->>'course', p->>'orientation', v_oo, p->>'gender', v_go, p->>'status')
  on conflict (user_id) do update set
    full_name = excluded.full_name, birth_year = excluded.birth_year, course = excluded.course,
    orientation = excluded.orientation, orientation_other = excluded.orientation_other,
    gender = excluded.gender, gender_other = excluded.gender_other, status = excluded.status;
end $$;

-- ¿Es p_items una reordenación exacta de p_allowed?
create function private.is_permutation(p_items text[], p_allowed text[]) returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(
    (select array_agg(x order by x) from unnest(p_items) x)
    = (select array_agg(x order by x) from unnest(p_allowed) x), false)
$$;

create function private.write_test(u uuid, p jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  imp jsonb := p->'importance';
  tr jsonb := p->'traits';
  v_top text := p->>'top_topic';
  v_comment text := btrim(coalesce(p->>'top_comment', ''));
  v_deal text := btrim(coalesce(p->>'dealbreaker', ''));
  v_values text[];
  v_deps text[];
  k text;
  best int := 0;
  old public.tests;
begin
  if jsonb_typeof(imp) is distinct from 'object' or jsonb_typeof(tr) is distinct from 'object'
    or jsonb_typeof(p->'value_order') is distinct from 'array'
    or jsonb_typeof(p->'departments') is distinct from 'array'
  then raise exception 'invalid_test'; end if;

  if not private.is_permutation(array(select jsonb_object_keys(imp)), private.topics())
    or not private.is_permutation(array(select jsonb_object_keys(tr)), private.traits())
  then raise exception 'invalid_test'; end if;

  foreach k in array private.topics() loop
    if imp->>k is null or imp->>k !~ '^(\d|10)$' then raise exception 'invalid_test'; end if;
    best := greatest(best, (imp->>k)::int);
  end loop;
  foreach k in array private.traits() loop
    if not coalesce(tr->>k in ('a', 'b'), false) then raise exception 'invalid_test'; end if;
  end loop;

  v_values := array(select jsonb_array_elements_text(p->'value_order'));
  v_deps := array(select distinct x from jsonb_array_elements_text(p->'departments') x order by x);
  if not private.is_permutation(v_values, private.values_list())
    or cardinality(v_deps) <> 2 or not v_deps <@ private.departments()
    or not coalesce(v_top = any(private.topics()), false)
    or (imp->>v_top)::int <> best
    or length(v_comment) not between 1 and 200
    or length(v_deal) not between 1 and 1000
  then raise exception 'invalid_test'; end if;

  select * into old from public.tests where user_id = u;

  insert into public.tests as t
    (user_id, importance, top_topic, top_comment, value_order, departments, traits, dealbreaker)
  values (u, imp, v_top, v_comment, v_values, v_deps, tr, v_deal)
  on conflict (user_id) do update set
    importance = excluded.importance, top_topic = excluded.top_topic,
    top_comment = excluded.top_comment, value_order = excluded.value_order,
    departments = excluded.departments, traits = excluded.traits,
    dealbreaker = excluded.dealbreaker;

  -- Si cambia un texto ya revisado, la revisión deja de valer.
  if old.user_id is not null then
    if (old.top_topic, old.top_comment) is distinct from (v_top, v_comment) then
      delete from public.comment_reviews where a = u or b = u;
    end if;
    if old.dealbreaker is distinct from v_deal then
      delete from public.answer_tags where user_id = u;
      update public.tests set dealbreaker_reviewed = false where user_id = u;
    end if;
  end if;
end $$;

create function private.same_comment(x text, y text) returns boolean
language sql immutable set search_path = '' as $$
  select lower(btrim(x)) = lower(btrim(y))
$$;

-- Puntos y máximo de una pareja (440 si no hay nada pendiente de revisar).
create function private.pair_score(u uuid, v uuid, out points numeric, out max_points numeric)
language plpgsql stable set search_path = '' as $$
declare
  tu public.tests; tv public.tests;
  dy int; n int; m int; r int;
begin
  select * into strict tu from public.tests where user_id = u;
  select * into strict tv from public.tests where user_id = v;
  max_points := 440;

  -- Año de nacimiento: 100
  select abs(x.birth_year - y.birth_year) into dy
  from public.profiles x, public.profiles y where x.user_id = u and y.user_id = v;
  points := case dy when 0 then 100 when 1 then 80 when 2 then 50 when 3 then 20 else 0 end;

  -- 1. Importancia: 70 notas + 10 mismo tema + 20 comentario
  select sum(abs((tu.importance->>k)::int - (tv.importance->>k)::int)) into n
  from unnest(private.topics()) k;
  points := points + 70 * (1 - n / 90.0);
  if tu.top_topic = tv.top_topic then
    points := points + 10;
    select c.pct into r from public.comment_reviews c where c.a = least(u, v) and c.b = greatest(u, v);
    if r is null and private.same_comment(tu.top_comment, tv.top_comment) then r := 100; end if;
    if r is null then max_points := max_points - 20;
    else points := points + 20 * r / 100.0; end if;
  end if;

  -- 2. Valores: 80, según cuántas de las 21 parejas de valores están al revés
  select count(*) into n
  from generate_series(1, 7) i, generate_series(1, 7) j
  where i < j and array_position(tv.value_order, tu.value_order[i])
                > array_position(tv.value_order, tu.value_order[j]);
  points := points + 80 * (1 - n / 21.0);

  -- 3. Departamentos: 15 por cada uno en común
  select count(*) into n from unnest(tu.departments) d where d = any(tv.departments);
  points := points + 15 * n;

  -- 4. Personalidad: 50
  select count(*) into n from unnest(private.traits()) k where tu.traits->>k = tv.traits->>k;
  points := points + 50 * n / 9.0;

  -- 5. No perdonarías: 80, etiquetas comunes entre etiquetas totales
  if tu.dealbreaker_reviewed and tv.dealbreaker_reviewed then
    select count(*) filter (where c = 2), count(*) into n, m from (
      select count(*) c from public.answer_tags where user_id in (u, v) group by tag_id) s;
    points := points + case when m = 0 then 80 else 80 * n / m::numeric end;
  else
    max_points := max_points - 80;
  end if;
end $$;

-- El candado evita que dos tests enviados a la vez se queden sin su puntuación común.
create function private.recompute_user(u uuid) returns void
language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(4021402);
  delete from public.scores where a = u or b = u;
  insert into public.scores (a, b, points, max_points, pct)
  select least(u, t.user_id), greatest(u, t.user_id), s.points, s.max_points,
         round(100 * s.points / s.max_points, 4)
  from public.tests t cross join lateral private.pair_score(u, t.user_id) s
  where t.user_id <> u and exists (select 1 from public.tests where user_id = u);
end $$;

create function private.recompute_all() returns void
language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(4021402);
  delete from public.scores where true;
  insert into public.scores (a, b, points, max_points, pct)
  select x.user_id, y.user_id, s.points, s.max_points, round(100 * s.points / s.max_points, 4)
  from public.tests x join public.tests y on x.user_id < y.user_id
  cross join lateral private.pair_score(x.user_id, y.user_id) s;
end $$;

-- Ranking completo de una persona. Si ya abrió el regalo, su top 1 queda fijo.
create function private.ranked(u uuid)
returns table (pos bigint, other uuid, pct numeric)
language sql stable set search_path = '' as $$
  select row_number() over (
           order by (r.match_id is not null) desc, s.pct desc, md5(s.a::text || s.b::text)),
         o.id, coalesce(r.pct, s.pct)
  from public.scores s
  cross join lateral (select case when s.a = u then s.b else s.a end as id) o
  left join public.reveals r on r.user_id = u and r.match_id = o.id
  where s.a = u or s.b = u
$$;

create function private.profile_json(u uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('full_name', full_name, 'birth_year', birth_year, 'course', course,
    'orientation', orientation, 'orientation_other', orientation_other,
    'gender', gender, 'gender_other', gender_other, 'status', status)
  from public.profiles where user_id = u
$$;

create function private.test_json(u uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('importance', importance, 'top_topic', top_topic,
    'top_comment', top_comment, 'value_order', value_order, 'departments', departments,
    'traits', traits, 'dealbreaker', dealbreaker)
  from public.tests where user_id = u
$$;

-- En qué coinciden más. Nunca usa la pregunta 5 ni los comentarios.
create function private.best_match(u uuid, v uuid) returns jsonb
language plpgsql stable set search_path = '' as $$
declare
  tu public.tests; tv public.tests; k text;
begin
  select * into tu from public.tests where user_id = u;
  select * into tv from public.tests where user_id = v;

  select x into k from unnest(private.topics()) x
  where least((tu.importance->>x)::int, (tv.importance->>x)::int) >= 8
  order by (x = tu.top_topic and x = tv.top_topic) desc,
           (tu.importance->>x)::int + (tv.importance->>x)::int desc, x
  limit 1;
  if k is not null then return jsonb_build_object('kind', 'topic', 'key', k); end if;

  if tu.value_order[1] = tv.value_order[1] then
    return jsonb_build_object('kind', 'value', 'key', tu.value_order[1]);
  end if;

  select d into k from unnest(tu.departments) d where d = any(tv.departments) order by d limit 1;
  if k is not null then return jsonb_build_object('kind', 'department', 'key', k); end if;

  if (select count(distinct birth_year) from public.profiles where user_id in (u, v)) = 1 then
    return jsonb_build_object('kind', 'year');
  end if;

  select x into k from unnest(private.traits()) with ordinality t(x, i)
  where tu.traits->>x = tv.traits->>x order by i limit 1;
  if k is not null then
    return jsonb_build_object('kind', 'trait', 'key', k, 'side', tu.traits->>k);
  end if;
  return null;
end $$;

create function private.matches_filters(
  u uuid, p_gender text, p_orientation text, p_status text) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.profiles where user_id = u
    and (p_gender is null or gender = p_gender)
    and (p_orientation is null or orientation = p_orientation)
    and (p_status is null or status = p_status))
$$;

-- ───────────── API de usuario ────────────────────────────────────────────────

create function public.get_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', u.id, 'username', private.username(u.email), 'role', private.role_of(u.id),
    'profile', private.profile_json(u.id), 'test', private.test_json(u.id))
  from auth.users u where u.id = private.uid()
$$;

create function public.submit_profile(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.uid();
begin
  if exists (select 1 from public.profiles where user_id = u) then
    raise exception 'already_submitted'; end if;
  if (p->>'consent') is distinct from 'true' then raise exception 'consent_required'; end if;
  perform private.write_profile(u, p);
end $$;

create function public.submit_test(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.uid();
begin
  -- Bloquea el perfil propio: dos envíos a la vez no pueden sobrescribirse.
  perform 1 from public.profiles where user_id = u for update;
  if not found then raise exception 'profile_required'; end if;
  if exists (select 1 from public.tests where user_id = u) then
    raise exception 'already_submitted'; end if;
  perform private.write_test(u, p);
  perform private.recompute_user(u);
end $$;

create function public.get_ranking(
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

  return jsonb_build_object('event_at', v_event, 'now', now(), 'rows', v_rows);
end $$;

create function public.get_user_profile(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  u uuid := private.uid();
  r record;
begin
  select * into r from private.ranked(u) x where x.other = p_id;
  -- Misma respuesta si no existe que si es tu top 1 bloqueado.
  if r.other is null
    or (r.pos = 1 and not exists (select 1 from public.reveals where user_id = u))
  then raise exception 'not_found'; end if;
  return jsonb_build_object('profile', private.profile_json(p_id),
    'pos', r.pos, 'pct', round(r.pct, 1), 'best', private.best_match(u, p_id));
end $$;

create function public.open_gift() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := private.uid();
  v_first boolean;
begin
  if now() < (select event_at from public.settings) then raise exception 'too_early'; end if;
  insert into public.reveals (user_id, match_id, pct)
    select u, other, pct from private.ranked(u) where pos = 1
    on conflict (user_id) do nothing;
  v_first := found;
  if not exists (select 1 from public.reveals where user_id = u) then
    raise exception 'not_found'; end if;
  return (select jsonb_build_object('id', r.match_id, 'name', p.full_name,
      'pct', round(r.pct, 1), 'first', v_first)
    from public.reveals r join public.profiles p on p.user_id = r.match_id
    where r.user_id = u);
end $$;

-- ───────────── API de administración ─────────────────────────────────────────

create function public.admin_list_users() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object(
      'id', u.id, 'username', private.username(u.email), 'role', r.role,
      'name', p.full_name, 'has_test', t.user_id is not null)
      order by p.full_name nulls last, u.email), '[]')
    from auth.users u
    left join public.roles r on r.user_id = u.id
    left join public.profiles p on p.user_id = u.id
    left join public.tests t on t.user_id = u.id);
end $$;

create function public.admin_get_user(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select jsonb_build_object('id', u.id, 'username', private.username(u.email),
      'role', private.role_of(u.id), 'profile', private.profile_json(u.id),
      'test', private.test_json(u.id))
    from auth.users u where u.id = p_id);
end $$;

create function public.admin_save_profile(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if not exists (select 1 from public.profiles where user_id = p_id) then
    raise exception 'not_found'; end if;
  perform private.write_profile(p_id, p);
  perform private.recompute_user(p_id);
  perform private.log('save_profile', p_id);
end $$;

create function public.admin_save_test(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if not exists (select 1 from public.tests where user_id = p_id) then
    raise exception 'not_found'; end if;
  perform private.write_test(p_id, p);
  perform private.recompute_user(p_id);
  perform private.log('save_test', p_id);
end $$;

create function public.admin_ranking(
  p_id uuid, p_gender text default null, p_orientation text default null, p_status text default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('pos', r.pos, 'id', r.other,
      'name', p.full_name, 'pct', round(r.pct, 1)) order by r.pos), '[]')
    from private.ranked(p_id) r join public.profiles p on p.user_id = r.other
    where private.matches_filters(r.other, p_gender, p_orientation, p_status));
end $$;

create function public.admin_list_answers() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'tags', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', id, 'es', name_es, 'va', name_va) order by id), '[]') from public.tags),
    'answers', (select coalesce(jsonb_agg(jsonb_build_object('id', t.user_id, 'name', p.full_name,
        'text', t.dealbreaker, 'reviewed', t.dealbreaker_reviewed,
        'tags', array(select tag_id from public.answer_tags x where x.user_id = t.user_id))
        order by t.dealbreaker_reviewed, t.submitted_at), '[]')
      from public.tests t join public.profiles p using (user_id)));
end $$;

create function public.admin_tag_answer(p_id uuid, p_tags bigint[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.tests set dealbreaker_reviewed = true where user_id = p_id;
  if not found then raise exception 'not_found'; end if;
  delete from public.answer_tags where user_id = p_id;
  insert into public.answer_tags (user_id, tag_id)
    select p_id, id from public.tags where id = any(p_tags);
  perform private.recompute_user(p_id);
  perform private.log('tag_answer', p_id);
end $$;

create function public.admin_add_tag(p_es text, p_va text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  perform private.require_admin();
  if length(btrim(coalesce(p_es, ''))) not between 1 and 60
    or length(btrim(coalesce(p_va, ''))) not between 1 and 60
    or exists (select 1 from public.tags where lower(name_es) = lower(btrim(p_es)))
  then raise exception 'invalid_tag'; end if;
  insert into public.tags (name_es, name_va) values (btrim(p_es), btrim(p_va)) returning id into v_id;
  perform private.log('add_tag', null);
  return v_id;
end $$;

create function public.admin_delete_tag(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  delete from public.tags where id = p_id;
  perform private.recompute_all();
  perform private.log('delete_tag', null);
end $$;

-- Parejas con el mismo tema principal y comentarios distintos.
create function public.admin_list_comments(p_reviewed boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (
    with pairs as (
      select x.user_id a, y.user_id b, x.top_topic topic, x.top_comment ca, y.top_comment cb, c.pct
      from public.tests x
      join public.tests y on x.user_id < y.user_id and x.top_topic = y.top_topic
      left join public.comment_reviews c on c.a = x.user_id and c.b = y.user_id
      where (c.pct is not null) = p_reviewed
        and (p_reviewed or not private.same_comment(x.top_comment, y.top_comment))
    ), page as (
      select * from pairs order by topic, lower(ca), lower(cb), a, b limit 50
    )
    select jsonb_build_object('total', (select count(*) from pairs),
      'pairs', (select coalesce(jsonb_agg(jsonb_build_object('a', g.a, 'b', g.b, 'topic', g.topic,
          'name_a', pa.full_name, 'name_b', pb.full_name,
          'comment_a', g.ca, 'comment_b', g.cb, 'pct', g.pct)
          order by g.topic, lower(g.ca), lower(g.cb), g.a, g.b), '[]')
        from page g join public.profiles pa on pa.user_id = g.a
        join public.profiles pb on pb.user_id = g.b)));
end $$;

create function public.admin_review_comment(p_a uuid, p_b uuid, p_pct int) returns void
language plpgsql security definer set search_path = '' as $$
declare v_a uuid := least(p_a, p_b); v_b uuid := greatest(p_a, p_b);
begin
  perform private.require_admin();
  if p_pct is null or p_pct not between 0 and 100 then raise exception 'invalid_pct'; end if;
  if (select count(distinct user_id) = 2 and count(distinct top_topic) = 1
      from public.tests where user_id in (v_a, v_b)) is not true
  then raise exception 'not_found'; end if;
  insert into public.comment_reviews (a, b, pct) values (v_a, v_b, p_pct)
    on conflict (a, b) do update set pct = excluded.pct;
  perform private.recompute_user(v_a);
  perform private.log('review_comment', v_a);
end $$;

create function public.admin_get_event() returns timestamptz
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select event_at from public.settings);
end $$;

create function public.admin_set_event(p_at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if p_at is null then raise exception 'invalid_date'; end if;
  update public.settings set event_at = p_at where id;
  perform private.log('set_event', null);
end $$;

create function public.admin_set_role(p_id uuid, p_admin boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.role_of(private.uid()) is distinct from 'superadmin'
    or private.role_of(p_id) = 'superadmin' then raise exception 'forbidden'; end if;
  if p_admin then
    insert into public.roles (user_id, role) values (p_id, 'admin') on conflict do nothing;
  else
    delete from public.roles where user_id = p_id;
  end if;
  perform private.log(case when p_admin then 'grant_admin' else 'revoke_admin' end, p_id);
end $$;

-- La usa la función admin-users con la sesión de quien llama: comprueba si puede
-- cambiar la contraseña de esa cuenta o borrarla, y deja constancia.
create function public.admin_authorize_account(p_id uuid, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_me text := private.role_of(private.uid()); v_target text := private.role_of(p_id);
begin
  if v_me is null or p_action not in ('reset_password', 'delete_account')
    or v_target = 'superadmin'
    or (v_target = 'admin' and v_me <> 'superadmin')
  then raise exception 'forbidden'; end if;
  perform private.log(p_action, p_id);
end $$;

-- ───────────── Permisos ──────────────────────────────────────────────────────

revoke execute on all functions in schema private from public;
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
           where p.pronamespace = 'public'::regnamespace
             and (p.proname in ('get_me', 'submit_profile', 'submit_test', 'get_ranking',
                                'get_user_profile', 'open_gift') or p.proname like 'admin\_%') loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
