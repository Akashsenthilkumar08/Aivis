export interface FallbackVoiceCallbacks {
  onState: (state: 'idle' | 'listening' | 'thinking' | 'speaking') => void;
  onUserTranscript: (text: string, language: string) => void;
  onAssistantReply: (text: string) => void;
  onError: (msg: string) => void;
}

export class WebSpeechVoiceFallback {
  private recognition: any = null;
  private active = false;
  private muted = false;
  private language = 'auto';
  private callbacks: FallbackVoiceCallbacks;

  constructor(callbacks: FallbackVoiceCallbacks) {
    this.callbacks = callbacks;
  }

  public isSupported(): boolean {
    return Boolean(
      typeof window !== 'undefined' &&
        ((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)
    );
  }

  public setLanguage(lang: string) {
    this.language = lang;
    if (this.recognition) {
      this.recognition.lang = lang === 'auto' ? navigator.language || 'en-US' : lang;
    }
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (muted && this.recognition) {
      try {
        this.recognition.stop();
      } catch {}
    } else if (!muted && this.active) {
      this.startListening();
    }
  }

  public start(lang = 'auto') {
    this.language = lang;
    this.active = true;
    if (!this.isSupported()) {
      this.callbacks.onError('Browser Web Speech API is not supported in this browser.');
      return;
    }
    this.startListening();
  }

  private startListening() {
    if (!this.active || this.muted) return;
    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.continuous = false;
    rec.interimResults = false;
    rec.lang = this.language === 'auto' ? navigator.language || 'en-US' : this.language;
    this.recognition = rec;

    this.callbacks.onState('listening');

    rec.onresult = async (event: any) => {
      const text = event.results?.[0]?.[0]?.transcript?.trim() || '';
      if (!text) {
        if (this.active && !this.muted) this.startListening();
        return;
      }

      const detectedLang = rec.lang.split('-')[0] || 'en';
      this.callbacks.onUserTranscript(text, detectedLang);
      this.callbacks.onState('thinking');

      try {
        const res = await fetch('/api/chat/agent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: `${text}\n\n(Reply concisely in 1 to 3 spoken sentences, plain text only.)`,
            stream: false,
          }),
        });
        const data = await res.json().catch(() => ({}));
        const reply = (data?.content || data?.error || 'Sorry, I could not answer that.').trim();
        this.callbacks.onAssistantReply(reply);
        this.speak(reply, rec.lang);
      } catch {
        this.callbacks.onError('Could not reach the assistant.');
        if (this.active && !this.muted) this.startListening();
      }
    };

    rec.onerror = (e: any) => {
      if (e?.error === 'not-allowed') {
        this.callbacks.onError('Microphone access was blocked. Allow microphone permission and try again.');
        this.stop();
        return;
      }
      if (this.active && !this.muted) {
        window.setTimeout(() => this.startListening(), 400);
      }
    };

    try {
      rec.start();
    } catch {}
  }

  private speak(text: string, lang: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      if (this.active && !this.muted) this.startListening();
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang || 'en-US';
    this.callbacks.onState('speaking');
    utter.onend = () => {
      if (this.active && !this.muted) this.startListening();
      else this.callbacks.onState('idle');
    };
    utter.onerror = () => {
      if (this.active && !this.muted) this.startListening();
      else this.callbacks.onState('idle');
    };
    window.speechSynthesis.speak(utter);
  }

  public interrupt() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (this.active && !this.muted) {
      this.startListening();
    } else {
      this.callbacks.onState('idle');
    }
  }

  public stop() {
    this.active = false;
    try {
      this.recognition?.stop();
    } catch {}
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    this.callbacks.onState('idle');
  }
}
