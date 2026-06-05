import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import UserAvatar from "@/components/UserAvatar";
import { toast } from "sonner";
import { ShieldCheck, ShieldOff, Ban, RotateCcw } from "lucide-react";

interface UserRow {
  user_id: string;
  display_name: string | null;
  avatar_url: string | null;
  country: string | null;
  points: number;
  created_at: string;
  is_admin: boolean;
  is_banned: boolean;
  banned_reason: string | null;
  items_published: number;
  claims_completed: number;
  claims_failed: number;
  items_blocked: number;
  messages_blocked: number;
  total_count: number;
}

const PAGE_SIZE = 25;

export default function AdminUsers() {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["admin", "users", search, page],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_admin_user_stats", {
        p_limit: PAGE_SIZE,
        p_offset: page * PAGE_SIZE,
        p_search: search || null,
      });
      if (error) throw error;
      return data as UserRow[];
    },
  });

  const toggleAdmin = useMutation({
    mutationFn: async ({ userId, grant }: { userId: string; grant: boolean }) => {
      const { error } = await supabase.rpc("set_user_admin_role", {
        p_user_id: userId,
        p_grant: grant,
      });
      if (error) throw error;
    },
    onSuccess: (_, v) => {
      toast.success(v.grant ? "Ruolo admin assegnato" : "Ruolo admin rimosso");
      qc.invalidateQueries({ queryKey: ["admin", "users"] });
    },
    onError: (e: any) => toast.error(e.message || "Errore"),
  });

  const toggleBan = useMutation({
    mutationFn: async ({ userId, ban, reason }: { userId: string; ban: boolean; reason?: string }) => {
      const { error } = await supabase.rpc("admin_set_user_ban", {
        p_user_id: userId,
        p_ban: ban,
        p_reason: reason ?? null,
      });
      if (error) throw error;
    },
    onSuccess: (_, v) => {
      toast.success(v.ban ? "Utente bannato" : "Ban rimosso");
      qc.invalidateQueries({ queryKey: ["admin", "users"] });
    },
    onError: (e: any) => toast.error(e.message || "Errore"),
  });

  const handleBanClick = (u: UserRow) => {
    if (u.is_banned) {
      if (confirm(`Rimuovere il ban da "${u.display_name ?? u.user_id.slice(0, 8)}"?`)) {
        toggleBan.mutate({ userId: u.user_id, ban: false });
      }
    } else {
      const reason = prompt(`Motivo del ban per "${u.display_name ?? u.user_id.slice(0, 8)}"?`, "");
      if (reason === null) return;
      toggleBan.mutate({ userId: u.user_id, ban: true, reason: reason.trim() || undefined });
    }
  };

  const total = data?.[0]?.total_count ?? 0;
  const maxPage = Math.max(0, Math.ceil(total / PAGE_SIZE) - 1);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h1 className="text-2xl font-bold">Utenti</h1>
        <Input
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(0); }}
          aria-label="Cerca per nome"
          placeholder="Cerca per nome…"
          className="max-w-xs"
        />
      </div>

      <Card>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Utente</TableHead>
                <TableHead className="text-right">Punti</TableHead>
                <TableHead className="text-right">Oggetti</TableHead>
                <TableHead className="text-right">Ritiri ok</TableHead>
                <TableHead className="text-right">Ritiri ko</TableHead>
                <TableHead className="text-right">Blocchi</TableHead>
                <TableHead className="text-right">Iscritto</TableHead>
                <TableHead className="text-right">Azioni</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading && (
                <TableRow><TableCell colSpan={8} className="text-muted-foreground">Caricamento…</TableCell></TableRow>
              )}
              {data?.length === 0 && (
                <TableRow><TableCell colSpan={8} className="text-muted-foreground">Nessun utente.</TableCell></TableRow>
              )}
              {data?.map((u) => (
                <TableRow key={u.user_id}>
                  <TableCell>
                    <Link to={`/u/${u.user_id}`} className="flex items-center gap-2 hover:underline">
                      <UserAvatar
                        seed={u.display_name ?? u.user_id}
                        src={u.avatar_url ?? undefined}
                        className="w-7 h-7 rounded-md"
                        alt=""
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 flex-wrap">
                          <span className="font-medium truncate">{u.display_name ?? "—"}</span>
                          {u.is_admin && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary">ADMIN</span>
                          )}
                          {u.is_banned && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-destructive/10 text-destructive" title={u.banned_reason ?? ""}>BAN</span>
                          )}
                        </div>
                        <div className="text-xs text-muted-foreground">{u.country ?? "—"}</div>
                      </div>
                    </Link>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{u.points}</TableCell>
                  <TableCell className="text-right tabular-nums">{u.items_published}</TableCell>
                  <TableCell className="text-right tabular-nums">{u.claims_completed}</TableCell>
                  <TableCell className="text-right tabular-nums">{u.claims_failed}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {u.items_blocked + u.messages_blocked}
                  </TableCell>
                  <TableCell className="text-right text-xs text-muted-foreground whitespace-nowrap">
                    {new Date(u.created_at).toLocaleDateString()}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex gap-1 justify-end">
                      <Button
                        size="sm"
                        variant={u.is_admin ? "outline" : "secondary"}
                        onClick={() => toggleAdmin.mutate({ userId: u.user_id, grant: !u.is_admin })}
                        disabled={toggleAdmin.isPending}
                        title={u.is_admin ? "Rimuovi admin" : "Promuovi admin"}
                      >
                        {u.is_admin ? <ShieldOff className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                      </Button>
                      <Button
                        size="sm"
                        variant={u.is_banned ? "outline" : "destructive"}
                        onClick={() => handleBanClick(u)}
                        disabled={toggleBan.isPending}
                        title={u.is_banned ? "Rimuovi ban" : "Banna utente"}
                      >
                        {u.is_banned ? <RotateCcw className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </Card>

      <div className="flex items-center justify-between text-sm">
        <p className="text-muted-foreground">{total} utenti</p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
            Precedente
          </Button>
          <span className="px-2 py-1 text-muted-foreground">{page + 1} / {maxPage + 1}</span>
          <Button variant="outline" size="sm" disabled={page >= maxPage} onClick={() => setPage((p) => p + 1)}>
            Successivo
          </Button>
        </div>
      </div>
    </div>
  );
}