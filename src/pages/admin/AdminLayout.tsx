import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useIsAdmin } from "@/hooks/useIsAdmin";
import Header from "@/components/Header";
import { LayoutDashboard, ShieldAlert, ShieldCheck, Users, Flag } from "lucide-react";

const links = [
  { to: "/admin", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/admin/moderation", label: "Moderazione", icon: ShieldAlert, end: false },
  { to: "/admin/reports", label: "Segnalazioni", icon: Flag, end: false },
  { to: "/admin/appeals", label: "Appelli", icon: ShieldCheck, end: false },
  { to: "/admin/users", label: "Utenti", icon: Users, end: false },
];

export default function AdminLayout() {
  const { user, loading } = useAuth();
  const { data: isAdmin, isLoading } = useIsAdmin();
  const navigate = useNavigate();

  useEffect(() => {
    if (loading || isLoading) return;
    if (!user) navigate("/login");
    else if (isAdmin === false) navigate("/");
  }, [user, loading, isAdmin, isLoading, navigate]);

  if (loading || isLoading || !isAdmin) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <p className="max-w-3xl mx-auto px-4 py-8 text-muted-foreground">Verifica accesso…</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <div className="max-w-6xl mx-auto px-4 py-6 grid grid-cols-1 md:grid-cols-[200px_1fr] gap-6">
        <aside className="md:border-r md:border-border md:pr-4">
          <nav className="flex md:flex-col gap-1 overflow-x-auto">
            {links.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                end={l.end}
                className={({ isActive }) =>
                  `flex items-center gap-2 px-3 py-2 rounded-md text-sm whitespace-nowrap ${
                    isActive
                      ? "bg-primary/10 text-primary font-medium"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`
                }
              >
                <l.icon className="w-4 h-4" />
                {l.label}
              </NavLink>
            ))}
          </nav>
        </aside>
        <main className="min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  );
}