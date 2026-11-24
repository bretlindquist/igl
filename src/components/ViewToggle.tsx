import { LayoutGrid, Table, UserRound, type LucideIcon } from "lucide-react";

export type LeaderboardView = "cards" | "table" | "me";

interface ViewToggleProps {
  view: LeaderboardView;
  onChange: (view: LeaderboardView) => void;
}

const OPTIONS: { value: LeaderboardView; label: string; Icon: LucideIcon }[] = [
  { value: "cards", label: "Cards", Icon: LayoutGrid },
  { value: "table", label: "Table", Icon: Table },
  { value: "me", label: "Me", Icon: UserRound },
];

const ViewToggle = ({ view, onChange }: ViewToggleProps) => {
  return (
    <div className="flex items-center gap-1 bg-card rounded-lg p-0.5 border border-border/50">
      {OPTIONS.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          onClick={() => onChange(value)}
          aria-pressed={view === value}
          aria-label={label}
          className={`golf-view-toggle-button flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-display font-medium transition-colors ${
            view === value
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Icon className="w-3.5 h-3.5" aria-hidden />
          <span className="golf-view-toggle-label">{label}</span>
        </button>
      ))}
    </div>
  );
};

export default ViewToggle;
