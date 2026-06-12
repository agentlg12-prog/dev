-- Security hardening (TODO §7)
--   1. moderation_appeals: an appeal INSERT only checked auth.uid() = user_id, so
--      a user could spam appeals against decisions that aren't theirs (or that
--      don't exist). Tighten WITH CHECK to require that the referenced decision
--      actually belongs to the appellant.
--   2. item-images upload: the INSERT policy only required the 'authenticated'
--      role, not that the object lands in the user's own <uid>/ folder (the
--      UPDATE/SELECT policies are already folder-scoped). Match them so a user
--      cannot write into another user's folder. The client already uploads to
--      `${user.id}/...` (src/pages/PublishItem.tsx), so this is non-breaking.

-- 1. Appeals: ownership check on the referenced moderation decision ----------
DROP POLICY IF EXISTS "Users create own appeals" ON public.moderation_appeals;
CREATE POLICY "Users create own appeals"
ON public.moderation_appeals FOR INSERT
WITH CHECK (
  auth.uid() = user_id
  AND (
    (decision_kind = 'item' AND EXISTS (
      SELECT 1 FROM public.moderation_decisions d
      WHERE d.id = decision_id AND d.user_id = auth.uid()
    ))
    OR
    (decision_kind = 'message' AND EXISTS (
      SELECT 1 FROM public.message_moderation_decisions d
      WHERE d.id = decision_id AND d.user_id = auth.uid()
    ))
  )
);

-- 2. Storage: scope item-images upload to the owner's folder -----------------
DROP POLICY IF EXISTS "Authenticated users can upload item images" ON storage.objects;
CREATE POLICY "Authenticated users can upload item images"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  bucket_id = 'item-images'
  AND (auth.uid())::text = (storage.foldername(name))[1]
);
