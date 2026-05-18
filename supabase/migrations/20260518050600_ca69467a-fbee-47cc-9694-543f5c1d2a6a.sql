
REVOKE EXECUTE ON FUNCTION public.get_admin_dashboard_kpis() FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_admin_daily_stats(int) FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_admin_message_block_stats(int) FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_admin_user_stats(int, int, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.set_user_admin_role(uuid, boolean) FROM anon;
