import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bot,
  Camera,
  CameraOff,
  Captions,
  CaptionsOff,
  Check,
  ChevronDown,
  ExternalLink,
  Globe,
  Headphones,
  Keyboard,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  Music,
  Paperclip,
  PhoneOff,
  RefreshCw,
  Send,
  Settings,
  ShieldAlert,
  Wrench,
  X,
  XCircle,
} from 'lucide-react';
import { LiveAudioCapture } from './audioCapture';
import { LiveAudioPlayback } from './audioPlayback';
import {
  LiveWebSocketClient,
  type InternetKingClientEvent,
  type LiveHistoryMessage,
  type LiveToolStatusEvent,
  type LiveBrowserProgressEvent,
  type ToolActionStatus,
} from './liveClient';
import { SearchStage, type SearchStageState } from './SearchStage';
import { ANIMATION_TIMINGS, SEARCH_ENGINE_NAME, type AnimationSpeed } from './timing';
import { HaloSearchInput } from '../components/ui/halo-search';
import {
  DropzoneUploadFileList,
  fileKey,
  HaloDropzone,
  type QueuedFile,
} from '../components/ui/halo-dropzone';
import { HaloPolishedNotification } from '../components/ui/halo-notification';
import { SquigglyArrow } from '../components/ui/squiggle-arrow';
import { VideoPreview } from '../components/VideoPreview';
import { BrowserPanel } from '../components/BrowserPanel';
import { useBrowserAgent } from '../hooks/useBrowserAgent';
import { AivisCursor } from '../../components/aivis-cursor';
import { LiveOrb } from '../../components/ui/live-orb';
import { SantaHat } from '../../components/ui/santa-hat';
import { ExpandableCardMusic } from '../../components/expandable-card-music';
import { songSearchHandler, type SongSearchResult } from '../utils/songSearchHandler';

export type LiveAgentState = 'idle' | 'listening' | 'thinking' | 'speaking';

export interface LiveTranscriptTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
}

type TimelineSource = 'mic' | 'keyboard' | 'bot' | 'tool' | 'music';

interface TimelineItem {
  id: string;
  timestamp: number;
  source: TimelineSource;
  role: 'user' | 'assistant' | 'tool' | 'music';
  text?: string;
  callId?: string;
  toolName?: string;
  args?: Record<string, unknown>;
  riskLevel?: 'safe' | 'needs_confirmation';
  status?: ToolActionStatus;
  result?: unknown;
  error?: string;
  // Music-specific fields
  musicData?: {
    query: string;
    tracks: Array<{
      id: string;
      title: string;
      artist: string;
      src: string;
      duration: number;
      cover?: string;
      preview?: string;
    }>;
  };
}

export interface LiveUIProps {
  isOpen: boolean;
  history?: LiveHistoryMessage[];
  onClose: (turns: LiveTranscriptTurn[]) => void;
}

// ─── Browser-agent sub-components ───────────────────────────────────────────

interface BrowseToolResult {
  ok?: boolean;
  url?: string;
  stepCount?: number;
  summary?: string;
  error?: string;
  items?: Array<{
    title?: string;
    url?: string;
    description?: string;
    prize?: string;
    deadline?: string;
    organizer?: string;
    participants?: number | string;
    [key: string]: unknown;
  }>;
  untrustedToolData?: BrowseToolResult;
}

function BrowserProgressCard({
  progress,
  onCancel,
}: {
  progress: LiveBrowserProgressEvent;
  onCancel: () => void;
}) {
  const pct = Math.round((progress.step / Math.max(progress.maxSteps, 1)) * 100);

  return (
    <div className="mx-3 mt-2 rounded-xl border border-[var(--accent)]/30 bg-[var(--accent)]/5 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Globe className="size-4 shrink-0 text-[var(--accent)] motion-safe:animate-pulse" aria-hidden="true" />
          <span className="text-xs font-semibold text-[var(--text)]">Browser Agent</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-[var(--muted)]">
            Step {progress.step}/{progress.maxSteps}
          </span>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel browser agent"
            className="rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 text-[11px] text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
          >
            Cancel
          </button>
        </div>
      </div>

      {/* Progress bar */}
      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[var(--border)]">
        <div
          className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>

      <p className="mt-2 truncate text-xs text-[var(--text)]">{progress.status}</p>
      {progress.url && (
        <p className="mt-0.5 truncate font-mono text-[11px] text-[var(--muted)]">{progress.url}</p>
      )}
    </div>
  );
}

function BrowseResultsCard({ result }: { result: BrowseToolResult }) {
  const [showRaw, setShowRaw] = useState(false);
  // Handle the wrapper added by executeWithTimeout: { ok: true, untrustedToolData: { ... } }
  const data: BrowseToolResult = result?.untrustedToolData ?? result;
  const items = data?.items ?? [];

  if (!data?.ok && data?.error) {
    return (
      <div className="mt-2 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-400">
        <p className="font-medium">Browser agent stopped</p>
        <p className="mt-0.5">{data.summary || data.error}</p>
        {data.error && data.error !== data.summary && (
          <p className="mt-0.5 opacity-70">{data.error}</p>
        )}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="mt-2 rounded-lg bg-[var(--surface)] px-3 py-2 text-xs text-[var(--muted)]">
        {data?.summary || 'No results found.'}
      </div>
    );
  }

  return (
    <div className="mt-2 space-y-2">
      {data?.summary && (
        <p className="text-xs text-[var(--muted)] italic">{data.summary}</p>
      )}

      {/* Result cards */}
      {!showRaw && items.slice(0, 8).map((item, i) => (
        <div
          key={i}
          className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold text-[var(--text)] leading-snug">
              {item.title || '(Untitled)'}
            </p>
            {item.url && (
              <a
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open ${item.title || 'link'}`}
                className="shrink-0"
              >
                <ExternalLink className="size-3.5 text-[var(--accent)] hover:opacity-70" />
              </a>
            )}
          </div>
          <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-[var(--muted)]">
            {item.organizer && <span>By {item.organizer}</span>}
            {item.prize && <span className="text-emerald-500 font-medium">{item.prize}</span>}
            {item.deadline && <span>Deadline: {item.deadline}</span>}
            {item.participants && <span>{item.participants} participants</span>}
          </div>
          {item.description && (
            <p className="mt-1 text-[11px] text-[var(--muted)] line-clamp-2">{item.description}</p>
          )}
        </div>
      ))}
      {items.length > 8 && !showRaw && (
        <p className="text-[11px] text-[var(--muted)] text-center">
          +{items.length - 8} more results
        </p>
      )}

      {/* Raw data toggle */}
      <button
        type="button"
        onClick={() => setShowRaw((v) => !v)}
        className="flex items-center gap-1 text-[11px] text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
      >
        <ChevronDown
          className={`size-3 transition-transform ${showRaw ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
        {showRaw ? 'Hide raw data' : 'Show raw data'}
      </button>

      {showRaw && (
        <pre className="max-h-40 overflow-auto rounded-lg bg-[var(--surface)] p-2 font-mono text-[11px] text-[var(--text)]">
          {JSON.stringify(data, null, 2)}
        </pre>
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

const LIVE_TIMELINE_STORAGE_KEY = 'aivis_live_timeline_backup';

const SLASH_COMMANDS = [
  { cmd: '/search', argsHint: '<query>', desc: 'Search the web in real time' },
  { cmd: '/browse', argsHint: '<goal>', desc: 'Open Chrome and browse a website visually' },
  { cmd: '/open', argsHint: '<https://url>', desc: 'Validate and open a web link' },
  { cmd: '/remind', argsHint: '<task> at <time>', desc: 'Create a quick reminder' },
  { cmd: '/email', argsHint: '<to> | <subject> | <body>', desc: 'Draft & send email (asks confirmation)' },
  { cmd: '/help', argsHint: '', desc: 'List available Live commands and tools' },
] as const;

const VOICES = [
  { id: 'Puck', label: 'Puck (Upbeat)' },
  { id: 'Charon', label: 'Charon (Informative)' },
  { id: 'Kore', label: 'Kore (Firm)' },
  { id: 'Fenrir', label: 'Fenrir (Excitable)' },
  { id: 'Aoede', label: 'Aoede (Breezy)' },
  { id: 'Zephyr', label: 'Zephyr (Bright)' },
] as const;

const LANGUAGES = [
  { id: 'auto', label: 'Auto-detect' },
  { id: 'English', label: 'English' },
  { id: 'Spanish', label: 'Spanish' },
  { id: 'French', label: 'French' },
  { id: 'German', label: 'German' },
  { id: 'Hindi', label: 'Hindi' },
  { id: 'Tamil', label: 'Tamil' },
  { id: 'Japanese', label: 'Japanese' },
  { id: 'Mandarin Chinese', label: 'Mandarin Chinese' },
] as const;

function formatClock(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function summarizeArgs(args?: Record<string, unknown>): string {
  if (!args || Object.keys(args).length === 0) return 'No arguments';
  return Object.entries(args)
    .map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`)
    .join(' · ');
}

function mapMediaError(err: unknown): string {
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : '';

  if (msg === 'UNSUPPORTED_BROWSER') {
    return 'Your browser does not support real-time AudioWorklet voice capture. Please use the latest Google Chrome.';
  }
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    return 'Microphone permission was denied. Click the lock/site icon in Chrome’s address bar to allow microphone access, then retry.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No microphone was found on this device. Connect a microphone and try again.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Your microphone is currently in use by another application. Close the other app and try again.';
  }
  return 'Unable to start microphone capture. Please check Chrome permissions and try again.';
}

export const LiveUI: React.FC<LiveUIProps> = ({ isOpen, history = [], onClose }) => {
  const [agentState, setAgentState] = useState<LiveAgentState>('idle');
  const [isMuted, setIsMuted] = useState(false);
  const [showCaptions, setShowCaptions] = useState(true);
  const [showChatPanel, setShowChatPanel] = useState(true);
  const [showDropzone, setShowDropzone] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const [screenOn, setScreenOn] = useState(false);

  const [voice, setVoice] = useState<string>('Puck');
  const [language, setLanguage] = useState<string>('auto');
  const [showSearchAnimation, setShowSearchAnimation] = useState<boolean>(true);
  const [animationSpeed, setAnimationSpeed] = useState<AnimationSpeed>('normal');
  const [searchStage, setSearchStage] = useState<SearchStageState>({
    active: false,
    query: '',
    phase: 'idle',
    providers: [],
    results: [],
    pagesReadCount: 0,
    answer: '',
  });
  const searchHideTimerRef = useRef<number | null>(null);

  const [audioLevel, setAudioLevel] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string>('Connecting to Gemini Live…');
  const [echoWarning, setEchoWarning] = useState(false);

  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [liveUserDraft, setLiveUserDraft] = useState('');
  const [liveBotDraft, setLiveBotDraft] = useState('');

  const [browserProgress, setBrowserProgress] = useState<LiveBrowserProgressEvent | null>(null);
  const [browserPanelOpen, setBrowserPanelOpen] = useState(false);
  const browserAgent = useBrowserAgent(20);

  // Aivis cursor state for browser agent visualization
  const [cursorState, setCursorState] = useState<{
    visible: boolean;
    x: number;
    y: number;
    clicking: boolean;
    typing: boolean;
  }>({
    visible: false,
    x: 0,
    y: 0,
    clicking: false,
    typing: false,
  });

  const [chatInput, setChatInput] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [slashIndex, setSlashIndex] = useState(0);
  const [fileQueue, setFileQueue] = useState<QueuedFile[]>([]);
  const [notification, setNotification] = useState<{
    key: string;
    title: string;
    description: string;
    politeness: 'status' | 'alert';
  } | null>(null);

  // Chat panel width adjustment
  const [chatPanelWidth, setChatPanelWidth] = useState(376);
  const [isResizing, setIsResizing] = useState(false);
  const [orbOffsetX, setOrbOffsetX] = useState(0); // Side adjustment for orb

  const captureRef = useRef<LiveAudioCapture | null>(null);
  const playbackRef = useRef<LiveAudioPlayback | null>(null);
  const clientRef = useRef<LiveWebSocketClient | null>(null);

  const timelineRef = useRef<TimelineItem[]>([]);
  const userDraftRef = useRef('');
  const botDraftRef = useRef('');
  const timelineEndRef = useRef<HTMLDivElement | null>(null);
  const chatTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const videoStreamRef = useRef<MediaStream | null>(null);
  const videoTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const mountedRef = useRef(false);
  const closingRef = useRef(false);

  // Task 0.1: Text debouncing for streaming responses
  const outputDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingOutputTextRef = useRef('');

  useEffect(() => {
    timelineRef.current = timeline;
    if (isOpen) {
      try {
        sessionStorage.setItem(LIVE_TIMELINE_STORAGE_KEY, JSON.stringify(timeline.slice(-50)));
      } catch {
        // ignore storage quota errors
      }
    }
  }, [timeline, isOpen]);

  useEffect(() => {
    if (showChatPanel || showCaptions) {
      timelineEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [timeline, liveUserDraft, liveBotDraft, showChatPanel, showCaptions]);

  const showToast = useCallback(
    (title: string, description: string, politeness: 'status' | 'alert' = 'status') => {
      const key = `${Date.now()}-${Math.random()}`;
      setNotification({ key, title, description, politeness });
      window.setTimeout(() => {
        setNotification((curr) => (curr?.key === key ? null : curr));
      }, 4500);
    },
    [],
  );

  const stopVideoShare = useCallback(() => {
    if (videoTimerRef.current) {
      clearInterval(videoTimerRef.current);
      videoTimerRef.current = null;
    }
    if (videoStreamRef.current) {
      for (const track of videoStreamRef.current.getTracks()) {
        track.stop();
      }
      videoStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOn(false);
    setScreenOn(false);
  }, []);

  const teardownAll = useCallback(() => {
    stopVideoShare();
    captureRef.current?.stop();
    captureRef.current = null;
    playbackRef.current?.destroy();
    playbackRef.current = null;
    clientRef.current?.disconnect();
    clientRef.current = null;
  }, [stopVideoShare]);

  const commitDraftsToTimeline = useCallback(() => {
    const u = userDraftRef.current.trim();
    const b = botDraftRef.current.trim();
    const additions: TimelineItem[] = [];
    const now = Date.now();

    if (u) {
      additions.push({
        id: `live-u-${now}-${Math.random()}`,
        timestamp: now,
        source: 'mic',
        role: 'user',
        text: u,
      });
      userDraftRef.current = '';
      setLiveUserDraft('');
    }
    if (b) {
      additions.push({
        id: `live-a-${now + 1}-${Math.random()}`,
        timestamp: now + 1,
        source: 'bot',
        role: 'assistant',
        text: b,
      });
      botDraftRef.current = '';
      setLiveBotDraft('');
    }
    if (additions.length > 0) {
      setTimeline((prev) => {
        const next = [...prev, ...additions];
        timelineRef.current = next;
        return next;
      });
      
      // Check if the bot's message contains a song request
      if (b && songSearchHandler.isSongRequest(b)) {
        setTimeout(async () => {
          try {
            const result = await songSearchHandler.handleSongRequest(b);
            if (result.found && result.tracks.length > 0) {
              setTimeline((prev) => [
                ...prev,
                {
                  id: `music-${Date.now()}-${Math.random()}`,
                  timestamp: Date.now(),
                  source: 'music',
                  role: 'music',
                  musicData: {
                    query: result.query,
                    tracks: result.tracks,
                  },
                },
              ]);
            }
          } catch (error) {
            console.error('Error processing song request:', error);
          }
        }, 100);
      }
    }
  }, []);

  // Flush pending output text without trimming chunk boundaries (preserves inter-word spaces)
  const finalizeOutputText = useCallback(() => {
    const chunk = pendingOutputTextRef.current;
    if (chunk.length > 0) {
      botDraftRef.current = (botDraftRef.current + chunk).replace(/\s{2,}/g, ' ');
      setLiveBotDraft(botDraftRef.current.trimStart());
      pendingOutputTextRef.current = '';
    }
    if (outputDebounceRef.current) {
      clearTimeout(outputDebounceRef.current);
      outputDebounceRef.current = null;
    }
  }, []);

  const queueOutputText = useCallback(
    (text: string) => {
      pendingOutputTextRef.current += text;

      if (outputDebounceRef.current) {
        clearTimeout(outputDebounceRef.current);
      }

      outputDebounceRef.current = setTimeout(() => {
        finalizeOutputText();
      }, 150);
    },
    [finalizeOutputText],
  );

  const handleEndCall = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    commitDraftsToTimeline();
    const finalTurns: LiveTranscriptTurn[] = timelineRef.current
      .filter((item) => item.role === 'user' || item.role === 'assistant')
      .map((item) => ({
        id: item.id,
        role: (item.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
        text: item.text || '',
      }))
      .filter((t) => t.text.trim().length > 0);

    try {
      sessionStorage.removeItem(LIVE_TIMELINE_STORAGE_KEY);
    } catch {
      // ignore
    }

    teardownAll();
    onClose(finalTurns);
  }, [commitDraftsToTimeline, onClose, teardownAll]);

  const handleToolStatusEvent = useCallback(
    (evt: LiveToolStatusEvent) => {
      setTimeline((prev) => {
        const idx = prev.findIndex((item) => item.role === 'tool' && item.callId === evt.callId);
        if (idx === -1) {
          return [
            ...prev,
            {
              id: `tool-${evt.callId}`,
              timestamp: Date.now(),
              source: 'tool',
              role: 'tool',
              callId: evt.callId,
              toolName: evt.tool || 'action',
              args: evt.args || {},
              riskLevel: evt.riskLevel || 'safe',
              status: evt.status,
              result: evt.result,
              error: evt.error,
            },
          ];
        }
        const copy = [...prev];
        copy[idx] = {
          ...copy[idx],
          toolName: evt.tool || copy[idx].toolName,
          args: evt.args ?? copy[idx].args,
          riskLevel: evt.riskLevel ?? copy[idx].riskLevel,
          status: evt.status,
          result: evt.result ?? copy[idx].result,
          error: evt.error,
        };
        return copy;
      });

      if (evt.status === 'success') {
        showToast('Action completed', `${evt.tool || 'Tool'} finished successfully.`, 'status');
      } else if (evt.status === 'failed') {
        showToast('Action failed', evt.error || `${evt.tool || 'Tool'} failed.`, 'alert');
      }
    },
    [showToast],
  );

  const startLiveSession = useCallback(
    async (selectedVoice: string, selectedLanguage: string) => {
      teardownAll();
      setErrorMsg(null);
      setEchoWarning(false);
      setAgentState('idle');
      setStatusBanner('Requesting microphone access…');

      const playback = new LiveAudioPlayback();
      playbackRef.current = playback;
      try {
        playback.init({
          onLevel: (rms) => {
            if (playback.isSpeaking()) {
              setAudioLevel(rms);
            }
          },
          onSpeakingChange: (speaking) => {
            if (!mountedRef.current) return;
            setAgentState(speaking ? 'speaking' : 'listening');
          },
        });
      } catch (err) {
        setErrorMsg(mapMediaError(err));
        setStatusBanner('Unavailable');
        return;
      }

      const capture = new LiveAudioCapture();
      captureRef.current = capture;
      try {
        await capture.start(
          {
            onAudioChunk: (pcm16) => {
              clientRef.current?.sendAudioChunk(pcm16);
            },
            onLevel: (rms) => {
              if (!playback.isSpeaking()) {
                setAudioLevel(rms);
              }
              if (playback.isSpeaking() && rms > 0.09) {
                playback.clear();
                setAgentState('listening');
              }
            },
            onEchoSuspected: () => {
              setEchoWarning(true);
            },
          },
          {
            isBotSpeaking: () => playback.isSpeaking(),
          },
        );
        capture.setMuted(isMuted);
      } catch (err) {
        playback.destroy();
        playbackRef.current = null;
        captureRef.current = null;
        setErrorMsg(mapMediaError(err));
        setStatusBanner('Microphone required');
        return;
      }

      setStatusBanner('Connecting to Gemini Live…');
      const client = new LiveWebSocketClient();
      clientRef.current = client;

      client.connect(
        {
          voice: selectedVoice,
          language: selectedLanguage,
          history: history.slice(-12),
        },
        {
          onReady: () => {
            if (!mountedRef.current) return;
            setErrorMsg(null);
            setAgentState('listening');
            setStatusBanner('Live • Voice, text & actions ready');
          },
          onAudio: (pcm24k) => {
            if (!mountedRef.current) return;
            playback.enqueuePcm16(pcm24k);
          },
          onInputTranscript: (text) => {
            if (!mountedRef.current) return;
            // Join STT tokens directly (tokens already include leading spaces), then collapse repeated whitespace
            userDraftRef.current = (userDraftRef.current + text).replace(/\s{2,}/g, ' ');
            setLiveUserDraft(userDraftRef.current.trimStart());
            setAgentState((prev) => (prev === 'speaking' ? prev : 'thinking'));
          },
          onOutputTranscript: (text) => {
            if (!mountedRef.current) return;
            if (userDraftRef.current.trim()) {
              const userText = userDraftRef.current.trim();
              userDraftRef.current = '';
              setLiveUserDraft('');
              setTimeline((prev) => [
                ...prev,
                {
                  id: `live-u-${Date.now()}-${Math.random()}`,
                  timestamp: Date.now(),
                  source: 'mic',
                  role: 'user',
                  text: userText,
                },
              ]);
            }
            // Task 0.1: Debounce text chunks instead of immediate display
            queueOutputText(text);
          },
          onToolStatus: (evt) => {
            if (!mountedRef.current) return;
            handleToolStatusEvent(evt);
            if (
              (evt.tool === 'play_youtube' || evt.tool === 'open_url' || evt.tool === 'search_site') &&
              evt.status === 'success'
            ) {
              const targetUrl =
                (evt.result as any)?.untrustedToolData?.url || (evt.result as any)?.url;
              if (typeof targetUrl === 'string' && /^https?:\/\//i.test(targetUrl)) {
                window.open(targetUrl, '_blank', 'noopener,noreferrer');
              }
            }
            // Clear browser progress bar when browse_web tool finishes
            if (evt.tool === 'browse_web' && (evt.status === 'success' || evt.status === 'failed' || evt.status === 'cancelled')) {
              setBrowserProgress(null);
            }
          },
          onBrowserProgress: (evt) => {
            if (!mountedRef.current) return;
            setBrowserProgress(evt);
            
            // Update browser agent state if action is present
            if (evt.action) {
              const typedAction = evt.action as any;
              browserAgent.recordAction(typedAction, 'executing');
              
              // Animate cursor for browser actions
              if (typedAction.type === 'click' && typedAction.coordinates) {
                setCursorState({
                  visible: true,
                  x: typedAction.coordinates.x,
                  y: typedAction.coordinates.y,
                  clicking: true,
                  typing: false,
                });
                
                // Reset clicking state after animation
                setTimeout(() => {
                  setCursorState(prev => ({ ...prev, clicking: false }));
                }, 500);
              } else if (typedAction.type === 'type') {
                setCursorState(prev => ({
                  ...prev,
                  visible: true,
                  typing: true,
                }));
                
                // Reset typing state after animation
                setTimeout(() => {
                  setCursorState(prev => ({ ...prev, typing: false }));
                }, 1000);
              } else if (typedAction.type === 'goto') {
                // Show cursor at center when navigating
                setCursorState({
                  visible: true,
                  x: window.innerWidth / 2,
                  y: window.innerHeight / 2,
                  clicking: false,
                  typing: false,
                });
              }
            }
          },
          onOpenUrl: (url) => {
            window.open(url, '_blank', 'noopener,noreferrer');
            showToast('Opened link', url, 'status');
          },
          onInternetKingEvent: (evt: InternetKingClientEvent) => {
            if (!mountedRef.current) return;
            if (searchHideTimerRef.current) {
              window.clearTimeout(searchHideTimerRef.current);
              searchHideTimerRef.current = null;
            }

            setSearchStage((prev) => {
              if (evt.phase === 'provider_started') {
                const isNewQuery = evt.query && evt.query !== prev.query;
                const baseProviders = isNewQuery ? [] : prev.providers;
                const exists = baseProviders.some((p) => p.id === evt.providerId);
                return {
                  active: showSearchAnimation,
                  query: evt.query || prev.query,
                  phase: 'submit',
                  providers: exists
                    ? baseProviders
                    : [
                        ...baseProviders,
                        {
                          id: evt.providerId || 'web',
                          label: evt.providerLabel || evt.providerId || 'Web',
                          status: 'running',
                          count: 0,
                        },
                      ],
                  results: isNewQuery ? [] : prev.results,
                  pagesReadCount: isNewQuery ? 0 : prev.pagesReadCount,
                  answer: isNewQuery ? '' : prev.answer,
                  error: undefined,
                };
              }

              if (evt.phase === 'provider_result') {
                const updatedProviders = prev.providers.map((p) =>
                  p.id === evt.providerId
                    ? {
                        ...p,
                        status: (evt.status || 'ok') as 'ok' | 'failed' | 'skipped',
                        count: evt.count ?? 0,
                        latencyMs: evt.latencyMs,
                      }
                    : p
                );
                const mergedResults = evt.results
                  ? [...prev.results, ...evt.results].slice(0, 8)
                  : prev.results;
                return { ...prev, providers: updatedProviders, results: mergedResults };
              }

              if (evt.phase === 'page_reading') {
                return { ...prev, phase: 'reading', readingUrl: evt.url };
              }

              if (evt.phase === 'page_done') {
                return {
                  ...prev,
                  pagesReadCount: prev.pagesReadCount + (evt.status === 'ok' ? 1 : 0),
                };
              }

              if (evt.phase === 'answer_streaming') {
                return {
                  ...prev,
                  phase: 'summary',
                  answer: prev.answer + (evt.delta || ''),
                };
              }

              if (evt.phase === 'done') {
                searchHideTimerRef.current = window.setTimeout(() => {
                  setSearchStage((s) => ({ ...s, active: false, phase: 'idle' }));
                }, ANIMATION_TIMINGS[animationSpeed].doneHoldMs);
                return {
                  ...prev,
                  phase: 'done',
                  answer: evt.answer || prev.answer,
                  results: evt.sources || prev.results,
                };
              }

              if (evt.phase === 'error') {
                return {
                  ...prev,
                  phase: 'error',
                  error: evt.error || 'Search failed',
                };
              }

              return prev;
            });
          },
          onInterrupted: () => {
            if (!mountedRef.current) return;
            playback.clear();
            finalizeOutputText(); // Task 0.1: Flush pending text on interrupt
            commitDraftsToTimeline();
            setAgentState('listening');
          },
          onTurnComplete: () => {
            if (!mountedRef.current) return;
            finalizeOutputText(); // Task 0.1: Flush pending text before finalizing
            commitDraftsToTimeline();
            if (!playback.isSpeaking()) {
              setAgentState('listening');
            }
          },
          onReconnecting: (attempt) => {
            if (!mountedRef.current) return;
            setStatusBanner(`Connection dropped — reconnecting (${attempt})…`);
            // Restore timeline backup on reconnect if state was cleared
            try {
              const raw = sessionStorage.getItem(LIVE_TIMELINE_STORAGE_KEY);
              if (raw && timelineRef.current.length === 0) {
                const restored = JSON.parse(raw) as TimelineItem[];
                if (Array.isArray(restored)) setTimeline(restored);
              }
            } catch {
              // ignore
            }
          },
          onError: (message, fatal) => {
            if (!mountedRef.current) return;
            setErrorMsg(message);
            if (fatal) {
              setStatusBanner('Disconnected');
              setAgentState('idle');
            }
          },
        },
      );
    },
    [commitDraftsToTimeline, finalizeOutputText, handleToolStatusEvent, history, isMuted, queueOutputText, showToast, teardownAll],
  );

  useEffect(() => {
    if (!isOpen) return;
    mountedRef.current = true;
    closingRef.current = false;

    try {
      const raw = sessionStorage.getItem(LIVE_TIMELINE_STORAGE_KEY);
      if (raw) {
        const restored = JSON.parse(raw) as TimelineItem[];
        setTimeline(Array.isArray(restored) ? restored : []);
      } else {
        setTimeline([]);
      }
    } catch {
      setTimeline([]);
    }

    userDraftRef.current = '';
    botDraftRef.current = '';
    setLiveUserDraft('');
    setLiveBotDraft('');
    setChatInput('');
    setSearchQuery('');

    void startLiveSession(voice, language);

    const handleBeforeUnload = () => {
      teardownAll();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    const hasLeftPanel = Boolean(
    showSettings || (showSearchAnimation && searchStage.active) || cameraOn || screenOn
  );

  return () => {
      mountedRef.current = false;
      window.removeEventListener('beforeunload', handleBeforeUnload);
      teardownAll();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      captureRef.current?.setMuted(next);
      return next;
    });
  }, []);

  // Keyboard shortcuts: Esc to end call, Space to mute/unmute ONLY when not typing in an input
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isFormField =
        target?.tagName === 'SELECT' ||
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        Boolean(target?.isContentEditable);

      if (e.key === 'Escape') {
        e.preventDefault();
        handleEndCall();
      } else if (e.code === 'Space' && !isFormField) {
        e.preventDefault();
        toggleMute();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const hasLeftPanel = Boolean(
    showSettings || (showSearchAnimation && searchStage.active) || cameraOn || screenOn
  );

  return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleEndCall, isOpen, toggleMute]);

  // Handle chat panel resize
  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      // Calculate new width based on mouse position
      // Minimum 250px, maximum 376px (current visible size)
      const newWidth = Math.max(250, Math.min(376, window.innerWidth - e.clientX - 10));
      setChatPanelWidth(newWidth);

      // Calculate orb offset (limited to -80 to 80px)
      const offset = Math.max(-80, Math.min(80, (window.innerWidth - e.clientX - newWidth - 500) / 5));
      setOrbOffsetX(offset);
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    const hasLeftPanel = Boolean(
    showSettings || (showSearchAnimation && searchStage.active) || cameraOn || screenOn
  );

  return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing]);

  const startVideoStream = useCallback(
    async (mode: 'camera' | 'screen') => {
      stopVideoShare();
      try {
        const stream =
          mode === 'camera'
            ? await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
                audio: false,
              })
            : await navigator.mediaDevices.getDisplayMedia({
                video: { frameRate: 2 },
                audio: false,
              });

        videoStreamRef.current = stream;
        if (mode === 'camera') setCameraOn(true);
        else setScreenOn(true);

        const track = stream.getVideoTracks()[0];
        if (track) {
          track.onended = () => {
            stopVideoShare();
          };
        }

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }

        if (!canvasRef.current) {
          canvasRef.current = document.createElement('canvas');
        }

        videoTimerRef.current = setInterval(() => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || !canvas || video.readyState < 2) return;

          const maxDim = mode === 'screen' ? 1024 : 640;
          const vw = video.videoWidth || 640;
          const vh = video.videoHeight || 480;
          const scale = Math.min(1, maxDim / Math.max(vw, vh));
          canvas.width = Math.max(1, Math.round(vw * scale));
          canvas.height = Math.max(1, Math.round(vh * scale));

          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.65);
          const base64 = dataUrl.split(',')[1];
          if (base64) {
            clientRef.current?.sendVideoFrame(base64);
          }
        }, 1000);
      } catch {
        setErrorMsg(
          mode === 'camera'
            ? 'Camera access was denied or unavailable.'
            : 'Screen sharing was cancelled or unavailable.',
        );
        stopVideoShare();
      }
    },
    [stopVideoShare],
  );

  const handleSendText = useCallback(() => {
    const raw = chatInput.trim();
    if (!raw) return;

    // Barge in cleanly if bot is speaking when text is sent
    if (playbackRef.current?.isSpeaking()) {
      playbackRef.current.clear();
    }

    const now = Date.now();
    setTimeline((prev) => [
      ...prev,
      {
        id: `live-kb-${now}-${Math.random()}`,
        timestamp: now,
        source: 'keyboard',
        role: 'user',
        text: raw,
      },
    ]);
    setChatInput('');

    if (raw === '/help') {
      setTimeline((prev) => [
        ...prev,
        {
          id: `live-help-${Date.now()}`,
          timestamp: Date.now(),
          source: 'bot',
          role: 'assistant',
          text:
            'Available commands: /search <query>, /browse <goal>, /open <url>, /remind <task>, /email <to> | <subject> | <body>. You can also ask naturally by voice or text.',
        },
      ]);
      return;
    }

    let promptToSend = raw;
    if (raw.startsWith('/search ')) {
      promptToSend = `Use the web_search tool to search for: ${raw.slice(8).trim()}`;
    } else if (raw.startsWith('/browse ')) {
      promptToSend = `Use the browse_web tool to: ${raw.slice(8).trim()}`;
    } else if (raw.startsWith('/open ')) {
      promptToSend = `Use the open_url tool to open: ${raw.slice(6).trim()}`;
    } else if (raw.startsWith('/remind ')) {
      promptToSend = `Use the create_reminder tool for: ${raw.slice(8).trim()}`;
    } else if (raw.startsWith('/email ')) {
      promptToSend = `Use the send_email tool with these details (ask confirmation first): ${raw.slice(7).trim()}`;
    }

    setAgentState('thinking');
    clientRef.current?.sendTextMessage(promptToSend);
  }, [chatInput]);

  const handleFilesDropped = useCallback(
    (files: File[]) => {
      const stamp = Date.now();
      const entries: QueuedFile[] = files.map((file, i) => ({
        id: `${fileKey(file)}-${stamp}-${i}`,
        file,
        progress: 25,
        done: false,
      }));
      setFileQueue((prev) => [...prev, ...entries]);

      files.forEach((file, idx) => {
        const entryId = entries[idx].id;
        const reader = new FileReader();

        reader.onload = () => {
          const result = reader.result;
          if (file.type.startsWith('image/') && typeof result === 'string') {
            const base64 = result.split(',')[1] || '';
            clientRef.current?.sendFileContext({
              name: file.name,
              mimeType: file.type,
              base64,
            });
          } else if (typeof result === 'string') {
            clientRef.current?.sendFileContext({
              name: file.name,
              mimeType: file.type || 'text/plain',
              content: result,
            });
          }

          setFileQueue((prev) =>
            prev.map((q) => (q.id === entryId ? { ...q, progress: 100, done: true } : q)),
          );
          setTimeline((prev) => [
            ...prev,
            {
              id: `file-${Date.now()}-${idx}`,
              timestamp: Date.now(),
              source: 'keyboard',
              role: 'user',
              text: `Shared file: ${file.name}`,
            },
          ]);
          showToast('File shared', `${file.name} was sent to the Live session.`, 'status');
        };

        if (file.type.startsWith('image/')) {
          reader.readAsDataURL(file);
        } else {
          reader.readAsText(file);
        }
      });
    },
    [showToast],
  );

  const slashSuggestions = useMemo(() => {
    if (!chatInput.startsWith('/')) return [];
    const token = chatInput.split(/\s+/)[0].toLowerCase();
    if (chatInput.includes(' ')) return [];
    return SLASH_COMMANDS.filter((c) => c.cmd.startsWith(token));
  }, [chatInput]);

  // Track agent state for animations
  const isThinking = agentState === 'thinking';
  const isListening = agentState === 'listening';
  const isSpeaking = agentState === 'speaking';

  const filteredTimeline = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return timeline;
    return timeline.filter(
      (item) =>
        (item.text || '').toLowerCase().includes(q) ||
        (item.toolName || '').toLowerCase().includes(q) ||
        summarizeArgs(item.args).toLowerCase().includes(q),
    );
  }, [searchQuery, timeline]);

  const hasRunningTool = useMemo(
    () => timeline.some((item) => item.role === 'tool' && item.status === 'running'),
    [timeline],
  );

  if (!isOpen) return null;

  const orbScale = 1 + Math.min(0.32, audioLevel * 0.45);
  const stateLabel =
    agentState === 'idle'
      ? errorMsg
        ? 'Disconnected'
        : 'Connecting'
      : agentState === 'listening'
        ? isMuted
          ? 'Muted'
          : 'Listening'
        : agentState === 'thinking'
          ? 'Thinking'
          : 'Speaking';

  const hasLeftPanel = Boolean(
    showSettings || (showSearchAnimation && searchStage.active) || cameraOn || screenOn
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Aivis Go Live voice and action session"
      className="fixed inset-0 z-50 flex flex-col bg-[var(--bg)] text-[var(--text)]"
    >
      {/* Top bar */}
      <header className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span
            className="inline-block size-2.5 rounded-full bg-[var(--accent)] motion-safe:animate-pulse"
            aria-hidden="true"
          />
          <span className="text-sm font-semibold tracking-tight">Aivis Live</span>
          <span className="hidden text-xs text-[var(--muted)] sm:inline">{statusBanner}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowChatPanel((v) => !v)}
            aria-pressed={showChatPanel}
            aria-label={showChatPanel ? 'Hide live chat and actions' : 'Show live chat and actions'}
            title="Toggle Live Chat & Actions"
            className={`flex h-9 items-center gap-1.5 rounded-[var(--radius-sm)] border px-2.5 text-xs font-medium transition-colors cursor-pointer ${
              showChatPanel
                ? 'border-[var(--accent)] bg-[var(--accent)]/12 text-[var(--text)]'
                : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)]'
            }`}
          >
            <MessageSquare className="size-4" />
            <span className="hidden sm:inline">Chat &amp; Actions</span>
          </button>

          <button
            type="button"
            onClick={() => setShowCaptions((v) => !v)}
            aria-pressed={showCaptions}
            aria-label={showCaptions ? 'Hide live captions' : 'Show live captions'}
            title={showCaptions ? 'Hide captions' : 'Show captions'}
            className="flex size-9 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
          >
            {showCaptions ? <Captions className="size-4" /> : <CaptionsOff className="size-4" />}
          </button>

          <button
            type="button"
            onClick={() => setShowSettings((v) => !v)}
            aria-expanded={showSettings}
            aria-label="Live voice and language settings"
            title="Voice & language settings"
            className="flex size-9 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
          >
            <Settings className="size-4" />
          </button>

          <button
            type="button"
            onClick={handleEndCall}
            aria-label="Close Go Live"
            title="End call (Esc)"
            className="flex size-9 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-2)] transition-colors cursor-pointer"
          >
            <X className="size-4" />
          </button>
        </div>
      </header>

      {/* Toast notification overlay */}
      <div className="pointer-events-none fixed right-4 bottom-24 z-50 w-full max-w-sm">
        <AnimatePresence mode="wait">
          {notification && (
            <div className="pointer-events-auto">
              <HaloPolishedNotification
                key={notification.key}
                messageKey={notification.key}
                title={notification.title}
                description={notification.description}
                politeness={notification.politeness}
                slideFrom="bottom"
                onDismiss={() => setNotification(null)}
              />
            </div>
          )}
        </AnimatePresence>
      </div>

      {/* Main split workspace: Orb stage + collapsible Chat & Actions panel */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Left/Center Voice & Vision Stage */}
        <main className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-4 overflow-y-auto px-6 py-4">
          {/* Echo recommendation & error banners */}
          {(echoWarning || errorMsg) && (
            <div className="flex w-full max-w-xl flex-col gap-2">
              {echoWarning && (
                <div
                  role="status"
                  className="flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-xs text-[var(--text)]"
                >
                  <div className="flex items-center gap-2">
                    <Headphones className="size-4 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                    <span>
                      Echo detected. Using headphones is recommended for cleaner hands-free interruption.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEchoWarning(false)}
                    aria-label="Dismiss headphone recommendation"
                    className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              )}

              {errorMsg && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-[var(--text)]"
                >
                  <span>{errorMsg}</span>
                  <button
                    type="button"
                    onClick={() => void startLiveSession(voice, language)}
                    className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-[var(--accent-contrast)] hover:opacity-90 cursor-pointer"
                  >
                    <RefreshCw className="size-3.5" aria-hidden="true" />
                    Retry
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Main Stage: Centered orb that smoothly shifts slightly right when left-side functions open */}
          <div className="relative flex w-full flex-1 flex-col items-center justify-center gap-6">
            {/* Left-side active functions inside the red-block zone */}
            <AnimatePresence>
              {hasLeftPanel && (
                <motion.div
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.22, ease: 'easeOut' }}
                  className="z-20 flex w-full max-w-[460px] flex-col items-center justify-center gap-4 lg:absolute lg:top-1/2 lg:left-6 lg:w-[min(440px,45%)] lg:-translate-y-1/2"
                >
                  {showSettings && (
                    <div className="w-full rounded-[var(--radius-lg)] border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm">
                      <div className="mb-3 flex items-center justify-between">
                        <h2 className="text-sm font-semibold">Live Settings</h2>
                        <button
                          type="button"
                          onClick={() => setShowSettings(false)}
                          aria-label="Close settings"
                          className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                        >
                          <X className="size-4" />
                        </button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="flex flex-col gap-1 text-xs">
                          <span className="text-[var(--muted)]">Voice</span>
                          <select
                            value={voice}
                            onChange={(e) => {
                              setVoice(e.target.value);
                              void startLiveSession(e.target.value, language);
                            }}
                            className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-sm text-[var(--text)]"
                          >
                            {VOICES.map((v) => (
                              <option key={v.id} value={v.id}>
                                {v.label}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="flex flex-col gap-1 text-xs">
                          <span className="text-[var(--muted)]">Preferred Language</span>
                          <select
                            value={language}
                            onChange={(e) => {
                              setLanguage(e.target.value);
                              void startLiveSession(voice, e.target.value);
                            }}
                            className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-sm text-[var(--text)]"
                          >
                            {LANGUAGES.map((l) => (
                              <option key={l.id} value={l.id}>
                                {l.label}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="flex items-center justify-between gap-2 text-xs sm:col-span-2 pt-1">
                          <span className="text-[var(--muted)]">Show Aivis {SEARCH_ENGINE_NAME} animation</span>
                          <input
                            type="checkbox"
                            checked={showSearchAnimation}
                            onChange={(e) => setShowSearchAnimation(e.target.checked)}
                            className="size-4 accent-[var(--accent)] cursor-pointer"
                          />
                        </label>

                        <label className="flex flex-col gap-1 text-xs sm:col-span-2">
                          <span className="text-[var(--muted)]">Animation speed</span>
                          <select
                            value={animationSpeed}
                            onChange={(e) => setAnimationSpeed(e.target.value as AnimationSpeed)}
                            className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-sm text-[var(--text)]"
                          >
                            <option value="slow">Slow</option>
                            <option value="normal">Normal</option>
                            <option value="fast">Fast</option>
                          </select>
                        </label>
                      </div>
                    </div>
                  )}

                  {showSearchAnimation && searchStage.active && (
                    <div className="w-full space-y-2">
                      <div className="flex items-center justify-center gap-2 text-xs text-[var(--muted)]">
                        <span className="inline-block size-2 rounded-full bg-[var(--accent)] animate-pulse" />
                        <span>{stateLabel} · {SEARCH_ENGINE_NAME}</span>
                      </div>
                      <SearchStage
                        state={searchStage}
                        speed={animationSpeed}
                        onSkip={() => setSearchStage((s) => ({ ...s, active: false, phase: 'idle' }))}
                      />
                    </div>
                  )}

                  {(cameraOn || screenOn) && (
                    <div className="overflow-hidden rounded-lg border-2 border-[var(--accent)]/50 bg-black shadow-lg">
                      <video
                        ref={(el) => {
                          videoRef.current = el;
                          if (el && videoStreamRef.current && el.srcObject !== videoStreamRef.current) {
                            el.srcObject = videoStreamRef.current;
                            void el.play().catch(() => {});
                          }
                        }}
                        muted
                        playsInline
                        autoPlay
                        className="h-36 w-56 object-cover sm:h-44 sm:w-64"
                      />
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* LiveOrb + SantaHat (stays centered; shifts slightly right with smooth animation when left functions open) */}
            <motion.div
              animate={{ x: hasLeftPanel ? 185 : 0 }}
              transition={{ type: 'spring', stiffness: 260, damping: 28 }}
              className="flex shrink-0 flex-col items-center justify-center pt-16 max-lg:!transform-none"
            >
              <div className="relative h-[200px] w-[200px]">
                <SantaHat className="pointer-events-none absolute -top-[116px] -left-[30px] z-10 w-[224px] -rotate-[2deg]" />
                <div className="flex items-center justify-center">
                  <LiveOrb
                    variant={isSpeaking ? 'webgl' : 'white'}
                    size={200}
                    interactive={true}
                    blink={true}
                  />
                </div>
              </div>
              <div className="mt-6 text-center">
                <p className="text-base font-medium tracking-tight" aria-live="polite">
                  {stateLabel}
                </p>
                <p className="mt-0.5 text-xs text-[var(--muted)]">
                  <kbd className="rounded border border-[var(--border)] px-1 py-0.5 font-mono">Space</kbd> to{' '}
                  {isMuted ? 'unmute' : 'mute'} ·{' '}
                  <kbd className="rounded border border-[var(--border)] px-1 py-0.5 font-mono">Esc</kbd> to end
                </p>
              </div>
            </motion.div>
          </div>

          {/* Compact live captions preview when chat panel is collapsed */}
          {showCaptions && !showChatPanel && (liveUserDraft || liveBotDraft) && (
            <div
              aria-live="polite"
              className="w-full max-w-lg rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm"
            >
              {liveUserDraft && (
                <p className="text-[var(--muted)]">
                  <span className="font-medium text-[var(--text)]">You:</span> {liveUserDraft}
                </p>
              )}
              {liveBotDraft && (
                <p className="mt-1 text-[var(--text)]">
                  <span className="font-medium text-[var(--accent)]">Aivis:</span> {liveBotDraft}
                </p>
              )}
            </div>
          )}
        </main>

        {/* Right/Bottom Collapsible Live Chat + Actions Panel */}
        {showChatPanel && (
          <aside
            aria-label="Live chat and agent actions"
            className="flex flex-col border-t border-[var(--border)] bg-[var(--surface)] h-[50vh] lg:h-auto lg:border-t-0 lg:border-l relative"
            style={{ width: `${chatPanelWidth}px` }}
          >
            {/* Resize Handle */}
            <div
              onMouseDown={() => setIsResizing(true)}
              className="absolute left-0 top-0 bottom-0 w-1 bg-[var(--border)] hover:bg-[var(--accent)] hover:w-2 transition-all cursor-col-resize group lg:flex hidden"
              title="Drag to resize chat panel"
            />
            
            {/* Panel Search Bar (HaloSearchInput) */}
            <div className="border-b border-[var(--border)] p-3">
              <HaloSearchInput
                aria-label="Search live timeline or actions"
                placeholder="Search timeline or actions…"
                value={searchQuery}
                isLoading={hasRunningTool}
                loadingText="Working on it…"
                onChange={(e) => setSearchQuery(e.target.value)}
                onClear={() => setSearchQuery('')}
              />
            </div>

            {/* Browser Agent Live Progress Card */}
            {browserProgress && (
              <BrowserProgressCard
                progress={browserProgress}
                onCancel={() => {
                  // Find the running browse_web tool call and cancel it
                  const runningBrowse = timeline.find(
                    (item) => item.role === 'tool' && item.toolName === 'browse_web' && item.status === 'running'
                  );
                  if (runningBrowse?.callId) {
                    clientRef.current?.cancelTool(runningBrowse.callId);
                  }
                  setBrowserProgress(null);
                }}
              />
            )}

            {/* Phase 1: Video Capture Preview */}
            <VideoPreview
              onFrameCapture={(base64) => {
                clientRef.current?.sendVideoFrame(base64);
              }}
              onStatusChange={(status) => {
                if (status === 'error') {
                  setErrorMsg('Video capture error. Check console for details.');
                }
              }}
              onError={(error) => {
                setErrorMsg(error.message);
              }}
              quality={0.65}
            />

            {/* Unified Timeline */}
            <div className="flex-1 space-y-3 overflow-y-auto p-3 text-sm">
              {filteredTimeline.length === 0 && !liveUserDraft && !liveBotDraft ? (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <p className="text-xs text-[var(--muted)]">
                    Speak, type a message, use <code className="font-mono">/search</code>, or drop a file below.
                  </p>
                  <SquigglyArrow
                    variant="smooth"
                    direction="down"
                    width={96}
                    height={36}
                    className="mt-2 text-[var(--accent)] opacity-70"
                  />
                </div>
              ) : null}

              {filteredTimeline.map((item) => {
                // Handle music card items
                if (item.role === 'music' && item.musicData) {
                  return (
                    <div key={item.id} className="flex flex-col items-start">
                      <div className="mb-2 flex items-center gap-1.5 text-[11px] text-[var(--muted)]">
                        <Music className="size-3 text-[var(--accent)]" aria-hidden="true" />
                        <span>Music Search</span>
                        <span>·</span>
                        <span>{formatClock(item.timestamp)}</span>
                      </div>
                      <div className="w-full">
                        <ExpandableCardMusic
                          tracks={item.musicData.tracks}
                          query={item.musicData.query}
                        />
                      </div>
                    </div>
                  );
                }

                if (item.role === 'tool') {
                  const rawResult: any = item.result;
                  const innerResult: any = rawResult?.untrustedToolData ?? rawResult;
                  const hasNestedError = Boolean(
                    item.error ||
                    rawResult?.ok === false ||
                    rawResult?.success === false ||
                    innerResult?.ok === false ||
                    innerResult?.success === false ||
                    innerResult?.error
                  );
                  const status: ToolActionStatus =
                    item.status === 'success' && hasNestedError
                      ? 'failed'
                      : item.status || 'pending';
                  const hasLeftPanel = Boolean(
    showSettings || (showSearchAnimation && searchStage.active) || cameraOn || screenOn
  );

  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[var(--border)] bg-[var(--bg)] p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold">
                          <Wrench className="size-3.5 text-[var(--accent)]" aria-hidden="true" />
                          <span className="font-mono">{item.toolName}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-medium uppercase ${
                              status === 'success'
                                ? 'bg-emerald-500/15 text-emerald-500'
                                : status === 'failed' || status === 'denied'
                                  ? 'bg-red-500/15 text-red-500'
                                  : status === 'running'
                                    ? 'bg-amber-500/15 text-amber-500'
                                    : 'bg-[var(--surface-2)] text-[var(--muted)]'
                            }`}
                          >
                            {status === 'running' ? 'Working…' : status}
                          </span>
                          <span className="text-[10px] text-[var(--muted)]">
                            {formatClock(item.timestamp)}
                          </span>
                        </div>
                      </div>

                      <p className="mt-1.5 break-words font-mono text-[11px] text-[var(--muted)]">
                        {summarizeArgs(item.args)}
                      </p>

                      {item.status === 'pending' && (
                        <div className="mt-2.5 flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2">
                          <ShieldAlert className="size-4 shrink-0 text-amber-500" aria-hidden="true" />
                          <span className="flex-1 text-xs">Approve this action?</span>
                          <button
                            type="button"
                            onClick={() => item.callId && clientRef.current?.approveTool(item.callId)}
                            className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 py-1 text-xs font-medium text-[var(--accent-contrast)] hover:opacity-90 cursor-pointer"
                          >
                            <Check className="size-3" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => item.callId && clientRef.current?.denyTool(item.callId)}
                            className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
                          >
                            <XCircle className="size-3" />
                            Deny
                          </button>
                        </div>
                      )}

                      {item.status === 'running' && (
                        <div className="mt-2 flex items-center justify-between gap-2 text-xs text-[var(--muted)]">
                          <span className="inline-flex items-center gap-1.5">
                            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                            Working on it…
                          </span>
                          <button
                            type="button"
                            onClick={() => item.callId && clientRef.current?.cancelTool(item.callId)}
                            className="rounded border border-[var(--border)] px-2 py-0.5 text-[11px] hover:bg-[var(--surface-2)] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      )}

                      {status === 'success' && item.result !== undefined && (
                        item.toolName === 'browse_web'
                          ? <BrowseResultsCard result={item.result as BrowseToolResult} />
                          : item.toolName === 'internet_king_search'
                            ? (() => {
                                const data: any = (item.result as any)?.untrustedToolData ?? item.result;
                                const providers: Array<{ id: string; label: string; status: string; count: number; latencyMs: number }> =
                                  Array.isArray(data?.providers) ? data.providers : [];
                                const sources: Array<{ title: string; url: string; domain?: string; favicon?: string; snippet?: string }> =
                                  Array.isArray(data?.results) ? data.results : [];
                                const queriesCount = Array.isArray(data?.queries) ? data.queries.length : 1;
                                const durationSec = typeof data?.durationMs === 'number' ? (data.durationMs / 1000).toFixed(1) : null;
                                const hasLeftPanel = Boolean(
    showSettings || (showSearchAnimation && searchStage.active) || cameraOn || screenOn
  );

  return (
                                  <div className="mt-2 space-y-2 text-xs">
                                    <div className="flex items-center justify-between text-[11px] text-[var(--muted)]">
                                      <span>
                                        {data?.engineName || SEARCH_ENGINE_NAME} · Searched {queriesCount} {queriesCount === 1 ? 'query' : 'queries'} · Read {data?.pagesReadCount ?? 0} pages
                                      </span>
                                      {durationSec && <span className="font-mono">{durationSec}s</span>}
                                    </div>
                                    {providers.length > 0 && (
                                      <div className="flex flex-wrap gap-1">
                                        {providers.filter((p) => p.status !== 'skipped').map((p) => (
                                          <span
                                            key={p.id}
                                            className={`rounded px-1.5 py-0.5 text-[10px] ${
                                              p.status === 'failed'
                                                ? 'bg-red-500/15 text-red-400'
                                                : 'bg-[var(--surface)] text-[var(--muted)]'
                                            }`}
                                          >
                                            {p.label}: {p.status === 'failed' ? 'FAILED' : `${p.count} (${p.latencyMs}ms)`}
                                          </span>
                                        ))}
                                      </div>
                                    )}
                                    {sources.slice(0, 5).map((s, idx) => (
                                      <a
                                        key={s.url + idx}
                                        href={s.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex items-start gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2 hover:border-[var(--accent)]/60 transition-colors"
                                      >
                                        {s.favicon ? (
                                          <img src={s.favicon} alt="" className="mt-0.5 size-3.5 shrink-0 rounded-sm" />
                                        ) : (
                                          <Globe className="mt-0.5 size-3.5 shrink-0 text-[var(--muted)]" />
                                        )}
                                        <div className="min-w-0 flex-1">
                                          <p className="truncate font-medium text-[var(--text)]">{s.title}</p>
                                          <p className="truncate text-[10px] text-[var(--muted)]">{s.domain || s.url}</p>
                                        </div>
                                        <ExternalLink className="size-3 shrink-0 text-[var(--muted)]" />
                                      </a>
                                    ))}
                                    {item.callId && (
                                      <button
                                        type="button"
                                        onClick={() => clientRef.current?.retryTool(item.callId!)}
                                        className="inline-flex items-center gap-1 rounded border border-[var(--border)] px-2 py-0.5 text-[11px] text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
                                      >
                                        <RefreshCw className="size-3" />
                                        Run again
                                      </button>
                                    )}
                                  </div>
                                );
                              })()
                          : (
                            <div className="mt-2 space-y-2">
                              {(() => {
                                const targetUrl =
                                  (item.result as any)?.untrustedToolData?.url ||
                                  (item.result as any)?.url;
                                if (typeof targetUrl === 'string' && /^https?:\/\//i.test(targetUrl)) {
                                  return (
                                    <a
                                      href={targetUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--signal)] text-[var(--signal-ink)] px-3 py-1.5 text-xs font-semibold hover:opacity-90 transition-opacity"
                                    >
                                      <span>Open / Watch ↗</span>
                                    </a>
                                  );
                                }
                                return null;
                              })()}
                              <pre className="max-h-28 overflow-auto rounded-lg bg-[var(--surface)] p-2 font-mono text-[11px] text-[var(--text)]">
                                {JSON.stringify(item.result, null, 2)}
                              </pre>
                            </div>
                          )
                      )}

                      {status === 'failed' && (
                        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-red-500/10 px-2.5 py-1.5 text-xs text-red-400">
                          <span className="truncate">
                            {item.error ||
                              (item.result as any)?.untrustedToolData?.error ||
                              (item.result as any)?.error ||
                              'Action failed'}
                          </span>
                          <button
                            type="button"
                            onClick={() => item.callId && clientRef.current?.retryTool(item.callId)}
                            className="inline-flex shrink-0 items-center gap-1 rounded bg-[var(--surface)] px-2 py-0.5 text-[11px] text-[var(--text)] hover:bg-[var(--surface-2)] cursor-pointer"
                          >
                            <RefreshCw className="size-3" />
                            Retry
                          </button>
                        </div>
                      )}
                    </div>
                  );
                }

                const isUser = item.role === 'user';
                const hasLeftPanel = Boolean(
    showSettings || (showSearchAnimation && searchStage.active) || cameraOn || screenOn
  );

  return (
                  <div
                    key={item.id}
                    className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                  >
                    <div className="mb-0.5 flex items-center gap-1.5 text-[11px] text-[var(--muted)]">
                      {item.source === 'mic' ? (
                        <Mic className="size-3" aria-hidden="true" />
                      ) : item.source === 'keyboard' ? (
                        <Keyboard className="size-3" aria-hidden="true" />
                      ) : (
                        <Bot className="size-3 text-[var(--accent)]" aria-hidden="true" />
                      )}
                      <span>{isUser ? 'You' : 'Aivis'}</span>
                      <span>·</span>
                      <span>{formatClock(item.timestamp)}</span>
                    </div>
                    <div
                      className={`max-w-[90%] rounded-xl px-3 py-2 leading-relaxed whitespace-pre-wrap ${
                        isUser
                          ? 'bg-[var(--surface-2)] text-[var(--text)]'
                          : 'border border-[var(--border)] bg-[var(--bg)] text-[var(--text)]'
                      }`}
                    >
                      {item.text}
                    </div>
                  </div>
                );
              })}

              {liveUserDraft && (
                <div className="flex flex-col items-end opacity-80">
                  <div className="mb-0.5 flex items-center gap-1 text-[11px] text-[var(--muted)]">
                    <Mic className="size-3" />
                    <span>You (speaking…)</span>
                  </div>
                  <div className="max-w-[90%] rounded-xl bg-[var(--surface-2)] px-3 py-2">
                    {liveUserDraft}
                  </div>
                </div>
              )}

              {liveBotDraft && (
                <div className="flex flex-col items-start">
                  <div className="mb-0.5 flex items-center gap-1 text-[11px] text-[var(--muted)]">
                    <Bot className="size-3 text-[var(--accent)]" />
                    <span>Aivis</span>
                  </div>
                  <div className="max-w-[90%] rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2">
                    {liveBotDraft}
                  </div>
                </div>
              )}

              <div ref={timelineEndRef} />
            </div>

            {/* Optional File Dropzone (HaloDropzone) */}
            {showDropzone && (
              <div className="space-y-2 border-t border-[var(--border)] bg-[var(--bg)]/60 p-3">
                <div className="flex items-center justify-between text-xs text-[var(--muted)]">
                  <span className="flex items-center gap-1.5 font-medium text-[var(--text)]">
                    Share files in Live session
                    <ExternalLink className="size-3 text-[var(--accent)]" />
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowDropzone(false)}
                    className="hover:text-[var(--text)] cursor-pointer"
                  >
                    Hide
                  </button>
                </div>
                <HaloDropzone
                  accept="image/*,application/pdf,text/plain,application/json,text/markdown,.csv"
                  formatHint="Images, TXT, JSON, Markdown, CSV"
                  multiple
                  translucent
                  onFiles={handleFilesDropped}
                />
                <DropzoneUploadFileList
                  items={fileQueue}
                  onRemove={(id) => setFileQueue((prev) => prev.filter((q) => q.id !== id))}
                />
              </div>
            )}

            {/* Chat Input with Slash Command Autocomplete */}
            <div className="relative border-t border-[var(--border)] p-3">
              {slashSuggestions.length > 0 && (
                <div
                  role="listbox"
                  aria-label="Slash commands"
                  className="absolute right-3 bottom-full left-3 mb-1.5 overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--surface)] shadow-lg"
                >
                  {slashSuggestions.map((s, idx) => (
                    <button
                      key={s.cmd}
                      type="button"
                      onClick={() => {
                        setChatInput(`${s.cmd} `);
                        chatTextareaRef.current?.focus();
                      }}
                      className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                        idx === slashIndex
                          ? 'bg-[var(--surface-2)] text-[var(--text)]'
                          : 'text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
                      }`}
                    >
                      <span>
                        <span className="font-mono font-semibold text-[var(--accent)]">{s.cmd}</span>{' '}
                        <span className="font-mono text-[11px] opacity-75">{s.argsHint}</span>
                      </span>
                      <span className="truncate pl-2 text-[11px]">{s.desc}</span>
                    </button>
                  ))}
                </div>
              )}

              <div className="flex items-end gap-2 rounded-xl border border-[var(--border)] bg-[var(--bg)] p-2 focus-within:ring-2 focus-within:ring-[var(--accent)]/40">
                <button
                  type="button"
                  onClick={() => setShowDropzone((v) => !v)}
                  aria-pressed={showDropzone}
                  aria-label="Attach or drop files"
                  title="Drop files into Live session"
                  className={`flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors cursor-pointer ${
                    showDropzone
                      ? 'bg-[var(--accent)]/15 text-[var(--accent)]'
                      : 'text-[var(--muted)] hover:bg-[var(--surface-2)] hover:text-[var(--text)]'
                  }`}
                >
                  <Paperclip className="size-4" />
                </button>

                <textarea
                  ref={chatTextareaRef}
                  rows={1}
                  value={chatInput}
                  onChange={(e) => {
                    setChatInput(e.target.value);
                    setSlashIndex(0);
                  }}
                  onKeyDown={(e) => {
                    if (slashSuggestions.length > 0) {
                      if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        setSlashIndex((i) => (i + 1) % slashSuggestions.length);
                        return;
                      }
                      if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        setSlashIndex((i) => (i - 1 + slashSuggestions.length) % slashSuggestions.length);
                        return;
                      }
                      if (e.key === 'Tab') {
                        e.preventDefault();
                        setChatInput(`${slashSuggestions[slashIndex].cmd} `);
                        return;
                      }
                    }

                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleSendText();
                    }
                  }}
                  placeholder="Type a message or /command…"
                  aria-label="Type message or slash command in Live mode"
                  className="max-h-28 flex-1 resize-none bg-transparent py-1.5 text-sm text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none"
                />

                <button
                  type="button"
                  onClick={handleSendText}
                  disabled={!chatInput.trim()}
                  aria-label="Send message"
                  className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-[var(--accent)] text-[var(--accent-contrast)] disabled:opacity-40 hover:opacity-90 transition-opacity cursor-pointer"
                >
                  <Send className="size-4" />
                </button>
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Bottom control bar */}
      <footer className="flex items-center justify-center gap-3 border-t border-[var(--border)] bg-[var(--surface)] px-4 py-3">
        <button
          type="button"
          onClick={toggleMute}
          aria-pressed={isMuted}
          aria-label={isMuted ? 'Unmute microphone' : 'Mute microphone'}
          title={isMuted ? 'Unmute (Space)' : 'Mute (Space)'}
          className={`flex size-11 items-center justify-center rounded-full border transition-colors cursor-pointer ${
            isMuted
              ? 'border-red-500/40 bg-red-500/15 text-red-500'
              : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:bg-[var(--surface-2)]'
          }`}
        >
          {isMuted ? <MicOff className="size-5" /> : <Mic className="size-5" />}
        </button>

        <button
          type="button"
          onClick={() => (cameraOn ? stopVideoShare() : void startVideoStream('camera'))}
          aria-pressed={cameraOn}
          aria-label={cameraOn ? 'Turn off camera' : 'Turn on camera'}
          title={cameraOn ? 'Stop camera' : 'Share camera'}
          className={`flex size-11 items-center justify-center rounded-full border transition-colors cursor-pointer ${
            cameraOn
              ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
              : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:bg-[var(--surface-2)]'
          }`}
        >
          {cameraOn ? <Camera className="size-5" /> : <CameraOff className="size-5" />}
        </button>

        <button
          type="button"
          onClick={() => (screenOn ? stopVideoShare() : void startVideoStream('screen'))}
          aria-pressed={screenOn}
          aria-label={screenOn ? 'Stop screen sharing' : 'Share screen'}
          title={screenOn ? 'Stop screen share' : 'Share screen'}
          className={`flex size-11 items-center justify-center rounded-full border transition-colors cursor-pointer ${
            screenOn
              ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent)]'
              : 'border-[var(--border)] bg-[var(--bg)] text-[var(--text)] hover:bg-[var(--surface-2)]'
          }`}
        >
          <MonitorUp className="size-5" />
        </button>

        <button
          type="button"
          onClick={handleEndCall}
          aria-label="End Live call"
          title="End call (Esc)"
          className="flex h-11 items-center gap-2 rounded-full bg-red-600 px-5 text-sm font-medium text-white hover:bg-red-700 transition-colors cursor-pointer"
        >
          <PhoneOff className="size-4" aria-hidden="true" />
          <span>End</span>
        </button>
      </footer>

      {/* BrowserPanel - Advanced Phase 3 */}
      <BrowserPanel
        isOpen={browserPanelOpen}
        screenshotBase64={browserAgent.state.screenshotBase64}
        cursorState={browserAgent.state.cursorState}
        actionHistory={browserAgent.state.actionHistory}
        isLive={browserAgent.state.isActive}
        error={browserAgent.state.lastError}
        viewportWidth={1280}
        viewportHeight={720}
        onToggleOpen={setBrowserPanelOpen}
        title="Browser Agent (Phase 3)"
      />

      {/* Aivis Cursor - Phase 5 */}
      <AivisCursor
        x={cursorState.x}
        y={cursorState.y}
        clicking={cursorState.clicking}
        typing={cursorState.typing}
        visible={cursorState.visible && browserProgress !== null}
        label="Aivis"
      />
    </div>
  );
};
