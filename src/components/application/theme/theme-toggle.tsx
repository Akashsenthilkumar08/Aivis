import React, { useEffect, useState } from "react";
import { Sun, Moon, Monitor } from "lucide-react";

export type ThemePreference = "light" | "dark" | "system";

const THEME_STORAGE_KEY = "aivis_theme";

function getSystemTheme(): "light" | "dark" {
  if (typeof window === "undefined") return "dark";
  return window.matchMedia("(prefers-color-scheme: light)").matches
    ? "light"
    : "dark";
}

function applyTheme(preference: ThemePreference) {
  const resolved = preference === "system" ? getSystemTheme() : preference;
  document.documentElement.setAttribute("data-theme", resolved);
}

export function initTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY) as ThemePreference | null;
    const pref: ThemePreference =
      saved === "light" || saved === "dark" || saved === "system"
        ? saved
        : "system";
    applyTheme(pref);
    return pref;
  } catch {
    applyTheme("system");
    return "system" as ThemePreference;
  }
}

export interface ThemeToggleProps {
  collapsed?: boolean;
  appearance?: "sidebar-segmented" | "button";
  className?: string;
}

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  collapsed = false,
  className = "",
}) => {
  const [preference, setPreference] = useState<ThemePreference>(() => initTheme());

  useEffect(() => {
    applyTheme(preference);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, preference);
    } catch {
      // ignore storage errors
    }
  }, [preference]);

  useEffect(() => {
    if (preference !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: light)");
    const listener = () => applyTheme("system");
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [preference]);

  if (collapsed) {
    const next = preference === "dark" ? "light" : "dark";
    return (
      <button
        type="button"
        onClick={() => setPreference(next)}
        aria-label={`Switch theme (current: ${preference})`}
        title={`Theme: ${preference}`}
        className={`flex size-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--text)] transition-colors duration-150 cursor-pointer ${className}`}
      >
        {preference === "light" ? (
          <Sun className="size-4" />
        ) : (
          <Moon className="size-4" />
        )}
      </button>
    );
  }

  const options: Array<{ id: ThemePreference; label: string; icon: React.ReactNode }> = [
    { id: "light", label: "Light", icon: <Sun className="size-3.5" /> },
    { id: "dark", label: "Dark", icon: <Moon className="size-3.5" /> },
    { id: "system", label: "Auto", icon: <Monitor className="size-3.5" /> },
  ];

  return (
    <div
      role="group"
      aria-label="Theme preference"
      className={`flex items-center gap-0.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] p-0.5 ${className}`}
    >
      {options.map((opt) => {
        const active = preference === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => setPreference(opt.id)}
            aria-pressed={active}
            title={`${opt.label} theme`}
            className={`flex flex-1 items-center justify-center gap-1 rounded-[6px] px-2 py-1 text-[12px] font-medium transition-colors duration-150 cursor-pointer ${
              active
                ? "bg-[var(--surface)] text-[var(--text)]"
                : "text-[var(--muted)] hover:text-[var(--text)]"
            }`}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
};
