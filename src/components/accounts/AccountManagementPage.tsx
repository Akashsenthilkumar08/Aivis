import React, { useCallback, useEffect, useState } from "react";
import {
  ShieldCheck,
  Link2,
  Globe,
  Activity,
  Bot,
  Trash2,
  Plus,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Lock,
} from "lucide-react";
import { getActiveAuthToken } from "../../lib/authService";

interface ConnectedAccount {
  id: string;
  provider: string;
  accountIdentifier: string;
  scopes: string[];
  status: "connected" | "expired" | "disconnected" | "revoked";
  agentEnabled: boolean;
  connectedAt: string;
  lastVerifiedAt: string | null;
}

interface OAuthProviderInfo {
  provider: string;
  displayName: string;
  configured: boolean;
  defaultScopes: string[];
  requiredEnv: string[];
}

interface BrowserProfile {
  id: string;
  label: string;
  browser: "chrome" | "edge";
  approvedDomains: string[];
  sessionStatus: string;
  createdAt: string;
}

interface AuditLog {
  id: string;
  action: string;
  service: string;
  status: string;
  detail: string;
  created_at: string;
}

interface SpecialistItem {
  id: string;
  name: string;
  scope: string;
}

interface ApprovalItem {
  id: string;
  action_type: string;
  service: string;
  description: string;
  status: "pending" | "approved" | "denied";
  created_at: string;
}

interface TaskItem {
  id: string;
  title: string;
  service: string;
  dryRun: boolean;
  status: string;
  updatedAt: string;
}

type TabKey = "accounts" | "profiles" | "activity" | "specialists" | "audit";

export const AccountManagementPage: React.FC = () => {
  const [tab, setTab] = useState<TabKey>("accounts");
  const [accounts, setAccounts] = useState<ConnectedAccount[]>([]);
  const [providers, setProviders] = useState<OAuthProviderInfo[]>([]);
  const [profiles, setProfiles] = useState<BrowserProfile[]>([]);
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [specialists, setSpecialists] = useState<SpecialistItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [approvals, setApprovals] = useState<ApprovalItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const [newProfileLabel, setNewProfileLabel] = useState("");
  const [newProfileBrowser, setNewProfileBrowser] = useState<"chrome" | "edge">("chrome");
  const [newProfileDomains, setNewProfileDomains] = useState("github.com, mail.google.com");

  const apiFetch = useCallback(async (path: string, init?: RequestInit) => {
    const token = await getActiveAuthToken();
    const res = await fetch(path, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(init?.headers || {}),
      },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
    return data;
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [acctRes, profRes, actRes, specRes, logRes] = await Promise.all([
        apiFetch("/api/accounts"),
        apiFetch("/api/accounts/browser-profiles"),
        apiFetch("/api/accounts/activity"),
        apiFetch("/api/accounts/specialists"),
        apiFetch("/api/accounts/audit-logs"),
      ]);
      setAccounts(acctRes.accounts || []);
      setProviders(acctRes.providers || []);
      setProfiles(profRes.profiles || []);
      setTasks(actRes.tasks || []);
      setApprovals(actRes.approvals || []);
      setSpecialists(specRes.specialists || []);
      setLogs(logRes.logs || []);
    } catch (err: any) {
      setNotice({ kind: "err", text: err?.message || "Failed to load account management data." });
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleConnect = async (provider: string) => {
    setNotice(null);
    try {
      const data = await apiFetch(`/api/accounts/connect/${encodeURIComponent(provider)}`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      if (data?.authorizationUrl) {
        window.open(data.authorizationUrl, "_blank", "noopener,noreferrer");
        setNotice({ kind: "ok", text: `Opened ${provider} OAuth 2.0 PKCE consent screen.` });
      }
    } catch (err: any) {
      setNotice({ kind: "err", text: err?.message || "OAuth provider is not configured." });
    }
    loadAll();
  };

  const handleToggleAgent = async (id: string, enabled: boolean) => {
    try {
      await apiFetch(`/api/accounts/${id}/agent-access`, {
        method: "PATCH",
        body: JSON.stringify({ enabled }),
      });
      setAccounts((prev) => prev.map((a) => (a.id === id ? { ...a, agentEnabled: enabled } : a)));
      setNotice({ kind: "ok", text: `Agent access ${enabled ? "enabled" : "disabled"}.` });
    } catch (err: any) {
      setNotice({ kind: "err", text: err?.message || "Failed to update permission." });
    }
  };

  const handleDisconnect = async (id: string, revoke: boolean) => {
    try {
      await apiFetch(`/api/accounts/${id}/disconnect`, {
        method: "POST",
        body: JSON.stringify({ revoke }),
      });
      setNotice({ kind: "ok", text: revoke ? "Permissions revoked and tokens cleared." : "Account disconnected." });
      loadAll();
    } catch (err: any) {
      setNotice({ kind: "err", text: err?.message || "Action failed." });
    }
  };

  const handleAddProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newProfileLabel.trim()) return;
    try {
      const domains = newProfileDomains
        .split(",")
        .map((d) => d.trim())
        .filter(Boolean);
      await apiFetch("/api/accounts/browser-profiles", {
        method: "POST",
        body: JSON.stringify({
          label: newProfileLabel.trim(),
          browser: newProfileBrowser,
          approvedDomains: domains,
        }),
      });
      setNewProfileLabel("");
      setNotice({ kind: "ok", text: "Dedicated isolated browser profile registered." });
      loadAll();
    } catch (err: any) {
      setNotice({ kind: "err", text: err?.message || "Failed to add profile." });
    }
  };

  const handleDeleteProfile = async (id: string) => {
    try {
      await apiFetch(`/api/accounts/browser-profiles/${id}`, { method: "DELETE" });
      setProfiles((prev) => prev.filter((p) => p.id !== id));
    } catch (err: any) {
      setNotice({ kind: "err", text: err?.message || "Failed to remove profile." });
    }
  };

  const handleApproval = async (id: string, decision: "approved" | "denied") => {
    try {
      await apiFetch(`/api/accounts/approvals/${id}/decision`, {
        method: "POST",
        body: JSON.stringify({ decision }),
      });
      setApprovals((prev) => prev.map((a) => (a.id === id ? { ...a, status: decision } : a)));
      setNotice({ kind: "ok", text: `Action ${decision}.` });
      loadAll();
    } catch (err: any) {
      setNotice({ kind: "err", text: err?.message || "Failed to submit approval." });
    }
  };

  const tabs: Array<{ id: TabKey; label: string; icon: React.ReactNode }> = [
    { id: "accounts", label: "Connected Accounts", icon: <Link2 className="size-3.5" /> },
    { id: "profiles", label: "Browser Profiles", icon: <Globe className="size-3.5" /> },
    { id: "activity", label: "Agent Activity", icon: <Activity className="size-3.5" /> },
    { id: "specialists", label: "Specialists (8)", icon: <Bot className="size-3.5" /> },
    { id: "audit", label: "Security Audit", icon: <ShieldCheck className="size-3.5" /> },
  ];

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg)] px-4 sm:px-8 py-6 text-[var(--text)]">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[var(--accent)]">
              <Lock className="size-3.5" />
              <span>Account-Aware Security Center</span>
            </div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              Account Management
            </h1>
            <p className="mt-1 text-sm text-[var(--muted)]">
              OAuth 2.0 integrations, isolated Chrome/Edge profiles, explicit approvals, and secret-free audit logs.
            </p>
          </div>
          <button
            type="button"
            onClick={loadAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-hover)] cursor-pointer self-start"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Notice Banner */}
        {notice && (
          <div
            className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
              notice.kind === "ok"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-rose-500/30 bg-rose-500/10 text-rose-300"
            }`}
          >
            {notice.kind === "ok" ? <CheckCircle2 className="size-4 shrink-0" /> : <AlertCircle className="size-4 shrink-0" />}
            <span>{notice.text}</span>
          </div>
        )}

        {/* Tabs */}
        <div className="flex flex-wrap gap-1.5 border-b border-[var(--border)] pb-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                tab === t.id
                  ? "bg-[var(--accent)] text-[var(--accent-contrast)]"
                  : "text-[var(--muted)] hover:bg-[var(--surface)] hover:text-[var(--text)]"
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>

        {/* Connected Accounts Tab */}
        {tab === "accounts" && (
          <div className="space-y-6">
            <section className="space-y-3">
              <h2 className="text-sm font-semibold">Official OAuth 2.0 Providers</h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {providers.map((p) => (
                  <div
                    key={p.provider}
                    className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 flex flex-col justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-sm">{p.displayName}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                            p.configured
                              ? "bg-emerald-500/15 text-emerald-400"
                              : "bg-amber-500/15 text-amber-300"
                          }`}
                        >
                          {p.configured ? "Configured" : "Env Needed"}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[11px] text-[var(--muted)]">
                        Scopes: {p.defaultScopes.join(", ")}
                      </p>
                      {!p.configured && (
                        <p className="mt-1 text-[10px] text-amber-300/80 font-mono">
                          Requires: {p.requiredEnv.join(", ")}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleConnect(p.provider)}
                      className="w-full rounded-lg border border-[var(--border-strong)] bg-[var(--bg)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--surface-hover)] cursor-pointer"
                    >
                      Connect {p.provider.charAt(0).toUpperCase() + p.provider.slice(1)}
                    </button>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-3">
              <h2 className="text-sm font-semibold">Your Connected Accounts</h2>
              {accounts.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border)] p-6 text-center text-xs text-[var(--muted)]">
                  No external accounts connected yet. Raw passwords are never collected or stored.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {accounts.map((a) => (
                    <div
                      key={a.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm capitalize">{a.provider}</span>
                          <span className="text-xs text-[var(--muted)]">{a.accountIdentifier}</span>
                          <span className="rounded-full bg-[var(--surface-hover)] px-2 py-0.5 text-[10px] uppercase">
                            {a.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-[var(--muted)]">
                          Permissions: {a.scopes.length ? a.scopes.join(", ") : "None (revoked)"}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1.5 text-xs text-[var(--muted)] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={a.agentEnabled}
                            onChange={(e) => handleToggleAgent(a.id, e.target.checked)}
                            className="accent-[var(--accent)]"
                          />
                          <span>Agent Access</span>
                        </label>
                        <button
                          type="button"
                          onClick={() => handleDisconnect(a.id, false)}
                          className="rounded-lg border border-[var(--border)] px-2.5 py-1 text-xs hover:bg-[var(--surface-hover)] cursor-pointer"
                        >
                          Disconnect
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDisconnect(a.id, true)}
                          className="rounded-lg border border-rose-500/40 px-2.5 py-1 text-xs text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                        >
                          Revoke
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}

        {/* Browser Profiles Tab */}
        {tab === "profiles" && (
          <div className="space-y-5">
            <form
              onSubmit={handleAddProfile}
              className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"
            >
              <input
                type="text"
                placeholder="Profile label (e.g. Work Chrome)"
                value={newProfileLabel}
                onChange={(e) => setNewProfileLabel(e.target.value)}
                className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs outline-none focus:border-[var(--accent)]"
              />
              <select
                value={newProfileBrowser}
                onChange={(e) => setNewProfileBrowser(e.target.value as "chrome" | "edge")}
                className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs outline-none"
              >
                <option value="chrome">Google Chrome (isolated)</option>
                <option value="edge">Microsoft Edge (isolated)</option>
              </select>
              <input
                type="text"
                placeholder="Approved domains (comma-separated)"
                value={newProfileDomains}
                onChange={(e) => setNewProfileDomains(e.target.value)}
                className="rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-xs outline-none focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-2 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] cursor-pointer"
              >
                <Plus className="size-3.5" />
                <span>Add Profile</span>
              </button>
            </form>

            {profiles.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--border)] p-6 text-center text-xs text-[var(--muted)]">
                No dedicated browser profiles registered yet. AIVIS never reads cookies or passwords from unrelated browser profiles.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {profiles.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Globe className="size-4 text-[var(--accent)]" />
                        <span className="font-medium text-sm">{p.label}</span>
                        <span className="rounded bg-[var(--surface-hover)] px-1.5 py-0.5 text-[10px] uppercase">
                          {p.browser}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--muted)]">
                        Domains: {p.approvedDomains.join(", ") || "None"}
                      </p>
                      <p className="text-[10px] text-[var(--muted)]">Status: {p.sessionStatus}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteProfile(p.id)}
                      className="rounded-lg p-1.5 text-[var(--muted)] hover:bg-rose-500/10 hover:text-rose-400 cursor-pointer"
                      title="Remove profile"
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Agent Activity & Approvals Tab */}
        {tab === "activity" && (
          <div className="space-y-6">
            <section className="space-y-2.5">
              <h2 className="text-sm font-semibold">Pending Explicit Approvals</h2>
              {approvals.length === 0 ? (
                <p className="text-xs text-[var(--muted)] rounded-xl border border-dashed border-[var(--border)] p-4">
                  No approval requests. Sensitive actions (sending emails, deleting files, admin changes) always require your explicit confirmation.
                </p>
              ) : (
                approvals.map((ap) => (
                  <div
                    key={ap.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5"
                  >
                    <div>
                      <div className="text-xs font-semibold">
                        {ap.action_type} · {ap.service}
                      </div>
                      <p className="text-xs text-[var(--muted)]">{ap.description}</p>
                    </div>
                    {ap.status === "pending" ? (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleApproval(ap.id, "approved")}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white cursor-pointer"
                        >
                          <CheckCircle2 className="size-3.5" /> Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => handleApproval(ap.id, "denied")}
                          className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-medium text-white cursor-pointer"
                        >
                          <XCircle className="size-3.5" /> Deny
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs uppercase text-[var(--muted)]">{ap.status}</span>
                    )}
                  </div>
                ))
              )}
            </section>

            <section className="space-y-2.5">
              <h2 className="text-sm font-semibold">Recent Agent Tasks</h2>
              {tasks.length === 0 ? (
                <p className="text-xs text-[var(--muted)] rounded-xl border border-dashed border-[var(--border)] p-4">
                  No autonomous account tasks recorded yet.
                </p>
              ) : (
                tasks.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-xs"
                  >
                    <div>
                      <div className="font-medium">{t.title}</div>
                      <div className="text-[var(--muted)]">
                        Service: {t.service} {t.dryRun ? "· DRY RUN" : ""}
                      </div>
                    </div>
                    <span className="rounded-full bg-[var(--surface-hover)] px-2 py-0.5 text-[10px] uppercase">
                      {t.status}
                    </span>
                  </div>
                ))
              )}
            </section>
          </div>
        )}

        {/* Specialists Tab */}
        {tab === "specialists" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {specialists.map((s) => (
              <div
                key={s.id}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-1"
              >
                <div className="flex items-center gap-2 font-medium text-sm">
                  <Bot className="size-4 text-[var(--accent)]" />
                  <span>{s.name}</span>
                </div>
                <p className="text-xs text-[var(--muted)]">{s.scope}</p>
              </div>
            ))}
          </div>
        )}

        {/* Audit Logs Tab */}
        {tab === "audit" && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            {logs.length === 0 ? (
              <p className="p-6 text-center text-xs text-[var(--muted)]">
                No security audit events recorded yet. Secrets and tokens are always redacted.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[var(--border)] text-[var(--muted)]">
                    <tr>
                      <th className="px-3.5 py-2.5">Action</th>
                      <th className="px-3.5 py-2.5">Service</th>
                      <th className="px-3.5 py-2.5">Status</th>
                      <th className="px-3.5 py-2.5">Detail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {logs.map((l) => (
                      <tr key={l.id} className="border-b border-[var(--border)]/50 last:border-0">
                        <td className="px-3.5 py-2 font-mono text-[11px]">{l.action}</td>
                        <td className="px-3.5 py-2">{l.service}</td>
                        <td className="px-3.5 py-2 uppercase text-[10px]">{l.status}</td>
                        <td className="px-3.5 py-2 text-[var(--muted)]">{l.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
