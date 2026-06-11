import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useI18n } from "@/i18n/I18nContext";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Flag } from "lucide-react";
import { toast } from "sonner";

interface Report {
  id: string;
  reporter_id: string;
  target_type: "item" | "question";
  target_id: string;
  item_id: string | null;
  reason_category: string;
  description: string | null;
  status: "pending" | "actioned" | "dismissed";
  reviewer_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

const tabs = ["pending", "actioned", "dismissed"] as const;

export default function AdminReports() {
  const { user } = useAuth();
  const { t } = useI18n();
  const [tab, setTab] = useState<typeof tabs[number]>("pending");
  const [reports, setReports] = useState<Report[]>([]);
  const [context, setContext] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    (async () => {
      setBusy(true);
      const { data } = await supabase
        .from("content_reports")
        .select("*")
        .eq("status", tab)
        .order("created_at", { ascending: false })
        .limit(100);
      const rows = (data ?? []) as Report[];
      setReports(rows);

      // Contesto: titolo annuncio / snippet domanda.
      const ctx: Record<string, string> = {};
      const itemIds = rows.filter((r) => r.target_type === "item").map((r) => r.target_id);
      const qIds = rows.filter((r) => r.target_type === "question").map((r) => r.target_id);
      if (itemIds.length) {
        const { data: it } = await supabase.from("items").select("id, title, status").in("id", itemIds);
        for (const d of it ?? []) ctx[`item:${d.id}`] = `${d.title ?? "—"} (${d.status})`;
      }
      if (qIds.length) {
        const { data: qs } = await supabase.from("item_questions").select("id, content").in("id", qIds);
        for (const d of qs ?? []) ctx[`question:${d.id}`] = `"${(d.content ?? "").slice(0, 120)}"`;
      }
      setContext(ctx);
      setBusy(false);
    })();
  }, [user, tab]);

  const act = async (id: string, action: "remove" | "dismiss") => {
    const note = (notes[id] ?? "").trim().slice(0, 2000) || null;
    const { error } = await supabase.rpc("action_content_report", {
      p_report_id: id,
      p_action: action,
      p_note: note,
    });
    if (error) { toast.error(`${t("admin.error")}: ${error.message}`); return; }
    toast.success(action === "remove" ? t("admin.reports_removed") : t("admin.reports_dismissed"));
    setReports((prev) => prev.filter((r) => r.id !== id));
  };

  const tabLabel = (k: typeof tabs[number]) =>
    k === "pending" ? t("admin.status_pending")
    : k === "actioned" ? t("admin.reports_tab_actioned")
    : t("admin.reports_tab_dismissed");

  return (
    <div>
      <div className="flex items-center gap-2 mb-6">
        <Flag className="w-6 h-6 text-primary" />
        <h1 className="text-2xl font-bold">{t("admin.reports_title")}</h1>
      </div>

      <div className="flex gap-2 mb-4 border-b border-border">
        {tabs.map((k) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`px-3 py-2 text-sm border-b-2 -mb-px ${
              tab === k ? "border-primary text-primary font-medium" : "border-transparent text-muted-foreground"
            }`}
          >
            {tabLabel(k)}
          </button>
        ))}
      </div>

      {busy ? (
        <p className="text-muted-foreground">{t("admin.loading")}</p>
      ) : reports.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("admin.reports_empty")}</p>
      ) : (
        <ul className="space-y-3">
          {reports.map((r) => (
            <li key={r.id} className="rounded-lg border border-border p-4">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs px-2 py-0.5 rounded-full bg-destructive/10 text-destructive">
                  {t(`report.cat_${r.reason_category}`)}
                </span>
                <span className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString()}</span>
              </div>
              <p className="text-xs text-muted-foreground mb-1">
                {r.target_type === "item" ? t("admin.item") : t("admin.reports_question")} ·{" "}
                {t("admin.user")} <code className="bg-muted rounded px-1">{r.reporter_id.slice(0, 8)}</code>
              </p>
              <p className="text-xs mb-2">
                <b>{t("admin.context")}:</b> {context[`${r.target_type}:${r.target_id}`] ?? "—"}
              </p>
              {r.description && (
                <p className="text-sm mb-3"><b>{t("admin.reports_note")}:</b> {r.description}</p>
              )}
              {r.status === "pending" ? (
                <>
                  <Textarea
                    value={notes[r.id] ?? ""}
                    onChange={(e) => setNotes((p) => ({ ...p, [r.id]: e.target.value }))}
                    aria-label={t("admin.internal_note_aria")}
                    placeholder={t("admin.internal_note")}
                    rows={2}
                    className="mb-2"
                  />
                  <div className="flex gap-2 justify-end">
                    <Button variant="outline" size="sm" onClick={() => act(r.id, "dismiss")}>
                      {t("admin.reports_dismiss")}
                    </Button>
                    <Button variant="destructive" size="sm" onClick={() => act(r.id, "remove")}>
                      {t("admin.reports_remove")}
                    </Button>
                  </div>
                </>
              ) : (
                r.reviewer_note && (
                  <p className="text-sm p-2 rounded bg-muted"><b>{t("admin.note")}:</b> {r.reviewer_note}</p>
                )
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
