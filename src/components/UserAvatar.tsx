import { useMemo } from "react";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { generatePixelAvatarDataUrl } from "@/lib/pixelAvatar";
import { cn } from "@/lib/utils";

interface UserAvatarProps {
  /** Seed for the auto-generated pixel avatar (usually the display name). */
  seed?: string | null;
  /** Custom uploaded avatar URL. Takes precedence over the generated one. */
  src?: string | null;
  /** Tailwind size classes, e.g. "w-12 h-12". */
  className?: string;
  alt?: string;
}

const UserAvatar = ({ seed, src, className, alt = "" }: UserAvatarProps) => {
  const generated = useMemo(
    () => generatePixelAvatarDataUrl(seed || "anon", 128),
    [seed]
  );
  const url = src || generated;
  return (
    <Avatar className={cn("w-10 h-10", className)}>
      <AvatarImage src={url} alt={alt} className="object-cover" />
      <AvatarFallback>
        <img src={generated} alt="" className="w-full h-full" />
      </AvatarFallback>
    </Avatar>
  );
};

export default UserAvatar;