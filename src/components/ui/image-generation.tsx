export function ImageGeneration({
  prompt = "a calm mountain lake at dawn",
  resolution = "1024 × 1024",
  progress,
  className,
}: {
  prompt?: string;
  resolution?: string;
  progress?: number | string;
  className?: string;
}) {
  return (
    <div className={`igWrap ${className || ''}`}>
      <div className="igMetaTop">
        <span className="igLabel">Creating image</span>
      </div>
      <div className="igCanvas" role="img" aria-label="Generating image">
        <span className="igDots" aria-hidden />
        <span className="igGlow" aria-hidden />
        <span className="igRes">{progress !== undefined ? `${progress}%` : resolution}</span>
      </div>
      {prompt && (
        <div className="igMeta">
          <span className="igPrompt">“{prompt}”</span>
        </div>
      )}
    </div>
  );
}

export default ImageGeneration;
