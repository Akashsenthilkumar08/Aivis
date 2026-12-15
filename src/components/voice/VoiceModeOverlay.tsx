import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, X, Globe, Cpu, AlertCircle } from 'lucide-react';
import { WebSpeechVoiceFallback } from '../../utils/voiceModeFallback';
import { LiveOrb } from '@/components/ui/live-orb';

export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking';

interface AgentBadgeInfo {
  id: string;
  name: string;
  role: string;
  avatar: string;
}

interface VoiceModeOverlayProps {
  open: boolean;
  onClose: () => void;
  onAppendTurn: (userText: string, assistantText: string, meta?: { agentName?: string; language?: string }) => void;
}

const VOICE_SERVER_HTTP = 'http://localhost:8765';
const VOICE_SERVER_WS = 'ws://localhost:8765/ws/voice';

const LANGUAGE_OPTIONS = [
  { code: 'auto', label: 'Auto-detect' },
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi' },
  { code: 'ta', label: 'Tamil' },
  { code: 'te', label: 'Telugu' },
  { code: 'ml', label: 'Malayalam' },
  { code: 'kn', label: 'Kannada' },
  { code: 'mr', label: 'Marathi' },
  { code: 'bn', label: 'Bengali' },
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' },
  { code: 'ja', label: 'Japanese' },
  { code: 'zh', label: 'Chinese' },
];

export const VoiceModeOverlay: React.FC<VoiceModeOverlayProps> = ({
  open,
  onClose,
  onAppendTurn,
}) => {
  const [orbState, setOrbState] = useState<OrbState>('idle');
  const [audioLevel, setAudioLevel] = useState(0);
  const [muted, setMuted] = useState(false);
  const [selectedLang, setSelectedLang] = useState('auto');
  const [detectedLang, setDetectedLang] = useState<string | null>(null);
  const [userCaption, setUserCaption] = useState('');
  const [assistantCaption, setAssistantCaption] = useState('');
  const [agentInfo, setAgentInfo] = useState<AgentBadgeInfo>({
    id: 'researcher',
    name: 'Researcher',
    role: 'Analyst',
    avatar: 'R',
  });
  const [ollamaModels, setOllamaModels] = useState<string[]>([]);
  const [selectedOllamaModel, setSelectedOllamaModel] = useState('');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [usingFallback, setUsingFallback] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const nextPlayTimeRef = useRef(0);
  const pendingSampleRateRef = useRef(24000);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const fallbackRef = useRef<WebSpeechVoiceFallback | null>(null);
  const currentUserTurnRef = useRef('');
  const mutedRef = useRef(false);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  const stopPlayback = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {}
    }
    activeSourcesRef.current = [];
    if (playbackCtxRef.current) {
      nextPlayTimeRef.current = playbackCtxRef.current.currentTime;
    }
  }, []);

  const playPcm16 = useCallback((arrayBuffer: ArrayBuffer, sampleRate: number) => {
    if (!playbackCtxRef.current) {
      playbackCtxRef.current = new AudioContext({ sampleRate });
    }
    const ctx = playbackCtxRef.current;
    const int16 = new Int16Array(arrayBuffer);
    if (int16.length === 0) return;

    const float32 = new Float32Array(int16.length);
    let peak = 0;
    for (let i = 0; i < int16.length; i++) {
      const v = int16[i] / 32768;
      float32[i] = v;
      const abs = Math.abs(v);
      if (abs > peak) peak = abs;
    }
    setAudioLevel(Math.min(1, peak * 1.8));

    const audioBuffer = ctx.createBuffer(1, float32.length, sampleRate);
    audioBuffer.copyToChannel(float32, 0);
    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now, nextPlayTimeRef.current);
    source.start(startAt);
    nextPlayTimeRef.current = startAt + audioBuffer.duration;
    activeSourcesRef.current.push(source);
    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
      if (activeSourcesRef.current.length === 0) {
        setAudioLevel(0);
      }
    };
  }, []);

  const cleanupAll = useCallback(() => {
    stopPlayback();
    fallbackRef.current?.stop();
    fallbackRef.current = null;
    try {
      processorRef.current?.disconnect();
    } catch {}
    processorRef.current = null;
    try {
      audioCtxRef.current?.close();
    } catch {}
    audioCtxRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {}
      wsRef.current = null;
    }
    setOrbState('idle');
    setAudioLevel(0);
  }, [stopPlayback]);

  const startFallback = useCallback(
    (reason: string) => {
      setUsingFallback(true);
      setStatusNotice(reason);
      const fb = new WebSpeechVoiceFallback({
        onState: (st) => setOrbState(st),
        onUserTranscript: (txt, lang) => {
          currentUserTurnRef.current = txt;
          setUserCaption(txt);
          setAssistantCaption('');
          setDetectedLang(lang);
        },
        onAssistantReply: (reply) => {
          setAssistantCaption(reply);
          if (currentUserTurnRef.current) {
            onAppendTurn(currentUserTurnRef.current, reply, {
              agentName: 'Aivis (Browser Voice)',
              language: detectedLang || selectedLang,
            });
            currentUserTurnRef.current = '';
          }
        },
        onError: (msg) => setErrorBanner(msg),
      });
      fallbackRef.current = fb;
      fb.start(selectedLang);
    },
    [detectedLang, onAppendTurn, selectedLang]
  );

  useEffect(() => {
    if (!open) {
      cleanupAll();
      return;
    }

    let cancelled = false;
    setErrorBanner(null);
    setStatusNotice('Connecting to local voice server...');
    setUsingFallback(false);

    const boot = async () => {
      // 1. Check health & local Ollama models
      try {
        const healthRes = await fetch(`${VOICE_SERVER_HTTP}/health`);
        const health = await healthRes.json();
        if (!health.ok) {
          setStatusNotice(health.status || 'Models still downloading/loading...');
        } else {
          setStatusNotice(null);
        }
        const ollamaRes = await fetch(`${VOICE_SERVER_HTTP}/ollama/models`).catch(() => null);
        if (ollamaRes && ollamaRes.ok) {
          const oData = await ollamaRes.json();
          if (Array.isArray(oData.models)) {
            setOllamaModels(oData.models);
            if (!selectedOllamaModel && oData.models.length > 0) {
              setSelectedOllamaModel(health.llm_model || oData.models[0]);
            }
          }
        }
      } catch {
        if (!cancelled) {
          startFallback('Pipecat voice server is offline — using browser Web Speech fallback.');
        }
        return;
      }

      // 2. Request microphone with echoCancellation, noiseSuppression, autoGainControl
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
        });
      } catch {
        if (!cancelled) {
          setErrorBanner('Microphone access is blocked. Please allow mic permission in your browser.');
        }
        return;
      }

      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;

      // 3. Connect WebSocket to Pipecat server
      const ws = new WebSocket(VOICE_SERVER_WS);
      ws.binaryType = 'arraybuffer';
      wsRef.current = ws;

      ws.onopen = () => {
        setOrbState('listening');
        setStatusNotice(null);
        ws.send(
          JSON.stringify({
            type: 'config',
            language: selectedLang,
            model: selectedOllamaModel || undefined,
          })
        );

        const ctx = new AudioContext({ sampleRate: 16000 });
        audioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const proc = ctx.createScriptProcessor(512, 1, 1);
        processorRef.current = proc;

        proc.onaudioprocess = (ev) => {
          if (mutedRef.current || ws.readyState !== WebSocket.OPEN) return;
          const input = ev.inputBuffer.getChannelData(0);
          const pcm = new Int16Array(input.length);
          for (let i = 0; i < input.length; i++) {
            const s = Math.max(-1, Math.min(1, input[i]));
            pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
          }
          ws.send(pcm.buffer);
        };
        src.connect(proc);
        proc.connect(ctx.destination);
      };

      ws.onmessage = (ev) => {
        if (ev.data instanceof ArrayBuffer) {
          playPcm16(ev.data, pendingSampleRateRef.current);
          return;
        }
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'state') {
            setOrbState(msg.state);
          } else if (msg.type === 'audio_meta') {
            pendingSampleRateRef.current = msg.sampleRate || 24000;
          } else if (msg.type === 'transcript') {
            currentUserTurnRef.current = msg.text;
            setUserCaption(msg.text);
            setAssistantCaption('');
            if (msg.language) setDetectedLang(msg.language);
            if (msg.agent) setAgentInfo(msg.agent);
          } else if (msg.type === 'reply_delta') {
            setAssistantCaption((prev) => prev + (msg.delta || ''));
          } else if (msg.type === 'reply_done') {
            const finalText = msg.text || '';
            setAssistantCaption(finalText);
            if (currentUserTurnRef.current) {
              onAppendTurn(currentUserTurnRef.current, finalText, {
                agentName: agentInfo.name,
                language: msg.language || detectedLang || undefined,
              });
              currentUserTurnRef.current = '';
            }
          } else if (msg.type === 'interrupt') {
            stopPlayback();
            setOrbState('listening');
          } else if (msg.type === 'tts_fallback') {
            setStatusNotice(msg.message);
          } else if (msg.type === 'error') {
            setErrorBanner(msg.message);
          }
        } catch {}
      };

      ws.onerror = () => {
        if (!cancelled && !usingFallback) {
          cleanupAll();
          startFallback('Voice server connection lost — switched to browser Web Speech fallback.');
        }
      };
    };

    boot();
    return () => {
      cancelled = true;
      cleanupAll();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleLanguageChange = (lang: string) => {
    setSelectedLang(lang);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'config', language: lang, model: selectedOllamaModel || undefined }));
    }
    fallbackRef.current?.setLanguage(lang);
  };

  const handleModelChange = (model: string) => {
    setSelectedOllamaModel(model);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'config', language: selectedLang, model }));
    }
  };

  const handleInterrupt = () => {
    stopPlayback();
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'interrupt' }));
    }
    fallbackRef.current?.interrupt();
    setOrbState('listening');
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    fallbackRef.current?.setMuted(next);
  };

  if (!open) return null;

  const orbScale = orbState === 'speaking' ? 1 + audioLevel * 0.16 : 1;
  const orbVariant = orbState === 'speaking' || orbState === 'thinking' ? 'webgl' : undefined;
  const orbColors =
    orbState === 'speaking'
      ? ['#d97757', '#7DD3C7', '#E8B4D4']
      : ['#7C6AF7', '#7DD3C7', '#E8B4D4'];

  const statusText =
    orbState === 'listening'
      ? muted
        ? 'Muted'
        : 'Listening...'
      : orbState === 'thinking'
      ? 'Thinking...'
      : orbState === 'speaking'
      ? 'Speaking — tap orb or speak to interrupt'
      : 'Ready';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Aivis Voice Mode"
      className="fixed inset-0 z-50 flex flex-col justify-between bg-[var(--bg)] text-[var(--text)] px-6 py-6 transition-colors"
    >
      {/* Top Bar: Agent Badge + Controls */}
      <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-full bg-[#d97757] text-xs font-semibold text-white">
            {agentInfo.avatar}
          </span>
          <div>
            <div className="text-[14px] font-medium leading-tight">{agentInfo.name}</div>
            <div className="text-[11.5px] text-[var(--muted)]">{agentInfo.role}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Language Selector */}
          <label className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-[12.5px]">
            <Globe className="size-3.5 text-[var(--muted)]" />
            <select
              value={selectedLang}
              onChange={(e) => handleLanguageChange(e.target.value)}
              aria-label="Voice language"
              className="bg-transparent text-[var(--text)] outline-none cursor-pointer"
            >
              {LANGUAGE_OPTIONS.map((l) => (
                <option key={l.code} value={l.code} className="bg-[var(--surface)] text-[var(--text)]">
                  {l.label}
                </option>
              ))}
            </select>
            {detectedLang && (
              <span className="rounded-full bg-[#d97757]/15 px-2 py-0.5 font-mono-code text-[11px] text-[#d97757]">
                {detectedLang.toUpperCase()}
              </span>
            )}
          </label>

          {/* Local Ollama Model Selector */}
          {ollamaModels.length > 0 && (
            <label className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-[12.5px]">
              <Cpu className="size-3.5 text-[var(--muted)]" />
              <select
                value={selectedOllamaModel}
                onChange={(e) => handleModelChange(e.target.value)}
                aria-label="Local Ollama model"
                className="bg-transparent text-[var(--text)] outline-none cursor-pointer max-w-[160px]"
              >
                {ollamaModels.map((m) => (
                  <option key={m} value={m} className="bg-[var(--surface)] text-[var(--text)]">
                    {m}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>

      {/* Center: Orb + Status + Live Captions */}
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center justify-center gap-6 text-center">
        {statusNotice && (
          <div className="rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-1.5 text-[12.5px] text-[var(--muted)]">
            {statusNotice}
          </div>
        )}

        {errorBanner && (
          <div className="flex items-center gap-2 rounded-[10px] border border-rose-500/30 bg-rose-500/10 px-4 py-2 text-[13px] text-rose-600 dark:text-rose-400">
            <AlertCircle className="size-4 shrink-0" />
            <span>{errorBanner}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handleInterrupt}
          aria-label="Voice orb (tap to interrupt)"
          style={{ transform: `scale(${orbScale})` }}
          className="relative flex items-center justify-center rounded-full transition-transform duration-150 cursor-pointer focus:outline-none"
        >
          <LiveOrb
            size={180}
            variant={orbVariant}
            colors={orbColors}
            interactive
            blink
          />
        </button>

        <div className="text-[13.5px] font-medium text-[var(--muted)]">{statusText}</div>

        {/* Live Captions (supports Latin & non-Latin scripts cleanly) */}
        <div className="min-h-[84px] w-full space-y-2 px-4">
          {userCaption && (
            <p dir="auto" className="text-[14.5px] text-[var(--muted)]">
              You: {userCaption}
            </p>
          )}
          {assistantCaption && (
            <p dir="auto" className="text-[17px] font-medium leading-relaxed text-[var(--text)]">
              {assistantCaption}
            </p>
          )}
        </div>
      </div>

      {/* Bottom Controls: Mute & Close */}
      <div className="mx-auto flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={toggleMute}
          aria-label={muted ? 'Unmute microphone' : 'Mute microphone'}
          className={`flex size-12 items-center justify-center rounded-full border transition-colors cursor-pointer ${
            muted
              ? 'border-rose-500/40 bg-rose-500/10 text-rose-500'
              : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-2)]'
          }`}
        >
          {muted ? <MicOff className="size-5" /> : <Mic className="size-5" />}
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close voice mode"
          className="flex size-12 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
        >
          <X className="size-5" />
        </button>
      </div>
    </div>
  );
};
