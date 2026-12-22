"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  Plus,
  Paperclip,
  ChevronDown,
  Mic,
  MicOff,
  AudioLines,
  Radio,
  ArrowUp,
  Square,
  Check,
  Image as ImageIcon,
  FileText,
  Code2,
  Camera,
} from "lucide-react";
import { ComposerAttachments, useComposerAttachments, ComposerAttachment } from "./composer-attachments";
import { CameraModal } from "../../chat/CameraModal";
import {
  ModelSelector,
  MODEL_STORAGE_KEY,
  EFFORT_STORAGE_KEY,
  type ModelEffort,
} from "./model-selector";
import type { ModelInfo, UsageTier, UsageTierStatus } from "../../../types/models";

export type PermissionMode = "Auto" | "Manual" | "Plan mode" | "Bypass all";
export type ReasoningEffort = "Minimal" | "Low" | "Medium" | "High";

export interface ComposerPanelProps {
  value?: string;
  onChange?: (val: string) => void;
  onSubmit?: (
    text: string,
    options?: { mode: PermissionMode; model: string; effort: ReasoningEffort },
    attachments?: ComposerAttachment[]
  ) => void;
  isLoading?: boolean;
  onStop?: () => void;
  placeholder?: string;
  className?: string;
  agents?: Array<{ id: string; name: string; avatar: string; role: string }>;
  branch?: string;
  projectFolder?: string;
  contextUsage?: { used: number; total: number };
  suggestions?: Array<string | { title?: string; label?: string; prompt: string }>;
  onSelectSuggestion?: (prompt: string) => void;
  showFooter?: boolean;
  models?: ModelInfo[];
  selectedModelId?: string;
  onModelChange?: (modelId: string) => void;
  noTokenModelIds?: string[];
  usage?: Record<UsageTier, UsageTierStatus> | null;
  ollamaAvailable?: boolean;
  onRefreshModels?: () => void;
  autoFallbackLocal?: boolean;
  onAutoFallbackLocalChange?: (val: boolean) => void;
  modelSelectorOpen?: boolean;
  onModelSelectorOpenChange?: (open: boolean) => void;
  onSlashCommand?: (command: "model" | "research" | "code" | "compare" | "image" | "clear") => void;
  activeBadge?: string | null;
  compactDefault?: boolean;
  onOpenVoiceMode?: () => void;
  onOpenGoLive?: () => void;
}

const PERMISSIONS: Array<{ id: PermissionMode; label: string; desc: string }> = [
  { id: "Auto", label: "Auto", desc: "Execute autonomously" },
  { id: "Manual", label: "Manual", desc: "Confirm between steps" },
  { id: "Plan mode", label: "Plan mode", desc: "Outline plan first" },
  { id: "Bypass all", label: "Bypass all", desc: "Single-pass execution" },
];

export const ComposerPanel: React.FC<ComposerPanelProps> = ({
  value: controlledValue,
  onChange,
  onSubmit,
  isLoading = false,
  onStop,
  placeholder = "Ask anything...",
  className = "",
  showFooter = true,
  models = [],
  selectedModelId: controlledModelId,
  onModelChange,
  noTokenModelIds = [],
  usage = null,
  ollamaAvailable = false,
  onRefreshModels,
  autoFallbackLocal = false,
  onAutoFallbackLocalChange,
  modelSelectorOpen,
  onModelSelectorOpenChange,
  onSlashCommand,
  activeBadge = null,
  compactDefault = false,
  onOpenVoiceMode,
  onOpenGoLive,
}) => {
  const [internalValue, setInternalValue] = useState("");
  const textValue = controlledValue !== undefined ? controlledValue : internalValue;

  const SLASH_COMMANDS: Array<{
    id: "model" | "research" | "code" | "compare" | "image" | "clear";
    cmd: string;
    desc: string;
  }> = [
    { id: "image", cmd: "/image", desc: "Generate an image with FLUX.1" },
    { id: "model", cmd: "/model", desc: "Switch active model" },
    { id: "research", cmd: "/research", desc: "Force research trace on next reply" },
    { id: "code", cmd: "/code", desc: "Prefix prompt for clean code output" },
    { id: "compare", cmd: "/compare", desc: "Run the same question on two models" },
    { id: "clear", cmd: "/clear", desc: "Start a new chat" },
  ];

  const slashQuery = textValue.startsWith("/") && !textValue.includes(" ") && !textValue.includes("\n")
    ? textValue.slice(1).toLowerCase()
    : null;
  const filteredCommands = slashQuery !== null
    ? SLASH_COMMANDS.filter((c) => c.cmd.slice(1).startsWith(slashQuery))
    : [];
  const [slashIndex, setSlashIndex] = useState(0);

  useEffect(() => {
    setSlashIndex(0);
  }, [slashQuery]);

  const [permissionMode, setPermissionMode] = useState<PermissionMode>("Auto");
  const [internalSelectedModel, setInternalSelectedModel] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(MODEL_STORAGE_KEY);
      if (saved) return saved;
    } catch {}
    return "auto";
  });
  const selectedModel = controlledModelId !== undefined ? controlledModelId : internalSelectedModel;
  const setSelectedModel = useCallback(
    (id: string) => {
      if (controlledModelId === undefined) {
        setInternalSelectedModel(id);
      }
      onModelChange?.(id);
    },
    [controlledModelId, onModelChange]
  );
  const [reasoningEffort, setReasoningEffort] = useState<ModelEffort>(() => {
    try {
      const saved = localStorage.getItem(EFFORT_STORAGE_KEY);
      if (saved === "Low" || saved === "Medium" || saved === "High") {
        return saved;
      }
    } catch {}
    return "Medium";
  });

  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
  const [isPermissionMenuOpen, setIsPermissionMenuOpen] = useState(false);
  const [isCameraOpen, setIsCameraOpen] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(MODEL_STORAGE_KEY, selectedModel);
    } catch {}
  }, [selectedModel]);

  useEffect(() => {
    try {
      localStorage.setItem(EFFORT_STORAGE_KEY, reasoningEffort);
    } catch {}
  }, [reasoningEffort]);

  const { attachments, addFiles, removeAttachment, clearAll: clearAttachments } =
    useComposerAttachments();

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);
  const lastPasteTimeRef = useRef<number>(0);

  const hasContent = Boolean(textValue.trim() || attachments.length > 0);
  const isExpanded =
    !compactDefault ||
    textValue.length > 0 ||
    attachments.length > 0 ||
    isAddMenuOpen ||
    isPermissionMenuOpen ||
    Boolean(modelSelectorOpen) ||
    isListening ||
    Boolean(activeBadge);

  // Auto-grow textarea: exact 24px single-line height in compact mode, auto-grow up to 192px when expanded
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    if (!isExpanded && textValue.length === 0) {
      el.style.height = "24px";
      return;
    }
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 192)}px`;
  }, [textValue, isExpanded]);

  // Close popovers on outside click
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsAddMenuOpen(false);
        setIsPermissionMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  const setText = useCallback(
    (val: string) => {
      if (onChange) onChange(val);
      else setInternalValue(val);
    },
    [onChange]
  );

  const runSlashCommand = (cmd: "model" | "research" | "code" | "compare" | "image" | "clear") => {
    setText("");
    if (cmd === "model") {
      onModelSelectorOpenChange?.(true);
    } else if (cmd === "code") {
      setText("Write clean, production-ready code for: ");
      textareaRef.current?.focus();
    } else {
      onSlashCommand?.(cmd);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (slashQuery !== null && filteredCommands.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSlashIndex((i) => (i + 1) % filteredCommands.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setSlashIndex((i) => (i - 1 + filteredCommands.length) % filteredCommands.length);
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        setText("");
        return;
      }
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        const chosen = filteredCommands[slashIndex] || filteredCommands[0];
        if (chosen) runSlashCommand(chosen.id);
        return;
      }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleSubmit = () => {
    if (!textValue.trim() && attachments.length === 0) return;
    if (onSubmit) {
      onSubmit(
        textValue.trim(),
        { mode: permissionMode, model: selectedModel, effort: reasoningEffort },
        attachments.length > 0 ? [...attachments] : undefined
      );
    }
    setText("");
    clearAttachments();
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }
  };

  // Drag & drop
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };
  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      addFiles(e.dataTransfer.files);
    }
  };
  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      addFiles(e.target.files);
      e.target.value = "";
    }
  };

  // Clipboard paste (Ctrl+V) for images and files with dedup guard
  const handlePaste = useCallback(
    (e: ClipboardEvent) => {
      if (e.defaultPrevented) return;
      const clipboardData = e.clipboardData;
      if (!clipboardData) return;

      const pastedFiles: File[] = [];
      if (clipboardData.items && clipboardData.items.length > 0) {
        for (let i = 0; i < clipboardData.items.length; i++) {
          const item = clipboardData.items[i];
          if (item.kind === "file") {
            const file = item.getAsFile();
            if (file) pastedFiles.push(file);
          }
        }
      }
      if (pastedFiles.length === 0 && clipboardData.files && clipboardData.files.length > 0) {
        for (let i = 0; i < clipboardData.files.length; i++) {
          pastedFiles.push(clipboardData.files[i]);
        }
      }

      if (pastedFiles.length > 0) {
        const now = Date.now();
        if (now - lastPasteTimeRef.current < 400) {
          e.preventDefault();
          return;
        }
        lastPasteTimeRef.current = now;
        e.preventDefault();
        addFiles(pastedFiles);
        textareaRef.current?.focus();
      }
    },
    [addFiles]
  );

  useEffect(() => {
    const onWindowPaste = (e: ClipboardEvent) => {
      const activeEl = document.activeElement as HTMLElement | null;
      if (
        activeEl &&
        activeEl !== textareaRef.current &&
        (activeEl.tagName === "INPUT" ||
          activeEl.tagName === "TEXTAREA" ||
          activeEl.isContentEditable)
      ) {
        return;
      }
      handlePaste(e);
    };
    window.addEventListener("paste", onWindowPaste);
    return () => window.removeEventListener("paste", onWindowPaste);
  }, [handlePaste]);

  // Voice dictation
  const toggleListening = () => {
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {}
      setIsListening(false);
      return;
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = "en-US";

    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (transcript) {
        setText(textValue ? `${textValue} ${transcript}` : transcript);
      }
      setIsListening(false);
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);

    recognitionRef.current = recognition;
    setIsListening(true);
    recognition.start();
  };

  return (
    <div
      ref={containerRef}
      className={`relative w-full ${className}`}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="*/*"
        className="hidden"
        onChange={handleFileInputChange}
      />

      {/* Drag & drop overlay */}
      {isDragging && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center rounded-[var(--radius-lg)] border-2 border-dashed border-[var(--accent)] bg-[var(--surface)]/95 pointer-events-none">
          <Paperclip className="size-6 text-[var(--accent)] mb-1.5" />
          <span className="text-[13px] font-medium text-[var(--text)]">
            Drop files to attach
          </span>
        </div>
      )}

      {/* Slash command menu */}
      {slashQuery !== null && filteredCommands.length > 0 && (
        <div
          role="listbox"
          aria-label="Slash commands"
          className="absolute bottom-full left-0 mb-2 w-72 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-1 shadow-[var(--shadow-popover)] z-40"
        >
          {filteredCommands.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              role="option"
              aria-selected={idx === slashIndex}
              onMouseEnter={() => setSlashIndex(idx)}
              onClick={() => runSlashCommand(item.id)}
              className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-[var(--radius-sm)] text-left transition-colors cursor-pointer ${
                idx === slashIndex
                  ? "bg-[var(--surface-hover)] text-[var(--text)]"
                  : "text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
              }`}
            >
              <span className="font-mono-code text-[12.5px] font-medium text-[var(--signal)]">
                {item.cmd}
              </span>
              <span className="text-[12px] text-[var(--muted)] truncate">{item.desc}</span>
            </button>
          ))}
        </div>
      )}

      {/* Composer Container: compact single-row by default, smoothly expands upward when typing */}
      <div
        className={`input-box border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-input)] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
          isExpanded ? "rounded-[10px]" : "rounded-[14px]"
        }`}
      >
        {/* Attachments + Textarea (single-row in compact mode, roomy top area when expanded) */}
        <div
          className={`transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            isExpanded ? "px-4 pt-3.5 pb-2" : "px-2.5 py-1.5"
          }`}
        >
          {activeBadge && (
            <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-2)] px-2 py-0.5 font-mono-code text-[11px] text-[var(--signal)]">
              <span className="size-1.5 rounded-full bg-[var(--signal)]" />
              <span>{activeBadge}</span>
            </div>
          )}
          <ComposerAttachments attachments={attachments} onRemove={removeAttachment} />

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5">
            {!isExpanded && (
              <button
                type="button"
                onClick={() => {
                  setIsAddMenuOpen(true);
                  setIsPermissionMenuOpen(false);
                }}
                aria-label="Attach files"
                title="Attach files"
                className="flex size-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] transition-colors duration-150 cursor-pointer"
              >
                <Plus className="size-4" aria-hidden="true" />
              </button>
            )}

            <textarea
              ref={textareaRef}
              rows={1}
              value={textValue}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={placeholder}
              aria-label="Message input"
              className={`min-w-0 flex-1 resize-none bg-transparent text-[15px] text-[var(--text)] placeholder:text-[var(--muted)] border-0 outline-none shadow-none max-h-48 overflow-y-auto transition-[min-height,padding] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
                isExpanded ? "w-full min-h-[44px] leading-relaxed" : "h-[24px] min-h-[24px] leading-[24px] py-0 overflow-hidden"
              }`}
            />

            {!isExpanded && (
              <div className="flex w-full sm:w-auto shrink-0 items-center justify-between sm:justify-end gap-1 pt-1 sm:pt-0 border-t border-[var(--border)]/60 sm:border-t-0">
                <ModelSelector
                  models={models}
                  selectedModelId={selectedModel}
                  effort={reasoningEffort}
                  noTokenModelIds={noTokenModelIds}
                  usage={usage}
                  ollamaAvailable={ollamaAvailable}
                  onRefreshModels={onRefreshModels}
                  autoFallbackLocal={autoFallbackLocal}
                  onAutoFallbackLocalChange={onAutoFallbackLocalChange}
                  open={modelSelectorOpen}
                  onOpenChange={onModelSelectorOpenChange}
                  onModelChange={setSelectedModel}
                  onEffortChange={setReasoningEffort}
                />

                <button
                  type="button"
                  onClick={() => setIsCameraOpen(true)}
                  aria-label="Open camera"
                  title="Take a photo with camera"
                  className="flex size-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] transition-colors duration-150 cursor-pointer"
                >
                  <Camera className="size-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={toggleListening}
                  aria-label={isListening ? "Stop voice dictation" : "Voice dictation"}
                  title={isListening ? "Listening... click to stop" : "Voice dictation"}
                  className={`flex size-8 items-center justify-center rounded-[var(--radius-sm)] transition-colors duration-150 cursor-pointer ${
                    isListening
                      ? "text-[var(--accent)] bg-[var(--surface-hover)]"
                      : "text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
                  }`}
                >
                  {isListening ? (
                    <MicOff className="size-4" aria-hidden="true" />
                  ) : (
                    <Mic className="size-4" aria-hidden="true" />
                  )}
                </button>

                {onOpenVoiceMode && (
                  <button
                    type="button"
                    onClick={onOpenVoiceMode}
                    aria-label="Open voice mode"
                    title="Voice mode (real-time multilingual conversation)"
                    className="flex size-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] transition-colors duration-150 cursor-pointer"
                  >
                    <AudioLines className="size-4" aria-hidden="true" />
                  </button>
                )}

                {onOpenGoLive && (
                  <button
                    type="button"
                    onClick={onOpenGoLive}
                    aria-label="Go Live"
                    title="Go Live (Gemini Live real-time voice & vision)"
                    className="flex h-8 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors duration-150 cursor-pointer"
                  >
                    <Radio className="size-3.5 text-[var(--accent)]" aria-hidden="true" />
                    <span className="hidden sm:inline">Live</span>
                  </button>
                )}

                {isLoading ? (
                  <button
                    type="button"
                    onClick={onStop}
                    aria-label="Stop generation"
                    title="Stop generation"
                    className="flex size-8 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] transition-colors duration-150 cursor-pointer"
                  >
                    <Square className="size-3.5 fill-current" aria-hidden="true" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSubmit}
                    disabled={!hasContent}
                    aria-label="Send message (Enter)"
                    title="Send message (Enter • Shift+Enter for new line)"
                    className={`flex size-8 items-center justify-center rounded-[var(--radius-sm)] transition-opacity duration-150 ${
                      hasContent
                        ? "bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] cursor-pointer"
                        : "bg-[var(--accent)] text-[var(--accent-contrast)] opacity-40 cursor-not-allowed"
                    }`}
                  >
                    <ArrowUp className="size-4 stroke-[2.25]" aria-hidden="true" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Bottom Toolbar (smoothly expands upward when typing or interacting) */}
        <div
          className={`grid transition-[grid-template-rows,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
            isExpanded
              ? "grid-rows-[1fr] opacity-100"
              : "grid-rows-[0fr] opacity-0 pointer-events-none overflow-hidden"
          }`}
        >
          <div className={isExpanded ? "min-h-0" : "min-h-0 overflow-hidden"}>
            <div className="flex items-center justify-between gap-2 px-3 pb-2.5 pt-1">
          {/* Left: Attach, Auto mode, Model/Effort */}
          <div className="flex items-center gap-1 flex-wrap">
            {/* Attach */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setIsAddMenuOpen(!isAddMenuOpen);
                  setIsPermissionMenuOpen(false);
                }}
                aria-label="Attach files"
                title="Attach files"
                className="flex size-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] transition-colors duration-150 cursor-pointer"
              >
                <Paperclip className="size-4" aria-hidden="true" />
              </button>

              {isAddMenuOpen && (
                <div className="absolute bottom-full left-0 mb-2 w-48 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-1 shadow-[var(--shadow-popover)] z-30">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddMenuOpen(false);
                      setIsCameraOpen(true);
                    }}
                    className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-[13px] text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    <Camera className="size-4 text-[var(--accent)]" />
                    <span>Take photo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddMenuOpen(false);
                      if (fileInputRef.current) {
                        fileInputRef.current.accept = "image/*";
                        fileInputRef.current.click();
                      }
                    }}
                    className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-[13px] text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    <ImageIcon className="size-4 text-[var(--muted)]" />
                    <span>Image or photo</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddMenuOpen(false);
                      if (fileInputRef.current) {
                        fileInputRef.current.accept =
                          ".pdf,.doc,.docx,.txt,.md,.csv,.xls,.xlsx,.ppt,.pptx";
                        fileInputRef.current.click();
                      }
                    }}
                    className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-[13px] text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    <FileText className="size-4 text-[var(--muted)]" />
                    <span>Document</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddMenuOpen(false);
                      if (fileInputRef.current) {
                        fileInputRef.current.accept =
                          ".js,.ts,.tsx,.jsx,.py,.go,.rs,.java,.cpp,.c,.html,.css,.json,.yaml,.toml";
                        fileInputRef.current.click();
                      }
                    }}
                    className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-[13px] text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                  >
                    <Code2 className="size-4 text-[var(--muted)]" />
                    <span>Code file</span>
                  </button>
                </div>
              )}
            </div>

            {/* Mode selector */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setIsPermissionMenuOpen(!isPermissionMenuOpen);
                  setIsAddMenuOpen(false);
                }}
                aria-label="Execution mode"
                title="Execution mode"
                className="flex h-8 items-center gap-1 rounded-[var(--radius-sm)] px-2 text-[13px] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] transition-colors duration-150 cursor-pointer"
              >
                <span>{permissionMode}</span>
                <ChevronDown className="size-3.5 opacity-70" aria-hidden="true" />
              </button>

              {isPermissionMenuOpen && (
                <div className="absolute bottom-full left-0 mb-2 w-52 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--surface)] p-1 shadow-[var(--shadow-popover)] z-30">
                  {PERMISSIONS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        setPermissionMode(p.id);
                        setIsPermissionMenuOpen(false);
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-left hover:bg-[var(--surface-hover)] transition-colors cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium text-[var(--text)]">
                          {p.label}
                        </div>
                        <div className="text-[11px] text-[var(--muted)]">{p.desc}</div>
                      </div>
                      {permissionMode === p.id && (
                        <Check className="size-3.5 shrink-0 text-[var(--accent)]" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>

          </div>

          {/* Right: ModelSelector + Mic + Send/Stop */}
          <div className="flex items-center gap-1.5">
            <ModelSelector
              models={models}
              selectedModelId={selectedModel}
              effort={reasoningEffort}
              noTokenModelIds={noTokenModelIds}
              usage={usage}
              ollamaAvailable={ollamaAvailable}
              onRefreshModels={onRefreshModels}
              autoFallbackLocal={autoFallbackLocal}
              onAutoFallbackLocalChange={onAutoFallbackLocalChange}
              open={modelSelectorOpen}
              onOpenChange={onModelSelectorOpenChange}
              onModelChange={setSelectedModel}
              onEffortChange={setReasoningEffort}
            />

            <button
              type="button"
              onClick={() => setIsCameraOpen(true)}
              aria-label="Open camera"
              title="Take a photo with camera"
              className="flex size-8 items-center justify-center rounded-[var(--radius-sm)] text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] transition-colors duration-150 cursor-pointer"
            >
              <Camera className="size-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={toggleListening}
              aria-label={isListening ? "Stop voice dictation" : "Voice dictation"}
              title={isListening ? "Listening... click to stop" : "Voice dictation"}
              className={`flex size-8 items-center justify-center rounded-[var(--radius-sm)] transition-colors duration-150 cursor-pointer ${
                isListening
                  ? "text-[var(--accent)] bg-[var(--surface-hover)]"
                  : "text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
              }`}
            >
              {isListening ? (
                <MicOff className="size-4" aria-hidden="true" />
              ) : (
                <Mic className="size-4" aria-hidden="true" />
              )}
            </button>

            {onOpenGoLive && (
              <button
                type="button"
                onClick={onOpenGoLive}
                aria-label="Go Live"
                title="Go Live (Gemini Live real-time voice & vision)"
                className="flex h-8 items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface)] px-2 text-xs font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors duration-150 cursor-pointer"
              >
                <Radio className="size-3.5 text-[var(--accent)]" aria-hidden="true" />
                <span className="hidden sm:inline">Live</span>
              </button>
            )}

            {isLoading && !hasContent ? (
              <button
                type="button"
                onClick={onStop}
                aria-label="Stop generation"
                title="Stop generation"
                className="flex size-[34px] items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] transition-colors duration-150 cursor-pointer"
              >
                <Square className="size-3.5 fill-current" aria-hidden="true" />
              </button>
            ) : (
              <div className="flex items-center gap-1.5">
                {isLoading && (
                  <button
                    type="button"
                    onClick={onStop}
                    aria-label="Stop generation"
                    title="Stop generation"
                    className="flex size-[34px] items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border)] text-[var(--text)] hover:bg-[var(--surface-hover)] transition-colors duration-150 cursor-pointer"
                  >
                    <Square className="size-3.5 fill-current" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={!hasContent}
                  aria-label={isLoading ? "Queue message (Enter)" : "Send message (Enter)"}
                  title={
                    isLoading
                      ? "Queue message (Enter)"
                      : "Send message (Enter • Shift+Enter for new line)"
                  }
                  className={`flex size-[34px] items-center justify-center rounded-[var(--radius-sm)] transition-opacity duration-150 ${
                    hasContent
                      ? "bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] cursor-pointer"
                      : "bg-[var(--accent)] text-[var(--accent-contrast)] opacity-40 cursor-not-allowed"
                  }`}
                >
                  <ArrowUp className="size-4 stroke-[2.25]" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>
        </div>
        </div>
      </div>

      {/* Optional Footer */}
      {showFooter && (
        <p className="mt-2 text-center text-[12px] text-[var(--muted)] select-none">
          Aivis can make mistakes. Check important info.
        </p>
      )}

      {/* Live Camera Capture Modal */}
      <CameraModal
        isOpen={isCameraOpen}
        onClose={() => setIsCameraOpen(false)}
        onCapture={({ file }) => {
          addFiles([file]);
          textareaRef.current?.focus();
        }}
        onUploadClick={() => {
          if (fileInputRef.current) {
            fileInputRef.current.accept = "image/jpeg,image/png,image/webp";
            fileInputRef.current.click();
          }
        }}
      />
    </div>
  );
};
