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
import { useI18n } from "@/i18n/I18nContext";
import { APPEAL_EVENT, type OpenAppealPayload } from "@/lib/appeal";
import { ShieldAlert, CheckCircle2 } from "lucide-react";

export default function AppealDialog() {
  const { user } = useAuth();
  const { t } = useI18n();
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
      toast.error(t("appeal.login_required"));
      return;
    }
    if (message.trim().length < 10) {
      toast.error(t("appeal.min_chars"));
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
      if (error.code === "23505") {
        toast.error(t("appeal.already_submitted"));
      } else {
        console.error("appeal insert error", error);
        toast.error(t("appeal.submit_error"));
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
                {t("appeal.request_sent")}
              </DialogTitle>
              <DialogDescription>
                {t("appeal.request_sent_desc")}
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
                {t("appeal.request_review")}
              </DialogTitle>
              <DialogDescription>
                {payload?.reason
                  ? `${t("appeal.block_reason")}: ${payload.reason}`
                  : t("appeal.question")}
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
              aria-label={t("appeal.aria_explain")}
              placeholder={t("appeal.placeholder")}
              maxLength={2000}
              rows={5}
              className="resize-none"
            />
            <DialogFooter className="gap-2">
              <Button variant="ghost" onClick={close} disabled={submitting}>{t("appeal.cancel")}</Button>
              <Button onClick={submit} disabled={submitting || message.trim().length < 10}>
                {submitting ? t("appeal.submitting") : t("appeal.submit_btn")}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}