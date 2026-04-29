import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import Header from "@/components/Header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { openAppeal, type AppealKind } from "@/lib/appeal";

interface Row {
  id: string;
  decision_kind: AppealKind;
  decision_id: string;
  status: "pending" | "approved" | "rejected";
  user_message: string;
  reviewer_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

interface Decision {
  id: string;
  kind: AppealKind;
  reason: string | null;
  created_at: string;
  context: string;
  has_appeal: boolean;
}

const statusVariant: Record<Row["status"], string> = {
  pending: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  approved: "bg-primary/15 text-primary",
  rejected: "bg-destructive/15 text-destructive",
};

const statusLabel: Record<Row["status"], string> = {
  pending: "In revisione",
  approved: "Accolto",
  rejected: "Respinto",
};

export default function Appeals() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [appeals, setAppeals] = useState<Row[]>([]);
  const [decisions, setDecisions] = useState<Decision[]>([]);
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    if (loading) return;
    if (!user) { navigate("/login"); return; }

    (async () => {
      setBusy(true);
      const [{ data: a }, { data: msgDec }, { data: itemDec }] = await Promise.all([
        supabase
          .from("moderation_appeals")
          .select("id, decision_kind, decision_id, status, user_message, reviewer_note, created_at, reviewed_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false }),
        supabase
          .from("message_moderation_decisions")
          .select("id, filter_kind, reason, surface, created_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(50),
        supabase
          .from("moderation_decisions")
          .select("id, allowed, category, reason, title, created_at")
          .eq("user_id", user.id)
          .eq("allowed", false)
          .order("created_at", { ascending: false })
          .limit(50),
      ]);
      const rows = (a ?? []) as Row[];
      setAppeals(rows);
      const appealedIds = new Set(rows.map((r) => `${r.decision_kind}:${r.decision_id}`));
      const decs: Decision[] = [
        ...((msgDec ?? []) as Array<{ id: string; filter_kind: string; reason: string | null; surface: string; created_at: string }>).map((d) => ({
          id: d.id,
          kind: "message" as const,
          reason: d.reason ?? (d.filter_kind === "contact" ? "Contatti vietati" : "Linguaggio inappropriato"),
          context: d.surface === "private_chat" ? "Chat privata" : d.surface === "public_question" ? "Domanda pubblica" : "Risposta pubblica",
          created_at: d.created_at,
          has_appeal: appealedIds.has(`message:${d.id}`),
        })),
        ...((itemDec ?? []) as Array<{ id: string; category: string | null; reason: string | null; title: string | null; created_at: string }>).map((d) => ({
          id: d.id,
          kind: "item" as const,
          reason: d.reason ?? d.category ?? "Pubblicazione bloccata",
          context: d.title ? `Oggetto: ${d.title}` : "Pubblicazione oggetto",
          created_at: d.created_at,
          has_appeal: appealedIds.has(`item:${d.id}`),
        })),
      ].sort((a, b) => b.created_at.localeCompare(a.created_at));
      setDecisions(decs);
      setBusy(false);
    })();
  }, [user, loading, navigate]);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-3xl mx-auto px-4 py-6">
        <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground mb-4 text-sm">
          <ArrowLeft className="w-4 h-4" /> Indietro
        </button>

        <div className="flex items-center gap-2 mb-6">
          <ShieldAlert className="w-6 h-6 text-primary" />
          <h1 className="text-2xl font-bold">Le tue richieste di riesame</h1>
        </div>

        {busy ? (
          <p className="text-muted-foreground">Caricamento…</p>
        ) : (
          <>
            <section className="mb-10">
              <h2 className="font-semibold mb-3">Appelli inviati</h2>
              {appeals.length === 0 ? (
                <p className="text-sm text-muted-foreground">Non hai ancora inviato richieste di riesame.</p>
              ) : (
                <ul className="space-y-3">
                  {appeals.map((r) => (
                    <li key={r.id} className="rounded-lg border border-border p-4">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className={`text-xs px-2 py-0.5 rounded-full ${statusVariant[r.status]}`}>
                          {statusLabel[r.status]}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {new Date(r.created_at).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mb-1">
                        {r.decision_kind === "item" ? "Pubblicazione oggetto" : "Messaggio"} · ID{" "}
                        <code className="bg-muted rounded px-1">{r.decision_id.slice(0, 8)}</code>
                      </p>
                      <p className="text-sm">{r.user_message}</p>
                      {r.reviewer_note && (
                        <p className="text-sm mt-2 p-2 rounded bg-muted">
                          <b>Risposta del team:</b> {r.reviewer_note}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h2 className="font-semibold mb-3">Decisioni recenti su cui puoi fare appello</h2>
              {decisions.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nessuna decisione di moderazione recente.</p>
              ) : (
                <ul className="space-y-2">
                  {decisions.map((d) => (
                    <li key={`${d.kind}:${d.id}`} className="rounded-lg border border-border p-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{d.context}</p>
                        <p className="text-xs text-muted-foreground">{d.reason}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {new Date(d.created_at).toLocaleString()} · ID{" "}
                          <code className="bg-muted rounded px-1">{d.id.slice(0, 8)}</code>
                        </p>
                      </div>
                      {d.has_appeal ? (
                        <Badge variant="secondary" className="shrink-0">Già richiesto</Badge>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          className="shrink-0"
                          onClick={() => openAppeal({ decisionId: d.id, kind: d.kind, reason: d.reason ?? undefined })}
                        >
                          Richiedi riesame
                        </Button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <div className="mt-8 text-xs text-muted-foreground">
              <Link to="/profile" className="underline">Torna al profilo</Link>
            </div>
          </>
        )}
      </main>
    </div>
  );
}