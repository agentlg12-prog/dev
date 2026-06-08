import Header from "@/components/Header";
import {
  useLeaderboard,
  useUrbanAreas,
  useMyProfile,
  useMyLeaderboardRank,
  useMyMonthlyPoints,
} from "@/hooks/useLeaderboard";
import { useI18n } from "@/i18n/I18nContext";
import { LOCALE_TAG } from "@/i18n/translations";
import { useAuth } from "@/contexts/AuthContext";
import { useMemo, useState } from "react";
import { Trophy, Crown, Medal, MapPin, AlertCircle, Search, Globe, Navigation, HelpCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";
import { useDefaultUrbanArea } from "@/hooks/useDefaultUrbanArea";
import UrbanAreaSearchDialog from "@/components/UrbanAreaSearchDialog";
import { formatUrbanAreaName } from "@/lib/urbanAreaName";

const getRankMedal = (index: number) => {
  const base =
    "inline-flex h-8 w-8 items-center justify-center rounded-full ring-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.5)]";
  if (index === 0)
    return (
      <span className={`${base} bg-gradient-to-b from-primary to-amber-600 ring-amber-700/40`}>
        <Crown className="w-4 h-4 text-primary-foreground" />
      </span>
    );
  if (index === 1)
    return (
      <span className={`${base} bg-gradient-to-b from-slate-200 to-slate-400 ring-slate-400/60`}>
        <Medal className="w-4 h-4 text-slate-700" />
      </span>
    );
  if (index === 2)
    return (
      <span className={`${base} bg-gradient-to-b from-amber-400 to-amber-700 ring-amber-800/50`}>
        <Medal className="w-4 h-4 text-white" />
      </span>
    );
  return null;
};

const getPodiumAccent = (index: number) => {
  if (index === 0) return "bg-gradient-to-b from-primary to-amber-600";
  if (index === 1) return "bg-gradient-to-b from-slate-300 to-slate-500";
  return "bg-gradient-to-b from-amber-400 to-amber-800";
};

const getRankRowClass = (index: number, isMe: boolean) => {
  const base = "transition-all ui-card hover:-translate-y-0.5";
  if (isMe) return `${base} border-primary bg-primary/5`;
  if (index === 0) return `${base} border-border bg-gradient-to-r from-primary/[0.08] to-transparent`;
  if (index === 1) return `${base} border-border bg-gradient-to-r from-slate-400/10 to-transparent dark:from-slate-600/15`;
  if (index === 2) return `${base} border-border bg-gradient-to-r from-amber-500/[0.08] to-transparent`;
  return `${base} border-border bg-card`;
};

const Leaderboard = () => {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const navigate = useNavigate();
  const { urbanAreaId: selectedUrbanArea, setUrbanAreaId, source, resolving, refreshFromGeo } = useDefaultUrbanArea();
  const [searchOpen, setSearchOpen] = useState(false);
  const { data: entries = [], isLoading, isError, refetch, isRefetching } = useLeaderboard(selectedUrbanArea);
  const { data: urbanAreas = [] } = useUrbanAreas();
  const { data: myProfile } = useMyProfile() as { data: any };
  const { data: myGlobalRank } = useMyLeaderboardRank(selectedUrbanArea);
  const { data: myMonthlyPoints = 0 } = useMyMonthlyPoints();

  const currentUrbanAreaName = useMemo(() => {
    if (resolving && selectedUrbanArea === "all") return t("items.loading");
    if (selectedUrbanArea === "all") return t("leaderboard.all_countries");
    const found = urbanAreas.find((ua) => ua.id === selectedUrbanArea);
    return found ? formatUrbanAreaName(found.name, locale) : t("leaderboard.all_countries");
  }, [selectedUrbanArea, urbanAreas, resolving, t]);

  const myRankInList = user ? entries.findIndex((e) => e.user_id === user.id) + 1 : 0;
  const myRank = myRankInList > 0 ? myRankInList : (myGlobalRank ?? 0);
  const isOutsideTop = !!user && myRankInList === 0 && (myGlobalRank ?? 0) > 0;
  const hasNoMonthlyPoints = !!myProfile && myMonthlyPoints === 0;

  const monthLabel = new Date().toLocaleDateString(LOCALE_TAG[locale], { month: "long", year: "numeric" });
  const initials = (myProfile?.display_name || "")
    .split(" ")
    .slice(0, 2)
    .map((w: string) => w[0]?.toUpperCase() ?? "")
    .join("") || "?";

  // Distance from podium = points needed to reach 3rd place
  const podiumPoints = entries[2]?.points ?? 0;
  const distanceFromPodium =
    podiumPoints > 0 && myMonthlyPoints < podiumPoints ? podiumPoints - myMonthlyPoints : 0;

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-2xl mx-auto px-4 sm:px-6 py-6">
        {/* Title */}
        <div className="text-center mb-6">
          <div className="inline-flex flex-col items-center gap-1 mb-3">
            <div className="inline-flex items-center gap-2 bg-primary/10 text-primary px-4 py-1.5 rounded-full text-sm font-semibold ui-card">
              <Trophy className="w-4 h-4" />
              {t("leaderboard.badge")}
            </div>
            <span className="text-[11px] uppercase tracking-widest font-semibold text-muted-foreground/50 capitalize">
              {monthLabel}
            </span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold text-foreground">
            {t("leaderboard.title")}
          </h1>
        </div>

        {/* Monthly reward note */}
        <p className="text-center text-xs font-medium text-primary/80 mb-4">
          {t("leaderboard.reward_note")}
        </p>

        {/* How leaderboard works link */}
        <div className="mb-6 flex justify-center">
          <button
            type="button"
            onClick={() =>
              navigate("/", { state: { scrollToSection: "faq", openFaq: "faq-5" } })
            }
            className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary hover:underline transition-colors"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            {t("leaderboard.how_link")}
          </button>
        </div>

        {/* My rank card */}
        {user && myProfile && (
          <div className="rounded-xl border border-border bg-card p-4 mb-6 ui-card">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-b from-primary to-amber-600 flex items-center justify-center ring-1 ring-amber-700/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] shrink-0">
                <span className="text-sm font-bold text-primary-foreground">{initials}</span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-foreground text-sm truncate">
                  {myProfile.display_name || "—"}
                </p>
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <MapPin className="w-3 h-3 shrink-0" />
                  {myProfile.country || "—"}
                  {myRank > 0 && <span className="font-semibold text-foreground/70"> · #{myRank}</span>}
                </p>
              </div>
              {!hasNoMonthlyPoints && (
                <div className="text-right shrink-0">
                  <div className="flex items-baseline justify-end gap-0.5">
                    <span className="text-2xl font-black text-foreground tabular-nums">{myMonthlyPoints}</span>
                    <span className="text-[10px] font-semibold text-primary/70 uppercase tracking-wide ml-0.5">pt</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground">/ mese</p>
                  {distanceFromPodium > 0 && (
                    <p className="text-[10px] text-primary mt-0.5">−{distanceFromPodium} dal podio</p>
                  )}
                </div>
              )}
              <Button size="sm" variant="ghost" className="shrink-0 ml-1" onClick={() => navigate("/profile")}>
                {t("leaderboard.edit_profile")}
              </Button>
            </div>
            {hasNoMonthlyPoints && (
              <p className="text-xs text-muted-foreground text-center mt-3 pt-3 border-t border-border/50">
                {t("leaderboard.empty")}
              </p>
            )}
          </div>
        )}

        {/* Urban Area selector — single clickable badge */}
        <div className="mb-4">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            className="w-full inline-flex items-center gap-2 rounded-full bg-primary/10 hover:bg-primary/15 active:bg-primary/20 text-primary px-4 py-2.5 transition-colors"
            aria-label="Cambia Urban Area"
          >
            {selectedUrbanArea === "all" ? (
              <Globe className="w-4 h-4 shrink-0" />
            ) : source === "geo" ? (
              <Navigation className="w-4 h-4 shrink-0" />
            ) : (
              <MapPin className="w-4 h-4 shrink-0" />
            )}
            <span className="text-sm font-semibold truncate flex-1 text-left">{currentUrbanAreaName}</span>
            <span className="text-xs opacity-80 shrink-0 inline-flex items-center gap-1">
              <Search className="w-3.5 h-3.5" />
              Cambia
            </span>
          </button>
        </div>

        <UrbanAreaSearchDialog
          open={searchOpen}
          onOpenChange={setSearchOpen}
          currentId={selectedUrbanArea}
          onSelect={(id) => setUrbanAreaId(id, "manual")}
          onUseLocation={refreshFromGeo}
        />

        {/* Leaderboard list */}
        {isLoading ? (
          <div className="text-center text-muted-foreground py-12">{t("items.loading")}</div>
        ) : isError ? (
          <div className="text-center py-12 rounded-xl border border-border bg-secondary/30">
            <AlertCircle className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground mb-4">Impossibile caricare la classifica.</p>
            <Button size="sm" onClick={() => refetch()} disabled={isRefetching}>
              {isRefetching ? "..." : "Riprova"}
            </Button>
          </div>
        ) : entries.length === 0 ? (
          <div className="text-center py-12">
            <Trophy className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
            <p className="text-muted-foreground">{t("leaderboard.empty")}</p>
          </div>
        ) : (
          <>
            {/* Podium — top 3 */}
            <div className="space-y-2">
              {entries.slice(0, 3).map((entry, i) => {
                const isMe = user?.id === entry.user_id;
                return (
                  <div
                    key={entry.user_id}
                    className={`relative overflow-hidden flex items-center gap-3 rounded-xl border p-4 ${getRankRowClass(i, isMe)}`}
                  >
                    {!isMe && (
                      <div className={`absolute inset-y-0 left-0 w-[3px] rounded-l-xl ${getPodiumAccent(i)}`} />
                    )}
                    <div className="pl-1 w-8 flex items-center justify-center shrink-0">
                      {getRankMedal(i)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-[15px] text-foreground truncate leading-tight">
                        {entry.display_name || t("leaderboard.anonymous")}
                        {isMe && <span className="text-primary ml-1.5 font-medium text-xs">({t("leaderboard.you")})</span>}
                      </p>
                      {entry.country && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3 shrink-0" />
                          {entry.country}
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <div className="flex items-baseline justify-end gap-0.5">
                        <span className="text-xl font-black text-foreground tabular-nums">{entry.points}</span>
                        <span className="text-[10px] font-semibold text-primary/70 uppercase tracking-wide ml-0.5">pt</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Divider + rest of leaderboard */}
            {entries.length > 3 && (
              <>
                <div className="relative flex items-center gap-3 my-3">
                  <div className="flex-1 h-px bg-border" />
                  <span className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground/50 px-1">classifica</span>
                  <div className="flex-1 h-px bg-border" />
                </div>
                <div className="space-y-1.5">
                  {entries.slice(3).map((entry, j) => {
                    const i = j + 3;
                    const isMe = user?.id === entry.user_id;
                    return (
                      <div
                        key={entry.user_id}
                        className={`relative overflow-hidden flex items-center gap-3 rounded-xl border p-3 ${getRankRowClass(i, isMe)}`}
                      >
                        <div className="w-8 flex items-center justify-center shrink-0">
                          <span className="w-6 h-6 rounded-full bg-secondary border border-border flex items-center justify-center text-[11px] font-bold text-muted-foreground">
                            {i + 1}
                          </span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-foreground text-sm truncate">
                            {entry.display_name || t("leaderboard.anonymous")}
                            {isMe && <span className="text-primary ml-1.5 font-medium text-xs">({t("leaderboard.you")})</span>}
                          </p>
                          {entry.country && (
                            <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                              <MapPin className="w-3 h-3 shrink-0" />
                              {entry.country}
                            </p>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <div className="flex items-baseline justify-end gap-0.5">
                            <span className="font-bold text-foreground tabular-nums">{entry.points}</span>
                            <span className="text-[10px] font-semibold text-primary/70 uppercase tracking-wide ml-0.5">pt</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {/* User outside the visible top */}
            {isOutsideTop && (
              <div className="mt-4 rounded-xl border border-dashed border-border p-3 flex items-center justify-between ui-card bg-secondary/20">
                <div className="flex items-center gap-3">
                  <span className="w-6 h-6 rounded-full bg-secondary border border-border flex items-center justify-center text-[11px] font-bold text-muted-foreground shrink-0">
                    {myGlobalRank}
                  </span>
                  <p className="text-sm font-medium text-foreground">
                    {myProfile?.display_name || t("leaderboard.anonymous")}{" "}
                    <span className="text-primary text-xs">({t("leaderboard.you")})</span>
                  </p>
                </div>
                <div className="flex items-baseline gap-0.5">
                  <span className="font-bold text-foreground tabular-nums">{myMonthlyPoints}</span>
                  <span className="text-[10px] font-semibold text-primary/70 uppercase tracking-wide ml-0.5">pt</span>
                </div>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
};

export default Leaderboard;
