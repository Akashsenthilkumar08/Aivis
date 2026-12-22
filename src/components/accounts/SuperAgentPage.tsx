import React, { useCallback, useEffect, useState } from "react";
import {
  Bot,
  Play,
  ShieldAlert,
  ShieldCheck,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Sparkles,
} from "lucide-react";
import { getActiveAuthToken } from "../../lib/authService";
import { MarkdownContent } from "../chat/MarkdownContent";

interface SpecialistInfo {
  id: string;
  name: string;
  domain: string;
  keywords: string[];
}

interface OrchestrationResult {
  taskId?: string;
  status: string;
  goal: string;
  model?: string | null;
  summary?: string;
  error?: string;
  plannedAgents?: Array<{ id: string; name: string; domain: string }>;
}

export const SuperAgentPage: React.FC = () => {
  const [specialists, setSpecialists] = useState<SpecialistInfo[]>([]);
  const [goal, setGoal] = useState("");
  const [dryRun, setDryRun] = useState(false);
  const [running, setRunning] = useState(false);
  const [emergencyStopped, setEmergencyStopped] = useState(false);
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [geminiModel, setGeminiModel] = useState("gemini-3.5-flash-lite");
  const [result, setResult] = useState<OrchestrationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const authFetch = useCallback(async (url: string, init?: RequestInit) => {
    const token = await getActiveAuthToken();
    const res = await fetch(url, {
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

  const loadStatus = useCallback(async () => {
    try {
      const [statusRes, specRes] = await Promise.all([
        authFetch("/api/superagent/status"),
        authFetch("/api/superagent/specialists"),
      ]);
      setGeminiConfigured(Boolean(statusRes.geminiConfigured));
      setGeminiModel(statusRes.geminiModel || "gemini-3.5-flash-lite");
      setEmergencyStopped(Boolean(statusRes.emergencyStopped));
      setSpecialists(specRes.specialists || []);
    } catch (err: any) {
      setError(err?.message || "Failed to load Super-Agent status.");
    }
  }, [authFetch]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleRun = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goal.trim() || running) return;
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const data = await authFetch("/api/superagent/execute", {
        method: "POST",
        body: JSON.stringify({ goal: goal.trim(), dryRun }),
      });
      setResult(data);
      if (data?.model) setGeminiModel(data.model);
    } catch (err: any) {
      setError(err?.message || "Execution failed.");
    } finally {
      setRunning(false);
    }
  };

  const handleToggleEmergency = async () => {
    try {
      const next = !emergencyStopped;
      const data = await authFetch("/api/superagent/emergency-stop", {
        method: "POST",
        body: JSON.stringify({ stopped: next }),
      });
      setEmergencyStopped(Boolean(data.emergencyStopped));
    } catch (err: any) {
      setError(err?.message || "Failed to toggle emergency stop.");
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg)] px-4 sm:px-8 py-6 text-[var(--text)]">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-[var(--accent)]">
              <Sparkles className="size-3.5" />
              <span>Gemini Master Orchestrator</span>
            </div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              Universal Super-Agent (25 Specialists)
            </h1>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Engine: {geminiConfigured ? `${geminiModel} (Active)` : "GEMINI_API_KEY not set"} · Independent security manager enabled.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start">
            <button
              type="button"
              onClick={loadStatus}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              <RefreshCw className="size-3.5" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleToggleEmergency}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer ${
                emergencyStopped
                  ? "bg-emerald-600 text-white hover:bg-emerald-500"
                  : "bg-rose-600 text-white hover:bg-rose-500"
              }`}
            >
              {emergencyStopped ? <ShieldCheck className="size-3.5" /> : <ShieldAlert className="size-3.5" />}
              <span>{emergencyStopped ? "Reset Stop" : "Emergency Stop"}</span>
            </button>
          </div>
        </div>

        {/* Master Goal Form */}
        <form
          onSubmit={handleRun}
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3"
        >
          <textarea
            rows={3}
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder="Assign a multi-domain goal (e.g. Build a complete college management system with SQL schema, tests, and documentation)"
            className="w-full resize-none rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3 text-sm outline-none focus:border-[var(--accent)]"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={dryRun}
                onChange={(e) => setDryRun(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              <span>Dry-run mode (plan specialists without executing)</span>
            </label>
            <button
              type="submit"
              disabled={running || !goal.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-40 cursor-pointer"
            >
              <Play className="size-3.5" />
              <span>{running ? "Orchestrating..." : dryRun ? "Preview Plan" : "Run Master Agent"}</span>
            </button>
          </div>
        </form>

        {/* Error */}
        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Result */}
        {result && (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <CheckCircle2 className="size-4 text-emerald-400" />
                <span>Execution Status: {result.status.toUpperCase()}</span>
              </div>
              {result.plannedAgents && (
                <span className="text-xs text-[var(--muted)]">
                  {result.plannedAgents.length} specialists assigned
                </span>
              )}
            </div>
            {result.plannedAgents && (
              <div className="flex flex-wrap gap-1.5">
                {result.plannedAgents.map((a) => (
                  <span
                    key={a.id}
                    className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-0.5 text-[11px]"
                  >
                    {a.name}
                  </span>
                ))}
              </div>
            )}
            {result.summary && <MarkdownContent content={result.summary} />}
          </div>
        )}

        {/* 25 Specialist Agents Grid */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">
            Specialist Registry ({specialists.length})
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {specialists.map((s) => (
              <div
                key={s.id}
                className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 space-y-1"
              >
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <Bot className="size-3.5 text-[var(--accent)] shrink-0" />
                  <span className="truncate">{s.name}</span>
                </div>
                <p className="text-[11px] text-[var(--muted)]">{s.domain}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
