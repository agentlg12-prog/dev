import { Button } from "@/components/ui/button";
import { MapPin } from "lucide-react";
import { getLocalCurrency } from "@/lib/currency";
import tokenIcon from "@/assets/logo.png";

interface ItemCardProps {
  title: string;
  distance: string;
  imageUrl: string;
}

const ItemCard = ({ title, distance, imageUrl }: ItemCardProps) => {
  const currency = getLocalCurrency();

  return (
    <div className="group cursor-pointer">
      <div className="aspect-[4/3] rounded-xl overflow-hidden mb-4 bg-secondary">
        <img
          src={imageUrl}
          alt={title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          loading="lazy"
        />
      </div>
      <div className="flex justify-between items-start gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-semibold text-foreground">{title}</h3>
          <p className="text-muted-foreground text-sm flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5" />
            {distance}
          </p>
        </div>
        <Button variant="claim" size="sm" className="rounded-lg shrink-0 text-xs gap-1.5">
          <img src={tokenIcon} alt="" width={16} height={16} className="w-4 h-4" />
          1 = {currency.label}
        </Button>
      </div>
    </div>
  );
};

export default ItemCard;
