import React, { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { getLocalSharedChat, type SharedChatSnapshot } from "./ShareModal";
import { MarkdownContent } from "./MarkdownContent";

export interface SharedChatPageProps {
  shareId: string;
}

export function SharedChatPage({ shareId }: SharedChatPageProps) {
  const [snapshot, setSnapshot] = useState<SharedChatSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/share/${shareId}`);
        if (res.ok) {
          const data = await res.json();
          if (!cancelled && data?.snapshot) {
            setSnapshot(data.snapshot);
            setLoading(false);
            return;
          }
        }
      } catch {}

      const local = getLocalSharedChat(shareId);
      if (!cancelled) {
        if (local) {
          setSnapshot(local);
        } else {
          setNotFound(true);
        }
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [shareId]);

  const handleStartOwnChat = () => {
    window.location.href = "/";
  };

  return (
    <div className="min-h-screen w-full bg-[var(--bg)] text-[var(--text)] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 border-b border-[var(--border)] bg-[var(--bg)]/90 backdrop-blur-md">
        <div className="mx-auto max-w-[760px] px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            {/* Aivis 3-node logo */}
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="text-[var(--signal)] shrink-0"
            >
              <line x1="12" y1="5" x2="6" y2="17" stroke="currentColor" strokeWidth="1.75" />
              <line x1="12" y1="5" x2="18" y2="17" stroke="currentColor" strokeWidth="1.75" />
              <circle cx="12" cy="5" r="2.5" fill="currentColor" />
              <circle cx="6" cy="17" r="2.5" fill="currentColor" />
              <circle cx="18" cy="17" r="2.5" fill="currentColor" />
            </svg>
            <span className="font-semibold tracking-tight text-base">Aivis</span>
            {snapshot?.modelName && (
              <span className="ml-2 rounded-full border border-[var(--border)] bg-[var(--surface-2)] px-2.5 py-0.5 text-[11px] font-mono text-[var(--muted)]">
                {snapshot.modelName}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={handleStartOwnChat}
            className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--signal)] text-[var(--signal-ink)] px-3 py-1.5 text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer"
          >
            <span>Start your own chat</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 mx-auto w-full max-w-[720px] px-4 py-8">
        {loading ? (
          <div className="py-20 text-center text-sm text-[var(--muted)]">
            Loading shared chat…
          </div>
        ) : notFound || !snapshot ? (
          <div className="py-20 text-center space-y-4">
            <h1 className="text-xl font-semibold">Shared chat not found</h1>
            <p className="text-sm text-[var(--muted)]">
              This link may have expired or been removed.
            </p>
            <button
              type="button"
              onClick={handleStartOwnChat}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--signal)] text-[var(--signal-ink)] px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              <span>Start your own chat</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="border-b border-[var(--border)] pb-4">
              <h1 className="text-xl font-semibold tracking-tight">{snapshot.title}</h1>
              <p className="mt-1 text-xs text-[var(--muted)]">
                Shared via Aivis · {new Date(snapshot.createdAt).toLocaleDateString()}
              </p>
            </div>

            <div className="space-y-5">
              {snapshot.messages.map((msg, idx) =>
                msg.role === "user" ? (
                  <div key={idx} className="flex justify-end">
                    <div className="max-w-[85%] rounded-[10px] bg-[var(--surface-2)] px-4 py-2.5 text-[15px] leading-relaxed text-[var(--text)]">
                      {msg.content}
                    </div>
                  </div>
                ) : (
                  <div
                    key={idx}
                    className="border-l-2 border-[var(--signal)] pl-4 space-y-1.5"
                  >
                    <MarkdownContent content={msg.content} />
                    <div className="text-[11px] font-mono text-[var(--muted)]">
                      {msg.modelName || snapshot.modelName}
                    </div>
                  </div>
                )
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default SharedChatPage;
