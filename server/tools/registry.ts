import { Type, type FunctionDeclaration } from '@google/genai';

export type ToolRiskLevel = 'safe' | 'needs_confirmation';

export interface ToolParamSchema {
  type: 'string' | 'number' | 'boolean';
  description: string;
  required?: boolean;
  maxLength?: number;
  enum?: string[];
}

export interface ToolContext {
  sessionId: string;
  signal: AbortSignal;
  clientEmit: (event: Record<string, unknown>) => void;
}

export interface LiveToolDefinition {
  name: string;
  description: string;
  riskLevel: ToolRiskLevel;
  parameters: Record<string, ToolParamSchema>;
  timeoutMs?: number;
  handler: (args: Record<string, unknown>, ctx: ToolContext) => Promise<Record<string, unknown>>;
}

export interface ActionAuditEntry {
  timestamp: string;
  sessionId: string;
  callId: string;
  tool: string;
  args: Record<string, unknown>;
  status: 'pending' | 'running' | 'success' | 'failed' | 'denied' | 'cancelled';
  result?: unknown;
  error?: string;
}

const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_TOOL_CALLS_PER_MINUTE = 12;

export class LiveToolRegistry {
  private tools = new Map<string, LiveToolDefinition>();
  private sessionCallTimestamps = new Map<string, number[]>();
  private auditLog: ActionAuditEntry[] = [];

  register(tool: LiveToolDefinition): void {
    this.tools.set(tool.name, tool);
  }

  get(name: string): LiveToolDefinition | undefined {
    return this.tools.get(name);
  }

  list(): LiveToolDefinition[] {
    return Array.from(this.tools.values());
  }

  /**
   * Converts registered tools into Gemini Live FunctionDeclarations.
   */
  toGeminiFunctionDeclarations(): FunctionDeclaration[] {
    return this.list().map((tool) => {
      const properties: Record<string, { type: Type; description: string; enum?: string[] }> = {};
      const required: string[] = [];

      for (const [key, param] of Object.entries(tool.parameters)) {
        const genaiType =
          param.type === 'number'
            ? Type.NUMBER
            : param.type === 'boolean'
              ? Type.BOOLEAN
              : Type.STRING;

        properties[key] = {
          type: genaiType,
          description: param.description,
          ...(param.enum ? { enum: param.enum } : {}),
        };
        if (param.required) {
          required.push(key);
        }
      }

      return {
        name: tool.name,
        description: tool.description,
        parameters: {
          type: Type.OBJECT,
          properties,
          required,
        },
      };
    });
  }

  /**
   * Validates and sanitizes raw arguments against the tool schema.
   */
  validateAndSanitize(
    tool: LiveToolDefinition,
    rawArgs: unknown
  ): { ok: true; args: Record<string, unknown> } | { ok: false; error: string } {
    if (rawArgs !== undefined && (typeof rawArgs !== 'object' || rawArgs === null || Array.isArray(rawArgs))) {
      return { ok: false, error: 'Arguments must be a JSON object.' };
    }
    const input = (rawArgs as Record<string, unknown>) || {};
    const sanitized: Record<string, unknown> = {};

    for (const [key, schema] of Object.entries(tool.parameters)) {
      const val = input[key];
      if (val === undefined || val === null || val === '') {
        if (schema.required) {
          return { ok: false, error: `Missing required parameter "${key}".` };
        }
        continue;
      }

      if (schema.type === 'string') {
        const str = String(val).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
        const limit = schema.maxLength ?? 2000;
        const clipped = str.slice(0, limit);
        if (schema.enum && !schema.enum.includes(clipped)) {
          return { ok: false, error: `Invalid value for "${key}".` };
        }
        sanitized[key] = clipped;
      } else if (schema.type === 'number') {
        const num = Number(val);
        if (!Number.isFinite(num)) {
          return { ok: false, error: `Parameter "${key}" must be a valid number.` };
        }
        sanitized[key] = num;
      } else if (schema.type === 'boolean') {
        sanitized[key] = Boolean(val);
      }
    }

    return { ok: true, args: sanitized };
  }

  checkRateLimit(sessionId: string): boolean {
    const now = Date.now();
    const recent = (this.sessionCallTimestamps.get(sessionId) || []).filter(
      (ts) => now - ts < 60_000
    );
    if (recent.length >= MAX_TOOL_CALLS_PER_MINUTE) {
      return false;
    }
    recent.push(now);
    this.sessionCallTimestamps.set(sessionId, recent);
    return true;
  }

  recordAudit(entry: ActionAuditEntry): void {
    this.auditLog.push(entry);
    if (this.auditLog.length > 500) {
      this.auditLog.shift();
    }
    console.info(
      `[LiveTool] ${entry.timestamp} session=${entry.sessionId} tool=${entry.tool} status=${entry.status}`,
      JSON.stringify(entry.args)
    );
  }

  async executeWithTimeout(
    tool: LiveToolDefinition,
    args: Record<string, unknown>,
    ctx: ToolContext,
    externalController?: AbortController
  ): Promise<Record<string, unknown>> {
    const timeoutMs = tool.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const controller = externalController ?? new AbortController();
    const timer = setTimeout(() => {
      controller.abort(new Error(`Tool "${tool.name}" timed out after ${Math.round(timeoutMs / 1000)}s.`));
    }, timeoutMs);

    try {
      const result = await tool.handler(args, {
        ...ctx,
        signal: controller.signal,
      });
      // Wrap output clearly as untrusted tool data to mitigate prompt injection
      return {
        ok: true,
        untrustedToolData: result,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
