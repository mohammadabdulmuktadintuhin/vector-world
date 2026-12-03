import React, { useState } from 'react';
import {
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Grid,
  Magnet,
  Ruler,
  LayoutGrid,
  Download,
  Command,
  Sun,
  Moon,
  FilePlus,
  Upload,
  Layers,
  SlidersHorizontal,
  Keyboard,
  ChevronDown,
} from 'lucide-react';
import { WorkspaceConfig } from '../types/vector';

interface TopBarProps {
  documentName: string;
  colorMode: 'rgb' | 'cmyk';
  onToggleColorMode: () => void;
  onRenameDocument: (name: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomFit: () => void;
  workspace: WorkspaceConfig;
  inspectorTab: 'both' | 'layers' | 'properties';
  onFocusInspector: (tab: 'properties' | 'layers') => void;
  onUpdateWorkspace: (patch: Partial<WorkspaceConfig>) => void;
  onOpenWorkspaceModal: () => void;
  onOpenCommandPalette: () => void;
  onOpenShortcutsModal: () => void;
  onOpenExportModal: () => void;
  onNewBlankDocument: () => void;
  onLoadStarterDocument: () => void;
  onTriggerSvgImport: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  documentName,
  colorMode,
  onToggleColorMode,
  onRenameDocument,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  zoom,
  onZoomIn,
  onZoomOut,
  onZoomFit,
  workspace,
  inspectorTab,
  onFocusInspector,
  onUpdateWorkspace,
  onOpenWorkspaceModal,
  onOpenCommandPalette,
  onOpenShortcutsModal,
  onOpenExportModal,
  onNewBlankDocument,
  onLoadStarterDocument,
  onTriggerSvgImport,
}) => {
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(documentName);
  const [docMenuOpen, setDocMenuOpen] = useState(false);

  const commitName = () => {
    setEditingName(false);
    const trimmed = draftName.trim();
    if (trimmed) onRenameDocument(trimmed);
    else setDraftName(documentName);
  };

  const styleActive =
    workspace.showPropertiesPanel &&
    (!workspace.showLayersPanel || inspectorTab === 'properties' || inspectorTab === 'both');
  const layersActive =
    workspace.showLayersPanel &&
    (!workspace.showPropertiesPanel || inspectorTab === 'layers' || inspectorTab === 'both');

  return (
    <header className="h-12 px-3 md:px-4 bg-white dark:bg-[#17191D] border-b border-zinc-200 dark:border-zinc-800/90 flex items-center justify-between gap-4 shrink-0 z-30 select-none">
      {/* Zone 1: Brand Wordmark + File Menu & Document Title */}
      <div className="flex items-center gap-2 min-w-0">
        <div className="relative">
          <button
            type="button"
            onClick={() => setDocMenuOpen((v) => !v)}
            className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/80 transition-colors whitespace-nowrap shrink-0"
            title="File & Studio Menu"
          >
            <svg className="w-5 h-5 text-blue-600 dark:text-blue-500 shrink-0" viewBox="0 0 24 24" fill="none">
              <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2" />
              <path d="M5.5 14.5L10.5 7.5L14 14L18.5 9.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="font-semibold text-sm tracking-tight text-zinc-900 dark:text-zinc-100">
              Vector World
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
          </button>

          {docMenuOpen && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setDocMenuOpen(false)} />
              <div className="absolute left-0 top-11 w-60 rounded-xl bg-white dark:bg-[#1E2026] border border-zinc-200 dark:border-zinc-800 shadow-xl py-1.5 z-50">
                <button
                  type="button"
                  onClick={() => {
                    setDocMenuOpen(false);
                    onNewBlankDocument();
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2.5"
                >
                  <FilePlus className="w-3.5 h-3.5 text-zinc-400" />
                  <span>New Blank Artboard</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDocMenuOpen(false);
                    onLoadStarterDocument();
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2.5"
                >
                  <LayoutGrid className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Load Sample Artwork</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDocMenuOpen(false);
                    onTriggerSvgImport();
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center gap-2.5"
                >
                  <Upload className="w-3.5 h-3.5 text-zinc-400" />
                  <span>Import SVG / Project</span>
                </button>

                <div className="my-1 border-t border-zinc-200 dark:border-zinc-800" />

                <button
                  type="button"
                  onClick={() => {
                    onUpdateWorkspace({ showRulers: !workspace.showRulers });
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between"
                >
                  <span className="flex items-center gap-2.5">
                    <Ruler className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Show Rulers</span>
                  </span>
                  <span className="text-[11px] font-mono text-zinc-400">
                    {workspace.showRulers ? 'On' : 'Off'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onToggleColorMode()}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between"
                >
                  <span>Color Space</span>
                  <span className="text-[11px] font-mono uppercase text-blue-600 dark:text-blue-400">
                    {colorMode}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateWorkspace({ theme: workspace.theme === 'dark' ? 'light' : 'dark' })
                  }
                  className="w-full px-3 py-2 text-left text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between"
                >
                  <span className="flex items-center gap-2.5">
                    {workspace.theme === 'dark' ? (
                      <Sun className="w-3.5 h-3.5 text-zinc-400" />
                    ) : (
                      <Moon className="w-3.5 h-3.5 text-zinc-400" />
                    )}
                    <span>Appearance</span>
                  </span>
                  <span className="text-[11px] text-zinc-400 capitalize">{workspace.theme}</span>
                </button>

                <div className="my-1 border-t border-zinc-200 dark:border-zinc-800" />

                <button
                  type="button"
                  onClick={() => {
                    setDocMenuOpen(false);
                    onOpenCommandPalette();
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between"
                >
                  <span className="flex items-center gap-2.5">
                    <Command className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Command Palette</span>
                  </span>
                  <kbd className="font-mono text-[10px] text-zinc-400">⌘K</kbd>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDocMenuOpen(false);
                    onOpenShortcutsModal();
                  }}
                  className="w-full px-3 py-2 text-left text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-between"
                >
                  <span className="flex items-center gap-2.5">
                    <Keyboard className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Keyboard Shortcuts</span>
                  </span>
                  <kbd className="font-mono text-[10px] text-zinc-400">?</kbd>
                </button>
              </div>
            </>
          )}
        </div>

        <span className="hidden sm:inline text-zinc-300 dark:text-zinc-700">/</span>

        {editingName ? (
          <input
            autoFocus
            value={draftName}
            onChange={(e) => setDraftName(e.target.value)}
            onBlur={commitName}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitName();
              if (e.key === 'Escape') {
                setDraftName(documentName);
                setEditingName(false);
              }
            }}
            className="hidden sm:block bg-zinc-100 dark:bg-zinc-800 text-xs font-medium px-2 py-1 rounded-md border border-blue-500 outline-none text-zinc-900 dark:text-zinc-100 w-44"
          />
        ) : (
          <button
            type="button"
            onClick={() => {
              setDraftName(documentName);
              setEditingName(true);
            }}
            className="hidden sm:block text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:text-zinc-900 dark:hover:text-white truncate max-w-[170px] px-1.5 py-1 rounded hover:bg-zinc-100 dark:hover:bg-zinc-800/60 transition-colors"
            title="Click to rename document"
          >
            {documentName}
          </button>
        )}
      </div>

      {/* Zone 2: Calm Center Controls (Undo/Redo, Zoom, Grid & Snap) */}
      <div className="flex items-center gap-1 md:gap-2">
        <div className="flex items-center">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
            className="w-9 h-9 md:w-8 md:h-8 flex items-center justify-center rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 disabled:pointer-events-none transition-colors"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Shift+Z)"
            aria-label="Redo"
            className="w-9 h-9 md:w-8 md:h-8 flex items-center justify-center rounded-lg text-zinc-600 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-30 disabled:pointer-events-none transition-colors"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>

        <div className="hidden md:flex items-center gap-0.5 border-l border-zinc-200 dark:border-zinc-800 pl-2">
          <button
            type="button"
            onClick={onZoomOut}
            title="Zoom Out"
            aria-label="Zoom Out"
            className="w-7 h-7 flex items-center justify-center rounded-md text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onZoomFit}
            title="Fit Artboard to Screen (Ctrl+0)"
            className="px-2 h-7 rounded-md text-[11px] font-mono font-medium text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 tabular-nums whitespace-nowrap"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={onZoomIn}
            title="Zoom In"
            aria-label="Zoom In"
            className="w-7 h-7 flex items-center justify-center rounded-md text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="hidden lg:flex items-center gap-0.5 border-l border-zinc-200 dark:border-zinc-800 pl-2">
          <button
            type="button"
            onClick={() => onUpdateWorkspace({ showGrid: !workspace.showGrid })}
            title="Toggle Grid (')"
            aria-pressed={workspace.showGrid}
            className={`w-7 h-7 flex items-center justify-center rounded-md transition-colors ${
              workspace.showGrid
                ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateWorkspace({
                snapToGrid: !workspace.snapToGrid,
                snapToObjects: !workspace.snapToGrid ? true : workspace.snapToObjects,
              })
            }
            title="Toggle Snapping"
            aria-pressed={workspace.snapToGrid}
            className={`w-7 h-7 flex items-center justify-center rounded-md transition-colors ${
              workspace.snapToGrid
                ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400'
                : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Zone 3: Inspector Quick Switch, Workspace & Export */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="hidden md:flex items-center p-0.5 rounded-lg bg-zinc-100 dark:bg-[#22252C]">
          <button
            type="button"
            onClick={() => onFocusInspector('properties')}
            className={`flex items-center gap-1.5 h-7 px-2.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
              styleActive
                ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>Style</span>
          </button>
          <button
            type="button"
            onClick={() => onFocusInspector('layers')}
            className={`flex items-center gap-1.5 h-7 px-2.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
              layersActive
                ? 'bg-white dark:bg-zinc-700 text-zinc-900 dark:text-white shadow-xs'
                : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
            }`}
          >
            <Layers className="w-3 h-3" />
            <span>Layers</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenWorkspaceModal}
          title="Workspace Settings"
          className="flex items-center gap-1.5 h-9 md:h-8 px-2.5 rounded-lg text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-800 transition-colors whitespace-nowrap shrink-0"
        >
          <LayoutGrid className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Workspace</span>
        </button>

        <button
          type="button"
          onClick={onOpenExportModal}
          className="flex items-center gap-1.5 h-9 md:h-8 px-3 rounded-lg text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 active:scale-[0.98] transition-all whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export</span>
        </button>
      </div>
    </header>
  );
};
