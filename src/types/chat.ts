import type { ResearchSource, ResearchTreeState } from './research';
import type { StructuredErrorPayload } from './models';

export interface Agent {
  id: string;
  name: string;
  role: string;
  specialty: string;
  avatar: string;
  badge: string;
  color: string;
  borderColor: string;
  bgGradient: string;
  systemPrompt: string;
  tone: string;
  temperature: number;
  status: 'idle' | 'thinking' | 'speaking';
  enabled: boolean;
  voicePitch?: number;
  voiceRate?: number;
  isCustom?: boolean;
}

export interface CodeBlockData {
  language: string;
  code: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'agent' | 'system';
  agentId?: string;
  agentName?: string;
  agentRole?: string;
  agentColor?: string;
  agentAvatar?: string;
  content: string;
  timestamp: number;
  thoughtProcess?: string;
  reasoningDuration?: number;
  modelUsed?: string;
  modelId?: string;
  errorCode?: string;
  failedModelId?: string;
  errorInfo?: StructuredErrorPayload;
  finishReason?: string;
  fallbackNote?: string;
  branchedReply?: {
    modelId: string;
    modelName: string;
    content: string;
    isStreaming?: boolean;
    error?: string;
    errorInfo?: StructuredErrorPayload;
    finishReason?: string;
  };
  delegatedTo?: string;
  citations?: string[];
  searchSteps?: any[];
  researchTree?: ResearchTreeState;
  researchExpanded?: boolean;
  sources?: ResearchSource[];
  generatedImage?: {
    url: string;
    prompt: string;
    width?: number;
    height?: number;
    model?: string;
  };
  images?: Array<{
    id?: string;
    url: string;
    name?: string;
    mimeType?: string;
  }>;
  isStreaming?: boolean;
}

export type CollaborationMode = 'roundtable' | 'direct' | 'pipeline';

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  createdAt: number;
  updatedAt: number;
  mode: CollaborationMode;
  activeAgentId?: string;
  selectedAgentIds: string[];
  modelId?: string;
  isPinned?: boolean;
}
