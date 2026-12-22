-- ============================================================================
-- Multi-User AI Chatbot — Supabase PostgreSQL Schema & Row Level Security (RLS)
-- ============================================================================
-- Run this script in your Supabase Dashboard -> SQL Editor.
-- It creates:
--   1. public.users          (synced automatically with auth.users)
--   2. public.conversations  (strictly scoped by user_id)
--   3. public.messages       (strictly scoped by user_id & conversation_id)
--   4. Row Level Security policies guaranteeing ZERO cross-account access
-- ============================================================================

-- Enable UUID generation
create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. USERS TABLE
-- ----------------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  name text,
  created_at timestamptz not null default now()
);

-- Automatically mirror new auth.users signups into public.users
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, email, name, created_at)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data->>'name', new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)),
    coalesce(new.created_at, now())
  )
  on conflict (id) do update
  set email = excluded.email,
      name = coalesce(excluded.name, public.users.name);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- ----------------------------------------------------------------------------
-- 2. CONVERSATIONS TABLE
-- ----------------------------------------------------------------------------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  title text not null default 'New Chat',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_conversations_user_updated
  on public.conversations (user_id, updated_at desc);

-- Keep updated_at current on updates
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_conversations_updated_at on public.conversations;
create trigger trg_conversations_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. MESSAGES TABLE
-- ----------------------------------------------------------------------------
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_messages_conversation_user_created
  on public.messages (conversation_id, user_id, created_at asc);

-- Defense-in-depth: ensure inserted message's user_id matches the parent conversation's user_id
create or replace function public.enforce_message_conversation_owner()
returns trigger
language plpgsql
as $$
declare
  conv_owner uuid;
begin
  select user_id into conv_owner
  from public.conversations
  where id = new.conversation_id;

  if conv_owner is null then
    raise exception 'Conversation not found';
  end if;

  if conv_owner <> new.user_id then
    raise exception 'Forbidden: message user_id does not match conversation owner';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_messages_check_owner on public.messages;
create trigger trg_messages_check_owner
  before insert or update on public.messages
  for each row execute function public.enforce_message_conversation_owner();

-- ============================================================================
-- 4. ROW LEVEL SECURITY (RLS) POLICIES — STRICT ACCOUNT ISOLATION
-- ============================================================================
alter table public.users enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

-- Force RLS even for table owners in non-superuser contexts
alter table public.users force row level security;
alter table public.conversations force row level security;
alter table public.messages force row level security;

-- ----- public.users policies -----
drop policy if exists "users_select_own" on public.users;
create policy "users_select_own"
  on public.users for select
  to authenticated
  using (auth.uid() = id);

drop policy if exists "users_update_own" on public.users;
create policy "users_update_own"
  on public.users for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- ----- public.conversations policies -----
drop policy if exists "conversations_select_own" on public.conversations;
create policy "conversations_select_own"
  on public.conversations for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "conversations_insert_own" on public.conversations;
create policy "conversations_insert_own"
  on public.conversations for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "conversations_update_own" on public.conversations;
create policy "conversations_update_own"
  on public.conversations for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "conversations_delete_own" on public.conversations;
create policy "conversations_delete_own"
  on public.conversations for delete
  to authenticated
  using (auth.uid() = user_id);

-- ----- public.messages policies -----
drop policy if exists "messages_select_own" on public.messages;
create policy "messages_select_own"
  on public.messages for select
  to authenticated
  using (
    auth.uid() = user_id
    and exists (
      select 1 from public.conversations c
      where c.id = messages.conversation_id
        and c.user_id = auth.uid()
    )
  );

drop policy if exists "messages_insert_own" on public.messages;
create policy "messages_insert_own"
  on public.messages for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.conversations c
      where c.id = messages.conversation_id
        and c.user_id = auth.uid()
    )
  );

drop policy if exists "messages_update_own" on public.messages;
create policy "messages_update_own"
  on public.messages for update
  to authenticated
  using (
    auth.uid() = user_id
    and exists (
      select 1 from public.conversations c
      where c.id = messages.conversation_id
        and c.user_id = auth.uid()
    )
  )
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.conversations c
      where c.id = messages.conversation_id
        and c.user_id = auth.uid()
    )
  );

drop policy if exists "messages_delete_own" on public.messages;
create policy "messages_delete_own"
  on public.messages for delete
  to authenticated
  using (
    auth.uid() = user_id
    and exists (
      select 1 from public.conversations c
      where c.id = messages.conversation_id
        and c.user_id = auth.uid()
    )
  );

-- Explicit deny for anonymous role (no public read/write on user data)
revoke all on public.users from anon;
revoke all on public.conversations from anon;
revoke all on public.messages from anon;

-- ----------------------------------------------------------------------------
-- 5. MESSAGE IMAGES TABLE (Private per-user image attachments for AI Vision)
-- ----------------------------------------------------------------------------
create table if not exists public.message_images (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  message_id uuid references public.messages(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  storage_path text,
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  filename text not null,
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 10485760),
  created_at timestamptz not null default now()
);

create index if not exists idx_message_images_conv_user
  on public.message_images (conversation_id, user_id, created_at asc);

alter table public.message_images enable row level security;
alter table public.message_images force row level security;

drop policy if exists "message_images_select_own" on public.message_images;
create policy "message_images_select_own"
  on public.message_images for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "message_images_insert_own" on public.message_images;
create policy "message_images_insert_own"
  on public.message_images for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.conversations c
      where c.id = message_images.conversation_id
        and c.user_id = auth.uid()
    )
  );

drop policy if exists "message_images_delete_own" on public.message_images;
create policy "message_images_delete_own"
  on public.message_images for delete
  to authenticated
  using (auth.uid() = user_id);

revoke all on public.message_images from anon;
