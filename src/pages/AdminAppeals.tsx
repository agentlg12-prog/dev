import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, ShieldCheck } from "lucide-react";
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
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [tab, setTab] = useState<typeof tabs[number]>("pending");
  const [appeals, setAppeals] = useState<Appeal[]>([]);
  const [details, setDetails] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  // Check admin role
  useEffect(() => {
    if (loading) return;
    if (!user) { navigate("/login"); return; }
    (async () => {
      const { data } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user.id)
        .eq("role", "admin")
        .maybeSingle();
      setIsAdmin(!!data);
    })();
  }, [user, loading, navigate]);

  // Load appeals
  useEffect(() => {
    if (!isAdmin) return;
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

      // Fetch decision context for each appeal
      const itemIds = rows.filter((r) => r.decision_kind === "item").map((r) => r.decision_id);
      const msgIds = rows.filter((r) => r.decision_kind === "message").map((r) => r.decision_id);

      const ctx: Record<string, string> = {};
      if (itemIds.length) {
        const { data: it } = await supabase
          .from("moderation_decisions")
          .select("id, title, reason, category")
          .in("id", itemIds);
        for (const d of it ?? []) {
          ctx[`item:${d.id}`] = `Oggetto "${d.title ?? "—"}" — ${d.category ?? "?"} — ${d.reason ?? ""}`;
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
  }, [isAdmin, tab]);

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
    if (error) { toast.error("Errore: " + error.message); return; }
    toast.success(status === "approved" ? "Appello accolto" : "Appello respinto");
    setAppeals((prev) => prev.filter((a) => a.id !== id));
  };

  if (loading || isAdmin === null) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <p className="max-w-3xl mx-auto px-4 py-8 text-muted-foreground">Verifica accesso…</p>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="max-w-3xl mx-auto px-4 py-8">
          <h1 className="text-xl font-semibold">Accesso negato</h1>
          <p className="text-sm text-muted-foreground mt-2">Solo gli amministratori possono vedere questa pagina.</p>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-4xl mx-auto px-4 py-6">
        <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground mb-4 text-sm">
          <ArrowLeft className="w-4 h-4" /> Indietro
        </button>
        <div className="flex items-center gap-2 mb-6">
          <ShieldCheck className="w-6 h-6 text-primary" />
          <h1 className="text-2xl font-bold">Appelli moderazione · Admin</h1>
        </div>

        <div className="flex gap-2 mb-4 border-b border-border">
          {tabs.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3 py-2 text-sm border-b-2 -mb-px capitalize ${
                tab === t ? "border-primary text-primary font-medium" : "border-transparent text-muted-foreground"
              }`}
            >
              {t === "pending" ? "In attesa" : t === "approved" ? "Accolti" : "Respinti"}
            </button>
          ))}
        </div>

        {busy ? (
          <p className="text-muted-foreground">Caricamento…</p>
        ) : appeals.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nessun appello in questa categoria.</p>
        ) : (
          <ul className="space-y-3">
            {appeals.map((a) => (
              <li key={a.id} className="rounded-lg border border-border p-4">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs px-2 py-0.5 rounded-full bg-muted">
                    {a.decision_kind === "item" ? "Oggetto" : "Messaggio"}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(a.created_at).toLocaleString()}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mb-1">
                  Utente <code className="bg-muted rounded px-1">{a.user_id.slice(0, 8)}</code> · Decisione{" "}
                  <code className="bg-muted rounded px-1">{a.decision_id.slice(0, 8)}</code>
                </p>
                <p className="text-xs mb-2">
                  <b>Contesto:</b>{" "}
                  {details[`${a.decision_kind}:${a.decision_id}`] ?? "—"}
                </p>
                <p className="text-sm mb-3">
                  <b>Motivo dell'utente:</b> {a.user_message}
                </p>
                {a.status === "pending" ? (
                  <>
                    <Textarea
                      value={notes[a.id] ?? ""}
                      onChange={(e) => setNotes((p) => ({ ...p, [a.id]: e.target.value }))}
                      placeholder="Nota interna / risposta all'utente (opzionale)…"
                      rows={2}
                      className="mb-2"
                    />
                    <div className="flex gap-2 justify-end">
                      <Button variant="outline" size="sm" onClick={() => decide(a.id, "rejected")}>Respingi</Button>
                      <Button size="sm" onClick={() => decide(a.id, "approved")}>Accogli</Button>
                    </div>
                  </>
                ) : (
                  a.reviewer_note && (
                    <p className="text-sm p-2 rounded bg-muted">
                      <b>Nota:</b> {a.reviewer_note}
                    </p>
                  )
                )}
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}