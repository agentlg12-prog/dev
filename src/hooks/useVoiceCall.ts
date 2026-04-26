import { useEffect, useRef, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";

type CallState = "idle" | "calling" | "incoming" | "in-call";

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

const RATE_LIMIT_MAX = 3;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

const rateLimitKey = (claimId: string, userId: string) => `call_attempts:${claimId}:${userId}`;

const checkRateLimit = (claimId: string, userId: string): boolean => {
  try {
    const key = rateLimitKey(claimId, userId);
    const now = Date.now();
    const raw = localStorage.getItem(key);
    const arr: number[] = raw ? JSON.parse(raw) : [];
    const recent = arr.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
    if (recent.length >= RATE_LIMIT_MAX) return false;
    recent.push(now);
    localStorage.setItem(key, JSON.stringify(recent));
    return true;
  } catch {
    return true;
  }
};

interface UseVoiceCallParams {
  claimId: string | null;
  peerId: string | null; // the other participant (owner or claimer)
}

export const useVoiceCall = ({ claimId, peerId }: UseVoiceCallParams) => {
  const { user } = useAuth();
  const [state, setState] = useState<CallState>("idle");
  const [muted, setMuted] = useState(false);
  const [incomingFrom, setIncomingFrom] = useState<string | null>(null);
  const [peerDisplayName, setPeerDisplayName] = useState<string | null>(null);
  const [blockedByMe, setBlockedByMe] = useState(false);
  const [blockedByPeer, setBlockedByPeer] = useState(false);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const pendingOfferRef = useRef<RTCSessionDescriptionInit | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);

  // Ensure a hidden <audio> element exists for the remote stream
  useEffect(() => {
    if (typeof document === "undefined") return;
    let el = document.getElementById("voice-call-remote-audio") as HTMLAudioElement | null;
    if (!el) {
      el = document.createElement("audio");
      el.id = "voice-call-remote-audio";
      el.autoplay = true;
      (el as any).playsInline = true;
      document.body.appendChild(el);
    }
    remoteAudioRef.current = el;
  }, []);

  // Load peer display name
  useEffect(() => {
    if (!peerId) { setPeerDisplayName(null); return; }
    let cancelled = false;
    supabase
      .from("user_profiles")
      .select("display_name")
      .eq("user_id", peerId)
      .maybeSingle()
      .then(({ data }) => { if (!cancelled) setPeerDisplayName(data?.display_name ?? null); });
    return () => { cancelled = true; };
  }, [peerId]);

  // Load block status (both directions)
  const refreshBlocks = useCallback(async () => {
    if (!user || !claimId || !peerId) return;
    const { data } = await supabase
      .from("call_blocks")
      .select("blocker_id,blocked_id")
      .eq("claim_id", claimId);
    const list = data ?? [];
    setBlockedByMe(list.some((r: any) => r.blocker_id === user.id && r.blocked_id === peerId));
    setBlockedByPeer(list.some((r: any) => r.blocker_id === peerId && r.blocked_id === user.id));
  }, [user, claimId, peerId]);

  useEffect(() => { refreshBlocks(); }, [refreshBlocks]);

  const sendSignal = useCallback(
    async (type: string, payload: any = null) => {
      if (!user || !claimId || !peerId) return;
      await supabase.from("call_signals").insert({
        claim_id: claimId,
        sender_id: user.id,
        recipient_id: peerId,
        type,
        payload,
      });
    },
    [user, claimId, peerId]
  );

  const cleanup = useCallback(() => {
    if (pcRef.current) {
      try { pcRef.current.close(); } catch {}
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = null;
    }
    pendingOfferRef.current = null;
    pendingCandidatesRef.current = [];
    setMuted(false);
    setIncomingFrom(null);
    setState("idle");
  }, []);

  const createPeerConnection = useCallback(() => {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pc.onicecandidate = (e) => {
      if (e.candidate) sendSignal("ice", e.candidate.toJSON());
    };
    pc.ontrack = (e) => {
      if (remoteAudioRef.current && e.streams[0]) {
        remoteAudioRef.current.srcObject = e.streams[0];
      }
    };
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      if (s === "failed" || s === "disconnected" || s === "closed") {
        cleanup();
      }
    };
    pcRef.current = pc;
    return pc;
  }, [sendSignal, cleanup]);

  const acquireMic = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    localStreamRef.current = stream;
    return stream;
  }, []);

  const startCall = useCallback(async () => {
    if (!user || !claimId || !peerId) return;
    if (state !== "idle") return;
    // Block checks
    await refreshBlocks();
    if (blockedByMe) {
      toast({ title: "—", description: "Hai bloccato le chiamate da questo utente.", variant: "destructive" });
      return;
    }
    if (blockedByPeer) {
      toast({ title: "—", description: "L'altro utente ha bloccato le tue chiamate.", variant: "destructive" });
      return;
    }
    // Rate limit
    if (!checkRateLimit(claimId, user.id)) {
      toast({ title: "—", description: "Troppi tentativi. Riprova tra qualche minuto.", variant: "destructive" });
      return;
    }
    try {
      setState("calling");
      const pc = createPeerConnection();
      const stream = await acquireMic();
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await sendSignal("offer", offer);
    } catch (err: any) {
      toast({ title: "Errore chiamata", description: err.message ?? "Impossibile avviare la chiamata", variant: "destructive" });
      cleanup();
    }
  }, [user, claimId, peerId, state, blockedByMe, blockedByPeer, refreshBlocks, createPeerConnection, acquireMic, sendSignal, cleanup]);

  const blockPeer = useCallback(async () => {
    if (!user || !claimId || !peerId) return;
    const { error } = await supabase.from("call_blocks").insert({
      claim_id: claimId,
      blocker_id: user.id,
      blocked_id: peerId,
    });
    if (!error) {
      setBlockedByMe(true);
      if (state !== "idle") cleanup();
    }
    return !error;
  }, [user, claimId, peerId, state, cleanup]);

  const unblockPeer = useCallback(async () => {
    if (!user || !claimId || !peerId) return;
    const { error } = await supabase
      .from("call_blocks")
      .delete()
      .eq("claim_id", claimId)
      .eq("blocker_id", user.id)
      .eq("blocked_id", peerId);
    if (!error) setBlockedByMe(false);
    return !error;
  }, [user, claimId, peerId]);

  const acceptCall = useCallback(async () => {
    if (!pendingOfferRef.current) return;
    try {
      const pc = createPeerConnection();
      const stream = await acquireMic();
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      await pc.setRemoteDescription(new RTCSessionDescription(pendingOfferRef.current));
      // Apply any queued ICE candidates
      for (const c of pendingCandidatesRef.current) {
        try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch {}
      }
      pendingCandidatesRef.current = [];
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await sendSignal("answer", answer);
      pendingOfferRef.current = null;
      setIncomingFrom(null);
      setState("in-call");
    } catch (err: any) {
      toast({ title: "Errore", description: err.message ?? "Impossibile accettare la chiamata", variant: "destructive" });
      cleanup();
    }
  }, [createPeerConnection, acquireMic, sendSignal, cleanup]);

  const rejectCall = useCallback(async () => {
    await sendSignal("reject");
    cleanup();
  }, [sendSignal, cleanup]);

  const hangup = useCallback(async () => {
    await sendSignal("hangup");
    cleanup();
  }, [sendSignal, cleanup]);

  const toggleMute = useCallback(() => {
    if (!localStreamRef.current) return;
    const next = !muted;
    localStreamRef.current.getAudioTracks().forEach((t) => (t.enabled = !next));
    setMuted(next);
  }, [muted]);

  // Listen for signals
  useEffect(() => {
    if (!user || !claimId) return;
    const channel = supabase
      .channel(`call-signals-${claimId}-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "call_signals",
          filter: `recipient_id=eq.${user.id}`,
        },
        async (payload) => {
          const row: any = payload.new;
          if (row.claim_id !== claimId) return;

          if (row.type === "offer") {
            // Reject incoming if I blocked the caller
            if (blockedByMe) {
              await supabase.from("call_signals").insert({
                claim_id: claimId,
                sender_id: user.id,
                recipient_id: row.sender_id,
                type: "reject",
              });
              return;
            }
            if (state === "in-call" || state === "calling") {
              // busy: auto-reject
              await supabase.from("call_signals").insert({
                claim_id: claimId,
                sender_id: user.id,
                recipient_id: row.sender_id,
                type: "reject",
              });
              return;
            }
            pendingOfferRef.current = row.payload;
            setIncomingFrom(row.sender_id);
            setState("incoming");
          } else if (row.type === "answer") {
            const pc = pcRef.current;
            if (pc && pc.signalingState !== "closed") {
              await pc.setRemoteDescription(new RTCSessionDescription(row.payload));
              setState("in-call");
            }
          } else if (row.type === "ice") {
            const pc = pcRef.current;
            if (pc && pc.remoteDescription) {
              try { await pc.addIceCandidate(new RTCIceCandidate(row.payload)); } catch {}
            } else {
              pendingCandidatesRef.current.push(row.payload);
            }
          } else if (row.type === "hangup" || row.type === "reject") {
            if (row.type === "reject" && state === "calling") {
              toast({ title: "Chiamata rifiutata", description: "L'altro utente non ha risposto." });
            }
            cleanup();
          }
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, claimId, state, blockedByMe, cleanup]);

  // Cleanup on unmount
  useEffect(() => () => cleanup(), [cleanup]);

  return {
    state,
    muted,
    incomingFrom,
    peerDisplayName,
    blockedByMe,
    blockedByPeer,
    canCall: !!claimId && !!peerId && !!user && !blockedByMe && !blockedByPeer,
    startCall,
    acceptCall,
    rejectCall,
    hangup,
    toggleMute,
    blockPeer,
    unblockPeer,
  };
};