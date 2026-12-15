import React, { useEffect, useState } from "react";
import { Check, ChevronDown, Circle, AlertCircle, ExternalLink } from "lucide-react";
import { TextShimmer } from "@/components/ui/shimmer-text";
import type { ResearchNode, ResearchSource, ResearchTreeState } from "../../types/research";

const SOURCE_PREVIEW_LIMIT = 5;

const SourceFavicon: React.FC<{ domain: string }> = ({ domain }) => {
  const [failed, setFailed] = useState(false);
  const letter = (domain || "W").charAt(0).toUpperCase();

  if (failed || !domain) {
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
      src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=32`}
      alt=""
      width={16}
      height={16}
      onError={() => setFailed(true)}
      className="size-4 shrink-0 rounded-[4px] object-contain"
    />
  );
};

const StatusGlyph: React.FC<{ status: ResearchNode["status"] }> = ({ status }) => {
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
  if (status === "done") {
    return <Check className="size-3.5 shrink-0 text-[var(--muted)]" aria-label="Done" />;
  }
  if (status === "error") {
    return (
      <AlertCircle
        className="size-3.5 shrink-0 text-rose-500/80"
        aria-label="Error"
      />
    );
  }
  return <Circle className="size-3 shrink-0 text-[var(--muted)] opacity-50" aria-label="Pending" />;
};

const SourceRow: React.FC<{ source: ResearchSource }> = ({ source }) => {
  return (
    <a
      href={source.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-start gap-2 rounded-[var(--radius-sm)] px-2 py-1 text-[13px] hover:bg-[var(--surface)] transition-colors duration-150 animate-in fade-in slide-in-from-top-1"
    >
      <span className="mt-0.5 shrink-0 font-mono-code text-[11px] text-[var(--muted)]">
        [{source.index}]
      </span>
      <span className="mt-0.5 shrink-0">
        <SourceFavicon domain={source.domain} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className="truncate font-medium text-[var(--text)] group-hover:text-[var(--accent)] transition-colors duration-150">
            {source.title}
          </span>
          <span className="shrink-0 text-[12px] text-[var(--muted)]">
            · {source.domain}
          </span>
          {source.date && (
            <span className="shrink-0 text-[12px] text-[var(--muted)]">
              · {source.date}
            </span>
          )}
        </div>
        {source.snippet && (
          <p className="truncate text-[12px] text-[var(--muted)] leading-snug">
            {source.snippet}
          </p>
        )}
      </div>
    </a>
  );
};

const TreeBranch: React.FC<{
  nodeId: string;
  nodes: Record<string, ResearchNode>;
  depth?: number;
}> = ({ nodeId, nodes, depth = 0 }) => {
  const [showAllSources, setShowAllSources] = useState(false);
  const node = nodes[nodeId];
  if (!node) return null;

  if (node.kind === "source" && node.source) {
    return <SourceRow source={node.source} />;
  }

  const childNodes = node.children
    .map((cid) => nodes[cid])
    .filter(Boolean);

  const sourceChildren = childNodes.filter((c) => c.kind === "source");
  const stepChildren = childNodes.filter((c) => c.kind !== "source");

  const visibleSources = showAllSources
    ? sourceChildren
    : sourceChildren.slice(0, SOURCE_PREVIEW_LIMIT);
  const hiddenCount = sourceChildren.length - visibleSources.length;

  return (
    <div className="animate-in fade-in slide-in-from-top-1 duration-150">
      <div className="flex items-center justify-between gap-2 py-1 text-[13px]">
        <div className="flex min-w-0 items-center gap-2">
          <StatusGlyph status={node.status} />
          <span
            className={`truncate font-mono-code text-[12.5px] ${
              node.status === "running"
                ? "text-[var(--text)] font-medium"
                : node.status === "error"
                ? "text-rose-400"
                : "text-[var(--muted)]"
            }`}
          >
            {node.label}
          </span>
          {node.status === "error" && node.error && (
            <span className="truncate text-[12px] text-rose-400/80">
              — {node.error}
            </span>
          )}
        </div>
      </div>

      {(stepChildren.length > 0 || sourceChildren.length > 0) && (
        <div className="ml-[6px] pl-3 border-l border-[var(--border)] space-y-0.5 my-0.5">
          {stepChildren.map((child) => (
            <TreeBranch
              key={child.id}
              nodeId={child.id}
              nodes={nodes}
              depth={depth + 1}
            />
          ))}

          {visibleSources.map((child) =>
            child.source ? <SourceRow key={child.id} source={child.source} /> : null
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

export interface ResearchTreeProps {
  tree: ResearchTreeState;
  expanded?: boolean;
  onToggleExpand?: (next: boolean) => void;
  className?: string;
}

export const ResearchTree: React.FC<ResearchTreeProps> = ({
  tree,
  expanded: controlledExpanded,
  onToggleExpand,
  className = "",
}) => {
  const isRunning = tree.status === "running";
  const [internalExpanded, setInternalExpanded] = useState<boolean>(
    controlledExpanded !== undefined ? controlledExpanded : isRunning
  );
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
    }, 200);
    return () => clearInterval(id);
  }, [isRunning, tree.startedAt, tree.endedAt]);

  // Auto-collapse when done unless user explicitly saved a preference
  useEffect(() => {
    if (controlledExpanded !== undefined) {
      setInternalExpanded(controlledExpanded);
      return;
    }
    if (isRunning) {
      setInternalExpanded(true);
    } else if (tree.status === "done") {
      setInternalExpanded(false);
    }
  }, [isRunning, tree.status, controlledExpanded]);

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

  const sourceCount = tree.sources.length;
  // Hide the collapsed "Analysed · Xs" summary box once the answer is done if no sources were researched
  if (!isRunning && tree.status === "done" && sourceCount === 0) {
    return null;
  }

  const roundedSeconds = Math.max(1, Math.round(elapsedSec));

  const headerTitle = isRunning
    ? "Aivis is working"
    : tree.status === "error"
    ? "Stopped with an error"
    : tree.status === "stopped"
    ? "Stopped"
    : sourceCount > 0
    ? `Researched ${sourceCount} ${sourceCount === 1 ? "source" : "sources"} · ${roundedSeconds}s`
    : `Analysed · ${roundedSeconds}s`;

  return (
    <div
      className={`mb-3 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)]/40 px-3 py-2 ${className}`}
    >
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={isExpanded}
        className="flex w-full items-center justify-between gap-2 text-left text-[13px] text-[var(--muted)] hover:text-[var(--text)] transition-colors duration-150 cursor-pointer select-none"
      >
        <div className="flex items-center gap-2 min-w-0">
          {isRunning && (
            <span
              className="size-2 rounded-full bg-[var(--accent)] animate-pulse shrink-0"
              aria-hidden="true"
            />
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
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isRunning && (
            <span className="font-mono-code text-[12px] text-[var(--muted)] tabular-nums">
              {elapsedSec.toFixed(1)}s
            </span>
          )}
          <ChevronDown
            className={`size-4 text-[var(--muted)] transition-transform duration-150 ${
              isExpanded ? "rotate-180" : "rotate-0"
            }`}
            aria-hidden="true"
          />
        </div>
      </button>

      {isExpanded && (
        <div className="mt-2 ml-[3px] pl-3 border-l border-[var(--border)] space-y-0.5">
          {tree.rootIds.map((rootId) => (
            <TreeBranch key={rootId} nodeId={rootId} nodes={tree.nodes} />
          ))}
        </div>
      )}
    </div>
  );
};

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
              <SourceFavicon domain={src.domain} />
              <span className="truncate">{src.domain || src.title}</span>
              <ExternalLink className="size-3 shrink-0 opacity-60" aria-hidden="true" />
            </a>
          );
        })}
      </div>
    </div>
  );
};
