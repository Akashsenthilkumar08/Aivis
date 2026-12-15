import React, { useEffect, useRef, useState } from "react";
import {
  X,
  Copy,
  Check,
  Lock,
  Globe,
  FileText,
  Printer,
  ClipboardCopy,
  Share2,
  Mail,
} from "lucide-react";

export interface ShareableMessage {
  role: "user" | "assistant" | string;
  content: string;
  modelName?: string;
}

export interface SharedChatSnapshot {
  id: string;
  title: string;
  modelName: string;
  createdAt: string;
  privacy: "only_me" | "anyone";
  messages: ShareableMessage[];
}

const LOCAL_SHARE_KEY = "aivis_shared_chats_v1";

export function saveLocalSharedChat(snapshot: SharedChatSnapshot) {
  try {
    const raw = localStorage.getItem(LOCAL_SHARE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, SharedChatSnapshot>) : {};
    map[snapshot.id] = snapshot;
    localStorage.setItem(LOCAL_SHARE_KEY, JSON.stringify(map));
  } catch {}
}

export function getLocalSharedChat(id: string): SharedChatSnapshot | null {
  try {
    const raw = localStorage.getItem(LOCAL_SHARE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, SharedChatSnapshot>;
    return map[id] || null;
  } catch {
    return null;
  }
}

export interface ShareModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  modelName: string;
  messages: ShareableMessage[];
}

export function ShareModal({
  open,
  onClose,
  title,
  modelName,
  messages,
}: ShareModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);
  const [privacy, setPrivacy] = useState<"only_me" | "anyone">("only_me");
  const [shareId, setShareId] = useState<string>("");
  const [creating, setCreating] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2200);
  };

  // Create snapshot when modal opens
  useEffect(() => {
    if (!open || messages.length === 0) return;
    let cancelled = false;
    setCreating(true);

    const sanitizedMessages = messages.map((m) => ({
      role: m.role === "user" ? "user" : "assistant",
      content: m.content || "",
      ...(m.modelName ? { modelName: m.modelName } : {}),
    }));

    (async () => {
      try {
        const res = await fetch("/api/share", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title || "Aivis Chat",
            modelName: modelName || "Aivis",
            privacy,
            messages: sanitizedMessages,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && data?.id) {
            setShareId(data.id);
            if (data.snapshot) saveLocalSharedChat(data.snapshot);
            setCreating(false);
            return;
          }
        }
      } catch {}

      // Local fallback
      if (!cancelled) {
        const id =
          Math.random().toString(36).slice(2, 10) +
          Date.now().toString(36).slice(-4);
        const snapshot: SharedChatSnapshot = {
          id,
          title: title || "Aivis Chat",
          modelName: modelName || "Aivis",
          createdAt: new Date().toISOString(),
          privacy,
          messages: sanitizedMessages,
        };
        saveLocalSharedChat(snapshot);
        setShareId(id);
        setCreating(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open]);

  // Sync privacy change to backend + localStorage
  const handlePrivacyChange = async (next: "only_me" | "anyone") => {
    setPrivacy(next);
    if (!shareId) return;
    const local = getLocalSharedChat(shareId);
    if (local) {
      saveLocalSharedChat({ ...local, privacy: next });
    }
    try {
      await fetch(`/api/share/${shareId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ privacy: next }),
      });
    } catch {}
  };

  // Esc + Focus Trap
  useEffect(() => {
    if (!open) return;
    const prevFocused = document.activeElement as HTMLElement | null;
    const container = modalRef.current;
    if (container) {
      const firstFocusable = container.querySelector<HTMLElement>(
        'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
      );
      firstFocusable?.focus();
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === "Tab" && container) {
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      prevFocused?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  const shareUrl =
    typeof window !== "undefined" && shareId
      ? `${window.location.origin}/share/${shareId}`
      : "";

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      showToast("Link copied to clipboard");
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {}
  };

  const handleNativeShare = async () => {
    if (!shareUrl || typeof navigator.share !== "function") return;
    try {
      await navigator.share({
        title: title || "Aivis Chat",
        text: "Check out this conversation on Aivis",
        url: shareUrl,
      });
    } catch {}
  };

  const buildMarkdown = () => {
    const header = `# ${title || "Aivis Chat"}\n_Model: ${modelName || "Aivis"}_\n\n---\n\n`;
    const body = messages
      .map(
        (m) =>
          `### ${m.role === "user" ? "You" : m.modelName || modelName || "Aivis"}\n\n${m.content}`
      )
      .join("\n\n---\n\n");
    return header + body;
  };

  const handleExportMarkdown = () => {
    const md = buildMarkdown();
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(title || "aivis-chat").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.md`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Exported as Markdown");
  };

  const handleCopyText = async () => {
    const txt = messages
      .map((m) => `${m.role === "user" ? "You" : "Aivis"}:\n${m.content}`)
      .join("\n\n");
    try {
      await navigator.clipboard.writeText(txt);
      showToast("Chat copied as text");
    } catch {}
  };

  const handleExportPdf = () => {
    const printWin = window.open("", "_blank", "width=840,height=720");
    if (!printWin) return;
    const escapeHtml = (s: string) =>
      s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/\n/g, "<br/>");
    const rows = messages
      .map(
        (m) => `
      <div style="margin-bottom:18px;padding:12px 16px;border-radius:10px;background:${
        m.role === "user" ? "#f1f5f9" : "#ffffff"
      };border:1px solid #e2e8f0;">
        <div style="font-size:11px;font-weight:600;color:#64748b;margin-bottom:6px;">
          ${m.role === "user" ? "You" : escapeHtml(m.modelName || modelName || "Aivis")}
        </div>
        <div style="font-size:14px;line-height:1.6;color:#0f172a;">${escapeHtml(m.content)}</div>
      </div>`
      )
      .join("");
    printWin.document.write(`<!doctype html><html><head><title>${escapeHtml(
      title || "Aivis Chat"
    )}</title></head><body style="font-family:system-ui,-apple-system,sans-serif;max-width:740px;margin:32px auto;padding:0 16px;">
      <h1 style="font-size:20px;margin-bottom:4px;">${escapeHtml(title || "Aivis Chat")}</h1>
      <p style="font-size:12px;color:#64748b;margin-bottom:24px;">Model: ${escapeHtml(
        modelName || "Aivis"
      )}</p>
      ${rows}
    </body></html>`);
    printWin.document.close();
    printWin.focus();
    setTimeout(() => printWin.print(), 250);
  };

  const encodedUrl = encodeURIComponent(shareUrl);
  const encodedText = encodeURIComponent(`Check out this Aivis chat: ${title || "Aivis Chat"}`);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      onClick={onClose}
    >
      <div
        ref={modalRef}
        className="relative w-full max-w-md rounded-[var(--radius-lg)] bg-[var(--surface)] border border-[var(--border)] shadow-2xl p-6 space-y-5 animate-in zoom-in-95 fade-in duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between">
          <h2
            id="share-modal-title"
            className="text-base font-semibold text-[var(--text)]"
          >
            Share chat
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share modal"
            className="rounded-[var(--radius-sm)] p-1.5 text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Read-only link + Copy link */}
        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            value={creating ? "Creating share link..." : shareUrl}
            aria-label="Share link"
            className="flex-1 min-w-0 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs font-mono text-[var(--text)] outline-none"
          />
          <button
            type="button"
            disabled={!shareUrl || creating}
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 shrink-0 rounded-[var(--radius-sm)] bg-[var(--signal)] text-[var(--signal-ink)] px-3 py-2 text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
          >
            {copiedLink ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>Copy link</span>
              </>
            )}
          </button>
        </div>

        {/* Privacy options */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-[var(--muted)]">Who can view</p>
          <div className="grid grid-cols-2 gap-2">
            <label
              className={`flex items-center gap-2 rounded-[var(--radius-sm)] border px-3 py-2 text-xs cursor-pointer transition-colors ${
                privacy === "only_me"
                  ? "border-[var(--signal)] bg-[var(--surface-2)] text-[var(--text)]"
                  : "border-[var(--border)] text-[var(--muted)] hover:bg-[var(--surface-2)]"
              }`}
            >
              <input
                type="radio"
                name="share-privacy"
                value="only_me"
                checked={privacy === "only_me"}
                onChange={() => handlePrivacyChange("only_me")}
                className="sr-only"
              />
              <Lock className="h-3.5 w-3.5 shrink-0" />
              <span>Only me</span>
            </label>

            <label
              className={`flex items-center gap-2 rounded-[var(--radius-sm)] border px-3 py-2 text-xs cursor-pointer transition-colors ${
                privacy === "anyone"
                  ? "border-[var(--signal)] bg-[var(--surface-2)] text-[var(--text)]"
                  : "border-[var(--border)] text-[var(--muted)] hover:bg-[var(--surface-2)]"
              }`}
            >
              <input
                type="radio"
                name="share-privacy"
                value="anyone"
                checked={privacy === "anyone"}
                onChange={() => handlePrivacyChange("anyone")}
                className="sr-only"
              />
              <Globe className="h-3.5 w-3.5 shrink-0" />
              <span>Anyone with the link</span>
            </label>
          </div>
        </div>

        {/* Quick share buttons */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-[var(--muted)]">Quick share</p>
          <div className="flex flex-wrap gap-2">
            <a
              href={`https://wa.me/?text=${encodedText}%20${encodedUrl}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors"
            >
              WhatsApp
            </a>
            <a
              href={`https://twitter.com/intent/tweet?text=${encodedText}&url=${encodedUrl}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors"
            >
              X (Twitter)
            </a>
            <a
              href={`mailto:?subject=${encodedText}&body=${encodedUrl}`}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors"
            >
              <Mail className="h-3.5 w-3.5" />
              <span>Email</span>
            </a>
            <a
              href={`https://www.linkedin.com/sharing/share-offsite/?url=${encodedUrl}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors"
            >
              LinkedIn
            </a>
            {typeof navigator !== "undefined" && typeof navigator.share === "function" && (
              <button
                type="button"
                onClick={handleNativeShare}
                className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
                <span>Share…</span>
              </button>
            )}
          </div>
        </div>

        {/* Extra actions */}
        <div className="pt-2 border-t border-[var(--border)] flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportMarkdown}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] px-2.5 py-1.5 text-xs text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Export as Markdown</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] px-2.5 py-1.5 text-xs text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>Export as PDF</span>
          </button>
          <button
            type="button"
            onClick={handleCopyText}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] px-2.5 py-1.5 text-xs text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
          >
            <ClipboardCopy className="h-3.5 w-3.5" />
            <span>Copy chat as text</span>
          </button>
        </div>

        {/* Toast */}
        {toast && (
          <div
            role="status"
            className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-[var(--text)] text-[var(--bg)] px-3 py-1 text-[11px] font-medium shadow-lg"
          >
            {toast}
          </div>
        )}
      </div>
    </div>
  );
}

export default ShareModal;
