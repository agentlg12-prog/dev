-- Table for WebRTC signaling messages (offer/answer/ICE candidates) per claim
CREATE TABLE public.call_signals (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  claim_id UUID NOT NULL,
  sender_id UUID NOT NULL,
  recipient_id UUID NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('offer','answer','ice','hangup','ringing','reject')),
  payload JSONB,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_call_signals_recipient ON public.call_signals (recipient_id, created_at DESC);
CREATE INDEX idx_call_signals_claim ON public.call_signals (claim_id, created_at DESC);

ALTER TABLE public.call_signals ENABLE ROW LEVEL SECURITY;

-- Only the two participants of a claim (claimer + item owner) can use signaling for that claim
CREATE POLICY "Participants can send signals"
ON public.call_signals
FOR INSERT
WITH CHECK (
  auth.uid() = sender_id
  AND (
    auth.uid() IN (SELECT claimer_id FROM claims WHERE id = call_signals.claim_id AND status = 'pending')
    OR auth.uid() IN (
      SELECT i.user_id FROM items i JOIN claims c ON c.item_id = i.id
      WHERE c.id = call_signals.claim_id AND c.status = 'pending'
    )
  )
  AND (
    recipient_id IN (SELECT claimer_id FROM claims WHERE id = call_signals.claim_id)
    OR recipient_id IN (
      SELECT i.user_id FROM items i JOIN claims c ON c.item_id = i.id
      WHERE c.id = call_signals.claim_id
    )
  )
);

CREATE POLICY "Participants can read their signals"
ON public.call_signals
FOR SELECT
USING (auth.uid() = recipient_id OR auth.uid() = sender_id);

CREATE POLICY "Participants can delete their signals"
ON public.call_signals
FOR DELETE
USING (auth.uid() = sender_id OR auth.uid() = recipient_id);

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.call_signals;
ALTER TABLE public.call_signals REPLICA IDENTITY FULL;