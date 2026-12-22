-- Spotlight schema (ARCHITECTURE §4). Only server code reads or writes these tables:
-- row level security is on everywhere with no policies, and the browser roles have no grants.

create table players (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (char_length(display_name) between 1 and 24),
  colour text not null check (colour in ('accent','record','good','info','peach','sky','pink','lime')),
  accessory text not null check (accessory in ('tuft','bun','glasses','curls','cap','bow','headphones','beanie')),
  birth_day smallint,
  birth_month smallint,
  adult_confirmed_at timestamptz not null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  check ((birth_day is null) = (birth_month is null)),
  check (birth_month is null or (birth_month between 1 and 12
    and birth_day between 1 and (array[31,29,31,30,31,30,31,31,30,31,30,31])[birth_month]))
);

-- A player is a person; an auth user is one browser or login belonging to them.
create table identities (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade
);
create index identities_player on identities(player_id);

create table groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 32),
  host_id uuid not null references players(id),
  timezone text not null,
  reveal_hour smallint not null default 21 check (reveal_hour between 18 and 23),
  streak integer not null default 0,
  best_streak integer not null default 0,
  invite_token text not null unique,
  created_at timestamptz not null default now()
);

create table memberships (
  group_id uuid not null references groups(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  joined_at timestamptz not null,
  left_at timestamptz,
  last_turn_at timestamptz,
  unique (group_id, player_id)
);
create index memberships_player on memberships(player_id);

create table questions (
  id uuid primary key default gen_random_uuid(),
  text_second text not null unique,
  text_third text not null check (position('{name}' in text_third) > 0),
  options text[] not null check (array_length(options, 1) = 4),
  category text not null,
  active boolean not null default true
);

create table rounds (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups(id) on delete cascade,
  kind text not null check (kind in ('teaser','daily')),
  day date,
  question_id uuid not null references questions(id),
  -- The question that was swapped away, so that it is not asked again soon.
  swapped_from uuid references questions(id),
  spotlight_id uuid not null references players(id),
  opens_at timestamptz not null,
  reveals_at timestamptz,
  finished_at timestamptz,
  outcome text check (outcome in ('revealed','skipped')),
  swapped boolean not null default false,
  posted_by uuid references players(id),
  posted_at timestamptz,
  created_at timestamptz not null default now(),
  check (kind = 'teaser' or (day is not null and reveals_at is not null)),
  check ((finished_at is null) = (outcome is null))
);
create unique index rounds_one_per_day on rounds(group_id, day) where kind = 'daily';
create unique index rounds_one_unfinished on rounds(group_id) where kind = 'daily' and finished_at is null;
create unique index rounds_one_teaser on rounds(group_id) where kind = 'teaser';
create index rounds_group_finished on rounds(group_id, finished_at desc);

create table media (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references players(id) on delete cascade,
  storage_path text,
  mime text not null,
  bytes integer not null,
  duration_ms integer,
  status text not null check (status in ('uploading','ready','failed')),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index media_owner on media(owner_id);

create table answers (
  round_id uuid primary key references rounds(id) on delete cascade,
  choice smallint not null check (choice between 0 and 3),
  text text check (char_length(text) <= 200),
  media_id uuid unique references media(id),
  created_at timestamptz not null,
  -- Set when the author or the host takes the clip out of the story.
  removed_at timestamptz
);

create table guesses (
  round_id uuid not null references rounds(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  choice smallint not null check (choice between 0 and 3),
  created_at timestamptz not null,
  unique (round_id, player_id)
);
create index guesses_player on guesses(player_id);

create table seat_links (
  token_hash text primary key,
  group_id uuid not null references groups(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  expires_at timestamptz not null,
  used_at timestamptz
);

create table reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references players(id) on delete cascade,
  round_id uuid not null references rounds(id) on delete cascade,
  created_at timestamptz not null,
  resolved_at timestamptz,
  unique (reporter_id, round_id)
);

create table gift_requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references groups(id) on delete cascade,
  requester_id uuid not null references players(id) on delete cascade,
  for_player_id uuid not null references players(id) on delete cascade,
  created_at timestamptz not null
);

create table rate_limits (
  key text not null,
  window_start timestamptz not null,
  count integer not null,
  primary key (key, window_start)
);

create table events (
  id bigint generated always as identity primary key,
  name text not null,
  player_id uuid references players(id) on delete set null,
  group_id uuid references groups(id) on delete set null,
  props jsonb not null default '{}',
  created_at timestamptz not null
);
create index events_name_time on events(name, created_at);

-- Access rules (ARCHITECTURE §5): deny everything to the browser roles.
alter table players enable row level security;
alter table identities enable row level security;
alter table groups enable row level security;
alter table memberships enable row level security;
alter table questions enable row level security;
alter table rounds enable row level security;
alter table media enable row level security;
alter table answers enable row level security;
alter table guesses enable row level security;
alter table seat_links enable row level security;
alter table reports enable row level security;
alter table gift_requests enable row level security;
alter table rate_limits enable row level security;
alter table events enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated, public;
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated, public;

-- One private bucket for audio, with no client policies. Uploads use signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('audio', 'audio', false, 2097152, array['audio/*', 'video/webm', 'video/mp4'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
