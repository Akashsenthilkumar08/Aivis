"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";

export type AttachmentStatus = "uploading" | "done" | "error";

export interface ComposerAttachment {
  id: string;
  file: File;
  name: string;
  size: number;
  type: string;
  dataUrl?: string;
  textContent?: string;  // actual text content for AI to read
  progress: number;
  status: AttachmentStatus;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

function getFileExtension(name: string): string {
  return name.split(".").pop()?.toUpperCase() ?? "FILE";
}

function getExtColor(ext: string): string {
  const map: Record<string, string> = {
    PDF: "#ef4444", DOC: "#3b82f6", DOCX: "#3b82f6",
    XLS: "#22c55e", XLSX: "#22c55e", PPT: "#f97316", PPTX: "#f97316",
    ZIP: "#a855f7", RAR: "#a855f7", JS: "#facc15", TS: "#3b82f6",
    TSX: "#38bdf8", JSX: "#38bdf8", PY: "#6366f1", JSON: "#f59e0b",
    MD: "#8b5cf6", TXT: "#94a3b8", MP3: "#ec4899", MP4: "#ec4899", CSV: "#10b981",
  };
  return map[ext] ?? "#64748b";
}

interface ProgressRingProps {
  progress: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
}

const ProgressRing: React.FC<ProgressRingProps> = ({
  progress, size = 40, strokeWidth = 3, color = "#6366f1",
}) => {
  const r = (size - strokeWidth * 2) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ - (progress / 100) * circ;
  return (
    <svg width={size} height={size} className="absolute inset-0 m-auto" style={{ transform: "rotate(-90deg)" }}>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={strokeWidth} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={strokeWidth}
        strokeLinecap="round" strokeDasharray={circ} strokeDashoffset={offset}
        style={{ transition: "stroke-dashoffset 0.25s ease, stroke 0.3s ease" }} />
    </svg>
  );
};

interface AttachmentTileProps {
  attachment: ComposerAttachment;
  onRemove: (id: string) => void;
  onClick?: () => void;
}

const AttachmentTile: React.FC<AttachmentTileProps> = ({ attachment, onRemove, onClick }) => {
  const [hovered, setHovered] = useState(false);
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    const t = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(t);
  }, []);

  const isImage = attachment.type.startsWith("image/") || !!attachment.dataUrl;
  const ext = getFileExtension(attachment.name);
  const extColor = getExtColor(ext);
  const isDone = attachment.status === "done";
  const isError = attachment.status === "error";

  const Checkmark = () => (
    <svg width="9" height="9" viewBox="0 0 9 9" fill="none">
      <path d="M1.5 4.5l2 2 4-4" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );

  return (
    <div
      className="relative flex-shrink-0 cursor-pointer select-none group"
      style={{
        opacity: mounted ? 1 : 0,
        transform: mounted ? "scale(1) translateY(0)" : "scale(0.82) translateY(10px)",
        transition: "opacity 0.25s ease, transform 0.28s cubic-bezier(0.34,1.56,0.64,1)",
      }}
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      title={`Click to preview ${attachment.name}`}
    >
      {isImage && attachment.dataUrl ? (
        <div
          className="relative rounded-xl overflow-hidden border border-white/10 shadow-lg group-hover:border-purple-400/60 group-hover:ring-2 group-hover:ring-purple-500/30 transition-all"
          style={{ width: 80, height: 80 }}
        >
          <img
            src={attachment.dataUrl}
            alt={attachment.name}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
            style={{ filter: !isDone ? "brightness(0.55)" : "none", transition: "filter 0.3s ease" }}
          />
          {!isDone && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/40">
              <div className="relative w-10 h-10">
                <ProgressRing progress={attachment.progress} size={40} />
                <span className="absolute inset-0 flex items-center justify-center text-white font-bold" style={{ fontSize: 9 }}>
                  {attachment.progress}%
                </span>
              </div>
            </div>
          )}
          {isDone && (
            <div className="absolute bottom-1 right-1 flex items-center justify-center rounded-full bg-green-500/90 shadow-sm" style={{ width: 16, height: 16 }}>
              <Checkmark />
            </div>
          )}
          {isError && (
            <div className="absolute bottom-1 right-1 w-4 h-4 rounded-full bg-red-500 flex items-center justify-center shadow-sm">
              <span className="text-white font-bold" style={{ fontSize: 8 }}>!</span>
            </div>
          )}
          {/* Magnifying glass hover overlay */}
          <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 flex flex-col items-center justify-center transition-opacity">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
            <span className="text-[9px] font-semibold text-white mt-1">Preview</span>
          </div>
        </div>
      ) : (
        <div
          className="relative flex flex-col items-center justify-center rounded-xl border border-white/10 bg-slate-800/90 shadow-lg overflow-hidden group-hover:border-purple-400/60 group-hover:bg-slate-800 group-hover:ring-2 group-hover:ring-purple-500/30 transition-all"
          style={{ width: 80, height: 80 }}
        >
          <div className="px-1.5 py-0.5 rounded font-bold text-white mb-1 shadow" style={{ backgroundColor: extColor, fontSize: 9, letterSpacing: "0.04em" }}>
            {ext}
          </div>
          <div className="text-slate-300 font-medium text-center px-1" style={{ fontSize: 9, maxWidth: 72, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
            {attachment.name}
          </div>
          <div className="text-slate-500 mt-0.5" style={{ fontSize: 8 }}>{formatBytes(attachment.size)}</div>
          {!isDone && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/55 rounded-xl">
              <div className="relative w-10 h-10">
                <ProgressRing progress={attachment.progress} size={40} color={extColor} />
                <span className="absolute inset-0 flex items-center justify-center text-white font-bold" style={{ fontSize: 9 }}>
                  {attachment.progress}%
                </span>
              </div>
            </div>
          )}
          {isDone && (
            <div className="absolute top-1 right-1 flex items-center justify-center rounded-full bg-green-500/90 shadow-sm" style={{ width: 14, height: 14 }}>
              <Checkmark />
            </div>
          )}
          {isError && (
            <div className="absolute top-1 right-1 w-3.5 h-3.5 rounded-full bg-red-500 flex items-center justify-center shadow-sm">
              <span className="text-white font-bold" style={{ fontSize: 8 }}>!</span>
            </div>
          )}
          {/* Subtle hover indicator */}
          <div className="absolute inset-0 bg-black/35 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity rounded-xl">
            <span className="text-[9px] font-semibold text-purple-200 bg-purple-950/80 px-1.5 py-0.5 rounded border border-purple-500/40">
              View
            </span>
          </div>
        </div>
      )}

      {/* Remove button (stops propagation so clicking remove does not open preview) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onRemove(attachment.id);
        }}
        aria-label={"Remove " + attachment.name}
        style={{
          position: "absolute", top: -6, right: -6, width: 18, height: 18,
          borderRadius: "50%", background: "#1e293b", border: "1.5px solid rgba(255,255,255,0.18)",
          display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer",
          opacity: hovered ? 1 : 0, transform: hovered ? "scale(1)" : "scale(0.6)",
          transition: "opacity 0.18s ease, transform 0.18s ease", zIndex: 10,
          boxShadow: "0 2px 8px rgba(0,0,0,0.5)",
        }}
      >
        <svg width="9" height="9" viewBox="0 0 9 9" fill="none">
          <path d="M1.5 1.5l6 6M7.5 1.5l-6 6" stroke="#94a3b8" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      </button>

      <div className="text-center mt-1 text-slate-500" style={{ fontSize: 9, maxWidth: 80, overflow: "hidden", whiteSpace: "nowrap", textOverflow: "ellipsis" }}>
        {attachment.name}
      </div>
    </div>
  );
};

// ── Attachment Preview Modal & Tab Viewer ─────────────────────────────────────
export interface AttachmentPreviewModalProps {
  attachment: ComposerAttachment;
  onClose: () => void;
}

export const AttachmentPreviewModal: React.FC<AttachmentPreviewModalProps> = ({
  attachment,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const isImage = attachment.type.startsWith("image/") || !!attachment.dataUrl;
  const ext = getFileExtension(attachment.name);
  const extColor = getExtColor(ext);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  // Open full file in a real new browser tab safely
  const handleOpenInNewTab = () => {
    if (attachment.file) {
      const blobUrl = URL.createObjectURL(attachment.file);
      window.open(blobUrl, "_blank");
    } else if (attachment.dataUrl) {
      try {
        const arr = attachment.dataUrl.split(",");
        const mime = arr[0].match(/:(.*?);/)?.[1] || "image/png";
        const bstr = atob(arr[1]);
        let n = bstr.length;
        const u8arr = new Uint8Array(n);
        while (n--) {
          u8arr[n] = bstr.charCodeAt(n);
        }
        const blob = new Blob([u8arr], { type: mime });
        const blobUrl = URL.createObjectURL(blob);
        window.open(blobUrl, "_blank");
      } catch {
        const newWin = window.open("", "_blank");
        if (newWin) {
          newWin.document.write(
            `<!DOCTYPE html><html><head><title>${attachment.name}</title><style>body{margin:0;background:#0f172a;display:flex;align-items:center;justify-content:center;min-height:100vh;}img{max-width:98vw;max-height:98vh;object-fit:contain;border-radius:12px;box-shadow:0 25px 60px rgba(0,0,0,0.8);}</style></head><body><img src="${attachment.dataUrl}"/></body></html>`
          );
        }
      }
    }
  };

  const handleDownload = () => {
    const a = document.createElement("a");
    if (attachment.file) {
      a.href = URL.createObjectURL(attachment.file);
    } else if (attachment.dataUrl) {
      a.href = attachment.dataUrl;
    }
    a.download = attachment.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleCopyContent = async () => {
    if (attachment.textContent) {
      try {
        await navigator.clipboard.writeText(attachment.textContent);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch (err) {
        console.warn("Clipboard copy error:", err);
      }
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-6 bg-black/85 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative flex flex-col w-full max-w-4xl max-h-[90vh] bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        style={{
          boxShadow: "0 25px 60px -15px rgba(0,0,0,0.8), 0 0 0 1px rgba(255,255,255,0.08)",
        }}
      >
        {/* Top Header Bar */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 bg-slate-950/70 select-none">
          <div className="flex items-center gap-2.5 min-w-0 pr-4">
            <span
              className="px-2 py-0.5 rounded text-[10px] font-bold text-white shrink-0 shadow-sm"
              style={{ backgroundColor: extColor }}
            >
              {ext}
            </span>
            <div className="flex flex-col min-w-0">
              <span className="text-sm font-semibold text-slate-100 truncate" title={attachment.name}>
                {attachment.name}
              </span>
              <span className="text-[11px] text-slate-400">
                {formatBytes(attachment.size)} • {attachment.type || "File"}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Copy Content Button (for text files) */}
            {attachment.textContent && (
              <button
                type="button"
                onClick={handleCopyContent}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 transition-colors cursor-pointer"
                title="Copy file text"
              >
                {copied ? (
                  <>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                    <span className="text-emerald-400">Copied!</span>
                  </>
                ) : (
                  <>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                    <span>Copy</span>
                  </>
                )}
              </button>
            )}

            {/* Open in New Tab Button */}
            <button
              type="button"
              onClick={handleOpenInNewTab}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-slate-800 hover:bg-slate-700 transition-colors cursor-pointer"
              title="Open full file in a new browser tab"
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
              <span>Open in Tab</span>
            </button>

            {/* Download Button */}
            <button
              type="button"
              onClick={handleDownload}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              title="Download file"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
            </button>

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer ml-1"
              title="Close preview (Esc)"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-auto p-4 sm:p-6 flex items-center justify-center bg-slate-950/60 min-h-[300px]">
          {isImage && attachment.dataUrl ? (
            <div className="relative flex items-center justify-center w-full h-full">
              <img
                src={attachment.dataUrl}
                alt={attachment.name}
                className="max-h-[72vh] max-w-full object-contain rounded-xl shadow-2xl border border-white/10"
              />
            </div>
          ) : attachment.textContent ? (
            <div className="w-full h-full flex flex-col">
              <pre className="w-full max-h-[70vh] overflow-auto p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs font-mono text-slate-200 select-text leading-relaxed whitespace-pre scrollbar-thin scrollbar-thumb-slate-700">
                <code>{attachment.textContent}</code>
              </pre>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <div
                className="flex items-center justify-center w-20 h-20 rounded-2xl mb-4 font-bold text-white text-xl shadow-xl"
                style={{ backgroundColor: extColor }}
              >
                {ext}
              </div>
              <h3 className="text-base font-semibold text-white mb-1">{attachment.name}</h3>
              <p className="text-xs text-slate-400 mb-6">
                {formatBytes(attachment.size)} • {attachment.type || "Document"}
              </p>
              <button
                type="button"
                onClick={handleOpenInNewTab}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold shadow-lg shadow-purple-600/30 transition-all cursor-pointer"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
                <span>Open in New Browser Tab</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};

interface ComposerAttachmentsProps {
  attachments: ComposerAttachment[];
  onRemove: (id: string) => void;
}

export const ComposerAttachments: React.FC<ComposerAttachmentsProps> = ({ attachments, onRemove }) => {
  const [previewAttachment, setPreviewAttachment] = useState<ComposerAttachment | null>(null);

  if (attachments.length === 0) return null;
  return (
    <>
      <div className="flex flex-wrap gap-3 pb-3 pt-1" style={{ animation: "caf-slideDown 0.22s ease" }}>
        {attachments.map((att) => (
          <AttachmentTile
            key={att.id}
            attachment={att}
            onRemove={onRemove}
            onClick={() => setPreviewAttachment(att)}
          />
        ))}
        <style>{`
          @keyframes caf-slideDown { from { opacity:0; transform:translateY(-6px); } to { opacity:1; transform:translateY(0); } }
        `}</style>
      </div>

      {previewAttachment && (
        <AttachmentPreviewModal
          attachment={previewAttachment}
          onClose={() => setPreviewAttachment(null)}
        />
      )}
    </>
  );
};

export function useComposerAttachments() {
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);

  const addFiles = (files: FileList | File[]) => {
    Array.from(files).forEach((file) => {
      const id = "att_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
      const base: ComposerAttachment = {
        id, file, name: file.name, size: file.size, type: file.type, progress: 0, status: "uploading",
      };
      setAttachments((prev) => [...prev, base]);

      // Read images as data URL for thumbnail preview
      if (file.type.startsWith("image/")) {
        const reader = new FileReader();
        reader.onload = (e) => {
          setAttachments((prev) => prev.map((a) => a.id === id ? { ...a, dataUrl: e.target?.result as string } : a));
        };
        reader.readAsDataURL(file);
      }

      // Read text-based files so the AI can see their content
      const isTextReadable = (
        file.type.startsWith("text/") ||
        file.type === "application/json" ||
        file.type === "application/javascript" ||
        file.type === "application/typescript" ||
        file.type === "application/xml" ||
        file.type === "application/yaml" ||
        file.type === "application/x-yaml" ||
        file.type === "application/x-python" ||
        file.type === "" || // unknown MIME — try reading as text
        /\.(txt|md|markdown|json|js|jsx|ts|tsx|py|rs|go|java|c|cpp|h|hpp|cs|rb|php|sh|bash|zsh|yaml|yml|toml|ini|env|csv|xml|html|htm|css|scss|sass|sql|graphql|gql|r|swift|kt|lua|pl|ex|exs|vue|svelte|astro|config|lock|log|diff|patch)$/i.test(file.name)
      );

      if (isTextReadable) {
        const textReader = new FileReader();
        textReader.onload = (e) => {
          const content = e.target?.result as string;
          setAttachments((prev) => prev.map((a) => a.id === id ? { ...a, textContent: content } : a));
        };
        textReader.onerror = () => {
          // If text reading fails, just skip — file will be listed by name only
        };
        textReader.readAsText(file);
      }

      // Simulate smooth upload animation
      let progress = 0;
      const totalMs = 900 + Math.random() * 700;
      const intervalMs = 40;
      const increment = (100 / totalMs) * intervalMs;
      const timer = setInterval(() => {
        progress = Math.min(progress + increment + Math.random() * increment * 0.4, 100);
        const rounded = Math.floor(progress);
        setAttachments((prev) =>
          prev.map((a) => a.id === id ? { ...a, progress: rounded, status: rounded >= 100 ? "done" : "uploading" } : a)
        );
        if (progress >= 100) clearInterval(timer);
      }, intervalMs);
    });
  };

  const removeAttachment = (id: string) => setAttachments((prev) => prev.filter((a) => a.id !== id));
  const clearAll = () => setAttachments([]);

  return { attachments, addFiles, removeAttachment, clearAll };
}
