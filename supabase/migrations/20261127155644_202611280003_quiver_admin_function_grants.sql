-- Supabase default privileges grant EXECUTE on new functions to anon.
-- Private Data Mage RPCs must not be callable through the anonymous API role.
revoke execute on function public.quiver_admin_dependency_rows(text,text,text,integer) from anon;
revoke execute on function public.quiver_intelligence_queue() from anon;
revoke execute on function public.quiver_reconciliation_rows() from anon;
revoke execute on function public.quiver_calculate_milestone_evidence() from anon;
revoke execute on function public.quiver_build_calculation_report() from anon;
revoke execute on function public.quiver_log_recalculation_retry(uuid,text) from anon;
revoke execute on function public.quiver_apply_match_change() from anon;
revoke execute on function public.quiver_enqueue_recalculation() from anon;
revoke execute on function public.quiver_validate_config_version() from anon;
revoke execute on function public.quiver_audit_milestone_display() from anon;
revoke execute on function public.quiver_publish_recalculation() from anon;
