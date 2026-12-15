import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Download, Maximize2, X, Sparkles, Copy, Check, RefreshCw } from 'lucide-react';
import { getImageQuota, stripWatermark } from '../../utils/image-quota';
import { ImageGeneration } from '../ui/image-generation';
import { GridReveal } from '../ui/grid-reveal';

interface GeneratedImageCardProps {
  url: string;
  prompt: string;
  model?: string;
  width?: number;
  height?: number;
  onRegenerate?: () => void;
}

export const GeneratedImageCard: React.FC<GeneratedImageCardProps> = ({
  url,
  prompt,
  model = 'Flux.1 HD',
  onRegenerate,
}) => {
  const [loaded, setLoaded] = useState(false);
  const [cleanUrl, setCleanUrl] = useState<string>(url);
  const [progress, setProgress] = useState(17);
  const [downloading, setDownloading] = useState(false);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  useEffect(() => {
    if (loaded) return;
    const interval = setInterval(() => {
      setProgress((prev) => (prev < 90 ? prev + Math.floor(Math.random() * 8) + 4 : prev));
    }, 400);
    return () => clearInterval(interval);
  }, [loaded]);

  const quota = getImageQuota();

  const handleImageLoaded = async () => {
    // Strip watermark on a canvas, then reveal the card
    const stripped = await stripWatermark(url);
    setCleanUrl(stripped);
    setLoaded(true);
  };

  const handleDownload = async () => {
    try {
      setDownloading(true);
      const cleanName = prompt.slice(0, 25).replace(/[^a-zA-Z0-9]/g, '_');
      const fileName = `nexus_flux_${cleanName}_${Date.now()}.png`;
      // cleanUrl is already a data URL (from canvas) – convert to blob directly
      const res = await fetch(cleanUrl);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(cleanUrl, '_blank');
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      // ignore
    }
  };

  // While generating/loading image, render ChatGPT-style small screen with animated dots and percentage
  if (!loaded) {
    return (
      <div className="my-2 animate-in fade-in duration-300">
        <ImageGeneration prompt={prompt} progress={progress} />
        {/* Hidden image preloader – triggers watermark strip on load */}
        <img
          src={url}
          alt={prompt}
          className="hidden"
          onLoad={handleImageLoaded}
        />
      </div>
    );
  }

  return (
    <div className="w-full max-w-sm my-3 rounded-2xl overflow-hidden border border-slate-800 bg-slate-950/70 shadow-2xl backdrop-blur-md group/card animate-in fade-in zoom-in-95 duration-400">
      {/* Top Header Bar */}
      <div className="flex items-center justify-between px-3.5 py-2 border-b border-slate-800/80 bg-slate-900/40 text-xs">
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 font-semibold tracking-wide text-[11px]">
            <Sparkles className="size-3 text-indigo-400" />
            <span>{model}</span>
          </span>
          <span className="text-slate-400 font-mono text-[11px]">1024×1024</span>
        </div>

        {/* Quota Badge */}
        <div className="text-[11px] text-slate-400 font-medium flex items-center gap-1" title={`Limit: 12 images per 12 hours. Resets in ${quota.formattedReset}`}>
          <span className="text-emerald-400 font-semibold">{quota.remaining}</span>
          <span className="text-slate-500">/</span>
          <span className="text-slate-400">{quota.max} left</span>
        </div>
      </div>

      {/* Image Preview Container */}
      <div className="relative aspect-square w-full bg-slate-900/90 overflow-hidden flex items-center justify-center">
        <GridReveal
          src={cleanUrl}
          alt={prompt}
          aspect={1}
          caption={prompt ? prompt.slice(0, 42) : undefined}
          className="w-full h-full cursor-pointer transition-transform duration-500 hover:scale-[1.02]"
          onClick={() => setIsLightboxOpen(true)}
          title="Click to view full size"
        />

        {/* Hover overlay actions */}
        {loaded && (
          <div className="absolute top-3 right-3 flex items-center gap-1.5 opacity-0 group-hover/card:opacity-100 transition-opacity bg-slate-950/70 p-1 rounded-xl backdrop-blur-md border border-slate-700/60 shadow-lg">
            <button
              type="button"
              onClick={() => setIsLightboxOpen(true)}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              title="Fullscreen preview"
            >
              <Maximize2 className="size-4" />
            </button>
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              title="Download image"
            >
              <Download className="size-4" />
            </button>
          </div>
        )}
      </div>

      {/* Bottom Prompt Footer */}
      <div className="p-3 bg-slate-900/60 border-t border-slate-800/80 flex flex-col gap-2">
        <div className="flex items-start justify-between gap-2">
          <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed flex-1 select-text">
            <span className="font-semibold text-slate-400">Prompt: </span>
            {prompt}
          </p>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleCopyPrompt}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              title="Copy prompt"
            >
              {copiedPrompt ? <Check className="size-3.5 text-emerald-400" /> : <Copy className="size-3.5" />}
            </button>
            {onRegenerate && quota.canGenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                title="Regenerate with different seed"
              >
                <RefreshCw className="size-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium transition-colors cursor-pointer shadow-md shadow-indigo-600/20"
            >
              <Download className="size-3" />
              <span>{downloading ? 'Saving...' : 'Download'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Fullscreen Lightbox Modal */}
      {isLightboxOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-md animate-in fade-in duration-200"
            onClick={() => setIsLightboxOpen(false)}
          >
            <div
              className="relative max-w-4xl max-h-[90vh] flex flex-col items-center"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setIsLightboxOpen(false)}
                className="absolute -top-12 right-0 p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-full transition-colors cursor-pointer"
                title="Close"
              >
                <X className="size-6" />
              </button>

              <img
                src={cleanUrl}
                alt={prompt}
                className="max-w-full max-h-[80vh] rounded-2xl object-contain shadow-2xl border border-slate-700/60"
              />

              <div className="mt-3 flex items-center justify-between w-full px-2 text-xs text-slate-300">
                <span className="truncate max-w-lg">{prompt}</span>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium transition-colors cursor-pointer shadow-md"
                >
                  <Download className="size-3.5" />
                  <span>Download PNG</span>
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
