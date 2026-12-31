-- Ranking limitado a 20 personas hasta la revelación, sin los temas «amistades» y «familia»,
-- y al menos un apellido en el nombre.

create or replace function private.topics() returns text[] language sql immutable set search_path = '' as $$
  select array['reading','music','sport','party','studies','films','fashion'] $$;
-- Ya no se pueden elegir, pero quien los tenía de tema principal los conserva.
create function private.old_topics() returns text[] language sql immutable set search_path = '' as $$
  select array['friends','family'] $$;
revoke execute on function private.old_topics() from public;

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
  v_give text[];
  v_receive text[];
  k text;
  best int := 0;
  old public.tests;
begin
  if jsonb_typeof(imp) is distinct from 'object' or jsonb_typeof(tr) is distinct from 'object'
    or jsonb_typeof(p->'value_order') is distinct from 'array'
    or jsonb_typeof(p->'departments') is distinct from 'array'
    or jsonb_typeof(p->'love_give') is distinct from 'array'
    or jsonb_typeof(p->'love_receive') is distinct from 'array'
  then raise exception 'invalid_test'; end if;

  select * into old from public.tests where user_id = u;
  -- Una página abierta desde antes todavía manda las notas de los temas retirados.
  imp := imp - private.old_topics();
  if v_top = any(private.old_topics()) and v_top is distinct from old.top_topic then
    raise exception 'outdated'; end if;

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
  v_give := array(select jsonb_array_elements_text(p->'love_give'));
  v_receive := array(select jsonb_array_elements_text(p->'love_receive'));
  if not private.is_permutation(v_values, private.values_list())
    or not private.is_permutation(v_give, private.love_languages())
    or not private.is_permutation(v_receive, private.love_languages())
    or not coalesce(p->>'partner' = any(private.partner_options()), false)
    or cardinality(v_deps) <> 2 or not v_deps <@ private.departments()
    or not coalesce(v_top = any(private.topics() || private.old_topics()), false)
    or (imp->>v_top)::int <> best
    or length(v_comment) not between 1 and 200
    or length(v_deal) not between 1 and 1000
  then raise exception 'invalid_test'; end if;

  insert into public.tests as t
    (user_id, importance, top_topic, top_comment, value_order, departments, traits, dealbreaker,
     love_give, love_receive, partner)
  values (u, imp, v_top, v_comment, v_values, v_deps, tr, v_deal,
    v_give, v_receive, p->>'partner')
  on conflict (user_id) do update set
    importance = excluded.importance, top_topic = excluded.top_topic,
    top_comment = excluded.top_comment, value_order = excluded.value_order,
    departments = excluded.departments, traits = excluded.traits,
    dealbreaker = excluded.dealbreaker,
    love_give = excluded.love_give, love_receive = excluded.love_receive, partner = excluded.partner;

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

create or replace function public.admin_add_comment_tag(p_topic text, p_es text, p_va text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_id bigint;
  v_es text := btrim(coalesce(p_es, ''));
  v_va text := btrim(coalesce(p_va, ''));
begin
  perform private.require_admin();
  if not coalesce(p_topic = any(private.topics() || private.old_topics()), false)
    or length(v_es) not between 1 and 60 or length(v_va) not between 1 and 60
    or exists (select 1 from public.comment_tags where topic = p_topic and lower(name_es) = lower(v_es))
  then raise exception 'invalid_tag'; end if;
  insert into public.comment_tags (topic, name_es, name_va) values (p_topic, v_es, v_va)
    returning id into v_id;
  perform private.log('add_comment_tag', null);
  return v_id;
end $$;

create or replace function private.write_profile(u uuid, p jsonb) returns void
language plpgsql set search_path = '' as $$
declare
  v_name text := btrim(regexp_replace(coalesce(p->>'full_name', ''), '\s+', ' ', 'g'));
  v_year int;
  v_loc text := btrim(regexp_replace(coalesce(p->>'locality', ''), '\s+', ' ', 'g'));
  v_go text := nullif(btrim(coalesce(p->>'gender_other', '')), '');
  v_oo text := nullif(btrim(coalesce(p->>'orientation_other', '')), '');
begin
  if coalesce(p->>'birth_year', '') !~ '^\d{4}$' then raise exception 'invalid_profile'; end if;
  v_year := (p->>'birth_year')::int;
  if p->>'gender' is distinct from 'other' then v_go := null; end if;
  if p->>'orientation' is distinct from 'other' then v_oo := null; end if;
  if v_name !~ '\S \S' then raise exception 'surname_required'; end if;
  if length(v_name) not between 2 and 80
    or length(v_loc) not between 2 and 60
    or v_year not between 1930 and extract(year from now())::int - 17
    or not coalesce(p->>'course' in ('1','2','3','4','5','master','phd'), false)
    or not coalesce(p->>'gender' in ('man','woman','nonbinary','undisclosed','other'), false)
    or not coalesce(p->>'orientation' in ('hetero','homo','bi','pan','ace','other','undisclosed'), false)
    or not coalesce(p->>'status' in ('single','couple','complicated'), false)
    or (p->>'gender' = 'other' and v_go is null) or length(v_go) > 40
    or (p->>'orientation' = 'other' and v_oo is null) or length(v_oo) > 40
  then raise exception 'invalid_profile'; end if;

  insert into public.profiles as x
    (user_id, full_name, locality, birth_year, course, orientation, orientation_other, gender, gender_other, status)
  values (u, v_name, v_loc, v_year, p->>'course', p->>'orientation', v_oo, p->>'gender', v_go, p->>'status')
  on conflict (user_id) do update set
    full_name = excluded.full_name, locality = excluded.locality, birth_year = excluded.birth_year, course = excluded.course,
    orientation = excluded.orientation, orientation_other = excluded.orientation_other,
    gender = excluded.gender, gender_other = excluded.gender_other, status = excluded.status;
end $$;

create or replace function private.pair_score(u uuid, v uuid, out points numeric, out max_points numeric)
language plpgsql stable set search_path = '' as $$
declare
  tu public.tests; tv public.tests;
  dy int; n int; m int;
begin
  select * into strict tu from public.tests where user_id = u;
  select * into strict tv from public.tests where user_id = v;
  max_points := 580;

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
    points := points + 70 * (1 - n / 70.0);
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

  -- 6 y 7. Lenguajes del amor: 70. Lo que da cada persona frente a lo que quiere la otra.
  points := points + 35 * (1 - private.inversions(tu.love_give, tv.love_receive) / 10.0)
                   + 35 * (1 - private.inversions(tv.love_give, tu.love_receive) / 10.0);

  -- 8. Pareja que le gustaría: 70 si coinciden, 35 si son contiguas, 0 si son los extremos
  points := points + 70 - 35 * abs(array_position(private.partner_options(), tu.partner)
                                 - array_position(private.partner_options(), tv.partner));

  -- Puntos extra que hayan dado los administradores
  points := points + coalesce((select x.points from public.pair_bonus x
    where x.a = least(u, v) and x.b = greatest(u, v)), 0);
end $$;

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
        'state', case when now() >= v_event then 'gift' else 'locked' end,
        'clues', private.clues(u, r.other))
    else
      jsonb_build_object('pos', r.pos, 'pct', round(r.pct, 1), 'state', 'open',
        'id', r.other, 'name', p.full_name)
    end order by r.pos), '[]') into v_rows
  from private.ranked(u) r join public.profiles p on p.user_id = r.other
  where (r.pos <= 20 or now() >= v_event)
    and (not v_filtered
      or (r.pos > 1 and private.matches_filters(r.other, p_gender, p_orientation, p_status)));

  return jsonb_build_object('event_at', v_event, 'now', now(),
    'dates', (select jsonb_build_object('year', clue_year_at, 'locality', clue_locality_at, 'top', event_at)
              from public.settings),
    'rows', v_rows,
    'limited', now() < v_event and exists (select 1 from private.ranked(u) where pos > 20),
    'pending', not v_open and not private.is_ready(u));
end $$;

create or replace function public.get_user_profile(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  u uuid := private.uid();
  r record;
begin
  select * into r from private.ranked(u) x where x.other = p_id;
  -- Misma respuesta si no existe que si es tu top 1 bloqueado o está fuera de los 20 primeros.
  if r.other is null
    or (r.pos > 20 and now() < (select event_at from public.settings))
    or (r.pos = 1 and not exists (select 1 from public.reveals where user_id = u))
  then raise exception 'not_found'; end if;
  return jsonb_build_object('profile', private.profile_json(p_id),
    'pos', r.pos, 'pct', round(r.pct, 1), 'best', private.best_match(u, p_id));
end $$;

-- Los tests ya hechos se conservan enteros, salvo las notas de esos dos temas.
do $$
begin
  if exists (select 1 from public.tests) then
    update public.tests set importance = importance - private.old_topics() where true;
    perform private.recompute_all();
  end if;
end $$;
