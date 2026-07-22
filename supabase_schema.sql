-- ====================================================================
-- NEXT PLAY GAMES — KANBAN BOARD SUPABASE SCHEMA
-- ====================================================================
-- Executing this script spins up the complete isolated table structures,
-- foreign key references, and Row-Level Security (RLS) policies allowing
-- anonymous guest sessions to read and write only their own records.
-- ====================================================================

-- 1. Enable UUID Extension
create extension if not exists "uuid-ossp";

-- 2. Drop existing tables if rebuilding (order prevents constraint clashes)
drop table if exists public.task_labels cascade;
drop table if exists public.activities cascade;
drop table if exists public.comments cascade;
drop table if exists public.tasks cascade;
drop table if exists public.labels cascade;
drop table if exists public.members cascade;

-- ==========================================
-- TABLE DEFINITIONS
-- ==========================================

-- A. TEAM MEMBERS
create table public.members (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  avatar_color text not null,
  user_id uuid not null default auth.uid(),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- B. CUSTOM LABELS / TAGS
create table public.labels (
  id uuid default gen_random_uuid() primary key,
  name text not null,
  color text not null,
  user_id uuid not null default auth.uid(),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- C. CORE KANBAN TASKS
create table public.tasks (
  id uuid default gen_random_uuid() primary key,
  title text not null,
  description text,
  status text not null default 'todo',
  priority text not null default 'normal',
  due_date date,
  assignee_id uuid references public.members(id) on delete set null,
  user_id uuid not null default auth.uid(),
  labels jsonb default '[]'::jsonb, -- Custom label lists stored as JSON arrays for direct query performance
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- D. CARD COMMENTS
create table public.comments (
  id uuid default gen_random_uuid() primary key,
  task_id uuid references public.tasks(id) on delete cascade not null,
  member_id uuid references public.members(id) on delete set null,
  content text not null,
  user_id uuid not null default auth.uid(),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- E. HISTORICAL ACTIVITY AUDIT LOG
create table public.activities (
  id uuid default gen_random_uuid() primary key,
  task_id uuid references public.tasks(id) on delete cascade not null,
  action_type text not null,
  details text not null,
  user_id uuid not null default auth.uid(),
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- ==========================================
-- ROW-LEVEL SECURITY (RLS) POLICIES
-- ==========================================
-- Enabling RLS isolates user workspaces. Supabase Anonymous Auth grants
-- each visiting browser a temporary auth.uid() in the auth.users table.

-- Enable RLS on all tables
alter table public.members enable row level security;
alter table public.labels enable row level security;
alter table public.tasks enable row level security;
alter table public.comments enable row level security;
alter table public.activities enable row level security;

-- 1. MEMBERS POLICIES
create policy "Members: Users can only see their own teammates"
  on public.members for select
  using (auth.uid() = user_id);

create policy "Members: Users can only add teammates to their team"
  on public.members for insert
  with check (auth.uid() = user_id);

create policy "Members: Users can only edit teammates in their team"
  on public.members for update
  using (auth.uid() = user_id);

create policy "Members: Users can only remove teammates"
  on public.members for delete
  using (auth.uid() = user_id);

-- 2. LABELS POLICIES
create policy "Labels: Users can only see their own labels"
  on public.labels for select
  using (auth.uid() = user_id);

create policy "Labels: Users can only create labels"
  on public.labels for insert
  with check (auth.uid() = user_id);

create policy "Labels: Users can only edit their labels"
  on public.labels for update
  using (auth.uid() = user_id);

create policy "Labels: Users can only delete their labels"
  on public.labels for delete
  using (auth.uid() = user_id);

-- 3. TASKS POLICIES
create policy "Tasks: Users can only see their own tasks"
  on public.tasks for select
  using (auth.uid() = user_id);

create policy "Tasks: Users can only create their own tasks"
  on public.tasks for insert
  with check (auth.uid() = user_id);

create policy "Tasks: Users can only update their own tasks"
  on public.tasks for update
  using (auth.uid() = user_id);

create policy "Tasks: Users can only delete their own tasks"
  on public.tasks for delete
  using (auth.uid() = user_id);

-- 4. COMMENTS POLICIES
create policy "Comments: Users can only read discussion on their cards"
  on public.comments for select
  using (auth.uid() = user_id);

create policy "Comments: Users can only write comments on their cards"
  on public.comments for insert
  with check (auth.uid() = user_id);

create policy "Comments: Users can only edit their comments"
  on public.comments for update
  using (auth.uid() = user_id);

create policy "Comments: Users can only delete their comments"
  on public.comments for delete
  using (auth.uid() = user_id);

-- 5. ACTIVITIES POLICIES
create policy "Activities: Users can only view history of their cards"
  on public.activities for select
  using (auth.uid() = user_id);

create policy "Activities: Users can only append activity"
  on public.activities for insert
  with check (auth.uid() = user_id);
