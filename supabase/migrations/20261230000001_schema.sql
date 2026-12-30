-- Tablas. Nadie las lee directamente: todo pasa por las funciones de la
-- siguiente migración.
create schema if not exists private;
revoke all on schema private from public;

create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null,
  birth_year int not null,
  course text not null,
  orientation text not null,
  orientation_other text,
  gender text not null,
  gender_other text,
  status text not null,
  consent_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create table public.tests (
  user_id uuid primary key references public.profiles(user_id) on delete cascade,
  importance jsonb not null,
  top_topic text not null,
  top_comment text not null,
  value_order text[] not null,
  departments text[] not null,
  traits jsonb not null,
  dealbreaker text not null,
  dealbreaker_reviewed boolean not null default false,
  submitted_at timestamptz not null default now()
);

create table public.roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'superadmin'))
);

create table public.tags (
  id bigint generated always as identity primary key,
  name_es text not null unique,
  name_va text not null
);

create table public.answer_tags (
  user_id uuid references public.tests(user_id) on delete cascade,
  tag_id bigint references public.tags(id) on delete cascade,
  primary key (user_id, tag_id)
);

-- En las tablas por pareja siempre se cumple a < b.
create table public.comment_reviews (
  a uuid references public.tests(user_id) on delete cascade,
  b uuid references public.tests(user_id) on delete cascade,
  pct int not null check (pct between 0 and 100),
  primary key (a, b),
  check (a < b)
);
create index on public.comment_reviews (b);

create table public.scores (
  a uuid references public.tests(user_id) on delete cascade,
  b uuid references public.tests(user_id) on delete cascade,
  points numeric not null,
  max_points numeric not null,
  pct numeric not null,
  primary key (a, b),
  check (a < b)
);
create index on public.scores (b);

-- Quién ha abierto ya su regalo, y con qué persona quedó fijado.
create table public.reveals (
  user_id uuid primary key references public.tests(user_id) on delete cascade,
  match_id uuid not null references public.tests(user_id) on delete cascade,
  pct numeric not null,
  opened_at timestamptz not null default now()
);

create table public.settings (
  id boolean primary key default true check (id),
  event_at timestamptz not null
);
insert into public.settings (event_at) values ('2027-02-14 20:00 Europe/Madrid');

create table public.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,
  action text not null,
  target uuid
);

insert into public.tags (name_es, name_va) values
  ('Infidelidad', 'Infidelitat'),
  ('Mentiras', 'Mentides'),
  ('Falta de respeto', 'Falta de respecte'),
  ('Violencia o maltrato', 'Violència o maltractament'),
  ('Control y celos', 'Control i gelosia'),
  ('Falta de comunicación', 'Falta de comunicació'),
  ('Falta de interés', 'Falta d''interés'),
  ('Egoísmo', 'Egoisme'),
  ('Ideología o valores opuestos', 'Ideologia o valors oposats'),
  ('Discriminación', 'Discriminació'),
  ('Falta de higiene', 'Falta d''higiene');

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
