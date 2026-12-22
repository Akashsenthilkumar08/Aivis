"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  SquarePen,
  Film,
  Compass,
  Code2,
  Search,
  PanelLeftClose,
  X,
  Lock,
  MoreHorizontal,
  Pin,
  Pencil,
  Trash2,
  Check,
  Image as ImageIcon,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { ChatSession } from "../../../types/chat";

import { ImagesGalleryModal } from "../../chat/ImagesGalleryModal";
import { AgnesVideoGeneratorModal } from "../../chat/AgnesVideoGeneratorModal";
import { VideoLockedModal } from "../../chat/VideoLockedModal";
import { ThemeToggle } from "@/components/application/theme/theme-toggle";
import { AivisLogo } from "../../ui/aivis-logo";

export type DashboardNavKey = string;

export interface DashboardNavItem {
  key: DashboardNavKey;
  label: string;
}

export const DASHBOARD_NAV: DashboardNavItem[] = [
  { key: "ai-chat", label: "New chat" },
  { key: "home", label: "Explore" },
];

interface NavItemProps {
  icon: React.ReactNode;
  label: string;
  active?: boolean;
  disabled?: boolean;
  disabledHint?: string;
  trailing?: React.ReactNode;
  onClick?: () => void;
  title?: string;
}

export const NavItem: React.FC<NavItemProps> = ({
  icon,
  label,
  active = false,
  disabled = false,
  trailing,
  onClick,
  title,
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled && !onClick}
      aria-current={active ? "page" : undefined}
      title={title || label}
      className={`relative flex h-10 w-full items-center justify-between gap-2.5 rounded-[8px] px-2.5 text-[14px] transition-colors duration-150 ${
        disabled
          ? "opacity-50 cursor-not-allowed text-[var(--muted)] hover:bg-[var(--surface)]/40"
          : active
          ? "text-[var(--text)] font-medium cursor-pointer before:absolute before:left-0 before:top-2 before:bottom-2 before:w-[2px] before:rounded-full before:bg-[var(--signal)]"
          : "text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--text)] cursor-pointer"
      }`}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        <span className="shrink-0">{icon}</span>
        <span className="truncate">{label}</span>
      </span>
      {trailing && <span className="shrink-0">{trailing}</span>}
    </button>
  );
};

export interface DashboardSidebarProps {
  mobile?: boolean;
  onClose?: () => void;
  onCollapse?: () => void;
  selected?: DashboardNavKey;
  onSelect?: (key: string) => void;
  sessions?: ChatSession[];
  activeSessionId?: string;
  onSelectSession?: (id: string) => void;
  onNewSession?: () => void;
  newSessionDisabled?: boolean;
  onDeleteSession?: (id: string) => void;
  user?: { name: string; email: string } | null;
  onLogout?: () => void;
  onPinSession?: (id: string) => void;
  onRenameSession?: (id: string, newTitle: string) => void;
  className?: string;
}

export function DashboardSidebar({
  mobile = false,
  onClose,
  onCollapse,
  selected = "ai-chat",
  onSelect,
  sessions,
  activeSessionId,
  onSelectSession,
  onNewSession,
  newSessionDisabled = false,
  onDeleteSession,
  onPinSession,
  onRenameSession,
  user,
  onLogout,
  className = "",
}: DashboardSidebarProps = {}) {

  const [imagesGalleryOpen, setImagesGalleryOpen] = useState(false);
  const [videoModalOpen, setVideoModalOpen] = useState(false);
  const [videoLockedOpen, setVideoLockedOpen] = useState(false);
  const [searchActive, setSearchActive] = useState(false);
  const [query, setQuery] = useState("");
  const [openMenuSessionId, setOpenMenuSessionId] = useState<string | null>(null);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState("");

  const searchInputRef = useRef<HTMLInputElement>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  const activateSearch = useCallback(() => {
    setSearchActive(true);
    window.requestAnimationFrame(() => searchInputRef.current?.focus());
  }, []);

  const deactivateSearch = useCallback(() => {
    setQuery("");
    setSearchActive(false);
  }, []);

  useEffect(() => {
    const onOutsideClick = (event: MouseEvent) => {
      if (
        openMenuSessionId &&
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target as Node)
      ) {
        setOpenMenuSessionId(null);
      }
    };
    document.addEventListener("mousedown", onOutsideClick);
    return () => document.removeEventListener("mousedown", onOutsideClick);
  }, [openMenuSessionId]);

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "l" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        activateSearch();
      }
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, [activateSearch]);

  const normalizedQuery = query.trim().toLowerCase();
  const sortedSessions = [...(sessions || [])]
    .filter((s) =>
      normalizedQuery ? (s.title || "New Chat").toLowerCase().includes(normalizedQuery) : true
    )
    .sort((a, b) => {
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      return (b.updatedAt || 0) - (a.updatedAt || 0);
    });

  return (
    <aside
      aria-label="Sidebar navigation"
      className={`flex h-full w-[260px] flex-col border-r border-[var(--border)] bg-[var(--sidebar)] text-[var(--text)] select-none ${className}`}
    >
      {/* Top Header: Aivis mark + search & collapse */}
      <div className="flex h-12 shrink-0 items-center justify-between px-3">
        <div className="px-1.5">
          <AivisLogo size={18} />
        </div>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => (searchActive ? deactivateSearch() : activateSearch())}
            aria-label="Search chats"
            title="Search chats (Ctrl+L)"
            className={`flex size-8 items-center justify-center rounded-[var(--radius-sm)] transition-colors duration-150 cursor-pointer ${
              searchActive
                ? "bg-[var(--surface)] text-[var(--text)]"
                : "text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
            }`}
          >
            <Search className="size-4" aria-hidden="true" />
          </button>

          {mobile ? (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sidebar"
              title="Close sidebar"
              className="flex size-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--text)] transition-colors duration-150 cursor-pointer"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onCollapse}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="flex size-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--text)] transition-colors duration-150 cursor-pointer"
            >
              <PanelLeftClose className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Inline Search Field */}
      {searchActive && (
        <div className="px-3 pb-2">
          <div className="input-box flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5">
            <Search className="size-3.5 text-[var(--muted)] shrink-0" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") deactivateSearch();
              }}
              placeholder="Search recents..."
              aria-label="Filter recent chats"
              className="sidebar-search-input w-full bg-transparent text-[13px] text-[var(--text)] placeholder:text-[var(--muted)] border-0 outline-none shadow-none"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Primary Nav */}
      <nav aria-label="Primary" className="flex flex-col gap-0.5 px-2.5 pb-3">
        <NavItem
          icon={<SquarePen className="size-4" strokeWidth={1.75} aria-hidden="true" />}
          label="New chat"
          disabled={newSessionDisabled}
          onClick={onNewSession}
          title="Start a new chat"
        />
        <NavItem
          icon={<Compass className="size-4" strokeWidth={1.75} aria-hidden="true" />}
          label="Explore"
          active={selected === "home"}
          onClick={() => onSelect?.("home")}
        />
        <NavItem
          icon={<ShieldCheck className="size-4" strokeWidth={1.75} aria-hidden="true" />}
          label="Accounts"
          active={selected === "accounts"}
          onClick={() => onSelect?.("accounts")}
          title="Account management & agent activity"
        />
        <NavItem
          icon={<Sparkles className="size-4" strokeWidth={1.75} aria-hidden="true" />}
          label="Super-Agent"
          active={selected === "super-agent"}
          onClick={() => onSelect?.("super-agent")}
          title="25-Specialist Gemini Super-Agent"
        />
      </nav>

      {/* Scrollable Sections: PROJECTS & RECENTS */}
      <div className="flex-1 min-h-0 overflow-y-auto px-2.5 space-y-5">
        {/* PROJECTS */}
        <section aria-label="Projects">
          <div className="px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--muted)]">
            Projects
          </div>
          <p className="px-2.5 py-1 text-[13px] text-[var(--muted)]">
            No projects yet
          </p>
        </section>

        {/* RECENTS */}
        <section aria-label="Recent chats" ref={menuContainerRef}>
          <div className="px-2.5 pb-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--muted)]">
            Recents
          </div>

          {sortedSessions.length === 0 ? (
            <p className="px-2.5 py-1 text-[13px] text-[var(--muted)]">
              {normalizedQuery ? "No matching chats" : "No recent chats"}
            </p>
          ) : (
            <div className="flex flex-col gap-0.5">
              {sortedSessions.map((session) => {
                const isActive = session.id === activeSessionId && selected === "ai-chat";
                const isEditing = editingSessionId === session.id;
                const isMenuOpen = openMenuSessionId === session.id;

                if (isEditing) {
                  return (
                    <div
                      key={session.id}
                      onClick={(e) => e.stopPropagation()}
                      className="flex h-9 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-strong)] bg-[var(--surface)] px-2"
                    >
                      <input
                        type="text"
                        autoFocus
                        value={editingTitle}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            onRenameSession?.(session.id, editingTitle);
                            setEditingSessionId(null);
                          } else if (e.key === "Escape") {
                            setEditingSessionId(null);
                          }
                        }}
                        aria-label="Rename chat"
                        className="min-w-0 flex-1 bg-transparent text-[13px] text-[var(--text)] outline-none"
                      />
                      <button
                        type="button"
                        aria-label="Save chat name"
                        title="Save"
                        onClick={() => {
                          onRenameSession?.(session.id, editingTitle);
                          setEditingSessionId(null);
                        }}
                        className="flex size-6 items-center justify-center rounded text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                      >
                        <Check className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Cancel rename"
                        title="Cancel"
                        onClick={() => setEditingSessionId(null)}
                        className="flex size-6 items-center justify-center rounded text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  );
                }

                return (
                  <div key={session.id} className="group relative flex items-center">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenuSessionId(null);
                        onSelectSession?.(session.id);
                      }}
                      title={session.title || "New Chat"}
                      className={`flex h-9 w-full items-center gap-1.5 rounded-[var(--radius-sm)] pl-2.5 pr-8 text-left text-[14px] transition-colors duration-150 cursor-pointer ${
                        isActive
                          ? "bg-[var(--surface)] text-[var(--text)] font-medium"
                          : "text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
                      }`}
                    >
                      {session.isPinned && (
                        <Pin
                          className="size-3 shrink-0 text-[var(--accent)]"
                          aria-label="Pinned"
                        />
                      )}
                      <span className="truncate flex-1">
                        {session.title || "New Chat"}
                      </span>
                    </button>

                    <button
                      type="button"
                      aria-label={`Options for ${session.title || "New Chat"}`}
                      title="Chat options"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenMenuSessionId(isMenuOpen ? null : session.id);
                      }}
                      className={`absolute right-1 flex size-7 items-center justify-center rounded-[6px] text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] transition-opacity duration-150 cursor-pointer ${
                        isMenuOpen ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus:opacity-100"
                      }`}
                    >
                      <MoreHorizontal className="size-4" />
                    </button>

                    {isMenuOpen && (
                      <div
                        role="menu"
                        className="absolute right-0 top-9 z-40 w-36 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-1 shadow-[var(--shadow-popover)]"
                      >
                        {onPinSession && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={(e) => {
                              e.stopPropagation();
                              onPinSession(session.id);
                              setOpenMenuSessionId(null);
                            }}
                            className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[13px] text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                          >
                            <Pin className="size-3.5 text-[var(--muted)]" />
                            <span>{session.isPinned ? "Unpin" : "Pin"}</span>
                          </button>
                        )}
                        {onRenameSession && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingSessionId(session.id);
                              setEditingTitle(session.title || "New Chat");
                              setOpenMenuSessionId(null);
                            }}
                            className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[13px] text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                          >
                            <Pencil className="size-3.5 text-[var(--muted)]" />
                            <span>Rename</span>
                          </button>
                        )}
                        {onDeleteSession && (
                          <button
                            type="button"
                            role="menuitem"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteSession(session.id);
                              setOpenMenuSessionId(null);
                            }}
                            className="flex w-full items-center gap-2 rounded-[6px] px-2.5 py-1.5 text-[13px] text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                          >
                            <Trash2 className="size-3.5 text-[var(--muted)]" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Bottom: Theme Toggle + User Row */}
      <div className="shrink-0 border-t border-[var(--border)] p-2.5 space-y-2">
        <ThemeToggle />

        <div className="flex items-center justify-between gap-2 rounded-[var(--radius-sm)] px-1.5 py-1.5">
          <div
            className="flex min-w-0 items-center gap-2.5 text-left"
            title={user?.email ? `${user.name} (${user.email})` : "Account"}
          >
            <div className="flex size-7 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] border border-[var(--border)] text-[11px] font-semibold text-[var(--text)]">
              {(user?.name || "U")
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((part) => part[0]?.toUpperCase() || "")
                .join("") || "U"}
            </div>
            <div className="min-w-0 flex flex-col leading-tight">
              <span className="truncate text-[13px] font-medium text-[var(--text)]">
                {user?.name || "Guest"}
              </span>
              <span className="text-[11px] text-[var(--muted)]">Free</span>
            </div>
          </div>

          {onLogout ? (
            <button
              type="button"
              onClick={onLogout}
              className="shrink-0 rounded-[var(--radius-sm)] border border-[var(--border)] px-2.5 py-1 text-[12px] font-medium text-[var(--text)] hover:bg-[var(--surface)] transition-colors duration-150 cursor-pointer"
              title="Sign out"
            >
              Sign out
            </button>
          ) : (
            <button
              type="button"
              className="shrink-0 rounded-[var(--radius-sm)] border border-[var(--border)] px-2.5 py-1 text-[12px] font-medium text-[var(--text)] hover:bg-[var(--surface)] transition-colors duration-150 cursor-pointer"
            >
              Upgrade
            </button>
          )}
        </div>
      </div>

      {/* Modals */}
      <ImagesGalleryModal
        isOpen={imagesGalleryOpen}
        onClose={() => setImagesGalleryOpen(false)}
      />
      <AgnesVideoGeneratorModal
        isOpen={videoModalOpen}
        onClose={() => setVideoModalOpen(false)}
      />
      <VideoLockedModal
        isOpen={videoLockedOpen}
        onClose={() => setVideoLockedOpen(false)}
      />
    </aside>
  );
}
