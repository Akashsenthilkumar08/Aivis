"use client";

import React, { createContext, useContext, useState, useMemo } from "react";
import {
  ChevronRight,
  ChevronDown,
  Folder,
  FolderOpen,
  FileCode,
  FileText,
  FileJson,
  FileSpreadsheet,
  File,
  Code2,
  Trash2,
} from "lucide-react";

// ── File Tree Context ────────────────────────────────────────────────────────
interface FileTreeContextType {
  selectedPath?: string;
  onSelect?: (path: string) => void;
  expandedPaths: Set<string>;
  toggleFolder: (path: string) => void;
  isExpanded: (path: string) => boolean;
  onDeleteFile?: (path: string) => void;
}

const FileTreeContext = createContext<FileTreeContextType | null>(null);

function useFileTreeContext() {
  const ctx = useContext(FileTreeContext);
  if (!ctx) {
    throw new Error("FileTree components must be used within a <FileTree>");
  }
  return ctx;
}

// ── File Extension Helpers & Colored Badges ──────────────────────────────────
function getFileExtension(filename: string): string {
  const parts = filename.split(".");
  return parts.length > 1 ? parts.pop()?.toLowerCase() || "" : "";
}

function getFileIcon(filename: string) {
  const ext = getFileExtension(filename);
  switch (ext) {
    case "tsx":
    case "jsx":
      return <Code2 className="size-3.5 text-cyan-400 shrink-0" />;
    case "ts":
    case "js":
    case "mjs":
    case "cjs":
      return <FileCode className="size-3.5 text-amber-400 shrink-0" />;
    case "py":
      return <FileCode className="size-3.5 text-blue-400 shrink-0" />;
    case "json":
      return <FileJson className="size-3.5 text-yellow-300 shrink-0" />;
    case "css":
    case "scss":
    case "sass":
    case "less":
      return <FileCode className="size-3.5 text-pink-400 shrink-0" />;
    case "html":
      return <FileCode className="size-3.5 text-orange-400 shrink-0" />;
    case "md":
    case "markdown":
    case "txt":
      return <FileText className="size-3.5 text-indigo-300 shrink-0" />;
    case "csv":
      return <FileSpreadsheet className="size-3.5 text-emerald-400 shrink-0" />;
    case "rs":
    case "go":
    case "cpp":
    case "c":
    case "java":
    case "cs":
    case "php":
    case "rb":
      return <Code2 className="size-3.5 text-purple-400 shrink-0" />;
    default:
      return <File className="size-3.5 text-slate-400 shrink-0" />;
  }
}

// ── Root <FileTree> ──────────────────────────────────────────────────────────
export interface FileTreeProps {
  children?: React.ReactNode;
  defaultExpanded?: Set<string>;
  selectedPath?: string;
  onSelect?: (path: string) => void;
  onDeleteFile?: (path: string) => void;
  className?: string;
}

export const FileTree: React.FC<FileTreeProps> = ({
  children,
  defaultExpanded,
  selectedPath,
  onSelect,
  onDeleteFile,
  className = "",
}) => {
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(() => {
    return defaultExpanded ? new Set(defaultExpanded) : new Set(["src"]);
  });

  const toggleFolder = (path: string) => {
    setExpandedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
  };

  const isExpanded = (path: string) => expandedPaths.has(path);

  const contextValue = useMemo<FileTreeContextType>(
    () => ({
      selectedPath,
      onSelect,
      expandedPaths,
      toggleFolder,
      isExpanded,
      onDeleteFile,
    }),
    [selectedPath, onSelect, expandedPaths, onDeleteFile]
  );

  return (
    <FileTreeContext.Provider value={contextValue}>
      <div className={`text-xs font-mono select-none space-y-0.5 ${className}`}>
        {children}
      </div>
    </FileTreeContext.Provider>
  );
};

// ── <FileTreeFolder> ─────────────────────────────────────────────────────────
export interface FileTreeFolderProps {
  name: string;
  path: string;
  children?: React.ReactNode;
  className?: string;
  defaultExpanded?: boolean;
}

export const FileTreeFolder: React.FC<FileTreeFolderProps> = ({
  name,
  path,
  children,
  className = "",
}) => {
  const { isExpanded, toggleFolder } = useFileTreeContext();
  const expanded = isExpanded(path);

  return (
    <div className={`space-y-0.5 ${className}`}>
      <div
        onClick={(e) => {
          e.stopPropagation();
          toggleFolder(path);
        }}
        className="group flex items-center gap-1.5 px-2 py-1 rounded-md text-slate-300 hover:text-white hover:bg-slate-800/70 transition-colors cursor-pointer select-none"
      >
        <span className="text-slate-400 group-hover:text-slate-200 transition-transform">
          {expanded ? (
            <ChevronDown className="size-3.5 shrink-0" />
          ) : (
            <ChevronRight className="size-3.5 shrink-0" />
          )}
        </span>
        <span className="text-amber-400/90 group-hover:text-amber-300 transition-colors">
          {expanded ? (
            <FolderOpen className="size-3.5 shrink-0" />
          ) : (
            <Folder className="size-3.5 shrink-0" />
          )}
        </span>
        <span className="truncate font-medium">{name}</span>
      </div>

      {expanded && (
        <div className="ml-3.5 pl-2 border-l border-slate-700/50 space-y-0.5 animate-in fade-in slide-in-from-top-1 duration-150">
          {children}
        </div>
      )}
    </div>
  );
};

// ── <FileTreeFile> ───────────────────────────────────────────────────────────
export interface FileTreeFileProps {
  name: string;
  path: string;
  className?: string;
  actions?: React.ReactNode;
  onDelete?: () => void;
}

export const FileTreeFile: React.FC<FileTreeFileProps> = ({
  name,
  path,
  className = "",
  actions,
  onDelete,
}) => {
  const { selectedPath, onSelect, onDeleteFile } = useFileTreeContext();
  const isSelected = selectedPath === path;

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    onSelect?.(path);
  };

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onDelete) onDelete();
    else if (onDeleteFile) onDeleteFile(path);
  };

  return (
    <div
      onClick={handleClick}
      className={`group flex items-center justify-between px-2 py-1 rounded-md transition-all cursor-pointer ${
        isSelected
          ? "bg-purple-600/25 text-purple-200 font-semibold border-l-2 border-purple-500 shadow-xs"
          : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
      } ${className}`}
      title={path}
    >
      <div className="flex items-center gap-2 min-w-0 truncate">
        {getFileIcon(name)}
        <span className="truncate text-[11.5px]">{name}</span>
      </div>

      <div className="flex items-center gap-1 shrink-0 ml-1">
        {actions}
        {(onDelete || onDeleteFile) && (
          <button
            type="button"
            onClick={handleDelete}
            className="opacity-0 group-hover:opacity-100 p-0.5 text-slate-500 hover:text-rose-400 rounded transition-all cursor-pointer"
            title={`Delete ${name}`}
          >
            <Trash2 className="size-3" />
          </button>
        )}
      </div>
    </div>
  );
};

// ── Dynamic Nested Builder from Array of File Paths ──────────────────────────
export interface FileNodeInfo {
  name: string;
  path?: string;
  content?: string;
}

interface InternalTreeNode {
  name: string;
  path: string;
  type: "folder" | "file";
  children: Map<string, InternalTreeNode>;
}

export function buildFileHierarchy(files: (FileNodeInfo | string)[]): InternalTreeNode {
  const root: InternalTreeNode = {
    name: "",
    path: "",
    type: "folder",
    children: new Map(),
  };

  files.forEach((item) => {
    const rawPath = typeof item === "string" ? item : (item.path || item.name);
    const cleanPath = rawPath.replace(/^[\\/]+/, "");
    const parts = cleanPath.split(/[\\/]/).filter(Boolean);

    let current = root;
    let accumulatedPath = "";

    parts.forEach((part, index) => {
      accumulatedPath = accumulatedPath ? `${accumulatedPath}/${part}` : part;
      const isFile = index === parts.length - 1;

      if (!current.children.has(part)) {
        current.children.set(part, {
          name: part,
          path: isFile ? rawPath : accumulatedPath,
          type: isFile ? "file" : "folder",
          children: new Map(),
        });
      }
      current = current.children.get(part)!;
    });
  });

  return root;
}

function renderTreeBranch(
  node: InternalTreeNode,
  onDeleteFile?: (path: string) => void
): React.ReactNode {
  const childrenArray = Array.from(node.children.values());
  // Sort folders first, then files alphabetically
  childrenArray.sort((a, b) => {
    if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  return childrenArray.map((child) => {
    if (child.type === "folder") {
      return (
        <FileTreeFolder key={child.path} name={child.name} path={child.path}>
          {renderTreeBranch(child, onDeleteFile)}
        </FileTreeFolder>
      );
    }
    return (
      <FileTreeFile
        key={child.path}
        name={child.name}
        path={child.path}
        onDelete={onDeleteFile ? () => onDeleteFile(child.path) : undefined}
      />
    );
  });
}

export interface DynamicFileTreeProps {
  files: (FileNodeInfo | string)[];
  selectedPath?: string;
  onSelect?: (path: string) => void;
  onDeleteFile?: (path: string) => void;
  defaultExpanded?: Set<string>;
  className?: string;
}

export const DynamicFileTree: React.FC<DynamicFileTreeProps> = ({
  files,
  selectedPath,
  onSelect,
  onDeleteFile,
  defaultExpanded,
  className = "",
}) => {
  const treeRoot = useMemo(() => buildFileHierarchy(files), [files]);

  // Compute all folder paths for defaultExpanded if not provided
  const computedDefaultExpanded = useMemo(() => {
    if (defaultExpanded) return defaultExpanded;
    const set = new Set<string>();
    function collectFolders(node: InternalTreeNode) {
      if (node.path && node.type === "folder") set.add(node.path);
      node.children.forEach(collectFolders);
    }
    collectFolders(treeRoot);
    return set;
  }, [treeRoot, defaultExpanded]);

  return (
    <FileTree
      selectedPath={selectedPath}
      onSelect={onSelect}
      onDeleteFile={onDeleteFile}
      defaultExpanded={computedDefaultExpanded}
      className={className}
    >
      {renderTreeBranch(treeRoot, onDeleteFile)}
    </FileTree>
  );
};
