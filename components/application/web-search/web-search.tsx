"use client";

import React, { useState } from "react";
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
}

/** Helper to render brand icon */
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

/** Overlapping source avatar circle */
const SourceAvatar: React.FC<{ brand?: BrandType; domain?: string }> = ({ brand, domain }) => {
  let detectedBrand = brand;
  if (!detectedBrand && domain) {
    if (domain.includes("reddit")) detectedBrand = "reddit";
    else if (domain.includes("twitter") || domain.includes("x.com")) detectedBrand = "x";
    else if (domain.includes("linkedin")) detectedBrand = "linkedin";
    else if (domain.includes("github")) detectedBrand = "github";
    else if (domain.includes("figma")) detectedBrand = "figma";
    else if (domain.includes("notion")) detectedBrand = "notion";
  }

  const b = detectedBrand?.toLowerCase();
  let bgClass = "bg-slate-800 text-slate-300";
  if (b === "reddit") bgClass = "bg-[#FF4500] text-white";
  else if (b === "x" || b === "twitter") bgClass = "bg-black text-white border border-slate-700";
  else if (b === "linkedin") bgClass = "bg-[#0A66C2] text-white";
  else if (b === "github") bgClass = "bg-[#24292F] text-white";
  else if (b === "figma") bgClass = "bg-[#F24E1E] text-white";
  else if (b === "notion") bgClass = "bg-slate-900 text-white border border-slate-700";

  return (
    <div
      className={cx(
        "relative flex size-4.5 sm:size-5 items-center justify-center rounded-full ring-2 ring-slate-950 shadow-sm shrink-0 transition-transform hover:scale-110 hover:z-10",
        bgClass
      )}
      title={domain || detectedBrand || "Source"}
    >
      <BrandIcon brand={detectedBrand} size="xs" className="!text-current" />
    </div>
  );
};

export const WebSearch: React.FC<WebSearchProps> = ({
  steps = [],
  className,
  defaultExpandedSources = false,
  isSearching = false,
  searchingLabel,
}) => {
  const [sourcesOpenMap, setSourcesOpenMap] = useState<Record<number, boolean>>({});

  if (!steps || steps.length === 0) return null;

  const rootStep = steps[0];
  const subSteps = steps.slice(1);

  const toggleSources = (index: number) => {
    setSourcesOpenMap((prev) => ({
      ...prev,
      [index]: prev[index] !== undefined ? !prev[index] : !defaultExpandedSources,
    }));
  };

  return (
    <div className={cx("w-full max-w-3xl font-sans text-slate-300 select-none py-2", className)}>
      {/* Root Node */}
      <div className="flex items-center gap-2.5 px-1 py-1">
        <div className="flex size-5 items-center justify-center text-slate-400">
          {rootStep.icon ? (
            <rootStep.icon className="size-4" />
          ) : rootStep.brand ? (
            <BrandIcon brand={rootStep.brand} size="md" />
          ) : (
            <RiSearchLine className="size-4" />
          )}
        </div>
        <span className="text-sm font-medium text-slate-300 tracking-tight">
          {rootStep.label}
        </span>
        {rootStep.meta && (
          <span className="ml-auto text-xs sm:text-sm text-slate-500 font-normal">
            {rootStep.meta}
          </span>
        )}
      </div>

      {/* Connected Tree Container */}
      <div className="relative ml-2.5 pl-6 sm:pl-7 border-l border-slate-700/60 mt-1 space-y-3.5 pb-1">
        {subSteps.map((step, idx) => {
          const hasSources = Boolean(step.sources && step.sources.length > 0);
          const isSourcesOpen =
            sourcesOpenMap[idx] !== undefined ? sourcesOpenMap[idx] : defaultExpandedSources;

          return (
            <div key={idx} className="relative group">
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
                      <BrandIcon brand={step.brand} size="sm" />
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
                    <span className="font-mono text-xs text-slate-400 bg-slate-900/80 px-1.5 py-0.5 rounded border border-slate-800 text-slate-300/90 break-all select-text">
                      {step.query}
                    </span>
                  )}
                </div>

                {/* Right Meta Count */}
                {step.meta && (
                  <span className="shrink-0 text-xs sm:text-sm text-slate-500 font-normal tabular-nums pl-2">
                    {step.meta}
                  </span>
                )}
              </div>

              {/* Nested Sources Branch */}
              {hasSources && (
                <div className="relative ml-1 sm:ml-2 pl-6 sm:pl-7 border-l border-slate-700/60 mt-2 pt-0.5 pb-1 space-y-2">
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

                    {/* Overlapping Brand Favicons */}
                    <div className="flex items-center -space-x-1.5 pl-0.5">
                      {step.sources!.slice(0, 6).map((src, sIdx) => (
                        <SourceAvatar
                          key={sIdx}
                          brand={src.brand}
                          domain={src.domain}
                        />
                      ))}
                    </div>

                    {/* Chevron Indicator */}
                    <div className="text-slate-500 group-hover/src:text-slate-300 transition-transform">
                      {isSourcesOpen ? (
                        <RiArrowUpSLine className="size-4" />
                      ) : (
                        <RiArrowDownSLine className="size-4" />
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

        {/* Active Searching Node with ThinkingOrb */}
        {isSearching && (
          <div className="relative group pt-1">
            <div
              className="absolute -left-6 sm:-left-7 top-[-6px] w-5 sm:w-6 h-6 border-b border-l border-indigo-500/60 rounded-bl-xl pointer-events-none"
              aria-hidden
            />
            <div className="flex items-center gap-3.5 py-1.5 px-1">
              <div className="flex items-center justify-center shrink-0">
                <ThinkingOrb state="composing" size={64} theme="dark" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs sm:text-sm font-medium text-slate-200">
                    {searchingLabel || "AI is searching & reading live web sources..."}
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Synthesizing findings across communities & documentation
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default WebSearch;
