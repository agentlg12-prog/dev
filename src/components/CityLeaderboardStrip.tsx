import { useLeaderboard } from "@/hooks/useLeaderboard";
import { useI18n } from "@/i18n/I18nContext";
import { useNavigate } from "react-router-dom";
import { Trophy, Crown, Medal, AlertCircle } from "lucide-react";

const rankIcons = [
  <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-b from-primary to-amber-600 ring-1 ring-amber-700/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]">
    <Crown className="w-3.5 h-3.5 text-primary-foreground" />
  </span>,
  <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-b from-slate-200 to-slate-400 ring-1 ring-slate-400/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]">
    <Medal className="w-3.5 h-3.5 text-slate-700" />
  </span>,
  <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-b from-amber-400 to-amber-700 ring-1 ring-amber-800/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]">
    <Medal className="w-3.5 h-3.5 text-white" />
  </span>,
];

const CityLeaderboardStrip = () => {
  const { data: entries = [], isError, refetch, isRefetching } = useLeaderboard("all");
  const { t } = useI18n();
  const navigate = useNavigate();

  const top5 = entries.slice(0, 5);

  if (isError) {
    return (
      <section className="px-4 sm:px-6 py-6">
        <div className="rounded-xl border border-border bg-secondary/30 p-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <AlertCircle className="w-4 h-4" />
            <span>Classifica non disponibile</span>
          </div>
          <button
            onClick={() => refetch()}
            disabled={isRefetching}
            className="text-sm text-primary font-medium hover:underline disabled:opacity-50"
          >
            {isRefetching ? "..." : "Riprova"}
          </button>
        </div>
      </section>
    );
  }

  if (top5.length === 0) return null;

  return (
    <section className="px-4 sm:px-6 py-6">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-lg font-bold text-foreground flex items-center gap-2">
          <Trophy className="w-5 h-5 text-primary" />
          {t("leaderboard.top5_title")}
        </h3>
        <button
          onClick={() => navigate("/leaderboard")}
          className="text-sm text-primary font-medium hover:underline"
        >
          {t("hero.cta_leaderboard")}
        </button>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide -mx-4 px-4 snap-x snap-mandatory">
        {top5.map((entry, i) => (
          <div
            key={entry.user_id}
            className="flex-shrink-0 snap-start item-card-bump min-w-[156px] w-[156px] flex flex-col gap-2.5 animate-fade-in cursor-default"
            style={{ animationDelay: `${i * 80}ms` }}
          >
            <div className="flex items-center justify-between">
              {i < 3 ? rankIcons[i] : (
                <span className="w-7 h-7 rounded-full bg-secondary border border-border flex items-center justify-center text-[11px] font-bold text-muted-foreground">
                  {i + 1}
                </span>
              )}
              <div className="flex items-baseline gap-0.5">
                <span className="text-xl font-black text-foreground tabular-nums">{entry.points}</span>
                <span className="text-[9px] font-semibold text-primary/70 uppercase tracking-wide">pt</span>
              </div>
            </div>
            <div>
              <span className="text-sm font-semibold text-foreground truncate max-w-full block leading-snug">
                {entry.display_name || t("leaderboard.anonymous")}
              </span>
              {entry.country && (
                <span className="text-xs text-muted-foreground truncate max-w-full block mt-0.5">
                  {entry.country}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};

export default CityLeaderboardStrip;
