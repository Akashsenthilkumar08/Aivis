/**
 * Live audio capture using getUserMedia + AudioWorklet (never ScriptProcessor).
 * Downsamples microphone input to 16-bit little-endian PCM at 16,000 Hz and
 * emits continuous chunks plus RMS audio levels for UI reactivity & barge-in.
 */

export interface AudioCaptureCallbacks {
  /** Called with raw 16-bit PCM bytes (16 kHz mono, little-endian). */
  onAudioChunk: (pcm16Buffer: ArrayBuffer) => void;
  /** Called periodically with normalized RMS level in [0, 1]. */
  onLevel?: (rms: number) => void;
  /** Called when sustained high mic energy overlaps bot playback (possible echo). */
  onEchoSuspected?: () => void;
}

export interface AudioCaptureOptions {
  /** Optional function returning whether the bot is currently speaking. */
  isBotSpeaking?: () => boolean;
}

const TARGET_SAMPLE_RATE = 16000;

/**
 * Inline AudioWorkletProcessor code loaded via Blob URL so no extra static
 * asset configuration is required in Vite or production builds.
 */
const WORKLET_PROCESSOR_SOURCE = `
class LivePcmCaptureProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.targetRate = (options && options.processorOptions && options.processorOptions.targetRate) || 16000;
    this.inputRate = sampleRate;
    this.ratio = this.inputRate / this.targetRate;
    this.buffer = [];
    this.chunkSamples = 1600; // 100ms at 16 kHz
    this.resampleOffset = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0] || input[0].length === 0) {
      return true;
    }

    const channel = input[0];

    // Linear-interpolation downsampler to 16 kHz mono
    if (Math.abs(this.inputRate - this.targetRate) < 1) {
      for (let i = 0; i < channel.length; i++) {
        this.buffer.push(channel[i]);
      }
    } else {
      let pos = this.resampleOffset;
      while (pos < channel.length) {
        const idx = Math.floor(pos);
        const frac = pos - idx;
        const s0 = channel[idx];
        const s1 = idx + 1 < channel.length ? channel[idx + 1] : s0;
        this.buffer.push(s0 + (s1 - s0) * frac);
        pos += this.ratio;
      }
      this.resampleOffset = pos - channel.length;
    }

    while (this.buffer.length >= this.chunkSamples) {
      const slice = this.buffer.splice(0, this.chunkSamples);
      const pcm16 = new Int16Array(slice.length);
      let sumSq = 0;

      for (let i = 0; i < slice.length; i++) {
        const clamped = Math.max(-1, Math.min(1, slice[i]));
        sumSq += clamped * clamped;
        pcm16[i] = clamped < 0 ? Math.round(clamped * 32768) : Math.round(clamped * 32767);
      }

      const rms = Math.sqrt(sumSq / slice.length);
      this.port.postMessage(
        { pcm16: pcm16.buffer, rms },
        [pcm16.buffer]
      );
    }

    return true;
  }
}

registerProcessor('live-pcm-capture-processor', LivePcmCaptureProcessor);
`;

export class LiveAudioCapture {
  private stream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private silentGain: GainNode | null = null;
  private workletUrl: string | null = null;
  private muted = false;
  private overlapCount = 0;
  private echoNotified = false;

  async start(
    callbacks: AudioCaptureCallbacks,
    options: AudioCaptureOptions = {},
  ): Promise<void> {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('UNSUPPORTED_BROWSER');
    }

    // Must be called from a user gesture in Chrome to avoid autoplay suspension
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });
    this.stream = stream;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

    if (!AudioCtx) {
      this.stop();
      throw new Error('UNSUPPORTED_BROWSER');
    }

    const audioCtx = new AudioCtx({ latencyHint: 'interactive' });
    this.audioCtx = audioCtx;

    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }

    if (!audioCtx.audioWorklet) {
      this.stop();
      throw new Error('UNSUPPORTED_BROWSER');
    }

    const blob = new Blob([WORKLET_PROCESSOR_SOURCE], { type: 'application/javascript' });
    this.workletUrl = URL.createObjectURL(blob);
    await audioCtx.audioWorklet.addModule(this.workletUrl);

    const source = audioCtx.createMediaStreamSource(stream);
    this.sourceNode = source;

    const worklet = new AudioWorkletNode(audioCtx, 'live-pcm-capture-processor', {
      numberOfInputs: 1,
      numberOfOutputs: 1,
      channelCount: 1,
      processorOptions: { targetRate: TARGET_SAMPLE_RATE },
    });
    this.workletNode = worklet;

    // Connect to a zero-gain node so Chrome keeps pulling the AudioWorklet graph
    // without routing mic audio back to the speakers.
    const silentGain = audioCtx.createGain();
    silentGain.gain.value = 0;
    this.silentGain = silentGain;

    worklet.port.onmessage = (event: MessageEvent<{ pcm16: ArrayBuffer; rms: number }>) => {
      if (this.muted) {
        callbacks.onLevel?.(0);
        return;
      }

      const { pcm16, rms } = event.data;
      callbacks.onLevel?.(rms);

      // Heuristic echo detection: sustained moderate-to-high mic energy while bot speaks
      if (options.isBotSpeaking?.() && rms > 0.08) {
        this.overlapCount += 1;
        if (this.overlapCount >= 12 && !this.echoNotified) {
          this.echoNotified = true;
          callbacks.onEchoSuspected?.();
        }
      } else {
        this.overlapCount = Math.max(0, this.overlapCount - 1);
      }

      callbacks.onAudioChunk(pcm16);
    };

    source.connect(worklet);
    worklet.connect(silentGain);
    silentGain.connect(audioCtx.destination);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.stream) {
      for (const track of this.stream.getAudioTracks()) {
        track.enabled = !muted;
      }
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  stop(): void {
    if (this.workletNode) {
      this.workletNode.port.onmessage = null;
      try {
        this.workletNode.disconnect();
      } catch {
        // ignore disconnect errors during teardown
      }
      this.workletNode = null;
    }

    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // ignore
      }
      this.sourceNode = null;
    }

    if (this.silentGain) {
      try {
        this.silentGain.disconnect();
      } catch {
        // ignore
      }
      this.silentGain = null;
    }

    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }

    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }

    if (this.workletUrl) {
      URL.revokeObjectURL(this.workletUrl);
      this.workletUrl = null;
    }

    this.overlapCount = 0;
    this.echoNotified = false;
  }
}
