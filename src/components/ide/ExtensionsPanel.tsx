import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Search,
  Download,
  Star,
  Check,
  RefreshCw,
  Package,
  Settings,
  X,
} from 'lucide-react';

export interface ExtensionInfo {
  id: string;
  namespace: string;
  name: string;
  displayName: string;
  description: string;
  version: string;
  downloadCount: number;
  averageRating: number;
  iconUrl: string | null;
  installed: boolean;
}

interface ExtensionsPanelProps {
  onClose?: () => void;
  onSelectExtension?: (extensionId: string) => void;
}

function formatDownloadCount(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(0)}K`;
  return String(count);
}

function RatingStars({ rating }: { rating: number }) {
  if (!rating || rating <= 0) return null;
  return (
    <div className="flex items-center gap-0.5">
      <Star className="size-3 fill-amber-400 text-amber-400" />
      <span className="text-[10px] text-amber-400 font-mono">{rating.toFixed(1)}</span>
    </div>
  );
}

export const ExtensionsPanel: React.FC<ExtensionsPanelProps> = ({
  onClose,
  onSelectExtension,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [extensions, setExtensions] = useState<ExtensionInfo[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [source, setSource] = useState<string>('');
  const [installedIds, setInstalledIds] = useState<Set<string>>(new Set());
  const [activeFilter, setActiveFilter] = useState<'all' | 'installed' | 'recommended'>('all');
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Fetch installed extensions from backend
  const fetchInstalledList = useCallback(async () => {
    try {
      const resp = await fetch('/api/extensions/installed');
      if (resp.ok) {
        const data = await resp.json();
        const ids = new Set<string>((data.installed || []).map((x: any) => x.id));
        setInstalledIds(ids);
      }
    } catch {}
  }, []);

  const fetchExtensions = useCallback(async (query: string) => {
    setIsLoading(true);
    try {
      const url = query.trim()
        ? `/api/extensions/search?q=${encodeURIComponent(query)}&size=40`
        : '/api/extensions/search?size=40';
      const resp = await fetch(url);
      if (resp.ok) {
        const data = await resp.json();
        setExtensions(data.extensions || []);
        setSource(data.source || 'unknown');
      }
    } catch (err) {
      console.error('Failed to fetch extensions:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchInstalledList();
    fetchExtensions('');
  }, [fetchInstalledList, fetchExtensions]);

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
    searchTimeoutRef.current = setTimeout(() => {
      fetchExtensions(value);
    }, 400);
  };

  const toggleInstall = async (e: React.MouseEvent, ext: ExtensionInfo) => {
    e.stopPropagation();
    const alreadyInstalled = isInstalled(ext);

    try {
      if (alreadyInstalled) {
        await fetch('/api/extensions/uninstall', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: ext.id }),
        });
        setInstalledIds((prev) => {
          const next = new Set(prev);
          next.delete(ext.id);
          return next;
        });
      } else {
        await fetch('/api/extensions/install', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: ext.id,
            namespace: ext.namespace,
            name: ext.name,
            version: ext.version,
          }),
        });
        setInstalledIds((prev) => {
          const next = new Set(prev);
          next.add(ext.id);
          return next;
        });
      }
    } catch (err) {
      console.error('Toggle install failed:', err);
    }
  };

  const isInstalled = (ext: ExtensionInfo) => installedIds.has(ext.id) || ext.installed;

  // Separate installed and recommended
  const installedExtensions = extensions.filter((e) => isInstalled(e));
  const recommendedExtensions = extensions.filter((e) => !isInstalled(e));

  const displayedExtensions =
    activeFilter === 'installed'
      ? installedExtensions
      : activeFilter === 'recommended'
      ? recommendedExtensions
      : extensions;

  return (
    <div className="flex flex-col h-full w-full bg-[#161b22] text-slate-300 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-slate-800 shrink-0">
        <h3 className="text-xs font-bold text-white flex items-center gap-1.5">
          <Package className="size-3.5 text-purple-400" />
          Extensions
        </h3>
        <div className="flex items-center gap-1">
          <button
            onClick={() => {
              fetchInstalledList();
              fetchExtensions(searchQuery);
            }}
            className="p-1 rounded hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer"
            title="Refresh Marketplace"
          >
            <RefreshCw className={`size-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
          {onClose && (
            <button
              onClick={onClose}
              className="p-1 rounded hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer"
              title="Close"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Search Bar */}
      <div className="px-3 py-2 border-b border-slate-800 shrink-0">
        <div className="flex items-center gap-2 bg-[#0d1117] border border-slate-700 rounded-lg px-2.5 py-1.5 focus-within:border-purple-500/60 transition-colors">
          <Search className="size-3.5 text-slate-500 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => handleSearchChange(e.target.value)}
            placeholder="Search Extensions in Marketplace"
            className="flex-1 bg-transparent text-xs text-white focus:outline-none placeholder:text-slate-500"
          />
          {searchQuery && (
            <button
              onClick={() => {
                setSearchQuery('');
                fetchExtensions('');
              }}
              className="p-0.5 rounded hover:bg-slate-700 text-slate-500 cursor-pointer"
            >
              <X className="size-3" />
            </button>
          )}
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-1 mt-2">
          {(['all', 'installed', 'recommended'] as const).map((filter) => (
            <button
              key={filter}
              onClick={() => setActiveFilter(filter)}
              className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors capitalize cursor-pointer ${
                activeFilter === filter
                  ? 'bg-purple-600/30 text-purple-300 border border-purple-500/40'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
              }`}
            >
              {filter}
              {filter === 'installed' && ` (${installedExtensions.length})`}
              {filter === 'recommended' && ` (${recommendedExtensions.length})`}
            </button>
          ))}
        </div>
      </div>

      {/* Source Info Banner */}
      <div className="px-3 py-1.5 text-[10.5px] text-slate-400 border-b border-slate-800/60 bg-[#0d1117]/60 leading-normal shrink-0">
        By default, Code Studio IDE uses{' '}
        <a
          href="https://open-vsx.org"
          target="_blank"
          rel="noreferrer"
          className="text-purple-400 hover:underline font-medium"
        >
          Open VSX
        </a>{' '}
        as a marketplace. Click any extension to view details.
      </div>

      {/* Extensions List */}
      <div className="flex-1 overflow-y-auto">
        {isLoading ? (
          <div className="flex items-center justify-center h-32">
            <RefreshCw className="size-5 text-purple-400 animate-spin" />
          </div>
        ) : displayedExtensions.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-32 text-slate-500 text-xs space-y-2">
            <Package className="size-8 text-slate-600 stroke-[1.5]" />
            <p>No extensions found</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/50">
            {displayedExtensions.map((ext) => {
              const installed = isInstalled(ext);
              return (
                <div
                  key={ext.id}
                  onClick={() => onSelectExtension?.(ext.id)}
                  className="flex items-start gap-2.5 px-3 py-2.5 hover:bg-[#1f242c] transition-colors group cursor-pointer"
                >
                  {/* Icon */}
                  <div className="size-10 rounded-lg bg-[#21262d] border border-slate-700/60 flex items-center justify-center overflow-hidden shrink-0 mt-0.5">
                    {ext.iconUrl ? (
                      <img
                        src={ext.iconUrl}
                        alt={ext.displayName}
                        className="size-8 object-contain"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = 'https://raw.githubusercontent.com/microsoft/vscode/main/resources/linux/code.png';
                        }}
                      />
                    ) : (
                      <Package className="size-5 text-slate-500" />
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-white truncate group-hover:text-purple-300 transition-colors">
                        {ext.displayName}
                      </span>

                      {/* Action buttons */}
                      <div className="flex items-center gap-1 shrink-0">
                        {installed ? (
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] text-slate-400 flex items-center gap-0.5">
                              <Check className="size-3 text-emerald-400" />
                            </span>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectExtension?.(ext.id);
                              }}
                              className="p-1 text-slate-400 hover:text-white transition-colors"
                              title="Manage extension"
                            >
                              <Settings className="size-3" />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={(e) => toggleInstall(e, ext)}
                            className="flex items-center gap-1 px-2.5 py-0.5 rounded text-[10px] font-semibold bg-[#0e639c] hover:bg-[#1177bb] text-white transition-all shadow-sm cursor-pointer"
                          >
                            <Download className="size-2.5" />
                            <span>Install</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-[11px] text-slate-400 line-clamp-2 mt-0.5 leading-relaxed">
                      {ext.description}
                    </p>

                    <div className="flex items-center gap-2.5 mt-1 text-[10px] text-slate-500">
                      <span className="font-mono text-slate-400">{ext.namespace}</span>
                      {ext.downloadCount > 0 && (
                        <span className="flex items-center gap-0.5">
                          <Download className="size-2.5" />
                          {formatDownloadCount(ext.downloadCount)}
                        </span>
                      )}
                      <RatingStars rating={ext.averageRating} />
                      <span className="text-slate-600">v{ext.version}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
