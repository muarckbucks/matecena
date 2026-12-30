-- Un comentario de la pregunta 1 puede tener varias etiquetas. Basta con compartir
-- una para llevarse los 100 puntos.

create table public.test_comment_tags (
  user_id uuid references public.tests(user_id) on delete cascade,
  tag_id bigint references public.comment_tags(id) on delete cascade,
  primary key (user_id, tag_id)
);
create index on public.test_comment_tags (tag_id);
alter table public.test_comment_tags enable row level security;
revoke all on public.test_comment_tags from anon, authenticated;

-- Se conservan las etiquetas ya puestas.
insert into public.test_comment_tags (user_id, tag_id)
  select user_id, top_tag_id from public.tests where top_tag_id is not null;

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
      delete from public.test_comment_tags where user_id = u;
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

  -- 1. Importancia: los 100 puntos si coincide el tema y comparten alguna etiqueta.
  -- Si no, 70 por parecido de las notas + 10 por elegir el mismo tema.
  if tu.top_topic = tv.top_topic and exists (
    select 1 from public.test_comment_tags x join public.test_comment_tags y using (tag_id)
    where x.user_id = u and y.user_id = v) then
    points := points + 100;
  else
    select sum(abs((tu.importance->>k)::int - (tv.importance->>k)::int)) into n
    from unnest(private.topics()) k;
    points := points + 70 * (1 - n / 90.0);
    if tu.top_topic = tv.top_topic then
      points := points + 10;
      if (select count(distinct user_id) from public.test_comment_tags where user_id in (u, v)) < 2 then
        max_points := max_points - 20;
      end if;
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

create or replace function private.is_ready(u uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from public.tests
    where user_id = u and dealbreaker_reviewed)
    and exists (select 1 from public.test_comment_tags where user_id = u)
$$;

create or replace function public.admin_list_comments() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'tags', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'topic', topic,
        'es', name_es, 'va', name_va) order by lower(name_es)), '[]') from public.comment_tags),
    'comments', (select coalesce(jsonb_agg(jsonb_build_object('id', t.user_id, 'name', p.full_name,
        'topic', t.top_topic, 'text', t.top_comment, 
        'tags', array(select x.tag_id from public.test_comment_tags x where x.user_id = t.user_id))
        order by t.top_topic, lower(t.top_comment), t.user_id), '[]')
      from public.tests t join public.profiles p using (user_id)));
end $$;

drop function public.admin_tag_comment(uuid, bigint);
create function public.admin_tag_comment(p_id uuid, p_tags bigint[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_topic text;
begin
  perform private.require_admin();
  select top_topic into v_topic from public.tests where user_id = p_id for update;
  -- Todas las etiquetas tienen que existir y ser del tema de esta persona.
  if v_topic is null or p_tags is null or exists (
    select 1 from unnest(p_tags) x
    where not exists (select 1 from public.comment_tags g where g.id = x and g.topic = v_topic))
  then raise exception 'not_found'; end if;
  delete from public.test_comment_tags where user_id = p_id;
  insert into public.test_comment_tags (user_id, tag_id) select distinct p_id, x from unnest(p_tags) x;
  perform private.recompute_user(p_id);
  perform private.log('tag_comment', p_id);
end $$;
revoke execute on function public.admin_tag_comment(uuid, bigint[]) from public, anon;
grant execute on function public.admin_tag_comment(uuid, bigint[]) to authenticated;

alter table public.tests drop column top_tag_id;
