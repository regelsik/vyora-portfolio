-- Выполните этот SQL в Supabase → SQL Editor.
create table if not exists public.works (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  description text default '',
  file_path text not null,
  file_name text not null,
  mime_type text not null,
  created_at timestamptz not null default now()
);
alter table public.works enable row level security;
create policy "Users can view their own works" on public.works for select to authenticated using (auth.uid() = user_id);
create policy "Users can add their own works" on public.works for insert to authenticated with check (auth.uid() = user_id);
create policy "Users can update their own works" on public.works for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Users can delete their own works" on public.works for delete to authenticated using (auth.uid() = user_id);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('portfolio','portfolio',false,104857600,null)
on conflict (id) do update set public=false, file_size_limit=104857600;
create policy "Users can read own portfolio files" on storage.objects for select to authenticated using (bucket_id='portfolio' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "Users can upload own portfolio files" on storage.objects for insert to authenticated with check (bucket_id='portfolio' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "Users can update own portfolio files" on storage.objects for update to authenticated using (bucket_id='portfolio' and (storage.foldername(name))[1]=auth.uid()::text) with check (bucket_id='portfolio' and (storage.foldername(name))[1]=auth.uid()::text);
create policy "Users can delete own portfolio files" on storage.objects for delete to authenticated using (bucket_id='portfolio' and (storage.foldername(name))[1]=auth.uid()::text);
