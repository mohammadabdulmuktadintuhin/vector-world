import React from 'react';
import { X, RotateCcw, Monitor, Smartphone } from 'lucide-react';
import { WorkspaceConfig } from '../types/vector';
import { DEFAULT_WORKSPACE, WORKSPACE_PRESETS } from '../data/starterDocument';

interface WorkspaceModalProps {
  open: boolean;
  onClose: () => void;
  workspace: WorkspaceConfig;
  onUpdateWorkspace: (patch: Partial<WorkspaceConfig>) => void;
  onClearGuides: () => void;
}

export const WorkspaceModal: React.FC<WorkspaceModalProps> = ({
  open,
  onClose,
  workspace,
  onUpdateWorkspace,
  onClearGuides,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#191B20] border border-zinc-200 dark:border-zinc-800 shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Customize Workspace
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
              Configure docking, snapping targets, rulers, and CMYK proofing.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close workspace settings"
            className="w-8 h-8 flex items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto text-xs">
          {/* Presets */}
          <div>
            <span className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400 mb-2">
              Workspace Presets
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(WORKSPACE_PRESETS) as Array<keyof typeof WORKSPACE_PRESETS>).map(
                (key) => {
                  const p = WORKSPACE_PRESETS[key];
                  const active = workspace.preset === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onUpdateWorkspace(p.patch)}
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        active
                          ? 'border-blue-500 bg-blue-500/10 text-zinc-900 dark:text-white'
                          : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-800/60 text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 font-semibold">
                        <span>{p.label}</span>
                        {key === 'touch' ? (
                          <Smartphone className="w-3.5 h-3.5 text-zinc-400" />
                        ) : (
                          <Monitor className="w-3.5 h-3.5 text-zinc-400" />
                        )}
                      </div>
                      <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 leading-snug">
                        {p.description}
                      </p>
                    </button>
                  );
                }
              )}
            </div>
          </div>

          {/* Layout & Docking */}
          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
            <span className="block text-[11px] font-semibold text-zinc-500 dark:text-zinc-400">
              Docking, Snapping & Proofing
            </span>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">Toolbar Style</label>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-[#22252C]">
                  {(['left-rail', 'floating-dock'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => onUpdateWorkspace({ preset: 'custom', toolbarMode: mode })}
                      className={`py-1.5 rounded-md text-[11px] font-medium transition-colors ${
                        workspace.toolbarMode === mode
                          ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white shadow-xs'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {mode === 'left-rail' ? 'Left Rail' : 'Floating'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-zinc-500 mb-1">Inspector Side</label>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-[#22252C]">
                  {(['left', 'right'] as const).map((side) => (
                    <button
                      key={side}
                      type="button"
                      onClick={() => onUpdateWorkspace({ preset: 'custom', inspectorSide: side })}
                      className={`py-1.5 rounded-md text-[11px] font-medium capitalize transition-colors ${
                        workspace.inspectorSide === side
                          ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white shadow-xs'
                          : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {side}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {[
                { key: 'showLayersPanel' as const, label: 'Layers Panel' },
                { key: 'showPropertiesPanel' as const, label: 'Properties Panel' },
                { key: 'showRulers' as const, label: 'Adaptive Rulers' },
                { key: 'showGuides' as const, label: 'Ruler Guides' },
                { key: 'showGrid' as const, label: 'Canvas Grid' },
                { key: 'snapToGrid' as const, label: 'Snap to Grid' },
                { key: 'snapToGuides' as const, label: 'Snap to Guides' },
                { key: 'snapToObjects' as const, label: 'Snap to Objects' },
                { key: 'cmykProofing' as const, label: 'CMYK Soft Proofing' },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-center justify-between px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 cursor-pointer hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                >
                  <span className="text-zinc-700 dark:text-zinc-200 font-medium">{item.label}</span>
                  <input
                    type="checkbox"
                    checked={workspace[item.key]}
                    onChange={(e) =>
                      onUpdateWorkspace({ preset: 'custom', [item.key]: e.target.checked })
                    }
                    className="rounded border-zinc-400 accent-blue-600"
                  />
                </label>
              ))}
            </div>

            <div className="flex items-center justify-between pt-1 gap-3">
              <div className="flex items-center gap-2">
                <span className="text-zinc-600 dark:text-zinc-300">Grid Spacing</span>
                <select
                  value={workspace.gridSize}
                  onChange={(e) =>
                    onUpdateWorkspace({ preset: 'custom', gridSize: Number(e.target.value) })
                  }
                  className="h-8 px-2.5 rounded-lg font-mono bg-zinc-100 dark:bg-[#23262D] border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-100 outline-none"
                >
                  <option value={10}>10 px</option>
                  <option value={20}>20 px</option>
                  <option value={40}>40 px</option>
                  <option value={50}>50 px</option>
                </select>
              </div>
              <button
                type="button"
                onClick={onClearGuides}
                className="h-8 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 font-medium"
              >
                Clear All Guides
              </button>
            </div>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between bg-zinc-50 dark:bg-[#15171B]">
          <button
            type="button"
            onClick={() => onUpdateWorkspace(DEFAULT_WORKSPACE)}
            className="flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Default</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-500"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
