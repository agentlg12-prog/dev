ALTER PUBLICATION supabase_realtime ADD TABLE public.item_questions;
ALTER TABLE public.item_questions REPLICA IDENTITY FULL;