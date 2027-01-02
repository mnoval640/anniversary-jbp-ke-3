-- Aman dijalankan berulang: untuk proyek baru MAUPUN yang sudah pernah menjalankan setup lama.
create table if not exists momen (
  id bigint generated always as identity primary key,
  username text not null check (char_length(username) between 2 and 30),
  file text check (file ~ '^[a-z0-9-]+\.jpg$'),
  pesan text,
  created_at timestamptz not null default now()
);
alter table momen add column if not exists pesan text;
alter table momen alter column file drop not null;
alter table momen drop constraint if exists momen_pesan_panjang;
alter table momen add constraint momen_pesan_panjang check (pesan is null or char_length(pesan) <= 300);
alter table momen drop constraint if exists momen_ada_isi;
alter table momen add constraint momen_ada_isi check (file is not null or char_length(btrim(coalesce(pesan, ''))) > 0);

alter table momen enable row level security;
drop policy if exists "lihat" on momen;
create policy "lihat" on momen for select to anon using (true);
drop policy if exists "kirim" on momen;
create policy "kirim" on momen for insert to anon with check (true);
grant select, insert on momen to anon;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('momen','momen', true, 3145728, array['image/jpeg'])
on conflict (id) do nothing;
drop policy if exists "unggah momen" on storage.objects;
create policy "unggah momen" on storage.objects for insert to anon with check (bucket_id = 'momen');
