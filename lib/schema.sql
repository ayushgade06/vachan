create table if not exists pages (
  id uuid primary key default gen_random_uuid(),
  reader_id text not null,
  previous_id uuid references pages(id) on delete set null,
  sample_id text,
  book_title text not null default '',
  author text not null default '',
  language text not null,
  source_url text,
  rights_basis text not null,
  image_key text,
  image_type text,
  parse_job_id text,
  status text not null check (status in ('parsing', 'review', 'reading', 'published', 'failed')),
  cursor int not null default 0,
  insights jsonb,
  created_at timestamptz not null default now()
);
create index if not exists pages_reader on pages (reader_id, created_at desc);

create table if not exists sentences (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references pages(id) on delete cascade,
  position int not null,
  paragraph int not null default 0,
  text text not null,
  original_text text not null,
  block_box jsonb,
  reading jsonb not null default '[]',
  unique (page_id, position)
);

create table if not exists segments (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references pages(id) on delete cascade,
  client_id text not null,
  sequence int not null,
  audio_key text not null,
  seconds real not null,
  words jsonb,
  result jsonb,
  status text not null default 'stored' check (status in ('stored', 'done')),
  created_at timestamptz not null default now(),
  unique (page_id, client_id)
);

-- File storage takes seconds to write to. A recording waits here until it has been moved there (see keepRecording).
alter table segments add column if not exists audio bytea;
create index if not exists segments_audio_key on segments (audio_key);

-- A take is one version of a sentence's audio. The first reading is kept, so a repair can be compared.
create table if not exists takes (
  id uuid primary key default gen_random_uuid(),
  sentence_id uuid not null references sentences(id) on delete cascade,
  source text not null check (source in ('read', 'reread', 'repaired')),
  clips jsonb not null,
  selected boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists takes_sentence on takes (sentence_id, created_at);

create table if not exists mismatches (
  id uuid primary key default gen_random_uuid(),
  sentence_id uuid not null references sentences(id) on delete cascade,
  word_index int not null,
  page_word text not null,
  heard_word text not null,
  verdict text not null check (verdict in ('misread', 'page_error', 'unsure', 'skipped', 'extra')),
  probability real,
  resolution text,
  created_at timestamptz not null default now()
);
create index if not exists mismatches_sentence on mismatches (sentence_id);

create table if not exists recaps (
  page_id uuid primary key references pages(id) on delete cascade,
  audio_key text not null,
  text text not null,
  points jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists voices (
  reader_id text primary key,
  voice_id text not null,
  consent_at timestamptz not null default now(),
  delete_after timestamptz not null default now() + interval '24 hours'
);
create index if not exists voices_expiry on voices (delete_after);

create table if not exists publications (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null unique references pages(id) on delete cascade,
  public_id text not null unique,
  title text not null,
  reader_name text not null default '',
  synthetic boolean not null default false,
  audio_key text not null,
  epub_key text not null,
  spoken jsonb not null default '{}',
  timeline jsonb not null,
  seconds real not null,
  repaired_count int not null,
  created_at timestamptz not null default now()
);

create table if not exists notes (
  id uuid primary key default gen_random_uuid(),
  publication_id uuid not null references publications(id) on delete cascade,
  audio_key text not null,
  text text not null,
  translated text,
  language text not null,
  created_at timestamptz not null default now()
);
create index if not exists notes_publication on notes (publication_id, created_at desc);

create table if not exists usage (
  id bigint generated always as identity primary key,
  reader_id text not null,
  service text not null,
  paise int not null,
  state text not null check (state in ('reserved', 'settled')),
  created_at timestamptz not null default now()
);
create index if not exists usage_day on usage (created_at);
create index if not exists usage_reader_day on usage (reader_id, created_at);

-- Written by AI, shown to the reader, and published only if the reader keeps them.
alter table pages add column if not exists picture text;
alter table pages add column if not exists words jsonb;
alter table pages add column if not exists words_at timestamptz;
alter table publications add column if not exists picture text;
alter table publications add column if not exists words jsonb not null default '[]';

-- People, clubs and requests (28 December 2026). A person is still the signed reader cookie.
-- user_id is set only after signing in by email, and points at the sign-in user kept by Neon.
create table if not exists people (
  reader_id text primary key,
  user_id text unique,
  name text not null default '',
  plan jsonb,
  created_at timestamptz not null default now()
);

-- public_id opens the club to look and listen. invite is a second secret, and only it lets someone join.
create table if not exists clubs (
  id uuid primary key default gen_random_uuid(),
  public_id text not null unique,
  invite text not null unique,
  host text not null,
  name text not null,
  language text not null,
  title text not null,
  author text not null default '',
  example boolean not null default false,
  listed boolean not null default false,
  contest boolean not null default false,
  classroom boolean not null default false,
  ends_on date,
  meets_at timestamptz,
  ended_at timestamptz,
  hidden_at timestamptz,
  created_at timestamptz not null default now()
);

-- A removed member keeps a row, so the old invite link does not let them back in.
create table if not exists members (
  club_id uuid not null references clubs(id) on delete cascade,
  reader_id text not null,
  joined_at timestamptz not null default now(),
  removed_at timestamptz,
  primary key (club_id, reader_id)
);
create index if not exists members_reader on members (reader_id);

create table if not exists club_pages (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references clubs(id) on delete cascade,
  position int not null,
  sample_id text,
  title text not null default '',
  claimed_by text,
  claimed_at timestamptz,
  page_id uuid unique references pages(id) on delete set null,
  unique (club_id, position)
);

-- Who has heard a club page to its end, and what they said it was about.
create table if not exists heard (
  club_page_id uuid not null references club_pages(id) on delete cascade,
  reader_id text not null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  retelling text,
  primary key (club_page_id, reader_id)
);

create table if not exists comments (
  id uuid primary key default gen_random_uuid(),
  club_page_id uuid not null references club_pages(id) on delete cascade,
  reader_id text not null,
  text text not null,
  created_at timestamptz not null default now(),
  hidden_at timestamptz
);
create index if not exists comments_page on comments (club_page_id, created_at);

create table if not exists reports (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('comment', 'request', 'page', 'club')),
  target_id uuid not null,
  reader_id text not null,
  reason text not null default '',
  created_at timestamptz not null default now(),
  unique (kind, target_id, reader_id)
);

create table if not exists votes (
  club_id uuid not null references clubs(id) on delete cascade,
  reader_id text not null,
  choice text not null,
  created_at timestamptz not null default now(),
  primary key (club_id, reader_id)
);

-- A listener asks for a page. page_id is the page someone read for them.
create table if not exists requests (
  id uuid primary key default gen_random_uuid(),
  reader_id text not null,
  title text not null,
  author text not null default '',
  language text not null,
  detail text not null default '',
  claimed_by text,
  claimed_at timestamptz,
  club_id uuid references clubs(id) on delete set null,
  page_id uuid unique references pages(id) on delete set null,
  hidden_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists requests_open on requests (created_at desc);

-- The library, a friend's turn, and a second pair of ears. A page is in the library only if its reader ticked it.
alter table publications add column if not exists listed boolean not null default false;
alter table publications add column if not exists hidden_at timestamptz;
alter table publications add column if not exists listens int not null default 0;
alter table pages add column if not exists turn_of uuid references publications(id) on delete set null;
create table if not exists ears (
  id uuid primary key default gen_random_uuid(),
  publication_id uuid not null references publications(id) on delete cascade,
  reader_id text not null,
  sentence int,
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
create unique index if not exists ears_once on ears (publication_id, reader_id, (coalesce(sentence, -1)));

-- Every retelling, not only the last, so a page can ask first for what was missed.
create table if not exists tellings (
  id uuid primary key default gen_random_uuid(),
  page_id uuid not null references pages(id) on delete cascade,
  points jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists tellings_page on tellings (page_id, created_at);

-- Words that were read again. They come back with the page until the reader has heard and said them once more.
create table if not exists slips (
  id uuid primary key default gen_random_uuid(),
  sentence_id uuid not null references sentences(id) on delete cascade,
  word_index int not null,
  word text not null,
  created_at timestamptz not null default now(),
  settled_at timestamptz,
  unique (sentence_id, word_index)
);

-- A dialogue with parts: a sentence that a computer voice has already spoken, with its recording.
alter table sentences add column if not exists speaker text;
alter table sentences add column if not exists given jsonb;

create table if not exists pushes (
  endpoint text primary key,
  reader_id text not null,
  keys jsonb not null,
  sent_on date,
  created_at timestamptz not null default now()
);
create index if not exists pushes_reader on pushes (reader_id);

-- A member is named to others by this id, never by the reader id in their cookie.
alter table members add column if not exists id uuid not null default gen_random_uuid();

-- Who left a note, only so that deleting everything about a person finds it. It is never shown.
alter table notes add column if not exists reader_id text;
