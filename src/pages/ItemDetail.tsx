import { useParams, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { useItemLikes } from "@/hooks/useItemLikes";
import { useItemClaim } from "@/hooks/useItemClaim";
import { useItemQuestions, useMyRecentQuestions } from "@/hooks/useItemQuestions";
import { useClaimChat } from "@/hooks/useClaimChat";
import { useSubscription } from "@/hooks/useSubscription";
import { useCall, useCallBlocks } from "@/contexts/CallContext";

import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import OwnerBadge from "@/components/OwnerBadge";
import { Carousel, CarouselContent, CarouselItem, CarouselPrevious, CarouselNext, type CarouselApi } from "@/components/ui/carousel";
import { Heart, ArrowLeft, Send, MessageCircle, Clock, Lock, Info, XCircle, AlertTriangle, CheckCircle, Bell, BellOff, Crown, Users, Phone, PhoneOff, Mic, MicOff, MoreVertical, ShieldOff, Shield } from "lucide-react";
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
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { toast } from "@/hooks/use-toast";
import { toast as sonner } from "sonner";
import { containsContactInfo } from "@/lib/contactFilter";
import { containsInappropriateContent } from "@/lib/inappropriateFilter";
import { detectSpam } from "@/lib/spamFilter";
import { openAppeal } from "@/lib/appeal";
import tokenIcon from "@/assets/logo.png";
import { useState, useRef, useEffect } from "react";
import type { Item } from "@/hooks/useItems";

const formatMsgTime = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const sameDay = d.toDateString() === today.toDateString();
  const time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  if (sameDay) return time;
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return `ieri ${time}`;
  return `${d.toLocaleDateString([], { day: "2-digit", month: "2-digit" })} ${time}`;
};

const ItemDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t } = useI18n();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);


  const { data: item, isLoading } = useQuery({
    queryKey: ["item", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("items")
        .select("*")
        .eq("id", id!)
        .maybeSingle();
      if (error) throw error;
      return (data as Item) ?? null;
    },
    enabled: !!id,
  });

  const [pickupCompleted, setPickupCompleted] = useState(false);
  const { likesCount, isLiked, toggleLike } = useItemLikes(id!);
  const { activeClaim, userClaim, isInNegotiation, isUserClaimer, isUserQueued, queuePosition, queueSize, createClaim, isCreating, cancelClaim, isCancelling, confirmPickup, isConfirming } = useItemClaim(id!);
  const { isPremium } = useSubscription();
  const { questions, askQuestion, answerQuestion } = useItemQuestions(id!);
  const { data: myRecentQuestions = [] } = useMyRecentQuestions();
  const isOwner = user?.id === item?.user_id;
  const currentClaimId = activeClaim?.id ?? userClaim?.id ?? null;
  const { messages, sendMessage, isSending } = useClaimChat(!isOwner && isUserClaimer ? currentClaimId : null);

  const [chatInput, setChatInput] = useState("");
  const [notifyEnabled, setNotifyEnabled] = useState(false);
  const [questionInput, setQuestionInput] = useState("");
  const [answerInputs, setAnswerInputs] = useState<Record<string, string>>({});
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [pickupConfirmOpen, setPickupConfirmOpen] = useState(false);
  const [cancelType, setCancelType] = useState<"owner" | "claimer">("owner");
  const [carouselApi, setCarouselApi] = useState<CarouselApi | null>(null);
  const [currentSlide, setCurrentSlide] = useState(0);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!carouselApi) return;
    const onSelect = () => setCurrentSlide(carouselApi.selectedScrollSnap());
    onSelect();
    carouselApi.on("select", onSelect);
    return () => { carouselApi.off("select", onSelect); };
  }, [carouselApi]);

  // For owner, get their active claim chat
  const ownerClaimId = isOwner ? currentClaimId : null;
  const ownerChat = useClaimChat(ownerClaimId);

  const activeChat = isOwner ? ownerChat : { messages, sendMessage, isSending };

  // Voice call setup
  const callClaimId = isOwner ? ownerClaimId : (isUserClaimer ? userClaim?.id ?? null : null);
  const callPeerId = isOwner
    ? (activeClaim?.claimer_id ?? null)
    : (item?.user_id ?? null);
  const globalCall = useCall();
  const { blockedByMe, blockedByPeer, blockPeer, unblockPeer } = useCallBlocks(callClaimId, callPeerId);
  // Local view of call state: only show in-call/calling UI for THIS claim
  const isThisClaimCall = globalCall.activeClaimId === callClaimId && callClaimId != null;
  const callState = isThisClaimCall ? globalCall.state : "idle";
  const canCall = !!callClaimId && !!callPeerId && !!user && !blockedByMe && !blockedByPeer;
  const call = {
    canCall,
    state: callState,
    muted: globalCall.muted,
    blockedByMe,
    blockedByPeer,
    peerDisplayName: globalCall.peerDisplayName,
    startCall: () => callClaimId && callPeerId && globalCall.requestStartCall(callClaimId, callPeerId),
    hangup: globalCall.hangup,
    toggleMute: globalCall.toggleMute,
    blockPeer,
    unblockPeer,
  };

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeChat.messages]);

  // Logs a blocked message to the backend and shows a toast with an "Appeal" action.
  const notifyBlocked = async (input: {
    surface: "public_question" | "public_answer" | "private_chat";
    kind: "contact" | "inappropriate" | "spam";
    reason: string;
    content: string;
    itemId?: string | null;
    claimId?: string | null;
  }) => {
    let decisionId: string | null = null;
    try {
      const { data } = await supabase.functions.invoke("log-message-moderation", {
        body: {
          surface: input.surface,
          filter_kind: input.kind,
          reason: input.reason,
          content: input.content,
          item_id: input.itemId ?? null,
          claim_id: input.claimId ?? null,
        },
      });
      decisionId = (data as { decision_id?: string } | null)?.decision_id ?? null;
    } catch (e) {
      console.warn("log-message-moderation failed", e);
    }
    sonner.error(input.reason, {
      duration: 8000,
      description: decisionId ? `Rif. ${decisionId.slice(0, 8)}` : undefined,
      action: decisionId
        ? {
            label: "Richiedi riesame",
            onClick: () => openAppeal({ decisionId: decisionId!, kind: "message", reason: input.reason }),
          }
        : undefined,
    });
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <div className="max-w-3xl mx-auto px-4 py-12 text-center text-muted-foreground">{t("items.loading")}</div>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="max-w-xl mx-auto px-6 py-16 text-center">
          <div className="mx-auto w-20 h-20 rounded-full bg-muted flex items-center justify-center mb-6">
            <AlertTriangle className="w-10 h-10 text-muted-foreground" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground mb-4">Oh-oh!</h1>
          <p className="text-muted-foreground mb-8">
            L'oggetto non è più disponibile.
          </p>
          <Button onClick={() => navigate("/")} className="rounded-lg">
            Torna alla homepage
          </Button>
        </main>
      </div>
    );
  }

  if (!isOwner && (item.status === "claimed" || item.status === "in_negotiation") && !isUserClaimer && !isUserQueued) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="max-w-xl mx-auto px-6 py-16 text-center">
          <div className="mx-auto w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center mb-6">
            <Lock className="w-10 h-10 text-primary" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground mb-4">Oggetto appena sbloccato</h1>
          <p className="text-muted-foreground mb-8">
            Questo oggetto è appena stato sbloccato da un altro utente ed è in fase di ritiro. Riceverai una notifica se tornerà nuovamente disponibile.
          </p>
          <Button onClick={() => navigate("/")} className="rounded-lg">
            Torna alla homepage
          </Button>
        </main>
      </div>
    );
  }

  if (!isOwner && item.status === "withdrawn") {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="max-w-xl mx-auto px-6 py-16 text-center">
          <div className="mx-auto w-20 h-20 rounded-full bg-muted flex items-center justify-center mb-6">
            <AlertTriangle className="w-10 h-10 text-muted-foreground" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground mb-4">Oh-oh!</h1>
          <p className="text-muted-foreground mb-8">L'oggetto non è più disponibile.</p>
          <Button onClick={() => navigate("/")} className="rounded-lg">
            Torna alla homepage
          </Button>
        </main>
      </div>
    );
  }

  if (pickupCompleted) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="max-w-xl mx-auto px-6 py-16 text-center">
          <div className="mx-auto w-20 h-20 rounded-full bg-primary/10 flex items-center justify-center mb-6">
            <CheckCircle className="w-10 h-10 text-primary" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-foreground mb-4">
            Congratulazioni! 🎉
          </h1>
          <p className="text-muted-foreground mb-8">
            Hai contribuito a un futuro più ecosostenibile. Grazie per aver dato nuova vita a questo oggetto.
          </p>
          <Button onClick={() => navigate("/")} className="rounded-lg">
            Torna alla homepage
          </Button>
        </main>
      </div>
    );
  }

  const handleClaim = () => {
    if (!user) {
      navigate("/tokens");
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmClaim = () => {
    setConfirmOpen(false);
    createClaim();
  };

  const handleSendChat = async (event?: { preventDefault: () => void }) => {
    event?.preventDefault();
    if (!chatInput.trim()) return;
    if (containsInappropriateContent(chatInput)) {
      void notifyBlocked({
        surface: "private_chat",
        kind: "inappropriate",
        reason: t("item.inappropriate_blocked"),
        content: chatInput,
        itemId: item.id,
        claimId: (isOwner ? ownerClaimId : userClaim?.id) ?? null,
      });
      return;
    }
    try {
      await activeChat.sendMessage({ content: chatInput.trim(), itemId: item.id });
      setChatInput("");
    } catch (error: any) {
      toast({ title: "Errore", description: error?.message ?? "Messaggio non inviato", variant: "destructive" });
    }
  };

  const handleAskQuestion = () => {
    if (!questionInput.trim()) return;
    if (!user) {
      navigate("/login", { state: { from: window.location.pathname + window.location.search, reason: "question" } });
      return;
    }
    if (containsContactInfo(questionInput)) {
      void notifyBlocked({
        surface: "public_question",
        kind: "contact",
        reason: t("item.contact_blocked"),
        content: questionInput,
        itemId: item.id,
      });
      return;
    }
    if (containsInappropriateContent(questionInput)) {
      void notifyBlocked({
        surface: "public_question",
        kind: "inappropriate",
        reason: t("item.inappropriate_blocked"),
        content: questionInput,
        itemId: item.id,
      });
      return;
    }
    const spamKind = detectSpam(questionInput, myRecentQuestions);
    if (spamKind) {
      const reasonKey =
        spamKind === "repeated_chars" ? "item.spam_repeated"
        : spamKind === "all_caps" ? "item.spam_caps"
        : spamKind === "promo" ? "item.spam_promo"
        : spamKind === "duplicate" ? "item.spam_duplicate"
        : "item.spam_rate";
      void notifyBlocked({
        surface: "public_question",
        kind: "spam",
        reason: t(reasonKey),
        content: questionInput,
        itemId: item.id,
      });
      return;
    }
    askQuestion(questionInput.trim());
    setQuestionInput("");
  };

  const handleCancelClaim = (type: "owner" | "claimer") => {
    setCancelType(type);
    setCancelConfirmOpen(true);
  };

  const handleConfirmCancel = () => {
    setCancelConfirmOpen(false);
    const claimId = activeClaim?.id;
    if (claimId) cancelClaim(claimId);
  };

  // Countdown helper
  const getCountdown = () => {
    if (!activeClaim?.expires_at) return null;
    const now = new Date().getTime();
    const expires = new Date(activeClaim.expires_at).getTime();
    const diff = expires - now;
    if (diff <= 0) return { expired: true, days: 0, hours: 0, mins: 0 };
    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
    return { expired: false, days, hours, mins };
  };

  const countdown = getCountdown();

  // Owner has responded if there is at least one chat message from the item owner
  const ownerResponded = !!item?.user_id && (activeChat?.messages ?? []).some(
    (m: any) => m.sender_id === item.user_id
  );
  const showCountdown = countdown && !ownerResponded;

  const showChat = (isUserClaimer || (isOwner && activeClaim));
  // For claimer/owner with active claim, chat is always open (no toggle)
  const chatAlwaysOpen = showChat;

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-6xl mx-auto px-3 sm:px-6 py-3 sm:py-6">
        {/* Back */}
        <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground mb-2 sm:mb-4 text-xs sm:text-sm">
          <ArrowLeft className="w-4 h-4" />
          {t("nav.explore")}
        </button>

        <div className="lg:grid lg:grid-cols-2 lg:gap-6 lg:items-start">
        <div className="lg:sticky lg:top-4">

        {/* Images carousel — compact to keep unlock + chat above the fold */}
        {(() => {
          const images = (item.image_urls && item.image_urls.length > 0)
            ? item.image_urls
            : [item.image_url || "https://images.unsplash.com/photo-1503602642458-232111445657?w=600&h=450&fit=crop"];
          return (
            <div className="relative mb-3">
              <Carousel setApi={setCarouselApi} opts={{ loop: images.length > 1 }} className="w-full">
                <CarouselContent>
                  {images.map((url, idx) => (
                    <CarouselItem key={idx}>
                      <div className="rounded-xl overflow-hidden bg-secondary h-[22vh] sm:h-[28vh] lg:h-[45vh] flex items-center justify-center">
                        <img
                          src={url}
                          alt={`${item.title} ${idx + 1}`}
                          className="w-full h-full object-contain"
                        />
                      </div>
                    </CarouselItem>
                  ))}
                </CarouselContent>
                {images.length > 1 && (
                  <>
                    <CarouselPrevious className="left-2 -translate-y-1/2 top-1/2" />
                    <CarouselNext className="right-2 -translate-y-1/2 top-1/2" />
                    <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1.5">
                      {images.map((_, idx) => (
                        <button
                          key={idx}
                          onClick={() => carouselApi?.scrollTo(idx)}
                          aria-label={`Slide ${idx + 1}`}
                          className={`h-1.5 rounded-full transition-all ${idx === currentSlide ? "w-6 bg-primary" : "w-1.5 bg-background/70"}`}
                        />
                      ))}
                    </div>
                  </>
                )}
              </Carousel>
            </div>
          );
        })()}

        {/* Title + Like + Status */}
        <div className="flex items-start justify-between gap-3 mb-2 sm:mb-3">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-2xl font-bold text-foreground truncate">{item.title}</h1>
            {item.address && (
              <p className="text-muted-foreground text-xs sm:text-sm mt-0.5 truncate">{item.address}</p>
            )}
            {item.user_id && (
              <div className="mt-2">
                <OwnerBadge
                  userId={
                    isInNegotiation && isOwner && activeClaim?.claimer_id
                      ? activeClaim.claimer_id
                      : item.user_id
                  }
                  size="md"
                />
              </div>
            )}
            {item.description && (
              <p className="hidden sm:block text-foreground/80 mt-3">{item.description}</p>
            )}
          </div>
          {isOwner ? (
            <div className="flex flex-col items-center gap-0.5 shrink-0 pt-1">
              <Heart className="w-5 h-5 sm:w-6 sm:h-6 text-muted-foreground" />
              <span className="text-xs text-muted-foreground">{likesCount}</span>
            </div>
          ) : (
            <button
              onClick={() => user ? toggleLike() : navigate("/login", { state: { from: window.location.pathname + window.location.search, reason: "like" } })}
              className="flex flex-col items-center gap-0.5 shrink-0 pt-1"
            >
              <Heart className={`w-5 h-5 sm:w-6 sm:h-6 transition-colors ${isLiked ? "fill-destructive text-destructive" : "text-muted-foreground hover:text-destructive"}`} />
              <span className="text-xs text-muted-foreground">{likesCount}</span>
            </button>
          )}
        </div>
        </div>
        <div>

        {(!isOwner || isInNegotiation) && (
        <div className="rounded-xl border border-border p-3 mb-4 space-y-2">
          {/* Info box: what happens when you exchange a token */}
          {!isOwner && !userClaim && !isUserClaimer && (
            <div className="space-y-2 bg-primary/5 rounded-lg p-3">
              <div className="flex gap-2 items-start">
                <Info className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                <p className="text-xs text-muted-foreground">{t("item.token_exchange_info_1")}</p>
              </div>
              <div className="flex gap-2 items-start">
                <CheckCircle className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                <p className="text-xs text-muted-foreground">{t("item.token_exchange_info_2")}</p>
              </div>
            </div>
          )}

          {isInNegotiation && !isUserClaimer && !isOwner && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Clock className="w-4 h-4" />
                <span>{t("item.in_negotiation")}</span>
              </div>
              {queueSize > 0 && (
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Users className="w-3.5 h-3.5" />
                  <span>{queueSize} {queueSize === 1 ? "persona in coda" : "persone in coda"}</span>
                </div>
              )}

              {isUserQueued ? (
                <div className="rounded-lg border border-primary/40 bg-primary/5 p-3 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-primary">
                    <Crown className="w-4 h-4" />
                    Sei in coda · posizione {queuePosition ?? "—"}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Riceverai una notifica quando sarà il tuo turno. Gli abbonati Premium hanno la priorità.
                  </p>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="w-full gap-1.5 rounded-lg text-destructive hover:text-destructive hover:bg-destructive/10"
                    onClick={() => { if (userClaim?.id) cancelClaim(userClaim.id); }}
                    disabled={isCancelling}
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    Esci dalla coda
                  </Button>
                </div>
              ) : isPremium ? (
                <div className="space-y-2">
                  <Button
                    variant="claim"
                    className="w-full rounded-lg gap-2 text-sm"
                    onClick={() => createClaim()}
                    disabled={isCreating}
                  >
                    <Crown className="w-4 h-4" />
                    Mettiti in coda (priorità Premium)
                  </Button>
                  <p className="text-xs text-muted-foreground text-center">
                    Sarai promosso automaticamente se l'attuale ritiro viene annullato.
                  </p>
                </div>
              ) : user ? (
                <Button
                  variant="outline"
                  className="w-full rounded-lg gap-2 text-sm border-primary/40 text-primary hover:bg-primary/10"
                  onClick={() => navigate("/premium")}
                >
                  <Crown className="w-4 h-4" />
                  Passa a Premium per metterti in coda
                </Button>
              ) : null}
            </div>
          )}

          {!isOwner && !userClaim && !isUserClaimer && !isInNegotiation && (
            <Button
              variant="claim"
              className="w-full rounded-lg gap-2 text-sm"
              onClick={handleClaim}
              disabled={isCreating}
            >
              <img src={tokenIcon} alt="" width={20} height={20} className="w-5 h-5" />
              {t("item.exchange_and_chat")}
            </Button>
          )}

          {!isOwner && !userClaim && !isUserClaimer && !isInNegotiation && (
            <p className="text-xs text-muted-foreground text-center">{t("item.use_qa_hint")}</p>
          )}

          {isUserClaimer && (
            <div className="space-y-3">
              <div className="text-sm text-primary font-medium">{t("item.your_claim_active")}</div>
              <ul className="text-xs text-muted-foreground list-disc pl-4 space-y-1">
                <li>{t("item.your_claim_bullet1")}</li>
                <li>{t("item.your_claim_bullet2")}</li>
              </ul>
              
              {/* Countdown */}
              {showCountdown && (
                <div className={`flex items-center gap-2 text-sm font-medium ${countdown.expired ? "text-destructive" : "text-foreground"}`}>
                  <Clock className="w-4 h-4" />
                  {t("item.countdown_expires_static")}
                </div>
              )}

              <Button
                variant="default"
                className="w-full gap-2 rounded-lg"
                onClick={() => setPickupConfirmOpen(true)}
                disabled={isConfirming}
              >
                <CheckCircle className="w-4 h-4" />
                {t("item.confirm_pickup")}
              </Button>
            </div>
          )}


          {isOwner && isInNegotiation && (
            <div className="space-y-3">
              <div className="text-sm text-primary font-medium">{t("item.claim_received")}</div>
              <p className="text-xs text-muted-foreground">{t("item.claim_received_desc")}</p>
              
              {/* Countdown */}
              {showCountdown && (
                <div className={`flex items-center gap-2 text-sm font-medium ${countdown.expired ? "text-destructive" : "text-foreground"}`}>
                  <Clock className="w-4 h-4" />
                  {countdown.expired
                    ? t("item.countdown_expired")
                    : `${t("item.countdown_expires")} ${countdown.days}${t("item.countdown_days")} ${countdown.hours}${t("item.countdown_hours")} ${countdown.mins}${t("item.countdown_mins")}`
                  }
                </div>
              )}

              <Button
                variant="ghost"
                className="w-full gap-2 rounded-lg text-destructive hover:text-destructive hover:bg-destructive/10"
                onClick={() => handleCancelClaim("owner")}
                disabled={isCancelling}
              >
                <XCircle className="w-4 h-4" />
                {t("item.owner_cancel")}
              </Button>
              <p className="text-xs text-muted-foreground text-center">{t("item.owner_cancel_desc")}</p>
            </div>
          )}
        </div>
        )}

        {/* Private Chat (always visible for claimer + owner when claim active) */}
        {showChat && (
          <div className="rounded-xl border border-border mb-4">
          <div className="border-b border-border px-4 py-2 flex items-center justify-between gap-2">
              <h3 className="font-semibold text-foreground flex items-center gap-2 text-sm">
                <Lock className="w-4 h-4" />
                {t("item.private_chat")}
              </h3>
              <div className="flex items-center gap-1.5">
              {call.canCall && (
                <>
                  {call.state === "idle" && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-8 gap-1.5 rounded-lg"
                      onClick={call.startCall}
                      title={t("call.start")}
                    >
                      <Phone className="w-4 h-4 text-primary" />
                      <span className="hidden sm:inline">{t("call.start")}</span>
                    </Button>
                  )}
                  {call.state === "calling" && (
                    <Button
                      size="sm"
                      variant="destructive"
                      className="h-8 gap-1.5 rounded-lg animate-pulse"
                      onClick={call.hangup}
                    >
                      <PhoneOff className="w-4 h-4" />
                      <span className="hidden sm:inline">{t("call.calling")}</span>
                    </Button>
                  )}
                  {call.state === "in-call" && (
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs text-primary font-medium hidden sm:inline">{t("call.in_call")}</span>
                      <Button
                        size="icon"
                        variant="outline"
                        className="h-8 w-8 rounded-lg"
                        onClick={call.toggleMute}
                        title={call.muted ? t("call.unmute") : t("call.mute")}
                      >
                        {call.muted ? <MicOff className="w-4 h-4 text-destructive" /> : <Mic className="w-4 h-4" />}
                      </Button>
                      <Button
                        size="icon"
                        variant="destructive"
                        className="h-8 w-8 rounded-lg"
                        onClick={call.hangup}
                        title={t("call.hangup")}
                      >
                        <PhoneOff className="w-4 h-4" />
                      </Button>
                    </div>
                  )}
                </>
              )}
              {(callClaimId && callPeerId) && call.state === "idle" && (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button size="icon" variant="ghost" className="h-8 w-8 rounded-lg" title="Menu">
                      <MoreVertical className="w-4 h-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {call.blockedByMe ? (
                      <DropdownMenuItem onClick={async () => {
                        const ok = await call.unblockPeer();
                        if (ok) toast({ description: t("call.unblocked_toast") });
                      }}>
                        <Shield className="w-4 h-4 mr-2" />
                        {t("call.unblock_peer")}
                      </DropdownMenuItem>
                    ) : (
                      <DropdownMenuItem onClick={async () => {
                        const ok = await call.blockPeer();
                        if (ok) toast({ description: t("call.blocked_toast") });
                      }} className="text-destructive focus:text-destructive">
                        <ShieldOff className="w-4 h-4 mr-2" />
                        {t("call.block_peer")}
                      </DropdownMenuItem>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              </div>
            </div>
            <div className="h-32 sm:h-48 overflow-y-auto p-3 space-y-2">
              {activeChat.messages.length === 0 && (
                <p className="text-muted-foreground text-sm text-center py-8">{t("item.chat_empty")}</p>
              )}
              {activeChat.messages.map((msg) => (
                <div key={msg.id} className={`flex ${msg.sender_id === user?.id ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[75%] rounded-lg px-3 py-2 text-sm ${msg.sender_id === user?.id ? "bg-primary text-primary-foreground" : "bg-secondary text-foreground"}`}>
                    <div>{msg.content}</div>
                    <div className={`text-[10px] mt-1 text-right ${msg.sender_id === user?.id ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                      {formatMsgTime(msg.created_at)}
                    </div>
                  </div>
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>
            <form className="border-t border-border p-3 flex gap-2" onSubmit={handleSendChat}>
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={t("item.type_message")}
                className="flex-1 bg-secondary rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none"
              />
              <Button size="icon" variant="default" type="submit" className="rounded-lg shrink-0" disabled={activeChat.isSending || !chatInput.trim()}>
                <Send className="w-4 h-4" />
              </Button>
            </form>
            {/* Help section inside chat */}
            {isUserClaimer && (
              <div className="border-t border-border p-3">
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full gap-2 rounded-lg text-destructive hover:text-destructive hover:bg-destructive/10 text-xs"
                  onClick={() => handleCancelClaim("claimer")}
                  disabled={isCancelling}
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  {t("item.claimer_report")}
                </Button>
                <p className="text-xs text-muted-foreground text-center mt-1">{t("item.claimer_report_desc")}</p>
              </div>
            )}
          </div>
        )}

        {/* Public Q&A — hidden for claimer/owner with active claim */}
        {!showChat && (
        <div className="rounded-xl border border-border mb-4">
          <div className="border-b border-border px-4 py-2">
            <h3 className="font-semibold text-foreground flex items-center gap-2 text-sm">
              <MessageCircle className="w-4 h-4" />
              {t("item.qa_title")}
            </h3>
          </div>
          <div className="p-3 space-y-3">
            {/* Frozen state for other users when item is in negotiation */}
            {isInNegotiation && !isOwner && !isUserClaimer ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Lock className="w-4 h-4" />
                  <span>{t("item.qa_frozen")}</span>
                </div>
                <Button
                  variant="outline"
                  className="w-full gap-2 rounded-lg"
                  onClick={() => setNotifyEnabled(!notifyEnabled)}
                >
                  {notifyEnabled ? <BellOff className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
                  {notifyEnabled ? t("item.notify_enabled") : t("item.notify_available")}
                </Button>

                {/* Still show existing questions read-only */}
                {questions.map((q) => (
                  <div key={q.id} className="space-y-2">
                    <div className="bg-secondary rounded-lg px-3 py-2">
                      <p className="text-sm text-foreground">{q.content}</p>
                      <p className="text-xs text-muted-foreground mt-1">{t("item.anonymous")} · {formatMsgTime(q.created_at)}</p>
                    </div>
                    {q.answer && (
                      <div className="bg-accent rounded-lg px-3 py-2 ml-4">
                        <p className="text-sm text-accent-foreground">{q.answer}</p>
                        <p className="text-xs text-muted-foreground mt-1">{t("item.owner_reply")}{q.answered_at ? ` · ${formatMsgTime(q.answered_at)}` : ""}</p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <>
                {/* Ask — owners can only answer, not ask */}
                {!isOwner && (
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={questionInput}
                      onChange={(e) => setQuestionInput(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleAskQuestion()}
                      placeholder={t("item.ask_question")}
                      className="flex-1 bg-secondary rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none"
                    />
                    <Button size="icon" variant="outline" className="rounded-lg shrink-0" onClick={handleAskQuestion}>
                      <Send className="w-4 h-4" />
                    </Button>
                  </div>
                )}

                {/* Questions list */}
                {questions.length === 0 && (
                  <p className="text-muted-foreground text-sm text-center py-4">{t("item.no_questions")}</p>
                )}
                {questions.map((q) => (
                  <div key={q.id} className="space-y-2">
                    <div className="bg-secondary rounded-lg px-3 py-2">
                      <p className="text-sm text-foreground">{q.content}</p>
                      <p className="text-xs text-muted-foreground mt-1">{t("item.anonymous")} · {formatMsgTime(q.created_at)}</p>
                    </div>
                    {q.answer && (
                      <div className="bg-accent rounded-lg px-3 py-2 ml-4">
                        <p className="text-sm text-accent-foreground whitespace-pre-line">{q.answer}</p>
                        <p className="text-xs text-muted-foreground mt-1">{t("item.owner_reply")}{q.answered_at ? ` · ${formatMsgTime(q.answered_at)}` : ""}</p>
                      </div>
                    )}
                    {isOwner && (
                      <div className="flex gap-2 ml-4">
                        <input
                          type="text"
                          value={answerInputs[q.id] || ""}
                          onChange={(e) => setAnswerInputs((p) => ({ ...p, [q.id]: e.target.value }))}
                          placeholder={t("item.write_answer")}
                          className="flex-1 bg-accent rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground outline-none"
                        />
                        <Button
                          size="icon"
                          variant="outline"
                          className="rounded-lg shrink-0"
                          onClick={() => {
                            const answer = answerInputs[q.id]?.trim();
                            if (answer) {
                              if (containsContactInfo(answer)) {
                                void notifyBlocked({
                                  surface: "public_answer",
                                  kind: "contact",
                                  reason: t("item.contact_blocked"),
                                  content: answer,
                                  itemId: item.id,
                                });
                                return;
                              }
                              if (containsInappropriateContent(answer)) {
                                void notifyBlocked({
                                  surface: "public_answer",
                                  kind: "inappropriate",
                                  reason: t("item.inappropriate_blocked"),
                                  content: answer,
                                  itemId: item.id,
                                });
                                return;
                              }
                              answerQuestion({ questionId: q.id, answer });
                              setAnswerInputs((p) => ({ ...p, [q.id]: "" }));
                            }
                          }}
                        >
                          <Send className="w-4 h-4" />
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </>
            )}
          </div>
        </div>
        )}
        </div>
        </div>
      </main>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="max-w-sm">
          <AlertDialogHeader>
            <div className="flex justify-center mb-2">
              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                <img src={tokenIcon} alt="" className="w-7 h-7" />
              </div>
            </div>
            <AlertDialogTitle className="text-center">{t("item.confirm_title")}</AlertDialogTitle>
            <div className="space-y-3 pt-2 text-left">
              <div className="flex gap-2.5 items-start">
                <Info className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                <p className="text-sm text-muted-foreground text-left">{t("item.confirm_step1")}</p>
              </div>
              <div className="flex gap-2.5 items-start">
                <Clock className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                <p className="text-sm text-muted-foreground text-left">{t("item.confirm_step2")}</p>
              </div>
              <div className="flex gap-2.5 items-start">
                <AlertTriangle className="w-4 h-4 text-destructive mt-0.5 shrink-0" />
                <p className="text-sm text-muted-foreground text-left">{t("item.confirm_step3")}</p>
              </div>
              <div className="flex gap-2.5 items-start">
                <CheckCircle className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                <p className="text-sm text-muted-foreground text-left">{t("item.confirm_step4")}</p>
              </div>
            </div>
          </AlertDialogHeader>
          <AlertDialogFooter className="pt-2">
            <AlertDialogCancel>{t("item.confirm_cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmClaim}>{t("item.confirm_yes")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={cancelConfirmOpen} onOpenChange={setCancelConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {cancelType === "owner" ? t("item.cancel_confirm_title") : t("item.report_confirm_title")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {cancelType === "owner" ? (
                <span className="block text-destructive font-medium">
                  {t("item.owner_cancel_warning")}
                </span>
              ) : t("item.report_confirm_desc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("item.confirm_cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirmCancel} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {cancelType === "owner" ? t("item.owner_cancel") : t("item.claimer_report")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={pickupConfirmOpen} onOpenChange={setPickupConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("item.confirm_pickup_title")}</AlertDialogTitle>
            <AlertDialogDescription>{t("item.confirm_pickup_desc")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("item.confirm_cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => {
              setPickupConfirmOpen(false);
              if (userClaim?.id) {
                confirmPickup(userClaim.id, { onSuccess: () => setPickupCompleted(true) });
              }
            }}>
              {t("item.confirm_pickup_yes")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

    </div>
  );
};

export default ItemDetail;
