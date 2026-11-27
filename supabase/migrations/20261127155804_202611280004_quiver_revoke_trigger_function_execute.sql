-- Trigger entry points are invoked by their table triggers, not over RPC.
revoke execute on function public.quiver_apply_match_change() from anon, authenticated;
revoke execute on function public.quiver_enqueue_recalculation() from anon, authenticated;
revoke execute on function public.quiver_validate_config_version() from anon, authenticated;
revoke execute on function public.quiver_audit_milestone_display() from anon, authenticated;
revoke execute on function public.quiver_publish_recalculation() from anon, authenticated;
