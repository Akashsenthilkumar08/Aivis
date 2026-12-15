import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, Sparkles, Download, Trash2, Maximize2, RefreshCw, AlertCircle, Image as ImageIcon } from 'lucide-react';
import {
  getImageQuota,
  consumeImageCredit,
  getSavedGeneratedImages,
  saveGeneratedImageToGallery,
  deleteSavedGeneratedImage,
  generateImage,
  GeneratedImageRecord,
  ImageQuotaInfo,
} from '../../utils/image-quota';
import { ImageGeneration } from '../ui/image-generation';
import { GridReveal } from '../ui/grid-reveal';

interface ImagesGalleryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onInsertToChat?: (record: GeneratedImageRecord) => void;
}

const STYLE_PRESETS = [
  { label: 'Photorealistic', suffix: ', 8k uhd, photorealistic, highly detailed, masterwork' },
  { label: 'Cinematic', suffix: ', cinematic lighting, 35mm film photograph, dramatic atmosphere' },
  { label: 'Anime / Manga', suffix: ', modern anime aesthetic, vibrant colors, studio ghibli inspired' },
  { label: 'Cyberpunk', suffix: ', cyberpunk style, neon lights, volumetric fog, futuristic details' },
  { label: '3D Render', suffix: ', unreal engine 5 render, octane render, raytracing, 8k resolution' },
  { label: 'Fantasy Art', suffix: ', epic digital fantasy art, intricate details, atmospheric lighting' },
];

export const ImagesGalleryModal: React.FC<ImagesGalleryModalProps> = ({
  isOpen,
  onClose,
  onInsertToChat,
}) => {
  const [images, setImages] = useState<GeneratedImageRecord[]>([]);
  const [prompt, setPrompt] = useState('');
  const [selectedStyle, setSelectedStyle] = useState<string>('Photorealistic');
  const [aspectRatio, setAspectRatio] = useState<'1:1' | '16:9' | '9:16'>('1:1');
  const [isGenerating, setIsGenerating] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<GeneratedImageRecord | null>(null);
  const [quota, setQuota] = useState<ImageQuotaInfo>(getImageQuota());

  useEffect(() => {
    if (isOpen) {
      setImages(getSavedGeneratedImages());
      setQuota(getImageQuota());
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleGenerate = async () => {
    if (!prompt.trim() || isGenerating) return;

    const currentQuota = getImageQuota();
    if (!currentQuota.canGenerate) {
      alert(`Limit reached: You have used your 12 images for this 12-hour period. Quota resets in ${currentQuota.formattedReset}.`);
      return;
    }

    setIsGenerating(true);

    try {
      const styleObj = STYLE_PRESETS.find((s) => s.label === selectedStyle);
      const enrichedPrompt = prompt.trim() + (styleObj ? styleObj.suffix : '');

      let width = 1024;
      let height = 1024;
      if (aspectRatio === '16:9') {
        width = 1280;
        height = 720;
      } else if (aspectRatio === '9:16') {
        width = 720;
        height = 1280;
      }

      // Use unified generator: routes to Gemini Imagen or Flux per user preference
      const { url, model: usedModel } = await generateImage(enrichedPrompt, { width, height });

      // Consume credit and save
      consumeImageCredit();
      const savedRecord = saveGeneratedImageToGallery({
        prompt: prompt.trim(),
        url,
        model: usedModel,
        width,
        height,
      });

      setImages(getSavedGeneratedImages());
      setQuota(getImageQuota());
      setPrompt('');

      if (onInsertToChat) {
        onInsertToChat(savedRecord);
      }
    } catch (err) {
      console.error('Generation error:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDelete = (id: string) => {
    deleteSavedGeneratedImage(id);
    setImages(getSavedGeneratedImages());
  };

  const handleDownload = async (img: GeneratedImageRecord) => {
    try {
      const res = await fetch(img.url);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      const cleanName = img.prompt.slice(0, 25).replace(/[^a-zA-Z0-9]/g, '_');
      a.download = `nexus_flux_${cleanName}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(blobUrl);
    } catch {
      window.open(img.url, '_blank');
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative flex flex-col w-full max-w-5xl h-[88vh] rounded-3xl bg-slate-950 border border-slate-800 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="flex size-10 items-center justify-center rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white shadow-lg shadow-indigo-600/30">
              <Sparkles className="size-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
                <span>Flux.1 Image Studio</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 font-normal">
                  Ultra HD
                </span>
              </h2>
              <p className="text-xs text-slate-400">
                Generate high-resolution images powered by Flux.1 AI
              </p>
            </div>
          </div>

          {/* Quota Banner */}
          <div className="flex items-center gap-4">
            <div className="hidden sm:flex flex-col items-end text-xs">
              <div className="flex items-center gap-1.5 font-medium">
                <span className="text-slate-400">Quota:</span>
                <span className={`font-bold ${quota.canGenerate ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {quota.remaining} / {quota.max} images left
                </span>
              </div>
              <span className="text-[11px] text-slate-500">
                Limit: 12 images / 12 hours • resets in {quota.formattedReset}
              </span>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="size-5" />
            </button>
          </div>
        </div>

        {/* Generator Input Section */}
        <div className="p-4 sm:p-6 bg-slate-900/30 border-b border-slate-800/80 space-y-3">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleGenerate()}
              placeholder="Describe the image you want to generate... (e.g., A futuristic electric supercar in Tokyo rain)"
              className="flex-1 px-4 py-2.5 rounded-xl bg-slate-900 border border-slate-700/80 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all"
              disabled={isGenerating || !quota.canGenerate}
            />

            <button
              type="button"
              onClick={handleGenerate}
              disabled={isGenerating || !prompt.trim() || !quota.canGenerate}
              className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 disabled:opacity-50 text-white text-sm font-semibold shadow-lg shadow-indigo-600/20 transition-all cursor-pointer shrink-0"
            >
              {isGenerating ? (
                <>
                  <RefreshCw className="size-4 animate-spin" />
                  <span>Generating...</span>
                </>
              ) : (
                <>
                  <Sparkles className="size-4" />
                  <span>Generate</span>
                </>
              )}
            </button>
          </div>

          {/* Controls: Styles & Aspect Ratio */}
          <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
            {/* Style Pills */}
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-slate-500 mr-1 font-medium">Style:</span>
              {STYLE_PRESETS.map((style) => (
                <button
                  key={style.label}
                  type="button"
                  onClick={() => setSelectedStyle(style.label)}
                  className={`px-2.5 py-1 rounded-lg border text-xs transition-colors cursor-pointer ${
                    selectedStyle === style.label
                      ? 'bg-indigo-600/20 border-indigo-500 text-indigo-300 font-medium'
                      : 'border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {style.label}
                </button>
              ))}
            </div>

            {/* Aspect Ratio */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 mr-1 font-medium">Ratio:</span>
              {(['1:1', '16:9', '9:16'] as const).map((ratio) => (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => setAspectRatio(ratio)}
                  className={`px-2 py-1 rounded-lg border text-xs font-mono transition-colors cursor-pointer ${
                    aspectRatio === ratio
                      ? 'bg-purple-600/20 border-purple-500 text-purple-300 font-medium'
                      : 'border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {ratio}
                </button>
              ))}
            </div>
          </div>

          {!quota.canGenerate && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-950/40 border border-rose-800/60 text-xs text-rose-300">
              <AlertCircle className="size-4 shrink-0 text-rose-400" />
              <span>
                You have reached your 12-hour limit of 12 images. Your quota will replenish in <strong>{quota.formattedReset}</strong>.
              </span>
            </div>
          )}
        </div>

        {/* Gallery Grid */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 custom-scrollbar">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
              <ImageIcon className="size-4 text-indigo-400" />
              <span>Generated Gallery ({images.length})</span>
            </h3>
            {images.length > 0 && (
              <span className="text-xs text-slate-500">Saved locally in your browser</span>
            )}
          </div>

          {/* Live Generating Animation Preview */}
          {isGenerating && (
            <div className="flex justify-center mb-6">
              <ImageGeneration
                prompt={prompt || "A futuristic cyberpunk cityscape at twilight"}
                resolution={aspectRatio === '1:1' ? '1024 × 1024' : aspectRatio === '16:9' ? '1280 × 720' : '720 × 1280'}
              />
            </div>
          )}

          {images.length === 0 && !isGenerating ? (
            <div className="flex flex-col items-center justify-center py-20 text-slate-500 text-center gap-3">
              <div className="flex size-14 items-center justify-center rounded-2xl bg-slate-900 border border-slate-800">
                <ImageIcon className="size-6 text-slate-400" />
              </div>
              <p className="text-sm font-medium text-slate-400">No images generated yet</p>
              <p className="text-xs text-slate-600 max-w-sm">
                Enter a description above to create high-resolution images powered by Flux.1. You have 12 free images per 12 hours!
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
              {images.map((img) => (
                <div
                  key={img.id}
                  className="group relative rounded-2xl overflow-hidden border border-slate-800/90 bg-slate-900/60 aspect-square shadow-md hover:border-slate-700 transition-all flex flex-col justify-end"
                >
                  <GridReveal
                    src={img.url}
                    alt={img.prompt}
                    aspect={1}
                    className="absolute inset-0 w-full h-full cursor-pointer transition-transform duration-500 group-hover:scale-105"
                    onClick={() => setLightboxImage(img)}
                  />

                  {/* Gradient bottom bar with prompt */}
                  <div className="relative z-10 p-3 bg-gradient-to-t from-slate-950 via-slate-950/80 to-transparent flex flex-col gap-1">
                    <p className="text-xs text-slate-200 line-clamp-2 font-medium leading-snug">
                      {img.prompt}
                    </p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[10px] text-slate-400 font-mono">
                        {new Date(img.timestamp).toLocaleDateString()}
                      </span>
                      <div className="flex items-center gap-1 opacity-90 group-hover:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() => setLightboxImage(img)}
                          className="p-1 rounded-lg bg-slate-900/80 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors cursor-pointer"
                          title="Fullscreen"
                        >
                          <Maximize2 className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDownload(img)}
                          className="p-1 rounded-lg bg-slate-900/80 hover:bg-slate-800 text-slate-300 hover:text-white transition-colors cursor-pointer"
                          title="Download"
                        >
                          <Download className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(img.id)}
                          className="p-1 rounded-lg bg-slate-900/80 hover:bg-rose-900/80 text-slate-400 hover:text-rose-300 transition-colors cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Lightbox Modal */}
        {lightboxImage && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4 backdrop-blur-md"
            onClick={() => setLightboxImage(null)}
          >
            <div
              className="relative max-w-4xl max-h-[90vh] flex flex-col items-center"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => setLightboxImage(null)}
                className="absolute -top-12 right-0 p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-full transition-colors cursor-pointer"
              >
                <X className="size-6" />
              </button>

              <img
                src={lightboxImage.url}
                alt={lightboxImage.prompt}
                className="max-w-full max-h-[80vh] rounded-2xl object-contain shadow-2xl border border-slate-700/60"
              />

              <div className="mt-3 flex items-center justify-between w-full px-2 text-xs text-slate-300">
                <span className="truncate max-w-lg">{lightboxImage.prompt}</span>
                <button
                  type="button"
                  onClick={() => handleDownload(lightboxImage)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium transition-colors cursor-pointer shadow-md"
                >
                  <Download className="size-3.5" />
                  <span>Download PNG</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
