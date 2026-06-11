import { useState } from "react";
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { useI18n } from "@/i18n/I18nContext";
import { Flag, CheckCircle2 } from "lucide-react";

// Notice & Action (DSA art. 16): segnalazione di un contenuto illecito di terzi
// (un annuncio o una domanda pubblica). Self-contained: rende il proprio bottone
// "Segnala" e gestisce dialog + invio alla edge function report-content.

export type ReportTargetType = "item" | "question";

const CATEGORIES = [
  "illegal_goods", "drugs_weapons", "counterfeit", "hate_violence",
  "sexual_content", "personal_data", "fraud_scam", "other",
] as const;

interface Props {
  targetType: ReportTargetType;
  targetId: string;
  itemId?: string | null;
  /** Stile del bottone: link sottile (default) o icona compatta. */
  variant?: "link" | "icon";
  className?: string;
}

export default function ReportDialog({ targetType, targetId, variant = "link", className }: Props) {
  const { user } = useAuth();
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<string>("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const reset = () => {
    setCategory("");
    setDescription("");
    setSubmitting(false);
    setDone(false);
  };

  const submit = async () => {
    if (!user) { toast.error(t("report.login_required")); return; }
    if (!category) { toast.error(t("report.pick_category")); return; }
    setSubmitting(true);
    const { data, error } = await supabase.functions.invoke("report-content", {
      body: {
        target_type: targetType,
        target_id: targetId,
        reason_category: category,
        description: description.trim().slice(0, 2000),
      },
    });
    setSubmitting(false);
    if (error) {
      console.error("report-content error", error);
      toast.error(t("report.submit_error"));
      return;
    }
    if ((data as { already_reported?: boolean })?.already_reported) {
      toast.info(t("report.already"));
      setOpen(false);
      return;
    }
    setDone(true);
    toast.success(t("report.sent"));
  };

  return (
    <>
      {variant === "icon" ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={t("report.button")}
          title={t("report.button")}
          className={`text-muted-foreground hover:text-destructive transition-colors ${className ?? ""}`}
        >
          <Flag className="w-3.5 h-3.5" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-destructive transition-colors ${className ?? ""}`}
        >
          <Flag className="w-3.5 h-3.5" />
          {t("report.button")}
        </button>
      )}

      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (!o) reset(); }}>
        <DialogContent className="max-w-md">
          {done ? (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-primary" />
                  {t("report.sent_title")}
                </DialogTitle>
                <DialogDescription>{t("report.sent_desc")}</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button onClick={() => { setOpen(false); reset(); }}>{t("report.close")}</Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Flag className="w-5 h-5 text-destructive" />
                  {t("report.title")}
                </DialogTitle>
                <DialogDescription>{t("report.desc")}</DialogDescription>
              </DialogHeader>

              <div className="space-y-3">
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger aria-label={t("report.category_label")}>
                    <SelectValue placeholder={t("report.category_placeholder")} />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((c) => (
                      <SelectItem key={c} value={c}>{t(`report.cat_${c}`)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  aria-label={t("report.description_label")}
                  placeholder={t("report.description_placeholder")}
                  maxLength={2000}
                  rows={4}
                  className="resize-none"
                />
              </div>

              <DialogFooter className="gap-2">
                <Button variant="ghost" onClick={() => { setOpen(false); reset(); }} disabled={submitting}>
                  {t("report.cancel")}
                </Button>
                <Button onClick={submit} disabled={submitting || !category}>
                  {submitting ? t("report.submitting") : t("report.submit_btn")}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
