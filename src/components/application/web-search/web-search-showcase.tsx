"use client";

import React, { useState } from "react";
import { RiGlobalLine, RiSearchLine, RiLightbulbLine, RiCompass3Line } from "@remixicon/react";
import { WebSearch, WebSearchStep } from "./web-search";

export const USER_EXAMPLE_STEPS: WebSearchStep[] = [
  { label: "Ran 3 searches", icon: RiGlobalLine },
  {
    label: "Searched X for",
    query: "react component library pricing",
    brand: "x",
    meta: "7 posts",
  },
  {
    label: "Component library pricing",
    icon: RiGlobalLine,
    meta: "5 results",
    sources: [
      {
        title: "Tailwind UI vs building your own",
        domain: "www.reddit.com",
        brand: "reddit",
        href: "https://www.reddit.com",
      },
    ],
  },
];

export const RICH_SEARCH_STEPS: WebSearchStep[] = [
  { label: "Ran 3 searches", icon: RiSearchLine },
  {
    label: "Searching for what teams actually pay for in a component library",
    icon: RiLightbulbLine,
    meta: "5 results",
    sources: [
      {
        title: "Tailwind UI vs building your own",
        domain: "www.reddit.com",
        brand: "reddit",
        href: "https://www.reddit.com",
      },
      {
        title: "Design System ROI for Startups & Scaleups",
        domain: "www.linkedin.com",
        brand: "linkedin",
        href: "https://www.linkedin.com",
      },
      {
        title: "shadcn/ui Community Discussions & Benchmarks",
        domain: "github.com",
        brand: "github",
        href: "https://github.com",
      },
      {
        title: "Design Systems in Figma Best Practices",
        domain: "figma.com",
        brand: "figma",
        href: "https://figma.com",
      },
      {
        title: "Component Library Architecture Wiki",
        domain: "notion.so",
        brand: "notion",
        href: "https://notion.so",
      },
    ],
  },
  {
    label: "Searched X for",
    query: "component library OR design system pricing",
    brand: "x",
    meta: "7 posts",
  },
  {
    label: "Searched Reddit for",
    query: "r/reactjs worth paying for",
    brand: "reddit",
    meta: "12 threads",
  },
  {
    label: "Reading the strongest three threads",
    icon: RiLightbulbLine,
  },
];

export function Example() {
  return <WebSearch steps={USER_EXAMPLE_STEPS} />;
}

export const WebSearchShowcase: React.FC = () => {
  const [activeTab, setActiveTab] = useState<"screenshot" | "user">("screenshot");
  const [isSearching, setIsSearching] = useState(true);

  return (
    <div className="rounded-3xl border border-slate-800 bg-slate-900/50 p-6 sm:p-8 backdrop-blur-md shadow-2xl space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-400 uppercase tracking-wider mb-1">
            <RiCompass3Line className="size-4" /> BoardUI Pro Component
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            WebSearch Tree & Sources
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-xl">
            Where Task List logs the work an agent did, WebSearch logs where it went. Includes live animated ThinkingOrb when the AI searches and composes findings.
          </p>
        </div>

        {/* Tab & Searching switch */}
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setIsSearching(!isSearching)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
              isSearching
                ? "bg-indigo-600/20 text-indigo-300 border-indigo-500/50 shadow-md shadow-indigo-500/10"
                : "bg-slate-900 text-slate-400 border-slate-800 hover:text-white"
            }`}
          >
            <span className={`size-2 rounded-full ${isSearching ? "bg-emerald-400 animate-pulse" : "bg-slate-600"}`} />
            <span>{isSearching ? "Searching (Orb Active)" : "Simulate Searching"}</span>
          </button>

          <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-950/80 border border-slate-800 shrink-0">
            <button
              onClick={() => setActiveTab("screenshot")}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                activeTab === "screenshot"
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Full Research Tree
            </button>
            <button
              onClick={() => setActiveTab("user")}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                activeTab === "user"
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              Example Snippet
            </button>
          </div>
        </div>
      </div>

      {/* Render Component */}
      <div className="rounded-2xl border border-slate-800/80 bg-slate-950/80 p-5 sm:p-7 shadow-inner">
        {activeTab === "screenshot" ? (
          <WebSearch steps={RICH_SEARCH_STEPS} defaultExpandedSources={false} isSearching={isSearching} />
        ) : (
          <WebSearch steps={USER_EXAMPLE_STEPS} defaultExpandedSources={true} isSearching={isSearching} />
        )}
      </div>

      {/* Code Snippet Box */}
      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4">
        <div className="text-[11px] font-mono text-slate-500 mb-2 uppercase tracking-wider">
          Usage
        </div>
        <pre className="font-mono text-xs text-indigo-300 overflow-x-auto leading-relaxed">
{`import { WebSearch } from "@/components/application/web-search/web-search";

<WebSearch steps={steps} />`}
        </pre>
      </div>
    </div>
  );
};

export default WebSearchShowcase;
