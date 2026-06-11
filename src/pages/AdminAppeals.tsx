import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";

interface Appeal {
  id: string;
  user_id: string;
  decision_kind: "item" | "message";
  decision_id: string;
  user_message: string;
  status: "pending" | "approved" | "rejected";
  reviewer_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

const tabs = ["pending", "approved", "rejected"] as const;

export default function AdminAppeals() {
  const { user } = useAuth();
  const { t } = useI18n();
  const [tab, setTab] = useState<typeof tabs[number]>("pending");
  const [appeals, setAppeals] = useState<Appeal[]>([]);
  const [details, setDetails] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    (async () => {
      setBusy(true);
      const { data } = await supabase
        .from("moderation_appeals")
        .select("*")
        .eq("status", tab)
        .order("created_at", { ascending: false })
        .limit(100);
      const rows = (data ?? []) as Appeal[];
      setAppeals(rows);

      const itemIds = rows.filter((r) => r.decision_kind === "item").map((r) => r.decision_id);
      const msgIds = rows.filter((r) => r.decision_kind === "message").map((r) => r.decision_id);

      const ctx: Record<string, string> = {};
      if (itemIds.length) {
        const { data: it } = await supabase
          .from("moderation_decisions")
          .select("id, title, reason, category")
          .in("id", itemIds);
        for (const d of it ?? []) {
          ctx[`item:${d.id}`] = `${t("admin.item")} "${d.title ?? "—"}" — ${d.category ?? "?"} — ${d.reason ?? ""}`;
        }
      }
      if (msgIds.length) {
        const { data: ms } = await supabase
          .from("message_moderation_decisions")
          .select("id, surface, filter_kind, content_snippet")
          .in("id", msgIds);
        for (const d of ms ?? []) {
          ctx[`message:${d.id}`] = `${d.surface} · ${d.filter_kind} · "${(d.content_snippet ?? "").slice(0, 120)}"`;
        }
      }
      setDetails(ctx);
      setBusy(false);
    })();
  }, [user, tab, t]);

  const decide = async (id: string, status: "approved" | "rejected") => {
    if (!user) return;
    const note = (notes[id] ?? "").trim().slice(0, 2000);
    const { error } = await supabase
      .from("moderation_appeals")
      .update({
        status,
        reviewer_id: user.id,
        reviewer_note: note || null,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", id);
    if (error) { toast.error(`${t("admin.error")}: ${error.message}`); return; }
    toast.success(status === "approved" ? t("admin.appeal_accepted") : t("admin.appeal_rejected"));
    setAppeals((prev) => prev.filter((a) => a.id !== id));
  };

  const tabLabel = (tab: typeof tabs[number]) =>
    tab === "pending" ? t("admin.status_pending") : tab === "approved" ? t("admin.status_approved") : t("admin.status_rejected");

  return (
    <div>
        <div className="flex items-center gap-2 mb-6">
          <ShieldCheck className="w-6 h-6 text-primary" />
          <h1 className="text-2xl font-bold">{t("admin.appeals_title")}</h1>
        </div>

        <div className="flex gap-2 mb-4 border-b border-border">
          {tabs.map((tabKey) => (
            <button
              key={tabKey}
              onClick={() => setTab(tabKey)}
              className={`px-3 py-2 text-sm border-b-2 -mb-px capitalize ${
                tab === tabKey ? "border-primary text-primary font-medium" : "border-transparent text-muted-foreground"
              }`}
            >
              {tabLabel(tabKey)}
            </button>
          ))}
        </div>

        {busy ? (
          <p className="text-muted-foreground">{t("admin.loading")}</p>
        ) : appeals.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t("admin.no_appeals")}</p>
        ) : (
          <ul className="space-y-3">
            {appeals.map((a) => (
              <li key={a.id} className="rounded-lg border border-border p-4">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs px-2 py-0.5 rounded-full bg-muted">
                    {a.decision_kind === "item" ? t("admin.item") : t("admin.message")}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(a.created_at).toLocaleString()}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mb-1">
                  {t("admin.user")} <code className="bg-muted rounded px-1">{a.user_id.slice(0, 8)}</code> · {t("admin.decision")}{" "}
                  <code className="bg-muted rounded px-1">{a.decision_id.slice(0, 8)}</code>
                </p>
                <p className="text-xs mb-2">
                  <b>{t("admin.context")}:</b>{" "}
                  {details[`${a.decision_kind}:${a.decision_id}`] ?? "—"}
                </p>
                <p className="text-sm mb-3">
                  <b>{t("admin.user_reason")}:</b> {a.user_message}
                </p>
                {a.status === "pending" ? (
                  <>
                    <Textarea
                      value={notes[a.id] ?? ""}
                      onChange={(e) => setNotes((p) => ({ ...p, [a.id]: e.target.value }))}
                      aria-label={t("admin.internal_note_aria")}
                      placeholder={t("admin.internal_note")}
                      rows={2}
                      className="mb-2"
                    />
                    <div className="flex gap-2 justify-end">
                      <Button variant="outline" size="sm" onClick={() => decide(a.id, "rejected")}>{t("admin.reject")}</Button>
                      <Button size="sm" onClick={() => decide(a.id, "approved")}>{t("admin.accept")}</Button>
                    </div>
                  </>
                ) : (
                  a.reviewer_note && (
                    <p className="text-sm p-2 rounded bg-muted">
                      <b>{t("admin.note")}:</b> {a.reviewer_note}
                    </p>
                  )
                )}
              </li>
            ))}
          </ul>
        )}
    </div>
  );
}
