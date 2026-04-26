import { useEffect, useRef, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/hooks/use-toast";

type CallState = "idle" | "calling" | "incoming" | "in-call";

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

interface UseVoiceCallParams {
  claimId: string | null;
  peerId: string | null; // the other participant (owner or claimer)
}

export const useVoiceCall = ({ claimId, peerId }: UseVoiceCallParams) => {
  const { user } = useAuth();
  const [state, setState] = useState<CallState>("idle");
  const [muted, setMuted] = useState(false);
  const [incomingFrom, setIncomingFrom] = useState<string | null>(null);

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
  }, [user, claimId, peerId, state, createPeerConnection, acquireMic, sendSignal, cleanup]);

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
  }, [user, claimId, state, cleanup]);

  // Cleanup on unmount
  useEffect(() => () => cleanup(), [cleanup]);

  return {
    state,
    muted,
    incomingFrom,
    canCall: !!claimId && !!peerId && !!user,
    startCall,
    acceptCall,
    rejectCall,
    hangup,
    toggleMute,
  };
};