"use client";

import React, {
  type PropsWithChildren,
  useState,
  useRef,
  useEffect,
  type FC,
} from "react";
import {
  X,
  Paperclip,
  Plus,
  FileText,
  Loader2,
  AlertCircle,
  FileCode,
  Check,
  Maximize2,
  Image as ImageIcon,
} from "lucide-react";
import { cx } from "@/utils/cx";

export interface ChatAttachmentItem {
  id: string;
  file?: File;
  name: string;
  size: number;
  type: string;
  dataUrl?: string;
  textContent?: string;
  isImage?: boolean;
  status: "uploading" | "done" | "error";
  progress?: number;
  errorMessage?: string;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

export function getFileExtension(name: string): string {
  return name.split(".").pop()?.toUpperCase() ?? "FILE";
}

export function getExtBadgeColor(ext: string): { bg: string; text: string } {
  const map: Record<string, { bg: string; text: string }> = {
    PDF: { bg: "bg-red-500/20 text-red-400 border-red-500/30", text: "#ef4444" },
    DOC: { bg: "bg-blue-500/20 text-blue-400 border-blue-500/30", text: "#3b82f6" },
    DOCX: { bg: "bg-blue-500/20 text-blue-400 border-blue-500/30", text: "#3b82f6" },
    XLS: { bg: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30", text: "#10b981" },
    XLSX: { bg: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30", text: "#10b981" },
    CSV: { bg: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30", text: "#10b981" },
    PY: { bg: "bg-indigo-500/20 text-indigo-400 border-indigo-500/30", text: "#6366f1" },
    JS: { bg: "bg-amber-500/20 text-amber-400 border-amber-500/30", text: "#f59e0b" },
    TS: { bg: "bg-sky-500/20 text-sky-400 border-sky-500/30", text: "#0ea5e9" },
    TSX: { bg: "bg-sky-500/20 text-sky-400 border-sky-500/30", text: "#0ea5e9" },
    JSX: { bg: "bg-amber-500/20 text-amber-400 border-amber-500/30", text: "#f59e0b" },
    HTML: { bg: "bg-orange-500/20 text-orange-400 border-orange-500/30", text: "#f97316" },
    CSS: { bg: "bg-blue-500/20 text-blue-400 border-blue-500/30", text: "#3b82f6" },
    JSON: { bg: "bg-yellow-500/20 text-yellow-400 border-yellow-500/30", text: "#eab308" },
    MD: { bg: "bg-purple-500/20 text-purple-400 border-purple-500/30", text: "#a855f7" },
    TXT: { bg: "bg-slate-500/20 text-slate-300 border-slate-500/30", text: "#94a3b8" },
    ZIP: { bg: "bg-fuchsia-500/20 text-fuchsia-400 border-fuchsia-500/30", text: "#d946ef" },
  };
  return map[ext] || { bg: "bg-slate-700/40 text-slate-300 border-slate-600/40", text: "#94a3b8" };
}

// Fullscreen Image Preview Dialog
export const AttachmentPreviewDialog: FC<{
  src?: string;
  name: string;
  isOpen: boolean;
  onClose: () => void;
}> = ({ src, name, isOpen, onClose }) => {
  if (!isOpen || !src) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in-0 duration-200"
      onClick={onClose}
    >
      <div
        className="relative max-w-4xl max-h-[85vh] bg-[#161b22] border border-white/10 rounded-2xl p-3 shadow-2xl flex flex-col items-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-full flex items-center justify-between pb-2 mb-2 border-b border-white/10 px-2">
          <div className="flex items-center gap-2 text-sm text-slate-200 font-medium truncate max-w-[80%]">
            <ImageIcon className="w-4 h-4 text-purple-400 shrink-0" />
            <span className="truncate">{name}</span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            title="Close Preview"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-auto max-h-[75vh] flex items-center justify-center rounded-xl bg-[#0d1117]">
          <img
            src={src}
            alt={`Preview of ${name}`}
            className="max-h-[72vh] max-w-full object-contain rounded-lg shadow-lg"
          />
        </div>
      </div>
    </div>
  );
};

// Single Attachment Tile
export const AttachmentTile: FC<{
  attachment: ChatAttachmentItem;
  onRemove?: (id: string) => void;
  onClickPreview?: (item: ChatAttachmentItem) => void;
}> = ({ attachment, onRemove, onClickPreview }) => {
  const [showPreviewModal, setShowPreviewModal] = useState(false);
  const isImage = attachment.isImage ?? attachment.type.startsWith("image/");
  const ext = getFileExtension(attachment.name);
  const badgeStyle = getExtBadgeColor(ext);
  const isUploading = attachment.status === "uploading";
  const isError = attachment.status === "error";

  const handleTileClick = () => {
    if (isImage && attachment.dataUrl) {
      if (onClickPreview) onClickPreview(attachment);
      else setShowPreviewModal(true);
    }
  };

  return (
    <>
      <div
        className={cx(
          "group relative flex items-center gap-2.5 px-3 py-2 rounded-xl border border-white/10 bg-[#161b22]/90 hover:border-purple-500/40 hover:bg-[#1a212d] transition-all shadow-md shrink-0 select-none",
          isImage && attachment.dataUrl ? "cursor-pointer" : "cursor-default",
          isError && "border-red-500/50 bg-red-950/20"
        )}
        onClick={handleTileClick}
        title={isImage ? `Click to view ${attachment.name}` : attachment.name}
      >
        {isImage && attachment.dataUrl ? (
          <div className="relative w-10 h-10 rounded-lg overflow-hidden border border-white/10 shrink-0 bg-black/40">
            <img
              src={attachment.dataUrl}
              alt={attachment.name}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
            />
            {isUploading && (
              <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                <Loader2 className="w-4 h-4 text-purple-400 animate-spin" />
              </div>
            )}
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
              <Maximize2 className="w-3.5 h-3.5 text-white" />
            </div>
          </div>
        ) : (
          <div className="relative flex items-center justify-center w-10 h-10 rounded-lg bg-slate-800/80 border border-white/10 shrink-0">
            {isUploading ? (
              <Loader2 className="w-5 h-5 text-purple-400 animate-spin" />
            ) : isError ? (
              <AlertCircle className="w-5 h-5 text-red-400" />
            ) : ext === "PDF" ? (
              <FileText className="w-5 h-5 text-red-400" />
            ) : ["JS", "TS", "PY", "HTML", "CSS", "JSON"].includes(ext) ? (
              <FileCode className="w-5 h-5 text-blue-400" />
            ) : (
              <FileText className="w-5 h-5 text-slate-400" />
            )}
          </div>
        )}

        <div className="flex flex-col min-w-0 max-w-[140px] pr-2">
          <div className="flex items-center gap-1.5">
            <span
              className={cx(
                "px-1 py-0.2 text-[9px] font-bold rounded uppercase tracking-wider border shrink-0",
                badgeStyle.bg
              )}
            >
              {ext}
            </span>
            <span className="text-xs font-medium text-slate-200 truncate">
              {attachment.name}
            </span>
          </div>
          <div className="flex items-center gap-2 mt-0.5 text-[10px] text-slate-400">
            <span>{formatBytes(attachment.size)}</span>
            {isUploading ? (
              <span className="text-purple-400 font-medium">Uploading...</span>
            ) : isError ? (
              <span className="text-red-400 font-medium">Failed</span>
            ) : (
              <span className="text-emerald-400 flex items-center gap-0.5">
                <Check className="w-2.5 h-2.5" /> Ready
              </span>
            )}
          </div>
        </div>

        {onRemove && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemove(attachment.id);
            }}
            className="p-1 rounded-full text-slate-400 hover:text-white hover:bg-white/10 transition-colors ml-1"
            title={`Remove ${attachment.name}`}
            aria-label={`Remove ${attachment.name}`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {isImage && (
        <AttachmentPreviewDialog
          src={attachment.dataUrl}
          name={attachment.name}
          isOpen={showPreviewModal}
          onClose={() => setShowPreviewModal(false)}
        />
      )}
    </>
  );
};

// Container for attachments list
export const ComposerAttachmentsList: FC<{
  attachments: ChatAttachmentItem[];
  onRemove?: (id: string) => void;
  className?: string;
}> = ({ attachments, onRemove, className = "" }) => {
  if (attachments.length === 0) return null;

  return (
    <div
      className={cx(
        "flex flex-wrap items-center gap-2.5 py-2 px-1 overflow-x-auto animate-in fade-in-0 duration-200",
        className
      )}
    >
      {attachments.map((att) => (
        <AttachmentTile
          key={att.id}
          attachment={att}
          onRemove={onRemove}
        />
      ))}
    </div>
  );
};

// Button to trigger file attachment
export const ComposerAddAttachmentButton: FC<{
  onFilesSelected: (files: FileList | File[]) => void;
  className?: string;
  label?: string;
  disabled?: boolean;
}> = ({ onFilesSelected, className = "", label = "Attach File", disabled = false }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleClick = () => {
    if (disabled) return;
    fileInputRef.current?.click();
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      onFilesSelected(e.target.files);
      e.target.value = "";
    }
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={handleChange}
        accept="image/*,.pdf,.doc,.docx,.txt,.csv,.json,.md,.py,.js,.jsx,.ts,.tsx,.html,.css,.java,.c,.cpp,.h,.cs,.rs,.go,.php,.rb,.sh,.yaml,.yml,.xml,.sql"
      />
      <button
        type="button"
        onClick={handleClick}
        disabled={disabled}
        className={cx(
          "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-all text-xs font-medium focus:outline-none disabled:opacity-40 disabled:cursor-not-allowed",
          className
        )}
        title="Attach documents, images, or code files"
      >
        <Paperclip className="w-3.5 h-3.5 text-purple-400" />
        {label && <span>{label}</span>}
      </button>
    </>
  );
};

// Hook for managing chat attachments
export function useChatAttachments() {
  const [attachments, setAttachments] = useState<ChatAttachmentItem[]>([]);

  const addFiles = (files: FileList | File[]) => {
    Array.from(files).forEach((file) => {
      const id = "att_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7);
      const isImage = file.type.startsWith("image/");
      const item: ChatAttachmentItem = {
        id,
        file,
        name: file.name,
        size: file.size,
        type: file.type || "application/octet-stream",
        isImage,
        status: "uploading",
        progress: 0,
      };

      setAttachments((prev) => [...prev, item]);

      // Read image files as base64 dataUrl
      if (isImage) {
        const reader = new FileReader();
        reader.onload = (e) => {
          setAttachments((prev) =>
            prev.map((a) =>
              a.id === id
                ? { ...a, dataUrl: e.target?.result as string, status: "done", progress: 100 }
                : a
            )
          );
        };
        reader.onerror = () => {
          setAttachments((prev) =>
            prev.map((a) =>
              a.id === id ? { ...a, status: "error", errorMessage: "Failed to read image" } : a
            )
          );
        };
        reader.readAsDataURL(file);
      } else {
        // Text / Document files
        const textReader = new FileReader();
        textReader.onload = (e) => {
          const content = e.target?.result as string;
          setAttachments((prev) =>
            prev.map((a) =>
              a.id === id
                ? { ...a, textContent: content, status: "done", progress: 100 }
                : a
            )
          );
        };
        textReader.onerror = () => {
          // If binary or unreadable text, mark done without text content
          setAttachments((prev) =>
            prev.map((a) => (a.id === id ? { ...a, status: "done", progress: 100 } : a))
          );
        };
        textReader.readAsText(file);
      }
    });
  };

  const removeAttachment = (id: string) => {
    setAttachments((prev) => prev.filter((a) => a.id !== id));
  };

  const clearAttachments = () => {
    setAttachments([]);
  };

  return {
    attachments,
    addFiles,
    removeAttachment,
    clearAttachments,
  };
}

