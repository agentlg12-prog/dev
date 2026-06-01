import { useI18n } from "@/i18n/I18nContext";

const CATEGORIES = ["all", "arredamento", "elettronica", "vestiti", "libri", "sport", "cucina", "altro"] as const;

interface CategoryFilterProps {
  selected: string;
  onSelect: (cat: string) => void;
}

const CategoryFilter = ({ selected, onSelect }: CategoryFilterProps) => {
  const { t } = useI18n();

  return (
    <div className="flex gap-2 overflow-x-auto pb-2 -mb-2 scrollbar-hide">
      {CATEGORIES.map((cat) => {
        const isActive = selected === cat;
        return (
          <button
            key={cat}
            onClick={() => onSelect(cat)}
            aria-pressed={isActive}
            className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap border transition-all duration-150 active:scale-95 ${
              isActive
                ? "bg-primary text-primary-foreground border-primary shadow-[inset_0_1px_0_0_rgba(255,255,255,0.22),0_2px_6px_-1px_hsl(var(--primary)/0.45)]"
                : "bg-secondary/70 text-muted-foreground border-border hover:text-foreground hover:border-primary/40 hover:bg-secondary hover:-translate-y-0.5 hover:shadow-sm"
            }`}
          >
            {t(`cat.${cat}`)}
          </button>
        );
      })}
    </div>
  );
};

export default CategoryFilter;
