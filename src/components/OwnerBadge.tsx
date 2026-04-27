import { useNavigate } from "react-router-dom";
import UserAvatar from "@/components/UserAvatar";
import { usePublicProfile } from "@/hooks/usePublicProfile";
import { cn } from "@/lib/utils";

interface OwnerBadgeProps {
  userId: string;
  size?: "sm" | "md";
  className?: string;
  /** Stop click bubbling (useful inside other clickable cards). */
  stopPropagation?: boolean;
}

const OwnerBadge = ({ userId, size = "sm", className, stopPropagation = true }: OwnerBadgeProps) => {
  const navigate = useNavigate();
  const { data: profile } = usePublicProfile(userId);
  const name = profile?.display_name || "—";
  const avatarSize = size === "sm" ? "w-6 h-6" : "w-9 h-9";
  const textSize = size === "sm" ? "text-xs" : "text-sm";

  return (
    <button
      type="button"
      onClick={(e) => {
        if (stopPropagation) e.stopPropagation();
        navigate(`/u/${userId}`);
      }}
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full hover:opacity-80 transition-opacity",
        className
      )}
      aria-label={`Profilo di ${name}`}
    >
      <UserAvatar
        seed={profile?.display_name || userId}
        src={profile?.avatar_url}
        className={avatarSize}
      />
      <span className={cn("font-medium text-foreground truncate max-w-[120px]", textSize)}>
        {name}
      </span>
    </button>
  );
};

export default OwnerBadge;
