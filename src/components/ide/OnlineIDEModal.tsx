import React from 'react';
import { OnlineIDEWorkbench, ProjectFile } from './OnlineIDEWorkbench';
import { X } from 'lucide-react';

interface OnlineIDEModalProps {
  isOpen: boolean;
  onClose: () => void;
  language?: string;
  code?: string;
  files?: ProjectFile[];
  onSendToChat?: (prompt: string) => void;
}

export const OnlineIDEModal: React.FC<OnlineIDEModalProps> = ({
  isOpen,
  onClose,
  language = 'python',
  code = '',
  files,
  onSendToChat,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-2 sm:p-4 animate-in fade-in duration-200">
      <div className="relative w-full h-[95vh] max-w-7xl bg-[#0d1117] border border-slate-700/80 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        <OnlineIDEWorkbench
          initialLanguage={language}
          initialCode={code}
          initialFiles={files}
          onClose={onClose}
          onSendToChat={onSendToChat}
          standalone={false}
        />
      </div>
    </div>
  );
};

