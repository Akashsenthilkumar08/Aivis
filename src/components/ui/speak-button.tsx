import React, { useState, useEffect } from 'react';
import { Volume2, VolumeX, Loader2 } from 'lucide-react';
import {
  speakWithElevenLabs,
  stopCurrentSpeech,
  isSpeechPlaying,
  getTtsQuota,
  MAX_TTS_READS_PER_DAY,
} from '../../utils/elevenlabs';

interface SpeakButtonProps {
  text: string;
  className?: string;
}

export const SpeakButton: React.FC<SpeakButtonProps> = ({ text, className = '' }) => {
  const [status, setStatus] = useState<'idle' | 'loading' | 'playing' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [quota, setQuota] = useState(getTtsQuota());

  // Refresh quota whenever it might have changed
  useEffect(() => {
    setQuota(getTtsQuota());
  }, [status]);

  const handleClick = async () => {
    // If currently playing, stop it
    if (status === 'playing') {
      stopCurrentSpeech();
      setStatus('idle');
      return;
    }

    // Hard quota check before even trying
    const currentQuota = getTtsQuota();
    setQuota(currentQuota);
    if (!currentQuota.canSpeak) {
      setErrorMsg(`Daily limit reached (${MAX_TTS_READS_PER_DAY}/day). Resets tomorrow.`);
      setStatus('error');
      setTimeout(() => setStatus('idle'), 3500);
      return;
    }

    setStatus('loading');
    setErrorMsg('');

    try {
      await speakWithElevenLabs(text);
      setStatus('playing');
      setQuota(getTtsQuota());

      // Poll until audio stops
      const poll = setInterval(() => {
        if (!isSpeechPlaying()) {
          setStatus('idle');
          clearInterval(poll);
        }
      }, 300);
    } catch (err: any) {
      const msg: string = err?.message || '';
      if (msg.startsWith('QUOTA_EXCEEDED:')) {
        setErrorMsg(`Daily limit reached (${MAX_TTS_READS_PER_DAY}/day). Resets tomorrow.`);
      } else {
        setErrorMsg('Voice unavailable. Try again.');
      }
      setStatus('error');
      setQuota(getTtsQuota());
      setTimeout(() => setStatus('idle'), 3500);
    }
  };

  const isDisabled = quota.remaining === 0 && status === 'idle';

  return (
    <div className="relative inline-flex flex-col items-start">
      <button
        type="button"
        onClick={handleClick}
        disabled={isDisabled || status === 'loading'}
        title={
          isDisabled
            ? `Daily voice limit reached (${MAX_TTS_READS_PER_DAY}/day). Resets tomorrow.`
            : status === 'playing'
            ? 'Stop speaking'
            : `Speak aloud (${quota.remaining}/${MAX_TTS_READS_PER_DAY} reads left today)`
        }
        className={`flex items-center gap-1 p-1.5 rounded-lg transition-all ${
          isDisabled
            ? 'text-slate-600 cursor-not-allowed opacity-50'
            : status === 'playing'
            ? 'text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20'
            : status === 'error'
            ? 'text-rose-400 bg-rose-500/10'
            : 'text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer'
        } ${className}`}
      >
        {status === 'loading' ? (
          <Loader2 className="size-3.5 animate-spin" />
        ) : status === 'playing' ? (
          <VolumeX className="size-3.5" />
        ) : (
          <Volume2 className="size-3.5" />
        )}

        {/* Remaining reads badge */}
        {status === 'idle' && (
          <span
            className={`text-[9px] font-bold leading-none ${
              quota.remaining <= 1 ? 'text-rose-400' : 'text-slate-500'
            }`}
          >
            {quota.remaining}/{MAX_TTS_READS_PER_DAY}
          </span>
        )}
      </button>

      {/* Error tooltip */}
      {status === 'error' && errorMsg && (
        <div className="absolute bottom-full left-0 mb-1.5 z-50 w-max max-w-xs px-2.5 py-1.5 rounded-lg bg-rose-950 border border-rose-500/40 text-rose-300 text-[10px] leading-tight shadow-xl animate-in fade-in slide-in-from-bottom-1 duration-200">
          🚫 {errorMsg}
        </div>
      )}
    </div>
  );
};
