-- Optional Blocera PostgreSQL schema for Supabase
-- Run this in your Supabase SQL Editor when you are ready to mirror workspace tables directly into Supabase Postgres.

create table if not exists public.workspaces (
  id text primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  slug text not null,
  description text not null default '',
  plan text not null default 'Pro',
  billing_cycle text not null default 'monthly',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.notebooks (
  id text primary key,
  workspace_id text not null references public.workspaces(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  slug text not null,
  name text not null,
  description text not null default '',
  icon text not null default 'book-open',
  created_at timestamptz not null default now()
);

create table if not exists public.folders (
  id text primary key,
  workspace_id text not null references public.workspaces(id) on delete cascade,
  notebook_id text not null references public.notebooks(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  slug text not null,
  name text not null,
  description text not null default '',
  icon text not null default 'folder',
  created_at timestamptz not null default now()
);

create table if not exists public.pages (
  id text primary key,
  workspace_id text not null references public.workspaces(id) on delete cascade,
  notebook_id text not null references public.notebooks(id) on delete cascade,
  folder_id text references public.folders(id) on delete set null,
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  subtitle text not null default '',
  page_type text not null default 'Notes',
  favorite boolean not null default false,
  tags jsonb not null default '[]'::jsonb,
  content jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.demo_invoices (
  id text primary key,
  workspace_id text not null references public.workspaces(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  plan text not null,
  billing_cycle text not null,
  amount text not null,
  status text not null default 'Paid',
  created_at timestamptz not null default now()
);

alter table public.workspaces enable row level security;
alter table public.notebooks enable row level security;
alter table public.folders enable row level security;
alter table public.pages enable row level security;
alter table public.demo_invoices enable row level security;

create policy "Owners manage own workspaces" on public.workspaces
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create policy "Owners manage own notebooks" on public.notebooks
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create policy "Owners manage own folders" on public.folders
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create policy "Owners manage own pages" on public.pages
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

create policy "Owners view own demo invoices" on public.demo_invoices
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
