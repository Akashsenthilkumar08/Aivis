
import { ShareButton } from "../../chat/ShareButton";
import { ShareModal } from "../../chat/ShareModal";
import { RainbowButtonProjection } from "../../ui/rainbow-button-projection";

// ==========================================
// ASSISTANT SUGGESTIONS API (Quick Start & Welcome)

// ==========================================
export interface SuggestionItem {
  title: string;
  label: string;
  prompt: string;
}

const DEFAULT_SUGGESTIONS: SuggestionItem[] = [
  {
    title: 'Code Studio (Online IDE)',
    label: 'Write and run multi-language code',
    prompt: 'Write a Python program to calculate prime numbers and show how to run it in the Code Studio IDE',
  },
  {
    title: 'Interactive 2D Game',
    label: 'Playable Canvas web application',
    prompt: 'Create a complete interactive 2-player chess or maze game in HTML5 Canvas that I can play right here',
  },
  {
    title: 'React Hooks Guide',
    label: 'useState, useEffect & custom hooks',
    prompt: 'Explain React hooks like useState and useEffect with practical, clear code examples',
  },
  {
    title: 'Quantum Computing',
    label: 'Qubits, superposition & entanglement',
    prompt: 'Explain quantum computing and superposition in simple terms with everyday analogies',
  },
  {
    title: 'Tell me a joke',
    label: 'Developer humor & fun',
    prompt: 'Tell me a clever programming joke about debugging and code reviews',
  },
  {
    title: 'Travel Itinerary',
    label: 'Visiting Tokyo, Japan',
    prompt: 'Give me travel tips and a 3-day itinerary for visiting Tokyo, Japan',
  },
];

import React, { useState, useEffect, useRef } from 'react';
import {
  Agent,
  ChatMessage,
  ChatSession,
  CollaborationMode,
} from '../../../types/chat';
import {
  DEFAULT_AGENTS,
  STARTER_PROMPTS,
  generateLocalAgentResponse,
} from '../../../utils/agents';
import { MessageItem } from '../../chat/MessageItem';
import { AgentPill } from '../../chat/AgentPill';
import { AgentSettingsModal } from '../../chat/AgentSettingsModal';
import { ResearchTrace } from '../../chat/ResearchTrace';
import {
  createInitialResearchState,
  researchReducer,
  type ResearchEvent,
  type ResearchTreeState,
} from '../../../types/research';
import { ComposerPanel, PermissionMode, ReasoningEffort } from '../composer-panel/composer-panel';
import { MODEL_STORAGE_KEY, recordRecentModelId } from '../composer-panel/model-selector';
import { callBrowserOllamaChat, probeBrowserOllama } from '../../../lib/localOllama';
import {
  createConversation,
  saveConversationMessages,
} from '../../../lib/conversationsService';
import { analyzeImagesWithAI } from '../../../lib/visionService';
import type { ModelInfo, UsageTier, UsageTierStatus } from '../../../types/models';
import { ChapterScrubber, type Chapter } from '../../ui/chapter-scrubber';
import { WelcomeCanvas } from '../welcome-canvas';
import { SelectionShineOverlay } from '../../chat/SelectionShineOverlay';
import DynamicNotch, { type NotchState } from '../../../../components/ui/dynamic-notch-activity-indicator';
import { toNotchState } from '../../../utils/notchMapper';
import { VoiceModeOverlay } from '../../voice/VoiceModeOverlay';
import { LiveUI, type LiveTranscriptTurn } from '../../../live/LiveUI';
import { SuggestionPills } from '../composer-panel/suggestion-pills';
import { ComposerAttachment } from '../composer-panel/composer-attachments';
import { useChatRuntime } from '@assistant-ui/ai-sdk';
import { WebSearch, WebSearchStep } from '../web-search/web-search';
import { RiGlobalLine, RiSearchLine, RiLightbulbLine } from '@remixicon/react';
import {
  AlertCircle,
  ArrowDown,
  Clock,
  X,
} from 'lucide-react';

function getAivisUserId(user?: { id?: string; email?: string } | null): string {
  if (user?.id) return user.id;
  if (user?.email) return user.email.toLowerCase().trim();
  return '';
}

function formatPopupReset(resetAt?: number): string | null {
  if (!resetAt) return null;
  const diff = Math.max(0, resetAt - Date.now());
  const totalMin = Math.ceil(diff / 60000);
  const hrs = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${Math.max(1, mins)}m`;
}

const STORAGE_KEY_AGENTS = 'nexus_multiagent_agents_v1';

import { isCasualGreetingOrSimpleMessage, getTopicRealWebSources } from '../../../utils/query-classifier';
import { formatSmartChatTitle } from '../../../utils/title-generator';
import {
  Reasoning,
  ReasoningContent,
  ReasoningTrigger,
} from '@/components/ai-elements/reasoning';

/* ── Topic Navigator Rail ─────────────────────────────────────────── */
const TopicNavigator: React.FC<{ messages: ChatMessage[] }> = ({ messages }) => {
  const userTopics = messages.filter((m) => m.role === 'user');
  if (userTopics.length === 0) return null;

  const handleClick = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  return (
    <div className="w-28 shrink-0 hidden md:flex flex-col gap-1 py-6 pr-2 overflow-y-auto overscroll-contain scrollbar-hide">
      <span className="text-[9px] uppercase tracking-widest text-slate-500 font-semibold px-1.5 mb-1 select-none">
        Topics
      </span>
      {userTopics.map((msg) => {
        const label =
          typeof msg.content === 'string'
            ? msg.content.slice(0, 25) + (msg.content.length > 25 ? '…' : '')
            : 'Topic';
        return (
          <button
            key={msg.id}
            onClick={() => handleClick(msg.id)}
            title={typeof msg.content === 'string' ? msg.content : 'Topic'}
            className="text-left text-[10px] leading-tight text-slate-400 hover:text-slate-100 px-1.5 py-1 rounded-md hover:bg-slate-800/70 transition-colors truncate cursor-pointer"
          >
            {label}
          </button>
        );
      })}
    </div>
  );
};

interface MultiAgentChatProps {
  sessions?: ChatSession[];
  setSessions?: React.Dispatch<React.SetStateAction<ChatSession[]>>;
  activeSessionId?: string;
  setActiveSessionId?: (id: string) => void;
  onNewSession?: () => void;
  user?: { name: string; email: string } | null;
}

function buildActiveSearchSteps(userPrompt: string): WebSearchStep[] {
  const clean = userPrompt.trim().replace(/^['"\s]+|['"\s]+$/g, '');
  const shortQuery = clean.length > 45 ? clean.slice(0, 42) + '...' : clean;
  const { sources, domain1, domain2 } = getTopicRealWebSources(userPrompt);

  return [
    {
      label: `Ran ${sources.length > 0 ? 3 : 1} searches`,
      icon: RiSearchLine,
    },
    {
      label: `Searching for ${shortQuery}`,
      icon: RiLightbulbLine,
      meta: `${sources.length} results`,
      sources: sources.map((s) => ({
        title: s.title,
        domain: s.domain,
        brand: s.domain, // rendered as real official website logo!
        href: s.href,
      })),
    },
    {
      label: `Searched ${domain1} for`,
      query: `${shortQuery.slice(0, 30)} specs & guides`,
      brand: domain1,
      meta: '5 articles',
    },
    {
      label: `Searched ${domain2} for`,
      query: `${shortQuery.slice(0, 30)} overview`,
      brand: domain2,
      meta: '8 sources',
    },
    {
      label: 'Reading the strongest verified sources',
      icon: RiLightbulbLine,
    },
  ];
}



function mapBackendSearchSteps(backendSteps: any[]): WebSearchStep[] {
  if (!backendSteps || !Array.isArray(backendSteps)) return [];
  const mapped: WebSearchStep[] = backendSteps.map((step) => {
    let icon = step.icon;
    if (!icon) {
      if (step.iconName === 'RiSearchLine' || step.label?.toLowerCase().startsWith('ran ')) {
        icon = RiSearchLine;
      } else if (!step.brand) {
        icon = RiLightbulbLine;
      }
    }
    return {
      label: step.label,
      icon,
      brand: step.brand,
      query: step.query,
      meta: step.meta,
      sources: step.sources?.map((s: any) => ({
        title: s.title,
        href: s.href,
        domain: s.domain,
        brand: s.brand,
        snippet: s.snippet,
      })),
    };
  });

  if (
    mapped.length > 0 &&
    !mapped[0].label.toLowerCase().includes("ran ") &&
    !mapped[0].label.toLowerCase().includes("search")
  ) {
    return [{ label: `Ran ${mapped.length} searches`, icon: RiSearchLine }, ...mapped];
  }
  return mapped;
}



export const MultiAgentChat: React.FC<MultiAgentChatProps> = ({
  sessions: propSessions,
  setSessions: propSetSessions,
  activeSessionId: propActiveSessionId,
  setActiveSessionId: propSetActiveSessionId,
  user,
}) => {
  // useChatRuntime available for future assistant-ui integration
  // const runtime = useChatRuntime();
  // State: Agents
  const [agents, setAgents] = useState<Agent[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_AGENTS);
      if (saved) return JSON.parse(saved);
    } catch {}
    return DEFAULT_AGENTS;
  });

  // Save agents to storage
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY_AGENTS, JSON.stringify(agents));
  }, [agents]);

  // State: Sessions (strictly empty until authenticated user's DB conversations are loaded by App.tsx)
  const [internalSessions, setInternalSessions] = useState<ChatSession[]>([]);

  const [internalActiveSessionId, setInternalActiveSessionId] = useState<string>('');

  const sessions = propSessions ?? internalSessions;
  const setSessions = propSetSessions ?? setInternalSessions;
  const activeSessionId = propActiveSessionId ?? internalActiveSessionId;
  const setActiveSessionId = propSetActiveSessionId ?? setInternalActiveSessionId;

  const activeSession =
    activeSessionId ? sessions.find((s) => s.id === activeSessionId) : undefined;

  // Mode and active agent
  const mode = activeSession?.mode || 'roundtable';
  const selectedAgentIds = activeSession?.selectedAgentIds || ['nova', 'codex', 'sentinel'];
  const activeAgentId = activeSession?.activeAgentId || 'nova';
  const activeAgent = agents.find((a) => a.id === activeAgentId) || agents[0];

  // UI state
  const [isProcessing, setIsProcessing] = useState(false);
  const isProcessingRef = useRef(false);
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;
  const [messageQueue, setMessageQueue] = useState<
    Array<{
      id: string;
      prompt: string;
      attachments?: ComposerAttachment[];
      options?: { mode?: PermissionMode; model?: string; effort?: ReasoningEffort };
      sessionId?: string;
    }>
  >([]);
  const [activePrompt, setActivePrompt] = useState<string>('');
  const [processingElapsed, setProcessingElapsed] = useState(0);
  const [currentSearchSteps, setCurrentSearchSteps] = useState<WebSearchStep[]>([]);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [selectedAgentForModal, setSelectedAgentForModal] = useState<Agent | null>(null);
  const [currentlySpeakingAgentId, setCurrentlySpeakingAgentId] = useState<string | null>(null);
  const [isLiveApiBackend, setIsLiveApiBackend] = useState(false);
  const [availableModels, setAvailableModels] = useState<ModelInfo[]>([]);
  const [noTokenModelIds, setNoTokenModelIds] = useState<string[]>([]);
  const [usage, setUsage] = useState<Record<UsageTier, UsageTierStatus> | null>(null);
  const [limitPopup, setLimitPopup] = useState<{
    title: string;
    message: string;
    resetAt?: number;
    tier?: UsageTier;
  } | null>(null);
  const [modelSelectorOpen, setModelSelectorOpen] = useState(false);
  const [forceResearchMode, setForceResearchMode] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [imageMode, setImageMode] = useState(false);
  const [activeModel, setActiveModel] = useState<string>(() => {
    try {
      return localStorage.getItem(MODEL_STORAGE_KEY) || 'auto';
    } catch {
      return 'auto';
    }
  });
  const [activeEffort, setActiveEffort] = useState<ReasoningEffort>('High');
  const [streamingReasoning, setStreamingReasoning] = useState('');

  const [ollamaAvailable, setOllamaAvailable] = useState(false);
  const [autoFallbackLocal, setAutoFallbackLocal] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('aivis_auto_fallback_local');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });

  const handleAutoFallbackLocalChange = (val: boolean) => {
    setAutoFallbackLocal(val);
    try {
      localStorage.setItem('aivis_auto_fallback_local', val ? '1' : '0');
    } catch {}
  };

  const refreshModels = async (force = false) => {
    let serverModels: ModelInfo[] = [];
    let serverOllama = false;
    try {
      const res = await fetch(force ? '/api/models?refresh=1' : '/api/models');
      if (res.ok) {
        const data = await res.json();
        serverOllama = Boolean(data.ollamaAvailable);
        if (Array.isArray(data.models)) {
          serverModels = data.models;
        }
      }
    } catch (e) {
      console.warn('Failed to fetch /api/models:', e);
    }

    // Also probe local Ollama directly from the user's browser so offline Llama
    // works even when the app is hosted on Render or another cloud server.
    let mergedModels: ModelInfo[] = [...serverModels];
    let localAvailable = serverOllama;
    try {
      const browserOllama = await probeBrowserOllama();
      if (browserOllama && browserOllama.length > 0) {
        localAvailable = true;
        const existingIds = new Set(mergedModels.map((m) => m.id));
        for (const lm of browserOllama) {
          if (!existingIds.has(lm.id)) {
            const isFast1b = lm.id.toLowerCase() === 'llama3.2:1b';
            mergedModels.push({
              id: lm.id,
              name: lm.name,
              provider: 'Ollama',
              source: 'ollama',
              description: isFast1b
                ? 'Fast local offline Llama model'
                : 'Local offline model via Ollama',
              capabilities: { tools: false, reasoning: false },
              availableTokens: null,
              noTokens: false,
              offline: true,
              fast: isFast1b,
              maxOutputTokens: lm.id.toLowerCase().startsWith('llama3.2') ? 500 : 2048,
            });
          }
        }
      }
    } catch {
      // ignore browser probe failures
    }

    setOllamaAvailable(localAvailable);
    if (mergedModels.length > 0) {
      setAvailableModels(mergedModels);
      const depleted = mergedModels
        .filter((m: ModelInfo) => m.noTokens)
        .map((m: ModelInfo) => m.id);
      if (depleted.length > 0) {
        setNoTokenModelIds((prev) => Array.from(new Set([...prev, ...depleted])));
      }
      setActiveModel((curr) => {
        if (curr && curr !== 'auto' && !mergedModels.some((m: ModelInfo) => m.id === curr)) {
          try {
            localStorage.setItem(MODEL_STORAGE_KEY, 'auto');
          } catch {}
          return 'auto';
        }
        return curr;
      });
    }
  };

  useEffect(() => {
    if (availableModels.length > 0) return;
    refreshModels(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableModels.length]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/usage', {
          headers: { 'x-aivis-user': getAivisUserId(user) },
        });
        if (!res.ok || cancelled) return;
        const data = await res.json();
        if (data?.tiers && !cancelled) {
          setUsage(data.tiers);
        }
      } catch {
        // ignore usage fetch error
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const [pendingRetryMessage, setPendingRetryMessage] = useState<ChatMessage | null>(null);

  const handleModelChange = (modelId: string) => {
    setActiveModel(modelId);
    try {
      localStorage.setItem(MODEL_STORAGE_KEY, modelId);
    } catch {}
    if (modelId !== 'auto') {
      recordRecentModelId(modelId);
    }
    if (activeSessionId) {
      setSessions((prev) =>
        prev.map((s) => (s.id === activeSessionId ? { ...s, modelId } : s))
      );
    }
    if (pendingRetryMessage) {
      const targetMsg = pendingRetryMessage;
      setPendingRetryMessage(null);
      handleRetryWithOptions(targetMsg, { model: modelId });
    }
  };
  const [dynamicSuggestions, setDynamicSuggestions] = useState<SuggestionItem[]>([]);
  const [composerText, setComposerText] = useState('');
  const [showScrollButton, setShowScrollButton] = useState(false);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const userScrolledUpRef = useRef(false);

  const [voiceModeOpen, setVoiceModeOpen] = useState(false);
  const [goLiveOpen, setGoLiveOpen] = useState(false);

  const handleCloseGoLive = (turns: LiveTranscriptTurn[]) => {
    setGoLiveOpen(false);
    if (!turns || turns.length === 0) return;
    const baseTs = Date.now();
    const mappedMessages: ChatMessage[] = turns.map((turn, idx) =>
      turn.role === 'user'
        ? {
            id: `usr_live_${baseTs}_${idx}`,
            role: 'user',
            content: turn.text,
            timestamp: baseTs + idx,
          }
        : {
            id: `ai_live_${baseTs}_${idx}`,
            role: 'agent',
            agentId: 'ai',
            agentName: 'Aivis Live',
            content: turn.text,
            modelUsed: 'Gemini Live',
            timestamp: baseTs + idx,
          }
    );

    const firstUserText = turns.find((t) => t.role === 'user')?.text || 'Live Voice Session';
    if (activeSessionId) {
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSessionId
            ? {
                ...s,
                title: s.messages.length === 0 ? formatSmartChatTitle(firstUserText) : s.title,
                messages: [...s.messages, ...mappedMessages],
                updatedAt: Date.now(),
              }
            : s
        )
      );
    } else {
      const newId = `sess_${baseTs}`;
      const newSession: ChatSession = {
        id: newId,
        title: formatSmartChatTitle(firstUserText),
        mode: 'direct',
        selectedAgentIds: ['ai'],
        messages: mappedMessages,
        createdAt: baseTs,
        updatedAt: baseTs,
        modelId: activeModel,
      };
      setSessions((prev) => [newSession, ...prev]);
      setActiveSessionId(newId);
    }
  };

  const handleAppendVoiceTurn = (
    userText: string,
    assistantText: string,
    meta?: { agentName?: string; language?: string }
  ) => {
    const userMsg: ChatMessage = {
      id: `usr_v_${Date.now()}`,
      role: 'user',
      content: userText,
      timestamp: Date.now(),
    };
    const aiMsg: ChatMessage = {
      id: `ai_v_${Date.now() + 1}`,
      role: 'agent',
      agentId: 'ai',
      agentName: meta?.agentName || 'Aivis Voice',
      content: assistantText,
      modelUsed: meta?.agentName ? `${meta.agentName}${meta.language ? ` · ${meta.language.toUpperCase()}` : ''}` : undefined,
      timestamp: Date.now() + 1,
    };
    if (activeSessionId) {
      setSessions((prev) =>
        prev.map((s) =>
          s.id === activeSessionId
            ? {
                ...s,
                title: s.messages.length === 0 ? formatSmartChatTitle(userText) : s.title,
                messages: [...s.messages, userMsg, aiMsg],
                updatedAt: Date.now(),
              }
            : s
        )
      );
    } else {
      const newId = `sess_${Date.now()}`;
      const newSession: ChatSession = {
        id: newId,
        title: formatSmartChatTitle(userText),
        mode: 'direct',
        selectedAgentIds: ['ai'],
        messages: [userMsg, aiMsg],
        createdAt: Date.now(),
        updatedAt: Date.now(),
        modelId: activeModel,
      };
      setSessions((prev) => [newSession, ...prev]);
      setActiveSessionId(newId);
    }
  };

  // Live ResearchTree + GenerationLoader + DynamicNotch state
  const [notchActive, setNotchActive] = useState(false);
  const [notchState, setNotchState] = useState<NotchState>({
    type: 'scanning',
    top: 'Analyzing request',
    bottom: 'Thinking',
    color: '#ffc18f',
  });
  const notchRetractTimerRef = useRef<number | null>(null);

  const [activeResearchTree, setActiveResearchTree] = useState<ResearchTreeState | null>(null);
  const activeResearchTreeRef = useRef<ResearchTreeState | null>(null);
  const [loaderTick, setLoaderTick] = useState(0);
  const [loaderCycleIndex, setLoaderCycleIndex] = useState(0);
  const activeRunSessionRef = useRef<{
    sessionId: string;
    updatedMessages: ChatMessage[];
    chosenModel: string;
  } | null>(null);

  const LOADER_FALLBACK_LABELS = [
    'Understanding your question',
    'Searching sources',
    'Reading documents',
    'Analysing',
    'Writing the answer',
  ];

  // Drive GenerationLoader tick (~120ms) and fallback label cycle (~2s) only while active & before text starts
  const isWaitingForFirstDelta =
    isProcessing && (!activeResearchTree || !activeResearchTree.answerText);

  useEffect(() => {
    if (!isWaitingForFirstDelta) return;
    const tickTimer = setInterval(() => {
      setLoaderTick((t) => t + 1);
    }, 120);
    const labelTimer = setInterval(() => {
      setLoaderCycleIndex((i) => (i + 1) % 5);
    }, 2000);
    return () => {
      clearInterval(tickTimer);
      clearInterval(labelTimer);
    };
  }, [isWaitingForFirstDelta]);

  // Real-time AI context suggestions based on user & AI conversation
  const fetchDynamicSuggestions = async (msgs: ChatMessage[]) => {
    try {
      const contextMsgs = msgs
        .filter((m) => m.role === 'user' || m.role === 'agent')
        .slice(-4)
        .map((m) => ({
          role: m.role,
          content: typeof m.content === 'string' ? m.content : '',
        }));

      if (contextMsgs.length === 0) return;

      const res = await fetch('/api/suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: contextMsgs }),
      });

      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.suggestions) && data.suggestions.length > 0) {
          setDynamicSuggestions(data.suggestions);
        }
      }
    } catch (err) {
      console.warn('Could not fetch suggestions:', err);
    }
  };

  // Fetch dynamic suggestions when switching session or active messages change
  useEffect(() => {
    if (activeSession && activeSession.messages && activeSession.messages.length > 0) {
      const valid = activeSession.messages.filter((m) => m.role === 'user' || m.role === 'agent');
      if (valid.length > 0 && valid[valid.length - 1].role === 'agent') {
        fetchDynamicSuggestions(valid);
        return;
      }
    }
    setDynamicSuggestions([]);
  }, [activeSessionId]);

  const isDeepReasoningActive = activeModel === 'ai-deep';

  const getReasoningPhaseText = (elapsed: number) => {
    const steps: string[] = [];
    steps.push('• Deconstructing problem & formulating hypotheses...');
    if (elapsed >= 4.5) steps.push('• Exploring multi-factor constraints & edge cases...');
    if (elapsed >= 9.5) steps.push('• Evaluating logic consistency & validating proofs...');
    if (elapsed >= 14.5) steps.push('• Synthesizing deep reasoning model & structural clarity...');
    if (elapsed >= 19.5) steps.push('• Finalizing comprehensive deep reasoning answer...');
    return steps.join('\n');
  };

  useEffect(() => {
    if (!isProcessing) {
      setProcessingElapsed(0);
      return;
    }
    const start = Date.now();
    const interval = setInterval(() => {
      setProcessingElapsed((Date.now() - start) / 1000);
    }, 100);
    return () => clearInterval(interval);
  }, [isProcessing]);

  const isCodeTask = !(/\b(search|find|lookup|browse|latest|recent|news|google)\b/i.test(activePrompt)) &&
    /\b(code|function|script|python|javascript|typescript|react|html|css|sql|class|def|component|algorithm|program|app|debug|bug|error|implement|syntax)\b/i.test(activePrompt);

  const isWorkingPhase = processingElapsed >= 2.5 || (isCodeTask && processingElapsed >= 1.2);

  const abortControllerRef = useRef<AbortController | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Check health and Groq API key status from backend
  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data) => {
        setIsLiveApiBackend(Boolean(data.hasApiKey));
      })
      .catch(() => {
        setIsLiveApiBackend(false);
      });
  }, []);

  // Smart auto-scroll: follow stream unless user scrolled up
  const handleScrollContainer = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const isNearBottom = distanceFromBottom < 80;
    userScrolledUpRef.current = !isNearBottom;
    setShowScrollButton(!isNearBottom);
  };

  const scrollToBottom = () => {
    userScrolledUpRef.current = false;
    setShowScrollButton(false);
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (!userScrolledUpRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
    if (isProcessing) {
      const scrollInterval = setInterval(() => {
        if (!userScrolledUpRef.current) {
          messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
      }, 500);
      return () => clearInterval(scrollInterval);
    }
  }, [activeSession?.messages, isProcessing]);

  // Handle Session actions
  const handleNewSession = () => {
    const newSession: ChatSession = {
      id: `session_${Date.now()}`,
      title: 'New Collaboration Chat',
      messages: [
        {
          id: `msg_init_${Date.now()}`,
          role: 'system',
          content: 'Started new multi-agent session. Select a mode or type a prompt to begin.',
          timestamp: Date.now(),
        },
      ],
      createdAt: Date.now(),
      updatedAt: Date.now(),
      mode: 'roundtable',
      activeAgentId: 'nova',
      selectedAgentIds: ['nova', 'codex', 'sentinel'],
    };
    setSessions((prev) => [newSession, ...prev]);
    setActiveSessionId(newSession.id);
  };

  const handleDeleteSession = (id: string) => {
    if (sessions.length <= 1) return;
    setSessions((prev) => prev.filter((s) => s.id !== id));
    if (activeSessionId === id) {
      const remaining = sessions.filter((s) => s.id !== id);
      setActiveSessionId(remaining[0].id);
    }
  };

  const handleUpdateCurrentSession = (updater: (s: ChatSession) => ChatSession) => {
    setSessions((prev) =>
      prev.map((s) => (s.id === activeSessionId ? updater(s) : s))
    );
  };

  // Switch modes
  const handleSetMode = (newMode: CollaborationMode) => {
    handleUpdateCurrentSession((s) => ({
      ...s,
      mode: newMode,
      updatedAt: Date.now(),
    }));
  };

  // Toggle agent in roundtable
  const handleToggleRoundtableAgent = (agentId: string) => {
    handleUpdateCurrentSession((s) => {
      const current = s.selectedAgentIds || [];
      const exists = current.includes(agentId);
      let updated: string[];
      if (exists) {
        if (current.length <= 1) return s; // Keep at least one
        updated = current.filter((id) => id !== agentId);
      } else {
        updated = [...current, agentId];
      }
      return { ...s, selectedAgentIds: updated, updatedAt: Date.now() };
    });
  };

  // Select direct agent
  const handleSelectDirectAgent = (agentId: string) => {
    handleUpdateCurrentSession((s) => ({
      ...s,
      activeAgentId: agentId,
      mode: 'direct',
      updatedAt: Date.now(),
    }));
  };

  // Export session transcript
  const handleExportSession = (format: 'markdown' | 'json') => {
    if (!activeSession) return;
    let fileContent = '';
    let fileName = `${activeSession.title.toLowerCase().replace(/\s+/g, '_')}_export`;

    if (format === 'json') {
      fileContent = JSON.stringify(activeSession, null, 2);
      fileName += '.json';
    } else {
      fileName += '.md';
      fileContent = `# ${activeSession.title}\n`;
      fileContent += `*Mode: ${activeSession.mode.toUpperCase()} | Date: ${new Date(activeSession.createdAt).toLocaleString()}*\n\n---\n\n`;
      activeSession.messages.forEach((msg) => {
        const sender = msg.role === 'user' ? 'User' : msg.agentName || 'Agent';
        fileContent += `### [${sender}] (${new Date(msg.timestamp).toLocaleTimeString()})\n\n`;
        if (msg.thoughtProcess) {
          fileContent += `> *Reasoning:* ${msg.thoughtProcess}\n\n`;
        }
        fileContent += `${msg.content}\n\n---\n\n`;
      });
    }

    const blob = new Blob([fileContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Text to Speech playback
  const handleSpeakText = (text: string, agent?: Agent) => {
    if (!('speechSynthesis' in window)) {
      alert('Speech synthesis is not supported in this browser.');
      return;
    }

    if (currentlySpeakingAgentId) {
      window.speechSynthesis.cancel();
      setCurrentlySpeakingAgentId(null);
      return;
    }

    // Strip markdown tags for natural speech
    const cleanText = text
      .replace(/```[\s\S]*?```/g, 'Code block omitted for brevity.')
      .replace(/[#*`_>]/g, '')
      .slice(0, 450); // Read first chunk

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.pitch = agent?.voicePitch || 1.0;
    utterance.rate = agent?.voiceRate || 1.0;

    utterance.onend = () => setCurrentlySpeakingAgentId(null);
    utterance.onerror = () => setCurrentlySpeakingAgentId(null);

    setCurrentlySpeakingAgentId(agent?.id || 'agent');
    window.speechSynthesis.speak(utterance);
  };

  // Stop currently running generation
  const handleStopGeneration = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }

    // Mark any running nodes in the active research tree as stopped/error and preserve partial output
    const currentTree = activeResearchTreeRef.current;
    const runCtx = activeRunSessionRef.current;
    if (currentTree && runCtx) {
      const updatedNodes = { ...currentTree.nodes };
      Object.keys(updatedNodes).forEach((key) => {
        if (updatedNodes[key].status === 'running') {
          updatedNodes[key] = {
            ...updatedNodes[key],
            status: 'error',
            error: 'Stopped',
          };
        }
      });
      const stoppedTree: ResearchTreeState = {
        ...currentTree,
        nodes: updatedNodes,
        status: 'stopped',
        endedAt: Date.now(),
      };
      const partialMessage: ChatMessage = {
        id: `ai_${Date.now()}`,
        role: 'agent',
        agentId: 'ai',
        agentName: 'AI Assistant',
        agentRole: 'Assistant',
        content: currentTree.answerText || '_Generation stopped._',
        modelUsed: runCtx.chosenModel,
        timestamp: Date.now(),
        researchTree: stoppedTree,
        researchExpanded: true,
        sources: stoppedTree.sources,
      };
      setSessions((prev) =>
        prev.map((s) =>
          s.id === runCtx.sessionId
            ? {
                ...s,
                messages: [...runCtx.updatedMessages, partialMessage],
                updatedAt: Date.now(),
              }
            : s
        )
      );
    }

    activeResearchTreeRef.current = null;
    activeRunSessionRef.current = null;
    setActiveResearchTree(null);
    isProcessingRef.current = false;
    setIsProcessing(false);
    setMessageQueue([]);
    setAgents((prev) => prev.map((a) => ({ ...a, status: 'idle' })));
  };

  // Save agent settings from modal
  const handleSaveAgent = (updatedAgent: Agent) => {
    setAgents((prev) =>
      prev.map((a) => (a.id === updatedAgent.id ? updatedAgent : a))
    );
  };

  // Add custom agent
  const handleAddNewCustomAgent = () => {
    const newId = `custom_${Date.now()}`;
    const newAgent: Agent = {
      id: newId,
      name: 'Custom Specialist',
      role: 'Domain Expert',
      specialty: 'Specialized domain logic & analysis',
      avatar: '🤖',
      badge: 'Custom Agent',
      color: 'text-cyan-400',
      borderColor: 'border-cyan-500/40',
      bgGradient: 'from-cyan-600/20 via-blue-600/10 to-transparent',
      systemPrompt: 'You are a custom AI specialist. Provide structured, accurate, and insightful responses tailored to the user’s domain.',
      tone: 'Specialized, clear, and direct',
      temperature: 0.7,
      status: 'idle',
      enabled: true,
      voicePitch: 1.0,
      voiceRate: 1.0,
      isCustom: true,
    };
    setAgents((prev) => [...prev, newAgent]);
    setSelectedAgentForModal(newAgent);
    setSettingsModalOpen(true);
  };

  const handleDeleteCustomAgent = (agentId: string) => {
    setAgents((prev) => prev.filter((a) => a.id !== agentId));
  };

  // Single agent API invocation helper
  const invokeAgentTurn = async (
    agent: Agent,
    prompt: string,
    history: ChatMessage[],
    collaborationNote: string = ''
  ): Promise<{ content: string; thoughtProcess: string }> => {
    // Set agent status to thinking
    setAgents((prev) =>
      prev.map((a) => (a.id === agent.id ? { ...a, status: 'thinking' } : a))
    );

    try {
      const res = await fetch('/api/chat/agent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-aivis-user': getAivisUserId(user),
        },
        body: JSON.stringify({
          agent,
          prompt,
          history,
          collaborationNote,
        }),
        signal: abortControllerRef.current?.signal,
      });

      if (res.ok) {
        const data = await res.json();
        // Generate simulated thought trace if needed
        const fallback = generateLocalAgentResponse(agent, prompt, history);
        return {
          content: data.content,
          thoughtProcess: fallback.thoughtProcess,
        };
      }
    } catch (err: any) {
      if (err.name === 'AbortError') throw err;
      console.warn('Backend call failed, using high-quality local generator:', err);
    }

    // High quality fallback
    await new Promise((r) => setTimeout(r, 600));
    return generateLocalAgentResponse(agent, prompt, history);
  };

  // Main message submission logic - single AI Assistant (queues if busy)
  const handleSendMessage = async (
    userPrompt: string,
    attachments?: ComposerAttachment[],
    options?: { mode?: PermissionMode; model?: string; effort?: ReasoningEffort; maxTokens?: number; fallbackNote?: string },
    overrideSessionId?: string
  ) => {
    if (!userPrompt.trim() && (!attachments || attachments.length === 0)) return;

    // If AI is currently answering, queue this question to run automatically next
    if (isProcessingRef.current || isProcessing) {
      setMessageQueue((prev) => [
        ...prev,
        {
          id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          prompt: userPrompt,
          attachments,
          options,
          sessionId: overrideSessionId || activeSession?.id,
        },
      ]);
      return;
    }

    const rawTrimmed = userPrompt.trim();
    const slashImgMatch = rawTrimmed.match(/^\/(?:image|imagine)\s+([\s\S]+)$/i);
    const naturalImgMatch = rawTrimmed.match(
      /^(?:please\s+)?(?:c[re]{1,3}a[te]{1,3}|generate|make|draw|paint|render|design)\s+(?:an?\s+)?(?:image|picture|photo|illustration|artwork|drawing|poster|logo)\s+(?:of\s+)?([\s\S]+)$/i
    );
    if (imageMode || slashImgMatch || naturalImgMatch) {
      const imgPrompt = (slashImgMatch ? slashImgMatch[1] : naturalImgMatch ? naturalImgMatch[1] : rawTrimmed).trim();
      if (!imgPrompt) return;
      setImageMode(false);
      isProcessingRef.current = true;
      setIsProcessing(true);
      setNotchState({ type: 'writing', top: 'Generating image with FLUX.1', bottom: 'Writing code', color: '#82ff9e' });
      setNotchActive(true);

      const userMsg: ChatMessage = {
        id: `usr_${Date.now()}`,
        role: 'user',
        content: rawTrimmed,
        timestamp: Date.now(),
      };

      const targetSess =
        (overrideSessionId ? sessionsRef.current.find((s) => s.id === overrideSessionId) : undefined) ||
        activeSession;
      let sessId = targetSess?.id;
      const baseMsgs = targetSess?.messages || [];
      if (!sessId) {
        const newId = `sess_${Date.now()}`;
        sessId = newId;
        const created: ChatSession = {
          id: newId,
          title: formatSmartChatTitle(imgPrompt),
          mode: 'direct',
          selectedAgentIds: ['ai'],
          messages: [userMsg],
          createdAt: Date.now(),
          updatedAt: Date.now(),
          modelId: activeModel,
        };
        setSessions((prev) => [created, ...prev]);
        setActiveSessionId(newId);
      } else {
        setSessions((prev) =>
          prev.map((s) =>
            s.id === sessId
              ? { ...s, messages: [...baseMsgs, userMsg], updatedAt: Date.now() }
              : s
          )
        );
      }

      try {
        const res = await fetch('/api/image/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: imgPrompt, model: 'black-forest-labs/FLUX.1-schnell' }),
        });
        const data = await res.json();
        const aiMsg: ChatMessage = res.ok && data.url
          ? {
              id: `ai_${Date.now() + 1}`,
              role: 'agent',
              agentId: 'ai',
              agentName: 'AI Assistant',
              content: '',
              modelUsed: 'FLUX.1 Schnell',
              modelId: 'black-forest-labs/FLUX.1-schnell',
              generatedImage: { url: data.url, prompt: imgPrompt, model: data.model },
              timestamp: Date.now() + 1,
            }
          : {
              id: `ai_${Date.now() + 1}`,
              role: 'agent',
              agentId: 'ai',
              agentName: 'AI Assistant',
              content: '',
              modelUsed: 'FLUX.1 Schnell',
              errorInfo: {
                code: 'PROVIDER_ERROR',
                title: 'Image generation failed',
                message: data?.error || 'Could not generate image.',
                actions: ['retry'],
              },
              timestamp: Date.now() + 1,
            };
        setSessions((prev) =>
          prev.map((s) =>
            s.id === sessId ? { ...s, messages: [...s.messages, aiMsg], updatedAt: Date.now() } : s
          )
        );
        setNotchState(toNotchState({ type: 'done' }));
        notchRetractTimerRef.current = window.setTimeout(() => setNotchActive(false), 2500);
      } catch {
        setNotchActive(false);
      } finally {
        isProcessingRef.current = false;
        setIsProcessing(false);
      }
      return;
    }

    isProcessingRef.current = true;
    setDynamicSuggestions([]);

    if (notchRetractTimerRef.current) {
      window.clearTimeout(notchRetractTimerRef.current);
      notchRetractTimerRef.current = null;
    }
    setNotchState(toNotchState({ type: 'scanning', label: 'Analyzing request' }));
    setNotchActive(true);

    const chosenModel = options?.model || activeSession?.modelId || activeModel;
    const chosenEffort = options?.effort || activeEffort;
    if (options?.model) setActiveModel(options.model);
    if (options?.effort) setActiveEffort(options.effort);

    const isDeep = chosenModel === 'ai-deep';

    // Deep Reasoning MUST take min 15 sec and max 25 sec to answer
    let targetDelayMs = 0;
    if (isDeep) {
      let targetSec = 18;
      switch (chosenEffort) {
        case 'Minimal':
          targetSec = 15.0 + Math.random() * 1.5; // 15.0s - 16.5s
          break;
        case 'Low':
          targetSec = 16.5 + Math.random() * 2.0; // 16.5s - 18.5s
          break;
        case 'Medium':
          targetSec = 18.5 + Math.random() * 2.5; // 18.5s - 21.0s
          break;
        case 'High':
        default:
          targetSec = 21.0 + Math.random() * 3.5; // 21.0s - 24.5s
          break;
      }
      // Guaranteed strictly between 15.0 and 25.0 seconds
      const clampedSeconds = Math.min(25.0, Math.max(15.0, targetSec));
      targetDelayMs = Math.round(clampedSeconds * 1000);
    }

    // Build display content - include attachment info if any
    let displayContent = userPrompt;
    if (attachments && attachments.length > 0) {
      const attNames = attachments.map(a => `📎 ${a.name} (${(a.size / 1024).toFixed(1)} KB)`).join('\n');
      displayContent = userPrompt ? `${userPrompt}\n\n${attNames}` : attNames;
    }

    // Check if the user attached image(s) for real AI Vision pixel analysis
    const imageAttachments = (attachments || []).filter(
      (a) => (a.type?.startsWith('image/') || a.dataUrl?.startsWith('data:image/')) && a.dataUrl
    );

    // Create user message (with inline image previews when present)
    const userMessage: ChatMessage = {
      id: `usr_${Date.now()}`,
      role: 'user',
      content: displayContent || (imageAttachments.length > 0 ? 'Analyze this image.' : ''),
      timestamp: Date.now(),
      images:
        imageAttachments.length > 0
          ? imageAttachments.map((img) => ({
              url: img.dataUrl!,
              name: img.name,
              mimeType: img.type || 'image/jpeg',
            }))
          : undefined,
    };

    // Auto-update session title if it's the first user message
    const resolvedSession =
      (overrideSessionId
        ? sessionsRef.current.find((s) => s.id === overrideSessionId)
        : undefined) || activeSession;
    const currentMessages = resolvedSession?.messages || [];
    const isFirstUserMessage =
      currentMessages.filter((m) => m.role === 'user').length === 0;

    const newTitle = isFirstUserMessage
      ? formatSmartChatTitle(userPrompt)
      : (resolvedSession?.title || 'New Chat');

    // Append user message immediately
    const updatedMessages = [...currentMessages, userMessage];

    let targetSessionId = resolvedSession?.id;

    if (!targetSessionId) {
      try {
        const created = await createConversation(newTitle);
        targetSessionId = created.id;
      } catch (err: any) {
        console.error('[Conversations] Failed to create DB conversation:', err);
        setNotchActive(false);
        isProcessingRef.current = false;
        setIsProcessing(false);
        const msg = String(err?.message || 'Could not start a new conversation.');
        const isAuthErr = /authentication required|invalid|expired|401|sign in/i.test(msg);
        setLimitPopup({
          title: isAuthErr ? 'Session Expired' : 'Could Not Start Chat',
          message: isAuthErr
            ? 'Your login session expired after a server update. Please click "Sign out" in the bottom-left and sign in again.'
            : msg,
        });
        return;
      }
      const newSession: ChatSession = {
        id: targetSessionId,
        title: newTitle,
        messages: updatedMessages,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        mode: 'direct',
        activeAgentId: 'ai',
        selectedAgentIds: ['ai'],
      };
      setSessions((prev) => [newSession, ...prev]);
      setActiveSessionId?.(targetSessionId);
    } else {
      setSessions((prev) =>
        prev.map((s) =>
          s.id === targetSessionId
            ? { ...s, title: newTitle, messages: updatedMessages, updatedAt: Date.now() }
            : s
        )
      );
    }

    const updateTargetSession = (updater: (s: ChatSession) => ChatSession) => {
      setSessions((prev) =>
        prev.map((s) => (s.id === targetSessionId ? updater(s) : s))
      );
    };

    // Route messages with attached images to the dedicated AI Vision backend endpoint
    // (preserves existing text-only models like Groq GPT-OSS 20B untouched)
    if (imageAttachments.length > 0) {
      setIsProcessing(true);
      setActivePrompt(userPrompt || 'Analyzing image...');
      setNotchState(toNotchState({ type: 'scanning', label: 'Analyzing image' }));
      setNotchActive(true);
      try {
        const visionPrompt =
          userPrompt.trim() || 'Please analyze this image and describe what you see in detail.';
        const visionRes = await analyzeImagesWithAI({
          conversationId: targetSessionId,
          prompt: visionPrompt,
          images: imageAttachments.map((img) => ({
            dataUrl: img.dataUrl!,
            name: img.name,
          })),
        });

        const aiVisionMessage: ChatMessage = {
          id: `ai_${Date.now()}`,
          role: 'agent',
          agentId: 'ai',
          agentName: 'AI Assistant',
          agentRole: 'Vision',
          content: visionRes.reply,
          modelUsed: visionRes.model,
          timestamp: Date.now(),
        };

        const persistedImages =
          visionRes.images && visionRes.images.length > 0
            ? visionRes.images.map((img) => ({
                id: img.id,
                url: img.dataUrl || img.url,
                name: img.filename,
                mimeType: img.mimeType,
              }))
            : userMessage.images;

        const finalizedUserMsg: ChatMessage = { ...userMessage, images: persistedImages };
        updateTargetSession((s) => ({
          ...s,
          title: newTitle,
          messages: [...currentMessages, finalizedUserMsg, aiVisionMessage],
          updatedAt: Date.now(),
        }));
        setNotchState(toNotchState({ type: 'done' }));
        notchRetractTimerRef.current = window.setTimeout(() => setNotchActive(false), 2000);
      } catch (visionErr: any) {
        const errMsg: ChatMessage = {
          id: `ai_${Date.now()}`,
          role: 'agent',
          agentId: 'ai',
          agentName: 'AI Assistant',
          agentRole: 'Vision',
          content: '',
          errorInfo: {
            code: 'PROVIDER_ERROR',
            title: 'Image analysis failed',
            message: visionErr?.message || 'Could not analyze the attached image.',
            actions: ['retry'],
          },
          timestamp: Date.now(),
        };
        updateTargetSession((s) => ({
          ...s,
          title: newTitle,
          messages: [...updatedMessages, errMsg],
          updatedAt: Date.now(),
        }));
        setNotchActive(false);
      } finally {
        isProcessingRef.current = false;
        setIsProcessing(false);
      }
      return;
    }

    // If the user explicitly selected a local Ollama model, talk directly to the
    // browser-reachable Ollama daemon first (works on Render & offline without cloud round-trip).
    const selectedModelMeta = availableModels.find((m) => m.id === chosenModel);
    if (selectedModelMeta?.source === 'ollama' || /^llama\d/i.test(chosenModel)) {
      setIsProcessing(true);
      setActivePrompt(userPrompt);
      setNotchState(toNotchState({ type: 'scanning', label: `Running local ${chosenModel}` }));
      setNotchActive(true);
      try {
        const history = updatedMessages
          .filter((m) => m.role === 'user' || m.role === 'agent')
          .slice(-16)
          .map((m) => ({
            role: (m.role === 'agent' ? 'assistant' : 'user') as 'user' | 'assistant',
            content: m.content,
          }));
        const localReply = await callBrowserOllamaChat(history, chosenModel);
        const localMsg: ChatMessage = {
          id: `ai_${Date.now()}`,
          role: 'agent',
          agentId: 'ai',
          agentName: 'AI Assistant',
          agentRole: 'Offline Local',
          content: localReply.content,
          modelUsed: localReply.model,
          modelId: localReply.model,
          timestamp: Date.now(),
        };
        updateTargetSession((s) => ({
          ...s,
          title: newTitle,
          messages: [...updatedMessages, localMsg],
          updatedAt: Date.now(),
        }));
        if (targetSessionId) {
          saveConversationMessages(targetSessionId, {
            userMessage: displayContent,
            assistantMessage: localReply.content,
            title: newTitle,
          }).catch(() => {});
        }
        setNotchState(toNotchState({ type: 'done' }));
        notchRetractTimerRef.current = window.setTimeout(() => setNotchActive(false), 1800);
        isProcessingRef.current = false;
        setIsProcessing(false);
        return;
      } catch (localErr) {
        console.warn('Direct browser Ollama call failed, falling back to server:', localErr);
      }
    }

    setActivePrompt(userPrompt);
    setCurrentSearchSteps([]);
    setLoaderTick(0);
    setLoaderCycleIndex(0);
    const initialTree = createInitialResearchState(Date.now());
    activeResearchTreeRef.current = initialTree;
    setActiveResearchTree(initialTree);
    activeRunSessionRef.current = {
      sessionId: targetSessionId,
      updatedMessages,
      chosenModel,
    };
    setIsProcessing(true);
    abortControllerRef.current = new AbortController();

    const startTime = Date.now();

    const dispatchTreeEvent = (ev: ResearchEvent) => {
      const base = activeResearchTreeRef.current || createInitialResearchState(startTime);
      const next = researchReducer(base, ev);
      activeResearchTreeRef.current = next;
      setActiveResearchTree(next);
    };

    try {
      const attachedFiles = attachments
        ? attachments.map(a => ({
            name: a.name,
            type: a.type,
            size: a.size,
            textContent: a.textContent ?? null,
            isImage: a.type.startsWith('image/'),
          }))
        : [];

      // Keep /api/chat/agent payload lightweight: send only role/content (no base64 images or research trees)
      const lightweightHistory = updatedMessages
        .filter((m) => m.role === 'user' || m.role === 'agent')
        .slice(-20)
        .map((m) => ({
          role: m.role,
          content: typeof m.content === 'string' ? m.content : '',
        }));

      const doAgentFetch = () =>
        fetch('/api/chat/agent', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-aivis-user': getAivisUserId(user),
          },
          body: JSON.stringify({
            agent: {
              id: 'ai',
              name: isDeep ? 'AI Assistant (Deep Reasoning)' : 'AI Assistant',
              role: isDeep ? 'Deep Reasoning' : 'AI Assistant',
            },
            prompt: userPrompt,
            history: lightweightHistory,
            attachedFiles,
            model: chosenModel,
            effort: chosenEffort,
            maxTokens: options?.maxTokens,
            isDeepReasoning: isDeep,
            forceResearch: forceResearchMode,
            stream: true,
          }),
          signal: abortControllerRef.current?.signal,
        });

      let res: Response;
      try {
        res = await doAgentFetch();
      } catch (fetchErr: any) {
        if (fetchErr?.name === 'AbortError') throw fetchErr;
        // One quick automatic retry for transient Render / network blips
        await new Promise((r) => setTimeout(r, 600));
        res = await doAgentFetch();
      }

      if (!res.ok || !res.body) {
        throw new Error(`Request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let finalContent = '';
      let finalFinishReason: string | undefined = undefined;
      let finalThoughtProcess: string | undefined = undefined;
      let finalSources: any[] = [];
      let streamErrorMsg: string | null = null;
      let streamErrorCode: string | undefined = undefined;
      let streamErrorInfo: ChatMessage['errorInfo'] = undefined;
      let failedModelId: string | undefined = undefined;
      let resolvedModelId: string | undefined = undefined;
      let resolvedModelName: string | undefined = undefined;
      setStreamingReasoning('');

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() || '';

        for (const chunk of chunks) {
          const lines = chunk.split('\n');
          for (const line of lines) {
            if (!line.startsWith('data: ')) continue;
            const raw = line.slice(6).trim();
            if (!raw) continue;
            try {
              const evt = JSON.parse(raw);
              if (
                evt.type === 'step_start' ||
                evt.type === 'step_update' ||
                evt.type === 'source_found' ||
                evt.type === 'step_end' ||
                evt.type === 'answer_delta'
              ) {
                dispatchTreeEvent(evt as ResearchEvent);
                if (evt.type !== 'step_end') {
                  setNotchState(toNotchState(evt));
                }
              } else if (evt.type === 'reasoning_delta' && typeof evt.text === 'string') {
                setStreamingReasoning((prev) => prev + evt.text);
              } else if (evt.type === 'model_selected') {
                resolvedModelId = evt.modelId;
                resolvedModelName = evt.modelName;
                setNotchState(toNotchState({ type: 'scanning', modelName: evt.modelName }));
              } else if (evt.type === 'done') {
                finalContent = evt.content || '';
                finalFinishReason = evt.finishReason;
                finalThoughtProcess = evt.thoughtProcess;
                setNotchState(toNotchState({ type: 'done' }));
                if (notchRetractTimerRef.current) {
                  window.clearTimeout(notchRetractTimerRef.current);
                }
                notchRetractTimerRef.current = window.setTimeout(() => {
                  setNotchActive(false);
                }, 2500);
                if (evt.modelId) resolvedModelId = evt.modelId;
                if (evt.modelName) resolvedModelName = evt.modelName;
                if (evt.usage) {
                  setUsage(evt.usage);
                  if (evt.usage?.gzd && evt.usage.gzd.remaining5h === 0 && resolvedModelId && !resolvedModelId.startsWith('groq/') && !resolvedModelId.startsWith('claude-')) {
                    setLimitPopup({
                      title: 'Aivis 5-hour limit completed',
                      message: 'You have used all Aivis messages for this 5-hour window. Switch to Groq or Claude to continue.',
                      resetAt: evt.usage.gzd.resetAt,
                      tier: 'gzd',
                    });
                  }
                }
                if (Array.isArray(evt.sources)) {
                  finalSources = evt.sources;
                }
              } else if (evt.type === 'error') {
                setNotchActive(false);
                streamErrorMsg = evt.message || 'An error occurred while generating the answer.';
                streamErrorCode = evt.errorCode;
                streamErrorInfo = evt.errorInfo;
                failedModelId = evt.failedModelId;
                if (evt.usage) setUsage(evt.usage);
                if (evt.partialContent && !finalContent) {
                  finalContent = evt.partialContent;
                }
                if (evt.errorCode === 'NO_TOKENS' && evt.failedModelId) {
                  setNoTokenModelIds((prev) =>
                    prev.includes(evt.failedModelId) ? prev : [...prev, evt.failedModelId]
                  );
                  setLimitPopup({
                    title: 'Model out of tokens',
                    message: evt.message || 'This model has no remaining tokens. Switch to Groq or Claude.',
                    tier: 'gzd',
                  });
                } else if (evt.errorCode === 'USAGE_LIMIT_REACHED') {
                  setLimitPopup({
                    title: '5-hour usage limit reached',
                    message: evt.message || 'Usage limit completed for this 5-hour window.',
                    resetAt: evt.resetAt,
                    tier: evt.limitTier,
                  });
                }
              }
            } catch {
              // ignore malformed SSE chunk
            }
          }
        }
      }

      if (isDeep && targetDelayMs > 0) {
        const elapsed = Date.now() - startTime;
        const remaining = targetDelayMs - elapsed;
        if (remaining > 0) {
          await new Promise<void>((resolve, reject) => {
            const signal = abortControllerRef.current?.signal;
            if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'));
            const timer = setTimeout(resolve, remaining);
            signal?.addEventListener('abort', () => {
              clearTimeout(timer);
              reject(new DOMException('Aborted', 'AbortError'));
            }, { once: true });
          });
        }
      }

      const totalElapsedSeconds = Math.max(isDeep ? 15.0 : 0, (Date.now() - startTime) / 1000);
      const latestTree = activeResearchTreeRef.current || initialTree;
      const content =
        finalContent ||
        latestTree.answerText ||
        (streamErrorInfo || streamErrorMsg ? '' : 'No response generated.');

      const mergedSources =
        latestTree.sources.length > 0
          ? latestTree.sources
          : finalSources.map((s: any, idx: number) => ({
              id: `src_${idx + 1}`,
              index: idx + 1,
              title: s.title,
              url: s.href || s.url,
              domain: s.domain,
              snippet: s.snippet,
            }));

      const finalizedTree: ResearchTreeState = {
        ...latestTree,
        status: streamErrorMsg ? 'error' : 'done',
        endedAt: Date.now(),
        answerText: content,
        sources: mergedSources,
      };

      if (isDeep && !finalThoughtProcess) {
        finalThoughtProcess = `• Analyzed foundational objectives & constraints for: "${userPrompt.slice(0, 50)}..."\n• Explored architectural edge cases and validated consistency`;
      }

      const resolvedDisplayName =
        resolvedModelName ||
        availableModels.find((m) => m.id === (resolvedModelId || chosenModel))?.name ||
        (chosenModel !== 'auto' ? chosenModel : undefined);

      const aiMessage: ChatMessage = {
        id: `ai_${Date.now()}`,
        role: 'agent',
        agentId: 'ai',
        agentName: 'AI Assistant',
        agentRole: isDeep ? 'Deep Reasoning' : 'Assistant',
        content,
        thoughtProcess: finalThoughtProcess,
        reasoningDuration: isDeep ? totalElapsedSeconds : undefined,
        modelUsed: resolvedDisplayName,
        modelId: resolvedModelId || (chosenModel !== 'auto' ? chosenModel : undefined),
        errorCode: streamErrorCode,
        errorInfo:
          streamErrorInfo ||
          (streamErrorMsg
            ? {
                code: streamErrorCode || 'PROVIDER_ERROR',
                title: 'Unable to complete response',
                message: streamErrorMsg,
                actions: ['retry', 'switch_model'],
              }
            : undefined),
        finishReason: finalFinishReason,
        fallbackNote: options?.fallbackNote,
        failedModelId,
        timestamp: Date.now(),
        researchTree: finalizedTree,
        sources: mergedSources,
      };

      activeResearchTreeRef.current = null;
      activeRunSessionRef.current = null;
      setActiveResearchTree(null);

      updateTargetSession((s) => ({
        ...s,
        messages: [...updatedMessages, aiMessage],
        updatedAt: Date.now(),
      }));

      // Persist user message + assistant reply to the authenticated user's isolated DB records
      if (targetSessionId && (displayContent || content)) {
        saveConversationMessages(targetSessionId, {
          userMessage: displayContent,
          assistantMessage: content || undefined,
          title: newTitle,
        }).catch((saveErr) => {
          console.warn('[Conversations] Could not persist messages:', saveErr);
        });
      }

      // Auto-fallback to local Ollama model when cloud model fails (if enabled)
      const localFallbackModel = availableModels.find((m) => m.source === 'ollama');
      const isCloudErr =
        streamErrorInfo &&
        resolvedModelId !== localFallbackModel?.id &&
        (streamErrorInfo.code === 'NO_TOKENS' ||
          streamErrorInfo.code === 'RATE_LIMIT' ||
          streamErrorInfo.code === 'RATE_LIMIT_TOKENS' ||
          streamErrorInfo.code === 'PROVIDER_ERROR');
      if (autoFallbackLocal && isCloudErr && localFallbackModel && !options?.fallbackNote) {
        const failedLabel = resolvedDisplayName || chosenModel;
        setTimeout(() => {
          handleSendMessage(userPrompt, attachments, {
            ...options,
            model: localFallbackModel.id,
            fallbackNote: `Answered by ${localFallbackModel.name} because ${failedLabel} was unavailable.`,
          });
        }, 60);
      }

      const wasCompare = compareMode;
      if (forceResearchMode) setForceResearchMode(false);
      if (wasCompare) {
        setCompareMode(false);
        const alt = availableModels.find(
          (m) => !m.noTokens && !m.noKey && m.id !== (resolvedModelId || chosenModel)
        );
        if (alt) {
          setTimeout(() => {
            handleBranchMessage(aiMessage, alt.id);
          }, 50);
        }
      }

      fetchDynamicSuggestions([...updatedMessages, aiMessage]);
    } catch (err: any) {
      setNotchActive(false);
      if (err.name !== 'AbortError') {
        console.error('Chat error:', err);

        // If the cloud backend is unreachable (offline / "Failed to fetch"),
        // automatically fall back to local Ollama directly from the browser.
        const isNetworkError =
          /failed to fetch|networkerror|load failed/i.test(String(err?.message || ''));
        if (autoFallbackLocal && isNetworkError && !options?.fallbackNote) {
          try {
            const history = updatedMessages
              .filter((m) => m.role === 'user' || m.role === 'agent')
              .slice(-16)
              .map((m) => ({
                role: (m.role === 'agent' ? 'assistant' : 'user') as 'user' | 'assistant',
                content: m.content,
              }));
            const localReply = await callBrowserOllamaChat(history);
            const offlineMsg: ChatMessage = {
              id: `ai_${Date.now()}`,
              role: 'agent',
              agentId: 'ai',
              agentName: 'AI Assistant',
              agentRole: 'Offline Local',
              content: localReply.content,
              modelUsed: localReply.model,
              modelId: localReply.model,
              fallbackNote: `Answered offline by local Ollama (${localReply.model}) because the cloud server was unreachable.`,
              timestamp: Date.now(),
            };
            activeResearchTreeRef.current = null;
            activeRunSessionRef.current = null;
            setActiveResearchTree(null);
            updateTargetSession((s) => ({
              ...s,
              messages: [...updatedMessages, offlineMsg],
              updatedAt: Date.now(),
            }));
            return;
          } catch (ollamaErr) {
            console.warn('Browser local Ollama fallback unavailable:', ollamaErr);
          }
        }

        const latestTree = activeResearchTreeRef.current;
        if (latestTree) {
          const updatedNodes = { ...latestTree.nodes };
          Object.keys(updatedNodes).forEach((key) => {
            if (updatedNodes[key].status === 'running') {
              updatedNodes[key] = {
                ...updatedNodes[key],
                status: 'error',
                error: err?.message || 'Network error',
              };
            }
          });
          const erroredTree: ResearchTreeState = {
            ...latestTree,
            nodes: updatedNodes,
            status: 'error',
            endedAt: Date.now(),
          };
          const errMsg: ChatMessage = {
            id: `ai_${Date.now()}`,
            role: 'agent',
            agentId: 'ai',
            agentName: 'AI Assistant',
            content:
              latestTree.answerText ||
              `Request failed: ${err?.message || 'Could not reach the server.'}`,
            modelUsed: chosenModel,
            timestamp: Date.now(),
            researchTree: erroredTree,
            researchExpanded: true,
            sources: erroredTree.sources,
          };
          updateTargetSession((s) => ({
            ...s,
            messages: [...updatedMessages, errMsg],
            updatedAt: Date.now(),
          }));
        }
        activeResearchTreeRef.current = null;
        activeRunSessionRef.current = null;
        setActiveResearchTree(null);
      }
    } finally {
      isProcessingRef.current = false;
      setIsProcessing(false);
      abortControllerRef.current = null;
    }
  };

  // Automatically process the next queued question when current response finishes
  useEffect(() => {
    if (!isProcessing && !isProcessingRef.current && messageQueue.length > 0) {
      const [nextItem, ...rest] = messageQueue;
      setMessageQueue(rest);
      handleSendMessage(
        nextItem.prompt,
        nextItem.attachments,
        nextItem.options,
        nextItem.sessionId
      );
    }
  }, [isProcessing, messageQueue]);

  const findPrecedingUserPrompt = (msg: ChatMessage): string | null => {
    const msgs = activeSession?.messages || [];
    const idx = msgs.findIndex((m) => m.id === msg.id);
    if (idx <= 0) return null;
    for (let i = idx - 1; i >= 0; i--) {
      if (msgs[i].role === 'user') return msgs[i].content;
    }
    return null;
  };

  const handleRetryWithOptions = (
    msg: ChatMessage,
    opts?: { model?: string; maxTokens?: number; promptSuffix?: string; fallbackNote?: string }
  ) => {
    if (isProcessing) return;
    const basePrompt = findPrecedingUserPrompt(msg);
    if (!basePrompt) return;
    const nextPrompt = opts?.promptSuffix ? `${basePrompt}\n\n${opts.promptSuffix}` : basePrompt;
    handleSendMessage(nextPrompt, undefined, {
      model: opts?.model || activeSession?.modelId || msg.modelId || activeModel,
      effort: activeEffort,
      maxTokens: opts?.maxTokens,
      fallbackNote: opts?.fallbackNote,
    });
  };

  const handleRegenerateMessage = (msg: ChatMessage) => {
    handleRetryWithOptions(msg);
  };

  const handleShorterAnswer = (msg: ChatMessage) => {
    handleRetryWithOptions(msg, {
      maxTokens: 256,
      promptSuffix: 'Answer concisely in under 150 words.',
    });
  };

  const handleTryFallbackModel = (msg: ChatMessage, fallbackModelId: string) => {
    const targetModel = availableModels.find((m) => m.id === fallbackModelId);
    const failedLabel = msg.modelUsed || msg.modelId || 'cloud model';
    const note =
      targetModel?.source === 'ollama'
        ? `Answered by ${targetModel.name} because ${failedLabel} was unavailable.`
        : undefined;
    handleModelChange(fallbackModelId);
    handleRetryWithOptions(msg, { model: fallbackModelId, fallbackNote: note });
  };

  const handleContinueMessage = (msg: ChatMessage) => {
    if (isProcessing) return;
    handleSendMessage('Continue from where you stopped.', undefined, {
      model: activeSession?.modelId || msg.modelId || activeModel,
      effort: activeEffort,
    });
  };

  const handleBranchMessage = async (msg: ChatMessage, targetModelId: string) => {
    const sess = activeSession;
    if (!sess) return;
    const idx = sess.messages.findIndex((m) => m.id === msg.id);
    if (idx <= 0) return;

    let userMsgIdx = -1;
    let userPromptText = '';
    for (let i = idx - 1; i >= 0; i--) {
      if (sess.messages[i].role === 'user') {
        userMsgIdx = i;
        userPromptText = sess.messages[i].content;
        break;
      }
    }
    if (!userPromptText) return;

    // Exclude the current user prompt (sent as `prompt`) and cap prior turns so branching stays under provider TPM limits
    const branchHistory = sess.messages
      .slice(0, Math.max(0, userMsgIdx))
      .filter((m) => m.role === 'user' || m.role === 'agent')
      .slice(-4)
      .map((m) => ({
        ...m,
        content: m.content.length > 1500 ? `${m.content.slice(0, 1500)}…` : m.content,
      }));

    const targetModelInfo = availableModels.find((m) => m.id === targetModelId);
    const targetModelName = targetModelInfo?.name || targetModelId;
    const targetSessionId = sess.id;

    const updateBranch = (
      patch: Partial<NonNullable<ChatMessage['branchedReply']>>
    ) => {
      setSessions((prev) =>
        prev.map((s) =>
          s.id === targetSessionId
            ? {
                ...s,
                messages: s.messages.map((m) =>
                  m.id === msg.id
                    ? {
                        ...m,
                        branchedReply: {
                          modelId: targetModelId,
                          modelName: targetModelName,
                          content: m.branchedReply?.content || '',
                          ...m.branchedReply,
                          ...patch,
                        },
                      }
                    : m
                ),
              }
            : s
        )
      );
    };

    updateBranch({ modelId: targetModelId, modelName: targetModelName, content: '', isStreaming: true, error: undefined });

    try {
      const res = await fetch('/api/chat/agent', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-aivis-user': getAivisUserId(user),
        },
        body: JSON.stringify({
          agent: { id: 'ai', name: 'AI Assistant', role: 'AI Assistant' },
          prompt: userPromptText,
          history: branchHistory,
          model: targetModelId,
          effort: activeEffort,
          stream: true,
        }),
      });
      if (!res.ok || !res.body) throw new Error(`Request failed (${res.status})`);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let acc = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() || '';
        for (const chunk of chunks) {
          for (const line of chunk.split('\n')) {
            if (!line.startsWith('data: ')) continue;
            try {
              const evt = JSON.parse(line.slice(6).trim());
              if (evt.type === 'answer_delta' && evt.text) {
                acc += evt.text;
                updateBranch({ content: acc, isStreaming: true });
              } else if (evt.type === 'done') {
                updateBranch({
                  content: evt.content || acc,
                  modelName: evt.modelName || targetModelName,
                  isStreaming: false,
                });
              } else if (evt.type === 'error') {
                updateBranch({
                  error: evt.message || 'Branch failed',
                  isStreaming: false,
                });
              }
            } catch {}
          }
        }
      }
      updateBranch({ isStreaming: false });
    } catch (e: any) {
      updateBranch({ error: e?.message || 'Branch failed', isStreaming: false });
    }
  };

  const handleSlashCommand = (cmd: 'model' | 'research' | 'code' | 'compare' | 'image' | 'clear') => {
    if (cmd === 'image') {
      setImageMode((prev) => !prev);
    } else if (cmd === 'research') {
      setForceResearchMode((prev) => !prev);
    } else if (cmd === 'compare') {
      setCompareMode((prev) => !prev);
    } else if (cmd === 'clear') {
      const fresh: ChatSession = {
        id: `session_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: 'New Chat',
        messages: [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
        mode: 'direct',
        activeAgentId: 'ai',
        selectedAgentIds: ['ai'],
      };
      setSessions((prev) => [fresh, ...prev]);
      setActiveSessionId?.(fresh.id);
    }
  };

  const activeComposerBadge = imageMode
    ? 'Image · FLUX.1'
    : forceResearchMode
    ? 'Research trace'
    : compareMode
    ? 'Compare 2 models'
    : null;

  const getTimeGreeting = () => {
    const hr = new Date().getHours();
    return hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  };

  const [shareOpen, setShareOpen] = useState(false);

  const activeMessages = activeSession?.messages || [];
  const displayableMessages = activeMessages.filter(
    (m) => m.role === 'user' || m.role === 'agent'
  );

  return (
    <div className="flex flex-1 flex-col h-full min-w-0 bg-[var(--bg)] relative text-[var(--text)]">
      <div className="relative w-full shrink-0">
        <DynamicNotch controlled active={notchActive} state={notchState} />
        <div className="absolute right-3 top-2 sm:right-4 sm:top-2.5 z-30 flex items-center gap-1.5 sm:gap-2">
          <ShareButton
            visible={displayableMessages.length > 0}
            onClick={() => setShareOpen(true)}
          />
          <div className="h-[34px] w-[104px] sm:w-[116px] flex items-center justify-end overflow-visible">
            <RainbowButtonProjection
              active={goLiveOpen}
              onActivate={() => setGoLiveOpen(true)}
              className="scale-[0.58] sm:scale-[0.65] origin-right shrink-0"
            />
          </div>
        </div>
      </div>
      {displayableMessages.length === 0 ? (
        /* Welcome Screen: Ink & Signal canvas + time-aware Bricolage greeting + input + 4 rotating pills */
        <div className="relative flex flex-1 flex-col items-center justify-center px-4 sm:px-5 pb-16 overflow-y-auto">
          <WelcomeCanvas />
          <div className="relative z-10 w-full max-w-[720px] mx-auto flex flex-col items-center text-center">
            <h1 className="font-display text-[26px] sm:text-[36px] font-medium tracking-[-0.02em] text-[var(--text)] mb-2">
              {getTimeGreeting()}
            </h1>
            <p className="text-[15px] text-[var(--muted)] mb-7">
              Type <span className="font-mono-code text-[var(--text)]">/</span> for commands, or ask anything.
            </p>

            <ComposerPanel
              value={composerText}
              onChange={setComposerText}
              onSubmit={(text, opts, atts) => handleSendMessage(text, atts, opts)}
              isLoading={isProcessing}
              onStop={handleStopGeneration}
              placeholder="Ask anything... (/ for commands)"
              agents={agents}
              models={availableModels}
              selectedModelId={activeSession?.modelId || activeModel}
              onModelChange={handleModelChange}
              noTokenModelIds={noTokenModelIds}
              usage={usage}
              ollamaAvailable={ollamaAvailable}
              onRefreshModels={() => refreshModels(true)}
              autoFallbackLocal={autoFallbackLocal}
              onAutoFallbackLocalChange={handleAutoFallbackLocalChange}
              modelSelectorOpen={modelSelectorOpen}
              onModelSelectorOpenChange={setModelSelectorOpen}
              onSlashCommand={handleSlashCommand}
              activeBadge={activeComposerBadge}
              onOpenVoiceMode={() => setVoiceModeOpen(true)}
              onOpenGoLive={() => setGoLiveOpen(true)}
              showFooter={false}
            />

            <SuggestionPills
              className="mt-4"
              onSelect={(prompt) => setComposerText(prompt)}
            />
          </div>
        </div>
      ) : (
        /* Active Conversation */
        <>
          <div
            ref={scrollContainerRef}
            onScroll={handleScrollContainer}
            className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3.5 sm:px-5 pt-14 sm:pt-12 pb-6"
          >
            <div className="max-w-[720px] mx-auto space-y-2">
              {displayableMessages.map((msg, index) => {
                const agent = agents.find((a) => a.id === msg.agentId);
                return (
                  <div key={msg.id} id={msg.id}>
                    <MessageItem
                      message={msg}
                      agent={agent}
                      isLatestMessage={index === displayableMessages.length - 1}
                      onSpeak={handleSpeakText}
                      isSpeaking={currentlySpeakingAgentId === (agent?.id || 'agent')}
                      onRegenerate={handleRegenerateMessage}
                      onRetryMessage={handleRegenerateMessage}
                      onShorterAnswer={handleShorterAnswer}
                      onTryFallbackModel={handleTryFallbackModel}
                      onContinueMessage={handleContinueMessage}
                      onTryAnotherModel={(targetMsg) => {
                        if (targetMsg) setPendingRetryMessage(targetMsg);
                        setModelSelectorOpen(true);
                      }}
                      onBranch={handleBranchMessage}
                      availableModels={availableModels}
                      onToggleResearchExpand={(messageId, next) => {
                        setSessions((prev) =>
                          prev.map((s) =>
                            s.id === activeSessionId
                              ? {
                                  ...s,
                                  messages: s.messages.map((m) =>
                                    m.id === messageId
                                      ? { ...m, researchExpanded: next }
                                      : m
                                  ),
                                }
                              : s
                          )
                        );
                      }}
                    />
                  </div>
                );
              })}

              {/* Active ResearchTrace (hidden for local models unless sources exist, showing Loading model... until first token) */}
              {isProcessing && activeResearchTree && (
                <div className="py-2 space-y-3">
                  {(!availableModels.some((m) => m.id === (activeSession?.modelId || activeModel) && m.source === 'ollama') ||
                    (activeResearchTree.sources && activeResearchTree.sources.length > 0)) ? (
                    <ResearchTrace
                      tree={activeResearchTree}
                      tick={loaderTick}
                      isLatestMessage={true}
                    />
                  ) : !activeResearchTree.answerText ? (
                    <div className="flex items-center gap-2.5 text-[13px] text-[var(--muted)] font-mono-code py-1">
                      <span className="size-2 rounded-full bg-[var(--signal)] animate-pulse" />
                      <span>Loading model...</span>
                    </div>
                  ) : null}

                  {(activeResearchTree.answerText || streamingReasoning) && (
                    <MessageItem
                      message={{
                        id: 'streaming_live',
                        role: 'agent',
                        content: activeResearchTree.answerText || '',
                        thoughtProcess: streamingReasoning || undefined,
                        timestamp: Date.now(),
                        sources: activeResearchTree.sources,
                      }}
                    />
                  )}
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          </div>

          <SelectionShineOverlay containerRef={scrollContainerRef} />

          {/* Scroll to bottom button */}
          {showScrollButton && (
            <div className="relative mx-auto w-full max-w-[780px] px-4 sm:px-5">
              <button
                type="button"
                onClick={scrollToBottom}
                aria-label="Scroll to bottom"
                title="Scroll to bottom"
                className="absolute -top-11 right-5 z-20 flex size-8 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--border-strong)] shadow-[var(--shadow-popover)] transition-colors duration-150 cursor-pointer"
              >
                <ArrowDown className="size-4" aria-hidden="true" />
              </button>
            </div>
          )}

          {/* Queued Messages Bar */}
          {messageQueue.length > 0 && (
            <div className="mx-auto w-full max-w-[780px] px-4 sm:px-5 pb-2">
              <div className="flex flex-wrap items-center gap-1.5 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-[12px] text-[var(--muted)]">
                <span className="flex items-center gap-1 font-medium text-[var(--text)] shrink-0">
                  <Clock className="size-3.5 text-[var(--accent)]" />
                  Queued ({messageQueue.length}):
                </span>
                {messageQueue.map((q) => (
                  <span
                    key={q.id}
                    className="inline-flex items-center gap-1.5 rounded-[6px] border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 text-[12px] text-[var(--text)] max-w-[220px]"
                    title={q.prompt}
                  >
                    <span className="truncate">{q.prompt || 'Attachment'}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setMessageQueue((prev) => prev.filter((item) => item.id !== q.id))
                      }
                      aria-label="Remove queued message"
                      className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer leading-none"
                      title="Remove from queue"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Bottom Docked Composer */}
          <div className="w-full max-w-[780px] mx-auto px-4 sm:px-5 pt-1 pb-[max(12px,env(safe-area-inset-bottom))]">
            <ComposerPanel
              value={composerText}
              onChange={setComposerText}
              onSubmit={(text, opts, atts) => handleSendMessage(text, atts, opts)}
              isLoading={isProcessing}
              onStop={handleStopGeneration}
              placeholder="Ask anything... (/ for commands)"
              agents={agents}
              models={availableModels}
              selectedModelId={activeSession?.modelId || activeModel}
              onModelChange={handleModelChange}
              noTokenModelIds={noTokenModelIds}
              usage={usage}
              ollamaAvailable={ollamaAvailable}
              onRefreshModels={() => refreshModels(true)}
              autoFallbackLocal={autoFallbackLocal}
              onAutoFallbackLocalChange={handleAutoFallbackLocalChange}
              modelSelectorOpen={modelSelectorOpen}
              onModelSelectorOpenChange={setModelSelectorOpen}
              onSlashCommand={handleSlashCommand}
              activeBadge={activeComposerBadge}
              compactDefault={true}
              onOpenVoiceMode={() => setVoiceModeOpen(true)}
              onOpenGoLive={() => setGoLiveOpen(true)}
              showFooter={true}
            />
          </div>
        </>
      )}

      {/* Right-side ChapterScrubber for previous questions */}
      {(() => {
        const chapters: Chapter[] = [];
        for (let i = 0; i < displayableMessages.length; i++) {
          const m = displayableMessages[i];
          if (m.role !== 'user') continue;
          const nextMsg = displayableMessages[i + 1];
          const replyPreview =
            nextMsg && nextMsg.role === 'agent'
              ? nextMsg.content.replace(/[#*`>_]/g, '').slice(0, 140)
              : undefined;
          chapters.push({
            id: m.id,
            title: m.content.trim() || 'Question',
            description: replyPreview,
            meta: `#${chapters.length + 1} · ${new Date(m.timestamp).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}`,
          });
        }
        if (chapters.length === 0) return null;
        return (
          <div className="hidden lg:flex fixed right-4 top-1/2 -translate-y-1/2 z-30">
            <ChapterScrubber
              chapters={chapters}
              side="left"
              currentIndex={chapters.length - 1}
              label="Previous questions"
              onSelect={(chapter) => {
                document.getElementById(chapter.id)?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'center',
                });
              }}
            />
          </div>
        );
      })()}

      {/* Side popup when usage limit / token limit is completed */}
      {limitPopup && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-5 bottom-24 z-50 w-[320px] max-w-[calc(100vw-32px)] rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-2xl text-[var(--text)]"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-[13px] font-semibold">
              <AlertCircle className="size-4 text-amber-500 shrink-0" aria-hidden="true" />
              <span>{limitPopup.title}</span>
            </div>
            <button
              type="button"
              onClick={() => setLimitPopup(null)}
              aria-label="Dismiss limit notice"
              className="text-[var(--muted)] hover:text-[var(--text)] cursor-pointer p-0.5"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
          <p className="mt-1.5 text-[12px] leading-relaxed text-[var(--muted)]">
            {limitPopup.message}
          </p>
          {limitPopup.resetAt && (
            <div className="mt-1.5 text-[11px] font-medium text-[var(--muted)] tabular-nums">
              Resets in {formatPopupReset(limitPopup.resetAt)} (5-hour window)
            </div>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {availableModels.some((m) => m.source === 'groq') && (
              <button
                type="button"
                onClick={() => {
                  const groqModel = availableModels.find((m) => m.source === 'groq');
                  if (groqModel) handleModelChange(groqModel.id);
                  setLimitPopup(null);
                }}
                className="px-2.5 py-1 rounded-md text-[11.5px] font-medium bg-[var(--accent)] text-[var(--accent-contrast)] hover:opacity-90 cursor-pointer"
              >
                Switch to Groq
              </button>
            )}
            {availableModels.some((m) => m.source === 'anthropic') && (
              <button
                type="button"
                onClick={() => {
                  const claudeModel = availableModels.find((m) => m.source === 'anthropic');
                  if (claudeModel) handleModelChange(claudeModel.id);
                  setLimitPopup(null);
                }}
                className="px-2.5 py-1 rounded-md text-[11.5px] font-medium border border-[var(--border)] hover:bg-[var(--surface-hover)] cursor-pointer"
              >
                Switch to Claude
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setLimitPopup(null);
                setModelSelectorOpen(true);
              }}
              className="px-2.5 py-1 rounded-md text-[11.5px] font-medium text-[var(--muted)] hover:text-[var(--text)] cursor-pointer"
            >
              More models
            </button>
          </div>
        </div>
      )}

      {/* Agent Settings & Persona Configuration Modal */}
      <AgentSettingsModal
        isOpen={settingsModalOpen}
        agent={selectedAgentForModal}
        onClose={() => {
          setSettingsModalOpen(false);
          setSelectedAgentForModal(null);
        }}
        onSaveAgent={handleSaveAgent}
        onDeleteAgent={handleDeleteCustomAgent}
      />
      {/* Full-Screen Multilingual Voice Mode Overlay */}
      <VoiceModeOverlay
        open={voiceModeOpen}
        onClose={() => setVoiceModeOpen(false)}
        onAppendTurn={handleAppendVoiceTurn}
      />
      {/* Gemini Live Real-Time Voice & Vision Overlay */}
      <LiveUI
        isOpen={goLiveOpen}
        history={
          activeSession?.messages
            .filter((m) => (m.role === 'user' || m.role === 'agent') && m.content.trim())
            .slice(-12)
            .map((m) => ({
              role: m.role === 'user' ? ('user' as const) : ('assistant' as const),
              content: m.content,
            })) || []
        }
        onClose={handleCloseGoLive}
      />
      <ShareModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title={activeSession?.title || "Aivis Chat"}
        modelName={activeModel}
        messages={displayableMessages.map((m) => ({
          role: m.role === "user" ? "user" : "assistant",
          content: m.content,
          modelName: m.agentName || (m as any).modelName,
        }))}
      />
    </div>
  );
};

export default MultiAgentChat;



