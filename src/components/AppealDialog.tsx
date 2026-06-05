import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { APPEAL_EVENT, type OpenAppealPayload } from "@/lib/appeal";
import { ShieldAlert, CheckCircle2 } from "lucide-react";

/**
 * Global dialog mounted once in App. Listens for `lovable:open-appeal` events
 * dispatched via openAppeal() and lets the user file a review request for any
 * moderation decision (item publication or chat message).
 */
export default function AppealDialog() {
  const { user } = useAuth();
  const [payload, setPayload] = useState<OpenAppealPayload | null>(null);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      const detail = (e as CustomEvent<OpenAppealPayload>).detail;
      if (!detail?.decisionId) return;
      setPayload(detail);
      setMessage("");
      setSubmitted(false);
    };
    window.addEventListener(APPEAL_EVENT, handler);
    return () => window.removeEventListener(APPEAL_EVENT, handler);
  }, []);

  const close = () => {
    setPayload(null);
    setMessage("");
    setSubmitting(false);
  };

  const submit = async () => {
    if (!payload || !user) {
      toast.error("Devi essere connesso per richiedere un riesame.");
      return;
    }
    if (message.trim().length < 10) {
      toast.error("Spiega in almeno 10 caratteri perché ritieni la decisione errata.");
      return;
    }
    setSubmitting(true);
    const { error } = await supabase.from("moderation_appeals").insert({
      user_id: user.id,
      decision_kind: payload.kind,
      decision_id: payload.decisionId,
      user_message: message.trim().slice(0, 2000),
    });
    setSubmitting(false);
    if (error) {
      // Unique constraint -> appello già esistente
      if (error.code === "23505") {
        toast.error("Hai già inviato un appello per questa decisione. Controlla in /appeals.");
      } else {
        console.error("appeal insert error", error);
        toast.error("Impossibile inviare la richiesta, riprova.");
      }
      return;
    }
    setSubmitted(true);
  };

  const open = !!payload;

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="max-w-md">
        {submitted ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-primary" />
                Richiesta inviata
              </DialogTitle>
              <DialogDescription>
                Il nostro team revisionerà la decisione il prima possibile. Puoi seguire lo stato delle tue richieste nella pagina <b>Appelli</b> del tuo profilo.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button onClick={close}>Chiudi</Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-primary" />
                Richiedi un riesame
              </DialogTitle>
              <DialogDescription>
                {payload?.reason
                  ? `Motivo del blocco: ${payload.reason}`
                  : "Pensi che questa decisione di moderazione sia errata? Scrivi una breve spiegazione e il nostro team la rivedrà."}
              </DialogDescription>
            </DialogHeader>
            {payload && (
              <div className="text-xs text-muted-foreground -mt-2">
                ID decisione:{" "}
                <code className="bg-muted rounded px-1 py-0.5">{payload.decisionId.slice(0, 8)}</code>
              </div>
            )}
            <Textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              aria-label="Spiega perché ritieni la decisione sbagliata"
              placeholder="Spiega perché ritieni la decisione sbagliata…"
              maxLength={2000}
              rows={5}
              className="resize-none"
            />
            <DialogFooter className="gap-2">
              <Button variant="ghost" onClick={close} disabled={submitting}>Annulla</Button>
              <Button onClick={submit} disabled={submitting || message.trim().length < 10}>
                {submitting ? "Invio…" : "Invia richiesta"}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}