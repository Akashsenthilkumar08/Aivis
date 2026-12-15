import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Lock,
  X,
  Sparkles,
  Film,
  RefreshCw,
  Clock,
  Zap,
  Layers,
  ArrowRight,
  ShieldAlert,
  Quote,
} from 'lucide-react';

export interface VideoLockedModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const CINEMATIC_QUOTES = [
  {
    quote: "The future belongs to those who believe in the beauty of their dreams.",
    author: "Eleanor Roosevelt",
    context: "Our AI Video Engine is undergoing massive GPU cluster upgrades to bring cinematic dreamscapes to life.",
  },
  {
    quote: "Cinema is a matter of what's in the frame and what's out.",
    author: "Martin Scorsese",
    context: "We are calibrating next-gen diffusion models for pixel-perfect frame composition and realistic motion.",
  },
  {
    quote: "Creativity is intelligence having fun.",
    author: "Albert Einstein",
    context: "Full-motion neural text-to-video with physics, fluid dynamics, and 60fps rendering will unlock soon.",
  },
  {
    quote: "Innovation distinguishes between a leader and a follower.",
    author: "Steve Jobs",
    context: "Upgrading to dedicated H100 GPU clusters to ensure instant, zero-queue video generation.",
  },
  {
    quote: "Every great film should seem new every time you see it.",
    author: "Roger Ebert",
    context: "Fine-tuning Wan 2.1 & LTX-Video neural weights for photorealistic 1080p storytelling.",
  },
];

export const VideoLockedModal: React.FC<VideoLockedModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [quoteIndex, setQuoteIndex] = useState(0);
  const [isRotating, setIsRotating] = useState(false);
  const [isNotified, setIsNotified] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setQuoteIndex(Math.floor(Math.random() * CINEMATIC_QUOTES.length));
      setIsNotified(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const currentQuote = CINEMATIC_QUOTES[quoteIndex];

  const handleNextQuote = () => {
    setIsRotating(true);
    setTimeout(() => {
      setQuoteIndex((prev) => (prev + 1) % CINEMATIC_QUOTES.length);
      setIsRotating(false);
    }, 150);
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in-0 duration-200"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg bg-[#0e131d] border border-purple-500/30 rounded-2xl shadow-2xl shadow-purple-950/50 overflow-hidden text-slate-100 p-6 sm:p-7 flex flex-col items-center text-center space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Ambient Top Glow */}
        <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-80 h-32 bg-gradient-to-r from-purple-600/30 via-indigo-600/30 to-purple-600/30 blur-3xl pointer-events-none" />

        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          title="Close"
        >
          <X className="size-5" />
        </button>

        {/* Pulsing Lock & Film Reel Icon */}
        <div className="relative mt-2">
          <div className="relative size-20 rounded-2xl bg-gradient-to-tr from-purple-900/60 via-indigo-900/40 to-slate-900 border border-purple-500/50 flex items-center justify-center shadow-lg shadow-purple-600/20">
            <Film className="size-9 text-purple-300 opacity-60" />
            <div className="absolute -bottom-2 -right-2 size-8 rounded-full bg-gradient-to-tr from-amber-500 to-amber-600 border-2 border-[#0e131d] flex items-center justify-center shadow-md">
              <Lock className="size-4 text-slate-950 stroke-[2.5]" />
            </div>
          </div>
          {/* Animated Glow Rings */}
          <div className="absolute inset-0 size-20 rounded-2xl border border-purple-400/40 animate-ping opacity-25 pointer-events-none" />
        </div>

        {/* Status Badge */}
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-semibold uppercase tracking-wider">
          <Clock className="size-3.5" />
          <span>Under Neural GPU Calibration</span>
        </div>

        {/* Headline */}
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
            AI Video Studio is Locked
          </h2>
          <p className="text-xs text-slate-400 mt-1.5 max-w-sm mx-auto leading-relaxed">
            Our high-definition text-to-video diffusion clusters are currently undergoing infrastructure maintenance and dedicated GPU capacity expansion.
          </p>
        </div>

        {/* Inspiring Cinematic Quote Card */}
        <div className="w-full bg-[#151c2a]/80 border border-slate-700/60 rounded-xl p-4 text-left relative overflow-hidden group">
          <div className="flex items-start gap-3">
            <Quote className="size-5 text-purple-400 shrink-0 mt-0.5 opacity-80" />
            <div className="space-y-1.5 flex-1 min-w-0">
              <p
                className={`text-xs sm:text-sm text-slate-200 font-serif italic leading-relaxed transition-opacity duration-150 ${
                  isRotating ? 'opacity-0' : 'opacity-100'
                }`}
              >
                "{currentQuote.quote}"
              </p>
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] font-semibold text-purple-300">
                  — {currentQuote.author}
                </span>
                <button
                  type="button"
                  onClick={handleNextQuote}
                  className="text-[10px] text-slate-400 hover:text-white flex items-center gap-1 transition-colors cursor-pointer"
                  title="Next Quote"
                >
                  <RefreshCw className="size-3" />
                  <span>Inspire me</span>
                </button>
              </div>
            </div>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-700/50 text-[11px] text-slate-400 leading-snug">
            {currentQuote.context}
          </div>
        </div>

        {/* Upcoming Features Pills */}
        <div className="w-full grid grid-cols-2 gap-2 text-left pt-1">
          <div className="flex items-center gap-2 p-2 rounded-lg bg-[#141a26] border border-slate-800 text-[11px] text-slate-300">
            <Zap className="size-3.5 text-amber-400 shrink-0" />
            <span>Wan 2.1 & LTX-Video</span>
          </div>
          <div className="flex items-center gap-2 p-2 rounded-lg bg-[#141a26] border border-slate-800 text-[11px] text-slate-300">
            <Sparkles className="size-3.5 text-purple-400 shrink-0" />
            <span>1080p 60 FPS Motion</span>
          </div>
          <div className="flex items-center gap-2 p-2 rounded-lg bg-[#141a26] border border-slate-800 text-[11px] text-slate-300">
            <Layers className="size-3.5 text-cyan-400 shrink-0" />
            <span>Multi-Scene Stories</span>
          </div>
          <div className="flex items-center gap-2 p-2 rounded-lg bg-[#141a26] border border-slate-800 text-[11px] text-slate-300">
            <Film className="size-3.5 text-emerald-400 shrink-0" />
            <span>Cinema Camera Motion</span>
          </div>
        </div>

        {/* Action Button */}
        <div className="w-full pt-1">
          <button
            type="button"
            onClick={() => {
              setIsNotified(true);
              setTimeout(() => onClose(), 1200);
            }}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-purple-600 via-indigo-600 to-purple-600 hover:opacity-95 text-white font-bold text-xs tracking-wide shadow-lg shadow-purple-600/30 transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            {isNotified ? (
              <>
                <Sparkles className="size-4 text-emerald-300 animate-spin" />
                <span>You will be notified at launch! ✨</span>
              </>
            ) : (
              <>
                <span>Understood • Notify Me When Ready</span>
                <ArrowRight className="size-3.5" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

