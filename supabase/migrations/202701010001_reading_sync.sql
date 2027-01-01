create schema if not exists reading_sync_private;
revoke all on schema reading_sync_private from public, anon, authenticated;

create table reading_sync_private.devices (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  token_digest bytea not null unique,
  last_revision bigint not null default 0,
  last_payload_digest bytea
);
revoke all on reading_sync_private.devices from public, anon, authenticated;

create table public.reading_sync_state (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  books_source_at bigint,
  time_source_at bigint,
  synced_at timestamptz not null default now()
);

create table public.reading_sync_books (
  owner_id uuid not null references auth.users(id) on delete cascade,
  book_id text not null check (book_id ~ '^[A-Za-z0-9_-]{1,100}$'),
  title text not null check (length(title) between 1 and 300),
  author text not null check (length(author) <= 300),
  cover_url text check (length(cover_url) <= 2000),
  deep_link text check (length(deep_link) <= 2000),
  progress integer check (progress between 0 and 100),
  current_chapter jsonb check (current_chapter is null or octet_length(current_chapter::text) <= 2200),
  last_read_at bigint,
  active boolean not null default true,
  primary key (owner_id, book_id)
);

create table public.reading_sync_periods (
  owner_id uuid not null references auth.users(id) on delete cascade,
  grain text not null check (grain in ('day', 'month')),
  period_start date not null,
  minutes integer not null check (
    minutes >= 0 and (grain = 'day' and minutes <= 1440 or
      grain = 'month' and extract(day from period_start) = 1 and minutes <= 44640)
  ),
  primary key (owner_id, grain, period_start)
);

create table public.reading_sync_guides (
  owner_id uuid not null references auth.users(id) on delete cascade,
  book_id text not null check (book_id ~ '^[A-Za-z0-9_-]{1,100}$'),
  chapter_uid text not null check (chapter_uid ~ '^[A-Za-z0-9_-]{1,100}$'),
  book_title text not null check (length(book_title) between 1 and 300),
  chapter_title text not null check (length(chapter_title) between 1 and 500),
  chapter_number integer not null check (chapter_number > 0),
  markdown text not null check (octet_length(markdown) between 1 and 262144),
  content_sha256 text not null check (content_sha256 ~ '^[a-f0-9]{64}$'),
  source_updated_at bigint not null,
  primary key (owner_id, book_id, chapter_uid)
);

alter table public.reading_sync_state enable row level security;
alter table public.reading_sync_books enable row level security;
alter table public.reading_sync_periods enable row level security;
alter table public.reading_sync_guides enable row level security;
revoke all on public.reading_sync_state, public.reading_sync_books, public.reading_sync_periods,
  public.reading_sync_guides from public, anon, authenticated;
grant select on public.reading_sync_state, public.reading_sync_books, public.reading_sync_periods,
  public.reading_sync_guides to authenticated;
create policy reading_sync_state_owner on public.reading_sync_state for select to authenticated
  using ((select auth.uid()) = owner_id);
create policy reading_sync_books_owner on public.reading_sync_books for select to authenticated
  using ((select auth.uid()) = owner_id);
create policy reading_sync_periods_owner on public.reading_sync_periods for select to authenticated
  using ((select auth.uid()) = owner_id);
create policy reading_sync_guides_owner on public.reading_sync_guides for select to authenticated
  using ((select auth.uid()) = owner_id);

create function public.push_reading_sync(p_token text, p_revision bigint, p_snapshot jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  device reading_sync_private.devices%rowtype;
  prior public.reading_sync_state%rowtype;
  payload_digest bytea;
  books_at bigint;
  time_at bigint;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{64}$' then
    raise exception using errcode='42501', message='Unauthorized reading sync';
  end if;
  select * into device from reading_sync_private.devices
   where token_digest = extensions.digest(p_token, 'sha256') for update;
  if not found then
    raise exception using errcode='42501', message='Unauthorized reading sync';
  end if;

  if p_revision is null or p_revision <= 0 or p_snapshot is null or
    pg_catalog.octet_length(p_snapshot::text) > 2500000 or
    pg_catalog.jsonb_typeof(p_snapshot) <> 'object' or
    p_snapshot->'schemaVersion' is distinct from '1'::jsonb or
    (p_snapshot - array['schemaVersion','booksUpdatedAt','readingTimeUpdatedAt','books','periods','guides']) <> '{}'::jsonb or
    pg_catalog.jsonb_typeof(p_snapshot->'books') is distinct from 'array' or
    pg_catalog.jsonb_typeof(p_snapshot->'periods') is distinct from 'array' or
    pg_catalog.jsonb_typeof(p_snapshot->'guides') is distinct from 'array' then
    raise exception using errcode='22023', message='Invalid reading snapshot';
  end if;
  if pg_catalog.jsonb_array_length(p_snapshot->'books') > 100 or
    pg_catalog.jsonb_array_length(p_snapshot->'periods') > 6000 or
    pg_catalog.jsonb_array_length(p_snapshot->'guides') > 100 then
    raise exception using errcode='22023', message='Reading snapshot exceeds row limit';
  end if;
  payload_digest := extensions.digest(p_snapshot::text, 'sha256');
  if p_revision = device.last_revision and payload_digest = device.last_payload_digest then
    return pg_catalog.jsonb_build_object('revision', p_revision, 'duplicate', true);
  end if;
  if p_revision <= device.last_revision then
    raise exception using errcode='22023', message='Stale reading sync revision';
  end if;

  books_at := (p_snapshot->>'booksUpdatedAt')::bigint;
  time_at := (p_snapshot->>'readingTimeUpdatedAt')::bigint;
  if books_at is null or books_at not between 1 and 253402300799 or
    (time_at is not null and time_at not between 1 and 253402300799) then
    raise exception using errcode='22023', message='Invalid reading source time';
  end if;
  select * into prior from public.reading_sync_state where owner_id=device.owner_id;

  if prior.books_source_at is null or books_at >= prior.books_source_at then
    update public.reading_sync_books as b set active=false
      where b.owner_id=device.owner_id and b.active and not exists (
        select 1 from pg_catalog.jsonb_array_elements(p_snapshot->'books') as e(item) where e.item->>'bookId'=b.book_id
      );
    insert into public.reading_sync_books as b
      (owner_id, book_id, title, author, cover_url, deep_link, progress, current_chapter, last_read_at, active)
    select device.owner_id, x."bookId", x.title, x.author, x."coverUrl", x."deepLink", x.progress,
      x."currentChapter", x."lastReadAt", true
    from pg_catalog.jsonb_to_recordset(p_snapshot->'books') as x(
      "bookId" text, title text, author text, "coverUrl" text, "deepLink" text, progress integer,
      "currentChapter" jsonb, "lastReadAt" bigint)
    on conflict (owner_id, book_id) do update set title=excluded.title, author=excluded.author,
      cover_url=excluded.cover_url, deep_link=excluded.deep_link, progress=excluded.progress,
      current_chapter=excluded.current_chapter, last_read_at=excluded.last_read_at, active=true;
  end if;
  if time_at is not null and (prior.time_source_at is null or time_at >= prior.time_source_at) then
    insert into public.reading_sync_periods (owner_id, grain, period_start, minutes)
    select device.owner_id, x.grain, x."periodStart", x.minutes
    from pg_catalog.jsonb_to_recordset(p_snapshot->'periods') as x(grain text, "periodStart" date, minutes integer)
    on conflict (owner_id, grain, period_start) do update set minutes=excluded.minutes;
  end if;

  insert into public.reading_sync_guides as g
    (owner_id, book_id, chapter_uid, book_title, chapter_title, chapter_number, markdown, content_sha256, source_updated_at)
  select device.owner_id, x."bookId", x."chapterUid", x."bookTitle", x."chapterTitle", x."chapterNumber",
    x.markdown, x."contentSha256", x."sourceUpdatedAt"
  from pg_catalog.jsonb_to_recordset(p_snapshot->'guides') as x(
    "bookId" text, "chapterUid" text, "bookTitle" text, "chapterTitle" text, "chapterNumber" integer,
    markdown text, "contentSha256" text, "sourceUpdatedAt" bigint)
  on conflict (owner_id, book_id, chapter_uid) do update set book_title=excluded.book_title,
    chapter_title=excluded.chapter_title, chapter_number=excluded.chapter_number, markdown=excluded.markdown,
    content_sha256=excluded.content_sha256, source_updated_at=excluded.source_updated_at
  where excluded.source_updated_at >= g.source_updated_at;

  insert into public.reading_sync_state as s (owner_id, books_source_at, time_source_at, synced_at)
  values (device.owner_id, books_at, time_at, pg_catalog.now())
  on conflict (owner_id) do update set books_source_at=greatest(s.books_source_at, excluded.books_source_at),
    time_source_at=greatest(s.time_source_at, excluded.time_source_at), synced_at=excluded.synced_at;
  update reading_sync_private.devices set last_revision=p_revision,last_payload_digest=payload_digest
    where owner_id=device.owner_id;
  return pg_catalog.jsonb_build_object('revision', p_revision, 'duplicate', false);
end;
$$;
revoke all on function public.push_reading_sync(text,bigint,jsonb) from public, anon, authenticated;
grant execute on function public.push_reading_sync(text,bigint,jsonb) to anon;
