import { THEMES, useTheme } from "../store/themeStore";

/** Two-way switch between the themes, shown in the header. */
export default function ThemeSwitcher() {
  const theme = useTheme((state) => state.theme);
  const setTheme = useTheme((state) => state.setTheme);

  return (
    <div
      role="radiogroup"
      aria-label="Theme"
      className="flex rounded-full border border-edge bg-card p-1"
    >
      {THEMES.map((option) => {
        const selected = option.id === theme;
        return (
          <button
            key={option.id}
            role="radio"
            aria-checked={selected}
            onClick={() => setTheme(option.id)}
            data-testid={`theme-${option.id}`}
            className={`cursor-pointer rounded-full px-3 py-1.5 text-sm font-medium whitespace-nowrap transition ${
              selected
                ? "bg-accent text-on-accent"
                : "text-muted hover:text-ink"
            }`}
          >
            {option.name}
          </button>
        );
      })}
    </div>
  );
}
