/**
 * LottieAnimation Component
 * 
 * Side animation component using Lottie animations
 * Can be used for loading states, celebrations, decorations, etc.
 */

import React, { useEffect, useRef } from 'react';
import lottie, { AnimationItem } from 'lottie-web';

interface LottieAnimationProps {
  /** Lottie animation JSON data or URL */
  animationData?: object;
  animationUrl?: string;
  
  /** Size and position */
  width?: number | string;
  height?: number | string;
  position?: 'fixed' | 'absolute' | 'relative' | 'static';
  top?: number | string;
  right?: number | string;
  bottom?: number | string;
  left?: number | string;
  
  /** Animation controls */
  loop?: boolean;
  autoplay?: boolean;
  speed?: number;
  
  /** Style */
  className?: string;
  style?: React.CSSProperties;
  
  /** Callbacks */
  onComplete?: () => void;
  onLoopComplete?: () => void;
}

export const LottieAnimation: React.FC<LottieAnimationProps> = ({
  animationData,
  animationUrl,
  width = 300,
  height = 300,
  position = 'fixed',
  top,
  right = 20,
  bottom,
  left,
  loop = true,
  autoplay = true,
  speed = 1,
  className = '',
  style = {},
  onComplete,
  onLoopComplete,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const animationRef = useRef<AnimationItem | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    // Load animation from URL if provided
    if (animationUrl && !animationData) {
      fetch(animationUrl)
        .then(res => res.json())
        .then(data => {
          loadAnimation(data);
        })
        .catch(err => {
          console.error('[LottieAnimation] Failed to load animation from URL:', err);
        });
    } else if (animationData) {
      loadAnimation(animationData);
    }

    function loadAnimation(data: object) {
      if (!containerRef.current) return;

      // Destroy previous animation if exists
      if (animationRef.current) {
        animationRef.current.destroy();
      }

      // Create new animation
      animationRef.current = lottie.loadAnimation({
        container: containerRef.current,
        renderer: 'svg',
        loop,
        autoplay,
        animationData: data,
      });

      // Set speed
      if (animationRef.current) {
        animationRef.current.setSpeed(speed);

        // Add event listeners
        if (onComplete) {
          animationRef.current.addEventListener('complete', onComplete);
        }
        if (onLoopComplete) {
          animationRef.current.addEventListener('loopComplete', onLoopComplete);
        }
      }
    }

    // Cleanup
    return () => {
      if (animationRef.current) {
        animationRef.current.destroy();
        animationRef.current = null;
      }
    };
  }, [animationData, animationUrl, loop, autoplay, speed]);

  const containerStyle: React.CSSProperties = {
    width,
    height,
    position,
    top,
    right,
    bottom,
    left,
    pointerEvents: 'none',
    zIndex: 1000,
    ...style,
  };

  return (
    <div
      ref={containerRef}
      className={className}
      style={containerStyle}
    />
  );
};

/**
 * Pre-built animation components for common use cases
 */

export const LoadingAnimation: React.FC<{ show: boolean }> = ({ show }) => {
  if (!show) return null;

  return (
    <LottieAnimation
      animationUrl="https://assets5.lottiefiles.com/packages/lf20_UJNc2t.json"
      width={150}
      height={150}
      position="fixed"
      top="50%"
      left="50%"
      style={{ transform: 'translate(-50%, -50%)' }}
    />
  );
};

export const SuccessAnimation: React.FC<{ show: boolean; onComplete?: () => void }> = ({ 
  show, 
  onComplete 
}) => {
  if (!show) return null;

  return (
    <LottieAnimation
      animationUrl="https://assets9.lottiefiles.com/packages/lf20_jbrw3hcz.json"
      width={200}
      height={200}
      position="fixed"
      top="50%"
      left="50%"
      style={{ transform: 'translate(-50%, -50%)' }}
      loop={false}
      onComplete={onComplete}
    />
  );
};

export const ThinkingAnimation: React.FC<{ show: boolean }> = ({ show }) => {
  if (!show) return null;

  return (
    <LottieAnimation
      animationUrl="https://assets4.lottiefiles.com/packages/lf20_xyadoh9h.json"
      width={100}
      height={100}
      position="fixed"
      bottom={20}
      right={20}
    />
  );
};

export const SideDecoration: React.FC<{ animationUrl: string }> = ({ animationUrl }) => {
  return (
    <LottieAnimation
      animationUrl={animationUrl}
      width={300}
      height={300}
      position="fixed"
      top={100}
      right={20}
    />
  );
};

export default LottieAnimation;
