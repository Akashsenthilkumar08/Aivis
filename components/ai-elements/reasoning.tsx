"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import { BrainIcon, ChevronDownIcon } from "lucide-react";
import { TextShimmer } from "@/components/ui/shimmer-text";

interface ReasoningContextValue {
  isStreaming: boolean;
  isOpen: boolean;
  setIsOpen: (open: boolean) => void;
  duration: number | undefined;
}

const ReasoningContext = createContext<ReasoningContextValue | null>(null);

export const useReasoning = () => {
  const context = useContext(ReasoningContext);
  if (!context) {
    throw new Error("Reasoning components must be used within <Reasoning>");
  }
  return context;
};

export interface ReasoningProps extends ComponentProps<"div"> {
  isStreaming?: boolean;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  duration?: number;
}

const AUTO_CLOSE_DELAY = 1000;
const MS_IN_S = 1000;

export const Reasoning: React.FC<ReasoningProps> = ({
  className = "",
  isStreaming = false,
  open,
  defaultOpen = false,
  onOpenChange,
  duration: durationProp,
  children,
  ...props
}) => {
  const [internalOpen, setInternalOpen] = useState<boolean>(
    defaultOpen || isStreaming
  );
  const [internalDuration, setInternalDuration] = useState<number | undefined>(
    durationProp
  );
  const [hasAutoClosed, setHasAutoClosed] = useState(false);
  const [startTime, setStartTime] = useState<number | null>(null);
  const wasStreamingRef = useRef(isStreaming);

  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : internalOpen;

  const setIsOpen = useCallback(
    (nextOpen: boolean) => {
      if (!isControlled) {
        setInternalOpen(nextOpen);
      }
      onOpenChange?.(nextOpen);
    },
    [isControlled, onOpenChange]
  );

  const duration = durationProp !== undefined ? durationProp : internalDuration;

  // Track streaming start/stop and duration
  useEffect(() => {
    if (isStreaming) {
      setIsOpen(true);
      setHasAutoClosed(false);
      if (startTime === null) {
        setStartTime(Date.now());
      }
      wasStreamingRef.current = true;
    } else if (startTime !== null) {
      setInternalDuration(
        Math.max(1, Math.ceil((Date.now() - startTime) / MS_IN_S))
      );
      setStartTime(null);
    }
  }, [isStreaming, startTime, setIsOpen]);

  // Auto-close once after streaming ends
  useEffect(() => {
    if (
      wasStreamingRef.current &&
      !isStreaming &&
      isOpen &&
      !hasAutoClosed &&
      !defaultOpen
    ) {
      const timer = setTimeout(() => {
        setIsOpen(false);
        setHasAutoClosed(true);
      }, AUTO_CLOSE_DELAY);
      return () => clearTimeout(timer);
    }
  }, [isStreaming, isOpen, hasAutoClosed, defaultOpen, setIsOpen]);

  return (
    <ReasoningContext.Provider
      value={{ isStreaming, isOpen, setIsOpen, duration }}
    >
      <div
        data-slot="reasoning"
        data-state={isOpen ? "open" : "closed"}
        className={`not-prose mb-3 w-full ${className}`}
        {...props}
      >
        {children}
      </div>
    </ReasoningContext.Provider>
  );
};

export interface ReasoningTriggerProps extends ComponentProps<"button"> {
  getThinkingMessage?: (isStreaming: boolean, duration?: number) => ReactNode;
}

const defaultGetThinkingMessage = (
  isStreaming: boolean,
  duration?: number
): ReactNode => {
  if (isStreaming || duration === 0) {
    return (
      <TextShimmer as="span" className="text-[13px] font-medium">
        Agent is thinking ...
      </TextShimmer>
    );
  }
  if (duration === undefined) {
    return <span>Thought for a few seconds</span>;
  }
  const formatted = Number.isInteger(duration)
    ? `${duration} ${duration === 1 ? "second" : "seconds"}`
    : `${duration.toFixed(1)}s`;
  return <span>Thought for {formatted}</span>;
};

export const ReasoningTrigger: React.FC<ReasoningTriggerProps> = ({
  className = "",
  children,
  getThinkingMessage = defaultGetThinkingMessage,
  onClick,
  ...props
}) => {
  const { isStreaming, isOpen, setIsOpen, duration } = useReasoning();

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    setIsOpen(!isOpen);
    onClick?.(e);
  };

  return (
    <button
      type="button"
      aria-expanded={isOpen}
      data-state={isOpen ? "open" : "closed"}
      onClick={handleClick}
      className={`flex w-full items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-[13px] font-medium text-[var(--muted)] hover:text-[var(--text)] hover:border-[var(--border-strong)] transition-colors duration-150 cursor-pointer select-none ${className}`}
      {...props}
    >
      {children ?? (
        <>
          <BrainIcon
            className={`size-4 shrink-0 ${
              isStreaming
                ? "text-[var(--accent)] animate-pulse"
                : "text-[var(--muted)]"
            }`}
          />
          <span className="flex-1 text-left font-medium">
            {getThinkingMessage(isStreaming, duration)}
          </span>
          <ChevronDownIcon
            className={`size-4 shrink-0 text-[var(--muted)] transition-transform duration-150 ${
              isOpen ? "rotate-180" : "rotate-0"
            }`}
          />
        </>
      )}
    </button>
  );
};

export interface ReasoningContentProps extends ComponentProps<"div"> {
  children: ReactNode;
}

export const ReasoningContent: React.FC<ReasoningContentProps> = ({
  className = "",
  children,
  ...props
}) => {
  const { isOpen } = useReasoning();

  if (!isOpen) return null;

  return (
    <div
      data-state={isOpen ? "open" : "closed"}
      className={`mt-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5 text-[13px] leading-relaxed text-[var(--muted)] whitespace-pre-wrap animate-in fade-in-0 duration-150 ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
