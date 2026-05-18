import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type Tab = "items" | "messages";

export default function AdminModeration() {
  const [tab, setTab] = useState<Tab>("items");

  const itemsQ = useQuery({
    queryKey: ["admin", "moderation-items"],
    enabled: tab === "items",
    queryFn: async () => {
      const { data, error } = await supabase
        .from("moderation_decisions")
        .select("id, user_id, title, category, reason, item_category, created_at, allowed")
        .eq("allowed", false)
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data;
    },
  });

  const msgsQ = useQuery({
    queryKey: ["admin", "moderation-messages"],
    enabled: tab === "messages",
    queryFn: async () => {
      const { data, error } = await supabase
        .from("message_moderation_decisions")
        .select("id, user_id, surface, filter_kind, reason, content_snippet, item_id, created_at")
        .order("created_at", { ascending: false })
        .limit(200);
      if (error) throw error;
      return data;
    },
  });

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Moderazione</h1>
      <div className="flex gap-2 border-b border-border">
        {(["items", "messages"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-3 py-2 text-sm border-b-2 -mb-px ${
              tab === t ? "border-primary text-primary font-medium" : "border-transparent text-muted-foreground"
            }`}
          >
            {t === "items" ? "Oggetti bloccati" : "Messaggi bloccati"}
          </button>
        ))}
      </div>

      {tab === "items" ? (
        <div className="space-y-2">
          {itemsQ.isLoading && <p className="text-muted-foreground">Caricamento…</p>}
          {itemsQ.data?.length === 0 && (
            <p className="text-sm text-muted-foreground">Nessuna decisione di blocco.</p>
          )}
          {itemsQ.data?.map((d) => (
            <Card key={d.id}>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <span className="text-xs px-2 py-0.5 rounded-full bg-destructive/10 text-destructive">
                    {d.category ?? "blocked"}
                  </span>
                  {d.title ?? "—"}
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <p className="text-muted-foreground">{d.reason}</p>
                <p className="text-xs text-muted-foreground">
                  Utente <code className="bg-muted rounded px-1">{d.user_id.slice(0, 8)}</code> ·{" "}
                  {new Date(d.created_at).toLocaleString()}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {msgsQ.isLoading && <p className="text-muted-foreground">Caricamento…</p>}
          {msgsQ.data?.length === 0 && (
            <p className="text-sm text-muted-foreground">Nessun messaggio bloccato.</p>
          )}
          {msgsQ.data?.map((d) => (
            <Card key={d.id}>
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2 flex-wrap">
                  <span className="text-xs px-2 py-0.5 rounded-full bg-destructive/10 text-destructive">
                    {d.filter_kind}
                  </span>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-muted">{d.surface}</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-sm">
                <p className="italic">"{d.content_snippet}"</p>
                {d.reason && <p className="text-muted-foreground text-xs">{d.reason}</p>}
                <p className="text-xs text-muted-foreground">
                  Utente <code className="bg-muted rounded px-1">{d.user_id.slice(0, 8)}</code> ·{" "}
                  {new Date(d.created_at).toLocaleString()}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}