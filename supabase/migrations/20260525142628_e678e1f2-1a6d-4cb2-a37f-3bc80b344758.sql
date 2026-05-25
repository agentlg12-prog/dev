
revoke execute on function public.award_points(uuid, text, integer, uuid, uuid) from public, anon, authenticated;
revoke execute on function public.finalize_monthly_winners(text) from public, anon, authenticated;
revoke execute on function public.recompute_urban_area_autonomy() from public, anon, authenticated;
