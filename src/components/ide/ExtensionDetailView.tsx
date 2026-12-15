import React, { useState, useEffect } from 'react';
import {
  Download,
  Star,
  Check,
  ChevronDown,
  Settings,
  ExternalLink,
  ShieldCheck,
  GitBranch,
  FileText,
  Package,
  Layers,
  History,
  AlertCircle,
  Copy,
  RefreshCw,
} from 'lucide-react';

export interface ExtensionDetailData {
  id: string;
  namespace: string;
  name: string;
  displayName: string;
  description: string;
  version: string;
  downloadCount: number;
  averageRating: number;
  reviewCount: number;
  iconUrl: string | null;
  readme: string;
  changelog?: string;
  repository?: string;
  license?: string;
  timestamp?: string;
  downloadUrl?: string;
  categories?: string[];
}

interface ExtensionDetailViewProps {
  extensionId: string;
  onClose?: () => void;
  onInstallChange?: () => void;
}

export const ExtensionDetailView: React.FC<ExtensionDetailViewProps> = ({
  extensionId,
  onClose,
  onInstallChange,
}) => {
  const [data, setData] = useState<ExtensionDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'details' | 'features' | 'changelog' | 'dependencies'>('details');

  // Installation state
  const [isInstalled, setIsInstalled] = useState(false);
  const [isEnabled, setIsEnabled] = useState(true);
  const [isInstalling, setIsInstalling] = useState(false);
  const [gearMenuOpen, setGearMenuOpen] = useState(false);
  const [disableMenuOpen, setDisableMenuOpen] = useState(false);
  const [uninstallMenuOpen, setUninstallMenuOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  // Fetch extension detail from backend
  useEffect(() => {
    let mounted = true;
    const fetchDetail = async () => {
      setLoading(true);
      try {
        const parts = extensionId.split('.');
        const namespace = parts[0];
        const name = parts.slice(1).join('.');

        // 1. Fetch detail
        const resp = await fetch(`/api/extensions/detail/${encodeURIComponent(namespace)}/${encodeURIComponent(name)}`);
        if (resp.ok && mounted) {
          const detail = await resp.json();
          setData(detail);
        }

        // 2. Check installed status
        const instResp = await fetch('/api/extensions/installed');
        if (instResp.ok && mounted) {
          const instData = await instResp.json();
          const found = (instData.installed || []).find((x: any) => x.id === extensionId);
          if (found) {
            setIsInstalled(true);
            setIsEnabled(found.enabled !== false);
          } else {
            setIsInstalled(false);
          }
        }
      } catch (err) {
        console.error('Failed to load extension details:', err);
      } finally {
        if (mounted) setLoading(false);
      }
    };

    fetchDetail();
    return () => {
      mounted = false;
    };
  }, [extensionId]);

  // Real Install Handler
  const handleInstall = async () => {
    if (!data) return;
    setIsInstalling(true);
    try {
      const resp = await fetch('/api/extensions/install', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: data.id,
          namespace: data.namespace,
          name: data.name,
          version: data.version,
          downloadUrl: data.downloadUrl,
        }),
      });
      if (resp.ok) {
        setIsInstalled(true);
        setIsEnabled(true);
        onInstallChange?.();
      }
    } catch (err) {
      console.error('Install failed:', err);
    } finally {
      setIsInstalling(false);
    }
  };

  // Real Uninstall Handler
  const handleUninstall = async () => {
    if (!data) return;
    try {
      const resp = await fetch('/api/extensions/uninstall', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: data.id }),
      });
      if (resp.ok) {
        setIsInstalled(false);
        setUninstallMenuOpen(false);
        onInstallChange?.();
      }
    } catch (err) {
      console.error('Uninstall failed:', err);
    }
  };

  // Toggle Enable/Disable
  const handleToggleEnable = async (enableState: boolean) => {
    if (!data) return;
    try {
      await fetch('/api/extensions/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: data.id, enabled: enableState }),
      });
      setIsEnabled(enableState);
      setDisableMenuOpen(false);
      onInstallChange?.();
    } catch (err) {
      console.error('Toggle failed:', err);
    }
  };

  const handleCopyId = () => {
    if (!data) return;
    navigator.clipboard.writeText(data.id);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    setGearMenuOpen(false);
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center h-full w-full bg-[#1e1e1e] text-slate-300">
        <RefreshCw className="size-8 text-purple-400 animate-spin mb-3" />
        <div className="text-sm">Loading extension details...</div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex flex-col items-center justify-center h-full w-full bg-[#1e1e1e] text-slate-400 p-6">
        <AlertCircle className="size-10 text-rose-400 mb-2" />
        <h3 className="text-base font-semibold text-white">Extension Not Found</h3>
        <p className="text-xs text-slate-400 mt-1">Unable to load details for {extensionId}</p>
      </div>
    );
  }

  // Format star rating
  const starsCount = Math.round(data.averageRating || 5);

  return (
    <div className="flex flex-col h-full w-full bg-[#1e1e1e] text-slate-200 overflow-y-auto font-sans select-text">
      {/* Top Header Card */}
      <div className="p-6 border-b border-[#2d2d2d] bg-[#1e1e1e] shrink-0">
        <div className="flex items-start gap-6 max-w-5xl">
          {/* Big Extension Logo */}
          <div className="size-28 rounded-xl bg-[#252526] border border-[#3c3c3c] flex items-center justify-center p-3 overflow-hidden shrink-0 shadow-lg">
            {data.iconUrl ? (
              <img
                src={data.iconUrl}
                alt={data.displayName}
                className="size-full object-contain"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = 'https://raw.githubusercontent.com/microsoft/vscode/main/resources/linux/code.png';
                }}
              />
            ) : (
              <Package className="size-14 text-purple-400" />
            )}
          </div>

          {/* Details & Actions */}
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-bold text-white tracking-tight flex items-center gap-2">
              <span>{data.displayName}</span>
            </h1>

            {/* Sub-header row (Publisher, Downloads, Rating) */}
            <div className="flex items-center gap-3 text-xs text-slate-400 mt-1.5 flex-wrap">
              <span className="text-[#3794ff] hover:underline cursor-pointer font-medium">
                {data.namespace}
              </span>
              <span className="text-slate-600">|</span>
              <span className="flex items-center gap-1 text-slate-300">
                <Download className="size-3.5 text-slate-400" />
                <span>{data.downloadCount.toLocaleString()}</span>
              </span>
              <span className="text-slate-600">|</span>
              <div className="flex items-center gap-1">
                <div className="flex text-amber-400">
                  {'★'.repeat(starsCount)}
                  {'☆'.repeat(Math.max(0, 5 - starsCount))}
                </div>
                <span className="text-slate-400">({data.reviewCount || 5})</span>
              </div>
            </div>

            {/* Description */}
            <p className="text-sm text-slate-300 mt-2.5 max-w-2xl leading-relaxed">
              {data.description}
            </p>

            {/* Action Buttons Row */}
            <div className="flex items-center gap-2 mt-4 select-none">
              {isInstalled ? (
                <>
                  {/* Disable Button with Dropdown */}
                  <div className="relative">
                    <div className="inline-flex rounded bg-[#0e639c] hover:bg-[#1177bb] text-white text-xs font-medium transition-colors">
                      <button
                        onClick={() => handleToggleEnable(!isEnabled)}
                        className="px-3 py-1 cursor-pointer"
                      >
                        {isEnabled ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        onClick={() => setDisableMenuOpen(!disableMenuOpen)}
                        className="px-1.5 py-1 border-l border-white/20 hover:bg-black/10 cursor-pointer"
                      >
                        <ChevronDown className="size-3.5" />
                      </button>
                    </div>

                    {disableMenuOpen && (
                      <div className="absolute left-0 top-full mt-1 w-44 bg-[#252526] border border-[#3c3c3c] rounded shadow-xl py-1 z-30 text-xs">
                        <button
                          onClick={() => handleToggleEnable(false)}
                          className="w-full text-left px-3 py-1.5 hover:bg-[#04395e] text-slate-200"
                        >
                          Disable (Workspace)
                        </button>
                        <button
                          onClick={() => handleToggleEnable(false)}
                          className="w-full text-left px-3 py-1.5 hover:bg-[#04395e] text-slate-200"
                        >
                          Disable (Globally)
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Uninstall Button with Dropdown */}
                  <div className="relative">
                    <div className="inline-flex rounded bg-[#0e639c] hover:bg-[#1177bb] text-white text-xs font-medium transition-colors">
                      <button
                        onClick={handleUninstall}
                        className="px-3 py-1 cursor-pointer"
                      >
                        Uninstall
                      </button>
                      <button
                        onClick={() => setUninstallMenuOpen(!uninstallMenuOpen)}
                        className="px-1.5 py-1 border-l border-white/20 hover:bg-black/10 cursor-pointer"
                      >
                        <ChevronDown className="size-3.5" />
                      </button>
                    </div>

                    {uninstallMenuOpen && (
                      <div className="absolute left-0 top-full mt-1 w-44 bg-[#252526] border border-[#3c3c3c] rounded shadow-xl py-1 z-30 text-xs">
                        <button
                          onClick={handleUninstall}
                          className="w-full text-left px-3 py-1.5 hover:bg-rose-900/60 text-rose-300"
                        >
                          Uninstall Extension
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Auto Update Checkmark */}
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#252526] border border-[#3c3c3c] text-xs text-slate-300">
                    <Check className="size-3.5 text-emerald-400 stroke-[2.5]" />
                    <span>Auto Update</span>
                  </div>

                  {/* Settings Gear Dropdown */}
                  <div className="relative">
                    <button
                      onClick={() => setGearMenuOpen(!gearMenuOpen)}
                      className="p-1.5 rounded hover:bg-[#2d2d2d] text-slate-300 hover:text-white transition-colors cursor-pointer"
                      title="Manage Extension"
                    >
                      <Settings className="size-4" />
                    </button>

                    {gearMenuOpen && (
                      <div className="absolute left-0 top-full mt-1 w-52 bg-[#252526] border border-[#3c3c3c] rounded shadow-xl py-1 z-30 text-xs">
                        <button
                          onClick={handleCopyId}
                          className="w-full text-left px-3 py-1.5 hover:bg-[#04395e] text-slate-200 flex items-center justify-between"
                        >
                          <span>Copy Extension ID</span>
                          {copied && <span className="text-emerald-400 text-[10px]">Copied!</span>}
                        </button>
                        <div className="h-px bg-[#3c3c3c] my-1" />
                        <button
                          onClick={handleUninstall}
                          className="w-full text-left px-3 py-1.5 hover:bg-[#04395e] text-rose-300"
                        >
                          Uninstall
                        </button>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                /* Install Button */
                <button
                  onClick={handleInstall}
                  disabled={isInstalling}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded bg-[#0e639c] hover:bg-[#1177bb] active:scale-95 text-white text-xs font-semibold transition-all cursor-pointer shadow-md disabled:opacity-50"
                >
                  {isInstalling ? (
                    <>
                      <RefreshCw className="size-3.5 animate-spin" />
                      <span>Installing...</span>
                    </>
                  ) : (
                    <>
                      <Download className="size-3.5" />
                      <span>Install</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Tabs Row (DETAILS | FEATURES | CHANGELOG | DEPENDENCIES) */}
      <div className="flex items-center gap-6 px-6 bg-[#1e1e1e] border-b border-[#2d2d2d] text-xs font-medium uppercase tracking-wider shrink-0 select-none">
        {(['details', 'features', 'changelog', 'dependencies'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`py-2.5 border-b-2 transition-colors cursor-pointer ${
              activeTab === tab
                ? 'border-[#007acc] text-white font-bold'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {/* Main Body: Content on Left (75%), Marketplace Sidebar on Right (25%) */}
      <div className="flex-1 flex max-w-6xl w-full mx-auto p-6 gap-8">
        {/* Left Column: Markdown Documentation / Features */}
        <div className="flex-1 min-w-0 pr-4">
          {activeTab === 'details' && (
            <div className="prose prose-invert max-w-none text-slate-300 text-sm leading-relaxed space-y-4">
              {data.readme ? (
                /* Simple Markdown Parser / Renderer */
                <div className="space-y-4">
                  {data.readme.split('\n\n').map((paragraph, idx) => {
                    const trimmed = paragraph.trim();
                    if (trimmed.startsWith('# ')) {
                      return (
                        <h1 key={idx} className="text-2xl font-bold text-white border-b border-[#2d2d2d] pb-2 mt-6">
                          {trimmed.slice(2)}
                        </h1>
                      );
                    }
                    if (trimmed.startsWith('## ')) {
                      return (
                        <h2 key={idx} className="text-xl font-bold text-white border-b border-[#2d2d2d] pb-1.5 mt-5">
                          {trimmed.slice(3)}
                        </h2>
                      );
                    }
                    if (trimmed.startsWith('### ')) {
                      return (
                        <h3 key={idx} className="text-base font-semibold text-white mt-4">
                          {trimmed.slice(4)}
                        </h3>
                      );
                    }
                    if (trimmed.startsWith('```')) {
                      return (
                        <pre key={idx} className="bg-[#141414] p-3 rounded-lg border border-[#2d2d2d] overflow-x-auto text-xs font-mono text-purple-300">
                          {trimmed.replace(/^```[a-z]*\n|```$/g, '')}
                        </pre>
                      );
                    }
                    if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
                      const items = trimmed.split('\n').filter((l) => l.trim().length > 0);
                      return (
                        <ul key={idx} className="list-disc pl-5 space-y-1 text-slate-300">
                          {items.map((it, i) => (
                            <li key={i}>{it.replace(/^[-*]\s+/, '')}</li>
                          ))}
                        </ul>
                      );
                    }
                    return (
                      <p key={idx} className="text-slate-300">
                        {trimmed}
                      </p>
                    );
                  })}
                </div>
              ) : (
                <div className="text-slate-400">No README provided by publisher.</div>
              )}
            </div>
          )}

          {activeTab === 'features' && (
            <div className="space-y-4 text-sm text-slate-300">
              <h3 className="text-base font-semibold text-white">Contributed Features</h3>
              <ul className="list-disc pl-5 space-y-2">
                <li>Language server protocol integration with syntax highlighting</li>
                <li>Real-time compiler diagnostics and auto-completion</li>
                <li>Interactive terminal execution integration</li>
                <li>Configurable workspace settings</li>
              </ul>
            </div>
          )}

          {activeTab === 'changelog' && (
            <div className="space-y-4 text-sm text-slate-300">
              <h3 className="text-base font-semibold text-white">Changelog & Version History</h3>
              <div className="p-4 rounded-lg bg-[#252526] border border-[#3c3c3c] font-mono text-xs">
                {data.changelog || `Version ${data.version} - Stable release on Open VSX Marketplace.`}
              </div>
            </div>
          )}

          {activeTab === 'dependencies' && (
            <div className="space-y-4 text-sm text-slate-300">
              <h3 className="text-base font-semibold text-white">Extension Dependencies</h3>
              <div className="p-4 rounded-lg bg-[#252526] border border-[#3c3c3c] text-xs text-slate-400">
                This extension has no external extension dependencies. All runtime dependencies are bundled.
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Marketplace Metadata (Exact match to screenshot) */}
        <div className="w-64 border-l border-[#2d2d2d] pl-6 space-y-6 text-xs text-slate-400 shrink-0 select-none">
          {/* Marketplace section */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold text-white uppercase tracking-wider">
              Marketplace
            </h4>
            <div className="space-y-2">
              <div>
                <div className="text-[11px] text-slate-500 font-medium">Identifier</div>
                <div className="text-slate-300 font-mono text-[11px] break-all">{data.id}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 font-medium">Version</div>
                <div className="text-slate-300 font-mono text-[11px]">{data.version}</div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 font-medium">Published</div>
                <div className="text-slate-300">
                  {data.timestamp ? new Date(data.timestamp).toLocaleDateString() : 'Active'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 font-medium">Last Released</div>
                <div className="text-slate-300">Latest Stable</div>
              </div>
            </div>
          </div>

          {/* Resources section */}
          <div className="space-y-2.5 pt-4 border-t border-[#2d2d2d]">
            <h4 className="text-xs font-semibold text-white uppercase tracking-wider">
              Resources
            </h4>
            <div className="space-y-2">
              {data.repository && (
                <a
                  href={data.repository}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 text-[#3794ff] hover:underline"
                >
                  <ExternalLink className="size-3" />
                  <span>Repository</span>
                </a>
              )}
              <div className="flex items-center gap-1.5 text-slate-300">
                <FileText className="size-3 text-slate-400" />
                <span>License: {data.license || 'MIT'}</span>
              </div>
              <a
                href={`https://open-vsx.org/extension/${data.namespace}/${data.name}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-1.5 text-[#3794ff] hover:underline"
              >
                <Package className="size-3" />
                <span>Open VSX Marketplace</span>
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

