import { useLeaderboard } from "@/hooks/useLeaderboard";
import { useI18n } from "@/i18n/I18nContext";
import { useNavigate } from "react-router-dom";
import { Trophy, Crown, Medal, AlertCircle } from "lucide-react";

const rankIcons = [
  <Crown className="w-4 h-4 text-primary" />,
  <Medal className="w-4 h-4 text-muted-foreground" />,
  <Medal className="w-4 h-4 text-accent-foreground" />,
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
            className="flex-shrink-0 snap-start rounded-xl border border-border bg-card p-4 min-w-[160px] w-[160px] flex flex-col items-center gap-2 animate-fade-in"
            style={{ animationDelay: `${i * 80}ms` }}
          >
            <div className="flex items-center gap-1.5">
              {i < 3 ? rankIcons[i] : <span className="text-xs font-bold text-muted-foreground">#{i + 1}</span>}
              <span className="text-2xl font-black text-foreground">{entry.points}</span>
            </div>
            <span className="text-sm font-semibold text-foreground truncate max-w-full">
              {entry.display_name || t("leaderboard.anonymous")}
            </span>
            {entry.country && (
              <span className="text-xs text-muted-foreground truncate max-w-full">
                {entry.country}
              </span>
            )}
          </div>
        ))}
      </div>
    </section>
  );
};

export default CityLeaderboardStrip;
