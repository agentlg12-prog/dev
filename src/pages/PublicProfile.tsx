import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, MapPin, Star, Package, CheckCircle, XCircle, Sparkles, Upload, ShieldCheck } from "lucide-react";
import Header from "@/components/Header";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import UserAvatar from "@/components/UserAvatar";
import ItemCard from "@/components/ItemCard";
import {
  usePublicProfile,
  usePublicUserItems,
  useUserReliabilityStats,
  type SideRating,
} from "@/hooks/usePublicProfile";
import { useI18n } from "@/i18n/I18nContext";

const StarRow = ({ value }: { value: number }) => {
  const full = Math.floor(value);
  const half = value - full >= 0.5;
  return (
    <div className="flex items-center gap-0.5" aria-label={`${value} su 5`}>
      {[0, 1, 2, 3, 4].map((i) => {
        const filled = i < full || (i === full && half);
        return (
          <Star
            key={i}
            className={`w-4 h-4 ${filled ? "fill-primary text-primary" : "text-muted-foreground/40"}`}
          />
        );
      })}
    </div>
  );
};

const RatingCard = ({
  title,
  icon,
  data,
  t,
}: {
  title: string;
  icon: React.ReactNode;
  data: SideRating;
  t: (k: string) => string;
}) => (
  <div className="rounded-xl border border-border p-4 sm:p-5">
    <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground mb-3">
      {icon}
      <span>{title}</span>
    </div>

    {data.isNew ? (
      <div>
        <Badge variant="secondary" className="gap-1 mb-2">
          <Sparkles className="w-3 h-3" />
          {t("public_profile.new_user")}
        </Badge>
        <p className="text-xs text-muted-foreground">
          {t("public_profile.new_user_desc")}
        </p>
      </div>
    ) : (
      <>
        <div className="flex items-center gap-2 mb-2">
          <StarRow value={data.rating} />
          <span className="text-lg font-bold text-foreground">
            {data.rating.toFixed(1)}
          </span>
          <span className="text-xs text-muted-foreground">/ 5</span>
        </div>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <CheckCircle className="w-3.5 h-3.5 text-primary" />
            {data.completed} {t("public_profile.completed_pickups")}
          </span>
          <span className="inline-flex items-center gap-1">
            <XCircle className="w-3.5 h-3.5 text-destructive" />
            {data.failed} {t("public_profile.failed_pickups")}
          </span>
        </div>
      </>
    )}
  </div>
);

const PublicProfile = () => {
  const { userId } = useParams<{ userId: string }>();
  const navigate = useNavigate();
  const { t } = useI18n();

  const { data: profile, isLoading: pl } = usePublicProfile(userId);
  const { data: items = [], isLoading: il } = usePublicUserItems(userId);
  const { data: stats } = useUserReliabilityStats(userId);

  const availableItems = items.filter((i: any) => i.status === "available");
  const otherItems = items.filter((i: any) => i.status !== "available");

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
        <Button variant="ghost" size="sm" className="mb-4 -ml-2" onClick={() => navigate(-1)}>
          <ArrowLeft className="w-4 h-4 mr-1" />
          {t("public_profile.back")}
        </Button>

        {pl ? (
          <p className="text-muted-foreground">{t("items.loading")}</p>
        ) : !profile ? (
          <p className="text-muted-foreground">{t("public_profile.not_found")}</p>
        ) : (
          <>
            {/* Header card */}
            <section className="rounded-2xl border border-border p-5 sm:p-6 mb-6 flex flex-col sm:flex-row gap-5 items-start sm:items-center">
              <UserAvatar
                seed={profile.display_name || profile.user_id}
                src={profile.avatar_url}
                className="w-20 h-20 sm:w-24 sm:h-24"
              />
              <div className="flex-1 min-w-0">
                <h1 className="text-xl sm:text-2xl font-bold text-foreground truncate">
                  {profile.display_name || t("leaderboard.anonymous")}
                </h1>
                {profile.country && (
                  <p className="text-sm text-muted-foreground flex items-center gap-1 mt-1">
                    <MapPin className="w-3.5 h-3.5" />
                    {profile.country}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <Badge variant="secondary" className="gap-1">
                    <Package className="w-3 h-3" />
                    {stats?.publishedCount ?? items.length} {t("public_profile.published")}
                  </Badge>
                  {profile.points > 0 && (
                    <Badge variant="secondary" className="gap-1">
                      <ShieldCheck className="w-3 h-3" />
                      {profile.points} pt
                    </Badge>
                  )}
                </div>
              </div>
            </section>

            {/* Reliability — two sides */}
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
              <RatingCard
                title={t("public_profile.as_publisher")}
                icon={<Upload className="w-4 h-4" />}
                data={
                  stats?.asPublisher ?? {
                    completed: 0,
                    failed: 0,
                    rating: 0,
                    sampleSize: 0,
                    isNew: true,
                  }
                }
                t={t}
              />
              <RatingCard
                title={t("public_profile.as_claimer")}
                icon={<Package className="w-4 h-4" />}
                data={
                  stats?.asClaimer ?? {
                    completed: 0,
                    failed: 0,
                    rating: 0,
                    sampleSize: 0,
                    isNew: true,
                  }
                }
                t={t}
              />
            </section>

            {/* Items */}
            <section>
              <h2 className="text-lg font-bold text-foreground mb-3">
                {t("public_profile.items_available")} ({availableItems.length})
              </h2>
              {il ? (
                <p className="text-muted-foreground">{t("items.loading")}</p>
              ) : availableItems.length === 0 ? (
                <p className="text-muted-foreground text-sm">{t("public_profile.no_items")}</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {availableItems.map((it: any) => (
                    <ItemCard
                      key={it.id}
                      id={it.id}
                      title={it.title}
                      distance={it.address || ""}
                      imageUrl={
                        it.image_url ||
                        (it.image_urls && it.image_urls[0]) ||
                        "https://images.unsplash.com/photo-1503602642458-232111445657?w=600&h=450&fit=crop"
                      }
                      userId={it.user_id}
                    />
                  ))}
                </div>
              )}

              {otherItems.length > 0 && (
                <>
                  <h2 className="text-lg font-bold text-foreground mt-8 mb-3">
                    {t("public_profile.items_history")} ({otherItems.length})
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 opacity-70">
                    {otherItems.map((it: any) => (
                      <ItemCard
                        key={it.id}
                        id={it.id}
                        title={it.title}
                        distance={it.address || ""}
                        imageUrl={
                          it.image_url ||
                          (it.image_urls && it.image_urls[0]) ||
                          "https://images.unsplash.com/photo-1503602642458-232111445657?w=600&h=450&fit=crop"
                        }
                        userId={it.user_id}
                      />
                    ))}
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
};

export default PublicProfile;
