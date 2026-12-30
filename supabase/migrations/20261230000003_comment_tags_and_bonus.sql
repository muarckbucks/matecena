-- Los comentarios de la pregunta 1 se etiquetan uno a uno (antes se puntuaban por
-- parejas) y los administradores pueden dar puntos extra a cualquier pareja.

drop function public.admin_list_comments(boolean);
drop function public.admin_review_comment(uuid, uuid, int);

create table public.comment_tags (
  id bigint generated always as identity primary key,
  topic text not null,
  name_es text not null,
  name_va text not null
);
create unique index on public.comment_tags (topic, lower(name_es));

alter table public.tests
  add column top_tag_id bigint references public.comment_tags(id) on delete set null;

create table public.pair_bonus (
  a uuid references public.tests(user_id) on delete cascade,
  b uuid references public.tests(user_id) on delete cascade,
  points numeric not null check (points > 0 and points <= 440),
  primary key (a, b),
  check (a < b)
);
create index on public.pair_bonus (b);

alter table public.comment_tags enable row level security;
alter table public.pair_bonus enable row level security;
revoke all on public.comment_tags, public.pair_bonus from anon, authenticated;

create or replace function private.write_test(u uuid, p jsonb) returns void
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
      update public.tests set top_tag_id = null where user_id = u;
    end if;
    if old.dealbreaker is distinct from v_deal then
      delete from public.answer_tags where user_id = u;
      update public.tests set dealbreaker_reviewed = false where user_id = u;
    end if;
  end if;
end $$;

create or replace function private.pair_score(u uuid, v uuid, out points numeric, out max_points numeric)
language plpgsql stable set search_path = '' as $$
declare
  tu public.tests; tv public.tests;
  dy int; n int; m int;
begin
  select * into strict tu from public.tests where user_id = u;
  select * into strict tv from public.tests where user_id = v;
  max_points := 440;

  -- Año de nacimiento: 100
  select abs(x.birth_year - y.birth_year) into dy
  from public.profiles x, public.profiles y where x.user_id = u and y.user_id = v;
  points := case dy when 0 then 100 when 1 then 80 when 2 then 50 when 3 then 20 else 0 end;

  -- 1. Importancia: los 100 puntos si coinciden tema y etiqueta del comentario.
  -- Si no, 70 por parecido de las notas + 10 por elegir el mismo tema.
  if tu.top_topic = tv.top_topic and tu.top_tag_id = tv.top_tag_id then
    points := points + 100;
  else
    select sum(abs((tu.importance->>k)::int - (tv.importance->>k)::int)) into n
    from unnest(private.topics()) k;
    points := points + 70 * (1 - n / 90.0);
    if tu.top_topic = tv.top_topic then
      points := points + 10;
      if tu.top_tag_id is null or tv.top_tag_id is null then max_points := max_points - 20; end if;
    end if;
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

  -- Puntos extra que hayan dado los administradores
  points := points + coalesce((select x.points from public.pair_bonus x
    where x.a = least(u, v) and x.b = greatest(u, v)), 0);
end $$;

create or replace function private.recompute_user(u uuid) returns void
language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(4021402);
  delete from public.scores where a = u or b = u;
  insert into public.scores (a, b, points, max_points, pct)
  select least(u, t.user_id), greatest(u, t.user_id), s.points, s.max_points,
         least(100, round(100 * s.points / s.max_points, 4))
  from public.tests t cross join lateral private.pair_score(u, t.user_id) s
  where t.user_id <> u and exists (select 1 from public.tests where user_id = u);
end $$;

create or replace function private.recompute_all() returns void
language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(4021402);
  delete from public.scores where true;
  insert into public.scores (a, b, points, max_points, pct)
  select x.user_id, y.user_id, s.points, s.max_points, least(100, round(100 * s.points / s.max_points, 4))
  from public.tests x join public.tests y on x.user_id < y.user_id
  cross join lateral private.pair_score(x.user_id, y.user_id) s;
end $$;

-- Se ordena por la proporción sin recortar: los puntos extra desempatan por encima del 100 %.
create or replace function private.ranked(u uuid)
returns table (pos bigint, other uuid, pct numeric)
language sql stable set search_path = '' as $$
  select row_number() over (
           order by (r.match_id is not null) desc, s.points / s.max_points desc, md5(s.a::text || s.b::text)),
         o.id, coalesce(r.pct, s.pct)
  from public.scores s
  cross join lateral (select case when s.a = u then s.b else s.a end as id) o
  left join public.reveals r on r.user_id = u and r.match_id = o.id
  where s.a = u or s.b = u
$$;

create or replace function public.admin_ranking(
  p_id uuid, p_gender text default null, p_orientation text default null, p_status text default null)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select coalesce(jsonb_agg(jsonb_build_object('pos', r.pos, 'id', r.other,
      'name', p.full_name, 'pct', round(r.pct, 1),
      'bonus', coalesce(x.points, 0)) order by r.pos), '[]')
    from private.ranked(p_id) r join public.profiles p on p.user_id = r.other
    left join public.pair_bonus x on x.a = least(p_id, r.other) and x.b = greatest(p_id, r.other)
    where private.matches_filters(r.other, p_gender, p_orientation, p_status));
end $$;

drop table public.comment_reviews;
drop function private.same_comment(text, text);

create function public.admin_list_comments() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'tags', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'topic', topic,
        'es', name_es, 'va', name_va) order by lower(name_es)), '[]') from public.comment_tags),
    'comments', (select coalesce(jsonb_agg(jsonb_build_object('id', t.user_id, 'name', p.full_name,
        'topic', t.top_topic, 'text', t.top_comment, 'tag', t.top_tag_id)
        order by t.top_topic, lower(t.top_comment), t.user_id), '[]')
      from public.tests t join public.profiles p using (user_id)));
end $$;

create function public.admin_tag_comment(p_id uuid, p_tag bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  update public.tests t set top_tag_id = g.id
    from public.comment_tags g
    where t.user_id = p_id and g.id = p_tag and g.topic = t.top_topic;
  if not found then raise exception 'not_found'; end if;
  perform private.recompute_user(p_id);
  perform private.log('tag_comment', p_id);
end $$;

create function public.admin_add_comment_tag(p_topic text, p_es text, p_va text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint;
  v_es text := btrim(coalesce(p_es, ''));
  v_va text := btrim(coalesce(p_va, ''));
begin
  perform private.require_admin();
  if not coalesce(p_topic = any(private.topics()), false)
    or length(v_es) not between 1 and 60 or length(v_va) not between 1 and 60
    or exists (select 1 from public.comment_tags where topic = p_topic and lower(name_es) = lower(v_es))
  then raise exception 'invalid_tag'; end if;
  insert into public.comment_tags (topic, name_es, name_va) values (p_topic, v_es, v_va)
    returning id into v_id;
  perform private.log('add_comment_tag', null);
  return v_id;
end $$;

create function public.admin_delete_comment_tag(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  delete from public.comment_tags where id = p_id;
  perform private.recompute_all();
  perform private.log('delete_comment_tag', null);
end $$;

-- Fija los puntos extra de una pareja (0 los quita).
create function public.admin_set_bonus(p_a uuid, p_b uuid, p_points numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare v_a uuid := least(p_a, p_b); v_b uuid := greatest(p_a, p_b);
begin
  perform private.require_admin();
  if p_points is null or p_points not between 0 and 440 then raise exception 'invalid_bonus'; end if;
  if not exists (select 1 from public.scores where a = v_a and b = v_b) then
    raise exception 'not_found'; end if;
  delete from public.pair_bonus where a = v_a and b = v_b;
  if p_points > 0 then insert into public.pair_bonus (a, b, points) values (v_a, v_b, p_points); end if;
  perform private.recompute_user(v_a);
  perform private.log('set_bonus', p_a);
  perform private.log('set_bonus', p_b);
end $$;

revoke execute on all functions in schema private from public;
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
           where p.pronamespace = 'public'::regnamespace and p.proname like 'admin\_%' loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

select private.recompute_all();
