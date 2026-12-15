export type ProviderName =
  | "OpenAI"
  | "Claude"
  | "Groq"
  | "HuggingFace"
  | "Ollama"
  | "Sarvam"
  | "DeepSeek"
  | "Amazon"
  | "Others";

export interface ModelCapabilities {
  vision?: boolean;
  tools?: boolean;
  reasoning?: boolean;
}

export interface ModelInfo {
  id: string;
  name: string;
  provider: ProviderName;
  source: "genzdealz" | "anthropic" | "groq" | "huggingface" | "ollama" | "openrouter";
  description?: string;
  capabilities?: ModelCapabilities;
  availableTokens?: number | null;
  noTokens?: boolean;
  noKey?: boolean;
  contextLength?: number;
  maxOutputTokens?: number;
  sizeBytes?: number;
  sizeLabel?: string;
  fast?: boolean;
  offline?: boolean;
  hint?: string;
}

export type ErrorActionType = "shorter_answer" | "switch_model" | "retry";

export interface StructuredErrorPayload {
  code: string;
  title: string;
  message: string;
  actions: ErrorActionType[];
  retryAfter?: number;
  details?: {
    provider?: string;
    modelId?: string;
    statusCode?: number;
    requestId?: string;
  };
}

export interface ModelsResponse {
  models: ModelInfo[];
  discoveryAvailable: boolean;
  anthropicEnabled: boolean;
  ollamaAvailable?: boolean;
  claudeError?: string;
}

export type UsageTier = "gzd" | "claude" | "groq" | "openrouter";

export interface UsageTierStatus {
  tier: UsageTier;
  label: string;
  used5h: number;
  limit5h: number;
  remaining5h: number;
  resetAt: number;
  usedDaily: number;
  limitDaily: number;
  remainingDaily: number;
  dailyResetAt: number;
}

export interface UsageResponse {
  tiers: Record<UsageTier, UsageTierStatus>;
}

const PROVIDER_RAIL_COLORS: Record<ProviderName, string> = {
  OpenAI: "#34a87a",
  Claude: "#c78936",
  Groq: "#cf5d72",
  HuggingFace: "#e5a00d",
  Ollama: "#69b88a",
  Sarvam: "#6f77c9",
  DeepSeek: "#4298c9",
  Amazon: "#cc7f3e",
  Others: "#7b8499",
};

export function inferProviderFromModel(modelId?: string, modelName?: string): ProviderName {
  const s = `${modelId || ""} ${modelName || ""}`.toLowerCase();
  if (s.includes(":") && !s.includes("/")) return "Ollama";
  if (s.includes("hf/") || s.includes("huggingface")) return "HuggingFace";
  if (s.includes("groq/")) return "Groq";
  if (s.includes("claude") || s.includes("anthropic")) return "Claude";
  if (s.includes("openai") || s.includes("gpt-")) return "OpenAI";
  if (s.includes("deepseek")) return "DeepSeek";
  if (s.includes("sarvam")) return "Sarvam";
  if (s.includes("amazon") || s.includes("nova") || s.includes("ergo")) return "Amazon";
  return "Others";
}

export function getProviderRailColor(provider?: ProviderName | string): string {
  if (!provider) return "var(--border-strong)";
  return PROVIDER_RAIL_COLORS[provider as ProviderName] || "var(--border-strong)";
}
