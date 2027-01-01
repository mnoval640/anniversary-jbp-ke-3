create table momen (
  id bigint generated always as identity primary key,
  username text not null check (char_length(username) between 2 and 30),
  file text not null check (file ~ '^[a-z0-9-]+\.jpg$'),
  created_at timestamptz not null default now()
);
alter table momen enable row level security;
create policy "lihat" on momen for select to anon using (true);
create policy "kirim" on momen for insert to anon with check (true);
grant select, insert on momen to anon;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('momen','momen', true, 3145728, array['image/jpeg']);
create policy "unggah momen" on storage.objects for insert to anon with check (bucket_id = 'momen');
