import { createContext, useContext, useEffect, useRef, useState, useCallback, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { toast } from "@/hooks/use-toast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Phone, PhoneOff, PhoneIncoming, Mic } from "lucide-react";

type CallState = "idle" | "calling" | "incoming" | "in-call";

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];

const RATE_LIMIT_MAX = 3;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;

const checkRateLimit = (claimId: string, userId: string): boolean => {
  try {
    const key = `call_attempts:${claimId}:${userId}`;
    const now = Date.now();
    const raw = localStorage.getItem(key);
    const arr: number[] = raw ? JSON.parse(raw) : [];
    const recent = arr.filter((t) => now - t < RATE_LIMIT_WINDOW_MS);
    if (recent.length >= RATE_LIMIT_MAX) return false;
    recent.push(now);
    localStorage.setItem(key, JSON.stringify(recent));
    return true;
  } catch { return true; }
};

interface CallContextValue {
  state: CallState;
  muted: boolean;
  activeClaimId: string | null;
  activePeerId: string | null;
  peerDisplayName: string | null;
  requestStartCall: (claimId: string, peerId: string) => void;
  acceptIncoming: () => void;
  rejectCall: () => Promise<void>;
  hangup: () => Promise<void>;
  toggleMute: () => void;
}

const CallContext = createContext<CallContextValue | null>(null);

export const useCall = () => {
  const ctx = useContext(CallContext);
  if (!ctx) throw new Error("useCall must be used within CallProvider");
  return ctx;
};

export const CallProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const { t } = useI18n();

  const [state, setState] = useState<CallState>("idle");
  const [muted, setMuted] = useState(false);
  const [activeClaimId, setActiveClaimId] = useState<string | null>(null);
  const [activePeerId, setActivePeerId] = useState<string | null>(null);
  const [peerDisplayName, setPeerDisplayName] = useState<string | null>(null);

  // dialogs
  const [callConsentOpen, setCallConsentOpen] = useState(false);
  const [dontShowConsent, setDontShowConsent] = useState(false);
  const [micConsentOpen, setMicConsentOpen] = useState(false);
  const [micConsentMode, setMicConsentMode] = useState<"start" | "accept">("start");
  const pendingStartRef = useRef<{ claimId: string; peerId: string } | null>(null);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const pendingOfferRef = useRef<RTCSessionDescriptionInit | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const stateRef = useRef<CallState>("idle");
  useEffect(() => { stateRef.current = state; }, [state]);

  // hidden audio element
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

  // Load peer display name when active peer changes
  useEffect(() => {
    if (!activePeerId) { setPeerDisplayName(null); return; }
    let cancelled = false;
    supabase
      .from("user_profiles")
      .select("display_name")
      .eq("user_id", activePeerId)
      .maybeSingle()
      .then(({ data }) => { if (!cancelled) setPeerDisplayName(data?.display_name ?? null); });
    return () => { cancelled = true; };
  }, [activePeerId]);

  const sendSignal = useCallback(
    async (type: string, recipientId: string, claimId: string, payload: any = null) => {
      if (!user) return;
      await supabase.from("call_signals").insert({
        claim_id: claimId,
        sender_id: user.id,
        recipient_id: recipientId,
        type,
        payload,
      });
    },
    [user]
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
    setState("idle");
    setActiveClaimId(null);
    setActivePeerId(null);
  }, []);

  const createPeerConnection = useCallback((claimId: string, peerId: string) => {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    pc.onicecandidate = (e) => {
      if (e.candidate) sendSignal("ice", peerId, claimId, e.candidate.toJSON());
    };
    pc.ontrack = (e) => {
      if (remoteAudioRef.current && e.streams[0]) {
        remoteAudioRef.current.srcObject = e.streams[0];
      }
    };
    pc.onconnectionstatechange = () => {
      const s = pc.connectionState;
      if (s === "failed" || s === "disconnected" || s === "closed") cleanup();
    };
    pcRef.current = pc;
    return pc;
  }, [sendSignal, cleanup]);

  const acquireMic = useCallback(async () => {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    localStreamRef.current = stream;
    return stream;
  }, []);

  const doStartCall = useCallback(async (claimId: string, peerId: string) => {
    if (!user) return;
    if (stateRef.current !== "idle") return;
    // Check blocks
    const { data: blocks } = await supabase
      .from("call_blocks")
      .select("blocker_id,blocked_id")
      .eq("claim_id", claimId);
    const list = blocks ?? [];
    if (list.some((r: any) => r.blocker_id === user.id && r.blocked_id === peerId)) {
      toast({ title: "—", description: "Hai bloccato le chiamate da questo utente.", variant: "destructive" });
      return;
    }
    if (list.some((r: any) => r.blocker_id === peerId && r.blocked_id === user.id)) {
      toast({ title: "—", description: "L'altro utente ha bloccato le tue chiamate.", variant: "destructive" });
      return;
    }
    if (!checkRateLimit(claimId, user.id)) {
      toast({ title: "—", description: "Troppi tentativi. Riprova tra qualche minuto.", variant: "destructive" });
      return;
    }
    try {
      setActiveClaimId(claimId);
      setActivePeerId(peerId);
      setState("calling");
      const pc = createPeerConnection(claimId, peerId);
      const stream = await acquireMic();
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await sendSignal("offer", peerId, claimId, offer);
    } catch (err: any) {
      toast({ title: "Errore chiamata", description: err.message ?? "Impossibile avviare la chiamata", variant: "destructive" });
      cleanup();
    }
  }, [user, createPeerConnection, acquireMic, sendSignal, cleanup]);

  const requestStartCall = useCallback((claimId: string, peerId: string) => {
    pendingStartRef.current = { claimId, peerId };
    const skip = localStorage.getItem("call_consent_skip") === "1";
    if (skip) {
      setMicConsentMode("start");
      setMicConsentOpen(true);
    } else {
      setDontShowConsent(false);
      setCallConsentOpen(true);
    }
  }, []);

  const doAcceptCall = useCallback(async () => {
    if (!pendingOfferRef.current || !activeClaimId || !activePeerId) return;
    try {
      const pc = createPeerConnection(activeClaimId, activePeerId);
      const stream = await acquireMic();
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
      await pc.setRemoteDescription(new RTCSessionDescription(pendingOfferRef.current));
      for (const c of pendingCandidatesRef.current) {
        try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch {}
      }
      pendingCandidatesRef.current = [];
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await sendSignal("answer", activePeerId, activeClaimId, answer);
      pendingOfferRef.current = null;
      setState("in-call");
    } catch (err: any) {
      toast({ title: "Errore", description: err.message ?? "Impossibile accettare la chiamata", variant: "destructive" });
      cleanup();
    }
  }, [activeClaimId, activePeerId, createPeerConnection, acquireMic, sendSignal, cleanup]);

  const acceptIncoming = useCallback(() => {
    setMicConsentMode("accept");
    setMicConsentOpen(true);
  }, []);

  const rejectCall = useCallback(async () => {
    if (activePeerId && activeClaimId) await sendSignal("reject", activePeerId, activeClaimId);
    cleanup();
  }, [activePeerId, activeClaimId, sendSignal, cleanup]);

  const hangup = useCallback(async () => {
    if (activePeerId && activeClaimId) await sendSignal("hangup", activePeerId, activeClaimId);
    cleanup();
  }, [activePeerId, activeClaimId, sendSignal, cleanup]);

  const toggleMute = useCallback(() => {
    if (!localStreamRef.current) return;
    setMuted((prev) => {
      const next = !prev;
      localStreamRef.current!.getAudioTracks().forEach((t) => (t.enabled = !next));
      return next;
    });
  }, []);

  // GLOBAL signal listener: works on any page as long as user is logged in
  useEffect(() => {
    if (!user) return;
    const channel = supabase
      .channel(`call-signals-global-${user.id}`)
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

          if (row.type === "offer") {
            // busy?
            if (stateRef.current === "in-call" || stateRef.current === "calling" || stateRef.current === "incoming") {
              await supabase.from("call_signals").insert({
                claim_id: row.claim_id,
                sender_id: user.id,
                recipient_id: row.sender_id,
                type: "reject",
              });
              return;
            }
            // check if I blocked this peer
            const { data: blocks } = await supabase
              .from("call_blocks")
              .select("blocker_id,blocked_id")
              .eq("claim_id", row.claim_id);
            const blockedByMe = (blocks ?? []).some(
              (r: any) => r.blocker_id === user.id && r.blocked_id === row.sender_id
            );
            if (blockedByMe) {
              await supabase.from("call_signals").insert({
                claim_id: row.claim_id,
                sender_id: user.id,
                recipient_id: row.sender_id,
                type: "reject",
              });
              return;
            }
            pendingOfferRef.current = row.payload;
            setActiveClaimId(row.claim_id);
            setActivePeerId(row.sender_id);
            setState("incoming");
          } else if (row.type === "answer") {
            const pc = pcRef.current;
            if (pc && pc.signalingState !== "closed") {
              try {
                await pc.setRemoteDescription(new RTCSessionDescription(row.payload));
                setState("in-call");
              } catch {}
            }
          } else if (row.type === "ice") {
            const pc = pcRef.current;
            if (pc && pc.remoteDescription) {
              try { await pc.addIceCandidate(new RTCIceCandidate(row.payload)); } catch {}
            } else {
              pendingCandidatesRef.current.push(row.payload);
            }
          } else if (row.type === "hangup" || row.type === "reject") {
            if (row.type === "reject" && stateRef.current === "calling") {
              toast({ title: "Chiamata rifiutata", description: "L'altro utente non ha risposto." });
            }
            cleanup();
          }
        }
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [user, cleanup]);

  const value: CallContextValue = {
    state,
    muted,
    activeClaimId,
    activePeerId,
    peerDisplayName,
    requestStartCall,
    acceptIncoming,
    rejectCall,
    hangup,
    toggleMute,
  };

  return (
    <CallContext.Provider value={value}>
      {children}

      {/* Incoming call dialog (global) */}
      <AlertDialog open={state === "incoming"}>
        <AlertDialogContent className="max-w-sm">
          <AlertDialogHeader>
            <div className="flex justify-center mb-2">
              <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center animate-pulse">
                <PhoneIncoming className="w-7 h-7 text-primary" />
              </div>
            </div>
            <AlertDialogTitle className="text-center">{t("call.incoming")}</AlertDialogTitle>
            <AlertDialogDescription className="text-center">
              {peerDisplayName ? `${t("call.from")} ${peerDisplayName}` : t("item.private_chat")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="sm:justify-center gap-2">
            <Button variant="destructive" className="gap-2" onClick={() => rejectCall()}>
              <PhoneOff className="w-4 h-4" />
              {t("call.reject")}
            </Button>
            <Button variant="default" className="gap-2 bg-green-600 hover:bg-green-700" onClick={acceptIncoming}>
              <Phone className="w-4 h-4" />
              {t("call.accept")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Outgoing privacy consent */}
      <AlertDialog open={callConsentOpen} onOpenChange={setCallConsentOpen}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>{t("call.privacy_title")}</AlertDialogTitle>
            <AlertDialogDescription asChild className="text-left">
              <ul className="list-disc pl-5 space-y-1">
                {t("call.privacy_desc").split("\n").map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex items-center gap-2 py-1">
            <Checkbox
              id="call-consent-skip"
              checked={dontShowConsent}
              onCheckedChange={(v) => setDontShowConsent(v === true)}
            />
            <label htmlFor="call-consent-skip" className="text-sm text-muted-foreground cursor-pointer">
              {t("call.privacy_dont_show")}
            </label>
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => { pendingStartRef.current = null; }}>
              {t("call.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (dontShowConsent) localStorage.setItem("call_consent_skip", "1");
                setCallConsentOpen(false);
                setMicConsentMode("start");
                setMicConsentOpen(true);
              }}
            >
              {t("call.privacy_continue")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Mic consent */}
      <AlertDialog open={micConsentOpen} onOpenChange={setMicConsentOpen}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <div className="flex justify-center mb-2">
              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                <Mic className="w-6 h-6 text-primary" />
              </div>
            </div>
            <AlertDialogTitle className="text-center">{t("call.mic_consent_title")}</AlertDialogTitle>
            <AlertDialogDescription className="text-left">
              {t("call.mic_consent_desc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => {
              if (micConsentMode === "accept") rejectCall();
              pendingStartRef.current = null;
            }}>
              {t("call.cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              className="gap-2"
              onClick={async () => {
                setMicConsentOpen(false);
                if (micConsentMode === "start") {
                  const p = pendingStartRef.current;
                  pendingStartRef.current = null;
                  if (p) await doStartCall(p.claimId, p.peerId);
                } else {
                  await doAcceptCall();
                }
              }}
            >
              <Mic className="w-4 h-4" />
              {t("call.mic_consent_allow")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </CallContext.Provider>
  );
};

// Helper hook for per-claim block status (used in ItemDetail dropdown)
export const useCallBlocks = (claimId: string | null, peerId: string | null) => {
  const { user } = useAuth();
  const [blockedByMe, setBlockedByMe] = useState(false);
  const [blockedByPeer, setBlockedByPeer] = useState(false);

  const refresh = useCallback(async () => {
    if (!user || !claimId || !peerId) {
      setBlockedByMe(false); setBlockedByPeer(false); return;
    }
    const { data } = await supabase
      .from("call_blocks")
      .select("blocker_id,blocked_id")
      .eq("claim_id", claimId);
    const list = data ?? [];
    setBlockedByMe(list.some((r: any) => r.blocker_id === user.id && r.blocked_id === peerId));
    setBlockedByPeer(list.some((r: any) => r.blocker_id === peerId && r.blocked_id === user.id));
  }, [user, claimId, peerId]);

  useEffect(() => { refresh(); }, [refresh]);

  const blockPeer = useCallback(async () => {
    if (!user || !claimId || !peerId) return false;
    const { error } = await supabase.from("call_blocks").insert({
      claim_id: claimId, blocker_id: user.id, blocked_id: peerId,
    });
    if (!error) setBlockedByMe(true);
    return !error;
  }, [user, claimId, peerId]);

  const unblockPeer = useCallback(async () => {
    if (!user || !claimId || !peerId) return false;
    const { error } = await supabase
      .from("call_blocks")
      .delete()
      .eq("claim_id", claimId)
      .eq("blocker_id", user.id)
      .eq("blocked_id", peerId);
    if (!error) setBlockedByMe(false);
    return !error;
  }, [user, claimId, peerId]);

  return { blockedByMe, blockedByPeer, blockPeer, unblockPeer, refresh };
};