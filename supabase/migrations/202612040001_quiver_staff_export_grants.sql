-- Keep the staff export RPC off the anonymous API surface. Its role check
-- remains the second boundary for authenticated Members.
revoke all on function public.quiver_staff_export_page(text,date,date,text,integer) from public, anon;
grant execute on function public.quiver_staff_export_page(text,date,date,text,integer) to authenticated;

