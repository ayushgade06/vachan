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
