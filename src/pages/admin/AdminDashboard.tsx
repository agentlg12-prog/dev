import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

function Kpi({ label, value }: { label: string; value: number | string }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-3xl font-bold">{value}</p>
      </CardContent>
    </Card>
  );
}

export default function AdminDashboard() {
  const kpisQ = useQuery({
    queryKey: ["admin", "kpis"],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_admin_dashboard_kpis");
      if (error) throw error;
      return data as Record<string, number>;
    },
  });

  const dailyQ = useQuery({
    queryKey: ["admin", "daily", 30],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_admin_daily_stats", { p_days: 30 });
      if (error) throw error;
      return data as { day: string; signups: number; items_published: number }[];
    },
  });

  const blocksQ = useQuery({
    queryKey: ["admin", "msg-blocks", 30],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_admin_message_block_stats", { p_days: 30 });
      if (error) throw error;
      return data as { filter_kind: string; surface: string; total: number }[];
    },
  });

  const k = kpisQ.data ?? {};

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Dashboard</h1>

      <section>
        <h2 className="text-sm font-semibold text-muted-foreground mb-2">Utenti</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <Kpi label="Totali" value={k.users_total ?? "—"} />
          <Kpi label="Nuovi 7g" value={k.users_new_7d ?? "—"} />
          <Kpi label="Nuovi 30g" value={k.users_new_30d ?? "—"} />
        </div>
      </section>

      <section>
        <h2 className="text-sm font-semibold text-muted-foreground mb-2">Oggetti</h2>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <Kpi label="Totali" value={k.items_total ?? "—"} />
          <Kpi label="Disponibili" value={k.items_available ?? "—"} />
          <Kpi label="In trattativa" value={k.items_in_negotiation ?? "—"} />
          <Kpi label="Ritirati" value={k.items_claimed ?? "—"} />
          <Kpi label="Ritirati dal donatore" value={k.items_withdrawn ?? "—"} />
          <Kpi label="Ritiro fallito" value={k.items_pickup_failed ?? "—"} />
        </div>
      </section>

      <section>
        <h2 className="text-sm font-semibold text-muted-foreground mb-2">Ritiri & moderazione</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <Kpi label="Claim pending" value={k.claims_pending ?? "—"} />
          <Kpi label="In coda" value={k.claims_queued ?? "—"} />
          <Kpi label="Completati" value={k.claims_completed ?? "—"} />
          <Kpi label="Annullati" value={k.claims_cancelled ?? "—"} />
          <Kpi label="Appelli in attesa" value={k.appeals_pending ?? "—"} />
          <Kpi label="Oggetti bloccati (7g)" value={k.items_blocked_7d ?? "—"} />
          <Kpi label="Messaggi bloccati (7g)" value={k.messages_blocked_7d ?? "—"} />
        </div>
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Attività ultimi 30 giorni</CardTitle>
        </CardHeader>
        <CardContent className="h-[280px]">
          {dailyQ.data && (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={dailyQ.data}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="day" fontSize={11} />
                <YAxis fontSize={11} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="signups" stroke="hsl(var(--primary))" name="Iscrizioni" />
                <Line type="monotone" dataKey="items_published" stroke="hsl(var(--accent))" name="Oggetti" />
              </LineChart>
            </ResponsiveContainer>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Messaggi bloccati per categoria (30g)</CardTitle>
        </CardHeader>
        <CardContent className="h-[280px]">
          {blocksQ.data && blocksQ.data.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={blocksQ.data}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="filter_kind" fontSize={11} />
                <YAxis fontSize={11} />
                <Tooltip />
                <Bar dataKey="total" fill="hsl(var(--primary))" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-sm text-muted-foreground">Nessun blocco negli ultimi 30 giorni.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}