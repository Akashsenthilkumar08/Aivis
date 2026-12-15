import React, { useMemo } from "react";

export interface SuggestionPillItem {
  label: string;
  prompt: string;
}

export const SUGGESTION_POOL: SuggestionPillItem[] = [
  {
    label: "Write code",
    prompt: "Write a clean Python function to check if a number is prime with type hints.",
  },
  {
    label: "Explain a concept",
    prompt: "Explain how quantum computing works in simple terms.",
  },
  {
    label: "Plan a trip",
    prompt: "Plan a relaxed 3-day itinerary for visiting Kyoto, Japan.",
  },
  {
    label: "Debug an issue",
    prompt: "What are the most common causes of race conditions in React useEffect and how do I fix them?",
  },
  {
    label: "Compare tradeoffs",
    prompt: "Compare PostgreSQL vs SQLite for a single-server web app with moderate traffic.",
  },
  {
    label: "Draft a spec",
    prompt: "Write a concise technical design doc template for a rate-limited REST API.",
  },
  {
    label: "Refactor cleanly",
    prompt: "Show how to refactor nested if/else validation logic into a clean lookup table in TypeScript.",
  },
  {
    label: "Summarize research",
    prompt: "Summarize the key differences between speculative decoding and KV cache quantization.",
  },
];

interface SuggestionPillsProps {
  pills?: SuggestionPillItem[];
  onSelect: (prompt: string) => void;
  className?: string;
}

export const SuggestionPills: React.FC<SuggestionPillsProps> = ({
  pills,
  onSelect,
  className = "",
}) => {
  const visiblePills = useMemo(() => {
    if (pills) return pills.slice(0, 4);
    const shuffled = [...SUGGESTION_POOL].sort(() => Math.random() - 0.5);
    return shuffled.slice(0, 4);
  }, [pills]);

  return (
    <div
      className={`flex flex-wrap items-center justify-center gap-2 ${className}`}
      role="group"
      aria-label="Prompt suggestions"
    >
      {visiblePills.map((pill) => (
        <button
          key={pill.label}
          type="button"
          onClick={() => onSelect(pill.prompt)}
          className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-transparent px-3 py-1.5 text-[13px] font-medium text-[var(--muted)] hover:border-[var(--border-strong)] hover:bg-[var(--surface)] hover:text-[var(--text)] transition-colors duration-150 cursor-pointer"
        >
          {pill.label}
        </button>
      ))}
    </div>
  );
};
