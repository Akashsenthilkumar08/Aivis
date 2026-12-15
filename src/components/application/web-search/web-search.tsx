"use client";

import React, { useState, useEffect } from "react";
import {
  RiGlobalLine,
  RiSearchLine,
  RiLightbulbLine,
  RiTwitterXFill,
  RiRedditFill,
  RiLinkedinBoxFill,
  RiGithubFill,
  RiNotionFill,
  RiFigmaFill,
  RiArrowDownSLine,
  RiArrowUpSLine,
  RiExternalLinkLine,
  RiRestartLine,
} from "@remixicon/react";
import { cx } from "@/utils/cx";
import { ThinkingOrb } from "thinking-orbs";

export type BrandType =
  | "reddit"
  | "x"
  | "twitter"
  | "github"
  | "linkedin"
  | "figma"
  | "notion"
  | "google"
  | string;

export interface WebSearchSource {
  title: string;
  domain?: string;
  brand?: BrandType;
  href?: string;
  snippet?: string;
}

export interface WebSearchStep {
  label: string;
  icon?: React.ComponentType<{ className?: string }>;
  brand?: BrandType;
  query?: string;
  meta?: string;
  sources?: WebSearchSource[];
  when?: string;
}

export interface WebSearchProps {
  steps: WebSearchStep[];
  className?: string;
  defaultExpandedSources?: boolean;
  isSearching?: boolean;
  searchingLabel?: string;
  elapsedSeconds?: number;
  onRunAgain?: () => void;
}

const BRAND_DOMAIN_MAP: Record<string, string> = {
  reddit: "reddit.com",
  x: "x.com",
  twitter: "x.com",
  github: "github.com",
  linkedin: "linkedin.com",
  figma: "figma.com",
  notion: "notion.so",
  google: "google.com",
  youtube: "youtube.com",
  wikipedia: "wikipedia.org",
  stackoverflow: "stackoverflow.com",
  medium: "medium.com",
  npm: "npmjs.com",
  npmjs: "npmjs.com",
  arxiv: "arxiv.org",
  nature: "nature.com",
  reuters: "reuters.com",
  theverge: "theverge.com",
  bloomberg: "bloomberg.com",
  techcrunch: "techcrunch.com",
  cnn: "cnn.com",
  bbc: "bbc.co.uk",
  nasa: "nasa.gov",
  khanacademy: "khanacademy.org",
  britannica: "britannica.com",
  mdn: "developer.mozilla.org",
  dev: "dev.to",
  bikeradar: "bikeradar.com",
  sheldonbrown: "sheldonbrown.com",
  bicycling: "bicycling.com",
  rei: "rei.com",
};

/** Helper to render brand icon for well-known sites */
export const BrandIcon: React.FC<{ brand?: BrandType; className?: string; size?: "xs" | "sm" | "md" }> = ({
  brand,
  className,
  size = "sm",
}) => {
  const b = brand?.toLowerCase();
  const iconSizeClass = size === "xs" ? "size-3" : size === "md" ? "size-4" : "size-3.5";

  switch (b) {
    case "reddit":
      return <RiRedditFill className={cx(iconSizeClass, "text-[#FF4500]", className)} />;
    case "x":
    case "twitter":
      return <RiTwitterXFill className={cx(iconSizeClass, "text-slate-100", className)} />;
    case "linkedin":
      return <RiLinkedinBoxFill className={cx(iconSizeClass, "text-[#0A66C2]", className)} />;
    case "github":
      return <RiGithubFill className={cx(iconSizeClass, "text-slate-100", className)} />;
    case "figma":
      return <RiFigmaFill className={cx(iconSizeClass, "text-[#F24E1E]", className)} />;
    case "notion":
      return <RiNotionFill className={cx(iconSizeClass, "text-slate-100", className)} />;
    case "google":
      return <RiGlobalLine className={cx(iconSizeClass, "text-blue-400", className)} />;
    default:
      return <RiGlobalLine className={cx(iconSizeClass, "text-slate-400", className)} />;
  }
};

const getRootDomain = (str?: string): string => {
  if (!str) return '';
  const clean = str.replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '').toLowerCase();
  const parts = clean.split('.');
  if (parts.length > 2) {
    const isTwoPart = ['co.uk', 'gov.uk', 'org.uk', 'ac.uk', 'com.au', 'net.au', 'co.jp'].includes(parts.slice(-2).join('.'));
    return isTwoPart ? parts.slice(-3).join('.') : parts.slice(-2).join('.');
  }
  return clean;
};

const getBadgeStyle = (domainName: string) => {
  const styles = [
    "bg-indigo-900/60 text-indigo-300 border-indigo-700/60",
    "bg-emerald-900/60 text-emerald-300 border-emerald-700/60",
    "bg-sky-900/60 text-sky-300 border-sky-700/60",
    "bg-purple-900/60 text-purple-300 border-purple-700/60",
    "bg-amber-900/60 text-amber-300 border-amber-700/60",
    "bg-rose-900/60 text-rose-300 border-rose-700/60",
    "bg-teal-900/60 text-teal-300 border-teal-700/60",
    "bg-blue-900/60 text-blue-300 border-blue-700/60",
  ];
  let h = 0;
  for (let i = 0; i < domainName.length; i++) h = domainName.charCodeAt(i) + ((h << 5) - h);
  return styles[Math.abs(h) % styles.length];
};

/** Source avatar — fetches real official website favicon via Google S2, falls back to DuckDuckGo, then distinct colored initial */
export const SourceAvatar: React.FC<{ brand?: BrandType; domain?: string; size?: number }> = ({ brand, domain, size = 20 }) => {
  const [cdnIndex, setCdnIndex] = useState(0); // 0: Google S2, 1: DuckDuckGo, 2: Initial badge fallback

  let cleanDomain = (
    domain?.replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "") ||
    (brand && brand.includes(".") ? brand.replace(/^www\./, "") : "")
  );

  if (!cleanDomain && brand) {
    cleanDomain = BRAND_DOMAIN_MAP[brand.toLowerCase()] || `${brand.toLowerCase().replace(/[^a-z0-9]/g, "")}.com`;
  }

  const primaryFavicon = cleanDomain
    ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(cleanDomain)}&sz=64`
    : null;
  const secondaryFavicon = cleanDomain
    ? `https://icons.duckduckgo.com/ip3/${encodeURIComponent(cleanDomain)}.ico`
    : null;

  const currentFavicon = cdnIndex === 0 ? primaryFavicon : cdnIndex === 1 ? secondaryFavicon : null;
  const ringSize = `${size}px`;
  const initial = (cleanDomain || brand || "W").replace(/^www\./, "").charAt(0).toUpperCase();
  const badgeStyle = getBadgeStyle(cleanDomain || brand || "source");

  return (
    <div
      className="relative flex items-center justify-center rounded-full ring-2 ring-slate-950 bg-slate-900 shadow-sm shrink-0 transition-transform hover:scale-110 hover:z-10 overflow-hidden"
      style={{ width: ringSize, height: ringSize }}
      title={cleanDomain || brand || "Source"}
    >
      {currentFavicon && cdnIndex < 2 ? (
        <img
          src={currentFavicon}
          alt={cleanDomain}
          className="object-contain rounded-full"
          style={{ width: size - 4, height: size - 4 }}
          onError={() => setCdnIndex((prev) => prev + 1)}
          loading="lazy"
        />
      ) : (
        <span
          className={cx(
            "flex items-center justify-center font-bold text-[9px] rounded-full border leading-none select-none w-full h-full",
            badgeStyle
          )}
        >
          {initial}
        </span>
      )}
    </div>
  );
};


export const WebSearch: React.FC<WebSearchProps> = ({
  steps = [],
  className,
  defaultExpandedSources = false,
  isSearching = false,
  searchingLabel,
  elapsedSeconds,
  onRunAgain,
}) => {
  const [sourcesOpenMap, setSourcesOpenMap] = useState<Record<number, boolean>>({});
  const [internalTimer, setInternalTimer] = useState(0);

  useEffect(() => {
    if (!isSearching) return;
    const start = Date.now();
    const interval = setInterval(() => {
      setInternalTimer((Date.now() - start) / 1000);
    }, 100);
    return () => clearInterval(interval);
  }, [isSearching]);

  const liveTimer = elapsedSeconds !== undefined ? elapsedSeconds : internalTimer;

  if (!steps || steps.length === 0) return null;

  const rootStep = steps[0];
  const subSteps = steps.slice(1);

  // Progressive line-by-line reveal when isSearching is true
  let visibleSubStepsCount = subSteps.length;
  let showFirstStepSources = true;

  if (isSearching) {
    if (liveTimer < 0.2) {
      visibleSubStepsCount = 0;
      showFirstStepSources = false;
    } else if (liveTimer < 1.4) {
      visibleSubStepsCount = 1;
      showFirstStepSources = liveTimer >= 0.8;
    } else if (liveTimer < 2.8) {
      visibleSubStepsCount = 2;
      showFirstStepSources = true;
    } else if (liveTimer < 4.4) {
      visibleSubStepsCount = 3;
      showFirstStepSources = true;
    } else {
      visibleSubStepsCount = Math.min(
        subSteps.length,
        3 + Math.floor((liveTimer - 4.4) / 1.4) + 1
      );
      showFirstStepSources = true;
    }
  }

  const visibleSubSteps = isSearching ? subSteps.slice(0, visibleSubStepsCount) : subSteps;
  const searchesRunCount = Math.max(1, Math.min(3, visibleSubStepsCount));
  const rootLabel = isSearching
    ? `Ran ${searchesRunCount} search${searchesRunCount > 1 ? "es" : ""}`
    : rootStep.label;

  const toggleSources = (index: number) => {
    setSourcesOpenMap((prev) => ({
      ...prev,
      [index]: prev[index] !== undefined ? !prev[index] : !defaultExpandedSources,
    }));
  };

  return (
    <div className={cx("w-full max-w-3xl font-sans text-slate-300 select-none py-1.5", className)}>
      {/* Root Node: e.g. "Ran 1 search", "Ran 2 searches", "Ran 3 searches" */}
      <div className="flex items-center gap-2.5 px-1 py-1">
        <div className="flex size-4.5 items-center justify-center text-slate-400">
          {rootStep.icon ? (
            <rootStep.icon className="size-4 text-slate-400" />
          ) : rootStep.brand ? (
            <BrandIcon brand={rootStep.brand} size="md" />
          ) : (
            <RiSearchLine className="size-4 text-slate-400" />
          )}
        </div>
        <span className="text-sm font-medium text-slate-200 tracking-tight">
          {rootLabel}
        </span>
        {rootStep.meta && (
          <span className="ml-auto text-xs sm:text-sm text-slate-500 font-normal">
            {rootStep.meta}
          </span>
        )}
      </div>

      {/* Connected Tree Container */}
      <div className="relative ml-2.5 pl-6 sm:pl-7 border-l border-slate-700/60 mt-1 space-y-3 pb-0.5">
        {visibleSubSteps.map((step, idx) => {
          const hasSources =
            Boolean(step.sources && step.sources.length > 0) &&
            (!isSearching || idx !== 0 || showFirstStepSources);
          const isSourcesOpen =
            sourcesOpenMap[idx] !== undefined ? sourcesOpenMap[idx] : defaultExpandedSources;

          return (
            <div key={idx} className="relative group animate-in fade-in slide-in-from-top-1 duration-300">
              {/* Branch curve line connecting left border to this item */}
              <div
                className="absolute -left-6 sm:-left-7 top-[-6px] w-5 sm:w-6 h-6 border-b border-l border-slate-700/60 rounded-bl-xl pointer-events-none"
                aria-hidden
              />

              {/* Step Row */}
              <div className="flex items-baseline justify-between gap-3 min-w-0">
                <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                  {/* Step Icon or Brand */}
                  <div className="flex size-4 items-center justify-center shrink-0 text-slate-400">
                    {step.brand ? (
                      <SourceAvatar brand={step.brand} domain={step.brand} size={16} />
                    ) : step.icon ? (
                      <step.icon className="size-3.5 text-slate-400" />
                    ) : (
                      <RiLightbulbLine className="size-3.5 text-slate-400" />
                    )}
                  </div>

                  {/* Step Label */}
                  <span className="text-xs sm:text-sm text-slate-300 leading-relaxed font-normal">
                    {step.label}
                  </span>

                  {/* Monospace Query if present */}
                  {step.query && (
                    <span className="font-mono text-xs text-slate-300/90 break-all select-text">
                      {step.query}
                    </span>
                  )}
                </div>

                {/* Right Meta Count (e.g. "5 results", "7 posts") */}
                {step.meta && (
                  <span className="shrink-0 text-xs sm:text-sm text-slate-500 font-normal tabular-nums pl-2">
                    {step.meta}
                  </span>
                )}
              </div>

              {/* Nested Sources Branch */}
              {hasSources && (
                <div className="relative ml-1 sm:ml-2 pl-6 sm:pl-7 border-l border-slate-700/60 mt-2 pt-0.5 pb-1 space-y-2 animate-in fade-in slide-in-from-top-1 duration-300">

                  {/* Sources Branch Curve */}
                  <div
                    className="absolute -left-6 sm:-left-7 top-[-4px] w-5 sm:w-6 h-5 border-b border-l border-slate-700/60 rounded-bl-xl pointer-events-none"
                    aria-hidden
                  />

                  {/* Sources Header Bar with Overlapping Favicons */}
                  <button
                    type="button"
                    onClick={() => toggleSources(idx)}
                    className="flex items-center gap-2 text-xs sm:text-sm text-slate-400 hover:text-slate-200 transition-colors cursor-pointer group/src"
                  >
                    <span className="font-medium text-slate-400 group-hover/src:text-slate-300">
                      Sources
                    </span>

                    {/* Overlapping Brand Favicons — deduplicated by root domain so no repeated logos appear */}
                    <div className="flex items-center -space-x-1.5 pl-0.5">
                      {(() => {
                        // Deduplicate: one avatar per unique ROOT domain (so science.nasa.gov & history.nasa.gov only show 1 NASA logo)
                        const seen = new Set<string>();
                        const unique = step.sources!.filter((src) => {
                          const rawKey = src.domain || src.brand || '';
                          const root = getRootDomain(rawKey);
                          if (!root || seen.has(root)) return false;
                          seen.add(root);
                          return true;
                        });
                        return unique.slice(0, 6).map((src, sIdx) => (
                          <SourceAvatar
                            key={sIdx}
                            brand={src.brand}
                            domain={src.domain}
                          />
                        ));
                      })()}
                    </div>

                    {/* Chevron Indicator */}
                    <div className="text-slate-500 group-hover/src:text-slate-300 transition-transform">
                      {isSourcesOpen ? (
                        <RiArrowUpSLine className="size-3.5" />
                      ) : (
                        <RiArrowDownSLine className="size-3.5" />
                      )}
                    </div>
                  </button>

                  {/* Collapsible Sources Link Cards */}
                  {isSourcesOpen && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 animate-in fade-in duration-200">
                      {step.sources!.map((source, sIdx) => (
                        <a
                          key={sIdx}
                          href={source.href || "#"}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2.5 p-2 rounded-xl border border-slate-800/80 bg-slate-900/60 hover:bg-slate-800/80 hover:border-slate-700 transition-all text-xs text-slate-300 group/link"
                        >
                          <SourceAvatar brand={source.brand} domain={source.domain} />
                          <div className="min-w-0 flex-1">
                            <div className="truncate font-medium text-slate-200 group-hover/link:text-indigo-300 transition-colors">
                              {source.title}
                            </div>
                            {source.domain && (
                              <div className="text-[11px] text-slate-500 truncate">
                                {source.domain}
                              </div>
                            )}
                          </div>
                          <RiExternalLinkLine className="size-3.5 text-slate-500 group-hover/link:text-slate-300 shrink-0" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Tree Branch for Active Working Timer or Run Again Button */}
        {(isSearching || onRunAgain) && (
          <div className="relative group pt-1">
            <div
              className="absolute -left-6 sm:-left-7 top-[-6px] w-5 sm:w-6 h-6 border-b border-l border-slate-700/60 rounded-bl-xl pointer-events-none"
              aria-hidden
            />
            {isSearching ? (
              <div className="flex items-center gap-2 py-1 px-0.5 text-xs sm:text-sm text-slate-400">
                {liveTimer >= 2.5 ? (
                  <>
                    <ThinkingOrb state="working" size={20} theme="dark" />
                    <span className="text-slate-300 font-sans">
                      Working on response
                    </span>
                  </>
                ) : (
                  <>
                    <ThinkingOrb state="searching" size={20} theme="dark" />
                    <span className="text-slate-300 font-sans">
                      {searchingLabel || "Searching"}
                    </span>
                  </>
                )}
                <span className="text-slate-400 font-mono tabular-nums text-xs sm:text-sm">
                  {liveTimer.toFixed(1)}s
                </span>
              </div>
            ) : onRunAgain ? (
              <div className="py-1">
                <button
                  type="button"
                  onClick={onRunAgain}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-slate-700/80 bg-slate-800/40 hover:bg-slate-800 text-xs text-slate-300 hover:text-white transition-all cursor-pointer shadow-sm group/btn"
                >
                  <RiRestartLine className="size-3.5 text-slate-400 group-hover/btn:text-slate-200 transition-transform group-hover/btn:-rotate-90" />
                  <span>Run again</span>
                </button>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
};

export default WebSearch;

