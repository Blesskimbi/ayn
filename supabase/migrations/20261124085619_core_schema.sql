-- ============================================================================
-- African Youth Nexus — core schema
--
-- Conventions applied (Supabase Postgres best practices):
--   * lowercase identifiers throughout
--   * bigint generated always as identity for surrogate keys
--   * text over varchar(n); timestamptz over timestamp
--   * every foreign key column carries its own index
--   * columns referenced by RLS policies are indexed
--
-- RLS is enabled here but all policies live in the next migration.
-- ============================================================================

-- Private schema for helper functions that must not be reachable over the
-- Data API. PostgREST only exposes `public`, so nothing in here is callable
-- from the browser.
create schema if not exists private;

-- ---------------------------------------------------------------- profiles --
-- Mirrors auth.users and is the ONLY source of truth for authorisation.
-- Role deliberately does not live in user_metadata: that field is editable by
-- the user themselves and is therefore unsafe for access control.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text,
  role text not null default 'member',
  created_at timestamptz not null default now(),
  constraint profiles_role_check check (role in ('member', 'admin'))
);

create index profiles_role_idx on public.profiles (role);

comment on table public.profiles is
  'Account profile and authorisation role. Never read role from user_metadata.';

-- Keep profiles in step with auth.users on signup.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    nullif(new.raw_user_meta_data ->> 'full_name', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ----------------------------------------------------------------- members --
-- Membership applications. user_id is nullable: people apply before they have
-- an account, and it is linked once an account exists.
create table public.members (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  full_name text not null,
  email text not null,
  country text not null,
  phone text,
  photo_path text,
  institution text,
  field_of_study text,
  bio text,
  interests text[] not null default '{}',
  -- Explicit opt-in before anything appears in the public directory.
  consent_public boolean not null default false,
  status text not null default 'pending',
  review_note text,
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint members_status_check check (status in ('pending', 'approved', 'rejected')),
  constraint members_email_check check (position('@' in email) > 1)
);

create index members_user_id_idx on public.members (user_id);
create index members_reviewed_by_idx on public.members (reviewed_by);
create index members_status_idx on public.members (status);
create index members_country_idx on public.members (country);
-- Serves the public directory query, which always filters on both columns.
create index members_public_idx on public.members (status, consent_public)
  where status = 'approved' and consent_public;

comment on column public.members.consent_public is
  'Member opted in to public display. Directory policy requires this to be true.';

-- -------------------------------------------------------------- volunteers --
create table public.volunteers (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users (id) on delete set null,
  full_name text not null,
  email text not null,
  country text not null,
  photo_path text,
  skills text[] not null default '{}',
  interests text[] not null default '{}',
  motivation text,
  availability text,
  status text not null default 'pending',
  review_note text,
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint volunteers_status_check check (status in ('pending', 'approved', 'rejected')),
  constraint volunteers_email_check check (position('@' in email) > 1)
);

create index volunteers_user_id_idx on public.volunteers (user_id);
create index volunteers_reviewed_by_idx on public.volunteers (reviewed_by);
create index volunteers_status_idx on public.volunteers (status);

-- -------------------------------------------------------------- leadership --
-- Admin-managed. Separate from members: these are organisational roles.
create table public.leadership (
  id bigint generated always as identity primary key,
  full_name text not null,
  role_title text not null,
  country text,
  bio text,
  photo_path text,
  initials text,
  sort_order integer not null default 0,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index leadership_published_idx on public.leadership (is_published, sort_order);

-- ------------------------------------------------------------------ events --
create table public.events (
  id bigint generated always as identity primary key,
  title text not null,
  slug text not null unique,
  summary text,
  body text,
  image_path text,
  location text,
  starts_at timestamptz,
  ends_at timestamptz,
  status text not null default 'draft',
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_status_check check (status in ('draft', 'published')),
  constraint events_dates_check check (ends_at is null or starts_at is null or ends_at >= starts_at)
);

create index events_created_by_idx on public.events (created_by);
create index events_status_starts_idx on public.events (status, starts_at desc);

-- ------------------------------------------------------------ testimonials --
create table public.testimonials (
  id bigint generated always as identity primary key,
  author_name text not null,
  author_role text,
  quote text,
  media_type text not null default 'text',
  video_url text,
  rating smallint,
  is_published boolean not null default false,
  sort_order integer not null default 0,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint testimonials_media_check check (media_type in ('text', 'video')),
  constraint testimonials_rating_check check (rating is null or rating between 1 and 5),
  -- A text testimonial needs a quote; a video one needs a URL.
  constraint testimonials_content_check check (
    (media_type = 'text' and quote is not null)
    or (media_type = 'video' and video_url is not null)
  )
);

create index testimonials_created_by_idx on public.testimonials (created_by);
create index testimonials_published_idx on public.testimonials (is_published, sort_order);

-- ------------------------------------------------------------------- posts --
create table public.posts (
  id bigint generated always as identity primary key,
  title text not null,
  slug text not null unique,
  excerpt text,
  body text,
  image_path text,
  category text,
  status text not null default 'draft',
  published_at timestamptz,
  author_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint posts_status_check check (status in ('draft', 'published'))
);

create index posts_author_id_idx on public.posts (author_id);
create index posts_status_published_idx on public.posts (status, published_at desc);

-- -------------------------------------------------------- contact_messages --
create table public.contact_messages (
  id bigint generated always as identity primary key,
  name text not null,
  email text not null,
  country text,
  subject text,
  message text not null,
  handled boolean not null default false,
  created_at timestamptz not null default now(),
  constraint contact_messages_email_check check (position('@' in email) > 1)
);

create index contact_messages_handled_idx on public.contact_messages (handled, created_at desc);

-- ------------------------------------------------------- updated_at upkeep --
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger leadership_touch_updated_at
  before update on public.leadership
  for each row execute function public.touch_updated_at();

create trigger events_touch_updated_at
  before update on public.events
  for each row execute function public.touch_updated_at();

create trigger posts_touch_updated_at
  before update on public.posts
  for each row execute function public.touch_updated_at();

-- ------------------------------------------------------------ enable RLS ---
-- Every table in an exposed schema gets RLS. Policies follow in 0002.
alter table public.profiles         enable row level security;
alter table public.members          enable row level security;
alter table public.volunteers       enable row level security;
alter table public.leadership       enable row level security;
alter table public.events           enable row level security;
alter table public.testimonials     enable row level security;
alter table public.posts            enable row level security;
alter table public.contact_messages enable row level security;
