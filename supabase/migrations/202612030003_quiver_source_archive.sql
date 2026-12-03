-- Private raw HTML archive, independently reusable by subsequent parser versions.
insert into storage.buckets(id,name,public) values('quiver-source-archive','quiver-source-archive',false) on conflict(id) do nothing;
create policy quiver_archive_mage_read on storage.objects for select to authenticated using(bucket_id='quiver-source-archive' and public.quiver_has_role('data_mage'));
create policy quiver_archive_mage_insert on storage.objects for insert to authenticated with check(bucket_id='quiver-source-archive' and public.quiver_has_role('data_mage'));
create policy quiver_archive_mage_update on storage.objects for update to authenticated using(bucket_id='quiver-source-archive' and public.quiver_has_role('data_mage')) with check(bucket_id='quiver-source-archive' and public.quiver_has_role('data_mage'));
