-- Table to track call blocks per claim
CREATE TABLE public.call_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id uuid NOT NULL,
  blocker_id uuid NOT NULL,
  blocked_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (claim_id, blocker_id, blocked_id)
);

ALTER TABLE public.call_blocks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Participants can view blocks on their claim"
ON public.call_blocks FOR SELECT
USING (
  auth.uid() = blocker_id OR auth.uid() = blocked_id
);

CREATE POLICY "Participants can create blocks for their claim"
ON public.call_blocks FOR INSERT
WITH CHECK (
  auth.uid() = blocker_id AND (
    auth.uid() IN (SELECT claimer_id FROM claims WHERE id = call_blocks.claim_id)
    OR auth.uid() IN (SELECT i.user_id FROM items i JOIN claims c ON c.item_id = i.id WHERE c.id = call_blocks.claim_id)
  )
);

CREATE POLICY "Blockers can remove their blocks"
ON public.call_blocks FOR DELETE
USING (auth.uid() = blocker_id);

CREATE INDEX idx_call_blocks_claim ON public.call_blocks(claim_id);
