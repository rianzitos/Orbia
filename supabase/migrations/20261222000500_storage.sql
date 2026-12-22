-- ORBIA · 5/5 · Arquivos
--
-- Os dois buckets são públicos para LEITURA (a imagem de uma publicação pública é
-- pública). Escrever só na própria pasta: <id da pessoa>/<uuid>.webp
--
-- O navegador converte tudo para WebP antes de enviar, o que também apaga os dados
-- escondidos da foto (localização, modelo do celular). JPEG e PNG ficam liberados
-- para navegadores que não geram WebP.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('post-images', 'post-images', true, 5242880, array['image/webp', 'image/jpeg', 'image/png']),
  ('avatars',     'avatars',     true, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy "envia imagem para a própria pasta" on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('post-images', 'avatars')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- Necessária para apagar: o Storage localiza o arquivo antes de remover.
create policy "vê os próprios arquivos" on storage.objects
  for select to authenticated
  using (
    bucket_id in ('post-images', 'avatars')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy "apaga os próprios arquivos" on storage.objects
  for delete to authenticated
  using (
    bucket_id in ('post-images', 'avatars')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
