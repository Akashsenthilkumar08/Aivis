"use client";

import React, { useRef, useState } from 'react';
import { CheckCircle2, FileText, Trash2, UploadCloud } from 'lucide-react';

export interface QueuedFile {
  id: string;
  file: File;
  progress: number;
  done: boolean;
}

export function fileKey(file: File): string {
  return `${file.name}-${file.size}-${file.lastModified}`;
}

export interface HaloDropzoneProps {
  accept?: string;
  multiple?: boolean;
  formatHint?: string;
  translucent?: boolean;
  showSuccessThumbnails?: boolean;
  successResetMs?: number;
  onFiles: (files: File[]) => void;
  className?: string;
}

export function HaloDropzone({
  accept,
  multiple = true,
  formatHint = 'Drop files or click to browse',
  translucent = false,
  onFiles,
  className = '',
}: HaloDropzoneProps) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const list = Array.from(e.dataTransfer.files || []);
    if (list.length > 0) {
      onFiles(multiple ? list : [list[0]]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files || []);
    if (list.length > 0) {
      onFiles(multiple ? list : [list[0]]);
    }
    e.target.value = '';
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Drop files to share in Live session"
      onClick={() => inputRef.current?.click()}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`group relative flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed px-4 py-3 text-center transition-colors ${
        dragging
          ? 'border-[var(--accent)] bg-[var(--accent)]/10'
          : 'border-[var(--border-strong)] hover:border-[var(--accent)]/70'
      } ${translucent ? 'bg-[var(--surface)]/70 backdrop-blur-sm' : 'bg-[var(--surface)]'} ${className}`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={handleChange}
        className="hidden"
      />
      <UploadCloud className="mb-1.5 size-5 text-[var(--accent)]" aria-hidden="true" />
      <p className="text-xs font-medium text-[var(--text)]">
        Drop files here or click to share
      </p>
      <p className="mt-0.5 text-[11px] text-[var(--muted)]">{formatHint}</p>
    </div>
  );
}

export interface DropzoneUploadFileListProps {
  items: QueuedFile[];
  onRemove?: (id: string) => void;
  className?: string;
}

export function DropzoneUploadFileList({
  items,
  onRemove,
  className = '',
}: DropzoneUploadFileListProps) {
  if (items.length === 0) return null;

  return (
    <ul className={`flex flex-col gap-1.5 ${className}`}>
      {items.map((item) => (
        <li
          key={item.id}
          className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-xs"
        >
          <div className="flex min-w-0 items-center gap-2">
            {item.done ? (
              <CheckCircle2 className="size-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
            ) : (
              <FileText className="size-3.5 shrink-0 text-[var(--muted)]" aria-hidden="true" />
            )}
            <span className="truncate font-medium text-[var(--text)]">{item.file.name}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="font-mono text-[11px] text-[var(--muted)]">
              {item.done ? 'Shared' : `${Math.round(item.progress)}%`}
            </span>
            {onRemove && (
              <button
                type="button"
                onClick={() => onRemove(item.id)}
                aria-label={`Remove ${item.file.name}`}
                className="text-[var(--muted)] hover:text-red-500 cursor-pointer"
              >
                <Trash2 className="size-3.5" />
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}
