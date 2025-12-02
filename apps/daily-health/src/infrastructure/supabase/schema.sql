-- Enable UUID extension
create extension if not exists "uuid-ossp";

-- Profiles table (extends auth.users)
create table public.profiles (
  id uuid references auth.users not null primary key,
  nickname text,
  is_premium boolean default false,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Enable Row Level Security (RLS)
alter table public.profiles enable row level security;

-- Policies for profiles
create policy "Public profiles are viewable by everyone."
  on public.profiles for select
  using ( true );

create policy "Users can insert their own profile."
  on public.profiles for insert
  with check ( auth.uid() = id );

create policy "Users can update own profile."
  on public.profiles for update
  using ( auth.uid() = id );

-- Programs table
create table public.programs (
  id uuid default uuid_generate_v4() primary key,
  user_id uuid references public.profiles(id) not null,
  title text not null,
  description text,
  difficulty text,
  language text default 'ko',
  tags jsonb default '[]'::jsonb,
  content jsonb not null,
  likes_count integer default 0,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Enable RLS
alter table public.programs enable row level security;

-- Policies for programs
create policy "Programs are viewable by everyone."
  on public.programs for select
  using ( true );

create policy "Authenticated users can insert programs."
  on public.programs for insert
  with check ( auth.role() = 'authenticated' );

create policy "Users can update own programs."
  on public.programs for update
  using ( auth.uid() = user_id );

create policy "Users can delete own programs."
  on public.programs for delete
  using ( auth.uid() = user_id );

-- Program Likes table
create table public.program_likes (
  user_id uuid references public.profiles(id) not null,
  program_id uuid references public.programs(id) not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  primary key (user_id, program_id)
);

-- Enable RLS
alter table public.program_likes enable row level security;

-- Policies for program_likes
create policy "Likes are viewable by everyone."
  on public.program_likes for select
  using ( true );

create policy "Authenticated users can insert likes."
  on public.program_likes for insert
  with check ( auth.role() = 'authenticated' );

create policy "Users can delete own likes."
  on public.program_likes for delete
  using ( auth.uid() = user_id );

-- Workout History table (Premium feature)
create table public.workout_history (
  id text primary key,
  user_id uuid references public.profiles(id) not null,
  performed_at timestamp with time zone not null,
  duration_seconds integer,
  exercises jsonb not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Enable RLS
alter table public.workout_history enable row level security;

-- Policies for workout_history
create policy "Users can view own workout history."
  on public.workout_history for select
  using ( auth.uid() = user_id );

create policy "Users can insert own workout history."
  on public.workout_history for insert
  with check ( auth.uid() = user_id );

create policy "Users can update own workout history."
  on public.workout_history for update
  using ( auth.uid() = user_id );

create policy "Users can delete own workout history."
  on public.workout_history for delete
  using ( auth.uid() = user_id );

-- Function to handle new user signup
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, nickname)
  values (new.id, new.raw_user_meta_data->>'nickname');
  return new;
end;
$$ language plpgsql security definer;

-- Trigger for new user signup
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- RPC: Increment Likes
create or replace function increment_likes(row_id uuid)
returns void as $$
begin
  update public.programs
  set likes_count = likes_count + 1
  where id = row_id;
end;
$$ language plpgsql security definer;

-- RPC: Decrement Likes
create or replace function decrement_likes(row_id uuid)
returns void as $$
begin
  update public.programs
  set likes_count = greatest(0, likes_count - 1)
  where id = row_id;
end;
$$ language plpgsql security definer;
