import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import Editor, { OnMount } from '@monaco-editor/react';
import {
  Play,
  RotateCcw,
  Download,
  Copy,
  Check,
  Maximize2,
  Minimize2,
  FileCode,
  FilePlus,
  Trash2,
  Terminal as TerminalIcon,
  Search,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Code2,
  Monitor,
  Smartphone,
  Folder,
  FolderOpen,
  FolderPlus,
  FolderUp,
  Upload,
  Edit2,
  Package,
  Files,
  RefreshCw,
  Sparkles,
  HelpCircle,
  Undo2,
  Redo2,
  Scissors,
  AlignLeft,
  Settings,
  ExternalLink,
  Keyboard,
  Info,
} from 'lucide-react';
import {
  LANGUAGE_REGISTRY,
  LanguageConfig,
  findLanguage,
} from '../../lib/ide/languages';
import {
  RealTerminalHandle,
  TerminalExecutionStats,
} from './RealTerminal';
import { VSCodeTerminalPanel } from './VSCodeTerminalPanel';
import { ExtensionsPanel } from './ExtensionsPanel';
import { AICodeStudioChat } from './AICodeStudioChat';
import { ExtensionDetailView } from './ExtensionDetailView';
import { DynamicFileTree } from '@/components/ai-elements/file-tree';
import { X } from 'lucide-react';

export interface ProjectFile {
  name: string;
  content: string;
  language: string;
}

interface OnlineIDEWorkbenchProps {
  initialLanguage?: string;
  initialCode?: string;
  initialFiles?: ProjectFile[];
  onClose?: () => void;
  onSendToChat?: (prompt: string) => void;
  standalone?: boolean;
}

export const OnlineIDEWorkbench: React.FC<OnlineIDEWorkbenchProps> = ({
  initialLanguage = 'python',
  initialCode,
  initialFiles,
  onClose,
  onSendToChat,
  standalone = true,
}) => {
  const currentLangConfig = findLanguage(initialLanguage);

  // Active files state
  const [selectedLanguage, setSelectedLanguage] = useState<LanguageConfig>(currentLangConfig);
  const [files, setFiles] = useState<ProjectFile[]>(() => {
    if (initialFiles && initialFiles.length > 0) return initialFiles;
    return [
      {
        name: currentLangConfig.defaultFileName,
        content: initialCode || currentLangConfig.template,
        language: currentLangConfig.monacoLanguage,
      },
    ];
  });
  const [activeFileName, setActiveFileName] = useState<string>(
    files[0]?.name || currentLangConfig.defaultFileName
  );

  // Folder / Project State
  const defaultFolderForLang = (langId: string) => {
    if (langId.includes('python')) return 'python-project';
    if (langId.includes('html') || langId.includes('javascript') || langId.includes('typescript')) return 'web-app';
    if (langId.includes('cpp') || langId.includes('c_')) return 'cpp-workspace';
    if (langId.includes('java')) return 'java-app';
    if (langId.includes('rust')) return 'rust-crate';
    if (langId.includes('go')) return 'go-module';
    return `${langId}-project`;
  };

  const [projectFolder, setProjectFolder] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('codestudio_current_folder');
      if (saved && saved.trim()) return saved.trim();
    } catch {}
    return defaultFolderForLang(currentLangConfig.id);
  });

  const [isEditingFolder, setIsEditingFolder] = useState(false);
  const [folderInputVal, setFolderInputVal] = useState(projectFolder);
  const [isFolderOpen, setIsFolderOpen] = useState(true);

  // Top Menu Bar state ('File' | 'Edit' | 'Selection' | 'View' | 'Go' | 'Run' | 'Terminal' | 'Help' | null)
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [shortcutsModalOpen, setShortcutsModalOpen] = useState(false);
  const [aboutModalOpen, setAboutModalOpen] = useState(false);

  // Hidden input refs for uploading folder and files from computer
  const folderInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Sidebar Activity Bar State: 'explorer' | 'extensions'
  const [activeSidebarTab, setActiveSidebarTab] = useState<'explorer' | 'extensions' | 'ai'>('explorer');
  const [selectedExtensionId, setSelectedExtensionId] = useState<string | null>(null);

  // IDE UI State
    const [activeBottomPanel, setActiveBottomPanel] = useState<'terminal' | 'preview'>('terminal');
  const [terminalHeight, setTerminalHeight] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('codestudio_terminal_height');
      if (saved) return Math.max(120, Math.min(Number(saved), 700));
    } catch {}
    return 300;
  });

  const handleToggleTerminalSize = () => {
    setTerminalHeight((prev) => {
      const next = prev > 400 ? 280 : 520;
      try { localStorage.setItem('codestudio_terminal_height', String(next)); } catch {}
      return next;
    });
  };

  const handleMouseDownResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = terminalHeight;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const deltaY = startY - moveEvent.clientY;
      const minH = 120;
      const maxH = Math.max(window.innerHeight - 160, 380);
      const newHeight = Math.min(Math.max(startHeight + deltaY, minH), maxH);
      setTerminalHeight(newHeight);
      try { localStorage.setItem('codestudio_terminal_height', String(newHeight)); } catch {}
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isLanguageDropdownOpen, setIsLanguageDropdownOpen] = useState(false);
  const [langSearchQuery, setLangSearchQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const [deviceMode, setDeviceMode] = useState<'desktop' | 'mobile'>('desktop');
  const [newFilePromptOpen, setNewFilePromptOpen] = useState(false);
  const [newFileNameInput, setNewFileNameInput] = useState('');

  // Execution State
  const [isRunning, setIsRunning] = useState(false);
  const [executionStats, setExecutionStats] = useState<TerminalExecutionStats | null>(null);
  const [lastErrorText, setLastErrorText] = useState<string>('');

  const terminalRef = useRef<RealTerminalHandle>(null);
  const editorRef = useRef<any>(null);
  const previewIframeRef = useRef<HTMLIFrameElement>(null);
  const workbenchContainerRef = useRef<HTMLDivElement>(null);
  const menuBarRef = useRef<HTMLDivElement>(null);

  const activeFile = files.find((f) => f.name === activeFileName) || files[0];

  // Helper to sync files to real workspace on disk
  const syncFolderToDisk = useCallback(async (folderName: string, projectFiles: ProjectFile[]) => {
    try {
      await fetch('/api/ide/sync-folder', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          folder: folderName,
          files: projectFiles.map((f) => ({ name: f.name, content: f.content })),
        }),
      });
    } catch (e) {
      console.warn('Folder sync warning:', e);
    }
  }, []);

  // Sync files to disk when files or folder changes
  useEffect(() => {
    syncFolderToDisk(projectFolder, files);
    try {
      localStorage.setItem('codestudio_current_folder', projectFolder);
    } catch {}
  }, [projectFolder, files, syncFolderToDisk]);

  // Sync when initial language or code changes
  useEffect(() => {
    if (initialLanguage) {
      const cfg = findLanguage(initialLanguage);
      setSelectedLanguage(cfg);
      if (!initialFiles) {
        setFiles([
          {
            name: cfg.defaultFileName,
            content: initialCode || cfg.template,
            language: cfg.monacoLanguage,
          },
        ]);
        setActiveFileName(cfg.defaultFileName);
      }
    }
  }, [initialLanguage, initialCode]);

  // Set default bottom panel for web projects
  useEffect(() => {
    if (selectedLanguage.isWeb) {
      setActiveBottomPanel('preview');
    }
  }, [selectedLanguage]);

  // Close menus when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuBarRef.current && !menuBarRef.current.contains(e.target as Node)) {
        setActiveMenu(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Handle uploading an entire folder from the local computer!
  const handleFolderUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFiles = e.target.files;
    if (!uploadedFiles || uploadedFiles.length === 0) return;

    // Extract root folder name from webkitRelativePath
    const firstRel = uploadedFiles[0].webkitRelativePath || '';
    const rootName = firstRel.split('/')[0] || 'imported-project';
    const cleanFolder = rootName.replace(/[^a-zA-Z0-9_\-\.]/g, '_');

    const newProjectFiles: ProjectFile[] = [];

    // Filter out huge binary files, .git, node_modules, pycache
    for (let i = 0; i < uploadedFiles.length; i++) {
      const file = uploadedFiles[i];
      const relPath = file.webkitRelativePath || file.name;

      if (
        relPath.includes('/.git/') ||
        relPath.includes('/node_modules/') ||
        relPath.includes('/__pycache__/') ||
        relPath.includes('/.vscode/') ||
        file.size > 1_500_000 // skip files > 1.5MB
      ) {
        continue;
      }

      // Stripping root folder prefix so paths inside the project are clean
      const innerPath = relPath.startsWith(rootName + '/')
        ? relPath.slice(rootName.length + 1)
        : file.name;

      try {
        const textContent = await file.text();
        const extMatch = file.name.match(/\.([a-zA-Z0-9]+)$/);
        const ext = extMatch ? extMatch[1] : '';
        const langCfg = findLanguage(ext);

        newProjectFiles.push({
          name: innerPath,
          content: textContent,
          language: langCfg.monacoLanguage,
        });
      } catch (readErr) {
        console.warn(`Could not read file ${file.name} as text:`, readErr);
      }
    }

    if (newProjectFiles.length > 0) {
      setProjectFolder(cleanFolder);
      setFiles(newProjectFiles);

      // Find primary file (e.g. main.py, index.html, index.js, app.py)
      const primaryFile =
        newProjectFiles.find((f) =>
          /^(main|index|app)\.(py|js|ts|html|cpp|java|go|rs)$/i.test(f.name)
        ) || newProjectFiles[0];

      setActiveFileName(primaryFile.name);
      const extMatch = primaryFile.name.match(/\.([a-zA-Z0-9]+)$/);
      if (extMatch) {
        setSelectedLanguage(findLanguage(extMatch[1]));
      }

      syncFolderToDisk(cleanFolder, newProjectFiles);

      terminalRef.current?.writeln(
        `\r\n\x1b[32m✔ Successfully loaded folder "${cleanFolder}" from your computer (${newProjectFiles.length} files)\x1b[0m\r\n`
      );
    }

    // Reset input so user can re-import same folder if modified
    e.target.value = '';
    setActiveMenu(null);
  };

  // Handle uploading individual files from computer
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFiles = e.target.files;
    if (!uploadedFiles || uploadedFiles.length === 0) return;

    const imported: ProjectFile[] = [];
    for (let i = 0; i < uploadedFiles.length; i++) {
      const file = uploadedFiles[i];
      try {
        const textContent = await file.text();
        const extMatch = file.name.match(/\.([a-zA-Z0-9]+)$/);
        const ext = extMatch ? extMatch[1] : '';
        const langCfg = findLanguage(ext);

        imported.push({
          name: file.name,
          content: textContent,
          language: langCfg.monacoLanguage,
        });
      } catch (err) {
        console.warn(`Could not read ${file.name}:`, err);
      }
    }

    if (imported.length > 0) {
      const merged = [
        ...files.filter((f) => !imported.some((imp) => imp.name === f.name)),
        ...imported,
      ];
      setFiles(merged);
      setActiveFileName(imported[0].name);
      syncFolderToDisk(projectFolder, merged);
      terminalRef.current?.writeln(
        `\r\n\x1b[32m✔ Imported ${imported.length} file(s) into ${projectFolder}\x1b[0m\r\n`
      );
    }

    e.target.value = '';
    setActiveMenu(null);
  };

  
  const handleApplyGeneratedApp = (generatedFiles: ProjectFile[], shouldRun: boolean = true) => {
    if (!generatedFiles || generatedFiles.length === 0) return;

    setFiles(generatedFiles);
    const primary = generatedFiles.find((f) => /^(main|index|app)\.(py|html|js|ts|cpp|java|go|rs)$/i.test(f.name)) || generatedFiles[0];
    setActiveFileName(primary.name);

    const extMatch = primary.name.match(/\.([a-zA-Z0-9]+)$/);
    if (extMatch) {
      const detected = findLanguage(extMatch[1]);
      setSelectedLanguage(detected);
      if (detected.isWeb) {
        setActiveBottomPanel('preview');
      }
    }

    syncFolderToDisk(projectFolder, generatedFiles);
    setSelectedExtensionId(null);

    terminalRef.current?.writeln(
      `\r\n\x1b[32m✔ Applied AI generated application (${generatedFiles.length} file(s)) to ${projectFolder}\x1b[0m\r\n`
    );

    if (shouldRun) {
      setTimeout(() => {
        handleRunCode();
      }, 400);
    }
  };

  // Folder rename handler
  const handleSaveFolderName = () => {
    const clean = folderInputVal.trim().replace(/[^a-zA-Z0-9_\-\.]/g, '_') || 'my-project';
    setProjectFolder(clean);
    setIsEditingFolder(false);
    syncFolderToDisk(clean, files);
    terminalRef.current?.writeln(`\r\n\x1b[35m[Workspace folder switched to: workspace/${clean}]\x1b[0m\r\n`);
  };

  // Monaco Editor Mount
  const handleEditorDidMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;

    // Define custom dark theme with purple accents
    monaco.editor.defineTheme('nexus-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [
        { token: 'comment', foreground: '6e7681', fontStyle: 'italic' },
        { token: 'keyword', foreground: 'c084fc', fontStyle: 'bold' },
        { token: 'string', foreground: '86efac' },
        { token: 'number', foreground: 'fcd34d' },
        { token: 'type', foreground: '38bdf8' },
        { token: 'function', foreground: 'a78bfa' },
      ],
      colors: {
        'editor.background': '#0d1117',
        'editor.foreground': '#e6edf3',
        'editor.lineHighlightBackground': '#161b2280',
        'editorCursor.foreground': '#c084fc',
        'editorWhitespace.foreground': '#30363d',
        'editorIndentGuide.background1': '#21262d',
        'editorIndentGuide.activeBackground1': '#8b5cf6',
        'editor.selectionBackground': '#8b5cf640',
      },
    });
    monaco.editor.setTheme('nexus-dark');

    // Add keyboard shortcut Ctrl+Enter or Cmd+Enter to Run Code
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      handleRunCode();
    });
  };

  const handleContentChange = (val: string | undefined) => {
    const updated = val ?? '';
    setFiles((prev) =>
      prev.map((f) => (f.name === activeFileName ? { ...f, content: updated } : f))
    );
  };

  // Language switch
  const handleSelectLanguage = (lang: LanguageConfig) => {
    setSelectedLanguage(lang);
    setIsLanguageDropdownOpen(false);

    // If active file is still default, switch its name and template
    const defaultName = lang.defaultFileName;
    const exists = files.some((f) => f.name === defaultName);

    if (!exists) {
      const newFiles = [
        ...files,
        {
          name: defaultName,
          content: lang.template,
          language: lang.monacoLanguage,
        },
      ];
      setFiles(newFiles);
      setActiveFileName(defaultName);
    } else {
      setActiveFileName(defaultName);
    }

    terminalRef.current?.writeln(
      `\r\n\x1b[36m[Language Switched]: ${lang.name} (${lang.version})\x1b[0m`
    );
  };

  const handleSelectFile = (fileName: string) => {
    setActiveFileName(fileName);
    const extMatch = fileName.match(/\.([a-zA-Z0-9]+)$/);
    if (extMatch) {
      const detected = findLanguage(extMatch[1]);
      setSelectedLanguage(detected);
    }
  };

  // Add new file
  const handleCreateNewFile = () => {
    if (!newFileNameInput.trim()) return;
    const cleanName = newFileNameInput.trim();
    if (files.some((f) => f.name === cleanName)) {
      alert('A file with this name already exists.');
      return;
    }

    const extMatch = cleanName.match(/\.([a-zA-Z0-9]+)$/);
    const ext = extMatch ? extMatch[1] : '';
    const langCfg = findLanguage(ext);

    const newFile: ProjectFile = {
      name: cleanName,
      content: langCfg.template,
      language: langCfg.monacoLanguage,
    };

    const newFiles = [...files, newFile];
    setFiles(newFiles);
    setActiveFileName(cleanName);
    setSelectedLanguage(langCfg);
    setNewFileNameInput('');
    setNewFilePromptOpen(false);
    syncFolderToDisk(projectFolder, newFiles);
  };

  const handleDeleteFile = (fileName: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (files.length <= 1) {
      alert('Cannot delete the last remaining file in the project.');
      return;
    }
    const filtered = files.filter((f) => f.name !== fileName);
    setFiles(filtered);
    if (activeFileName === fileName) {
      setActiveFileName(filtered[0].name);
    }
    syncFolderToDisk(projectFolder, filtered);
  };

  // Run Code via backend execution proxy (Judge0 CE)
  const handleRunCode = async (stdinInput?: string) => {
    if (isRunning) return;
    setIsRunning(true);
    setLastErrorText('');

    // Pre-sync files to local folder so Real Terminal also has latest code
    syncFolderToDisk(projectFolder, files);

    // Determine effective language from active file extension
    const extMatch = activeFile.name.match(/\.([a-zA-Z0-9]+)$/);
    const effectiveLang = extMatch ? findLanguage(extMatch[1]) : selectedLanguage;
    if (effectiveLang.id !== selectedLanguage.id) {
      setSelectedLanguage(effectiveLang);
    }

    terminalRef.current?.writeln(
      `\x1b[35m⚡ Compiling & running ${activeFile.name} with ${effectiveLang.name}...\x1b[0m`
    );

    // For Web HTML projects, update the live preview directly
    if (effectiveLang.isWeb) {
      setActiveBottomPanel('preview');
      setIsRunning(false);
      setExecutionStats({
        status: 'Live Rendered',
        time: 'Instant',
        exitCode: 0,
      });
      terminalRef.current?.writeln('\x1b[32m✓ Web application rendered in Live Preview.\x1b[0m');
      return;
    }

    try {
      const response = await fetch('/api/ide/execute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          language: effectiveLang.id,
          language_id: effectiveLang.judge0Id,
          source_code: activeFile.content,
          files: files.map((f) => ({ name: f.name, content: f.content })),
          stdin: stdinInput || '',
        }),
      });

      let data: any = null;
      try {
        const text = await response.text();
        data = text ? JSON.parse(text) : {};
      } catch (parseErr: any) {
        throw new Error(`Failed to parse response from execution server (HTTP ${response.status})`);
      }

      terminalRef.current?.writeExecutionResult({
        stdout: data.stdout,
        stderr: data.stderr,
        compile_output: data.compile_output,
        exit_code: data.exit_code,
        time: data.time,
        memory: data.memory,
        status: data.status,
      });

      setExecutionStats({
        status: data.status,
        time: data.time,
        memory: data.memory,
        exitCode: data.exit_code,
      });

      // Capture errors for AI debugging
      const errorMsg = data.compile_output || data.stderr;
      if (errorMsg && errorMsg.trim().length > 0) {
        setLastErrorText(errorMsg.trim());
      }
    } catch (err: any) {
      terminalRef.current?.writeln(`\r\n\x1b[31mExecution service error: ${err.message}\x1b[0m`);
      setLastErrorText(err.message);
    } finally {
      setIsRunning(false);
    }
  };

  // Copy code
  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  // Download project file
  const handleDownloadFile = () => {
    const blob = new Blob([activeFile.content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = activeFile.name;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Reset to default template
  const handleResetTemplate = () => {
    if (confirm('Reset current file to starter template? Your modifications will be lost.')) {
      handleContentChange(selectedLanguage.template);
    }
  };

  // Format code in Monaco
  const handleFormatCode = () => {
    if (editorRef.current) {
      editorRef.current.getAction('editor.action.formatDocument')?.run();
    }
  };

  // AI Debugger
  const handleDebugWithAI = (errorText: string) => {
    const prompt = `I am running the following ${selectedLanguage.name} code in the online IDE and encountered this error:
\`\`\`
${errorText}
\`\`\`

Here is my current code in ${activeFile.name}:
\`\`\`${selectedLanguage.id}
${activeFile.content}
\`\`\`

Please analyze the root cause of this error, explain exactly why it happened, and provide the complete corrected code.`;

    if (onSendToChat) {
      onSendToChat(prompt);
      if (onClose) onClose();
    } else {
      navigator.clipboard.writeText(prompt);
      alert('Debug prompt copied to clipboard! Switch to AI Chat to ask the assistant.');
    }
  };

  const filteredLanguages = useMemo(() => {
    if (!langSearchQuery.trim()) return LANGUAGE_REGISTRY;
    const q = langSearchQuery.toLowerCase();
    return LANGUAGE_REGISTRY.filter(
      (l: LanguageConfig) =>
        l.name.toLowerCase().includes(q) ||
        l.id.toLowerCase().includes(q) ||
        l.version.toLowerCase().includes(q)
    );
  }, [langSearchQuery]);

  // Menu dropdown definitions with active triggers
  const menuConfig = [
    {
      name: 'File',
      items: [
        {
          label: 'New File',
          shortcut: 'Ctrl+Alt+N',
          action: () => setNewFilePromptOpen(true),
        },
        {
          label: 'Open Folder from Computer...',
          shortcut: 'Ctrl+K Ctrl+O',
          action: () => folderInputRef.current?.click(),
          highlight: true,
        },
        {
          label: 'Open File from Computer...',
          shortcut: 'Ctrl+O',
          action: () => fileInputRef.current?.click(),
        },
        {
          label: 'Rename / Change Project Folder...',
          action: () => {
            setFolderInputVal(projectFolder);
            setIsEditingFolder(true);
          },
        },
        { divider: true },
        {
          label: 'Save & Sync to Disk',
          shortcut: 'Ctrl+S',
          action: () => {
            syncFolderToDisk(projectFolder, files);
            terminalRef.current?.writeln(`\x1b[32m✔ Project files saved and synced to workspace/${projectFolder}\x1b[0m`);
          },
        },
        {
          label: 'Download Active File',
          shortcut: 'Ctrl+Shift+S',
          action: handleDownloadFile,
        },
        { divider: true },
        {
          label: 'Back to AI Chat',
          action: () => onClose?.(),
        },
      ],
    },
    {
      name: 'Edit',
      items: [
        {
          label: 'Undo',
          shortcut: 'Ctrl+Z',
          action: () => editorRef.current?.trigger('menu', 'undo'),
        },
        {
          label: 'Redo',
          shortcut: 'Ctrl+Y',
          action: () => editorRef.current?.trigger('menu', 'redo'),
        },
        { divider: true },
        {
          label: 'Copy Code',
          shortcut: 'Ctrl+C',
          action: handleCopyCode,
        },
        {
          label: 'Format Document',
          shortcut: 'Shift+Alt+F',
          action: handleFormatCode,
        },
        {
          label: 'Find in File',
          shortcut: 'Ctrl+F',
          action: () => editorRef.current?.getAction('actions.find')?.run(),
        },
        {
          label: 'Replace',
          shortcut: 'Ctrl+H',
          action: () => editorRef.current?.getAction('editor.action.startFindReplaceAction')?.run(),
        },
      ],
    },
    {
      name: 'Selection',
      items: [
        {
          label: 'Select All',
          shortcut: 'Ctrl+A',
          action: () => {
            if (editorRef.current) {
              const fullRange = editorRef.current.getModel()?.getFullModelRange();
              if (fullRange) editorRef.current.setSelection(fullRange);
            }
          },
        },
        {
          label: 'Expand Selection',
          shortcut: 'Shift+Alt+Right',
          action: () => editorRef.current?.trigger('menu', 'editor.action.smartSelect.expand'),
        },
        {
          label: 'Shrink Selection',
          shortcut: 'Shift+Alt+Left',
          action: () => editorRef.current?.trigger('menu', 'editor.action.smartSelect.shrink'),
        },
        {
          label: 'Copy Line Down',
          shortcut: 'Shift+Alt+Down',
          action: () => editorRef.current?.trigger('menu', 'editor.action.copyLinesDownAction'),
        },
      ],
    },
    {
      name: 'View',
      items: [
        {
          label: 'Explorer (Files & Folders)',
          shortcut: 'Ctrl+Shift+E',
          action: () => setActiveSidebarTab('explorer'),
        },
        {
          label: 'Extensions Marketplace',
          shortcut: 'Ctrl+Shift+X',
          action: () => setActiveSidebarTab('extensions'),
        },
        { divider: true },
        {
          label: 'Terminal & Diagnostics Panel',
          shortcut: 'Ctrl+`',
          action: () => setActiveBottomPanel('terminal'),
        },
        {
          label: 'Live Web Preview',
          action: () => setActiveBottomPanel('preview'),
        },
        { divider: true },
        {
          label: isFullscreen ? 'Exit Full Screen' : 'Toggle Full Screen',
          shortcut: 'F11',
          action: () => setIsFullscreen((f) => !f),
        },
        {
          label: 'Reset Starter Code Template',
          action: handleResetTemplate,
        },
      ],
    },
    {
      name: 'Go',
      items: [
        {
          label: 'Go to Line / Column...',
          shortcut: 'Ctrl+G',
          action: () => editorRef.current?.getAction('editor.action.gotoLine')?.run(),
        },
        {
          label: 'Next Problem / Error',
          shortcut: 'F8',
          action: () => setActiveBottomPanel('terminal'),
        },
      ],
    },
    {
      name: 'Run',
      items: [
        {
          label: 'Run Code (Compile & Execute)',
          shortcut: 'Ctrl+Enter',
          action: () => handleRunCode(),
          highlight: true,
        },
        {
          label: 'Debug with AI Assistant',
          shortcut: 'Ctrl+Shift+D',
          action: () => handleDebugWithAI(lastErrorText || activeFile.content),
        },
        {
          label: 'Stop Execution',
          action: () => setIsRunning(false),
        },
      ],
    },
    {
      name: 'Terminal',
      items: [
        {
          label: 'Focus Real PTY Terminal',
          shortcut: 'Ctrl+`',
          action: () => setActiveBottomPanel('terminal'),
        },
        {
          label: 'Clear Terminal Output',
          action: () => terminalRef.current?.clear(),
        },
        {
          label: 'Switch Working Folder',
          action: () => {
            setFolderInputVal(projectFolder);
            setIsEditingFolder(true);
          },
        },
      ],
    },
    {
      name: 'Help',
      items: [
        {
          label: 'Keyboard Shortcuts',
          shortcut: 'Ctrl+K Ctrl+S',
          action: () => setShortcutsModalOpen(true),
        },
        {
          label: 'Open VSX Extensions Marketplace',
          action: () => window.open('https://open-vsx.org', '_blank'),
        },
        { divider: true },
        {
          label: 'About Code Studio IDE',
          action: () => setAboutModalOpen(true),
        },
      ],
    },
  ];

  
  // Helper to bundle index.html with style.css and script.js so the Live Web Preview renders with full beauty!
  const getBundledWebPreview = useCallback((): string => {
    const htmlFile = files.find((f) => f.name.endsWith('.html')) || files[0];
    if (!htmlFile) return '<div style="color:white;padding:24px;font-family:sans-serif;background:#0d1117;height:100%;">No files to preview</div>';

    let html = htmlFile.content;

    // Gather all CSS files (e.g. style.css)
    const cssFiles = files.filter((f) => f.name.endsWith('.css'));
    const combinedCss = cssFiles.map((f) => f.content).join('\n');

    // Gather all JS files (e.g. script.js)
    const jsFiles = files.filter((f) => f.name.endsWith('.js') && !f.name.endsWith('.html'));
    const combinedJs = jsFiles.map((f) => f.content).join('\n');

    // If HTML is a partial snippet, wrap it in a modern dark container
    if (!html.includes('<html') && !html.includes('<body')) {
      return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    body { margin: 0; padding: 20px; font-family: system-ui, -apple-system, sans-serif; background: #0d1117; color: #f0f6fc; }
    ${combinedCss}
  </style>
</head>
<body>
  ${html}
  <script>
    ${combinedJs}
  </script>
</body>
</html>`;
    }

    // Inject CSS into <head>
    if (combinedCss.trim()) {
      if (html.includes('</head>')) {
        html = html.replace('</head>', `<style>\n${combinedCss}\n</style>\n</head>`);
      } else {
        html = `<style>\n${combinedCss}\n</style>\n` + html;
      }
    }

    // Inject JS into <body>
    if (combinedJs.trim()) {
      // Remove external <script src="script.js"></script> references that fail in srcDoc
      html = html.replace(/<script\s+[^>]*src=["'][^"']*["'][^>]*>\s*<\/script>/gi, '');
      if (html.includes('</body>')) {
        html = html.replace('</body>', `<script>\n${combinedJs}\n</script>\n</body>`);
      } else {
        html = html + `\n<script>\n${combinedJs}\n</script>`;
      }
    }

    return html;
  }, [files]);

  return (
    <div
      ref={workbenchContainerRef}
      className={`flex flex-col h-full w-full bg-[#0d1117] text-slate-200 overflow-hidden select-none font-sans ${
        isFullscreen ? 'fixed inset-0 z-50' : 'relative'
      }`}
    >
      {/* Hidden File and Folder Upload Inputs for Computer Import */}
      <input
        type="file"
        ref={folderInputRef}
        {...({ webkitdirectory: '', directory: '' } as any)}
        multiple
        style={{ display: 'none' }}
        onChange={handleFolderUpload}
      />
      <input
        type="file"
        ref={fileInputRef}
        multiple
        style={{ display: 'none' }}
        onChange={handleFileUpload}
      />

      {/* Row 1: VS Code Standard Active Menu Bar (File, Edit, Selection, View, Go, Run, Terminal, Help) */}
      <div
        ref={menuBarRef}
        className="flex items-center justify-between px-2 bg-[#181818] border-b border-[#2d2d2d] text-xs h-7 text-slate-300 shrink-0 z-40 select-none"
      >
        <div className="flex items-center gap-0.5">
          {/* Studio Brand Icon */}
          <div className="flex items-center gap-1.5 px-2 mr-1">
            <span className="size-2 rounded-full bg-purple-500 animate-pulse" />
            <span className="text-[11px] font-bold text-white tracking-wide">Code Studio</span>
          </div>

          {/* Menus */}
          {menuConfig.map((menu) => {
            const isOpen = activeMenu === menu.name;
            return (
              <div key={menu.name} className="relative">
                <button
                  onClick={() => setActiveMenu(isOpen ? null : menu.name)}
                  onMouseEnter={() => {
                    if (activeMenu !== null) setActiveMenu(menu.name);
                  }}
                  className={`px-2 py-0.5 rounded text-[11.5px] transition-colors cursor-pointer ${
                    isOpen
                      ? 'bg-[#37373d] text-white font-medium'
                      : 'hover:bg-[#2a2d32] hover:text-white text-slate-300'
                  }`}
                >
                  {menu.name}
                </button>

                {isOpen && (
                  <div className="absolute left-0 top-full mt-0.5 w-64 bg-[#1f1f23] border border-[#3c3c43] rounded-md shadow-2xl py-1 z-50 text-xs">
                    {menu.items.map((item: any, idx: number) => {
                      if (item.divider) {
                        return <div key={`div-${idx}`} className="h-px bg-[#333338] my-1 mx-2" />;
                      }
                      return (
                        <button
                          key={item.label}
                          onClick={() => {
                            setActiveMenu(null);
                            item.action?.();
                          }}
                          className={`w-full flex items-center justify-between px-3 py-1.5 hover:bg-[#04395e] hover:text-white text-left transition-colors cursor-pointer group ${
                            item.highlight ? 'text-purple-300 font-medium' : 'text-slate-200'
                          }`}
                        >
                          <span className="truncate">{item.label}</span>
                          {item.shortcut && (
                            <span className="text-[10px] text-slate-500 group-hover:text-slate-300 font-mono ml-3 shrink-0">
                              {item.shortcut}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Right side of menu bar: Project Folder Indicator */}
        <div className="flex items-center gap-2 pr-2 text-[11px]">
          <button
            onClick={() => folderInputRef.current?.click()}
            className="hidden sm:flex items-center gap-1.5 px-2 py-0.5 rounded hover:bg-[#2d2d32] text-purple-300 font-mono transition-colors cursor-pointer"
            title="Import or Switch Folder from Computer"
          >
            <FolderUp className="size-3 text-purple-400" />
            <span>{projectFolder}</span>
          </button>
        </div>
      </div>

      {/* Row 2: Main Toolbar & Controls */}
      <div className="flex items-center justify-between px-3 py-1.5 bg-[#161b22] border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-2.5">
          {/* Import Folder from Computer Quick Button */}
          <button
            onClick={() => folderInputRef.current?.click()}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#21262d] border border-slate-700/80 hover:border-purple-500/80 hover:bg-purple-950/20 text-xs font-semibold text-purple-300 transition-all cursor-pointer shadow-sm"
            title="Open an entire folder from your computer"
          >
            <FolderUp className="size-3.5 text-purple-400" />
            <span>Open Folder</span>
          </button>

          {/* Folder pill indicator in header */}
          <div className="hidden md:flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#21262d]/60 border border-slate-700/60 text-xs text-slate-300">
            <Folder className="size-3 text-purple-400" />
            <span className="font-mono text-purple-300 font-semibold">{projectFolder}</span>
          </div>

          {/* Language Selector Dropdown */}
          <div className="relative">
            <button
              onClick={() => setIsLanguageDropdownOpen((v) => !v)}
              className="flex items-center gap-2 px-3 py-1 rounded-lg bg-[#21262d] border border-slate-700/80 hover:border-purple-500/80 text-xs font-semibold text-white transition-all cursor-pointer shadow-sm"
            >
              <span>{selectedLanguage.name}</span>
              <span className="text-[10px] text-slate-400">({selectedLanguage.version})</span>
              <ChevronDown className="size-3 text-slate-400" />
            </button>

            {isLanguageDropdownOpen && (
              <div className="absolute left-0 top-full mt-1.5 w-72 max-h-80 bg-[#161b22] border border-slate-700 rounded-xl shadow-2xl z-50 flex flex-col overflow-hidden">
                <div className="p-2 border-b border-slate-800 flex items-center gap-2 bg-[#0d1117]">
                  <Search className="size-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={langSearchQuery}
                    onChange={(e) => setLangSearchQuery(e.target.value)}
                    placeholder="Search 70+ languages (e.g. C++, Rust, Python)..."
                    className="w-full bg-transparent text-xs text-white focus:outline-none placeholder:text-slate-500"
                    autoFocus
                  />
                </div>
                <div className="flex-1 overflow-y-auto p-1 divide-y divide-slate-800/40">
                  {filteredLanguages.map((lang: LanguageConfig) => (
                    <button
                      key={lang.id}
                      onClick={() => handleSelectLanguage(lang)}
                      className={`w-full flex items-center justify-between px-3 py-2 text-left text-xs transition-colors rounded-lg cursor-pointer ${
                        selectedLanguage.id === lang.id
                          ? 'bg-purple-600/30 text-purple-200 font-semibold'
                          : 'hover:bg-[#21262d] text-slate-300'
                      }`}
                    >
                      <div>
                        <div className="font-medium">{lang.name}</div>
                        <div className="text-[10px] text-slate-400">{lang.version}</div>
                      </div>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                        {lang.extension}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {/* AI App Builder Button */}
          <button
            onClick={() => setActiveSidebarTab(activeSidebarTab === 'ai' ? 'explorer' : 'ai')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 active:scale-95 text-white text-xs font-bold transition-all shadow-md shadow-purple-600/20 cursor-pointer"
            title="Generate real apps with AI Copilot"
          >
            <Sparkles className="size-3.5" />
            <span>AI App Builder</span>
          </button>

          {/* Run Button */}
          <button
            onClick={() => handleRunCode()}
            disabled={isRunning}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white text-xs font-bold transition-all shadow-md shadow-emerald-600/30 cursor-pointer disabled:opacity-50"
            title="Run Code (Ctrl + Enter)"
          >
            {isRunning ? (
              <RotateCcw className="size-3.5 animate-spin" />
            ) : (
              <Play className="size-3.5 fill-current" />
            )}
            <span>{isRunning ? 'Running...' : 'Run Code'}</span>
          </button>

          {/* Quick Actions */}
          <button
            onClick={handleFormatCode}
            className="px-2.5 py-1.5 rounded-lg bg-[#21262d] hover:bg-slate-700 text-slate-300 text-xs font-medium transition-colors cursor-pointer"
            title="Format Code"
          >
            Format
          </button>

          <button
            onClick={handleCopyCode}
            className="p-1.5 rounded-lg bg-[#21262d] hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer"
            title="Copy code"
          >
            {copied ? <Check className="size-4 text-emerald-400" /> : <Copy className="size-4" />}
          </button>

          <button
            onClick={handleDownloadFile}
            className="p-1.5 rounded-lg bg-[#21262d] hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer"
            title="Download file"
          >
            <Download className="size-4" />
          </button>

          <button
            onClick={() => setIsFullscreen((f) => !f)}
            className="p-1.5 rounded-lg bg-[#21262d] hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer"
            title="Toggle Fullscreen"
          >
            {isFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </button>

          {onClose && (
            <button
              onClick={onClose}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-600/20 hover:bg-purple-600/40 text-purple-200 border border-purple-500/40 text-xs font-semibold transition-all cursor-pointer shadow-sm ml-1"
              title="Return to AI Chat"
            >
              <span>← Back to Chat</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Workspace Layout (Activity Bar + Left Sidebar + Center Editor + Bottom Terminal / Preview) */}
      <div className="flex-1 flex overflow-hidden">
        {/* Activity Bar (VS Code Style left icon rail) */}
        <div className="w-12 bg-[#0d1117] border-r border-slate-800 flex flex-col items-center py-2 shrink-0 select-none">
          {/* Explorer Tab Icon */}
          <button
            onClick={() => setActiveSidebarTab('explorer')}
            title="Explorer: Files & Folders"
            className={`p-2.5 rounded-xl transition-all mb-2 cursor-pointer relative ${
              activeSidebarTab === 'explorer'
                ? 'bg-purple-600/20 text-purple-400 border border-purple-500/40 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <Files className="size-5" />
            {activeSidebarTab === 'explorer' && (
              <span className="absolute -left-[1px] top-2 bottom-2 w-0.5 bg-purple-500 rounded-r" />
            )}
          </button>

          {/* Extensions Tab Icon */}
          <button
            onClick={() => setActiveSidebarTab('extensions')}
            title="Extensions Marketplace (Open VSX)"
            className={`p-2.5 rounded-xl transition-all mb-2 cursor-pointer relative ${
              activeSidebarTab === 'extensions'
                ? 'bg-purple-600/20 text-purple-400 border border-purple-500/40 shadow-sm'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <Package className="size-5" />
            {activeSidebarTab === 'extensions' && (
              <span className="absolute -left-[1px] top-2 bottom-2 w-0.5 bg-purple-500 rounded-r" />
            )}
          </button>

          {/* AI Copilot & App Generator Tab Icon */}
          <button
            onClick={() => setActiveSidebarTab('ai')}
            title="AI Copilot: Generate Real Applications from Prompts"
            className={`p-2.5 rounded-xl transition-all mb-2 cursor-pointer relative ${
              activeSidebarTab === 'ai'
                ? 'bg-gradient-to-br from-purple-600/30 to-indigo-600/30 text-purple-300 border border-purple-500/50 shadow-md shadow-purple-600/20'
                : 'text-slate-400 hover:text-purple-300 hover:bg-slate-800/60'
            }`}
          >
            <Sparkles className="size-5 text-purple-400 animate-pulse" />
            {activeSidebarTab === 'ai' && (
              <span className="absolute -left-[1px] top-2 bottom-2 w-0.5 bg-purple-500 rounded-r" />
            )}
          </button>
        </div>

        {/* Left Sidebar Content: Explorer, Extensions, or AI App Builder */}
        <div className="w-80 bg-[#161b22] border-r border-slate-800 flex flex-col shrink-0 overflow-hidden">
          {activeSidebarTab === 'ai' ? (
            <AICodeStudioChat
              onApplyApp={handleApplyGeneratedApp}
              currentLanguage={selectedLanguage.id}
              currentFiles={files}
              onClose={() => setActiveSidebarTab('explorer')}
            />
          ) : activeSidebarTab === 'extensions' ? (
            <ExtensionsPanel onClose={() => setActiveSidebarTab('explorer')} onSelectExtension={(extId) => setSelectedExtensionId(extId)} />
          ) : (
            <div className="flex flex-col h-full overflow-hidden">
              {/* Explorer Header */}
              <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800 text-xs font-semibold text-slate-400">
                <span className="uppercase tracking-wider text-[11px] font-bold">EXPLORER</span>
                <div className="flex items-center gap-1">
                  {/* Upload Folder from Computer */}
                  <button
                    onClick={() => folderInputRef.current?.click()}
                    className="p-1 rounded hover:bg-slate-700 text-slate-300 hover:text-purple-300 transition-colors cursor-pointer"
                    title="Add / Open Folder from Computer"
                  >
                    <FolderUp className="size-3.5 text-purple-400" />
                  </button>
                  {/* Rename / Switch Folder */}
                  <button
                    onClick={() => {
                      setFolderInputVal(projectFolder);
                      setIsEditingFolder(true);
                    }}
                    className="p-1 rounded hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer"
                    title="Rename / Change Folder Name"
                  >
                    <FolderPlus className="size-3.5 text-slate-300" />
                  </button>
                  {/* New File */}
                  <button
                    onClick={() => setNewFilePromptOpen(true)}
                    className="p-1 rounded hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer"
                    title="Add new file"
                  >
                    <FilePlus className="size-3.5 text-emerald-400" />
                  </button>
                </div>
              </div>

              {/* Folder Rename / Change Form */}
              {isEditingFolder && (
                <div className="p-2 border-b border-slate-800 bg-[#0d1117]">
                  <div className="text-[10px] text-purple-300 font-semibold mb-1 flex items-center gap-1">
                    <Folder className="size-3" />
                    <span>Project Folder Name:</span>
                  </div>
                  <input
                    type="text"
                    value={folderInputVal}
                    onChange={(e) => setFolderInputVal(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveFolderName();
                      if (e.key === 'Escape') setIsEditingFolder(false);
                    }}
                    placeholder="e.g. my-app, guess-game"
                    className="w-full bg-[#161b22] border border-purple-500 rounded px-2 py-1 text-xs text-white focus:outline-none"
                    autoFocus
                  />
                  <div className="flex justify-end gap-1 mt-1.5">
                    <button
                      onClick={() => setIsEditingFolder(false)}
                      className="px-2 py-0.5 rounded text-[10px] text-slate-400 hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleSaveFolderName}
                      className="px-2 py-0.5 rounded bg-purple-600 hover:bg-purple-500 text-white text-[10px] font-semibold"
                    >
                      Set Folder
                    </button>
                  </div>
                </div>
              )}

              {/* Active Folder Node (Collapsible Tree View) */}
              <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-slate-800/80 bg-[#1c2333]/50 text-xs font-semibold text-slate-200">
                <div
                  onClick={() => setIsFolderOpen(!isFolderOpen)}
                  className="flex items-center gap-1.5 cursor-pointer hover:text-purple-300 transition-colors truncate"
                >
                  {isFolderOpen ? (
                    <ChevronDown className="size-3.5 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronRight className="size-3.5 text-slate-400 shrink-0" />
                  )}
                  {isFolderOpen ? (
                    <FolderOpen className="size-4 text-purple-400 shrink-0" />
                  ) : (
                    <Folder className="size-4 text-purple-400 shrink-0" />
                  )}
                  <span className="truncate font-mono">{projectFolder}</span>
                </div>

                <div className="flex items-center gap-0.5">
                  <button
                    onClick={() => folderInputRef.current?.click()}
                    className="p-1 text-slate-400 hover:text-purple-300 transition-colors"
                    title="Import folder from computer"
                  >
                    <FolderUp className="size-3" />
                  </button>
                  <button
                    onClick={() => {
                      setFolderInputVal(projectFolder);
                      setIsEditingFolder(true);
                    }}
                    className="p-1 text-slate-500 hover:text-purple-300 transition-colors"
                    title="Edit Folder Name"
                  >
                    <Edit2 className="size-3" />
                  </button>
                </div>
              </div>

              {/* New file input form */}
              {newFilePromptOpen && (
                <div className="p-2 border-b border-slate-800 bg-[#0d1117]">
                  <input
                    type="text"
                    value={newFileNameInput}
                    onChange={(e) => setNewFileNameInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleCreateNewFile();
                      if (e.key === 'Escape') setNewFilePromptOpen(false);
                    }}
                    placeholder="e.g. helper.py, utils.cpp"
                    className="w-full bg-[#161b22] border border-purple-500 rounded px-2 py-1 text-xs text-white focus:outline-none"
                    autoFocus
                  />
                  <div className="flex justify-end gap-1 mt-1.5">
                    <button
                      onClick={() => setNewFilePromptOpen(false)}
                      className="px-2 py-0.5 rounded text-[10px] text-slate-400 hover:text-white"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={handleCreateNewFile}
                      className="px-2 py-0.5 rounded bg-purple-600 text-white text-[10px] font-semibold"
                    >
                      Add
                    </button>
                  </div>
                </div>
              )}

              {/* File list (Hierarchical Tree View via ai-elements file-tree) */}
              {isFolderOpen && (
                <div className="flex-1 overflow-y-auto p-1 pl-2 space-y-0.5">
                  <DynamicFileTree
                    files={files}
                    selectedPath={!selectedExtensionId ? activeFileName : undefined}
                    onSelect={(path: string) => {
                      setSelectedExtensionId(null);
                      handleSelectFile(path);
                    }}
                    onDeleteFile={files.length > 1 ? (path: string) => handleDeleteFile(path) : undefined}
                  />
                </div>
              )}

              {/* Bottom Quick Action: Add Folder from Computer */}
              <div className="p-2 border-t border-slate-800 bg-[#0d1117]/60">
                <button
                  onClick={() => folderInputRef.current?.click()}
                  className="w-full flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-lg bg-[#21262d] hover:bg-purple-900/30 text-purple-300 hover:text-purple-200 border border-slate-700/80 hover:border-purple-500/50 text-xs font-medium transition-all cursor-pointer shadow-sm"
                >
                  <FolderUp className="size-3.5 text-purple-400" />
                  <span>Open Folder from Computer</span>
                </button>
              </div>

              {/* Bottom Project Info */}
              <div className="p-2.5 border-t border-slate-800 text-[11px] text-slate-400 bg-[#0d1117]/60">
                <div className="flex items-center justify-between">
                  <span>Terminal CWD:</span>
                  <span className="font-mono text-purple-300 truncate max-w-[120px]">{projectFolder}</span>
                </div>
                <div className="text-emerald-400 font-medium mt-1 flex items-center gap-1">
                  <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" /> Real PTY + Sandboxed
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Center & Bottom: Monaco Editor + Resizable Terminal / Preview */}
        <div className="flex-1 flex flex-col min-w-0 h-full">
          {/* File Tabs */}
          <div className="flex items-center bg-[#161b22] border-b border-slate-800 px-2 overflow-x-auto shrink-0 scrollbar-hide">
            {files.map((file) => {
              const isActive = file.name === activeFileName;
              return (
                <button
                  key={file.name}
                  onClick={() => handleSelectFile(file.name)}
                  className={`flex items-center gap-2 px-3 py-2 text-xs font-medium border-b-2 transition-all cursor-pointer ${
                    isActive
                      ? 'border-purple-500 text-purple-300 bg-[#0d1117]'
                      : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                  }`}
                >
                  <FileCode className="size-3.5 text-purple-400" />
                  <span>{file.name}</span>
                </button>
              );
            })}
            {selectedExtensionId && (
              <div
                className="flex items-center gap-2 px-3 py-2 text-xs font-medium border-b-2 transition-all cursor-pointer border-[#007acc] text-white bg-[#1e1e1e] shrink-0"
              >
                <Package className="size-3.5 text-[#3794ff]" />
                <span className="font-semibold">Extension: {selectedExtensionId}</span>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedExtensionId(null);
                  }}
                  className="p-0.5 hover:bg-slate-700 rounded text-slate-400 hover:text-white ml-1 cursor-pointer"
                  title="Close Extension Details"
                >
                  <X className="size-3" />
                </button>
              </div>
            )}
          </div>

          {/* Extension Detail View OR Monaco Editor Canvas */}
          {selectedExtensionId ? (
            <div className="flex-1 relative min-h-0 bg-[#1e1e1e] overflow-hidden">
              <ExtensionDetailView
                extensionId={selectedExtensionId}
                onClose={() => setSelectedExtensionId(null)}
              />
            </div>
          ) : (
            <div className="flex-1 relative min-h-0">
              <Editor
              height="100%"
              language={activeFile.language || selectedLanguage.monacoLanguage}
              value={activeFile.content}
              onChange={handleContentChange}
              onMount={handleEditorDidMount}
              theme="nexus-dark"
              options={{
                fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', monospace",
                fontSize: 13,
                minimap: { enabled: true },
                scrollBeyondLastLine: false,
                smoothScrolling: true,
                automaticLayout: true,
                tabSize: 2,
                wordWrap: 'on',
                formatOnPaste: true,
                formatOnType: true,
                lineNumbers: 'on',
                renderWhitespace: 'selection',
                cursorBlinking: 'smooth',
                cursorSmoothCaretAnimation: 'on',
                bracketPairColorization: { enabled: true },
              }}
            />
          </div>
          )}

          {/* Bottom Panel (VS Code Tabbed Panel: Problems, Output, Debug Console, Terminal, Ports, Query Results) */}
          {/* Adjustable Resize Bar with Arrow (VS Code & Antigravity style) */}
          <div
            onMouseDown={handleMouseDownResize}
            className="group relative h-2.5 w-full bg-[#181818] hover:bg-purple-600/30 border-t border-[#2d2d2d] hover:border-purple-500/80 cursor-row-resize select-none flex items-center justify-center transition-all z-20"
            title="Drag to resize terminal • Click arrow to expand / shrink"
          >
            {/* Extended mouse hit area */}
            <div className="absolute inset-x-0 -top-1.5 h-4 cursor-row-resize" />

            {/* Centered Adjustable Arrow Pill */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleToggleTerminalSize();
              }}
              className="z-30 flex items-center gap-1 px-3 py-0.5 rounded-full bg-[#21262d] group-hover:bg-purple-600 border border-slate-700/80 group-hover:border-purple-400 text-slate-300 group-hover:text-white text-[10px] shadow-lg transition-all cursor-pointer transform -translate-y-0.5"
              title={terminalHeight > 400 ? 'Click to shrink terminal' : 'Click to expand terminal'}
            >
              {terminalHeight > 400 ? (
                <ChevronDown className="size-3 text-purple-400 group-hover:text-white" />
              ) : (
                <ChevronUp className="size-3 text-purple-400 group-hover:text-white" />
              )}
              <span className="text-[9px] font-bold uppercase tracking-wider">
                {terminalHeight > 400 ? 'Shrink' : 'Expand'}
              </span>
              {terminalHeight > 400 ? (
                <ChevronDown className="size-3 text-purple-400 group-hover:text-white" />
              ) : (
                <ChevronUp className="size-3 text-purple-400 group-hover:text-white" />
              )}
            </button>
          </div>

          {/* Bottom Panel (VS Code Tabbed Panel: Problems, Output, Debug Console, Terminal, Ports, Query Results) */}
          <div
            style={{ height: `${terminalHeight}px` }}
            className="flex flex-col shrink-0 overflow-hidden bg-[#181818]"
          >
            {selectedLanguage.isWeb && activeBottomPanel === 'preview' ? (
              <div className="w-full h-full flex flex-col bg-slate-900">
                <div className="flex items-center justify-between px-3 py-1 bg-[#161b22] border-b border-slate-800 shrink-0">
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setActiveBottomPanel('terminal')}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold text-slate-400 hover:text-slate-200 transition-colors"
                    >
                      <TerminalIcon className="size-3.5" />
                      <span>Back to Real Terminal & Console</span>
                    </button>
                    <span className="text-purple-400 font-semibold text-xs border-b-2 border-purple-500 pb-0.5">
                      Live Web Preview
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setDeviceMode('desktop')}
                      className={`p-1 rounded ${deviceMode === 'desktop' ? 'bg-purple-600 text-white' : 'text-slate-400'}`}
                      title="Desktop Preview"
                    >
                      <Monitor className="size-3.5" />
                    </button>
                    <button
                      onClick={() => setDeviceMode('mobile')}
                      className={`p-1 rounded ${deviceMode === 'mobile' ? 'bg-purple-600 text-white' : 'text-slate-400'}`}
                      title="Mobile Preview"
                    >
                      <Smartphone className="size-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex-1 w-full flex items-center justify-center p-2 overflow-hidden">
                  <iframe
                    ref={previewIframeRef}
                    title="Web Preview"
                    srcDoc={getBundledWebPreview()}
                    sandbox="allow-scripts allow-modals allow-same-origin"
                    className={`h-full border border-slate-700 bg-[#0d1117] rounded-lg shadow-2xl transition-all ${
                      deviceMode === 'mobile' ? 'w-[375px]' : 'w-full'
                    }`}
                  />
                </div>
              </div>
            ) : (
              <VSCodeTerminalPanel
                folder={projectFolder}
                outputTerminalRef={terminalRef}
                stats={executionStats}
                lastErrorText={lastErrorText}
                problemsCount={lastErrorText ? 1 : 0}
                onDebugWithAI={handleDebugWithAI}
                onMaximizeToggle={() => setIsFullscreen(!isFullscreen)}
                isMaximized={isFullscreen}
              />
            )}
          </div>
        </div>
      </div>

      {/* Keyboard Shortcuts Modal */}
      {shortcutsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-[#161b22] border border-slate-700 rounded-xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-white font-bold text-sm">
                <Keyboard className="size-4 text-purple-400" />
                <span>Keyboard Shortcuts</span>
              </div>
              <button
                onClick={() => setShortcutsModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-800/60">
                <span className="text-slate-300">Run Code</span>
                <kbd className="px-2 py-0.5 bg-slate-800 text-purple-300 rounded font-mono text-[11px]">
                  Ctrl + Enter
                </kbd>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800/60">
                <span className="text-slate-300">Open Folder from Computer</span>
                <kbd className="px-2 py-0.5 bg-slate-800 text-purple-300 rounded font-mono text-[11px]">
                  Ctrl + K Ctrl + O
                </kbd>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800/60">
                <span className="text-slate-300">Format Document</span>
                <kbd className="px-2 py-0.5 bg-slate-800 text-purple-300 rounded font-mono text-[11px]">
                  Shift + Alt + F
                </kbd>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800/60">
                <span className="text-slate-300">Find in File</span>
                <kbd className="px-2 py-0.5 bg-slate-800 text-purple-300 rounded font-mono text-[11px]">
                  Ctrl + F
                </kbd>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-800/60">
                <span className="text-slate-300">Toggle Fullscreen</span>
                <kbd className="px-2 py-0.5 bg-slate-800 text-purple-300 rounded font-mono text-[11px]">
                  F11
                </kbd>
              </div>
              <div className="flex justify-between py-1">
                <span className="text-slate-300">Go to Line</span>
                <kbd className="px-2 py-0.5 bg-slate-800 text-purple-300 rounded font-mono text-[11px]">
                  Ctrl + G
                </kbd>
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <button
                onClick={() => setShortcutsModalOpen(false)}
                className="px-4 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* About Modal */}
      {aboutModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="bg-[#161b22] border border-slate-700 rounded-xl max-w-md w-full p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-white font-bold text-sm">
                <Code2 className="size-4 text-purple-400" />
                <span>About Code Studio IDE</span>
              </div>
              <button
                onClick={() => setAboutModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                ✕
              </button>
            </div>
            <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
              <p>
                <strong>Code Studio</strong> is an online full-page IDE supporting 70+ programming languages, powered by Judge0 CE sandboxed runtimes and a real interactive Windows PTY PowerShell/CMD terminal.
              </p>
              <div className="p-3 rounded-lg bg-[#0d1117] border border-slate-800 space-y-1.5 font-mono text-[11px]">
                <div>• Real PTY Engine: node-pty + xterm.js</div>
                <div>• Sandboxed Compiler: Judge0 CE (70+ languages)</div>
                <div>• Editor: Microsoft Monaco Editor (VS Code core)</div>
                <div>• Extensions Marketplace: Open VSX Unlimited Registry</div>
                <div>• Folder Sync: Dynamic Local Workspace Engine</div>
              </div>
            </div>
            <div className="flex justify-end pt-2">
              <button
                onClick={() => setAboutModalOpen(false)}
                className="px-4 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
