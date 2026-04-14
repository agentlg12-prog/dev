import { useI18n } from "@/i18n/I18nContext";

const CATEGORIES = ["all", "arredamento", "elettronica", "vestiti", "libri", "sport", "cucina", "altro"] as const;

interface CategoryFilterProps {
  selected: string;
  onSelect: (cat: string) => void;
}

const CategoryFilter = ({ selected, onSelect }: CategoryFilterProps) => {
  const { t } = useI18n();

  return (
    <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
      {CATEGORIES.map((cat) => (
        <button
          key={cat}
          onClick={() => onSelect(cat)}
          className={`px-4 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${
            selected === cat
              ? "bg-primary text-primary-foreground"
              : "bg-secondary text-muted-foreground hover:text-foreground"
          }`}
        >
          {t(`cat.${cat}`)}
        </button>
      ))}
    </div>
  );
};

export default CategoryFilter;
