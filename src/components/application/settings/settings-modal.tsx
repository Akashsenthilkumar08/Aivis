import React, { useState } from "react";
import {
  RiCloseLine,
  RiSettings4Line,
  RiCheckLine,
  RiMicLine,
  RiVolumeUpLine,
} from "@remixicon/react";
import { getTtsQuota, MAX_TTS_READS_PER_DAY } from "../../../utils/elevenlabs";

export interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  planArtSrc?: string;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<"general" | "model" | "agents">("general");
  const [autoScroll, setAutoScroll] = useState(true);
  const [soundEffects, setSoundEffects] = useState(true);
  const voiceQuota = getTtsQuota();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in">
      <div className="w-full max-w-xl rounded-3xl border border-border-button-white bg-slate-900 p-6 shadow-2xl text-slate-100 max-h-[85vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div className="flex items-center gap-3">
            <div className="flex size-9 items-center justify-center rounded-xl bg-indigo-600/20 text-indigo-400 border border-indigo-500/30">
              <RiSettings4Line className="size-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">System Settings</h2>
              <p className="text-xs text-slate-400">Configure Nexus Multi-Agent Studio</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <RiCloseLine className="size-5" />
          </button>
        </div>

        {/* Tab switcher */}
        <div className="flex gap-2 border-b border-slate-800 py-3 text-xs font-semibold">
          {(["general", "model", "agents"] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`pb-1 px-2 border-b-2 transition-colors cursor-pointer capitalize ${
                activeTab === tab
                  ? "border-indigo-500 text-white"
                  : "border-transparent text-slate-400 hover:text-slate-200"
              }`}
            >
              {tab === "model" ? "AI Engine" : tab === "agents" ? "Agent Deliberation" : "General"}
            </button>
          ))}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto py-4 space-y-4 text-xs">

          {/* ── General ── */}
          {activeTab === "general" && (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <div>
                  <div className="font-semibold text-slate-200">Auto-scroll during chat</div>
                  <div className="text-[11px] text-slate-400">
                    Automatically smooth-scroll down as agents respond
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={autoScroll}
                  onChange={(e) => setAutoScroll(e.target.checked)}
                  className="size-4 accent-indigo-600 rounded cursor-pointer"
                />
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <div>
                  <div className="font-semibold text-slate-200">Audio playback synthesis</div>
                  <div className="text-[11px] text-slate-400">
                    Enable persona-tuned text-to-speech reader
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={soundEffects}
                  onChange={(e) => setSoundEffects(e.target.checked)}
                  className="size-4 accent-indigo-600 rounded cursor-pointer"
                />
              </div>

              {/* Voice (ElevenLabs) Quota */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <div className="flex items-center gap-2 mb-2">
                  <RiVolumeUpLine className="size-4 text-indigo-400" />
                  <span className="font-semibold text-slate-200">ElevenLabs Voice Reads</span>
                  <span className={`ml-auto text-[10px] font-bold px-1.5 py-0.5 rounded-full border ${
                    voiceQuota.remaining === 0
                      ? 'bg-rose-950/60 text-rose-400 border-rose-500/30'
                      : voiceQuota.remaining <= 2
                      ? 'bg-amber-950/60 text-amber-400 border-amber-500/30'
                      : 'bg-emerald-950/60 text-emerald-400 border-emerald-500/30'
                  }`}>
                    {voiceQuota.remaining === 0 ? 'LIMIT REACHED' : `${voiceQuota.remaining} left today`}
                  </span>
                </div>

                {/* Progress bar */}
                <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden mb-1.5">
                  <div
                    className={`h-full rounded-full transition-all ${
                      voiceQuota.remaining === 0 ? 'bg-rose-500' : voiceQuota.remaining <= 2 ? 'bg-amber-500' : 'bg-indigo-500'
                    }`}
                    style={{ width: `${(voiceQuota.used / MAX_TTS_READS_PER_DAY) * 100}%` }}
                  />
                </div>

                <div className="flex justify-between text-[10px] text-slate-500">
                  <span>{voiceQuota.used} used</span>
                  <span>{MAX_TTS_READS_PER_DAY} max per day · resets at midnight</span>
                </div>
              </div>
            </div>
          )}

          {/* ── AI Engine ── */}
          {activeTab === "model" && (
            <div className="space-y-3">
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="font-semibold text-slate-200">AI Engine</span>
                  <span className="font-mono text-emerald-400 bg-emerald-950/50 border border-emerald-500/30 px-2 py-0.5 rounded-full text-[11px]">
                    Active
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Configured with server-side SDK execution. Includes automated role alternation,
                  multi-turn context synthesis, and real-time response generation.
                </p>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <span className="font-semibold text-slate-200 block mb-1">Architecture</span>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Full-stack Express + Vite with isolated server credentials. API keys are strictly
                  kept server-side.
                </p>
              </div>
            </div>
          )}

          {/* ── Agents ── */}
          {activeTab === "agents" && (
            <div className="space-y-3">
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3">
                <div className="font-semibold text-slate-200 mb-1">Roundtable Protocol</div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  In Roundtable mode, Nova coordinates topic delegation, while CodeX, Aura, Lyra,
                  and Sentinel build sequential domain insights without repetitive boilerplate.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="pt-3 border-t border-slate-800 flex justify-end">
          <button
            onClick={onClose}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 text-white hover:bg-indigo-500 transition-all cursor-pointer"
          >
            <RiCheckLine className="size-4" />
            <span>Done</span>
          </button>
        </div>
      </div>
    </div>
  );
};
