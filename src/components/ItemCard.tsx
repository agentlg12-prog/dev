import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MapPin, Heart } from "lucide-react";
import { getLocalCurrency } from "@/lib/currency";
import { useItemLikes } from "@/hooks/useItemLikes";
import { useAuth } from "@/contexts/AuthContext";
import { useNavigate } from "react-router-dom";
import { useI18n } from "@/i18n/I18nContext";
import OwnerBadge from "@/components/OwnerBadge";
import keyIcon from "@/assets/logo.svg";
import { useEffect, useState } from "react";

interface ItemCardProps {
  id: string;
  title: string;
  distance: string;
  imageUrl: string;
  userId?: string;
  createdAt?: string;
  index?: number;
}

const SEEN_KEY = "seen_items_v1";
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

const ItemCard = ({ id, title, distance, imageUrl, userId, createdAt, index }: ItemCardProps) => {
  const currency = getLocalCurrency();
  const { likesCount, isLiked, toggleLike } = useItemLikes(id);
  const { user } = useAuth();
  const navigate = useNavigate();
  const { t } = useI18n();

  const isOwner = user && userId && user.id === userId;
  const showRadar = typeof index === "number" && (index + 1) % 3 === 0 && !isOwner;

  const isRecent = !!createdAt && Date.now() - new Date(createdAt).getTime() <= WEEK_MS;
  const [showNewBadge] = useState(() => {
    if (!isRecent || isOwner) return false;
    try {
      const raw = localStorage.getItem(SEEN_KEY);
      const seen: Record<string, number> = raw ? JSON.parse(raw) : {};
      return !seen[id];
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!showNewBadge) return;
    try {
      const raw = localStorage.getItem(SEEN_KEY);
      const seen: Record<string, number> = raw ? JSON.parse(raw) : {};
      seen[id] = Date.now();
      // prune entries older than 30 days to keep storage small
      const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
      for (const k of Object.keys(seen)) if (seen[k] < cutoff) delete seen[k];
      localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
    } catch {
      // ignore
    }
  }, [showNewBadge, id]);

  return (
    <div className="item-card-bump" onClick={() => navigate(`/item/${id}`)}>
      <div className="item-card-image aspect-[4/3] mb-3 bg-secondary relative">
        <img
          src={imageUrl}
          alt={title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          loading="lazy"
        />
        {showNewBadge && (
          <Badge className="absolute top-3 left-3 bg-primary text-primary-foreground shadow-md z-10">
            {t("item.new_badge")}
          </Badge>
        )}
        {isOwner ? (
          <div className="absolute top-3 right-3 bg-background/80 backdrop-blur-sm rounded-full p-2 flex items-center gap-1 text-xs text-muted-foreground">
            <Heart className="w-4 h-4" />
            <span>{likesCount}</span>
          </div>
        ) : (
          <button
            onClick={(e) => {
              e.stopPropagation();
              if (!user) { navigate("/login", { state: { from: window.location.pathname + window.location.search, reason: "like" } }); return; }
              toggleLike();
            }}
            className="absolute top-3 right-3 bg-background/80 backdrop-blur-sm rounded-full p-2 hover:bg-background transition-colors"
          >
            <Heart className={`w-4 h-4 ${isLiked ? "fill-destructive text-destructive" : "text-foreground"}`} />
          </button>
        )}
      </div>
      <div className="flex justify-between items-start gap-3 px-1">
        <div>
          <h3 className="text-base sm:text-lg font-semibold text-foreground">{title}</h3>
          <p className="text-muted-foreground text-sm flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5" />
            {distance}
          </p>
          {userId && (
            <div className="mt-1.5">
              <OwnerBadge userId={userId} size="sm" />
            </div>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="text-xs text-muted-foreground">{likesCount} ♥</span>
          {isOwner ? (
            <Badge variant="secondary" className="text-xs">{t("item.your_item")}</Badge>
          ) : (
            <Button
              variant="outline"
              size="sm"
              className="rounded-lg text-xs gap-1 h-8 px-2 bg-transparent border-primary/40 text-primary hover:bg-primary/10 hover:text-primary"
              onClick={(e) => {
                e.stopPropagation();
                navigate(`/item/${id}`);
              }}
            >
              <span className="relative inline-flex w-3.5 h-3.5 items-center justify-center">
                {showRadar && (
                  <>
                    <span aria-hidden className="absolute inset-0 rounded-full bg-primary/60 animate-key-radar" />
                    <span
                      aria-hidden
                      className="absolute inset-0 rounded-full bg-primary/60 animate-key-radar"
                      style={{ animationDelay: "1.32s" }}
                    />
                  </>
                )}
                <img src={keyIcon} alt="" width={14} height={14} className="relative w-3.5 h-3.5" />
              </span>
              {t("item.unlock")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ItemCard;
