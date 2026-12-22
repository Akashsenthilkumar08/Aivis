/**
 * WebSocket client for the Aivis /live backend relay.
 * Handles session startup, keep-alive pings, automatic reconnect on drop,
 * binary 16 kHz PCM audio streaming, and 1 fps JPEG video frame streaming.
 */

export interface LiveHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface LiveStartConfig {
  voice?: string;
  language?: string;
  history?: LiveHistoryMessage[];
}

export type ToolActionStatus =
  | 'pending'
  | 'running'
  | 'success'
  | 'failed'
  | 'denied'
  | 'cancelled';

export interface LiveToolStatusEvent {
  type: 'tool_status';
  callId: string;
  tool?: string;
  args?: Record<string, unknown>;
  riskLevel?: 'safe' | 'needs_confirmation';
  status: ToolActionStatus;
  result?: unknown;
  error?: string;
}

export interface LiveBrowserProgressEvent {
  type: 'browser_progress';
  step: number;
  maxSteps: number;
  status: string;
  url: string;
  action?: { type: string; [key: string]: unknown };
}

export interface InternetKingClientEvent {
  type: 'internet_king_event';
  searchId: string;
  phase:
    | 'provider_started'
    | 'provider_result'
    | 'page_reading'
    | 'page_done'
    | 'answer_streaming'
    | 'done'
    | 'error';
  query?: string;
  queries?: string[];
  providerId?: string;
  providerLabel?: string;
  sourceType?: string;
  status?: 'ok' | 'failed' | 'skipped';
  count?: number;
  latencyMs?: number;
  results?: Array<{
    title: string;
    url: string;
    snippet?: string;
    source: string;
    sourceType?: string;
    domain?: string;
    favicon?: string;
    publishedAt?: string;
  }>;
  url?: string;
  title?: string;
  delta?: string;
  answer?: string;
  sources?: Array<{
    title: string;
    url: string;
    snippet?: string;
    source: string;
    sourceType?: string;
    domain?: string;
    favicon?: string;
    publishedAt?: string;
  }>;
  error?: string;
}

export type LiveServerEvent =
  | { type: 'ready'; model: string; voice: string; sessionId?: string }
  | { type: 'input_transcript'; text: string }
  | { type: 'output_transcript'; text: string }
  | { type: 'interrupted' }
  | { type: 'turn_complete' }
  | { type: 'session_closed' }
  | { type: 'pong' }
  | { type: 'error'; fatal?: boolean; message: string }
  | LiveToolStatusEvent
  | LiveBrowserProgressEvent
  | InternetKingClientEvent
  | { type: 'open_url_action'; url: string };

export interface LiveClientCallbacks {
  onReady?: (model: string, voice: string) => void;
  onAudio?: (pcm24kBuffer: ArrayBuffer) => void;
  onInputTranscript?: (text: string) => void;
  onOutputTranscript?: (text: string) => void;
  onToolStatus?: (event: LiveToolStatusEvent) => void;
  onBrowserProgress?: (event: LiveBrowserProgressEvent) => void;
  onInternetKingEvent?: (event: InternetKingClientEvent) => void;
  onOpenUrl?: (url: string) => void;
  onInterrupted?: () => void;
  onTurnComplete?: () => void;
  onReconnecting?: (attempt: number) => void;
  onError?: (message: string, fatal: boolean) => void;
  onClose?: () => void;
}

const MAX_RECONNECT_ATTEMPTS = 4;
const PING_INTERVAL_MS = 20000;

export class LiveWebSocketClient {
  private ws: WebSocket | null = null;
  private config: LiveStartConfig = {};
  private callbacks: LiveClientCallbacks = {};
  private manualClose = false;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private readyTimer: ReturnType<typeof setTimeout> | null = null;
  private ready = false;

  connect(config: LiveStartConfig, callbacks: LiveClientCallbacks): void {
    this.config = config;
    this.callbacks = callbacks;
    this.manualClose = false;
    this.reconnectAttempts = 0;
    this.openSocket();
  }

  private getWebSocketUrl(): string {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/live`;
  }

  private openSocket(): void {
    if (this.manualClose) return;

    this.ready = false;
    const ws = new WebSocket(this.getWebSocketUrl());
    ws.binaryType = 'arraybuffer';
    this.ws = ws;

    ws.onopen = () => {
      this.reconnectAttempts = 0;
      this.sendJson({
        type: 'start',
        voice: this.config.voice,
        language: this.config.language,
        history: this.config.history,
      });
      this.startPingLoop();
      if (this.readyTimer) clearTimeout(this.readyTimer);
      this.readyTimer = setTimeout(() => {
        if (!this.ready && !this.manualClose) {
          this.callbacks.onError?.(
            'Gemini Live took too long to respond. Click Retry or close and reopen Aivis Live.',
            false
          );
          try {
            ws.close();
          } catch {}
        }
      }, 12_000);
    };

    ws.onmessage = (event: MessageEvent) => {
      if (event.data instanceof ArrayBuffer) {
        this.callbacks.onAudio?.(event.data);
        return;
      }
      if (typeof event.data === 'string') {
        try {
          const msg = JSON.parse(event.data) as LiveServerEvent;
          this.handleServerEvent(msg);
        } catch {
          // ignore malformed JSON frames
        }
      }
    };

    ws.onerror = () => {
      // Errors are followed by onclose; handled there unless never opened
    };

    ws.onclose = () => {
      this.stopPingLoop();
      if (this.readyTimer) {
        clearTimeout(this.readyTimer);
        this.readyTimer = null;
      }
      this.ready = false;

      if (this.manualClose) {
        this.callbacks.onClose?.();
        return;
      }

      if (this.reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
        this.reconnectAttempts += 1;
        this.callbacks.onReconnecting?.(this.reconnectAttempts);
        const delayMs = Math.min(4000, 750 * Math.pow(2, this.reconnectAttempts - 1));
        this.reconnectTimer = setTimeout(() => {
          this.openSocket();
        }, delayMs);
      } else {
        this.callbacks.onError?.('Connection lost. Please check your network and try again.', true);
        this.callbacks.onClose?.();
      }
    };
  }

  private handleServerEvent(msg: LiveServerEvent): void {
    switch (msg.type) {
      case 'ready':
        this.ready = true;
        if (this.readyTimer) {
          clearTimeout(this.readyTimer);
          this.readyTimer = null;
        }
        this.callbacks.onReady?.(msg.model, msg.voice);
        break;
      case 'input_transcript':
        this.callbacks.onInputTranscript?.(msg.text);
        break;
      case 'output_transcript':
        this.callbacks.onOutputTranscript?.(msg.text);
        break;
      case 'tool_status':
        this.callbacks.onToolStatus?.(msg);
        break;
      case 'browser_progress':
        this.callbacks.onBrowserProgress?.(msg);
        break;
      case 'internet_king_event':
        this.callbacks.onInternetKingEvent?.(msg);
        break;
      case 'open_url_action':
        this.callbacks.onOpenUrl?.(msg.url);
        break;
      case 'interrupted':
        this.callbacks.onInterrupted?.();
        break;
      case 'turn_complete':
        this.callbacks.onTurnComplete?.();
        break;
      case 'error':
        this.callbacks.onError?.(msg.message, Boolean(msg.fatal));
        break;
      case 'session_closed':
        if (!this.manualClose) {
          this.disconnect();
        }
        break;
      case 'pong':
        break;
    }
  }

  sendAudioChunk(pcm16Buffer: ArrayBuffer): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.ready) return;
    this.ws.send(pcm16Buffer);
  }

  sendVideoFrame(base64Jpeg: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.ready) return;
    this.sendJson({ type: 'video', data: base64Jpeg });
  }

  sendAudioEnd(): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.ready) return;
    this.sendJson({ type: 'audio_end' });
  }

  sendTextMessage(text: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.ready) return;
    this.sendJson({ type: 'text', text });
  }

  sendFileContext(payload: {
    name: string;
    mimeType: string;
    content?: string;
    base64?: string;
  }): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.ready) return;
    this.sendJson({ type: 'file_context', ...payload });
  }

  approveTool(callId: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.sendJson({ type: 'tool_approve', callId });
  }

  denyTool(callId: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.sendJson({ type: 'tool_deny', callId });
  }

  cancelTool(callId: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.sendJson({ type: 'tool_cancel', callId });
  }

  retryTool(callId: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.sendJson({ type: 'tool_retry', callId });
  }

  private sendJson(payload: Record<string, unknown>): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.pingTimer = setInterval(() => {
      this.sendJson({ type: 'ping' });
    }, PING_INTERVAL_MS);
  }

  private stopPingLoop(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  disconnect(): void {
    this.manualClose = true;
    this.ready = false;
    this.stopPingLoop();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close(1000, 'Client ended session');
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}
