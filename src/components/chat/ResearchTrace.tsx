import React, { useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  Circle,
  AlertCircle,
  ExternalLink,
  RotateCcw,
  Search,
  Globe,
  Sparkles,
} from "lucide-react";
import { TextShimmer } from "@/components/ui/shimmer-text";
import type { ResearchNode, ResearchSource, ResearchTreeState, StepKind } from "../../types/research";

const SOURCE_PREVIEW_LIMIT = 5;

/** Compact 3x3 dot matrix loader placed in the upper header while working */
const HeaderDotLoader: React.FC<{ tick: number }> = ({ tick }) => {
  const pixelOffset = Math.floor(tick / 3);
  return (
    <>
      <span
        aria-hidden="true"
        className="grid grid-cols-3 gap-[2.5px] shrink-0 motion-reduce:hidden"
      >
        {Array.from({ length: 9 }, (_, index) => {
          const active = (index * 2 + pixelOffset) % 9 < 3;
          return (
            <span
              key={index}
              className={`size-[4px] rounded-full transition-opacity duration-200 ${
                active
                  ? "bg-[var(--accent)] opacity-95"
                  : "bg-[var(--muted)] opacity-25"
              }`}
            />
          );
        })}
      </span>
      <span
        aria-hidden="true"
        className="hidden size-2 rounded-full bg-[var(--accent)] shrink-0 motion-reduce:inline-block"
      />
    </>
  );
};

const SourceFavicon: React.FC<{ domain: string; favicon?: string }> = ({ domain, favicon }) => {
  const [failed, setFailed] = useState(false);
  const letter = (domain || "W").charAt(0).toUpperCase();

  if (failed || (!domain && !favicon)) {
    return (
      <span
        aria-hidden="true"
        className="flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-[var(--border)] bg-[var(--surface)] text-[10px] font-medium text-[var(--muted)]"
      >
        {letter}
      </span>
    );
  }

  return (
    <img
      src={favicon || `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=32`}
      alt=""
      width={16}
      height={16}
      onError={() => setFailed(true)}
      className="size-4 shrink-0 rounded-[4px] object-contain"
    />
  );
};

const StepIcon: React.FC<{ status: ResearchNode["status"]; stepKind?: StepKind }> = ({
  status,
  stepKind,
}) => {
  if (status === "running") {
    return (
      <span
        aria-label="In progress"
        className="relative flex size-3.5 shrink-0 items-center justify-center"
      >
        <span className="size-2 rounded-full bg-[var(--accent)] animate-pulse" />
      </span>
    );
  }
  if (status === "error") {
    return <AlertCircle className="size-3.5 shrink-0 text-rose-400" aria-label="Error" />;
  }
  if (status === "pending") {
    return <Circle className="size-3 shrink-0 text-[var(--muted)] opacity-50" aria-label="Pending" />;
  }
  if (stepKind === "search" || stepKind === "web") {
    return <Search className="size-3.5 shrink-0 text-[var(--muted)]" aria-hidden="true" />;
  }
  if (stepKind === "x" || stepKind === "reddit") {
    return <Globe className="size-3.5 shrink-0 text-[var(--muted)]" aria-hidden="true" />;
  }
  return <Check className="size-3.5 shrink-0 text-[var(--muted)]" aria-label="Done" />;
};

const SourceLinkRow: React.FC<{ source: ResearchSource }> = ({ source }) => (
  <a
    href={source.url}
    target="_blank"
    rel="noopener noreferrer"
    className="group flex items-center justify-between gap-2 rounded-[6px] px-2 py-1 text-[12.5px] hover:bg-[var(--surface)] transition-colors duration-150 animate-in fade-in slide-in-from-top-1"
  >
    <div className="flex items-center gap-2 min-w-0">
      <SourceFavicon domain={source.domain} favicon={source.favicon} />
      <span className="truncate font-medium text-[var(--text)] group-hover:text-[var(--accent)] transition-colors duration-150">
        {source.title || source.domain}
      </span>
    </div>
    <div className="flex items-center gap-1.5 shrink-0 text-[11.5px] text-[var(--muted)]">
      <span>{source.domain}</span>
      <ExternalLink className="size-3 opacity-60" aria-hidden="true" />
    </div>
  </a>
);

const TraceStepBranch: React.FC<{
  nodeId: string;
  nodes: Record<string, ResearchNode>;
}> = ({ nodeId, nodes }) => {
  const [showAllSources, setShowAllSources] = useState(false);
  const node = nodes[nodeId];
  if (!node || node.kind === "source") return null;

  const childNodes = node.children.map((cid) => nodes[cid]).filter(Boolean);
  const stepChildren = childNodes.filter((c) => c.kind !== "source");
  const sourceChildren = childNodes.filter((c) => c.kind === "source");

  const visibleSources = showAllSources
    ? sourceChildren
    : sourceChildren.slice(0, SOURCE_PREVIEW_LIMIT);
  const hiddenCount = sourceChildren.length - visibleSources.length;

  return (
    <div className="animate-in fade-in slide-in-from-top-1 duration-150">
      <div className="flex items-center justify-between gap-2 py-1 text-[13px]">
        <div className="flex min-w-0 items-center gap-2">
          <StepIcon status={node.status} stepKind={node.stepKind} />
          <span
            className={`truncate ${
              node.status === "running"
                ? "text-[var(--text)] font-medium"
                : node.status === "error"
                ? "text-rose-400"
                : "text-[var(--muted)]"
            }`}
          >
            {node.label}
          </span>
          {node.query && (
            <span className="truncate text-[12px] text-[var(--muted)] opacity-80">
              {node.query}
            </span>
          )}
          {node.status === "error" && node.error && (
            <span className="truncate text-[12px] text-rose-400/80">
              — {node.error}
            </span>
          )}
        </div>
        {node.count !== undefined && (
          <span className="shrink-0 text-[12px] text-[var(--muted)] tabular-nums">
            {node.count} {node.unit || "results"}
          </span>
        )}
      </div>

      {(stepChildren.length > 0 || sourceChildren.length > 0) && (
        <div className="ml-[6px] pl-3 border-l border-[var(--border)] space-y-0.5 my-0.5">
          {stepChildren.map((child) => (
            <TraceStepBranch key={child.id} nodeId={child.id} nodes={nodes} />
          ))}

          {visibleSources.map((child) =>
            child.source ? <SourceLinkRow key={child.id} source={child.source} /> : null
          )}

          {hiddenCount > 0 && !showAllSources && (
            <button
              type="button"
              onClick={() => setShowAllSources(true)}
              className="px-2 py-1 text-[12px] font-medium text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
            >
              Show {hiddenCount} more
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export interface ResearchTraceProps {
  tree: ResearchTreeState;
  tick?: number;
  isLatestMessage?: boolean;
  expanded?: boolean;
  onToggleExpand?: (next: boolean) => void;
  onRunAgain?: () => void;
  className?: string;
}

export const ResearchTrace: React.FC<ResearchTraceProps> = ({
  tree,
  tick = 0,
  isLatestMessage = true,
  expanded: controlledExpanded,
  onToggleExpand,
  onRunAgain,
  className = "",
}) => {
  const isRunning = tree.status === "running";
  const [internalExpanded, setInternalExpanded] = useState<boolean>(() => {
    if (controlledExpanded !== undefined) return controlledExpanded;
    return isRunning || isLatestMessage;
  });
  const [sourcesExpanded, setSourcesExpanded] = useState(false);
  const [elapsedSec, setElapsedSec] = useState<number>(() => {
    const end = tree.endedAt || Date.now();
    return Math.max(0, (end - tree.startedAt) / 1000);
  });

  // Live timer while running
  useEffect(() => {
    if (!isRunning) {
      if (tree.endedAt) {
        setElapsedSec(Math.max(0, (tree.endedAt - tree.startedAt) / 1000));
      }
      return;
    }
    const id = setInterval(() => {
      setElapsedSec(Math.max(0, (Date.now() - tree.startedAt) / 1000));
    }, 150);
    return () => clearInterval(id);
  }, [isRunning, tree.startedAt, tree.endedAt]);

  // Sync controlled/latest default state
  useEffect(() => {
    if (controlledExpanded !== undefined) {
      setInternalExpanded(controlledExpanded);
    } else if (isRunning) {
      setInternalExpanded(true);
    } else if (!isLatestMessage) {
      setInternalExpanded(false);
    }
  }, [isRunning, isLatestMessage, controlledExpanded]);

  const isExpanded =
    controlledExpanded !== undefined ? controlledExpanded : internalExpanded;

  const handleToggle = () => {
    const next = !isExpanded;
    if (controlledExpanded === undefined) {
      setInternalExpanded(next);
    }
    onToggleExpand?.(next);
  };

  if (tree.rootIds.length === 0) return null;

  // Count real search-type steps
  const allNodes = Object.values(tree.nodes);
  const searchCount = allNodes.filter(
    (n) =>
      n.kind === "step" &&
      (n.stepKind === "search" ||
        n.stepKind === "web" ||
        n.stepKind === "x" ||
        n.stepKind === "reddit")
  ).length;

  const hasSources = tree.sources.length > 0;
  const roundedSeconds = Math.max(1, Math.round(elapsedSec));

  // Hide completely once finished if no retrieval occurred and user didn't expand
  if (!isRunning && tree.status === "done" && !hasSources && searchCount === 0) {
    return null;
  }

  const headerTitle =
    searchCount > 0
      ? `Ran ${searchCount} ${searchCount === 1 ? "search" : "searches"}`
      : isRunning
      ? "Aivis is working"
      : tree.status === "error"
      ? "Stopped with an error"
      : tree.status === "stopped"
      ? "Stopped"
      : `Completed · ${roundedSeconds}s`;

  return (
    <div
      className={`mb-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)]/45 px-3 py-2 ${className}`}
    >
      {/* Header Row: 3x3 Dot Loader (upper) + Title + Working Timer or Run Again + Chevron */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleToggle}
          aria-expanded={isExpanded}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left text-[13px] cursor-pointer select-none"
        >
          {isRunning ? (
            <HeaderDotLoader tick={tick} />
          ) : (
            <Sparkles className="size-3.5 shrink-0 text-[var(--muted)]" aria-hidden="true" />
          )}

          {isRunning ? (
            <TextShimmer as="span" className="truncate font-medium">
              {headerTitle}
            </TextShimmer>
          ) : (
            <span className="truncate font-medium text-[var(--text)]">
              {headerTitle}
            </span>
          )}
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {isRunning ? (
            <span className="inline-flex items-center gap-1.5 text-[12px] text-[var(--muted)] font-mono-code tabular-nums">
              <span>Working</span>
              <span>{elapsedSec.toFixed(1)}s</span>
            </span>
          ) : (
            onRunAgain && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRunAgain();
                }}
                className="inline-flex items-center gap-1 rounded-[6px] border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--muted)] hover:border-[var(--border-strong)] hover:text-[var(--text)] transition-colors duration-150 cursor-pointer"
                title="Run again"
              >
                <RotateCcw className="size-3" aria-hidden="true" />
                <span>Run again</span>
              </button>
            )
          )}

          <button
            type="button"
            onClick={handleToggle}
            aria-label={isExpanded ? "Collapse activity tree" : "Expand activity tree"}
            className="flex size-6 items-center justify-center rounded-[6px] text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer"
          >
            <ChevronDown
              className={`size-4 transition-transform duration-150 ${
                isExpanded ? "rotate-180" : "rotate-0"
              }`}
              aria-hidden="true"
            />
          </button>
        </div>
      </div>

      {/* Expandable Activity Tree */}
      {isExpanded && (
        <div className="mt-2 ml-[6px] pl-3 border-l border-[var(--border)] space-y-0.5">
          {tree.rootIds.map((rootId) => (
            <TraceStepBranch key={rootId} nodeId={rootId} nodes={tree.nodes} />
          ))}

          {/* Expandable Sources Row inside Trace (only when real sources exist) */}
          {hasSources && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setSourcesExpanded((v) => !v)}
                aria-expanded={sourcesExpanded}
                className="flex w-full items-center justify-between gap-2 py-1 text-[13px] text-[var(--muted)] hover:text-[var(--text)] transition-colors cursor-pointer select-none"
              >
                <div className="flex items-center gap-2">
                  <div className="flex -space-x-1">
                    {tree.sources.slice(0, 4).map((s) => (
                      <SourceFavicon key={s.id} domain={s.domain} favicon={s.favicon} />
                    ))}
                  </div>
                  <span className="font-medium">
                    Sources ({tree.sources.length})
                  </span>
                </div>
                <ChevronDown
                  className={`size-3.5 transition-transform duration-150 ${
                    sourcesExpanded ? "rotate-180" : "rotate-0"
                  }`}
                  aria-hidden="true"
                />
              </button>

              {sourcesExpanded && (
                <div className="ml-[6px] pl-3 border-l border-[var(--border)] space-y-0.5 mt-0.5">
                  {tree.sources.map((src) => (
                    <SourceLinkRow key={src.id} source={src} />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// Keep backwards-compatible alias export
export const ResearchTree = ResearchTrace;

export interface SourcesRowProps {
  sources: ResearchSource[];
  highlightedIndex?: number | null;
  onHoverSource?: (index: number | null) => void;
}

export const SourcesRow: React.FC<SourcesRowProps> = ({
  sources,
  highlightedIndex = null,
  onHoverSource,
}) => {
  if (!sources || sources.length === 0) return null;

  return (
    <div className="mt-3 pt-2.5 border-t border-[var(--border)]">
      <div className="text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--muted)] mb-2">
        Sources
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {sources.map((src) => {
          const isHighlighted = highlightedIndex === src.index;
          return (
            <a
              key={src.id}
              id={`source-chip-${src.index}`}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              onMouseEnter={() => onHoverSource?.(src.index)}
              onMouseLeave={() => onHoverSource?.(null)}
              title={`${src.title} (${src.domain})`}
              className={`inline-flex items-center gap-1.5 rounded-[var(--radius-full)] border px-2.5 py-1 text-[12px] transition-colors duration-150 max-w-[240px] ${
                isHighlighted
                  ? "border-[var(--accent)] bg-[var(--surface)] text-[var(--text)]"
                  : "border-[var(--border)] bg-[var(--surface)]/60 text-[var(--muted)] hover:border-[var(--border-strong)] hover:text-[var(--text)]"
              }`}
            >
              <span className="font-mono-code text-[11px] font-medium text-[var(--accent)] shrink-0">
                [{src.index}]
              </span>
              <SourceFavicon domain={src.domain} favicon={src.favicon} />
              <span className="truncate">{src.domain || src.title}</span>
              <ExternalLink className="size-3 shrink-0 opacity-60" aria-hidden="true" />
            </a>
          );
        })}
      </div>
    </div>
  );
};
