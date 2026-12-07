-- Passwault Initial Schema Migration
-- Enables UUID generation, creates profiles, vault_settings, and credentials tables,
-- configures automatic updated_at timestamps, signup profile trigger, and strict RLS policies.

create extension if not exists "pgcrypto";

-- Shared updated_at trigger function
create or replace function public.handle_updated_at()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Profiles table
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "Users can view their own profile"
  on public.profiles
  for select
  to authenticated
  using (auth.uid() = id);

create policy "Users can insert their own profile"
  on public.profiles
  for insert
  to authenticated
  with check (auth.uid() = id);

create policy "Users can update their own profile"
  on public.profiles
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create trigger profiles_updated_at
  before update on public.profiles
  for each row
  execute function public.handle_updated_at();

-- Auto-create profile when a new auth user signs up
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- 2. Vault Settings table (stores KDF salt and wrapped AES-256 vault key)
create table if not exists public.vault_settings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users(id) on delete cascade,
  encrypted_vault_key text not null,
  kdf_salt text not null,
  key_iv text not null,
  kdf_iterations integer not null default 600000 check (kdf_iterations >= 100000),
  encryption_version integer not null default 1 check (encryption_version >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.vault_settings enable row level security;

create index if not exists idx_vault_settings_user_id on public.vault_settings(user_id);

create policy "Users can view their own vault settings"
  on public.vault_settings
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert their own vault settings"
  on public.vault_settings
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update their own vault settings"
  on public.vault_settings
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own vault settings"
  on public.vault_settings
  for delete
  to authenticated
  using (auth.uid() = user_id);

create trigger vault_settings_updated_at
  before update on public.vault_settings
  for each row
  execute function public.handle_updated_at();

-- 3. Credentials table (sensitive fields encrypted client-side with AES-256-GCM)
create table if not exists public.credentials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  platform_name text not null check (char_length(trim(platform_name)) > 0),
  username_encrypted text not null,
  password_encrypted text not null,
  website_url text,
  category text not null default 'General',
  notes_encrypted text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.credentials enable row level security;

create index if not exists idx_credentials_user_id on public.credentials(user_id);
create index if not exists idx_credentials_user_updated on public.credentials(user_id, updated_at desc);
create index if not exists idx_credentials_user_category on public.credentials(user_id, category);

create policy "Users can view their own credentials"
  on public.credentials
  for select
  to authenticated
  using (auth.uid() = user_id);

create policy "Users can insert their own credentials"
  on public.credentials
  for insert
  to authenticated
  with check (auth.uid() = user_id);

create policy "Users can update their own credentials"
  on public.credentials
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "Users can delete their own credentials"
  on public.credentials
  for delete
  to authenticated
  using (auth.uid() = user_id);

create trigger credentials_updated_at
  before update on public.credentials
  for each row
  execute function public.handle_updated_at();
