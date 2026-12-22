"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  Brain,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Search,
  Sparkles,
  Wrench,
} from "lucide-react";
import type { ModelInfo, ProviderName, UsageTier, UsageTierStatus } from "../../../types/models";
import { PROVIDER_LOGOS } from "./provider-logos";

export type ModelEffort = "Low" | "Medium" | "High";

export const EFFORT_OPTIONS: ModelEffort[] = ["Low", "Medium", "High"];

export const MODEL_STORAGE_KEY = "aivis_selected_model";
export const RECENT_MODELS_STORAGE_KEY = "aivis_recent_models";
export const EFFORT_STORAGE_KEY = "aivis_reasoning_effort";

const PROVIDER_ORDER: ProviderName[] = [
  "OpenAI",
  "Claude",
  "Groq",
  "HuggingFace",
  "Ollama",
  "Sarvam",
  "DeepSeek",
  "Amazon",
  "Others",
];

const PROVIDER_AVATAR: Record<ProviderName, { letter: string; bg: string; fg: string }> = {
  OpenAI: { letter: "O", bg: "bg-emerald-500/15", fg: "text-emerald-600 dark:text-emerald-400" },
  Claude: { letter: "C", bg: "bg-amber-500/15", fg: "text-amber-600 dark:text-amber-400" },
  Groq: { letter: "G", bg: "bg-rose-500/15", fg: "text-rose-600 dark:text-rose-400" },
  HuggingFace: { letter: "HF", bg: "bg-amber-500/15", fg: "text-amber-600 dark:text-amber-400" },
  Ollama: { letter: "L", bg: "bg-emerald-500/15", fg: "text-emerald-600 dark:text-emerald-400" },
  Sarvam: { letter: "S", bg: "bg-indigo-500/15", fg: "text-indigo-600 dark:text-indigo-400" },
  DeepSeek: { letter: "D", bg: "bg-sky-500/15", fg: "text-sky-600 dark:text-sky-400" },
  Amazon: { letter: "A", bg: "bg-orange-500/15", fg: "text-orange-600 dark:text-orange-400" },
  Others: { letter: "+", bg: "bg-zinc-500/15", fg: "text-zinc-600 dark:text-zinc-400" },
};

function formatResetCountdown(resetAt: number): string {
  const diff = Math.max(0, resetAt - Date.now());
  const totalMin = Math.ceil(diff / 60000);
  const hrs = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${Math.max(1, mins)}m`;
}

function formatTokenCount(n?: number | null): string | null {
  if (typeof n !== "number" || n <= 0) return null;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M tokens`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}k tokens`;
  return `${n} tokens`;
}

export function getRecentModelIds(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_MODELS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === "string").slice(0, 3) : [];
  } catch {
    return [];
  }
}

export function recordRecentModelId(modelId: string): string[] {
  if (!modelId || modelId === "auto") return getRecentModelIds();
  const next = [modelId, ...getRecentModelIds().filter((id) => id !== modelId)].slice(0, 3);
  try {
    localStorage.setItem(RECENT_MODELS_STORAGE_KEY, JSON.stringify(next));
  } catch {}
  return next;
}

export interface ModelSelectorProps {
  models: ModelInfo[];
  selectedModelId: string;
  effort: ModelEffort;
  noTokenModelIds?: string[];
  usage?: Record<UsageTier, UsageTierStatus> | null;
  ollamaAvailable?: boolean;
  onRefreshModels?: () => void;
  autoFallbackLocal?: boolean;
  onAutoFallbackLocalChange?: (val: boolean) => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  onModelChange: (modelId: string) => void;
  onEffortChange: (effort: ModelEffort) => void;
  className?: string;
}

type PopoverView = "root" | "providers" | "provider-models";

export const ModelSelector: React.FC<ModelSelectorProps> = ({
  models,
  selectedModelId,
  effort,
  noTokenModelIds = [],
  usage = null,
  ollamaAvailable = false,
  onRefreshModels,
  autoFallbackLocal = false,
  onAutoFallbackLocalChange,
  open: controlledOpen,
  onOpenChange,
  onModelChange,
  onEffortChange,
  className = "",
}) => {
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = controlledOpen !== undefined ? controlledOpen : internalOpen;

  const setOpen = useCallback(
    (next: boolean) => {
      if (controlledOpen === undefined) setInternalOpen(next);
      onOpenChange?.(next);
    },
    [controlledOpen, onOpenChange]
  );

  const [view, setView] = useState<PopoverView>("root");
  const [activeProvider, setActiveProvider] = useState<ProviderName>("OpenAI");
  const [searchQuery, setSearchQuery] = useState("");
  const [recentIds, setRecentIds] = useState<string[]>(() => getRecentModelIds());
  const [isMobile, setIsMobile] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(0);

  const [coords, setCoords] = useState<{ bottom: number; right: number } | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const updateMedia = () => {
      setIsMobile(window.innerWidth < 768);
    };
    updateMedia();
    window.addEventListener("resize", updateMedia);
    return () => window.removeEventListener("resize", updateMedia);
  }, []);

  const enrichedModels = useMemo<ModelInfo[]>(() => {
    const noTokenSet = new Set(noTokenModelIds);
    return models
      .map((m) => ({
        ...m,
        noTokens: Boolean(m.noTokens || noTokenSet.has(m.id)),
      }))
      .filter(
        (m) =>
          !m.noTokens &&
          !m.noKey &&
          m.provider !== "OpenAI" &&
          m.provider !== "DeepSeek" &&
          m.provider !== "Amazon" &&
          m.provider !== "HuggingFace" &&
          m.provider !== "Sarvam"
      );
  }, [models, noTokenModelIds]);

  const providersWithModels = useMemo(() => {
    const grouped = new Map<ProviderName, ModelInfo[]>();
    for (const p of PROVIDER_ORDER) {
      const list = enrichedModels.filter((m) => m.provider === p);
      if (list.length > 0) grouped.set(p, list);
    }
    return grouped;
  }, [enrichedModels]);

  const availableProviders = useMemo(
    () => Array.from(providersWithModels.keys()),
    [providersWithModels]
  );

  useEffect(() => {
    if (availableProviders.length > 0 && !providersWithModels.has(activeProvider)) {
      setActiveProvider(availableProviders[0]);
    }
  }, [availableProviders, providersWithModels, activeProvider]);

  const localModels = useMemo(
    () => enrichedModels.filter((m) => m.source === "ollama"),
    [enrichedModels]
  );

  const recentModels = useMemo(() => {
    return recentIds
      .map((id) => enrichedModels.find((m) => m.id === id))
      .filter((m): m is ModelInfo => Boolean(m))
      .slice(0, 3);
  }, [recentIds, enrichedModels]);

  const selectedModel = useMemo(
    () => enrichedModels.find((m) => m.id === selectedModelId),
    [enrichedModels, selectedModelId]
  );

  const displayLabel =
    selectedModelId === "auto" || !selectedModel ? "Auto" : selectedModel.name;

  const showSearch = enrichedModels.length > 8;

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return enrichedModels.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.id.toLowerCase().includes(q) ||
        m.provider.toLowerCase().includes(q) ||
        (m.description && m.description.toLowerCase().includes(q))
    );
  }, [enrichedModels, searchQuery]);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    setCoords({
      bottom: window.innerHeight - rect.top + 8,
      right: Math.max(12, window.innerWidth - rect.right),
    });
  }, []);

  useEffect(() => {
    if (!isOpen) {
      setView("root");
      setSearchQuery("");
      setHighlightedIndex(0);
      return;
    }
    setRecentIds(getRecentModelIds());
    onRefreshModels?.();
    updatePosition();
    if (showSearch) {
      setTimeout(() => searchInputRef.current?.focus(), 20);
    }

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      const inTrigger = containerRef.current?.contains(target);
      const inPopover = popoverRef.current?.contains(target);
      if (!inTrigger && !inPopover) {
        setOpen(false);
      }
    };

    const handleResizeOrScroll = () => updatePosition();

    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("resize", handleResizeOrScroll);
    window.addEventListener("scroll", handleResizeOrScroll, true);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("resize", handleResizeOrScroll);
      window.removeEventListener("scroll", handleResizeOrScroll, true);
    };
  }, [isOpen, showSearch, updatePosition, setOpen]);

  const handleSelectModel = useCallback(
    (modelId: string, disabled?: boolean) => {
      if (disabled) return;
      if (modelId !== "auto") {
        setRecentIds(recordRecentModelId(modelId));
      }
      onModelChange(modelId);
      setOpen(false);
    },
    [onModelChange, setOpen]
  );

  // Build flat list of selectable items for keyboard navigation
  const keyboardItems = useMemo(() => {
    if (searchQuery.trim()) {
      return searchResults.map((m) => ({ type: "model" as const, model: m }));
    }
    if (view === "root") {
      const items: Array<
        | { type: "auto" }
        | { type: "model"; model: ModelInfo }
        | { type: "more" }
      > = [{ type: "auto" }];
      for (const m of recentModels) items.push({ type: "model", model: m });
      for (const m of localModels) items.push({ type: "model", model: m });
      items.push({ type: "more" });
      return items;
    }
    if (view === "providers" && isMobile) {
      return availableProviders.map((p) => ({ type: "provider" as const, provider: p }));
    }
    const list = providersWithModels.get(activeProvider) || [];
    return list.map((m) => ({ type: "model" as const, model: m }));
  }, [
    searchQuery,
    searchResults,
    view,
    recentModels,
    isMobile,
    availableProviders,
    providersWithModels,
    activeProvider,
  ]);

  useEffect(() => {
    setHighlightedIndex(0);
  }, [view, activeProvider, searchQuery]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (!isOpen) return;
      if (e.key === "Escape") {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlightedIndex((i) =>
          keyboardItems.length === 0 ? 0 : (i + 1) % keyboardItems.length
        );
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlightedIndex((i) =>
          keyboardItems.length === 0
            ? 0
            : (i - 1 + keyboardItems.length) % keyboardItems.length
        );
        return;
      }
      if (e.key === "ArrowRight") {
        const item = keyboardItems[highlightedIndex];
        if (item?.type === "more") {
          e.preventDefault();
          setView("providers");
        } else if (item?.type === "provider") {
          e.preventDefault();
          setActiveProvider(item.provider);
          setView("provider-models");
        }
        return;
      }
      if (e.key === "ArrowLeft") {
        if (view === "provider-models") {
          e.preventDefault();
          setView("providers");
        } else if (view === "providers") {
          e.preventDefault();
          setView("root");
        }
        return;
      }
      if (e.key === "Enter") {
        const item = keyboardItems[highlightedIndex];
        if (!item) return;
        e.preventDefault();
        if (item.type === "auto") {
          handleSelectModel("auto");
        } else if (item.type === "more") {
          setView("providers");
        } else if (item.type === "provider") {
          setActiveProvider(item.provider);
          setView("provider-models");
        } else if (item.type === "model") {
          const disabled = Boolean(item.model.noTokens || item.model.noKey);
          handleSelectModel(item.model.id, disabled);
        }
      }
    },
    [isOpen, keyboardItems, highlightedIndex, view, handleSelectModel, setOpen]
  );

  const renderModelRow = (m: ModelInfo, idxInList: number) => {
    const isSelected = selectedModelId === m.id;
    const isHighlighted = highlightedIndex === idxInList;
    const disabled = Boolean(m.noTokens || m.noKey);
    const tokenLabel = formatTokenCount(m.availableTokens);
    const tooltip = m.noKey
      ? "API key not configured for this provider"
      : m.noTokens
      ? "Upgrade to access these models"
      : m.description || m.id;

    return (
      <button
        key={m.id}
        type="button"
        disabled={disabled}
        title={tooltip}
        onMouseEnter={() => setHighlightedIndex(idxInList)}
        onClick={() => handleSelectModel(m.id, disabled)}
        className={`w-full flex items-start justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] text-left transition-colors duration-100 focus:outline-none ${
          disabled
            ? "opacity-45 cursor-not-allowed"
            : isHighlighted
            ? "bg-[var(--surface-hover)] cursor-pointer"
            : "hover:bg-[var(--surface-hover)] cursor-pointer"
        } ${isHighlighted ? "ring-1 ring-[var(--border-strong)]" : ""}`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[13px] font-medium text-[var(--text)] truncate">
              {m.name}
            </span>
            {m.offline && (
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                offline
              </span>
            )}
            {m.fast && (
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[var(--surface-2)] text-[var(--muted)] border border-[var(--border)]">
                fast
              </span>
            )}
            {m.sizeLabel && (
              <span className="text-[10.5px] text-[var(--muted)] tabular-nums">
                {m.sizeLabel}
              </span>
            )}
            {m.noTokens && (
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-red-500/10 text-red-500 border border-red-500/20">
                Upgrade to access
              </span>
            )}
            {m.noKey && (
              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[var(--surface-hover)] text-[var(--muted)]">
                No key
              </span>
            )}
            {!m.noTokens && tokenLabel && (
              <span className="text-[10.5px] text-[var(--muted)] tabular-nums">
                · {tokenLabel}
              </span>
            )}
          </div>
          {m.description && (
            <div className="text-[11.5px] text-[var(--muted)] truncate mt-0.5">
              {m.description}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
          {m.capabilities?.vision && (
            <span title="Supports vision" className="text-[var(--muted)]">
              <Eye className="size-3.5" aria-hidden="true" />
            </span>
          )}
          {m.capabilities?.tools && (
            <span title="Supports tools" className="text-[var(--muted)]">
              <Wrench className="size-3.5" aria-hidden="true" />
            </span>
          )}
          {m.capabilities?.reasoning && (
            <span title="Reasoning model" className="text-[var(--muted)]">
              <Brain className="size-3.5" aria-hidden="true" />
            </span>
          )}
          {isSelected && !disabled && (
            <Check className="size-3.5 text-[var(--accent)]" aria-hidden="true" />
          )}
        </div>
      </button>
    );
  };

  const renderProviderAvatar = (provider: ProviderName) => {
    const logo = PROVIDER_LOGOS[provider];
    const av = PROVIDER_AVATAR[provider] || PROVIDER_AVATAR.Others;
    if (logo) {
      return (
        <span
          className="inline-flex items-center justify-center size-6 p-1 rounded-full bg-[var(--surface-2)] border border-[var(--border)] shrink-0"
        >
          <img
            src={logo.src}
            alt=""
            aria-hidden="true"
            className={`size-full object-contain ${logo.monochrome ? "dark:invert" : ""}`}
          />
        </span>
      );
    }
    return (
      <span
        className={`inline-flex items-center justify-center size-6 rounded-full text-[11px] font-semibold shrink-0 ${av.bg} ${av.fg}`}
      >
        {av.letter}
      </span>
    );
  };

  const renderPopoverBody = () => {
    if (searchQuery.trim()) {
      return (
        <div className="p-1.5 max-h-[300px] overflow-y-auto">
          {searchResults.length === 0 ? (
            <div className="px-3 py-6 text-center text-[12px] text-[var(--muted)]">
              No models matching &ldquo;{searchQuery}&rdquo;
            </div>
          ) : (
            searchResults.map((m, idx) => renderModelRow(m, idx))
          )}
        </div>
      );
    }

    if (view === "root") {
      const moreIdx = 1 + recentModels.length + localModels.length;
      return (
        <div className="p-1.5">
          <button
            type="button"
            onMouseEnter={() => setHighlightedIndex(0)}
            onClick={() => handleSelectModel("auto")}
            className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-[var(--radius-sm)] text-left transition-colors cursor-pointer ${
              highlightedIndex === 0
                ? "bg-[var(--surface-hover)] ring-1 ring-[var(--border-strong)]"
                : "hover:bg-[var(--surface-hover)]"
            }`}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Sparkles className="size-3.5 text-[var(--accent)]" aria-hidden="true" />
                <span className="text-[13px] font-medium text-[var(--text)]">Auto</span>
              </div>
              <div className="text-[11.5px] text-[var(--muted)] mt-0.5">
                Fast for simple tasks, stronger for code &amp; reasoning
              </div>
            </div>
            {selectedModelId === "auto" && (
              <Check className="size-3.5 text-[var(--accent)] shrink-0" aria-hidden="true" />
            )}
          </button>

          {recentModels.length > 0 && (
            <>
              <div className="px-3 pt-2.5 pb-1 text-[10.5px] font-medium uppercase tracking-wider text-[var(--muted)]">
                Recent
              </div>
              {recentModels.map((m, i) => renderModelRow(m, i + 1))}
            </>
          )}

          <div className="px-3 pt-2.5 pb-1 text-[10.5px] font-medium uppercase tracking-wider text-[var(--muted)]">
            Local
          </div>
          {ollamaAvailable && localModels.length > 0 ? (
            localModels.map((m, i) => renderModelRow(m, 1 + recentModels.length + i))
          ) : (
            <div className="px-3 py-2 rounded-[var(--radius-sm)] text-[12px] text-[var(--muted)] opacity-70 select-none leading-relaxed">
              On Render cloud, local Ollama runs on your PC. Start Ollama with{' '}
              <code className="font-mono-code">ollama pull llama3.2:1b</code> (and{' '}
              <code className="font-mono-code">OLLAMA_ORIGINS=*</code>) for offline fallback.
            </div>
          )}

          <div className="my-1.5 border-t border-[var(--border)]" />

          <button
            type="button"
            onMouseEnter={() => setHighlightedIndex(moreIdx)}
            onClick={() => setView("providers")}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-[var(--radius-sm)] text-[13px] font-medium text-[var(--text)] transition-colors cursor-pointer ${
              highlightedIndex === moreIdx
                ? "bg-[var(--surface-hover)] ring-1 ring-[var(--border-strong)]"
                : "hover:bg-[var(--surface-hover)]"
            }`}
          >
            <span>More models</span>
            <ChevronRight className="size-4 text-[var(--muted)]" aria-hidden="true" />
          </button>

          {onAutoFallbackLocalChange && (
            <label className="mt-1 flex items-center justify-between gap-2 px-3 py-1.5 rounded-[var(--radius-sm)] text-[11.5px] text-[var(--muted)] hover:bg-[var(--surface-hover)] cursor-pointer select-none">
              <span>Auto-fallback to local when cloud fails</span>
              <input
                type="checkbox"
                checked={autoFallbackLocal}
                onChange={(e) => onAutoFallbackLocalChange(e.target.checked)}
                className="accent-[var(--signal)] cursor-pointer"
              />
            </label>
          )}
        </div>
      );
    }

    // Mobile drill-down views
    if (isMobile) {
      if (view === "providers") {
        return (
          <div className="p-1.5 max-h-[320px] overflow-y-auto">
            <button
              type="button"
              onClick={() => setView("root")}
              className="w-full flex items-center gap-1.5 px-2.5 py-2 mb-1 rounded-[var(--radius-sm)] text-[12.5px] font-medium text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
              <span>Providers</span>
            </button>
            {availableProviders.map((provider, idx) => {
              const count = providersWithModels.get(provider)?.length || 0;
              return (
                <button
                  key={provider}
                  type="button"
                  onMouseEnter={() => setHighlightedIndex(idx)}
                  onClick={() => {
                    setActiveProvider(provider);
                    setView("provider-models");
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-[var(--radius-sm)] text-left transition-colors cursor-pointer ${
                    highlightedIndex === idx
                      ? "bg-[var(--surface-hover)] ring-1 ring-[var(--border-strong)]"
                      : "hover:bg-[var(--surface-hover)]"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    {renderProviderAvatar(provider)}
                    <span className="text-[13px] font-medium text-[var(--text)]">
                      {provider}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[12px] text-[var(--muted)]">
                    <span className="tabular-nums">{count}</span>
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </div>
                </button>
              );
            })}
          </div>
        );
      }

      const providerModels = providersWithModels.get(activeProvider) || [];
      return (
        <div className="p-1.5 max-h-[320px] overflow-y-auto">
          <button
            type="button"
            onClick={() => setView("providers")}
            className="w-full flex items-center gap-1.5 px-2.5 py-2 mb-1 rounded-[var(--radius-sm)] text-[12.5px] font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            <ChevronLeft className="size-4 text-[var(--muted)]" aria-hidden="true" />
            {renderProviderAvatar(activeProvider)}
            <span>{activeProvider}</span>
          </button>
          {providerModels.map((m, idx) => renderModelRow(m, idx))}
        </div>
      );
    }

    // Desktop two-pane view: providers on left, models on right
    const activeModels = providersWithModels.get(activeProvider) || [];
    return (
      <div className="flex flex-col">
        <div className="flex items-center justify-between px-3 py-2 border-b border-[var(--border)]">
          <button
            type="button"
            onClick={() => setView("root")}
            className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
          >
            <ChevronLeft className="size-3.5" aria-hidden="true" />
            <span>Back</span>
          </button>
          <span className="text-[11.5px] font-medium text-[var(--muted)]">
            {availableProviders.length > 0 ? activeProvider : "Models"}
          </span>
        </div>
        {availableProviders.length === 0 ? (
          <div className="px-4 py-8 text-center text-[12.5px] text-[var(--muted)]">
            No models loaded. Restart the dev server (<code className="text-[var(--text)]">npm run dev</code>) and refresh.
          </div>
        ) : (
        <div className="flex min-h-[240px] max-h-[320px]">
          <div className="w-[156px] shrink-0 border-r border-[var(--border)] p-1.5 overflow-y-auto">
            {availableProviders.map((provider) => {
              const count = providersWithModels.get(provider)?.length || 0;
              const isActive = provider === activeProvider;
              return (
                <button
                  key={provider}
                  type="button"
                  onMouseEnter={() => setActiveProvider(provider)}
                  onClick={() => setActiveProvider(provider)}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-[var(--radius-sm)] text-left transition-colors cursor-pointer ${
                    isActive
                      ? "bg-[var(--surface-hover)] text-[var(--text)]"
                      : "text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {renderProviderAvatar(provider)}
                    <span className="text-[12.5px] font-medium truncate">
                      {provider}
                    </span>
                  </div>
                  <span className="text-[11px] tabular-nums opacity-75">{count}</span>
                </button>
              );
            })}
          </div>
          <div className="flex-1 min-w-0 p-1.5 overflow-y-auto">
            {activeModels.map((m, idx) => renderModelRow(m, idx))}
          </div>
        </div>
        )}
      </div>
    );
  };

  const popoverWidthClass =
    !isMobile && (view === "providers" || view === "provider-models") && !searchQuery.trim()
      ? "w-[460px]"
      : "w-[310px]";

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(!isOpen)}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={`Select model: ${displayLabel}`}
        className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-hover)] text-[12.5px] font-medium text-[var(--text)] transition-colors duration-150 cursor-pointer max-w-[136px] sm:max-w-[190px]"
      >
        <span className="truncate">{displayLabel}</span>
        <ChevronDown
          className={`size-3.5 shrink-0 text-[var(--muted)] transition-transform duration-150 ${
            isOpen ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        />
      </button>

      {isOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <>
            {isMobile && (
              <div
                className="fixed inset-0 z-[9998] bg-black/40 backdrop-blur-[1px]"
                onClick={() => setOpen(false)}
              />
            )}
            <div
              ref={popoverRef}
              role="dialog"
              aria-label="Model selector"
              onKeyDown={handleKeyDown}
              style={
                isMobile
                  ? undefined
                  : coords
                  ? { bottom: `${coords.bottom}px`, right: `${coords.right}px` }
                  : undefined
              }
              className={
                isMobile
                  ? "fixed inset-x-0 bottom-0 z-[9999] rounded-t-2xl border-t border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden pb-safe"
                  : `fixed z-[9999] ${popoverWidthClass} max-w-[calc(100vw-24px)] rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] shadow-xl overflow-hidden`
              }
            >
              {showSearch && (
                <div className="p-2 border-b border-[var(--border)]">
                  <div className="flex items-center gap-2 px-2.5 h-8 rounded-[var(--radius-sm)] bg-[var(--bg)] border border-[var(--border)] focus-within:border-[var(--border-strong)]">
                    <Search className="size-3.5 text-[var(--muted)] shrink-0" aria-hidden="true" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search models..."
                      aria-label="Search models"
                      className="w-full bg-transparent text-[12.5px] text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {renderPopoverBody()}

              {/* Reasoning Effort + 5h Usage footer */}
              <div className="flex flex-col gap-1.5 px-3 py-2 border-t border-[var(--border)] bg-[var(--bg)]/50">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11.5px] text-[var(--muted)]">Effort</span>
                  <div className="inline-flex items-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] p-0.5">
                    {EFFORT_OPTIONS.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => onEffortChange(opt)}
                        className={`px-2 py-0.5 text-[11px] font-medium rounded-[4px] transition-colors cursor-pointer ${
                          effort === opt
                            ? "bg-[var(--surface-hover)] text-[var(--text)]"
                            : "text-[var(--muted)] hover:text-[var(--text)]"
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                </div>
                {usage && (() => {
                  const activeTier: UsageTier =
                    selectedModel?.source === "anthropic"
                      ? "claude"
                      : selectedModel?.source === "groq"
                      ? "groq"
                      : "gzd";
                  const st = usage[activeTier];
                  if (!st) return null;
                  return (
                    <div className="flex items-center justify-between text-[10.5px] text-[var(--muted)] tabular-nums">
                      <span>
                        {st.label}: {st.remaining5h}/{st.limit5h} left (5h)
                      </span>
                      <span>Resets {formatResetCountdown(st.resetAt)}</span>
                    </div>
                  );
                })()}
              </div>
            </div>
          </>,
          document.body
        )}
    </div>
  );
};
