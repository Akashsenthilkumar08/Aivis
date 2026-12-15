import React from "react";
import type { ProviderName } from "../../../types/models";

export const PROVIDER_LOGOS: Record<ProviderName, React.ReactNode> = {
  OpenAI: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-full h-full text-slate-900 dark:text-slate-200">
      {/* OpenAI logo - whorl/spiral */}
      <circle cx="12" cy="12" r="8" />
      <path d="M12 6v12M6 12h12" strokeLinecap="round" />
    </svg>
  ),
  
  Claude: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-full h-full">
      {/* Claude - solid C letter */}
      <text x="50%" y="50%" dominantBaseline="middle" textAnchor="middle" fontSize="16" fontWeight="bold">
        C
      </text>
    </svg>
  ),

  Groq: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="w-full h-full">
      {/* Groq - concentric circles */}
      <circle cx="12" cy="12" r="2" fill="currentColor" />
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="10" />
    </svg>
  ),

  HuggingFace: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-full h-full">
      {/* Hugging Face - emoji style face */}
      <text x="50%" y="50%" dominantBaseline="middle" textAnchor="middle" fontSize="18">
        🤗
      </text>
    </svg>
  ),

  Ollama: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-full h-full">
      {/* Ollama - llama head */}
      <circle cx="12" cy="10" r="4" />
      <circle cx="8" cy="6" r="1.5" fill="currentColor" />
      <circle cx="16" cy="6" r="1.5" fill="currentColor" />
      <path d="M10 14c-0.5 2-0.5 3 0 4" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
      <path d="M14 14c0.5 2 0.5 3 0 4" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
    </svg>
  ),

  Sarvam: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-full h-full">
      {/* Sarvam - S letter */}
      <text x="50%" y="50%" dominantBaseline="middle" textAnchor="middle" fontSize="16" fontWeight="bold">
        S
      </text>
    </svg>
  ),

  DeepSeek: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-full h-full">
      {/* DeepSeek - magnifying glass */}
      <circle cx="9" cy="10" r="5" />
      <line x1="13" y1="14" x2="17" y2="18" strokeLinecap="round" />
    </svg>
  ),

  Amazon: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-full h-full">
      {/* Amazon - A letter */}
      <text x="50%" y="50%" dominantBaseline="middle" textAnchor="middle" fontSize="16" fontWeight="bold">
        A
      </text>
    </svg>
  ),

  NVIDIA: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-full h-full text-lime-600 dark:text-lime-400">
      {/* NVIDIA GPU cores - clean grid pattern */}
      <g fillOpacity="1">
        <rect x="2" y="2" width="3.5" height="3.5" fill="currentColor" />
        <rect x="6.25" y="2" width="3.5" height="3.5" fill="currentColor" />
        <rect x="10.5" y="2" width="3.5" height="3.5" fill="currentColor" />
        <rect x="14.75" y="2" width="3.5" height="3.5" fill="currentColor" opacity="0.7" />
        
        <rect x="2" y="6.25" width="3.5" height="3.5" fill="currentColor" />
        <rect x="6.25" y="6.25" width="3.5" height="3.5" fill="currentColor" />
        <rect x="10.5" y="6.25" width="3.5" height="3.5" fill="currentColor" />
        <rect x="14.75" y="6.25" width="3.5" height="3.5" fill="currentColor" opacity="0.7" />
        
        <rect x="2" y="10.5" width="3.5" height="3.5" fill="currentColor" />
        <rect x="6.25" y="10.5" width="3.5" height="3.5" fill="currentColor" />
        <rect x="10.5" y="10.5" width="3.5" height="3.5" fill="currentColor" />
        <rect x="14.75" y="10.5" width="3.5" height="3.5" fill="currentColor" opacity="0.7" />
        
        <rect x="2" y="14.75" width="3.5" height="3.5" fill="currentColor" opacity="0.8" />
        <rect x="6.25" y="14.75" width="3.5" height="3.5" fill="currentColor" opacity="0.8" />
        <rect x="10.5" y="14.75" width="3.5" height="3.5" fill="currentColor" opacity="0.8" />
        <rect x="14.75" y="14.75" width="3.5" height="3.5" fill="currentColor" opacity="0.6" />
      </g>
    </svg>
  ),

  Others: (
    <svg viewBox="0 0 24 24" fill="currentColor" className="w-full h-full">
      {/* Others - plus sign */}
      <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <line x1="12" y1="8" x2="12" y2="16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="8" y1="12" x2="16" y2="12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  ),
};

