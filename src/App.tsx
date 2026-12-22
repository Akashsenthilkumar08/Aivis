import React, { useState, useEffect, useRef, useCallback } from "react";
import { DashboardSidebar, DASHBOARD_NAV } from "@/components/application/dashboard/dashboard-sidebar";
import { MultiAgentChat } from "@/components/application/multi-agent-chat/multi-agent-chat";
import { ChatSession } from "./types/chat";
import {
  RiChatAiLine,
  RiCpuLine,
  RiSparklingLine,
  RiShieldCheckLine,
  RiKanbanView2,
  RiArrowRightLine,
  RiCheckboxCircleLine,
  RiTimeLine,
  RiCodeSSlashLine,
  RiTeamLine,
} from "@remixicon/react";
import { BorderBeam } from "border-beam";
import { BorderBeamShowcase } from "@/components/application/beam/border-beam-showcase";
import { VoiceBeamShowcase } from "@/components/application/beam/voice-beam-showcase";
import { WebSearchShowcase } from "@/components/application/web-search/web-search-showcase";
import { OnlineIDEWorkbench } from "./components/ide/OnlineIDEWorkbench";
import { InternetKingPreview } from "./live/InternetKingPreview";
import { initTheme } from "@/components/application/theme/theme-toggle";
import { Menu, PanelLeftOpen } from "lucide-react";
import { LoginPage, type AuthUser } from "./components/auth/LoginPage";
import { SignUpPage } from "./components/auth/SignUpPage";
import { SharedChatPage } from "./components/chat/SharedChatPage";
import { AccountManagementPage } from "./components/accounts/AccountManagementPage";
import { SuperAgentPage } from "./components/accounts/SuperAgentPage";
import {
  getStoredUser,
  signOutCurrentUser,
  clearLocalAuthState,
  getActiveAuthToken,
} from "./lib/authService";
import { supabase, isSupabaseFrontendConfigured } from "./lib/supabase";
import {
  fetchConversations,
  createConversation,
  deleteConversation,
  renameConversation,
  fetchConversationWithMessages,
} from "./lib/conversationsService";
import { fetchConversationImages } from "./lib/visionService";

const INITIAL_STARTER_SESSIONS: ChatSession[] = [];

export function Example() {
  if (typeof window !== "undefined" && window.location.search.includes("preview=internet-king")) {
    return <InternetKingPreview />;
  }
  if (typeof window !== "undefined" && window.location.pathname.startsWith("/share/")) {
    const shareId = window.location.pathname.replace(/^\/share\//, "").split("/")[0];
    if (shareId) return <SharedChatPage shareId={shareId} />;
  }
  const [selectedNav, setSelectedNav] = useState("ai-chat");
  const [ideInitialCode, setIdeInitialCode] = useState<string | undefined>(undefined);
  const [ideInitialLanguage, setIdeInitialLanguage] = useState<string>("python");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [authView, setAuthView] = useState<"login" | "signup">("login");
  const [user, setUser] = useState<AuthUser | null>(() => getStoredUser());
  const [sessions, setSessions] = useState<ChatSession[]>(INITIAL_STARTER_SESSIONS);
  const [activeSessionId, setActiveSessionId] = useState<string>("");

  const handleLogin = useCallback((loggedInUser: AuthUser, _rememberMe: boolean) => {
    // Immediately clear any previous user's in-memory chat state before switching accounts
    setSessions([]);
    setActiveSessionId("");
    setUser(loggedInUser);
  }, []);

  const handleLogout = useCallback(async () => {
    // Wipe in-memory chat state synchronously so old messages never linger
    setSessions([]);
    setActiveSessionId("");
    setUser(null);
    await signOutCurrentUser();
  }, []);

  // Keep React auth state synced with Supabase Auth (handles Google OAuth redirects & token refreshes)
  // IMPORTANT: Never wipe a valid local/social JWT session just because Supabase fires INITIAL_SESSION with null.
  useEffect(() => {
    if (!isSupabaseFrontendConfigured || !supabase) return;
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        setSessions([]);
        setActiveSessionId("");
        setUser(null);
        clearLocalAuthState();
        return;
      }
      if (!session?.user) {
        // Preserve existing stored user/JWT session across refreshes (e.g. Firebase social login)
        return;
      }
      const nextUser: AuthUser = {
        id: session.user.id,
        email: session.user.email || "",
        name:
          (session.user.user_metadata?.name as string) ||
          (session.user.user_metadata?.full_name as string) ||
          session.user.email?.split("@")[0] ||
          "User",
      };
      try {
        localStorage.setItem("aivis_user", JSON.stringify(nextUser));
        if (session.access_token) {
          localStorage.setItem("aivis_auth_token", session.access_token);
        }
      } catch {}
      setUser((prev) => {
        if (prev?.id !== nextUser.id) {
          setSessions([]);
          setActiveSessionId("");
        }
        return nextUser;
      });
    });
    return () => {
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    initTheme();
  }, []);

  // Listen for 'nexus:open-ide' custom event from chat code blocks
  useEffect(() => {
    const handleOpenIde = (e: any) => {
      if (e.detail?.code) {
        setIdeInitialCode(e.detail.code);
      }
      if (e.detail?.language) {
        setIdeInitialLanguage(e.detail.language);
      }
      setSelectedNav("online-ide");
    };

    window.addEventListener("nexus:open-ide", handleOpenIde);
    return () => window.removeEventListener("nexus:open-ide", handleOpenIde);
  }, []);

  // Fetch strictly user-isolated conversations from backend whenever the authenticated user changes
  useEffect(() => {
    if (!user?.id && !user?.email) {
      setSessions([]);
      setActiveSessionId("");
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const token = await getActiveAuthToken();
        if (!token) {
          // Stale cached user with no auth token -> force clean re-login
          if (!cancelled) {
            clearLocalAuthState();
            setSessions([]);
            setActiveSessionId("");
            setUser(null);
          }
          return;
        }
        const rows = await fetchConversations();
        if (cancelled) return;
        const mapped: ChatSession[] = rows.map((c) => ({
          id: c.id,
          title: c.title,
          messages: [],
          createdAt: new Date(c.created_at).getTime(),
          updatedAt: new Date(c.updated_at).getTime(),
          mode: "direct",
          activeAgentId: "ai",
          selectedAgentIds: ["ai"],
        }));
        setSessions(mapped);
        setActiveSessionId(mapped[0]?.id || "");
      } catch (err: any) {
        const msg = String(err?.message || "");
        if (/authentication required|invalid|expired|401|sign in/i.test(msg)) {
          if (!cancelled) {
            clearLocalAuthState();
            setSessions([]);
            setActiveSessionId("");
            setUser(null);
          }
          return;
        }
        console.warn("[Auth] Could not load user conversations:", err);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user?.id, user?.email]);

  // Lazy-load messages for the selected conversation from the isolated backend endpoint
  useEffect(() => {
    if (!user?.id || !activeSessionId) return;
    let cancelled = false;
    (async () => {
      try {
        const token = await getActiveAuthToken();
        if (!token || cancelled) return;
        const [{ messages }, convImages] = await Promise.all([
          fetchConversationWithMessages(activeSessionId),
          fetchConversationImages(activeSessionId),
        ]);
        if (cancelled) return;
        const imagesByMessage = new Map<string, Array<{ id: string; url: string; name: string; mimeType: string }>>();
        for (const img of convImages) {
          if (!img.message_id) continue;
          const list = imagesByMessage.get(img.message_id) || [];
          list.push({
            id: img.id,
            url: img.dataUrl || img.url,
            name: img.filename,
            mimeType: img.mime_type,
          });
          imagesByMessage.set(img.message_id, list);
        }
        setSessions((prev) =>
          prev.map((s) =>
            s.id === activeSessionId
              ? {
                  ...s,
                  messages: messages.map((m) => ({
                    id: m.id,
                    role: m.role === "assistant" ? "agent" : "user",
                    content: m.content,
                    images: m.role === "user" ? imagesByMessage.get(m.id) : undefined,
                    timestamp: new Date(m.created_at).getTime(),
                    agentId: m.role === "assistant" ? "ai" : undefined,
                    agentName: m.role === "assistant" ? "AI Assistant" : undefined,
                  })),
                }
              : s
          )
        );
      } catch {
        // Ignore if conversation is local-only or still being created
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id, activeSessionId]);

  // ── New-Chat guard ────────────────────────────────────────────────────────
  const isCreatingSession = useRef(false);
  const [newSessionBusy, setNewSessionBusy] = useState(false);

  const handleNewSession = useCallback(async () => {
    if (isCreatingSession.current) return;

    const active = sessions.find((s) => s.id === activeSessionId);
    const hasUserMessages = active?.messages?.some((m) => m.role === "user");
    if (active && !hasUserMessages) {
      setSelectedNav("ai-chat");
      return;
    }

    isCreatingSession.current = true;
    setNewSessionBusy(true);

    try {
      const created = await createConversation("New Chat");
      const newSession: ChatSession = {
        id: created.id,
        title: created.title,
        messages: [],
        createdAt: new Date(created.created_at).getTime(),
        updatedAt: new Date(created.updated_at).getTime(),
        mode: "direct",
        activeAgentId: "ai",
        selectedAgentIds: ["ai"],
      };
      setSessions((prev) => [newSession, ...prev]);
      setActiveSessionId(newSession.id);
      setSelectedNav("ai-chat");
    } catch (err) {
      console.error("[Conversations] Failed to create conversation:", err);
    } finally {
      setTimeout(() => {
        isCreatingSession.current = false;
        setNewSessionBusy(false);
      }, 400);
    }
  }, [sessions, activeSessionId]);

  if (!user) {
    return authView === "signup" ? (
      <SignUpPage
        onSwitchToLogin={() => setAuthView("login")}
        onSocialSignUp={(socialUser) => handleLogin(socialUser, true)}
      />
    ) : (
      <LoginPage
        onLogin={handleLogin}
        onSwitchToSignUp={() => setAuthView("signup")}
      />
    );
  }

  const handleDeleteSession = async (id: string) => {
    try {
      await deleteConversation(id);
    } catch (err) {
      console.warn("[Conversations] Delete failed:", err);
    }
    setSessions((prev) => {
      const filtered = prev.filter((s) => s.id !== id);
      if (activeSessionId === id) {
        setActiveSessionId(filtered[0]?.id || "");
      }
      return filtered;
    });
  };

  const handlePinSession = (id: string) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, isPinned: !s.isPinned } : s))
    );
  };

  const handleRenameSession = async (id: string, newTitle: string) => {
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    setSessions((prev) =>
      prev.map((s) => (s.id === id ? { ...s, title: trimmed } : s))
    );
    try {
      await renameConversation(id, trimmed);
    } catch (err) {
      console.warn("[Conversations] Rename failed:", err);
    }
  };

  return (
    <div className="flex h-dvh w-screen overflow-hidden bg-[var(--bg)] text-[var(--text)]">
      {/* Desktop Flat Sidebar (260px -> 0px animated, 200ms ease) */}
      <div
        className={`hidden md:block h-full shrink-0 overflow-hidden transition-[width] duration-200 ease-in-out ${
          sidebarCollapsed ? "w-0" : "w-[260px]"
        }`}
      >
        <div className="h-full w-[260px]">
          <DashboardSidebar
            selected={selectedNav}
            onSelect={(key) => setSelectedNav(key)}
            sessions={sessions}
            activeSessionId={activeSessionId}
            onSelectSession={(id) => {
              setActiveSessionId(id);
              setSelectedNav("ai-chat");
            }}
            onNewSession={handleNewSession}
            newSessionDisabled={newSessionBusy}
            onDeleteSession={handleDeleteSession}
            onPinSession={handlePinSession}
            onRenameSession={handleRenameSession}
            onCollapse={() => setSidebarCollapsed(true)}
            user={user}
            onLogout={handleLogout}
          />
        </div>
      </div>

      {/* Mobile Overlay Drawer (< 768px) */}
      {mobileSidebarOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/50 transition-opacity duration-200"
            onClick={() => setMobileSidebarOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 h-full w-[260px] max-w-[82vw] animate-in slide-in-from-left duration-200">
            <DashboardSidebar
              mobile
              onClose={() => setMobileSidebarOpen(false)}
              selected={selectedNav}
              user={user}
              onLogout={handleLogout}
              onSelect={(key) => {
                setSelectedNav(key);
                setMobileSidebarOpen(false);
              }}
              sessions={sessions}
              activeSessionId={activeSessionId}
              onSelectSession={(id) => {
                setActiveSessionId(id);
                setSelectedNav("ai-chat");
                setMobileSidebarOpen(false);
              }}
              onNewSession={() => {
                handleNewSession();
                setMobileSidebarOpen(false);
              }}
              newSessionDisabled={newSessionBusy}
              onDeleteSession={handleDeleteSession}
              onPinSession={handlePinSession}
              onRenameSession={handleRenameSession}
            />
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 h-full overflow-hidden bg-[var(--bg)] flex flex-col relative">
        {/* Mobile Header (< 768px) */}
        <header className="flex md:hidden items-center justify-between px-4 h-12 shrink-0 border-b border-[var(--border)] bg-[var(--bg)]">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open sidebar"
              title="Open sidebar"
              className="flex size-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface)] transition-colors duration-150 cursor-pointer"
            >
              <Menu className="size-4" />
            </button>
            <span className="text-[15px] font-medium text-[var(--text)] tracking-tight">
              Aivis
            </span>
          </div>
        </header>

        {/* Desktop Re-expand Sidebar Button (only when collapsed) */}
        {sidebarCollapsed && (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(false)}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="hidden md:flex fixed top-3 left-3 z-30 size-8 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--border-strong)] transition-colors duration-150 cursor-pointer"
          >
            <PanelLeftOpen className="size-4" />
          </button>
        )}
        {selectedNav === "ai-chat" && (
          <MultiAgentChat
            key={user.id || user.email}
            sessions={sessions}
            setSessions={setSessions}
            activeSessionId={activeSessionId}
            setActiveSessionId={setActiveSessionId}
            onNewSession={handleNewSession}
            user={user}
          />
        )}

        {selectedNav === "accounts" && <AccountManagementPage />}

        {selectedNav === "super-agent" && <SuperAgentPage />}

        {selectedNav === "online-ide" && (
          <div className="flex-1 w-full h-full overflow-hidden">
            <OnlineIDEWorkbench
              initialLanguage={ideInitialLanguage}
              initialCode={ideInitialCode}
              onSendToChat={(prompt: string) => {
                setSelectedNav("ai-chat");
              }}
              onClose={() => setSelectedNav("ai-chat")}
            />
          </div>
        )}

        {selectedNav === "home" && (
          <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6 max-w-6xl mx-auto w-full">
            {/* Header banner */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-800">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-indigo-400 uppercase tracking-wider mb-1">
                  <RiSparklingLine className="size-4" /> AI Chat Studio
                </div>
                <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                  AI Chat Workspace
                </h1>
                <p className="text-sm text-slate-400 mt-1">
                  Direct AI conversations, code generation, and intelligent problem solving.
                </p>
              </div>

              <button
                onClick={() => setSelectedNav("ai-chat")}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500 shadow-md shadow-indigo-600/30 transition-all cursor-pointer shrink-0"
              >
                <RiChatAiLine className="size-4" />
                <span>Launch AI Chat</span>
                <RiArrowRightLine className="size-4" />
              </button>
            </div>

            {/* Quick Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-medium">AI Engine</span>
                  <RiCpuLine className="size-4 text-emerald-400" />
                </div>
                <div className="text-2xl font-bold text-white">Live Intelligence</div>
                <div className="text-[11px] text-emerald-400 mt-1 flex items-center gap-1 font-mono">
                  ● Real-time Response
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-medium">Response Speed</span>
                  <RiSparklingLine className="size-4 text-indigo-400" />
                </div>
                <div className="text-2xl font-bold text-white">Ultra Fast</div>
                <div className="text-[11px] text-slate-400 mt-1 font-mono">
                  High-Speed Inference
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-medium">Capabilities</span>
                  <RiCodeSSlashLine className="size-4 text-amber-400" />
                </div>
                <div className="text-2xl font-bold text-white">Code & Reasoning</div>
                <div className="text-[11px] text-slate-400 mt-1">
                  Full syntax & problem solving
                </div>
              </div>

              <div className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-4">
                <div className="flex items-center justify-between text-slate-400 mb-2">
                  <span className="text-xs font-medium">Security</span>
                  <RiShieldCheckLine className="size-4 text-rose-400" />
                </div>
                <div className="text-2xl font-bold text-white">Protected</div>
                <div className="text-[11px] text-emerald-400 mt-1 flex items-center gap-1">
                  <RiCheckboxCircleLine className="size-3.5" /> API Key Encrypted
                </div>
              </div>
            </div>

            {/* Interactive WebSearch Component Showcase */}
            <WebSearchShowcase />

            {/* Interactive BorderBeam Playground from Libraries.dev */}
            <BorderBeamShowcase />

            {/* Interactive VoiceBeam Sound-Reactive Playground from Libraries.dev */}
            <VoiceBeamShowcase />
          </div>
        )}

        {selectedNav === "project-board" && (
          <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6 max-w-6xl mx-auto w-full">
            <div className="flex items-center justify-between pb-6 border-b border-slate-800">
              <div>
                <h1 className="text-2xl font-bold text-white">Agent Task Pipeline</h1>
                <p className="text-xs text-slate-400 mt-1">
                  Sequential multi-stage handoffs between Nova (Strategy), CodeX (Build), and Sentinel (Audit).
                </p>
              </div>
              <button
                onClick={() => setSelectedNav("ai-chat")}
                className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500 transition-colors"
              >
                Open in Chat
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Stage 1 */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-indigo-400 uppercase tracking-wider">
                    Stage 1: Deconstruction
                  </span>
                  <span className="text-xs text-slate-500">Nova 🌟</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-300">
                  <div className="font-semibold text-white mb-1">Architecture Objectives</div>
                  Problem scope framing and domain boundary definition.
                </div>
              </div>

              {/* Stage 2 */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                    Stage 2: Execution
                  </span>
                  <span className="text-xs text-slate-500">CodeX ⚡</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-300">
                  <div className="font-semibold text-white mb-1">TypeScript Engine Implementation</div>
                  Production-grade code blocks, type schemas, and execution pipelines.
                </div>
              </div>

              {/* Stage 3 */}
              <div className="rounded-2xl border border-slate-800 bg-slate-900/50 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-rose-400 uppercase tracking-wider">
                    Stage 3: Verification
                  </span>
                  <span className="text-xs text-slate-500">Sentinel 🛡️</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-300">
                  <div className="font-semibold text-white mb-1">Security & Edge-Case Audit</div>
                  Vulnerability probing, risk mitigation matrices, and safety sign-off.
                </div>
              </div>
            </div>
          </div>
        )}

        {(selectedNav === "marketing" ||
          selectedNav === "calendar" ||
          selectedNav === "finance" ||
          selectedNav === "profile") && (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-4">
              <div className="p-4 rounded-2xl bg-indigo-600/10 border border-indigo-500/20 text-3xl">
                ✨
              </div>
              <h2 className="text-xl font-bold text-white capitalize">
                {selectedNav.replace("-", " ")} Workspace
              </h2>
              <p className="text-xs text-slate-400 max-w-md">
                Specialized workspace connected directly with your autonomous AI agents. Switch back to Multi-Agent Chat anytime.
              </p>
              <button
                onClick={() => setSelectedNav("ai-chat")}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-500 shadow-md transition-all cursor-pointer"
              >
                Open Multi-Agent Chat
              </button>
            </div>
          )}
      </main>
    </div>
  );
}

export default function ChatPage() {
  return <Example />;
}
