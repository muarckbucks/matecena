-- Localidad, lenguajes del amor, tipo de pareja y dos pistas antes de revelar el top 1.
-- El máximo pasa de 440 a 580 puntos.

-- Los tests anteriores no tienen las preguntas nuevas: se repiten. Con ellos se van sus
-- puntuaciones y las etiquetas asignadas; las cuentas, los perfiles y la lista de etiquetas no.
delete from public.tests where true;

alter table public.profiles add column locality text;
alter table public.tests
  add column love_give text[] not null,
  add column love_receive text[] not null,
  add column partner text not null;
alter table public.pair_bonus drop constraint pair_bonus_points_check;
alter table public.pair_bonus add constraint pair_bonus_points_check check (points > 0 and points <= 580);

alter table public.settings add column clue_year_at timestamptz, add column clue_locality_at timestamptz;
update public.settings set
  signup_until = '2027-02-07 20:00 Europe/Madrid',
  clue_year_at = '2027-02-09 20:00 Europe/Madrid',
  clue_locality_at = '2027-02-10 20:00 Europe/Madrid',
  event_at = '2027-02-11 20:00 Europe/Madrid'
  where id;
alter table public.settings
  alter column clue_year_at set not null, alter column clue_locality_at set not null;

create table public.clue_opens (
  user_id uuid references public.tests(user_id) on delete cascade,
  clue text check (clue in ('year', 'locality')),
  opened_at timestamptz not null default now(),
  primary key (user_id, clue)
);
alter table public.clue_opens enable row level security;
revoke all on public.clue_opens from anon, authenticated;

create function private.love_languages() returns text[] language sql immutable set search_path = '' as $$
  select array['words','time','gifts','service','touch'] $$;
-- De más a menos compromiso: el orden cuenta para la puntuación.
create function private.partner_options() returns text[] language sql immutable set search_path = '' as $$
  select array['most_important','travel','friendship'] $$;

-- Cuántas parejas de elementos están en orden contrario en las dos listas.
create function private.inversions(x text[], y text[]) returns int
language sql immutable set search_path = '' as $$
  select count(*)::int from generate_subscripts(x, 1) i, generate_subscripts(x, 1) j
  where i < j and array_position(y, x[i]) > array_position(y, x[j])
$$;

-- Desde la primera pista no cambia ninguna puntuación, y así tampoco ningún top 1.
create function private.is_frozen() returns boolean
language sql stable set search_path = '' as $$
  select now() >= clue_year_at from public.settings
$$;
create function private.require_not_frozen() returns void
language plpgsql stable set search_path = '' as $$
begin
  if private.is_frozen() then raise exception 'scores_frozen'; end if;
end $$;

create function private.clue_value(p_clue text, p_match uuid) returns text
language sql stable set search_path = '' as $$
  select case p_clue when 'year' then birth_year::text when 'locality' then locality end
  from public.profiles where user_id = p_match
$$;

-- El valor de cada pista solo viaja al navegador cuando ya se ha abierto.
create function private.clues(u uuid, p_match uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_object_agg(c.clue, case
    when now() < c.at then jsonb_build_object('state', 'waiting')
    when exists (select 1 from public.clue_opens x where x.user_id = u and x.clue = c.clue)
      then jsonb_build_object('state', 'open', 'value', private.clue_value(c.clue, p_match))
    else jsonb_build_object('state', 'ready') end)
  from public.settings s
  cross join lateral (values ('year', s.clue_year_at), ('locality', s.clue_locality_at)) c(clue, at)
$$;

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

create or replace function private.profile_json(u uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('full_name', full_name, 'locality', locality, 'birth_year', birth_year, 'course', course,
    'orientation', orientation, 'orientation_other', orientation_other,
    'gender', gender, 'gender_other', gender_other, 'status', status)
  from public.profiles where user_id = u
$$;

create or replace function private.test_json(u uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('importance', importance, 'top_topic', top_topic,
    'top_comment', top_comment, 'value_order', value_order, 'departments', departments,
    'traits', traits, 'dealbreaker', dealbreaker,
    'love_give', love_give, 'love_receive', love_receive, 'partner', partner)
  from public.tests where user_id = u
$$;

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
    or not coalesce(v_top = any(private.topics()), false)
    or (imp->>v_top)::int <> best
    or length(v_comment) not between 1 and 200
    or length(v_deal) not between 1 and 1000
  then raise exception 'invalid_test'; end if;

  select * into old from public.tests where user_id = u;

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

create or replace function private.recompute_user(u uuid) returns void
language plpgsql set search_path = '' as $$
begin
  perform private.require_not_frozen();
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
  perform private.require_not_frozen();
  perform pg_advisory_xact_lock(4021402);
  delete from public.scores where true;
  insert into public.scores (a, b, points, max_points, pct)
  select x.user_id, y.user_id, s.points, s.max_points, least(100, round(100 * s.points / s.max_points, 4))
  from public.tests x join public.tests y on x.user_id < y.user_id
  cross join lateral private.pair_score(x.user_id, y.user_id) s;
end $$;

create or replace function public.admin_save_profile(p_id uuid, p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_year int;
begin
  perform private.require_admin();
  select birth_year into v_year from public.profiles where user_id = p_id for update;
  if not found then raise exception 'not_found'; end if;
  perform private.write_profile(p_id, p);
  -- Del perfil solo puntúa el año: lo demás se puede corregir incluso con todo bloqueado.
  if v_year is distinct from (select birth_year from public.profiles where user_id = p_id) then
    perform private.recompute_user(p_id);
  end if;
  perform private.log('save_profile', p_id);
end $$;

create or replace function public.admin_set_hidden(p_id uuid, p_hidden boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if private.role_of(private.uid()) is distinct from 'superadmin' then raise exception 'forbidden'; end if;
  perform private.require_not_frozen();
  if p_hidden then
    insert into public.hidden_users (user_id) values (p_id) on conflict do nothing;
    -- Quien ya la tuviera como top 1 vuelve a tener un regalo por abrir.
    delete from public.reveals where match_id = p_id;
  else
    delete from public.hidden_users where user_id = p_id;
  end if;
  perform private.log(case when p_hidden then 'hide_user' else 'show_user' end, p_id);
end $$;

create or replace function public.admin_set_bonus(p_a uuid, p_b uuid, p_points numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare v_a uuid := least(p_a, p_b); v_b uuid := greatest(p_a, p_b);
begin
  perform private.require_admin();
  if p_points is null or p_points not between 0 and 580 then raise exception 'invalid_bonus'; end if;
  if not exists (select 1 from public.scores where a = v_a and b = v_b) then
    raise exception 'not_found'; end if;
  delete from public.pair_bonus where a = v_a and b = v_b;
  if p_points > 0 then insert into public.pair_bonus (a, b, points) values (v_a, v_b, p_points); end if;
  perform private.recompute_user(v_a);
  perform private.log('set_bonus', p_a);
  perform private.log('set_bonus', p_b);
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
  if (select locality from public.profiles where user_id = u) is null then
    raise exception 'locality_required'; end if;
  perform private.write_test(u, p);
  perform private.recompute_user(u);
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
  where not v_filtered
     or (r.pos > 1 and private.matches_filters(r.other, p_gender, p_orientation, p_status));

  return jsonb_build_object('event_at', v_event, 'now', now(),
    'dates', (select jsonb_build_object('year', clue_year_at, 'locality', clue_locality_at, 'top', event_at)
              from public.settings),
    'rows', v_rows,
    'pending', not v_open and not private.is_ready(u));
end $$;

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
    'frozen', private.is_frozen(),
    'untagged_answers', case when private.role_of(u.id) is null then 0 else
      (select count(*) from public.tests where not dealbreaker_reviewed) end,
    'untagged_comments', case when private.role_of(u.id) is null then 0 else
      (select count(*) from public.tests t where not exists (
        select 1 from public.test_comment_tags x where x.user_id = t.user_id)) end)
  from auth.users u where u.id = private.uid()
$$;

create function public.open_clue(p_clue text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := private.uid();
  v_at timestamptz;
  v_match uuid;
begin
  select case p_clue when 'year' then clue_year_at when 'locality' then clue_locality_at end
    into v_at from public.settings;
  if v_at is null then raise exception 'not_found'; end if;
  if now() < v_at then raise exception 'too_early'; end if;
  select other into v_match from private.ranked(u) where pos = 1;
  if v_match is null then raise exception 'not_found'; end if;
  insert into public.clue_opens (user_id, clue) values (u, p_clue) on conflict do nothing;
  return private.clue_value(p_clue, v_match);
end $$;

-- Para perfiles creados antes de que se pidiera la localidad.
create function public.submit_locality(p_locality text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  u uuid := private.uid();
  v_loc text := btrim(regexp_replace(coalesce(p_locality, ''), '\s+', ' ', 'g'));
begin
  perform private.require_signup_open();
  if length(v_loc) not between 2 and 60 then raise exception 'invalid_profile'; end if;
  update public.profiles set locality = v_loc where user_id = u and locality is null;
  if not found then raise exception 'already_submitted'; end if;
end $$;

drop function public.admin_get_dates();
drop function public.admin_set_dates(timestamptz, timestamptz);

create function public.admin_get_dates() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return (select jsonb_build_object('signup', signup_until, 'year', clue_year_at,
    'locality', clue_locality_at, 'top', event_at) from public.settings);
end $$;

create function public.admin_set_dates(
  p_signup timestamptz, p_year timestamptz, p_locality timestamptz, p_top timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.require_admin();
  if (p_signup <= p_year and p_year <= p_locality and p_locality <= p_top) is not true then
    raise exception 'invalid_dates'; end if;
  update public.settings set signup_until = p_signup, clue_year_at = p_year,
    clue_locality_at = p_locality, event_at = p_top where id;
  perform private.log('set_dates', null);
end $$;

revoke execute on all functions in schema private from public;
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
           where p.pronamespace = 'public'::regnamespace
             and (p.proname in ('open_clue', 'submit_locality') or p.proname like 'admin\_%') loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
